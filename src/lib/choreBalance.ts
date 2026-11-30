// 家事の分担（ホームの「今月の分担」）。
//
// 数えるのは、ホームの CHORES 欄に出る家事（担当者のいない家事、user_id が空）だけ。
// 担当者のいる家事（PERSONAL）はその人の仕事なので比べない。
// 点数は「チェックした回数 × 家事の重さ」（重さは 1 軽い / 2 普通 / 3 重い。無ければ 2。0 = 無 は数えない）。
// 記録されるのは「チェックした人」なので、代わりにチェックした分はチェックした人に入る。

export interface BalanceDef {
  id: string;
  label: string;
  user_id: string | null;
  weight?: number;
}

export interface BalanceCompletion {
  definition_id: string;
  completed_by: string | null;
  completed_on: string;
}

/**
 * 内訳の1行。同じ名前の家事（曜日ごとに分けて入れた「洗濯」など）は1行にまとめる。
 */
export interface ChoreRow {
  /** まとめた名前（行の key にも使う） */
  id: string;
  label: string;
  /** まとめた家事の重さがそろっていればその値。ばらばらなら null */
  weight: number | null;
  /** member id → 今月の回数 */
  counts: Record<string, number>;
  /** 今月の点数（回数 × 重さの合計）。並べ替えに使う */
  points: number;
}

export interface MonthPoints {
  /** member id → 点数 */
  points: Record<string, number>;
  total: number;
}

export interface ChoreBalance {
  thisMonth: MonthPoints;
  prevMonth: MonthPoints;
  /** 今月チェックのあった家事。点数の多い順 */
  chores: ChoreRow[];
}

/** 重さ。0（無）は分担に数えない。無い・おかしな値は 2（普） */
export const weightOf = (def: { weight?: number }) =>
  def.weight === 0 || def.weight === 1 || def.weight === 3 ? def.weight : 2;

/** "YYYY-MM-01"（今月の初日）と先月の初日。端末の日付で決める */
export function monthStarts(now: Date): { thisStart: string; prevStart: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = now.getFullYear();
  const m = now.getMonth();
  const prev = new Date(y, m - 1, 1);
  return {
    thisStart: `${y}-${pad(m + 1)}-01`,
    prevStart: `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}-01`,
  };
}

export function computeChoreBalance(
  defs: BalanceDef[],
  completions: BalanceCompletion[],
  memberIds: string[],
  thisStart: string,
  prevStart: string,
): ChoreBalance {
  const shared = new Map(defs.filter((d) => !d.user_id).map((d) => [d.id, d]));
  const empty = (): MonthPoints => ({
    points: Object.fromEntries(memberIds.map((id) => [id, 0])),
    total: 0,
  });
  const thisMonth = empty();
  const prevMonth = empty();
  const rows = new Map<string, ChoreRow>();

  for (const c of completions) {
    const def = shared.get(c.definition_id);
    // 世帯を抜けた人・消えたアカウントの分は数えない
    if (!def || !c.completed_by || !memberIds.includes(c.completed_by)) continue;
    const w = weightOf(def);
    if (w === 0) continue;  // 無（精算など）は数えない
    if (c.completed_on >= thisStart) {
      thisMonth.points[c.completed_by] += w;
      thisMonth.total += w;
      // 同じ名前の家事は1行にまとめる（前後の空白は無視）
      const key = def.label.trim();
      const row = rows.get(key) ?? {
        id: key, label: key, weight: w, points: 0,
        counts: Object.fromEntries(memberIds.map((id) => [id, 0])),
      };
      if (row.weight !== w) row.weight = null;
      row.counts[c.completed_by] += 1;
      row.points += w;
      rows.set(key, row);
    } else if (c.completed_on >= prevStart) {
      prevMonth.points[c.completed_by] += w;
      prevMonth.total += w;
    }
  }

  const chores = Array.from(rows.values()).sort((a, b) => b.points - a.points || a.label.localeCompare(b.label));
  return { thisMonth, prevMonth, chores };
}

/** 割合（%）。合計 0 なら null。2人の合計がちょうど 100 になるようにする */
export function sharePercents(month: MonthPoints, memberIds: string[]): number[] | null {
  if (month.total === 0) return null;
  const first = Math.round((month.points[memberIds[0]] / month.total) * 100);
  return [first, 100 - first];
}
