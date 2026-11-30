"use client";

import { useEffect, useMemo } from "react";
import { Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRecipeCategoryStore } from "@/store/recipeCategoryStore";
import { categoryTabs, subcategoryTabs, tabLabel } from "@/lib/recipeCategories";
import type { Recipe } from "@/types";

// レシピの分類のタブ（上の段と下の段）。レシピのタブと、献立でレシピを選ぶ画面で使う。
// 分類は世帯で共有していて、編集すると両方に反映される。

interface Props {
  recipes: Pick<Recipe, "category" | "subcategory">[];
  category: string | null;
  subcategory: string | null;
  onChange: (category: string, subcategory: string | null) => void;
  /** 渡すと、上の段の最後に分類の編集ボタンを出す */
  onEdit?: () => void;
}

// 上の段は文字だけのタブ（選んだものに下線）、下の段はさらに小さい文字の切り替え。
// 枠や塗りつぶしは使わない（並ぶと重たく見えるので）
const topTab = (active: boolean) =>
  cn(
    "shrink-0 pb-1.5 text-[13px] tracking-wide border-b-2 transition-colors",
    active ? "text-foreground border-foreground" : "text-muted-foreground border-transparent hover:text-foreground"
  );
const subTab = (active: boolean) =>
  cn(
    "shrink-0 text-[11px] tracking-wide transition-colors",
    active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
  );

export function CategoryTabs({ recipes, category, subcategory, onChange, onEdit }: Props) {
  const { tree, loaded, load } = useRecipeCategoryStore();

  useEffect(() => {
    if (!loaded) load();
  }, [loaded, load]);

  const tabs = useMemo(() => categoryTabs(tree, recipes), [tree, recipes]);
  // 選んでいた分類が消えた・名前が変わったら、先頭に戻す
  const active = category && tabs.includes(category) ? category : tabs[0] ?? null;
  useEffect(() => {
    if (active && active !== category) onChange(active, null);
  }, [active, category, onChange]);

  const subs = useMemo(() => (active ? subcategoryTabs(tree, recipes, active) : []), [tree, recipes, active]);

  return (
    <>
      <div className="flex gap-5 overflow-x-auto px-7 scrollbar-hide border-b border-border/40">
        {tabs.map((tab) => (
          <button key={tab} onClick={() => onChange(tab, null)} className={topTab(active === tab)}>
            {tabLabel(tab)}
          </button>
        ))}
        {onEdit && (
          <button
            onClick={onEdit}
            aria-label="分類を編集"
            className="shrink-0 flex items-center pb-1.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            <Settings2 size={13} />
          </button>
        )}
      </div>

      {active && subs.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto px-7 pt-3 scrollbar-hide">
          <button onClick={() => onChange(active, null)} className={subTab(!subcategory)}>all</button>
          {subs.map((sub) => (
            <span key={sub} className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-muted-foreground" aria-hidden>·</span>
              <button onClick={() => onChange(active, sub)} className={subTab(subcategory === sub)}>
                {sub}
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  );
}
