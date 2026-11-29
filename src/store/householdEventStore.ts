"use client";

import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";
import type { HouseholdEvent } from "@/lib/householdEvents";

// 行事（カレンダータブの year）。世帯で共有。

export type EventInput = Omit<HouseholdEvent, "id" | "household_id" | "created_at">;

interface State {
  events: HouseholdEvent[];
  loaded: boolean;
  /** 読めなかった（マイグレーション前など） */
  error: string | null;
  load: (householdId: string) => Promise<void>;
  /** 失敗したら理由を返す。成功なら null */
  save: (householdId: string, input: EventInput, id?: string) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
  /** maybe ⇄ confirmed をその場で切り替える（一覧の ● を押したとき）。失敗したら元に戻す */
  setStatus: (id: string, status: HouseholdEvent["status"]) => Promise<string | null>;
}

const COLUMNS = "id, household_id, title, category, status, precision, start_date, end_date, part, yearly, url, memo, created_at";

function messageFor(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "a subscription is required to edit events";
  if (error.code === "42P01" || error.message?.includes("household_events")) return "events are not set up yet";
  return "could not save. please try again";
}

export const useHouseholdEventStore = create<State>((set, get) => ({
  events: [],
  loaded: false,
  error: null,

  load: async (householdId) => {
    const supabase = createClient();
    await ensureSession();
    const { data, error } = await supabase
      .from("household_events")
      .select(COLUMNS)
      .eq("household_id", householdId);
    if (error) {
      set({ loaded: true, error: messageFor(error) });
      return;
    }
    set({ events: (data ?? []) as HouseholdEvent[], loaded: true, error: null });
  },

  save: async (householdId, input, id) => {
    const supabase = createClient();
    await ensureSession();
    const row = {
      ...input,
      title: input.title.trim(),
      url: input.url?.trim() || null,
      memo: input.memo?.trim() || null,
    };
    const res = id
      ? await supabase.from("household_events")
          .update({ ...row, updated_at: new Date().toISOString() })
          .eq("id", id).select(COLUMNS).single()
      : await supabase.from("household_events")
          .insert({ ...row, household_id: householdId }).select(COLUMNS).single();
    if (res.error || !res.data) return messageFor(res.error ?? {});
    const saved = res.data as HouseholdEvent;
    set({
      events: id ? get().events.map((e) => (e.id === id ? saved : e)) : [...get().events, saved],
    });
    return null;
  },

  setStatus: async (id, status) => {
    const before = get().events.find((e) => e.id === id)?.status;
    const apply = (st: HouseholdEvent["status"]) =>
      set({ events: get().events.map((e) => (e.id === id ? { ...e, status: st } : e)) });
    apply(status);  // 先に画面へ
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("household_events")
      .update({ status, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) {
      if (before) apply(before);
      return messageFor(error);
    }
    return null;
  },

  remove: async (id) => {
    const supabase = createClient();
    await ensureSession();
    const { error } = await supabase.from("household_events").delete().eq("id", id);
    if (error) return messageFor(error);
    set({ events: get().events.filter((e) => e.id !== id) });
    return null;
  },
}));
