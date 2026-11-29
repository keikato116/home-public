// 行事（カレンダータブの year）。日付の扱いはここに集める。
//
// 日付はすべて "YYYY-MM-DD" の文字列で比べる（端末の日付。toDateStr と同じ形）。
// 毎年の行事は、過ぎていたら今年・来年の同じ時期に進めて一覧に出す。

export type EventCategory = "anniversary" | "event" | "shopping" | "house" | "work";
export type EventStatus = "maybe" | "confirmed";
export type EventPrecision = "date" | "range" | "part" | "month" | "tbd";

export interface HouseholdEvent {
  id: string;
  household_id: string;
  title: string;
  category: EventCategory;
  status: EventStatus;
  precision: EventPrecision;
  start_date: string | null;
  end_date: string | null;
  /** 上旬 1 / 中旬 2 / 下旬 3（precision = 'part' のとき） */
  part: number | null;
  yearly: boolean;
  url: string | null;
  memo: string | null;
  created_at: string;
}

export const CATEGORIES: EventCategory[] = ["anniversary", "event", "shopping", "house", "work"];

/** 画面に出す名前。1行に収まるよう短い普通の言葉にしてある（DB の値は変えない） */
export const CATEGORY_LABEL: Record<EventCategory, string> = {
  anniversary: "special",
  event: "event",
  shopping: "shop",
  house: "house",
  work: "work",
};

export const CATEGORY_COLOR: Record<EventCategory, string> = {
  anniversary: "#e88a9a",
  event: "#6b8fd6",
  shopping: "#e0a84a",
  house: "#6fae7f",
  work: "#9a8fc9",
};

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PART = ["", "early", "mid", "late"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
};
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

/** 年をずらす。2/29 は、うるう年でない年は 2/28 にする */
function shiftYear(s: string, years: number): string {
  const { y, m, d } = parse(s);
  const ny = y + years;
  return ymd(ny, m, Math.min(d, daysIn(ny, m)));
}

/** その行事が占める期間（両端を含む）。未定は null */
export function spanOf(e: Pick<HouseholdEvent, "precision" | "start_date" | "end_date" | "part">):
  { from: string; to: string } | null {
  if (e.precision === "tbd" || !e.start_date) return null;
  const { y, m } = parse(e.start_date);
  switch (e.precision) {
    case "date":
      return { from: e.start_date, to: e.start_date };
    case "range":
      return { from: e.start_date, to: e.end_date ?? e.start_date };
    case "part": {
      const p = e.part ?? 1;
      const from = ymd(y, m, p === 1 ? 1 : p === 2 ? 11 : 21);
      const to = ymd(y, m, p === 1 ? 10 : p === 2 ? 20 : daysIn(y, m));
      return { from, to };
    }
    case "month":
      return { from: ymd(y, m, 1), to: ymd(y, m, daysIn(y, m)) };
  }
  return null;
}

export interface Occurrence {
  event: HouseholdEvent;
  /** 表示する回の期間（毎年の行事は進めたあと）。未定は null */
  span: { from: string; to: string } | null;
  past: boolean;
}

/** 今日から見た「次の回」。毎年の行事は、終わっていれば終わっていない年まで進める */
export function occurrenceOf(e: HouseholdEvent, today: string): Occurrence {
  const span = spanOf(e);
  if (!span) return { event: e, span: null, past: false };
  if (span.to >= today) return { event: e, span, past: false };
  if (!e.yearly) return { event: e, span, past: true };
  // 上旬・月のどこか は、進めた年の月の長さで計算し直す（2月の下旬など）
  const at = (years: number) =>
    e.precision === "part" || e.precision === "month"
      ? spanOf({ ...e, start_date: shiftYear(e.start_date!, years) })!
      : { from: shiftYear(span.from, years), to: shiftYear(span.to, years) };
  let years = Math.max(1, parse(today).y - parse(span.to).y);
  let next = at(years);
  while (next.to < today) next = at(++years);
  return { event: e, span: next, past: false };
}

/** 一覧の日付の欄。"12/6 (Sat)" / "12/28–1/3" / "late Dec" / "Dec" / 未定は "" */
export function dateLabel(o: Occurrence): string {
  const e = o.event;
  if (!o.span) return "";
  const f = parse(o.span.from);
  const t = parse(o.span.to);
  switch (e.precision) {
    case "date": {
      const dow = DOW[new Date(f.y, f.m - 1, f.d).getDay()];
      return `${f.m}/${f.d} (${dow})`;
    }
    case "range":
      return o.span.from === o.span.to ? `${f.m}/${f.d}` : `${f.m}/${f.d}–${t.m}/${t.d}`;
    case "part":
      return `${PART[e.part ?? 1]} ${MON[f.m - 1]}`;
    case "month":
      return MON[f.m - 1];
  }
  return "";
}

export interface MonthGroup {
  /** "2026-12" */
  key: string;
  /** "DEC 2026" */
  label: string;
  items: Occurrence[];
}

export interface EventList {
  upcoming: MonthGroup[];
  tbd: Occurrence[];
  past: Occurrence[];
}

/**
 * 一覧を作る。いま続いている行事（始まりは過去・終わりは今日以降）は今日の月に入れる。
 * 並びは、その月の中で始まりの早い順（上旬・月のどこか、も始まりの日で並ぶ）。
 */
export function buildEventList(events: HouseholdEvent[], today: string): EventList {
  const occ = events.map((e) => occurrenceOf(e, today));
  const anchor = (o: Occurrence) => (o.span!.from < today ? today : o.span!.from);

  const upcoming = occ
    .filter((o) => o.span && !o.past)
    .sort((a, b) =>
      anchor(a).localeCompare(anchor(b)) ||
      a.span!.from.localeCompare(b.span!.from) ||
      a.span!.to.localeCompare(b.span!.to) ||
      a.event.title.localeCompare(b.event.title));

  const groups: MonthGroup[] = [];
  for (const o of upcoming) {
    const key = anchor(o).slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      const { y, m } = parse(`${key}-01`);
      g = { key, label: `${MON[m - 1].toUpperCase()} ${y}`, items: [] };
      groups.push(g);
    }
    g.items.push(o);
  }

  const tbd = occ
    .filter((o) => !o.span)
    .sort((a, b) => a.event.created_at.localeCompare(b.event.created_at));
  // 終わった行事は新しい順
  const past = occ
    .filter((o) => o.past)
    .sort((a, b) => b.span!.to.localeCompare(a.span!.to));

  return { upcoming: groups, tbd, past };
}

/** 入力の中身を確かめる。問題なければ null、あれば理由（英語の画面に出す） */
export function validateEvent(e: {
  title: string; precision: EventPrecision; start_date: string | null; end_date: string | null; part: number | null; url: string | null;
}): string | null {
  const title = e.title.trim();
  if (!title) return "name is required";
  if (title.length > 60) return "name is too long (60 max)";
  if (e.precision !== "tbd" && !e.start_date) return "date is required";
  if (e.precision === "range") {
    if (!e.end_date) return "end date is required";
    if (e.end_date < e.start_date!) return "end date is before start date";
  }
  if (e.precision === "part" && !e.part) return "choose early, mid or late";
  if (e.url && !/^https?:\/\//i.test(e.url.trim())) return "url must start with http:// or https://";
  return null;
}
