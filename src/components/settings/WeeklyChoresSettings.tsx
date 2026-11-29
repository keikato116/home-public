"use client";

import { useState } from "react";
import { useSettingsStore } from "@/store/settingsStore";
import { useTodoStore } from "@/store/todoStore";
import { useAuthStore } from "@/store/authStore";
import { compareByNotifyAt, formatNotifyAt, syncChoreNotifications } from "@/lib/notifications";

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

// 家事の重さ（1 軽い / 2 普通 / 3 重い）。ホームの「今月の分担」の点数に使う。
// 行に余裕が無いので、1文字のボタンを押すたびに 普 → 重 → 軽 → 普 と切り替える。
const WEIGHT_LABEL: Record<number, string> = { 1: "軽", 2: "普", 3: "重" };
const nextWeight = (w: number) => (w === 2 ? 3 : w === 3 ? 1 : 2);

function WeightChip({ weight, onChange, label }: { weight: number; onChange: (w: number) => void; label: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(nextWeight(weight))}
      aria-label={`${label}の重さ: ${WEIGHT_LABEL[weight]}`}
      className={
        "w-6 h-6 flex-shrink-0 rounded border text-[11px] leading-none transition-colors " +
        (weight === 3
          ? "bg-foreground text-background border-foreground"
          : weight === 1
            ? "border-border/50 text-muted-foreground/60"
            : "border-border text-foreground")
      }
    >
      {WEIGHT_LABEL[weight]}
    </button>
  );
}

/** "07:00" → "07:00:00"。空なら null（＝時刻なし） */
const toNotifyAt = (value: string) => (value ? `${value}:00` : null);

export function WeeklyChoresSettings() {
  const { routineDefinitions, addRoutine, deleteRoutine, setRoutineNotifyAt, setRoutineWeight } = useSettingsStore();
  const todoRoutines = useTodoStore((s) => s.routineDefinitions);
  const { load: reloadTodos } = useTodoStore();
  const { householdId } = useAuthStore();

  const [addingDay, setAddingDay] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newWeight, setNewWeight] = useState(2);
  const [weightError, setWeightError] = useState<string | null>(null);
  const [loadingPreset, setLoadingPreset] = useState(false);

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
    });
    await reloadTodos(householdId);
    setNewLabel("");
    setNewTime("");
    setNewWeight(2);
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

  const changeTime = async (id: string, value: string) => {
    const notifyAt = toNotifyAt(value);
    await setRoutineNotifyAt(id, notifyAt);
    // 通知の予約も組み直す（NOTIFICATION で変えたときと同じ）
    await syncChoreNotifications(
      todoRoutines.map((r) => (r.id === id ? { ...r, notify_at: notifyAt } : r))
    );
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
        軽・普・重 は家事の重さです（押すと切り替わります）。ホームの「今月の分担」の点数に使います。
      </p>
      {weightError && <p className="text-[11px] text-red-500 mb-1">{weightError}</p>}
      <div className="space-y-0">
        {DAYS.map(({ label, value }) => {
          const chores = choresByDay(value);
          return (
            <div key={value} className="flex gap-4 py-2.5 border-b border-border/40">
              <span className="text-[10px] text-muted-foreground w-6 flex-shrink-0 pt-0.5 tracking-wider">{label}</span>
              <div className="flex-1">
                {chores.map(r => (
                  <div key={r.id} className="flex items-center gap-2 mb-1">
                    <span className="flex-1 min-w-0 text-[12px] truncate">{r.label}</span>
                    <WeightChip weight={r.weight ?? 2} onChange={w => changeWeight(r.id, w)} label={r.label} />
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
                ))}
                {addingDay === value ? (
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
                    <WeightChip weight={newWeight} onChange={setNewWeight} label="追加する家事" />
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
                ) : (
                  <button
                    onClick={() => { setAddingDay(value); setNewLabel(""); setNewTime(""); setNewWeight(2); }}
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
