"use client";

import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";
import { getJSON, setJSON } from "@/lib/storage";

// 紹介コード（supabase/migrations/2026-12-02_referrals.sql）。
// 別のカップルを紹介して、その人が加入してから1週間たったら、紹介した人と入れた人の両方に +1ヶ月。
// コードを入れられるのは、最初の設定（スライド）の流れの中だけ。

export interface ReferralStatus {
  code: string | null;
  /** まだ紹介コードを入れられるか（App Store で買ったことがない・未入力） */
  eligible: boolean;
  redeemed: boolean;
  /** 自分のコードで特典まで進んだ人数 */
  referred_count: number;
  /** 加入済みで、特典を待っている（加入から1週間たつ前）数。自分が入れた分と紹介した分の両方 */
  waiting_count?: number;
}

export interface ReferralReward {
  id: string;
  role: "referrer" | "referred";
  /** promo_offer: App Store のプロモーションオファー（アプリの中で受け取る）。受け取ったら claimed_at が入る */
  kind: "grant" | "no_change" | "promo_offer" | "offer_code" | "pending_code";
  offer_code: string | null;
  claimed_at: string | null;
  created_at: string;
}

export type RedeemResult = "ok" | "not_found" | "own_code" | "not_eligible" | "same_household" | "error";

// 最初の設定の流れの中か。ようこそ・相手・名前のどれかを見せたら立てて、紹介コードのスライドを
// 済ませたら（入れた・持っていない）下ろす。途中でアプリを閉じても続きから出せるよう端末に残す。
// 立っていない人（もう使っている人）には紹介コードのスライドを出さない。
const onboardingKey = (userId: string) => `onboarding-in-progress:${userId}`;

interface State {
  /** null = まだ読んでいない。読めなかったとき（SQL 未実行など）は入れられない扱い */
  status: ReferralStatus | null;
  rewards: ReferralReward[];
  loadStatus: () => Promise<void>;
  /** 自分のコード（無ければ作る） */
  ensureCode: () => Promise<string | null>;
  loadRewards: () => Promise<void>;
  /** p_partner_invite: 最初の設定で入れた相手の招待コード（あれば）。相手のコードを紹介として使わせない */
  redeem: (code: string, partnerInvite?: string | null) => Promise<RedeemResult>;
  /** 加入から1週間たった紹介の特典を付ける（自分の分）。アプリを開いたときに呼ぶ */
  processMine: () => Promise<void>;
  /** プロモーションオファーを受け取ったと記録する */
  markClaimed: (rewardId: string) => Promise<void>;
  /** プロモーションオファーで受け取れないとき、オファーコードに替える */
  switchToCode: (rewardId: string) => Promise<boolean>;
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
      const supabase = createClient();
      const read = (columns: string) =>
        supabase.from("referral_rewards").select(columns).order("created_at", { ascending: false });
      let res = await read("id, role, kind, offer_code, claimed_at, created_at");
      // claimed_at を足す SQL（2026-12-03_referral_promo_offer.sql）の前でも一覧は出す
      if (res.error) res = await read("id, role, kind, offer_code, created_at");
      const rows = (res.data ?? []) as unknown as Partial<ReferralReward>[];
      set({ rewards: rows.map((r) => ({ ...r, claimed_at: r.claimed_at ?? null }) as ReferralReward) });
    } catch {
      // 出せないだけ
    }
  },

  redeem: async (code, partnerInvite) => {
    try {
      await ensureSession();
      const { data, error } = await createClient().rpc("redeem_referral_code", {
        p_code: code,
        p_partner_invite: partnerInvite ?? null,
      });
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

  markClaimed: async (rewardId) => {
    try {
      await ensureSession();
      await createClient().rpc("claim_referral_promo", { p_reward: rewardId });
    } catch {
      // 記録できなくても受け取りは済んでいる。ボタンがもう一度出るだけ
    }
    await get().loadRewards();
  },

  switchToCode: async (rewardId) => {
    try {
      await ensureSession();
      const { error } = await createClient().rpc("referral_reward_to_code", { p_reward: rewardId });
      await get().loadRewards();
      return !error;
    } catch {
      return false;
    }
  },

  processMine: async () => {
    try {
      await ensureSession();
      await createClient().rpc("process_my_referrals");
    } catch {
      // 次に開いたときにまた試す
    }
  },
}));

export function isOnboarding(userId: string): boolean {
  return getJSON<boolean>(onboardingKey(userId), false);
}
export function setOnboarding(userId: string, on: boolean): void {
  if (on) setJSON(onboardingKey(userId), true);
  else {
    try { localStorage.removeItem(onboardingKey(userId)); } catch {}
  }
}

export const REDEEM_MESSAGE: Record<Exclude<RedeemResult, "ok">, string> = {
  not_found: "そのコードは見つかりませんでした。もう一度確かめてください",
  own_code: "自分のコードは使えません",
  not_eligible: "このアカウントでは紹介コードを使えません（もう使っているか、加入したことがあります）",
  same_household: "一緒に使う相手のコードは紹介コードとしては使えません",
  error: "うまくいきませんでした。時間をおいてお試しください",
};
