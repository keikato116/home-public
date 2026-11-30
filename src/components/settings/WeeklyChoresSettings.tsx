"use client";

import { useState } from "react";
import { useSettingsStore } from "@/store/settingsStore";
import { useTodoStore } from "@/store/todoStore";
import { useAuthStore } from "@/store/authStore";
import { compareByNotifyAt, formatNotifyAt, syncChoreNotifications } from "@/lib/notifications";
import { intervalOf, nextWeeklyDate } from "@/lib/routine";
import { toDateStr } from "@/lib/dates";
import type { RoutineDefinition } from "@/types";
import { WeightChip } from "./WeightChip";

const DAYS = [
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
  { label: "Sun", value: 0 },
];

const PRESET: { day: number; label: string }[] = [
  { day: 1, label: "Garbage" }, { day: 1, label: "Laundry" },
  { day: 2, label: "Laundry" },
  { day: 3, label: "Floor cleaning" }, { day: 3, label: "Toilet cleaning" }, { day: 3, label: "Laundry" },
  { day: 4, label: "Garbage" }, { day: 4, label: "Laundry" },
  { day: 5, label: "Laundry" },
  { day: 6, label: "Laundry" },
  { day: 0, label: "Floor cleaning" }, { day: 0, label: "Toilet cleaning" },
];

// 家事ごとの時刻は notify_at（世帯で共有）。下の NOTIFICATION の時刻と同じ値で、
// どちらで変えても同じになる。時刻を入れた家事は、通知をオンにしている端末で鳴る。

// 何週に1回か。押すたびに 1w → 2w → 3w → 4w → 1w。既定は毎週（1w）。
// 2週以上にしたときは、次に来るその曜日から数え始める。どの週にするかは「next」を押して1週ずらす。
const MAX_INTERVAL = 4;

function IntervalChip({ weeks, onChange, label }: { weeks: number; onChange: (w: number) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(weeks >= MAX_INTERVAL ? 1 : weeks + 1)}
      aria-label={`${label}の間隔: ${weeks}週に1回`}
      className={
        "h-6 px-1.5 flex-shrink-0 rounded border text-[10px] leading-none tabular-nums transition-colors " +
        (weeks > 1 ? "border-foreground text-foreground" : "border-border/50 text-muted-foreground/60")
      }
    >
      every {weeks}w
    </button>
  );
}

const fmtNext = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

/** 間隔を変えたときの数え始め。2週以上にしたら、次に来るその曜日（今日を含む）から */
function anchorFor(def: Pick<RoutineDefinition, "day_of_week">, weeks: number): string | null {
  if (weeks <= 1) return null;
  return toDateStr(nextWeeklyDate({ day_of_week: def.day_of_week, interval_weeks: 1, anchor_date: null }, new Date()));
}

/** "07:00" → "07:00:00"。空なら null（＝時刻なし） */
const toNotifyAt = (value: string) => (value ? `${value}:00` : null);

export function WeeklyChoresSettings() {
  const { routineDefinitions, addRoutine, deleteRoutine, setRoutineNotifyAt, setRoutineWeight, updateRoutine } = useSettingsStore();
  const todoRoutines = useTodoStore((s) => s.routineDefinitions);
  const { load: reloadTodos } = useTodoStore();
  const { householdId } = useAuthStore();

  const [addingDay, setAddingDay] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newWeight, setNewWeight] = useState(2);
  const [newInterval, setNewInterval] = useState(1);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [loadingPreset, setLoadingPreset] = useState(false);
  // 入れた家事の名前と曜日を直す（名前を押すと開く）
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editDay, setEditDay] = useState(1);

  const weeklyChores = routineDefinitions.filter(r => r.frequency === "weekly");
  const choresByDay = (day: number) => weeklyChores.filter(r => r.day_of_week === day).sort(compareByNotifyAt);

  const handleAdd = async (dayOfWeek: number) => {
    if (!newLabel.trim() || !householdId) return;
    await addRoutine(householdId, {
      label: newLabel.trim(),
      frequency: "weekly",
      user_id: null,
      day_of_week: dayOfWeek,
      day_of_month: null,
      due_date: null,
      notify_at: toNotifyAt(newTime),
      weight: newWeight,
      interval_weeks: newInterval,
      anchor_date: anchorFor({ day_of_week: dayOfWeek }, newInterval),
    });
    await reloadTodos(householdId);
    setNewLabel("");
    setNewTime("");
    setNewWeight(2);
    setNewInterval(1);
    setAddingDay(null);
  };

  const changeWeight = async (id: string, weight: number) => {
    setWeightError(null);
    try {
      await setRoutineWeight(id, weight);
    } catch {
      setWeightError("重さを保存できませんでした。時間をおいてお試しください");
    }
  };

  const changeInterval = async (r: RoutineDefinition, weeks: number) => {
    setWeightError(null);
    // 2週以上の間で変えるときは数え始めをそのまま（出る週が変わらないように）
    const keep = weeks > 1 && intervalOf(r) > 1 && r.anchor_date;
    try {
      await updateRoutine(r.id, { interval_weeks: weeks, anchor_date: keep ? r.anchor_date : anchorFor(r, weeks) });
    } catch {
      setWeightError("間隔を保存できませんでした。時間をおいてお試しください");
    }
  };

  /** 出る週を1週ずらす（2週に1回なら、今週と来週を入れ替える） */
  const shiftWeek = async (r: RoutineDefinition) => {
    setWeightError(null);
    const next = nextWeeklyDate(r, new Date());
    next.setDate(next.getDate() + 7);
    try {
      await updateRoutine(r.id, { anchor_date: toDateStr(next) });
    } catch {
      setWeightError("間隔を保存できませんでした。時間をおいてお試しください");
    }
  };

  const changeTime = async (id: string, value: string) => {
    const notifyAt = toNotifyAt(value);
    await setRoutineNotifyAt(id, notifyAt);
    // 通知の予約も組み直す（NOTIFICATION で変えたときと同じ）
    await syncChoreNotifications(
      todoRoutines.map((r) => (r.id === id ? { ...r, notify_at: notifyAt } : r))
    );
  };

  const startEdit = (r: RoutineDefinition) => {
    setEditingId(r.id);
    setEditLabel(r.label);
    setEditDay(r.day_of_week ?? 1);
  };

  const saveEdit = async (r: RoutineDefinition) => {
    const label = editLabel.trim();
    if (!label) return;
    setWeightError(null);
    const patch: Parameters<typeof updateRoutine>[1] = {};
    if (label !== r.label) patch.label = label;
    if (editDay !== r.day_of_week) {
      patch.day_of_week = editDay;
      // 2週以上の家事は、新しい曜日の次の日から数え直す
      if (intervalOf(r) > 1) patch.anchor_date = anchorFor({ day_of_week: editDay }, intervalOf(r));
    }
    try {
      if (Object.keys(patch).length > 0) {
        await updateRoutine(r.id, patch);
        // 通知の予約も組み直す（名前・曜日が通知の中身と鳴る日に入っているので）
        await syncChoreNotifications(todoRoutines.map((t) => (t.id === r.id ? { ...t, ...patch } : t)));
      }
      setEditingId(null);
    } catch {
      setWeightError("保存できませんでした。時間をおいてお試しください");
    }
  };

  const handleDelete = async (id: string) => {
    await deleteRoutine(id);
    if (householdId) await reloadTodos(householdId);
  };

  const handleLoadPreset = async () => {
    if (!householdId) return;
    setLoadingPreset(true);
    for (const { day, label } of PRESET) {
      const already = weeklyChores.some(r => r.day_of_week === day && r.label === label);
      if (!already) {
        await addRoutine(householdId, {
          label,
          frequency: "weekly",
          user_id: null,
          day_of_week: day,
          day_of_month: null,
          due_date: null,
          notify_at: null,
        });
      }
    }
    await reloadTodos(householdId);
    setLoadingPreset(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] tracking-widest text-muted-foreground uppercase">weekly chores</p>
        <button
          onClick={handleLoadPreset}
          disabled={loadingPreset}
          className="text-[10px] text-muted-foreground border border-border rounded px-2.5 py-1 hover:text-foreground transition-colors disabled:opacity-40"
        >
          {loadingPreset ? "adding..." : "load preset"}
        </button>
      </div>
      <p className="text-[10px] text-muted-foreground/70 leading-relaxed mb-1">
        名前を押すと、名前と曜日を直せます。every 1w は何週に1回か、軽・普・重・無 は家事の重さです（どちらも押すと切り替わります）。
        重さはホームの「今月の分担」の点数に使い、無 は数えません。
      </p>
      {weightError && <p className="text-[11px] text-red-500 mb-1">{weightError}</p>}
      <div className="space-y-0">
        {DAYS.map(({ label, value }) => {
          const chores = choresByDay(value);
          return (
            <div key={value} className="flex gap-4 py-2.5 border-b border-border/40">
              <span className="text-[10px] text-muted-foreground w-6 flex-shrink-0 pt-0.5 tracking-wider">{label}</span>
              <div className="flex-1 min-w-0">
                {chores.map(r => (
                  <div key={r.id} className="mb-2">
                  {editingId === r.id ? (
                  <div className="space-y-1.5">
                    <input
                      autoFocus
                      value={editLabel}
                      onChange={e => setEditLabel(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") saveEdit(r);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      aria-label="家事の名前"
                      className="w-full bg-transparent text-[12px] outline-none border-b border-foreground pb-0.5"
                    />
                    <div className="flex items-center gap-3">
                      <select
                        value={editDay}
                        onChange={e => setEditDay(Number(e.target.value))}
                        aria-label="曜日"
                        className="bg-background border border-border rounded px-1 py-0.5 text-[11px]"
                      >
                        {DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                      </select>
                      <span className="flex-1" />
                      <button onClick={() => setEditingId(null)} className="text-[10px] text-muted-foreground">
                        cancel
                      </button>
                      <button onClick={() => saveEdit(r)} className="text-[10px] text-foreground">
                        save
                      </button>
                    </div>
                  </div>
                  ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(r)}
                      aria-label={`${r.label}の名前と曜日を直す`}
                      className="flex-1 min-w-0 text-left text-[12px] truncate underline decoration-dotted decoration-border underline-offset-4"
                    >
                      {r.label}
                    </button>
                    <input
                      type="time"
                      value={formatNotifyAt(r.notify_at)}
                      onChange={e => changeTime(r.id, e.target.value)}
                      aria-label={`${r.label}の時刻`}
                      className="bg-background border border-border rounded px-2 py-0.5 text-[11px] w-[100px] flex-shrink-0"
                    />
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-muted-foreground/40 hover:text-muted-foreground transition-colors text-[14px] leading-none"
                    >
                      ×
                    </button>
                  </div>
                  )}
                  <div className="flex items-center gap-1.5 mt-1">
                    <IntervalChip weeks={intervalOf(r)} onChange={w => changeInterval(r, w)} label={r.label} />
                    <WeightChip weight={r.weight ?? 2} onChange={w => changeWeight(r.id, w)} label={r.label} />
                    {intervalOf(r) > 1 && (
                      <button
                        type="button"
                        onClick={() => shiftWeek(r)}
                        aria-label={`${r.label}の出る週を1週ずらす`}
                        className="text-[10px] text-muted-foreground tabular-nums px-1"
                      >
                        next {fmtNext(nextWeeklyDate(r, new Date()))} ›
                      </button>
                    )}
                  </div>
                  </div>
                ))}
                {addingDay === value ? (
                  <div>
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      value={newLabel}
                      onChange={e => setNewLabel(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === "Enter") handleAdd(value);
                        if (e.key === "Escape") { setAddingDay(null); setNewLabel(""); setNewTime(""); }
                      }}
                      placeholder="chore name"
                      className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground border-b border-border pb-0.5"
                    />
                    <input
                      type="time"
                      value={newTime}
                      onChange={e => setNewTime(e.target.value)}
                      aria-label="時刻"
                      className="bg-background border border-border rounded px-2 py-0.5 text-[11px] w-[100px] flex-shrink-0"
                    />
                    <button onClick={() => handleAdd(value)} className="text-[10px] text-muted-foreground flex-shrink-0">
                      add
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <IntervalChip weeks={newInterval} onChange={setNewInterval} label="追加する家事" />
                    <WeightChip weight={newWeight} onChange={setNewWeight} label="追加する家事" />
                  </div>
                  </div>
                ) : (
                  <button
                    onClick={() => { setAddingDay(value); setNewLabel(""); setNewTime(""); setNewWeight(2); setNewInterval(1); }}
                    className="text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
                  >
                    + add
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
