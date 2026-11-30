"use client";

import { useState } from "react";
import { useReferralStore, REDEEM_MESSAGE } from "@/store/referralStore";
import { getPendingJoin } from "@/lib/pendingJoin";
import { HouseholdSetup } from "./HouseholdSetup";
import { NameSetup } from "./NameSetup";
import { cn } from "@/lib/utils";

// 最初の設定。スライドで1つずつ進める。
//
//   1. ようこそ（何ができるアプリか）
//   2. 一緒に使う相手（世帯を作る / 相手の招待コードで入る）
//   3. 名前
//   4. 紹介コード（別のカップルから紹介された人だけ。入れられる人にだけ出す）
//   →  そのあと加入の画面（初月無料）。これは MainApp の LockedScreen
//
// どこまで済んだかは、世帯があるか・名前があるか・紹介コードを入れたか飛ばしたか、で決まる
// （page.tsx の onboardingStep）。ようこそだけは保存せず、世帯を作る前なら毎回出す。

export type OnboardingStep = "welcome" | "household" | "name" | "referral";
const ORDER: OnboardingStep[] = ["welcome", "household", "name", "referral"];

function StepDots({ step, showReferral }: { step: OnboardingStep; showReferral: boolean }) {
  const steps = showReferral ? ORDER : ORDER.filter((s) => s !== "referral");
  // 最後の点は加入の画面
  const total = steps.length + 1;
  const current = steps.indexOf(step);
  return (
    <div
      className="fixed top-0 inset-x-0 z-10 flex justify-center gap-1.5"
      style={{ paddingTop: "calc(var(--safe-top, 0px) + 20px)" }}
      aria-label={`${current + 1} / ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn("h-1.5 rounded-full transition-all", i === current ? "w-5 bg-foreground" : "w-1.5 bg-border")}
        />
      ))}
    </div>
  );
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  // 言葉で説明しない。名前とボタンだけ
  return (
    <div className="min-h-screen flex flex-col items-center px-7">
      <div className="flex-1 flex flex-col items-center justify-center gap-5">
        <svg viewBox="0 0 64 40" className="w-14 text-foreground" aria-hidden>
          <path d="M4 36 A28 28 0 0 1 60 36" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <path d="M16 36 A16 16 0 0 1 48 36" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
        <h1 className="text-[34px] tracking-[0.35em] pl-[0.35em] font-light">imbrex</h1>
      </div>
      <button
        onClick={onNext}
        className="w-full max-w-xs mb-16 bg-foreground text-background rounded-full min-h-[48px] px-4 text-[13px] tracking-[0.2em]"
      >
        はじめる
      </button>
    </div>
  );
}

function ReferralStep() {
  const { redeem } = useReferralStore();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || code.trim().length < 6) return;
    setBusy(true);
    setError(null);
    // 相手の招待コードで参加しようとしている場合は一緒に送る（相手のコードは紹介に使えない）
    const result = await redeem(code.trim().toUpperCase(), getPendingJoin());
    setBusy(false);
    if (result === "ok") setDone(true);
    else setError(REDEEM_MESSAGE[result]);
  };

  // 入れた・持っていない、のどちらかで次（加入の画面）へ。「入れられない」にすると page.tsx が
  // 最初の設定の印を下ろして進める
  const next = () => {
    useReferralStore.setState((s) => ({
      status: { ...(s.status ?? { code: null, redeemed: false, referred_count: 0 }), eligible: false },
    }));
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-7">
      <div className="w-full max-w-xs space-y-8">
        <div className="space-y-2">
          <p className="text-[10px] tracking-widest text-muted-foreground uppercase">referral</p>
          <h1 className="text-2xl tracking-wide">紹介コード</h1>
        </div>

        {done ? (
          <div className="space-y-6">
            <p className="text-[13px]">受け付けました</p>
            <button
              onClick={next}
              className="w-full bg-foreground text-background rounded-full min-h-[48px] px-4 text-[13px] tracking-[0.2em]"
            >
              次へ
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              maxLength={6}
              placeholder="XXXXXX"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="紹介コード"
              className="w-full bg-background border border-border rounded px-3 py-3 text-[15px] tracking-[0.4em] text-center uppercase"
            />
            {error && <p className="text-[11px] text-red-500 leading-relaxed">{error}</p>}
            <button
              type="submit"
              disabled={busy || code.length < 6}
              className="w-full bg-foreground text-background rounded-full min-h-[48px] px-4 text-[13px] tracking-[0.2em] disabled:opacity-40"
            >
              {busy ? "確認中…" : "使う"}
            </button>
            <button
              type="button"
              onClick={next}
              className="w-full text-[12px] text-muted-foreground min-h-[44px]"
            >
              スキップ
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function Onboarding({
  step, showReferral, onWelcomeDone,
}: {
  step: OnboardingStep;
  showReferral: boolean;
  onWelcomeDone: () => void;
}) {
  return (
    <div className="relative">
      <StepDots step={step} showReferral={showReferral} />
      {step === "welcome" && <WelcomeStep onNext={onWelcomeDone} />}
      {step === "household" && <HouseholdSetup />}
      {step === "name" && <NameSetup />}
      {step === "referral" && <ReferralStep />}
    </div>
  );
}
