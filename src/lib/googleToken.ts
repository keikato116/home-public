"use client";

import { createClient } from "@/lib/supabase/client";
import {
  LS_GOOGLE_TOKEN, LS_GOOGLE_TOKEN_EXPIRY, LS_GOOGLE_REFRESH,
  LS_CACHED_USER, GOOGLE_CALENDAR_SCOPE,
} from "@/lib/constants";
import { startOAuth, startLinkIdentity } from "@/lib/nativeAuth";
import { ensureSession } from "@/lib/supabase/helpers";

// Google access-token lifecycle: storage, refresh, silent re-auth.
// Kept separate from authStore (which owns session/household state);
// authStore is accessed lazily to avoid a static import cycle.

let refreshInFlight: Promise<string | null> | null = null;

export function storeAccessToken(token: string, expiresInSec?: number) {
  localStorage.setItem(LS_GOOGLE_TOKEN, token);
  const seconds = expiresInSec && expiresInSec > 0 ? expiresInSec : 3300;
  localStorage.setItem(LS_GOOGLE_TOKEN_EXPIRY, String(Date.now() + seconds * 1000));
}

/**
 * Google のログインを始める（カレンダー読み取りの権限つき）。
 * iOS アプリでは Safari に出す。分岐は startOAuth 側にある。
 */
export function startGoogleOAuth() {
  return startOAuth("google", {
    scopes: GOOGLE_CALENDAR_SCOPE,
    queryParams: { access_type: "offline", prompt: "consent" },
  });
}

/**
 * カレンダーを繋ぐ。Apple でログインした人にも効くようにしてある。
 *
 * すでに Google でログインしている人（トークンの取り直し）は、今までどおり Google で
 * ログインし直す。同じアカウントに戻るので問題ない。
 *
 * Google を持っていない人（Apple で登録した人）は、今のアカウントに Google を紐付ける
 * （startLinkIdentity）。以前はこれが失敗したときや iOS アプリでは Google での
 * ログインに切り替えていたが、それだと Apple のアカウントとは別のアカウントに
 * 入ってしまい、世帯もデータも無い状態になっていた。だから紐付けに失敗したら
 * ログインには切り替えず、エラーにする。
 */
export async function connectGoogleCalendar(supabase: ReturnType<typeof createClient>) {
  const { data: { user } } = await supabase.auth.getUser();
  const hasGoogle = user?.identities?.some((i) => i.provider === "google") ?? false;
  if (!user || hasGoogle) return startGoogleOAuth();

  try {
    await startLinkIdentity("google", {
      scopes: GOOGLE_CALENDAR_SCOPE,
      queryParams: { access_type: "offline", prompt: "consent" },
    });
  } catch (e) {
    console.error("[google] linkIdentity failed", e);
    throw new Error("Google カレンダーを連携できませんでした。時間をおいてもう一度お試しください。");
  }
}

/**
 * Google のトークンを保存する。
 *
 * 表に直接書かず /api/tokens を通す。保存前にサーバーが暗号化するため
 * （鍵はブラウザに配れない）。名前には触らない — display_name は
 * member_profiles にあり、src/lib/displayName.ts の側だけが書く。
 */
export async function upsertUserToken(accessToken: string) {
  const refreshToken = localStorage.getItem(LS_GOOGLE_REFRESH);
  await fetch("/api/tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accessToken,
      // 持っているときだけ送る。undefined なら向こうで更新対象から外れるので、
      // アクセストークンだけの更新でリフレッシュトークンを消さずに済む。
      ...(refreshToken ? { refreshToken } : {}),
    }),
  });
}

/**
 * ログイン中の人に Google が付いているか。Apple だけで入った人は false。
 * その人に Google のログインを勝手に出すと、開くたびに Google の画面が出続けるうえ、
 * 進めると Apple とは別のアカウントに入ってしまう。
 */
export function hasGoogleIdentity(): boolean {
  try {
    const raw = localStorage.getItem(LS_CACHED_USER);
    if (!raw) return false;
    const user = JSON.parse(raw) as {
      identities?: { provider?: string }[];
      app_metadata?: { provider?: string; providers?: string[] };
    };
    return (
      (user.identities?.some((i) => i.provider === "google") ?? false) ||
      (user.app_metadata?.providers?.includes("google") ?? false) ||
      user.app_metadata?.provider === "google"
    );
  } catch {
    return false;
  }
}

const LS_GOOGLE_REAUTH_AT = "google-reauth-at";
const REAUTH_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Google のログインを出し直す。続けて何度も出さないよう、30分に1回まで。
 * （閉じても閉じても出てくる状態にしない）
 */
function reAuthGoogleOnce() {
  if (typeof window === "undefined" || !localStorage.getItem(LS_CACHED_USER)) return;
  const last = Number(localStorage.getItem(LS_GOOGLE_REAUTH_AT) || "0");
  if (Date.now() - last < REAUTH_INTERVAL_MS) return;
  localStorage.setItem(LS_GOOGLE_REAUTH_AT, String(Date.now()));
  startGoogleOAuth().catch(() => {});
}

async function doRefresh(): Promise<string | null> {
  // Google を繋いでいない人（Apple だけ）には、取り直すトークンがそもそも無い
  if (!hasGoogleIdentity()) return null;

  // サーバー（/api/tokens・/api/refresh-token）はログインの cookie で本人を確かめる。
  // しばらく閉じていたあとはその期限が切れていて 401 になるので、先に更新しておく。
  // これをしないと 401 を「Google に断られた」と取り違えて、開くたびに Google の画面が出ていた。
  await ensureSession();

  let refreshToken = localStorage.getItem(LS_GOOGLE_REFRESH);

  if (!refreshToken) {
    // localStorage may have been cleared (iOS PWA storage eviction); recover from DB.
    // 保存時に暗号化しているので、復号できるサーバー越しに取り直す。
    try {
      const res = await fetch("/api/tokens");
      // 読めなかった（未ログイン・通信切れ）ときは、無いと決めつけない。次の機会にまた試す
      if (!res.ok) return null;
      const { refreshToken: stored } = await res.json();
      if (stored) {
        refreshToken = stored;
        localStorage.setItem(LS_GOOGLE_REFRESH, stored);
      }
    } catch {
      return null;
    }
  }

  if (!refreshToken) {
    // どこにも無い（サーバーにも保存されていない）ときだけ、取り直しのためにログインを出す
    reAuthGoogleOnce();
    return null;
  }

  try {
    const send = () =>
      fetch("/api/refresh-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
    let res = await send();
    if (res.status === 401) {
      // こちらのログインの期限切れ。更新して1回だけやり直す（Google の判断ではない）
      await ensureSession();
      res = await send();
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const googleError = err.googleError ?? "";
      // Google がリフレッシュトークンを無効と言ったときだけ、捨ててログインし直す。
      // それ以外（こちらの未ログイン・設定の不備・通信）は、ログインし直しても直らない
      if (googleError === "invalid_grant") {
        localStorage.removeItem(LS_GOOGLE_REFRESH);
        reAuthGoogleOnce();
      }
      return null;
    }

    const { accessToken, idToken, expiresIn } = await res.json();
    if (!accessToken) return null;

    storeAccessToken(accessToken, expiresIn);
    const { useAuthStore } = await import("@/store/authStore");
    useAuthStore.setState({ accessToken });

    const supabase = createClient();
    if (idToken) {
      await supabase.auth.signInWithIdToken({ provider: "google", token: idToken }).catch(() => {});
    }

    const { user, householdId } = useAuthStore.getState();
    if (user && householdId) {
      upsertUserToken(accessToken).catch(() => {});
    }

    return accessToken;
  } catch {
    return null;
  }
}

export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = doRefresh().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

// Returns a valid access token, refreshing proactively if expired or near expiry.
// Returns null if refresh fails (caller should prompt re-auth).
export async function ensureValidAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const token = localStorage.getItem(LS_GOOGLE_TOKEN);
  const expiresAt = parseInt(localStorage.getItem(LS_GOOGLE_TOKEN_EXPIRY) || "0", 10);

  // Refresh if no expiry recorded (legacy), or less than 5 min remaining
  if (token && expiresAt > 0 && Date.now() < expiresAt - 5 * 60 * 1000) {
    return token;
  }

  return refreshAccessToken();
}
