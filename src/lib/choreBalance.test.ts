import { describe, it, expect } from "vitest";
import { computeChoreBalance, monthStarts, sharePercents } from "./choreBalance";

const A = "a";
const B = "b";
const defs = [
  { id: "trash", label: "ゴミ出し", user_id: null },
  { id: "bath", label: "風呂掃除", user_id: null, weight: 3 },
  { id: "dish", label: "食器洗い", user_id: null, weight: 1 },
  { id: "mine", label: "自分の担当", user_id: A },
  { id: "settle", label: "精算", user_id: null, weight: 0 },
];
const c = (definition_id: string, completed_by: string | null, completed_on: string) =>
  ({ definition_id, completed_by, completed_on });

describe("computeChoreBalance", () => {
  const { thisStart, prevStart } = monthStarts(new Date(2026, 10, 29));

  it("今月と先月の初日を端末の日付で出す（年をまたぐ月も）", () => {
    expect(thisStart).toBe("2026-11-01");
    expect(prevStart).toBe("2026-10-01");
    expect(monthStarts(new Date(2027, 0, 5))).toEqual({ thisStart: "2027-01-01", prevStart: "2026-12-01" });
  });

  it("回数 × 重さで点数にし、担当者のいる家事は数えない", () => {
    const r = computeChoreBalance(defs, [
      c("trash", A, "2026-11-02"), c("trash", A, "2026-11-09"),   // 2 × 2 = 4
      c("bath", B, "2026-11-03"),                                 // 1 × 3 = 3
      c("dish", B, "2026-11-04"),                                 // 1 × 1 = 1
      c("mine", A, "2026-11-05"),                                 // 数えない
      c("settle", A, "2026-11-15"),                               // 重さ 無 は数えない
    ], [A, B], thisStart, prevStart);
    expect(r.thisMonth.points).toEqual({ a: 4, b: 4 });
    expect(r.thisMonth.total).toBe(8);
    expect(r.chores.map((x) => x.label)).toEqual(["ゴミ出し", "風呂掃除", "食器洗い"]);
    expect(r.chores[0].counts).toEqual({ a: 2, b: 0 });
  });

  it("先月の分は先月に、それより前と世帯にいない人の分は数えない", () => {
    const r = computeChoreBalance(defs, [
      c("trash", A, "2026-10-31"),
      c("trash", B, "2026-09-30"),
      c("trash", "someone-else", "2026-11-02"),
      c("trash", null, "2026-11-02"),
    ], [A, B], thisStart, prevStart);
    expect(r.prevMonth.points).toEqual({ a: 2, b: 0 });
    expect(r.thisMonth.total).toBe(0);
    expect(r.chores).toEqual([]);
  });
});

describe("sharePercents", () => {
  it("2人の合計が100になる。記録が無ければ null", () => {
    expect(sharePercents({ points: { a: 1, b: 2 }, total: 3 }, [A, B])).toEqual([33, 67]);
    expect(sharePercents({ points: { a: 0, b: 0 }, total: 0 }, [A, B])).toBeNull();
  });
});

describe("同じ名前の家事は内訳で1行にまとめる", () => {
  it("曜日ごとに分けた「洗濯」を合算する", () => {
    const { thisStart, prevStart } = monthStarts(new Date(2026, 10, 29));
    const laundry = [
      { id: "l-mon", label: "洗濯", user_id: null },
      { id: "l-tue", label: "洗濯 ", user_id: null },
      { id: "l-wed", label: "洗濯", user_id: null, weight: 3 },
    ];
    const r = computeChoreBalance(laundry, [
      c("l-mon", A, "2026-11-02"), c("l-tue", B, "2026-11-03"), c("l-wed", A, "2026-11-04"),
    ], [A, B], thisStart, prevStart);
    expect(r.chores).toHaveLength(1);
    expect(r.chores[0].counts).toEqual({ a: 2, b: 1 });
    expect(r.chores[0].points).toBe(7);
    expect(r.chores[0].weight).toBeNull();
  });
});
