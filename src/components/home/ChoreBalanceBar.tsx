"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ensureSession } from "@/lib/supabase/helpers";
import { useAuthStore } from "@/store/authStore";
import { useTodoStore } from "@/store/todoStore";
import {
  computeChoreBalance, monthStarts, sharePercents, type BalanceCompletion,
} from "@/lib/choreBalance";
import { cn } from "@/lib/utils";

// 今月の家事の分担。CHORES 欄の下に細いバー1本、押すと家事ごとの内訳（回数と短いバー）。
// 勝ち負けに見えないよう、色は2人とも落ち着いたものにし、言葉も「分担」だけにする。
// 「やった人がチェックする」約束で使う（記録されるのはチェックした人）。

/** 家事1つ分の内訳。回数と、2人の割合の短いバー（毎日の家事は月30回にもなるので点では出さない） */
function SplitRow({ left, right }: { left: number; right: number }) {
  const total = left + right;
  const pct = total === 0 ? 0 : Math.round((left / total) * 100);
  return (
    <span className="flex items-center gap-2">
      <span className="w-6 text-right text-[11px] tabular-nums text-muted-foreground">{left}</span>
      <span className="w-20 h-1 rounded-full overflow-hidden bg-border flex">
        <span className="h-full bg-foreground" style={{ width: `${pct}%`, opacity: 0.6 }} />
      </span>
      <span className="w-6 text-[11px] tabular-nums text-muted-foreground">{right}</span>
    </span>
  );
}

export function ChoreBalanceBar() {
  const householdId = useAuthStore((s) => s.householdId);
  const allMembers = useAuthStore((s) => s.members);
  const myId = useAuthStore((s) => s.user?.id);
  // 見ている本人をいつも左（黒いバー）に。相手のスマホでは相手が左になる
  const members = [...allMembers].sort((a, b) => Number(b.userId === myId) - Number(a.userId === myId));
  const defs = useTodoStore((s) => s.routineDefinitions);
  // チェックの保存が終わったとき・読み直したときに増える（画面のチェックより後）
  const completionsVersion = useTodoStore((s) => s.completionsVersion);
  const [completions, setCompletions] = useState<BalanceCompletion[] | null>(null);
  const [open, setOpen] = useState(false);

  const { thisStart, prevStart } = monthStarts(new Date());

  useEffect(() => {
    if (!householdId) return;
    let cancelled = false;
    (async () => {
      // ログインの準備が済む前に読むと、他人扱いで0件が返る（起動直後は前回の内容を先に出すので、
      // この部品がログインより先に動く）。先にログインを確かめてから読む
      await ensureSession();
      // skipped 列（2026-12-04_chore_skip.sql）の前でも読めるよう * で取る
      const { data, error } = await createClient()
        .from("routine_completions")
        .select("*")
        .eq("household_id", householdId)
        .gte("completed_on", prevStart);
      // 読めなかったときは、前に出していた分担をそのまま残す
      if (cancelled || error) return;
      // 「今回だけスキップ」した回は分担に数えない
      const rows = (data ?? []) as (BalanceCompletion & { skipped?: boolean })[];
      setCompletions(rows.filter((r) => !r.skipped));
    })();
    return () => { cancelled = true; };
  }, [householdId, prevStart, completionsVersion]);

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
          {balance.chores.length > 0 && (
            <div className="flex items-center justify-end gap-2 text-[9px] text-muted-foreground">
              <span className="w-6 text-right truncate">{names[0]}</span>
              <span className="w-20" />
              <span className="w-6 truncate">{names[1]}</span>
            </div>
          )}
          {balance.chores.map((r) => (
            <div key={r.id} className="flex items-center gap-2">
              <span className="flex-1 min-w-0 text-[12px] truncate">
                {r.label}
                {(r.weight === 1 || r.weight === 3) && (
                  <span className="ml-1 text-[9px] text-muted-foreground">{r.weight === 3 ? "重" : "軽"}</span>
                )}
              </span>
              <SplitRow left={r.counts[ids[0]] ?? 0} right={r.counts[ids[1]] ?? 0} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
