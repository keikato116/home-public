"use client";

import { useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { BILLING_ENABLED } from "@/lib/constants";
import { setPendingJoin } from "@/lib/pendingJoin";
import { joinErrorMessage } from "@/lib/joinRequests";

export function HouseholdSetup() {
  const { user, setHouseholdId } = useAuthStore();
  const [inviteInput, setInviteInput] = useState("");
  const [mode, setMode] = useState<"select" | "pair" | "create" | "join">("select");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [createdCode, setCreatedCode] = useState("");
  // ペアで作った場合は、招待コードを見せてから本人が「はじめる」を押すまで
  // setHouseholdId を待つ。先に呼ぶとこの画面ごと消えてコードが見えない。
  const [createdId, setCreatedId] = useState("");

  // 1人でも成立するアプリなので、世帯 = 1人で始められる。
  // あとから招待コードを渡せばペアになるし、外せばソロに戻る。
  //
  // 作成も参加もサーバーで行う。クライアントから households / household_members に
  // 直接書けると、他人の世帯に勝手に入れてしまうため（2026-10-21_close_household_join.sql）。
  const createHousehold = async (pair: boolean) => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/household/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pair }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.household_id) throw new Error(body.error ?? "failed to create household");

      if (pair) {
        setCreatedId(body.household_id);
        setCreatedCode(body.invite_code ?? "");
      } else {
        setHouseholdId(body.household_id, body.invite_code ?? undefined);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "something went wrong");
    }
    setLoading(false);
  };

  const joinHousehold = async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/household/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_code: inviteInput.trim().toUpperCase() }),
      });
      const body = await res.json().catch(() => ({}));

      // まだ加入していない。1人用の世帯を作って加入画面を出し、加入できたら
      // このコードで自動的に参加する（src/lib/pendingJoin.ts）。
      if (res.status === 402 && BILLING_ENABLED) {
        setPendingJoin(inviteInput.trim().toUpperCase());
        await createHousehold(false);
        return;
      }

      if (!res.ok) throw new Error(joinErrorMessage(body.error));

      // 参加は承認制。申請を出したら、いったん1人用の世帯で始めてもらう。
      // 相手が承認すると、その世帯に移る（ホームに申請中の案内が出る）。
      await createHousehold(false);
      return;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "something went wrong");
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-7">
      <div className="w-full max-w-xs space-y-8">
        <div className="space-y-1">
          <p className="text-[10px] tracking-widest text-muted-foreground uppercase">pair</p>
          <h1 className="text-2xl tracking-wide">だれと使う？</h1>
        </div>

        {mode === "select" && (
          <div className="space-y-3">
            <button
              onClick={() => { setMode("create"); createHousehold(false); }}
              className="w-full border border-border rounded px-4 py-3 hover:bg-muted transition-colors text-left"
            >
              <span className="block text-[13px] tracking-wider">ひとりで</span>
            </button>
            <button
              onClick={() => setMode("pair")}
              className="w-full border border-border rounded px-4 py-3 hover:bg-muted transition-colors text-left"
            >
              <span className="block text-[13px] tracking-wider">ふたりで</span>
            </button>
          </div>
        )}

        {/* ふたりで: 先に始める人がペアコードを渡し、もう1人が受け取って入力する */}
        {mode === "pair" && (
          <div className="space-y-3">
            <button
              onClick={() => { setMode("create"); createHousehold(true); }}
              className="w-full border border-border rounded px-4 py-3 hover:bg-muted transition-colors text-left"
            >
              <span className="block text-[13px] tracking-wider">ペアコードを渡す</span>
            </button>
            <button
              onClick={() => setMode("join")}
              className="w-full border border-border rounded px-4 py-3 hover:bg-muted transition-colors text-left"
            >
              <span className="block text-[13px] tracking-wider">ペアコードを受け取る</span>
            </button>
            <button
              onClick={() => setMode("select")}
              className="w-full text-[11px] text-muted-foreground hover:text-foreground pt-2"
            >
              back
            </button>
          </div>
        )}

        {mode === "create" && (
          <div className="space-y-4">
            {loading && <p className="text-[11px] text-muted-foreground">creating...</p>}
            {createdCode && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[10px] tracking-widest text-muted-foreground uppercase">pair code</p>
                  <p className="text-2xl tracking-widest font-medium">{createdCode}</p>
                  <p className="text-[11px] text-muted-foreground">相手のアプリで入力</p>
                </div>
                <button
                  onClick={() => setHouseholdId(createdId, createdCode)}
                  className="w-full bg-foreground text-background rounded-full min-h-[48px] px-4 text-[13px] tracking-[0.2em]"
                >
                  次へ
                </button>
              </div>
            )}
            {error && (
              <>
                <p className="text-[11px] text-red-500">{error}</p>
                <button
                  onClick={() => { setError(""); setMode("select"); }}
                  className="w-full text-[11px] text-muted-foreground hover:text-foreground"
                >
                  back
                </button>
              </>
            )}
          </div>
        )}

        {mode === "join" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[10px] tracking-widest text-muted-foreground uppercase">pair code</p>
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                placeholder="XXXXXXXX"
                className="w-full bg-transparent border-b border-border pb-2 text-sm tracking-widest focus:outline-none focus:border-foreground/40 uppercase"
                maxLength={8}
              />
            </div>
            {error && <p className="text-[11px] text-red-500">{error}</p>}
            <button
              onClick={joinHousehold}
              disabled={loading || inviteInput.length < 6}
              className="w-full bg-foreground text-background rounded-full min-h-[48px] px-4 text-[13px] tracking-[0.2em] disabled:opacity-40"
            >
              {loading ? "申請中..." : "参加を申請"}
            </button>
            <button
              onClick={() => setMode("pair")}
              className="w-full text-[11px] text-muted-foreground hover:text-foreground"
            >
              back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
