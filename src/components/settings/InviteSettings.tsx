"use client";

import { useEffect, useState } from "react";
import { Copy, Share2, ExternalLink } from "lucide-react";
import { useReferralStore, type ReferralReward } from "@/store/referralStore";
import { offerCodeRedeemUrl } from "@/lib/constants";
import { purchaseReferralMonth, purchasesAvailable } from "@/lib/purchases";

// 紹介（設定の account → invite）。自分の紹介コードを見せて、届いた特典を出す。
// 紹介コードを入れるのは最初の設定（スライド）でだけ。ここでは入れられない。

const REWARD_LABEL: Record<ReferralReward["kind"], string> = {
  grant: "1ヶ月延長しました",
  no_change: "無期限でご利用中のため変更なし",
  promo_offer: "1ヶ月無料（次の更新日から）",
  offer_code: "1ヶ月無料のコード",
  pending_code: "1ヶ月無料のコードを準備中です",
};

/** プロモーションオファーの受け取り。iPhone アプリの中で Apple の確認画面を出す */
function PromoClaim({ r }: { r: ReferralReward }) {
  const { markClaimed, switchToCode } = useReferralStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const native = purchasesAvailable();

  if (r.claimed_at) return <p className="text-[11px] text-muted-foreground">受け取り済み</p>;

  const claim = async () => {
    setBusy(true);
    setMessage(null);
    const result = await purchaseReferralMonth();
    setBusy(false);
    if (result === "ok") await markClaimed(r.id);
    else if (result === "unavailable") setMessage("受け取れませんでした。下の「コードで受け取る」をお試しください");
  };

  const toCode = async () => {
    setBusy(true);
    const ok = await switchToCode(r.id);
    setBusy(false);
    if (!ok) setMessage("切り替えられませんでした。時間をおいてお試しください");
  };

  return (
    <div className="space-y-1.5 pt-0.5">
      {native ? (
        <button
          onClick={claim}
          disabled={busy}
          className="rounded-full bg-foreground text-background text-[12px] px-4 py-2 disabled:opacity-40"
        >
          {busy ? "確認中…" : "1ヶ月無料を受け取る"}
        </button>
      ) : (
        <p className="text-[11px] text-muted-foreground">iPhone アプリの設定 → invite から受け取れます</p>
      )}
      {message && <p className="text-[11px] text-red-500 leading-relaxed">{message}</p>}
      <button onClick={toCode} disabled={busy} className="block text-[10px] text-muted-foreground underline underline-offset-4">
        うまくいかないときはコードで受け取る
      </button>
    </div>
  );
}

function RewardRow({ r }: { r: ReferralReward }) {
  const date = new Date(r.created_at);
  const when = `${date.getMonth() + 1}/${date.getDate()}`;
  const url = r.offer_code ? offerCodeRedeemUrl(r.offer_code) : null;
  return (
    <div className="py-3 border-b border-border/40 space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12px]">{r.role === "referrer" ? "紹介した人が加入" : "紹介コードで加入"}</span>
        <span className="text-[10px] text-muted-foreground tabular-nums">{when}</span>
      </div>
      <p className="text-[11px] text-muted-foreground">{REWARD_LABEL[r.kind]}</p>
      {r.kind === "promo_offer" && <PromoClaim r={r} />}
      {r.kind === "offer_code" && r.offer_code && (
        <div className="flex items-center gap-3 pt-0.5">
          <code className="text-[13px] tracking-widest">{r.offer_code}</code>
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] underline underline-offset-4"
            >
              App Store で受け取る
              <ExternalLink size={11} />
            </a>
          ) : (
            <span className="text-[10px] text-muted-foreground leading-relaxed">
              App Store → アカウント →「ギフトカードまたはコードを使う」で入力
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function InviteSettings() {
  const { status, rewards, ensureCode, loadStatus, loadRewards, processMine } = useReferralStore();
  const [code, setCode] = useState<string | null>(status?.code ?? null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    ensureCode().then((c) => {
      setCode(c);
      setFailed(!c);
    });
    // 1週間たった紹介があれば先に特典を付けてから読む
    processMine().then(() => {
      loadStatus();
      loadRewards();
    });
  }, [ensureCode, loadStatus, loadRewards, processMine]);

  const message = code
    ? `家事と予定を2人で分け合うアプリ Imbrex。最初の設定で紹介コード ${code} を入れて加入すると、1ヶ月分の無料期間が付きます。`
    : "";

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // コピーできない環境。コードは画面に出ているので手で写せる
    }
  };

  const share = async () => {
    if (!code) return;
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ text: message });
        return;
      } catch {
        // キャンセルされた
        return;
      }
    }
    copy();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-[10px] tracking-widest text-muted-foreground uppercase">invite</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          ほかのカップルにこのコードを教えてください。その人が最初の設定でコードを入れて加入し、1週間たつと、
          あなたとその人の両方に1ヶ月分の無料期間が付きます。何人でも紹介できます。
        </p>
        <p className="text-[10px] text-muted-foreground/70 leading-relaxed">
          一緒に使う相手を招待するコードとは別のものです（相手の招待は household から）。
        </p>
      </div>

      <div className="border border-border rounded-2xl px-5 py-5 space-y-4">
        <p className="text-[9px] tracking-[0.3em] text-muted-foreground uppercase">your code</p>
        {failed ? (
          <p className="text-[11px] text-muted-foreground">コードを用意できませんでした（準備中）。</p>
        ) : (
          <p className="text-[28px] tracking-[0.3em] tabular-nums">{code ?? "······"}</p>
        )}
        <div className="flex gap-2">
          <button
            onClick={share}
            disabled={!code}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-full bg-foreground text-background text-[12px] py-2.5 disabled:opacity-40"
          >
            <Share2 size={13} />
            共有
          </button>
          <button
            onClick={copy}
            disabled={!code}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-full border border-border text-[12px] py-2.5 disabled:opacity-40"
          >
            <Copy size={13} />
            {copied ? "コピーしました" : "コピー"}
          </button>
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between mb-1">
          <p className="text-[10px] tracking-widest text-muted-foreground uppercase">rewards</p>
          {status && status.referred_count > 0 && (
            <p className="text-[10px] text-muted-foreground">紹介 {status.referred_count}人</p>
          )}
        </div>
        {(status?.waiting_count ?? 0) > 0 && (
          <p className="text-[11px] text-muted-foreground py-2">
            準備中 {status!.waiting_count}件（加入から1週間後に届きます）
          </p>
        )}
        {rewards.length === 0 ? (
          <p className="text-[11px] text-muted-foreground py-2">まだありません</p>
        ) : (
          rewards.map((r) => <RewardRow key={r.id} r={r} />)
        )}
      </div>
    </div>
  );
}
