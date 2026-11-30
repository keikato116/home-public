"use client";

import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";
import { getJSON, setJSON } from "@/lib/storage";

// 紹介コード（supabase/migrations/2026-12-02_referrals.sql）。
// 別のカップルを紹介して、その人が加入したら、紹介した人と入れた人の両方に +1ヶ月。

export interface ReferralStatus {
  code: string | null;
  /** まだ紹介コードを入れられるか（アカウントを作って14日以内・未加入・未入力） */
  eligible: boolean;
  redeemed: boolean;
  /** 自分のコードで加入まで進んだ人数 */
  referred_count: number;
}

export interface ReferralReward {
  id: string;
  role: "referrer" | "referred";
  kind: "grant" | "no_change" | "offer_code" | "pending_code";
  offer_code: string | null;
  created_at: string;
}

export type RedeemResult = "ok" | "not_found" | "own_code" | "not_eligible" | "same_household" | "error";

/** 紹介コードを入れられる期間（DB の referral_eligible と同じ） */
export const REFERRAL_WINDOW_DAYS = 14;

const skipKey = (userId: string) => `referral-skipped:${userId}`;

interface State {
  /** null = まだ読んでいない。読めなかったとき（SQL 未実行など）は入れられない扱い */
  status: ReferralStatus | null;
  rewards: ReferralReward[];
  loadStatus: () => Promise<void>;
  /** 自分のコード（無ければ作る） */
  ensureCode: () => Promise<string | null>;
  loadRewards: () => Promise<void>;
  redeem: (code: string) => Promise<RedeemResult>;
  isSkipped: (userId: string) => boolean;
  skip: (userId: string) => void;
}

const UNAVAILABLE: ReferralStatus = { code: null, eligible: false, redeemed: false, referred_count: 0 };

export const useReferralStore = create<State>((set, get) => ({
  status: null,
  rewards: [],

  loadStatus: async () => {
    try {
      await ensureSession();
      const { data, error } = await createClient().rpc("referral_status");
      set({ status: error || !data ? UNAVAILABLE : (data as ReferralStatus) });
    } catch {
      set({ status: UNAVAILABLE });
    }
  },

  ensureCode: async () => {
    try {
      await ensureSession();
      const { data, error } = await createClient().rpc("my_referral_code");
      if (error || !data) return null;
      const s = get().status ?? UNAVAILABLE;
      set({ status: { ...s, code: data as string } });
      return data as string;
    } catch {
      return null;
    }
  },

  loadRewards: async () => {
    try {
      await ensureSession();
      const { data } = await createClient()
        .from("referral_rewards")
        .select("id, role, kind, offer_code, created_at")
        .order("created_at", { ascending: false });
      set({ rewards: (data ?? []) as ReferralReward[] });
    } catch {
      // 出せないだけ
    }
  },

  redeem: async (code) => {
    try {
      await ensureSession();
      const { data, error } = await createClient().rpc("redeem_referral_code", { p_code: code });
      if (error) return "error";
      const result = data as RedeemResult;
      // 入れられる状態（eligible）はここでは変えない。最初の設定では「受け付けました」を見せてから、
      // 「次へ」で閉じる（ReferralStep の next）
      if (result === "ok") {
        const s = get().status ?? UNAVAILABLE;
        set({ status: { ...s, redeemed: true } });
      }
      return result;
    } catch {
      return "error";
    }
  },

  isSkipped: (userId) => getJSON<boolean>(skipKey(userId), false),
  skip: (userId) => setJSON(skipKey(userId), true),
}));

/** アカウントを作ってから紹介コードを入れられる期間内か（DB に聞く前の足切り） */
export function withinReferralWindow(createdAt: string | undefined, now = Date.now()): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && now - t < REFERRAL_WINDOW_DAYS * 86400_000;
}

export const REDEEM_MESSAGE: Record<Exclude<RedeemResult, "ok">, string> = {
  not_found: "そのコードは見つかりませんでした。もう一度確かめてください",
  own_code: "自分のコードは使えません",
  not_eligible: "このアカウントでは紹介コードを使えません（使える期間を過ぎたか、もう使っています）",
  same_household: "一緒に使う相手のコードは紹介コードとしては使えません",
  error: "うまくいきませんでした。時間をおいてお試しください",
};
