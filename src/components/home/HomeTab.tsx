"use client";

import { ConnectCalendarPrompt } from "./ConnectCalendarPrompt";
import { JoinRequestsPanel } from "@/components/household/JoinRequestsPanel";
import { useEffect, useRef, useState } from "react";
import { useTodoStore } from "@/store/todoStore";
import { useAuthStore } from "@/store/authStore";
import { useCalendarStore } from "@/store/calendarStore";
import { getTodaysRoutines } from "@/lib/routine";
import { compareByNotifyAt, formatNotifyAt, syncChoreNotifications } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { WeatherWidget } from "./WeatherWidget";
import { ChoreBalanceBar } from "./ChoreBalanceBar";
import { WeightChip } from "@/components/settings/WeightChip";
import { useChoreSetStore, type ChoreSet } from "@/store/choreSetStore";
import { ScheduleTimeline } from "@/components/calendar/ScheduleTimeline";

import { getJSTToday, isSameDay, toDateStr } from "@/lib/dates";

const JST = "Asia/Tokyo";

function tabLabel(date: Date, today: Date) {
  const diff = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86400000
  );
  if (diff === 0) return "TODAY";
  if (diff === 1) return "TOMORROW";
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${m}/${d}`;
}


export function HomeTab() {
  const { householdId, user } = useAuthStore();
  const { eventsByDate, load: loadCalendar } = useCalendarStore();
  const {
    load, subscribeRealtime,
    routineDefinitions, completedRoutineIds, completedByMap, memberNameMap, overdueIds,
    markRoutineDone, markRoutineUndone, markRoutineSkipped, addChore, deleteChore, skippedRoutineIds,
  } = useTodoStore();

  const today = useRef(getJSTToday()).current;
  const [selectedDate, setSelectedDate] = useState(today);
  const [addingTask, setAddingTask] = useState<"personal" | "household" | null>(null);
  const [newLabel, setNewLabel] = useState("");
  // CHORES に一度きりの家事を足すときの重さ（分担の点数）。既定は 普
  const [newWeight, setNewWeight] = useState(2);

  useEffect(() => {
    if (!householdId) return;
    load(householdId);
    const unsub = subscribeRealtime(householdId);
    return unsub;
  }, [householdId, load, subscribeRealtime]);

  useEffect(() => {
    if (!householdId) return;
    loadCalendar(householdId, null);
  }, [householdId, loadCalendar]);

  // 家事の定義が変わったら「今日の家事」の通知を組み直す。
  // 予約は先7日ぶんなので、アプリを開くたびにここで最新に更新される。
  useEffect(() => {
    syncChoreNotifications(routineDefinitions);
  }, [routineDefinitions]);

  const tabs = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });

  // 今日のタブには、前の日にチェックされなかった家事（持ち越し）を先頭に赤字で足す
  const scheduled = getTodaysRoutines(routineDefinitions, selectedDate);
  const scheduledIds = new Set(scheduled.map(r => r.id));
  const carried = isSameDay(selectedDate, today)
    ? routineDefinitions.filter(r => overdueIds.has(r.id) && !scheduledIds.has(r.id))
    : [];
  const selectedRoutines = [
    ...carried.map(r => ({ ...r, done: completedRoutineIds.has(r.id), overdue: true })),
    ...scheduled.map(r => ({ ...r, done: completedRoutineIds.has(r.id), overdue: false })),
  ];
  const personalTasks = selectedRoutines.filter(r => r.user_id === user?.id);
  const householdTasks = selectedRoutines.filter(r => !r.user_id);

  const toggle = async (id: string, done: boolean) => {
    if (!householdId) return;
    if (done) await markRoutineUndone(householdId, id);
    else await markRoutineDone(householdId, id);
  };

  // 家事のセット（設定の CHORE SETS）。CHORES の「+ add」を開いたときに上に並べる
  const { sets: choreSets, load: loadChoreSets } = useChoreSetStore();
  const [addingSet, setAddingSet] = useState<string | null>(null);
  useEffect(() => {
    if (householdId) loadChoreSets(householdId);
  }, [householdId, loadChoreSets]);

  const handleAddSet = async (set: ChoreSet) => {
    if (!householdId || addingSet) return;
    setAddingSet(set.id);
    try {
      // 順番どおりに入れる（order が1つずつ増える）
      for (const item of set.items) {
        await addChore(householdId, item.label, false, undefined, toDateStr(selectedDate), null, item.weight);
      }
    } finally {
      setAddingSet(null);
      setNewLabel("");
      setNewWeight(2);
      setAddingTask(null);
    }
  };

  const handleAddTask = async (type: "personal" | "household") => {
    if (!newLabel.trim() || !householdId) return;
    const userId = type === "personal" ? (user?.id ?? null) : null;
    // 重さは分担に数える CHORES（担当者なし）のときだけ意味がある
    await addChore(householdId, newLabel.trim(), false, undefined, toDateStr(selectedDate), userId,
      type === "household" ? newWeight : undefined);
    setNewLabel("");
    setNewWeight(2);
    setAddingTask(null);
  };

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="px-7 pt-1 pb-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px] tracking-[0.25em] text-muted-foreground uppercase mb-0.5">
              {today.toLocaleDateString("en-US", { weekday: "long", timeZone: JST })}
            </p>
            <div className="flex items-baseline gap-3 leading-none">
              <span className="text-[52px] font-light tracking-tight">{today.getDate()}</span>
              <span className="text-[22px] font-light text-muted-foreground tracking-wide">
                {today.toLocaleDateString("en-US", { month: "long", timeZone: JST }).toUpperCase()}
              </span>
            </div>
          </div>
          <WeatherWidget />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-7 pb-8 space-y-6" style={{ scrollbarWidth: "none" }}>
        {/* 世帯への参加の申請（届いた・出した）。無ければ何も出ない */}
        <JoinRequestsPanel />

        {/* Apple などで登録して Google 未連携の人にだけ出る */}
        <ConnectCalendarPrompt />

        {/* Date tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
          {tabs.map(d => {
            const label = tabLabel(d, today);
            const routines = getTodaysRoutines(routineDefinitions, d);
            let incomplete = routines.filter(r => !completedRoutineIds.has(r.id)).length;
            if (isSameDay(d, today)) {
              const ids = new Set(routines.map(r => r.id));
              incomplete += routineDefinitions.filter(r => overdueIds.has(r.id) && !ids.has(r.id) && !completedRoutineIds.has(r.id)).length;
            }
            const selected = isSameDay(d, selectedDate);
            return (
              <button
                key={d.toISOString().split("T")[0]}
                onClick={() => setSelectedDate(d)}
                className={cn(
                  "flex-shrink-0 flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] tracking-wider transition-colors",
                  selected ? "bg-foreground text-background" : "text-muted-foreground"
                )}
              >
                {label}
                {incomplete > 0 && <span className="font-normal">{incomplete}</span>}
              </button>
            );
          })}
        </div>

        {/* Task sections */}
        {(["personal", "household"] as const).map(type => {
          const tasks = type === "personal" ? personalTasks : householdTasks;
          const label = type === "personal" ? "personal" : "chores";
          // 持ち越しを先頭に。その次に、時刻のある家事を時刻順に
          const activeTasks = tasks
            .filter(r => !r.done)
            .sort((a, b) => Number(b.overdue) - Number(a.overdue) || compareByNotifyAt(a, b));
          const doneTasks = tasks.filter(r => r.done);
          return (
            <div key={type} className="bg-muted/40 rounded-2xl px-4 py-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[9px] tracking-[0.3em] text-muted-foreground uppercase">{label}</p>
                <button
                  onClick={() => { setAddingTask(type); setNewLabel(""); setNewWeight(2); }}
                  className="text-[10px] text-muted-foreground tracking-wider"
                >
                  + add
                </button>
              </div>
              {addingTask === type && type === "household" && choreSets.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 pb-1">
                  {choreSets.map(cs => (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => handleAddSet(cs)}
                      disabled={addingSet !== null}
                      title={cs.items.map(i => i.label).join("・")}
                      className={cn(
                        "px-2.5 py-1 rounded-full border border-border text-[11px] transition-colors hover:border-foreground",
                        addingSet === cs.id && "opacity-50"
                      )}
                    >
                      + {cs.name}
                      <span className="ml-1 text-[9px] text-muted-foreground tabular-nums">{cs.items.length}</span>
                    </button>
                  ))}
                </div>
              )}
              {addingTask === type && (
                <div className="flex items-center gap-3 py-2">
                  <span className="w-[15px] h-[15px] rounded border border-border flex-shrink-0" />
                  <input
                    autoFocus
                    type="text"
                    value={newLabel}
                    onChange={e => setNewLabel(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter") handleAddTask(type);
                      if (e.key === "Escape") { setAddingTask(null); setNewLabel(""); }
                    }}
                    placeholder="new task"
                    className="flex-1 min-w-0 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
                  />
                  {type === "household" && (
                    <WeightChip weight={newWeight} onChange={setNewWeight} label="追加する家事" />
                  )}
                  <button onClick={() => handleAddTask(type)} className="text-[10px] text-muted-foreground">save</button>
                </div>
              )}
              {activeTasks.map(r => (
                <div key={r.id} className="flex items-center gap-2.5 py-2">
                  <button
                    onClick={() => toggle(r.id, r.done)}
                    className="w-[15px] h-[15px] rounded border border-border flex-shrink-0 transition-colors hover:border-foreground"
                    aria-label="done"
                  />
                  <span className={cn("flex-1 text-[13px]", r.overdue && "text-red-500")}>{r.label}</span>
                  {r.notify_at && (
                    <span className="text-[10px] text-muted-foreground tabular-nums flex-shrink-0">
                      {formatNotifyAt(r.notify_at)}
                    </span>
                  )}
                  {/* ×: 一度きりの家事は削除（間違えて入れたとき用）。毎週・毎月の家事は「今回だけスキップ」
                      （設定の登録は残り、次の回はいつもどおり出る。分担には数えない） */}
                  <button
                    onClick={() => {
                      if (r.frequency === "once") deleteChore(r.id);
                      else if (householdId) markRoutineSkipped(householdId, r.id);
                    }}
                    className="text-muted-foreground opacity-60 hover:opacity-100 transition-opacity text-[14px] leading-none w-4 flex-shrink-0"
                    aria-label={r.frequency === "once" ? `${r.label}を消す` : `${r.label}を今回だけスキップ`}
                  >
                    ×
                  </button>
                </div>
              ))}
              {activeTasks.length === 0 && doneTasks.length === 0 && addingTask !== type && (
                <p className="text-[11px] text-muted-foreground">-</p>
              )}
              {doneTasks.length > 0 && (
                <div className={cn("space-y-0", activeTasks.length > 0 && "mt-1 pt-1 border-t border-border/20")}>
                  {doneTasks.map(r => (
                    <div key={r.id} className="flex items-center gap-2.5 py-1.5 opacity-40">
                      <button
                        onClick={() => toggle(r.id, r.done)}
                        className="w-[15px] h-[15px] rounded border border-foreground bg-foreground flex-shrink-0"
                        aria-label="undo"
                      />
                      <span className="flex-1 text-[12px] line-through">{r.label}</span>
                      {skippedRoutineIds.has(r.id) ? (
                        <span className="text-[10px] tracking-wider">skip</span>
                      ) : completedByMap[r.id] && (
                        <span className="text-[10px] font-medium">{completedByMap[r.id][0]?.toUpperCase()}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {/* 今月の分担（CHORES 欄の下） */}
              {type === "household" && <ChoreBalanceBar />}
            </div>
          );
        })}

        {/* Calendar events for selected date */}
        {(() => {
          const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(selectedDate);
          const dayEvents = eventsByDate()[dateKey] ?? [];
          return (
            <ScheduleTimeline
              key={dateKey}
              events={dayEvents}
              isToday={isSameDay(selectedDate, today)}
              userId={user?.id}
              memberNameMap={memberNameMap}
              date={dateKey}
            />
          );
        })()}
      </div>
    </div>
  );
}
