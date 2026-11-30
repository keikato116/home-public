"use client";

import { Recipe } from "@/types";

// レシピ一覧の1行。写真は出さない（一覧で探すのは名前なので、写真は詳細でだけ見せる）。
// 左に料理名、右に調理時間と作った回数。

interface Props {
  recipe: Recipe;
  onClick: () => void;
}

export function RecipeCard({ recipe, onClick }: Props) {
  const meta = [
    recipe.cook_time_min ? `${recipe.cook_time_min} min` : null,
    (recipe.times_made ?? 0) > 0 ? `${recipe.times_made}×` : null,
  ].filter(Boolean).join(" · ");

  return (
    <button
      onClick={onClick}
      className="w-full flex items-baseline gap-3 py-3.5 border-b border-border/40 text-left active:opacity-60 transition-opacity"
    >
      <span className="flex-1 min-w-0 text-[14px] leading-snug truncate">{recipe.title}</span>
      {meta && (
        <span className="flex-shrink-0 text-[10px] text-muted-foreground tabular-nums tracking-wide">{meta}</span>
      )}
    </button>
  );
}
