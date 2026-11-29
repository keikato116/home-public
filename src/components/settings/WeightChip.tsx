"use client";

// 家事の重さ（ホームの「今月の分担」の点数）。行に余裕が無いので1文字のボタンにして、
// 押すたびに 普(2) → 重(3) → 軽(1) → 無(0) → 普 と切り替える。
// 無 は分担に数えない（精算のような、家事というより2人の手続きのためのもの）。
export const WEIGHT_LABEL: Record<number, string> = { 0: "無", 1: "軽", 2: "普", 3: "重" };
const nextWeight = (w: number) => (w === 2 ? 3 : w === 3 ? 1 : w === 1 ? 0 : 2);

export function WeightChip({ weight, onChange, label }: { weight: number; onChange: (w: number) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(nextWeight(weight))}
      aria-label={`${label}の重さ: ${WEIGHT_LABEL[weight] ?? "普"}`}
      className={
        "w-6 h-6 flex-shrink-0 rounded border text-[11px] leading-none transition-colors " +
        (weight === 3
          ? "bg-foreground text-background border-foreground"
          : weight === 1
            ? "border-border/50 text-muted-foreground/60"
            : weight === 0
              ? "border-dashed border-border text-muted-foreground/60"
              : "border-border text-foreground")
      }
    >
      {WEIGHT_LABEL[weight] ?? "普"}
    </button>
  );
}
