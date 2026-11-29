import { RoutineDefinition } from "@/types";
import { toDateStr } from "@/lib/dates";

// 日付の比較は toDateStr（ローカルの年月日）で行うこと。toISODate は UTC に直すので、
// JST の深夜0時に作った Date を渡すと前日の日付が返る（JST 9/15 00:00 = UTC 9/14 15:00）。
// due_date は入力欄のローカル日付をそのまま保存しているため、UTC に直すと1日ずれ、
// 単発の家事が前日に出て前日に通知されていた。

// 毎週の家事は「N週に1回」にできる（interval_weeks。既定 1 = 毎週）。
// どの週に出るかは anchor_date（その家事が出る日の1つ）から数える。anchor_date から
// N週ごとの同じ曜日に出る。N が 1 か、anchor_date が無ければ毎週出る。

/** 何週に1回か。1 = 毎週 */
export function intervalOf(def: Pick<RoutineDefinition, "interval_weeks">): number {
  const n = def.interval_weeks;
  return n && n > 1 ? n : 1;
}

const dayNumber = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m, d) / 86_400_000);

/** その日が、N週に1回の家事の「出る週」か */
export function isOnCycle(def: Pick<RoutineDefinition, "interval_weeks" | "anchor_date">, day: Date): boolean {
  const n = intervalOf(def);
  if (n === 1 || !def.anchor_date) return true;
  const [y, m, d] = def.anchor_date.split("-").map(Number);
  const days = dayNumber(day.getFullYear(), day.getMonth(), day.getDate()) - dayNumber(y, m - 1, d);
  const weeks = Math.floor(days / 7);
  return ((weeks % n) + n) % n === 0;
}

/** from（その日を含む）以降で、その毎週の家事が次に出る日 */
export function nextWeeklyDate(def: Pick<RoutineDefinition, "day_of_week" | "interval_weeks" | "anchor_date">, from: Date): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + (((def.day_of_week ?? 0) - d.getDay() + 7) % 7));
  for (let i = 0; i < intervalOf(def) && !isOnCycle(def, d); i++) d.setDate(d.getDate() + 7);
  return d;
}

/** 毎月の家事が、その月の何日に出るか。31日などその月に無い日は、月末に出す */
export function monthlyDay(def: Pick<RoutineDefinition, "day_of_month">, year: number, month: number): number {
  const last = new Date(year, month + 1, 0).getDate();
  return Math.min(def.day_of_month ?? 1, last);
}

export function getTodaysRoutines(
  definitions: RoutineDefinition[],
  today: Date
): RoutineDefinition[] {
  const dayOfWeek = today.getDay();
  const dayOfMonth = today.getDate();
  const todayStr = toDateStr(today);

  return definitions.filter((def) => {
    if (def.frequency === "daily") return true;
    if (def.frequency === "weekly") return def.day_of_week === dayOfWeek && isOnCycle(def, today);
    if (def.frequency === "monthly") return monthlyDay(def, today.getFullYear(), today.getMonth()) === dayOfMonth;
    if (def.frequency === "once") return def.due_date === todayStr;
    return false;
  });
}

// Returns the most recent past scheduled date for a routine (null if today is scheduled or daily).
export function getLastScheduledDate(def: RoutineDefinition, today: Date): string | null {
  const todayStr = toDateStr(today);

  if (def.frequency === "once") {
    return def.due_date && def.due_date < todayStr ? def.due_date : null;
  }
  if (def.frequency === "weekly" && def.day_of_week != null) {
    const diff = (today.getDay() - def.day_of_week + 7) % 7;
    if (diff === 0 && isOnCycle(def, today)) return null;
    // 直前の同じ曜日から、出る週に当たるまで1週ずつさかのぼる
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    d.setDate(d.getDate() - (diff === 0 ? 7 : diff));
    for (let i = 0; i < intervalOf(def) && !isOnCycle(def, d); i++) d.setDate(d.getDate() - 7);
    return toDateStr(d);
  }
  if (def.frequency === "monthly" && def.day_of_month != null) {
    const y = today.getFullYear();
    const m = today.getMonth();
    const dom = today.getDate();
    const thisMonth = monthlyDay(def, y, m);
    if (dom === thisMonth) return null;
    if (dom > thisMonth) return toDateStr(new Date(y, m, thisMonth));
    return toDateStr(new Date(y, m - 1, monthlyDay(def, y, m - 1)));
  }
  return null;
}
