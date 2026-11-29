import { describe, it, expect } from "vitest";
import { getTodaysRoutines, getLastScheduledDate, isOnCycle, nextWeeklyDate } from "./routine";
import { toDateStr } from "./dates";
import type { RoutineDefinition } from "@/types";

const def = (p: Partial<RoutineDefinition>): RoutineDefinition => ({
  id: "r", household_id: "h", user_id: null, label: "x", frequency: "weekly", day_of_week: 6,
  day_of_month: null, due_date: null, notify_at: null, order: 0, ...p,
});
const day = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

describe("N週に1回の家事", () => {
  // 2026-12-05 は土曜
  const biweekly = def({ day_of_week: 6, interval_weeks: 2, anchor_date: "2026-12-05" });

  it("アンカーから2週ごとの土曜にだけ出る（前の週も数える）", () => {
    expect(getTodaysRoutines([biweekly], day("2026-12-05"))).toHaveLength(1);
    expect(getTodaysRoutines([biweekly], day("2026-12-12"))).toHaveLength(0);
    expect(getTodaysRoutines([biweekly], day("2026-12-19"))).toHaveLength(1);
    expect(getTodaysRoutines([biweekly], day("2026-11-21"))).toHaveLength(1);
    expect(isOnCycle(biweekly, day("2026-11-28"))).toBe(false);
  });

  it("毎週（既定）とアンカーの無い行は毎週出る", () => {
    expect(getTodaysRoutines([def({})], day("2026-12-12"))).toHaveLength(1);
    expect(getTodaysRoutines([def({ interval_weeks: 2, anchor_date: null })], day("2026-12-12"))).toHaveLength(1);
  });

  it("直前に出た日（持ち越しの判定）は、出る週の日を返す", () => {
    expect(getLastScheduledDate(biweekly, day("2026-12-12"))).toBe("2026-12-05"); // 出ない週の土曜
    expect(getLastScheduledDate(biweekly, day("2026-12-15"))).toBe("2026-12-05");
    expect(getLastScheduledDate(biweekly, day("2026-12-19"))).toBeNull();          // 当日
    expect(getLastScheduledDate(def({}), day("2026-12-15"))).toBe("2026-12-12");
  });

  it("次に出る日", () => {
    expect(toDateStr(nextWeeklyDate(biweekly, day("2026-12-06")))).toBe("2026-12-19");
    expect(toDateStr(nextWeeklyDate(biweekly, day("2026-12-05")))).toBe("2026-12-05");
    expect(toDateStr(nextWeeklyDate(def({}), day("2026-12-06")))).toBe("2026-12-12");
  });
});
