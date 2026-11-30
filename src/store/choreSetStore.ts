"use client";

import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";

// 家事のセット（例: 自炊 = 買い出し・調理・片付け（食洗機））。世帯で共有。
// ホームの CHORES の「+ add」で押すと、中の家事がその日の一度きりの家事としてまとめて入る。

export interface ChoreSetItem {
  label: string;
  /** 重さ 0 無 / 1 軽 / 2 普 / 3 重 */
  weight: number;
}

export interface ChoreSet {
  id: string;
  household_id: string;
  name: string;
  items: ChoreSetItem[];
  position: number;
  created_at: string;
}

/** 最初の一歩用に入れられるセット */
export const PRESET_CHORE_SETS: { name: string; items: ChoreSetItem[] }[] = [
  {
    name: "自炊",
    items: [
      { label: "買い出し", weight: 2 },
      { label: "調理", weight: 2 },
      { label: "片付け（食洗機）", weight: 2 },
    ],
  },
];

interface State {
  sets: ChoreSet[];
  loaded: boolean;
  /** 読めなかった（マイグレーション前など） */
  error: string | null;
  load: (householdId: string) => Promise<void>;
  /** 失敗したら理由を返す。id があれば更新 */
  save: (householdId: string, name: string, items: ChoreSetItem[], id?: string) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
}

const COLUMNS = "id, household_id, name, items, position, created_at";

function messageFor(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "セットを変えるには加入が必要です";
  if (error.code === "42P01" || error.message?.includes("chore_sets")) return "セットはまだ使えません（準備中）";
  if (error.code === "23514") return "名前は1〜20文字、家事は1〜20件で入れてください";
  return "保存できませんでした。時間をおいてお試しください";
}

/** 空の行を落とし、名前の前後の空白を取る */
export function cleanItems(items: ChoreSetItem[]): ChoreSetItem[] {
  return items
    .map((i) => ({ label: i.label.trim(), weight: [0, 1, 2, 3].includes(i.weight) ? i.weight : 2 }))
    .filter((i) => i.label.length > 0);
}

export const useChoreSetStore = create<State>((set, get) => ({
  sets: [],
  loaded: false,
  error: null,

  load: async (householdId) => {
    const supabase = createClient();
    await ensureSession();
    const { data, error } = await supabase
      .from("chore_sets")
      .select(COLUMNS)
      .eq("household_id", householdId)
      .order("position")
      .order("created_at");
    if (error) {
      set({ loaded: true, error: messageFor(error) });
      return;
    }
    set({ sets: (data ?? []) as ChoreSet[], loaded: true, error: null });
  },

  save: async (householdId, name, items, id) => {
    const clean = cleanItems(items);
    if (!name.trim() || name.trim().length > 20) return "名前は1〜20文字で入れてください";
    if (clean.length === 0) return "家事を1つ以上入れてください";
    const supabase = createClient();
    await ensureSession();
    const row = { name: name.trim(), items: clean };
    const position = get().sets.reduce((m, s) => Math.max(m, s.position), 0) + 1;
    const res = id
      ? await supabase.from("chore_sets").update(row).eq("id", id).select(COLUMNS).single()
      : await supabase.from("chore_sets").insert({ ...row, household_id: householdId, position }).select(COLUMNS).single();
    if (res.error || !res.data) return messageFor(res.error ?? {});
    const saved = res.data as ChoreSet;
    set({ sets: id ? get().sets.map((s) => (s.id === id ? saved : s)) : [...get().sets, saved] });
    return null;
  },

  remove: async (id) => {
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("chore_sets").delete().eq("id", id);
    if (error) return messageFor(error);
    set({ sets: get().sets.filter((s) => s.id !== id) });
    return null;
  },
}));
