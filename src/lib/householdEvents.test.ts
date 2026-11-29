import { describe, it, expect } from "vitest";
import { buildEventList, dateLabel, occurrenceOf, spanOf, validateEvent, type HouseholdEvent } from "./householdEvents";

let n = 0;
const ev = (p: Partial<HouseholdEvent>): HouseholdEvent => ({
  id: `e${++n}`, household_id: "h", title: p.title ?? `e${n}`, category: "event", status: "confirmed",
  precision: "date", start_date: null, end_date: null, part: null, yearly: false, url: null, memo: null,
  created_at: `2026-01-01T00:00:${String(n).padStart(2, "0")}Z`, ...p,
});
const TODAY = "2026-11-30";

describe("spanOf", () => {
  it("上旬・中旬・下旬・月を、その月の日付の範囲にする", () => {
    expect(spanOf(ev({ precision: "part", start_date: "2026-11-01", part: 3 }))).toEqual({ from: "2026-11-21", to: "2026-11-30" });
    expect(spanOf(ev({ precision: "part", start_date: "2027-02-01", part: 3 }))).toEqual({ from: "2027-02-21", to: "2027-02-28" });
    expect(spanOf(ev({ precision: "month", start_date: "2026-12-01" }))).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(spanOf(ev({ precision: "tbd" }))).toBeNull();
  });
});

describe("occurrenceOf", () => {
  it("毎年の行事は、過ぎていれば次の年に進める（年をまたぐ期間も）", () => {
    const o = occurrenceOf(ev({ precision: "range", start_date: "2025-12-28", end_date: "2026-01-03", yearly: true }), TODAY);
    expect(o.span).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(o.past).toBe(false);
    const bd = occurrenceOf(ev({ precision: "date", start_date: "1998-01-15", yearly: true }), TODAY);
    expect(bd.span).toEqual({ from: "2027-01-15", to: "2027-01-15" });
  });

  it("2/29 の記念日は、うるう年でない年は 2/28", () => {
    const o = occurrenceOf(ev({ precision: "date", start_date: "2024-02-29", yearly: true }), TODAY);
    expect(o.span!.from).toBe("2027-02-28");
  });

  it("毎年でない行事は、終われば past。今日が最終日ならまだ past ではない", () => {
    expect(occurrenceOf(ev({ precision: "date", start_date: "2026-11-29" }), TODAY).past).toBe(true);
    expect(occurrenceOf(ev({ precision: "part", start_date: "2026-11-01", part: 3 }), TODAY).past).toBe(false);
  });
});

describe("buildEventList", () => {
  it("月ごとにまとめ、続いている行事は今日の月へ、未定と終わった行事は別に", () => {
    const list = buildEventList([
      ev({ title: "live", precision: "date", start_date: "2026-12-06" }),
      ev({ title: "cleaning", precision: "part", start_date: "2026-12-01", part: 3 }),
      ev({ title: "year-end", precision: "month", start_date: "2026-12-01" }),
      ev({ title: "trip", precision: "range", start_date: "2026-11-28", end_date: "2026-12-02" }),
      ev({ title: "bd", precision: "date", start_date: "2000-01-15", yearly: true }),
      ev({ title: "pottery", precision: "tbd" }),
      ev({ title: "done", precision: "date", start_date: "2026-10-01" }),
    ], TODAY);
    expect(list.upcoming.map((g) => g.label)).toEqual(["NOV 2026", "DEC 2026", "JAN 2027"]);
    expect(list.upcoming[0].items.map((o) => o.event.title)).toEqual(["trip"]);
    expect(list.upcoming[1].items.map((o) => o.event.title)).toEqual(["year-end", "live", "cleaning"]);
    expect(list.tbd.map((o) => o.event.title)).toEqual(["pottery"]);
    expect(list.past.map((o) => o.event.title)).toEqual(["done"]);
  });
});

describe("dateLabel", () => {
  it("英語で短く出す", () => {
    expect(dateLabel(occurrenceOf(ev({ precision: "date", start_date: "2026-12-06" }), TODAY))).toBe("12/6 (Sun)");
    expect(dateLabel(occurrenceOf(ev({ precision: "range", start_date: "2026-12-28", end_date: "2027-01-03" }), TODAY))).toBe("12/28–1/3");
    expect(dateLabel(occurrenceOf(ev({ precision: "part", start_date: "2026-12-01", part: 2 }), TODAY))).toBe("mid Dec");
    expect(dateLabel(occurrenceOf(ev({ precision: "month", start_date: "2026-12-01" }), TODAY))).toBe("Dec");
  });
});

describe("validateEvent", () => {
  const base = { title: "x", precision: "date" as const, start_date: "2026-12-01", end_date: null, part: null, url: null };
  it("名前・日付・期間の向き・URL を確かめる", () => {
    expect(validateEvent(base)).toBeNull();
    expect(validateEvent({ ...base, title: " " })).toMatch(/name/);
    expect(validateEvent({ ...base, start_date: null })).toMatch(/date/);
    expect(validateEvent({ ...base, precision: "range", end_date: "2026-11-01" })).toMatch(/before/);
    expect(validateEvent({ ...base, url: "javascript:alert(1)" })).toMatch(/url/);
    expect(validateEvent({ ...base, precision: "tbd", start_date: null })).toBeNull();
  });
});
