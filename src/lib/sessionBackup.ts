"use client";

import { isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/client";

// ログインを保ち続けるための控え。
//
// ログイン（Supabase のセッション）は cookie に入っている。iPhone の Safari / WebView は、
// JavaScript で書いた cookie の期限を最大7日に縮める（ITP）。アプリを1週間開かないと
// cookie が消え、ログインし直しになっていた。
//
// localStorage はこの7日の縮めの対象外（そのサイトを使っている限り残る）なので、
// リフレッシュトークンをここにも控えておき、cookie が消えていたら控えから取り戻す。
// リフレッシュトークンは更新のたびに変わるので、変わるたびに控え直す。

const KEY = "auth_refresh_backup";

export function backupSession(session: Session | null | undefined) {
  if (!session?.refresh_token) return;
  try {
    localStorage.setItem(KEY, session.refresh_token);
  } catch {
    // 控えられないだけ。ログインはそのまま使える
  }
}

export function clearSessionBackup() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

let inflight: Promise<Session | null | "offline"> | null = null;

/**
 * 控えからログインを取り戻す。
 * 取り戻せたらそのセッション、控えが無い・使えなくなっていたら null、
 * 通信できず試せなかったら "offline"（控えは残す）。
 */
export function restoreSession(
  supabase: ReturnType<typeof createClient>,
): Promise<Session | null | "offline"> {
  // 起動直後は各タブの読み込みも同時にここへ来る。1回の取り戻しをみんなで待つ
  // （別々に投げると、同じトークンを何度も使うことになる）
  if (!inflight) inflight = doRestore(supabase).finally(() => { inflight = null; });
  return inflight;
}

async function doRestore(
  supabase: ReturnType<typeof createClient>,
): Promise<Session | null | "offline"> {
  let token: string | null = null;
  try {
    token = localStorage.getItem(KEY);
  } catch {}
  if (!token) return null;

  const { data, error } = await supabase.auth.refreshSession({ refresh_token: token });
  if (error) {
    if (isAuthRetryableFetchError(error)) return "offline";
    clearSessionBackup();
    return null;
  }
  backupSession(data.session);
  return data.session;
}
