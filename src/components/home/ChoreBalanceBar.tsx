"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/store/authStore";
import { useTodoStore } from "@/store/todoStore";
import {
  computeChoreBalance, monthStarts, sharePercents, type BalanceCompletion,
} from "@/lib/choreBalance";
import { cn } from "@/lib/utils";

// 今月の家事の分担。CHORES 欄の下に細いバー1本、押すと家事ごとの内訳。
// 勝ち負けに見えないよう、色は2人とも落ち着いたものにし、言葉も「分担」だけにする。
// 「やった人がチェックする」約束で使う（記録されるのはチェックした人）。

const MAX_DOTS = 10;

function Dots({ n, align }: { n: number; align: "left" | "right" }) {
  if (n === 0) return <span />;
  const shown = Math.min(n, MAX_DOTS);
  return (
    <span className={cn("flex items-center gap-[3px]", align === "right" && "flex-row-reverse")}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className="w-[6px] h-[6px] rounded-full bg-foreground" style={{ opacity: 0.55 }} />
      ))}
      {n > MAX_DOTS && <span className="text-[9px] text-muted-foreground tabular-nums">{n}</span>}
    </span>
  );
}

export function ChoreBalanceBar() {
  const householdId = useAuthStore((s) => s.householdId);
  const members = useAuthStore((s) => s.members);
  const defs = useTodoStore((s) => s.routineDefinitions);
  const completedToday = useTodoStore((s) => s.completedRoutineIds);
  const [completions, setCompletions] = useState<BalanceCompletion[] | null>(null);
  const [open, setOpen] = useState(false);

  const { thisStart, prevStart } = monthStarts(new Date());
  // 今日のチェックが変わったら読み直す（点数が動くので）
  const todayKey = Array.from(completedToday).sort().join(",");

  useEffect(() => {
    if (!householdId) return;
    let cancelled = false;
    createClient()
      .from("routine_completions")
      .select("definition_id, completed_by, completed_on")
      .eq("household_id", householdId)
      .gte("completed_on", prevStart)
      .then(({ data }: { data: BalanceCompletion[] | null }) => {
        if (!cancelled) setCompletions(data ?? []);
      });
    return () => { cancelled = true; };
  }, [householdId, prevStart, todayKey]);

  const ids = members.map((m) => m.userId);
  const names = members.map((m) => (m.displayName ?? "").split(" ")[0] || "?");
  const balance = useMemo(
    () => (completions ? computeChoreBalance(defs, completions, ids, thisStart, prevStart) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [completions, defs, ids.join(","), thisStart, prevStart],
  );

  // 2人そろっているときだけ出す
  if (members.length !== 2 || !balance) return null;

  const now = sharePercents(balance.thisMonth, ids);
  const prev = sharePercents(balance.prevMonth, ids);

  return (
    <div className="mt-2 pt-2 border-t border-border/30">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full text-left"
        aria-expanded={open}
        aria-label="今月の家事の分担"
      >
        <div className="flex items-center gap-2">
          <span className="text-[9px] tracking-[0.2em] text-muted-foreground flex-shrink-0">今月</span>
          <span className="text-[10px] text-muted-foreground flex-shrink-0 max-w-[4.5rem] truncate">{names[0]}</span>
          <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-border flex">
            {now && <div className="h-full bg-foreground" style={{ width: `${now[0]}%`, opacity: 0.6 }} />}
          </div>
          <span className="text-[10px] text-muted-foreground flex-shrink-0 max-w-[4.5rem] truncate">{names[1]}</span>
          <ChevronDown size={11} className={cn("text-muted-foreground transition-transform flex-shrink-0", open && "rotate-180")} />
        </div>
        <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground mt-0.5 pl-8 pr-5">
          {now ? (
            <>
              <span>{now[0]}%</span>
              <span>{now[1]}%</span>
            </>
          ) : (
            <span className="mx-auto">今月はまだ記録がありません</span>
          )}
        </div>
      </button>

      {open && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-baseline justify-between">
            <p className="text-[9px] tracking-[0.2em] text-muted-foreground">今月の分担</p>
            <p className="text-[9px] text-muted-foreground tabular-nums">
              先月 {prev ? `${names[0]} ${prev[0]} : ${names[1]} ${prev[1]}` : "記録なし"}
            </p>
          </div>
          {balance.chores.length === 0 && (
            <p className="text-[11px] text-muted-foreground">今月チェックされた家事はまだありません</p>
          )}
          {balance.chores.map((r) => (
            <div key={r.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-2">
              <span className="text-[12px] truncate">
                {r.label}
                {r.weight !== 2 && (
                  <span className="ml-1 text-[9px] text-muted-foreground">{r.weight === 3 ? "重" : "軽"}</span>
                )}
              </span>
              <span className="w-[5.5rem] min-h-[1rem] flex items-center justify-end"><Dots n={r.counts[ids[0]] ?? 0} align="right" /></span>
              <span className="w-[5.5rem] min-h-[1rem] flex items-center justify-start border-l border-border pl-2"><Dots n={r.counts[ids[1]] ?? 0} align="left" /></span>
            </div>
          ))}
          {balance.chores.length > 0 && (
            <div className="grid grid-cols-[1fr_auto_auto] gap-2 text-[9px] text-muted-foreground">
              <span />
              <span className="w-[5.5rem] text-right truncate">{names[0]}</span>
              <span className="w-[5.5rem] pl-2 truncate">{names[1]}</span>
            </div>
          )}
          <p className="text-[10px] text-muted-foreground/70 leading-relaxed pt-1">
            割合は「回数 × 家事の重さ」（軽1・普2・重3。設定の WEEKLY CHORES で変えられます）。
            担当者のいる家事（PERSONAL）は数えません。
          </p>
        </div>
      )}
    </div>
  );
}
