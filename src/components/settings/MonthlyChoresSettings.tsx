"use client";

import { useState } from "react";
import { useSettingsStore } from "@/store/settingsStore";
import { useTodoStore } from "@/store/todoStore";
import { useAuthStore } from "@/store/authStore";
import { formatNotifyAt, syncChoreNotifications } from "@/lib/notifications";
import { WeightChip } from "./WeightChip";

// 毎月◯日の家事（精算・支払いの確認など）。毎週の家事と同じく、その日のホームに出て、
// 時刻を入れれば通知が鳴り、チェックしなければ次の日以降も赤字で持ち越す。
// 31日のようにその月に無い日は、月末に出る（lib/routine.ts の monthlyDay）。

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => i + 1);
const toNotifyAt = (value: string) => (value ? `${value}:00` : null);

export function MonthlyChoresSettings() {
  const { routineDefinitions, addRoutine, deleteRoutine, setRoutineNotifyAt, setRoutineWeight } = useSettingsStore();
  const todoRoutines = useTodoStore((s) => s.routineDefinitions);
  const { load: reloadTodos } = useTodoStore();
  const { householdId } = useAuthStore();

  const [adding, setAdding] = useState(false);
  const [newDay, setNewDay] = useState(15);
  const [newLabel, setNewLabel] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newWeight, setNewWeight] = useState(2);
  const [error, setError] = useState<string | null>(null);

  const monthly = routineDefinitions
    .filter((r) => r.frequency === "monthly")
    .sort((a, b) => (a.day_of_month ?? 0) - (b.day_of_month ?? 0) || a.label.localeCompare(b.label));

  const reset = () => { setAdding(false); setNewLabel(""); setNewTime(""); setNewWeight(2); setNewDay(15); };

  const handleAdd = async () => {
    if (!newLabel.trim() || !householdId) return;
    setError(null);
    await addRoutine(householdId, {
      label: newLabel.trim(),
      frequency: "monthly",
      user_id: null,
      day_of_week: null,
      day_of_month: newDay,
      due_date: null,
      notify_at: toNotifyAt(newTime),
      weight: newWeight,
    });
    await reloadTodos(householdId);
    reset();
  };

  const changeWeight = async (id: string, weight: number) => {
    setError(null);
    try {
      await setRoutineWeight(id, weight);
    } catch {
      setError("重さを保存できませんでした。時間をおいてお試しください");
    }
  };

  const changeTime = async (id: string, value: string) => {
    const notifyAt = toNotifyAt(value);
    await setRoutineNotifyAt(id, notifyAt);
    await syncChoreNotifications(
      todoRoutines.map((r) => (r.id === id ? { ...r, notify_at: notifyAt } : r))
    );
  };

  const handleDelete = async (id: string) => {
    await deleteRoutine(id);
    if (householdId) await reloadTodos(householdId);
  };

  return (
    <div>
      <p className="text-[10px] tracking-widest text-muted-foreground uppercase mb-3">monthly chores</p>
      <p className="text-[10px] text-muted-foreground/70 leading-relaxed mb-1">
        毎月決まった日の用事です（精算など）。重さを 無 にすると、今月の分担に数えません。
      </p>
      {error && <p className="text-[11px] text-red-500 mb-1">{error}</p>}

      <div className="space-y-0">
        {monthly.map((r) => (
          <div key={r.id} className="py-2.5 border-b border-border/40">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground w-8 flex-shrink-0 tracking-wider tabular-nums">
                {r.day_of_month}日
              </span>
              <span className="flex-1 min-w-0 text-[12px] truncate">{r.label}</span>
              <input
                type="time"
                value={formatNotifyAt(r.notify_at)}
                onChange={(e) => changeTime(r.id, e.target.value)}
                aria-label={`${r.label}の時刻`}
                className="bg-background border border-border rounded px-2 py-0.5 text-[11px] w-[100px] flex-shrink-0"
              />
              <button
                onClick={() => handleDelete(r.id)}
                className="text-muted-foreground/40 hover:text-muted-foreground transition-colors text-[14px] leading-none"
                aria-label={`${r.label}を削除`}
              >
                ×
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-1 pl-10">
              <WeightChip weight={r.weight ?? 2} onChange={(w) => changeWeight(r.id, w)} label={r.label} />
            </div>
          </div>
        ))}

        {adding ? (
          <div className="py-2.5">
            <div className="flex items-center gap-2">
              <select
                value={newDay}
                onChange={(e) => setNewDay(Number(e.target.value))}
                aria-label="日"
                className="bg-background border border-border rounded px-1 py-0.5 text-[11px] flex-shrink-0"
              >
                {DAY_OPTIONS.map((d) => <option key={d} value={d}>{d}日</option>)}
              </select>
              <input
                autoFocus
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAdd();
                  if (e.key === "Escape") reset();
                }}
                placeholder="chore name"
                className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground border-b border-border pb-0.5"
              />
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                aria-label="時刻"
                className="bg-background border border-border rounded px-2 py-0.5 text-[11px] w-[100px] flex-shrink-0"
              />
              <button onClick={handleAdd} className="text-[10px] text-muted-foreground flex-shrink-0">
                add
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <WeightChip weight={newWeight} onChange={setNewWeight} label="追加する家事" />
            </div>
          </div>
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="mt-2 text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
          >
            + add
          </button>
        )}
      </div>
    </div>
  );
}
