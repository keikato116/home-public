"use client";

import { useCallback, useEffect, useState } from "react";
import { useRecipeStore } from "@/store/recipeStore";
import { useAuthStore } from "@/store/authStore";
import { RecipeCard } from "./RecipeCard";
import { RecipeDetailModal } from "./RecipeDetailModal";
import { AddRecipeModal } from "./AddRecipeModal";
import { CategoryTabs } from "./CategoryTabs";
import { CategoryEditor } from "./CategoryEditor";
import { inCategory } from "@/lib/recipeCategories";
import { Recipe } from "@/types";
import { Check, MoreHorizontal, Plus, Search, X } from "lucide-react";

type SortKey = "times_made_desc" | "times_made_asc" | "cook_time_asc" | "cook_time_desc";

export function RecipeTab() {
  const { householdId, user } = useAuthStore();
  const { load, loadPreset, recipes, loading, loadError, loadingPreset } = useRecipeStore();
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [adding, setAdding] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeSubcategory, setActiveSubcategory] = useState<string | null>(null);
  const [editingCategories, setEditingCategories] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("times_made_desc");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!householdId) return;
    load();
  }, [householdId, load]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = (q
    ? recipes.filter((r) =>
        (r.ingredients ?? "").toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q)
      )
    : recipes.filter((r) => activeCategory !== null && inCategory(r, activeCategory, activeSubcategory))
  ).slice().sort((a, b) => {
    if (sortKey === "times_made_desc") return (b.times_made ?? 0) - (a.times_made ?? 0);
    if (sortKey === "times_made_asc") return (a.times_made ?? 0) - (b.times_made ?? 0);
    if (sortKey === "cook_time_asc") return (a.cook_time_min ?? 9999) - (b.cook_time_min ?? 9999);
    return (b.cook_time_min ?? 0) - (a.cook_time_min ?? 0);
  });

  const handleCategoryChange = useCallback((cat: string, sub: string | null) => {
    setActiveCategory(cat);
    setActiveSubcategory(sub);
  }, []);

  const SORTS: { key: SortKey; label: string }[] = [
    { key: "times_made_desc", label: "よく作る順" },
    { key: "times_made_asc", label: "あまり作らない順" },
    { key: "cook_time_asc", label: "早くできる順" },
    { key: "cook_time_desc", label: "時間がかかる順" },
  ];

  return (
    <div className="flex flex-col h-full py-8">
      {/* 上のバー: 左に件数、右に検索・その他（並べ替えと分類の編集）・追加 */}
      <div className="flex items-center justify-between mb-5 px-7">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[20px] tracking-wide">recipes</h2>
          <span className="text-[11px] text-muted-foreground tabular-nums">{recipes.length}</span>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => { setSearchOpen(o => !o); setSearchQuery(""); }}
            aria-label="材料・料理名で探す"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <Search size={16} />
          </button>
          <div className="relative">
            <button
              onClick={() => setMenuOpen(o => !o)}
              aria-label="並べ替え・分類の編集"
              aria-expanded={menuOpen}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} aria-hidden />
                <div className="absolute right-0 top-7 z-30 w-44 rounded-xl border border-border bg-background shadow-lg py-1.5">
                  <p className="px-4 pt-1 pb-1 text-[9px] tracking-[0.2em] text-muted-foreground uppercase">sort</p>
                  {SORTS.map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => { setSortKey(key); setMenuOpen(false); }}
                      className="w-full flex items-center justify-between px-4 py-2 text-[12px] text-left"
                    >
                      {label}
                      {sortKey === key && <Check size={13} />}
                    </button>
                  ))}
                  <div className="my-1.5 border-t border-border" />
                  <button
                    onClick={() => { setEditingCategories(true); setMenuOpen(false); }}
                    className="w-full px-4 py-2 text-[12px] text-left"
                  >
                    分類を編集
                  </button>
                </div>
              </>
            )}
          </div>
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 text-[12px] tracking-wider hover:opacity-70 transition-opacity"
          >
            <Plus size={14} />
            add
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="flex items-center gap-2 px-7 pb-3">
          <input
            autoFocus
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { setSearchOpen(false); setSearchQuery(""); } }}
            placeholder="材料・料理名"
            className="flex-1 border border-border rounded-full px-4 py-1.5 text-[12px] outline-none placeholder:text-muted-foreground"
          />
          <button onClick={() => { setSearchOpen(false); setSearchQuery(""); }} className="text-muted-foreground">
            <X size={13} />
          </button>
        </div>
      )}

      {!searchOpen && (
        <CategoryTabs
          recipes={recipes}
          category={activeCategory}
          subcategory={activeSubcategory}
          onChange={handleCategoryChange}
        />
      )}

      {loading && <p className="text-[11px] text-muted-foreground px-7 pt-4">loading...</p>}
      {loadError && <p className="text-[11px] text-red-500 break-all px-7 pt-4">{loadError}</p>}

      {/* 1品も無いときだけ、見本のレシピを入れる入口を出す */}
      {!loading && !loadError && recipes.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 px-7 text-center">
          <p className="text-[12px] text-muted-foreground">まだレシピがありません</p>
          <button
            onClick={() => householdId && user && loadPreset(user.id)}
            disabled={loadingPreset}
            className="text-[11px] tracking-wider border border-border rounded-full px-4 py-1.5 disabled:opacity-40"
          >
            {loadingPreset ? "loading..." : "見本のレシピを入れる"}
          </button>
        </div>
      )}
      {!loading && !loadError && recipes.length > 0 && filtered.length === 0 && (
        <p className="text-[11px] text-muted-foreground px-7 pt-4">{q ? "見つかりませんでした" : "この分類のレシピはありません"}</p>
      )}

      {recipes.length > 0 && (
        <div className="flex-1 overflow-y-auto px-7 pt-2">
          {filtered.map((r) => (
            <RecipeCard key={r.id} recipe={r} onClick={() => setSelected(r)} />
          ))}
        </div>
      )}

      {selected && <RecipeDetailModal recipe={selected} onClose={() => setSelected(null)} />}
      {adding && <AddRecipeModal onClose={() => setAdding(false)} />}
      {editingCategories && <CategoryEditor onClose={() => setEditingCategories(false)} />}
    </div>
  );
}
