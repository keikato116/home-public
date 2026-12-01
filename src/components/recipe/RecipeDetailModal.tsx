"use client";

import { useState } from "react";
import { Recipe } from "@/types";
import { useRecipeStore } from "@/store/recipeStore";
import { useRecipeCategoryStore } from "@/store/recipeCategoryStore";
import { categoryChoices, subcategoryChoices } from "@/lib/recipeCategories";
import { ExternalLink, X, Loader2, Pencil, Check } from "lucide-react";
import { stepLines, hostOf, safeExternalUrl } from "@/lib/recipeSteps";
import { ingredientLines } from "@/lib/recipeIngredients";
import { RecipePhoto } from "./RecipePhoto";
import { ZoomablePhoto } from "./ZoomablePhoto";
import { cn } from "@/lib/utils";

interface Props {
  recipe: Recipe;
  onClose: () => void;
}

const VAGUE = ["適量", "少々", "お好みで", "適宜", "少量", "ひとつまみ"];

function evalNum(s: string): number {
  const mixed = s.match(/^(\d+)・(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return Number(s);
}

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n);
  const fracs: [number, string][] = [
    [1 / 6, "1/6"], [1 / 4, "1/4"], [1 / 3, "1/3"], [1 / 2, "1/2"],
    [2 / 3, "2/3"], [3 / 4, "3/4"], [5 / 6, "5/6"],
  ];
  for (const [val, str] of fracs) {
    if (Math.abs(n - val) < 0.02) return str;
  }
  const whole = Math.floor(n);
  const rem = n - whole;
  if (whole > 0) {
    for (const [val, str] of fracs) {
      if (Math.abs(rem - val) < 0.02) return `${whole}・${str}`;
    }
  }
  return String(Math.round(n * 10) / 10);
}

function scaleIngredients(text: string, ratio: number): string {
  return text
    .split("\n")
    .map((line) => {
      if (VAGUE.some((w) => line.includes(w))) return line;
      return line.replace(/\d+・\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?/g, (m) =>
        fmtNum(evalNum(m) * ratio)
      );
    })
    .join("\n");
}

/** "2026-11-25" → 今年なら "11/25"、それ以外は "2025/11/25" */
function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return y === new Date().getFullYear() ? `${m}/${d}` : `${y}/${m}/${d}`;
}

export function RecipeDetailModal({ recipe, onClose }: Props) {
  const { deleteRecipe, recordMade, unrecordMade, updateRecipe } = useRecipeStore();
  const categoryTree = useRecipeCategoryStore((s) => s.tree);
  const [targetServings, setTargetServings] = useState<number>(recipe.servings ?? 2);
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCategory, setEditCategory] = useState(recipe.category ?? "");
  const [editSubcategory, setEditSubcategory] = useState(recipe.subcategory ?? "");
  const [editIngredients, setEditIngredients] = useState(recipe.ingredients ?? "");
  const [editSteps, setEditSteps] = useState(recipe.steps ?? "");
  const [editMemo, setEditMemo] = useState(recipe.memo ?? "");
  const [editServings, setEditServings] = useState<string>(recipe.servings != null ? String(recipe.servings) : "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteRecipe(recipe.id);
      onClose();
    } catch (e: unknown) {
      setDeleteError(e instanceof Error ? e.message : "delete failed");
      setDeleting(false);
    }
  };

  const handleMadeIt = async () => {
    setRecording(true);
    await recordMade(recipe.id);
    setRecording(false);
  };

  const handleUndoMade = async () => {
    setRecording(true);
    await unrecordMade(recipe.id);
    setRecording(false);
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await updateRecipe(recipe.id, {
        category: editCategory || null,
        subcategory: editSubcategory || null,
        ingredients: editIngredients || null,
        steps: editSteps || null,
        memo: editMemo || null,
        servings: editServings ? Number(editServings) : null,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const categories = categoryChoices(categoryTree, editCategory || null);
  const subs = subcategoryChoices(categoryTree, editCategory || null, editSubcategory || null);
  const subcategories = subs.length > 0 ? subs : null;
  // http / https 以外のリンクは出さない（相手が書いたレシピの url もここに来る）
  const sourceUrl = safeExternalUrl(recipe.url);

  const photos = [recipe.thumbnail_url, ...(recipe.photo_urls ?? [])].filter((u): u is string => !!u);
  const meta = [
    [recipe.category, recipe.subcategory].filter(Boolean).join(" · "),
    recipe.cook_time_min ? `${recipe.cook_time_min} min` : null,
  ].filter(Boolean).join("  ·  ");

  const ratio = recipe.servings ? targetServings / recipe.servings : 1;
  const displayIngredients =
    recipe.ingredients && recipe.servings && targetServings !== recipe.servings
      ? scaleIngredients(recipe.ingredients, ratio)
      : recipe.ingredients;

  return (
    <div className="fixed inset-0 bg-background z-50 flex flex-col">
      <div className="flex-1 overflow-y-auto">
        {/* 閉じる・編集は上に固定（写真が大きいとスクロールしても届くように） */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 pt-4 pb-2 bg-background">
          <button onClick={onClose} aria-label="閉じる" className="w-8 h-8 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground">
            <X size={18} />
          </button>
          <button
            onClick={() => setEditing(e => !e)}
            className="flex items-center gap-1.5 text-[11px] tracking-wider text-muted-foreground hover:text-foreground"
          >
            <Pencil size={11} />
            {editing ? "editing" : "edit"}
          </button>
        </div>

        {/* 料理名 → 作った記録 → 材料 → 写真 → 作り方 */}
        <div className="px-7 pt-2 pb-4 space-y-1.5">
          <h2 className="text-[22px] tracking-wide leading-snug">{recipe.title}</h2>
          {meta && <p className="text-[11px] text-muted-foreground tracking-wide">{meta}</p>}
        </div>

        <div className="px-7 pb-4">
          {/* 作った記録。左に回数と最後に作った日、右に記録するボタン */}
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[15px] tabular-nums leading-tight">
                {recipe.times_made ?? 0}
                <span className="ml-1 text-[11px] text-muted-foreground">times made</span>
              </p>
              {recipe.last_made_at && (
                <p className="text-[11px] text-muted-foreground mt-0.5">last {shortDate(recipe.last_made_at)}</p>
              )}
            </div>
            {(recipe.times_made ?? 0) > 0 && (
              <button
                onClick={handleUndoMade}
                disabled={recording}
                className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full border border-border text-[14px] leading-none text-muted-foreground disabled:opacity-40"
                aria-label="1回取り消す"
              >
                −
              </button>
            )}
            <button
              onClick={handleMadeIt}
              disabled={recording}
              className="flex-shrink-0 flex items-center gap-1.5 rounded-full bg-foreground text-background text-[12px] tracking-wider px-5 py-2 disabled:opacity-40"
            >
              {recording ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              made it
            </button>
          </div>
        </div>

        <div className="px-7 pt-3 pb-10 space-y-7">
          {editing && (
            <div className="space-y-4 bg-muted/30 rounded-xl px-4 py-4">
              <div className="flex gap-3">
                <select
                  value={editCategory}
                  onChange={(e) => { setEditCategory(e.target.value); setEditSubcategory(""); }}
                  className="bg-transparent border-b border-foreground/40 pb-0.5 text-[11px] focus:outline-none pr-2"
                >
                  <option value="">—</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                {subcategories && (
                  <select
                    value={editSubcategory}
                    onChange={(e) => setEditSubcategory(e.target.value)}
                    className="bg-transparent border-b border-foreground/40 pb-0.5 text-[11px] focus:outline-none pr-2"
                  >
                    <option value="">—</option>
                    {subcategories.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-muted-foreground uppercase mb-1">servings</p>
                <input
                  type="number"
                  min={1}
                  value={editServings}
                  onChange={(e) => setEditServings(e.target.value)}
                  className="w-14 bg-transparent border-b border-foreground/40 pb-0.5 text-[12px] focus:outline-none text-center"
                />
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-muted-foreground uppercase mb-1">ingredients</p>
                <textarea
                  value={editIngredients}
                  onChange={(e) => setEditIngredients(e.target.value)}
                  rows={6}
                  className="w-full bg-background rounded px-2 py-1.5 text-[12px] leading-relaxed focus:outline-none resize-none"
                />
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-muted-foreground uppercase mb-1">steps（1行に1手順）</p>
                <textarea
                  value={editSteps}
                  onChange={(e) => setEditSteps(e.target.value)}
                  rows={8}
                  className="w-full bg-background rounded px-2 py-1.5 text-[12px] leading-relaxed focus:outline-none resize-none"
                />
              </div>
              <div>
                <p className="text-[9px] tracking-widest text-muted-foreground uppercase mb-1">memo</p>
                <textarea
                  value={editMemo}
                  onChange={(e) => setEditMemo(e.target.value)}
                  rows={3}
                  className="w-full bg-background rounded px-2 py-1.5 text-[12px] leading-relaxed focus:outline-none resize-none"
                />
              </div>
            </div>
          )}

          {sourceUrl && (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              <ExternalLink size={11} />
              <span className="truncate">元のページを開く（{hostOf(sourceUrl)}）</span>
            </a>
          )}

          {recipe.ingredients && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-[10px] tracking-widest text-muted-foreground uppercase">ingredients</p>
                {/* 人数を変えると分量を計算し直す（元の人数に戻すときは数字を押す） */}
                {recipe.servings && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTargetServings((n) => Math.max(1, n - 1))}
                      disabled={targetServings <= 1}
                      className="w-6 h-6 flex items-center justify-center rounded-full border border-border text-[13px] leading-none disabled:opacity-30"
                      aria-label="1人分減らす"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetServings(recipe.servings!)}
                      className={cn(
                        "min-w-[3.5rem] text-center text-[12px] tabular-nums",
                        targetServings !== recipe.servings && "underline underline-offset-4",
                      )}
                      aria-label="元の人数に戻す"
                    >
                      {targetServings} servings
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetServings((n) => Math.min(20, n + 1))}
                      className="w-6 h-6 flex items-center justify-center rounded-full border border-border text-[13px] leading-none"
                      aria-label="1人分増やす"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              {/* 1行に1つ。左に材料名、右に分量（取り込んだときに1段落につながっていても分ける） */}
              <ul className="divide-y divide-border/40 border-y border-border/40">
                {ingredientLines(displayIngredients ?? "").map((line, i) =>
                  line.amount ? (
                    <li key={i} className="flex items-baseline gap-4 py-2.5">
                      <span className="flex-1 min-w-0 text-[13px] leading-snug">{line.name}</span>
                      <span className="flex-shrink-0 max-w-[45%] text-right text-[12px] text-muted-foreground tabular-nums leading-snug">
                        {line.amount}
                      </span>
                    </li>
                  ) : (
                    <li key={i} className="pt-3 pb-1.5 text-[11px] tracking-wide text-muted-foreground">{line.name}</li>
                  ),
                )}
              </ul>
            </div>
          )}

          {/* 写真は材料の下（複数あれば横にスワイプ） */}
          {photos.length > 0 && (
            <div className="-mx-7 flex gap-2 overflow-x-auto snap-x snap-mandatory px-7 pb-1 scrollbar-hide">
              {photos.map((url, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setZoomedPhoto(url)}
                  className={cn("snap-center shrink-0", photos.length > 1 ? "w-[85%]" : "w-full")}
                >
                  <RecipePhoto
                    src={url}
                    alt={recipe.title}
                    className="w-full aspect-[4/3] object-cover rounded-2xl"
                    placeholderClassName="w-full aspect-[4/3] rounded-2xl bg-muted"
                  />
                </button>
              ))}
            </div>
          )}

          {recipe.steps && (
            <div>
              <p className="text-[10px] tracking-widest text-muted-foreground uppercase mb-3">steps</p>
              <ol className="space-y-2.5">
                {stepLines(recipe.steps).map((step, i) =>
                  step.heading ? (
                    <li key={i} className="text-[11px] text-muted-foreground pt-1">{step.text}</li>
                  ) : (
                    <li key={i} className="flex gap-3 text-[13px] leading-relaxed">
                      <span className="text-muted-foreground tabular-nums flex-shrink-0 w-4 text-right">{step.n}</span>
                      <span>{step.text}</span>
                    </li>
                  )
                )}
              </ol>
            </div>
          )}

          {recipe.memo && !editing && (
            <div>
              <p className="text-[10px] tracking-widest text-muted-foreground uppercase mb-2">memo</p>
              <p className="text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground">{recipe.memo}</p>
            </div>
          )}

          {zoomedPhoto && <ZoomablePhoto src={zoomedPhoto} onClose={() => setZoomedPhoto(null)} />}

          {deleteError && <p className="text-[11px] text-red-500">{deleteError}</p>}
          {confirmDelete ? (
            <div className="flex items-center gap-4">
              <p className="text-[11px] text-muted-foreground">delete this recipe?</p>
              <button onClick={handleDelete} disabled={deleting} className="text-[11px] text-red-500 tracking-wider disabled:opacity-40">
                {deleting ? "deleting..." : "yes"}
              </button>
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="text-[11px] text-muted-foreground tracking-wider">cancel</button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="text-[11px] text-muted-foreground hover:text-red-500 transition-colors tracking-wider"
            >
              delete
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="flex gap-3 px-7 py-4 border-t border-border/30">
          <button
            onClick={handleSaveEdit}
            disabled={saving}
            className="flex items-center gap-1.5 text-[12px] bg-foreground text-background rounded px-4 py-2 disabled:opacity-40"
          >
            {saving ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
            save
          </button>
          <button
            onClick={() => { setEditing(false); setEditIngredients(recipe.ingredients ?? ""); setEditSteps(recipe.steps ?? ""); setEditMemo(recipe.memo ?? ""); setEditServings(recipe.servings != null ? String(recipe.servings) : ""); }}
            className="text-[12px] text-muted-foreground px-4 py-2"
          >
            cancel
          </button>
        </div>
      )}


    </div>
  );
}
