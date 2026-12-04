"use client";

import { create } from "zustand";
import { toDateStr } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import { RoutineDefinition, RoutineTodo, SharedTodo } from "@/types";
import { ensureSession } from "@/lib/supabase/helpers";
import { getTodaysRoutines, getLastScheduledDate } from "@/lib/routine";
import { readSnapshot, writeSnapshot } from "@/lib/snapshot";
import { useAuthStore } from "@/store/authStore";

/** 端末に控える前回の内容（lib/snapshot.ts） */
interface TodoSnapshot {
  date: string;
  defs: RoutineDefinition[];
  completed: string[];
  skipped?: string[];
  completedBy: Record<string, string>;
  names: Record<string, string>;
  overdue: string[];
  todos: SharedTodo[];
}

interface TodoState {
  routineDefinitions: RoutineDefinition[];
  completedRoutineIds: Set<string>;
  /** 今日の分を「今回だけスキップ」した家事（completedRoutineIds にも入っている） */
  skippedRoutineIds: Set<string>;
  completedByMap: Record<string, string>; // definitionId → display name
  memberNameMap: Record<string, string>;  // userId → display name
  overdueIds: Set<string>;
  urgentTodos: SharedTodo[];
  loading: boolean;
  /** チェックの保存が終わるたびに増える。今月の分担はこれを見て読み直す
   *  （画面のチェックは保存より先に変わるので、それを見ると保存前の記録を読んでしまう） */
  completionsVersion: number;
  todaysRoutines: () => RoutineTodo[];
  load: (householdId: string) => Promise<void>;
  markRoutineDone: (householdId: string, definitionId: string) => Promise<void>;
  markRoutineUndone: (householdId: string, definitionId: string) => Promise<void>;
  /** 毎週・毎月の家事を今回だけ飛ばす（設定の登録は残す）。分担には数えない */
  markRoutineSkipped: (householdId: string, definitionId: string) => Promise<void>;
  addUrgentTodo: (householdId: string, label: string, userId: string) => Promise<void>;
  toggleUrgentTodo: (id: string, done: boolean) => Promise<void>;
  deleteUrgentTodo: (id: string) => Promise<void>;
  addChore: (householdId: string, label: string, repeat: boolean, dayOfWeek?: number, dueDate?: string, userId?: string | null, weight?: number) => Promise<void>;
  deleteChore: (id: string) => Promise<void>;
  subscribeRealtime: (householdId: string) => () => void;
}

export const useTodoStore = create<TodoState>((set, get) => ({
  routineDefinitions: [],
  completedRoutineIds: new Set(),
  skippedRoutineIds: new Set(),
  completedByMap: {},
  memberNameMap: {},
  overdueIds: new Set(),
  urgentTodos: [],
  loading: false,
  completionsVersion: 0,

  todaysRoutines: () => {
    const today = new Date();
    const todayDefs = getTodaysRoutines(get().routineDefinitions, today);
    const completed = get().completedRoutineIds;
    const overdue = get().overdueIds;
    const todayIds = new Set(todayDefs.map((d) => d.id));

    const todayItems: RoutineTodo[] = todayDefs.map((d) => ({
      ...d, done: completed.has(d.id), overdue: false,
    }));
    const overdueItems: RoutineTodo[] = get().routineDefinitions
      .filter((d) => overdue.has(d.id) && !todayIds.has(d.id))
      .map((d) => ({ ...d, done: completed.has(d.id), overdue: true }));

    return [...overdueItems, ...todayItems];
  },

  load: async (householdId) => {
    // 前回の内容があれば先に出す（今日のチェックは同じ日の控えだけ使う）。最新は下で読み直す
    if (get().routineDefinitions.length === 0) {
      const snap = readSnapshot<TodoSnapshot>(`todo:${householdId}`);
      if (snap) {
        const sameDay = snap.date === toDateStr(new Date());
        set({
          routineDefinitions: snap.defs,
          completedRoutineIds: new Set(sameDay ? snap.completed : []),
          skippedRoutineIds: new Set(sameDay ? snap.skipped ?? [] : []),
          completedByMap: sameDay ? snap.completedBy : {},
          memberNameMap: snap.names,
          overdueIds: new Set(snap.overdue),
          urgentTodos: snap.todos,
        });
      }
    }
    set({ loading: get().routineDefinitions.length === 0 });
    try {
    const supabase = createClient();
    await ensureSession();
    const today = toDateStr(new Date());

    const [defsRes, compsRes, todosRes, membersRes] = await Promise.all([
      supabase.from("routine_definitions").select("*").eq("household_id", householdId).order("order"),
      // skipped 列（2026-12-04_chore_skip.sql）の前でも読めるよう * で取る
      supabase.from("routine_completions").select("*").eq("household_id", householdId).eq("completed_on", today),
      supabase.from("shared_todos").select("*").eq("household_id", householdId).order("order"),
      supabase.from("member_profiles").select("user_id, display_name").eq("household_id", householdId),
    ]);

    const memberNameMap: Record<string, string> = {};
    for (const m of membersRes.data ?? []) {
      memberNameMap[m.user_id] = (m.display_name ?? "").split(" ")[0];
    }

    const defs = (defsRes.data ?? []) as RoutineDefinition[];
    const completedIds = new Set<string>();
    const skippedIds = new Set<string>();
    const completedByMap: Record<string, string> = {};
    for (const c of (compsRes.data ?? []) as { definition_id: string; completed_by: string | null; skipped?: boolean }[]) {
      completedIds.add(c.definition_id);
      if (c.skipped) skippedIds.add(c.definition_id);
      if (c.completed_by && memberNameMap[c.completed_by]) {
        completedByMap[c.definition_id] = memberNameMap[c.completed_by];
      }
    }

    // 持ち越し: 予定の日を過ぎてもチェックされなかった家事。今日のホームに赤字で出す。
    // 判定は「今日より前に」チェックされたかどうかで行い、今日チェックしたものは
    // 消さずに「済み」として今日の一覧に残す（チェックした途端に消えると分かりにくい）。
    //   ・once     … 期日を過ぎていて、今日より前にチェックされていない
    //   ・weekly / monthly … 直近の予定の日から昨日までにチェックされていない
    //     （次の予定の日が来たら、普通の家事として出る）
    //   ・daily    … 毎日出るので持ち越さない
    // 日付は端末の日付（toDateStr）。toISODate は UTC なので、日本の朝9時前は前日になる。
    const overdueIds = new Set<string>();
    const now = new Date();
    const todayStr = toDateStr(now);

    const onceDefs = defs.filter((d) => d.frequency === "once");
    const periodicEntries: { id: string; lastDate: string }[] = [];
    for (const def of defs.filter((d) => d.frequency === "weekly" || d.frequency === "monthly")) {
      const last = getLastScheduledDate(def, now);
      if (!last) continue;
      // 予定の日の前日にチェックした分も「済み」に数える。前倒しでやった分と、以前の版が
      // 朝9時前のチェックを前日の日付で記録していた分（UTC のずれ）を取りこぼさないため。
      const d = new Date(`${last}T00:00:00`);
      d.setDate(d.getDate() - 1);
      periodicEntries.push({ id: def.id, lastDate: toDateStr(d) });
    }

    const [onceRes, pastRes] = await Promise.all([
      onceDefs.length > 0
        ? supabase
            .from("routine_completions")
            .select("definition_id, completed_by, completed_on")
            .eq("household_id", householdId)
            .in("definition_id", onceDefs.map((d) => d.id))
        : Promise.resolve({ data: [] }),
      periodicEntries.length > 0
        ? supabase
            .from("routine_completions")
            .select("definition_id, completed_on")
            .eq("household_id", householdId)
            .in("definition_id", periodicEntries.map((e) => e.id))
            .gte("completed_on", periodicEntries.reduce((m, e) => (e.lastDate < m ? e.lastDate : m), periodicEntries[0].lastDate))
            .lt("completed_on", todayStr)
        : Promise.resolve({ data: [] }),
    ]);

    // 一度きりの家事は、いつチェックしても「済み」
    const onceDoneBefore = new Set<string>();
    for (const c of (onceRes.data ?? []) as { definition_id: string; completed_by: string | null; completed_on: string }[]) {
      completedIds.add(c.definition_id);
      if (c.completed_by && memberNameMap[c.completed_by]) {
        completedByMap[c.definition_id] = memberNameMap[c.completed_by];
      }
      if (c.completed_on < todayStr) onceDoneBefore.add(c.definition_id);
    }
    for (const def of onceDefs) {
      if (def.due_date && def.due_date < todayStr && !onceDoneBefore.has(def.id)) overdueIds.add(def.id);
    }

    const pastComps = (pastRes.data ?? []) as { definition_id: string; completed_on: string }[];
    for (const { id, lastDate } of periodicEntries) {
      const doneSince = pastComps.some((c) => c.definition_id === id && c.completed_on >= lastDate);
      if (!doneSince) overdueIds.add(id);
    }

    set({
      routineDefinitions: defs,
      completedRoutineIds: completedIds,
      skippedRoutineIds: skippedIds,
      completedByMap,
      memberNameMap,
      overdueIds,
      urgentTodos: (todosRes.data ?? []) as SharedTodo[],
      loading: false,
    });
    set((s) => ({ completionsVersion: s.completionsVersion + 1 }));
    writeSnapshot(`todo:${householdId}`, {
      date: todayStr,
      defs,
      completed: Array.from(completedIds),
      skipped: Array.from(skippedIds),
      completedBy: completedByMap,
      names: memberNameMap,
      overdue: Array.from(overdueIds),
      todos: (todosRes.data ?? []) as SharedTodo[],
    } satisfies TodoSnapshot);
    } catch {
      set({ loading: false });
    }
  },

  markRoutineDone: async (householdId, definitionId) => {
    // 先に画面へ（押した瞬間にチェックが付く）。保存に失敗したら戻す
    const userId = useAuthStore.getState().user?.id;
    const state = get();
    const displayName = userId ? (state.memberNameMap[userId] ?? useAuthStore.getState().displayName ?? "") : "";
    set((s) => {
      const next = new Set(Array.from(s.completedRoutineIds));
      next.add(definitionId);
      return {
        completedRoutineIds: next,
        completedByMap: { ...s.completedByMap, [definitionId]: displayName },
      };
    });
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("routine_completions").upsert({
      household_id: householdId,
      definition_id: definitionId,
      completed_on: toDateStr(new Date()),
      completed_by: userId,
    });
    if (error) {
      set((s) => {
        const next = new Set(s.completedRoutineIds);
        next.delete(definitionId);
        return { completedRoutineIds: next };
      });
    } else {
      set((s) => ({ completionsVersion: s.completionsVersion + 1 }));
    }
  },

  markRoutineSkipped: async (householdId, definitionId) => {
    // 先に画面から消す（済みの欄に「skip」と出る）。保存できなかったら戻す
    const userId = useAuthStore.getState().user?.id;
    set((s) => ({
      completedRoutineIds: new Set([...Array.from(s.completedRoutineIds), definitionId]),
      skippedRoutineIds: new Set([...Array.from(s.skippedRoutineIds), definitionId]),
    }));
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("routine_completions").upsert({
      household_id: householdId,
      definition_id: definitionId,
      completed_on: toDateStr(new Date()),
      completed_by: userId,
      skipped: true,
    });
    if (error) {
      set((s) => {
        const done = new Set(s.completedRoutineIds);
        done.delete(definitionId);
        const skipped = new Set(s.skippedRoutineIds);
        skipped.delete(definitionId);
        return { completedRoutineIds: done, skippedRoutineIds: skipped };
      });
    } else {
      set((s) => ({ completionsVersion: s.completionsVersion + 1 }));
    }
  },

  markRoutineUndone: async (householdId, definitionId) => {
    // 先に画面から外す。消せなかったら戻す
    const before = get().completedByMap[definitionId];
    const wasSkipped = get().skippedRoutineIds.has(definitionId);
    set((s) => {
      const next = new Set(s.completedRoutineIds);
      next.delete(definitionId);
      const skipped = new Set(s.skippedRoutineIds);
      skipped.delete(definitionId);
      const restMap = Object.fromEntries(Object.entries(s.completedByMap).filter(([k]) => k !== definitionId));
      return { completedRoutineIds: next, skippedRoutineIds: skipped, completedByMap: restMap };
    });
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase
      .from("routine_completions")
      .delete()
      .eq("definition_id", definitionId)
      .eq("completed_on", toDateStr(new Date()))
      .eq("household_id", householdId);
    if (error) {
      set((s) => {
        const next = new Set(Array.from(s.completedRoutineIds));
        next.add(definitionId);
        const skipped = new Set(Array.from(s.skippedRoutineIds));
        if (wasSkipped) skipped.add(definitionId);
        return { completedRoutineIds: next, skippedRoutineIds: skipped, completedByMap: { ...s.completedByMap, [definitionId]: before ?? "" } };
      });
    } else {
      set((s) => ({ completionsVersion: s.completionsVersion + 1 }));
    }
  },

  addUrgentTodo: async (householdId, label, userId) => {
    const supabase = createClient();
    await ensureSession();
    const { data } = await supabase
      .from("shared_todos")
      .insert({ household_id: householdId, label, created_by: userId })
      .select()
      .single();
    if (data) {
      set((s) => ({ urgentTodos: [...s.urgentTodos, data as SharedTodo] }));
    }
  },

  toggleUrgentTodo: async (id, done) => {
    const supabase = createClient();
    await ensureSession();
    await supabase.from("shared_todos").update({ done }).eq("id", id);
    set((s) => ({
      urgentTodos: s.urgentTodos.map((t) => (t.id === id ? { ...t, done } : t)),
    }));
  },

  deleteUrgentTodo: async (id) => {
    const supabase = createClient();
    await ensureSession();
    await supabase.from("shared_todos").delete().eq("id", id);
    set((s) => ({ urgentTodos: s.urgentTodos.filter((t) => t.id !== id) }));
  },

  addChore: async (householdId, label, repeat, dayOfWeek, dueDate, userId, weight) => {
    const supabase = createClient();
    await ensureSession();
    const maxOrder = Math.max(0, ...get().routineDefinitions.map((d) => d.order));
    const { data } = await supabase
      .from("routine_definitions")
      .insert({
        household_id: householdId,
        user_id: userId ?? null,
        label,
        frequency: repeat ? "weekly" : "once",
        day_of_week: repeat ? (dayOfWeek ?? 0) : null,
        day_of_month: null,
        due_date: repeat ? null : (dueDate ?? null),
        order: maxOrder + 1,
        // 重さ（分担の点数）。既定の 普(2) なら送らない
        ...(weight !== undefined && weight !== 2 ? { weight } : {}),
      })
      .select()
      .single();
    if (data) {
      set((s) => ({ routineDefinitions: [...s.routineDefinitions, data as RoutineDefinition] }));
    }
  },

  deleteChore: async (id) => {
    set((s) => ({
      routineDefinitions: s.routineDefinitions.filter((d) => d.id !== id),
      completedRoutineIds: (() => {
        const next = new Set(s.completedRoutineIds);
        next.delete(id);
        return next;
      })(),
    }));
    const supabase = createClient();
    await ensureSession();
    await supabase.from("routine_definitions").delete().eq("id", id);
  },

  subscribeRealtime: (householdId) => {
    const supabase = createClient();

    const channel = supabase
      .channel(`todos-${householdId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "routine_definitions",
        filter: `household_id=eq.${householdId}`,
      }, (payload: { eventType: string; new: unknown; old: unknown }) => {
        const { eventType, new: newRow, old: oldRow } = payload;
        set((s) => {
          if (eventType === "INSERT") {
            const def = newRow as RoutineDefinition;
            if (s.routineDefinitions.some((d) => d.id === def.id)) return s;
            return { routineDefinitions: [...s.routineDefinitions, def] };
          }
          if (eventType === "UPDATE") {
            return { routineDefinitions: s.routineDefinitions.map((d) => d.id === (newRow as RoutineDefinition).id ? newRow as RoutineDefinition : d) };
          }
          if (eventType === "DELETE") {
            const deletedId = (oldRow as RoutineDefinition).id;
            const next = new Set(s.completedRoutineIds);
            next.delete(deletedId);
            return {
              routineDefinitions: s.routineDefinitions.filter((d) => d.id !== deletedId),
              completedRoutineIds: next,
            };
          }
          return s;
        });
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "shared_todos",
        filter: `household_id=eq.${householdId}`,
      }, (payload: { eventType: string; new: unknown; old: unknown }) => {
        const { eventType, new: newRow, old: oldRow } = payload;
        set((s) => {
          if (eventType === "INSERT") {
            return { urgentTodos: [...s.urgentTodos, newRow as SharedTodo] };
          } else if (eventType === "UPDATE") {
            return { urgentTodos: s.urgentTodos.map((t) => t.id === (newRow as SharedTodo).id ? newRow as SharedTodo : t) };
          } else if (eventType === "DELETE") {
            return { urgentTodos: s.urgentTodos.filter((t) => t.id !== (oldRow as SharedTodo).id) };
          }
          return s;
        });
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "routine_completions",
        filter: `household_id=eq.${householdId}`,
      }, () => {
        const today = toDateStr(new Date());
        const state = get();
        supabase
          .from("routine_completions")
          .select("*")
          .eq("household_id", householdId)
          .eq("completed_on", today)
          .then(({ data }: { data: { definition_id: string; completed_by: string | null; skipped?: boolean }[] | null }) => {
            const completedIds = new Set<string>();
            const skippedIds = new Set<string>();
            const completedByMap: Record<string, string> = {};
            for (const c of data ?? []) {
              completedIds.add(c.definition_id);
              if (c.skipped) skippedIds.add(c.definition_id);
              if (c.completed_by && state.memberNameMap[c.completed_by]) {
                completedByMap[c.definition_id] = state.memberNameMap[c.completed_by];
              }
            }
            // 相手のチェックも今月の分担に入るよう、読み直しの合図も出す
            set((s) => ({ completedRoutineIds: completedIds, skippedRoutineIds: skippedIds, completedByMap, completionsVersion: s.completionsVersion + 1 }));
          });
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  },
}));
