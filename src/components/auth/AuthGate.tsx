"use client";

import { useEffect, useState } from "react";
import { startOAuth, NATIVE_AUTH_ERROR_EVENT } from "@/lib/nativeAuth";
import { GOOGLE_CALENDAR_SCOPE } from "@/lib/constants";

// ログインの入口。Google だけ。
//
// 以前は Sign in with Apple も並べていた（App Store の Guideline 4.8 は、Google の
// ような外部ログインには、名前とメールに限る・メールを隠せるログイン手段を併せて
// 用意することを求めている）。2026-11-30 に運営者の判断で外した。Apple で登録した
// 利用者はいなかった。**アプリを更新して審査に出すときは、4.8 で却下されうるので
// 戻すこと**（下のボタンと startOAuth("apple") を足せば戻る。Supabase の Apple
// プロバイダの設定は残してある）。
//
// iOS アプリでは、認証だけ Safari に出して戻ってくる（Google が WebView からの
// OAuth を拒否するため）。その分岐は startOAuth の中にある。

export function AuthGate() {
  const [busy, setBusy] = useState<"google" | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // /auth/callback がログインに失敗したときに付けてくる理由を出して、URL からは消す
  useEffect(() => {
    const url = new URL(window.location.href);
    const reason = url.searchParams.get("auth_error");
    if (!reason) return;
    setAuthError(reason);
    url.searchParams.delete("auth_error");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  // iOS アプリでの失敗は /auth/callback を通らないので、nativeAuth から受け取る
  useEffect(() => {
    const onError = (e: Event) => setAuthError(String((e as CustomEvent).detail));
    window.addEventListener(NATIVE_AUTH_ERROR_EVENT, onError);
    return () => window.removeEventListener(NATIVE_AUTH_ERROR_EVENT, onError);
  }, []);

  const signInWithGoogle = async () => {
    setBusy("google");
    try {
      await startOAuth("google", {
        scopes: GOOGLE_CALENDAR_SCOPE,
        queryParams: { access_type: "offline", prompt: "consent" },
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-7">
      <div className="w-full max-w-xs space-y-8">
        <div className="space-y-1">
          <p className="text-[10px] tracking-widest text-muted-foreground uppercase">welcome</p>
          <h1 className="text-2xl tracking-wide">Imbrex</h1>
          <p className="text-[11px] text-muted-foreground">shared household app</p>
        </div>

        <div className="space-y-2.5">
          <button
            onClick={signInWithGoogle}
            disabled={busy !== null}
            className="btn-provider btn-google w-full rounded min-h-[44px] px-4 py-3 text-[13px] flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            {/* Google's four-colour G. Google's branding rules forbid recolouring it. */}
            <svg viewBox="0 0 48 48" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Sign in with Google
          </button>

        </div>

        {authError && (
          <p role="alert" className="text-[11px] text-red-500 leading-relaxed break-words">
            ログインできませんでした：{authError}
          </p>
        )}

        <p className="text-[10px] text-muted-foreground leading-relaxed">
          Google で入ると、カレンダーの予定も表示されます。
        </p>

        {/* 審査で見られる3点への導線。Google は「ログインせずにアプリの説明が
            読めること」を求めており、App Store は規約とプライバシーポリシーが
            サインアップ前に読めることを求める。 */}
        <nav className="flex gap-4 pt-1">
          <a href="/about" className="text-[10px] underline underline-offset-4 text-muted-foreground hover:text-foreground">
            このアプリについて
          </a>
          <a href="/privacy" className="text-[10px] underline underline-offset-4 text-muted-foreground hover:text-foreground">
            プライバシー
          </a>
          <a href="/terms" className="text-[10px] underline underline-offset-4 text-muted-foreground hover:text-foreground">
            利用規約
          </a>
        </nav>
      </div>
    </div>
  );
}
