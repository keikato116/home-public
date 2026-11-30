"use client";

import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";
import { useTodoStore } from "@/store/todoStore";
import { RoutineDefinition } from "@/types";

interface SettingsState {
  routineDefinitions: RoutineDefinition[];
  loading: boolean;
  load: (householdId: string) => Promise<void>;
  addRoutine: (householdId: string, def: Omit<RoutineDefinition, "id" | "household_id" | "order">) => Promise<void>;
  deleteRoutine: (id: string) => Promise<void>;
  /** 通知時刻を設定する。null にするとその家事は通知しない（既定の時刻は無い）。 */
  setRoutineNotifyAt: (id: string, notifyAt: string | null) => Promise<void>;
  /** 家事の重さ（1 軽い / 2 普通 / 3 重い）。失敗したら元に戻してエラーを投げる */
  setRoutineWeight: (id: string, weight: number) => Promise<void>;
  /** 重さ・間隔などをまとめて変える。失敗したら元に戻してエラーを投げる */
  updateRoutine: (id: string, patch: Partial<Pick<RoutineDefinition, "weight" | "interval_weeks" | "anchor_date" | "label" | "day_of_week">>) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  routineDefinitions: [],
  loading: false,

  load: async (householdId) => {
    set({ loading: true });
    try {
      const supabase = createClient();
      await ensureSession();
      const { data } = await supabase
        .from("routine_definitions")
        .select("*")
        .eq("household_id", householdId)
        .order("order");
      set({ routineDefinitions: (data ?? []) as RoutineDefinition[], loading: false });
    } catch {
      set({ loading: false });
    }
  },

  addRoutine: async (householdId, def) => {
    const supabase = createClient();
    await ensureSession();
    // 重さ・間隔が既定（普・毎週）なら列を送らない。それらの列を足すマイグレーションの
    // 前でも、家事の追加が失敗しないように
    const { weight, interval_weeks, anchor_date, ...rest } = def;
    const row: Record<string, unknown> = { ...rest };
    if (weight !== undefined && weight !== 2) row.weight = weight;
    if (interval_weeks !== undefined && interval_weeks > 1) {
      row.interval_weeks = interval_weeks;
      row.anchor_date = anchor_date ?? null;
    }
    const { data } = await supabase
      .from("routine_definitions")
      .insert({ household_id: householdId, ...row, order: 0 })
      .select()
      .single();
    if (data) set((s) => ({ routineDefinitions: [...s.routineDefinitions, data as RoutineDefinition] }));
  },

  setRoutineNotifyAt: async (id, notifyAt) => {
    const supabase = createClient();
    await ensureSession();
    await supabase.from("routine_definitions").update({ notify_at: notifyAt }).eq("id", id);
    set((s) => ({
      routineDefinitions: s.routineDefinitions.map((r) =>
        r.id === id ? { ...r, notify_at: notifyAt } : r
      ),
    }));
    // 同じ行を todoStore も持っている。通知の予約は home タブが todoStore を見て
    // 組み直すので、ここを更新しないと、設定で時刻を変えたあと home に戻った時点で
    // 古い時刻で予約し直されてしまう（タブは表示のたびに作り直される）。
    // realtime で伝わりそうに見えるが、routine_definitions は publication に
    // 入っていないので届かない。
    useTodoStore.setState((s) => ({
      routineDefinitions: s.routineDefinitions.map((r) =>
        r.id === id ? { ...r, notify_at: notifyAt } : r
      ),
    }));
  },

  setRoutineWeight: (id, weight) => get().updateRoutine(id, { weight }),

  updateRoutine: async (id, patch) => {
    const apply = (p: Partial<RoutineDefinition>) => {
      set((s) => ({
        routineDefinitions: s.routineDefinitions.map((r) => (r.id === id ? { ...r, ...p } : r)),
      }));
      // ホーム（todoStore）も同じ行を持っているので合わせる
      useTodoStore.setState((s) => ({
        routineDefinitions: s.routineDefinitions.map((r) => (r.id === id ? { ...r, ...p } : r)),
      }));
    };
    const current = get().routineDefinitions.find((r) => r.id === id);
    const before = Object.fromEntries(
      Object.keys(patch).map((k) => [k, current?.[k as keyof RoutineDefinition]])
    ) as Partial<RoutineDefinition>;
    apply(patch);  // 先に画面へ
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("routine_definitions").update(patch).eq("id", id);
    if (error) {
      apply(before);
      throw error;
    }
  },

  deleteRoutine: async (id) => {
    const supabase = createClient();
    await ensureSession();
    await supabase.from("routine_definitions").delete().eq("id", id);
    set((s) => ({ routineDefinitions: s.routineDefinitions.filter((r) => r.id !== id) }));
  },
}));
