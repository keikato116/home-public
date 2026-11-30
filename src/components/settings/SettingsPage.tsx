"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAuthStore } from "@/store/authStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useChoreSetStore } from "@/store/choreSetStore";
import { useCalendarStore } from "@/store/calendarStore";
import { usePrefsStore } from "@/store/prefsStore";
import { useSubscriptionStore } from "@/store/subscriptionStore";
import { CalendarSettings } from "./CalendarSettings";
import { WeeklyChoresSettings } from "./WeeklyChoresSettings";
import { MonthlyChoresSettings } from "./MonthlyChoresSettings";
import { ChoreSetsSettings } from "./ChoreSetsSettings";
import { SubscriptionSettings } from "./SubscriptionSettings";
import { NotificationSettings } from "./NotificationSettings";
import { BILLING_ENABLED, HIDEABLE_TABS } from "@/lib/constants";
import { HouseholdSettings } from "./HouseholdSettings";
import { NameSettings } from "./NameSettings";
import { MealSettings } from "./MealSettings";
import { TabSettings } from "./TabSettings";
import { DeleteAccount } from "./DeleteAccount";
import { InviteSettings } from "./InviteSettings";
import { useReferralStore } from "@/store/referralStore";
import { LogOut, ChevronLeft, ChevronRight } from "lucide-react";

// 設定。項目が増えて1枚に並べると見通しが悪くなったので、
// 最初は「項目名 + 今の状態のひとこと」の一覧だけを出し、押すとその項目だけの画面を開く。

type SectionId =
  | "name" | "household" | "premium" | "invite"
  | "weekly" | "monthly" | "sets" | "notification"
  | "tabs" | "meal" | "calendar";

interface Row {
  id: SectionId;
  title: string;
  summary: string;
}

const SECTION: Record<SectionId, () => ReactNode> = {
  name: () => <NameSettings />,
  household: () => <HouseholdSettings />,
  premium: () => <SubscriptionSettings />,
  invite: () => <InviteSettings />,
  weekly: () => <WeeklyChoresSettings />,
  monthly: () => <MonthlyChoresSettings />,
  sets: () => <ChoreSetsSettings />,
  notification: () => <NotificationSettings />,
  tabs: () => <TabSettings />,
  meal: () => <MealSettings />,
  calendar: () => <CalendarSettings />,
};

function useRows(): { group: string; rows: Row[] }[] {
  const { user, displayName, members, memberCount } = useAuthStore();
  const routines = useSettingsStore((s) => s.routineDefinitions);
  const sets = useChoreSetStore((s) => s.sets);
  const calendar = useCalendarStore((s) => s.settings);
  const { hiddenTabs, mealAutoDetect } = usePrefsStore();
  const entitled = useSubscriptionStore((s) => s.entitled);
  const referralCode = useReferralStore((s) => s.status?.code ?? null);

  const partner = members.find((m) => m.userId !== user?.id)?.displayName?.split(" ")[0];
  const count = (n: number, empty = "なし") => (n === 0 ? empty : `${n}件`);
  const hidden = HIDEABLE_TABS.filter((t) => hiddenTabs.includes(t.id));
  const colors = calendar?.selected_colors?.length ?? 0;

  return [
    {
      group: "account",
      rows: [
        { id: "name", title: "name", summary: displayName || "未設定" },
        {
          id: "household",
          title: "household",
          summary: memberCount !== null && memberCount > 1 ? `${partner ?? "相手"} と2人` : "1人で使用中",
        },
        ...(BILLING_ENABLED
          ? [{ id: "premium" as const, title: "premium", summary: entitled ? "ご利用中" : "未加入" }]
          : []),
        { id: "invite", title: "referral", summary: referralCode ? `紹介コード ${referralCode}` : "紹介で1ヶ月無料" },
      ],
    },
    {
      group: "chores",
      rows: [
        { id: "weekly", title: "weekly chores", summary: count(routines.filter((r) => r.frequency === "weekly").length) },
        { id: "monthly", title: "monthly chores", summary: count(routines.filter((r) => r.frequency === "monthly").length) },
        { id: "sets", title: "chore sets", summary: sets.length ? sets.map((s) => s.name).join("・") : "なし" },
        {
          id: "notification",
          title: "notification",
          summary: `時刻あり ${routines.filter((r) => r.notify_at).length}件`,
        },
      ],
    },
    {
      group: "app",
      rows: [
        {
          id: "tabs",
          title: "tabs",
          summary: hidden.length ? `${hidden.map((t) => t.label).join("・")} を隠す` : "すべて表示",
        },
        { id: "meal", title: "meal", summary: mealAutoDetect ? "空き日を自動表示" : "自動表示なし" },
        { id: "calendar", title: "calendar", summary: colors ? `${colors}色で絞り込み` : "すべての予定" },
      ],
    },
  ];
}

export function SettingsPage() {
  const { householdId, signOut, settingsSection, settingsHomeSignal } = useAuthStore();
  const { load } = useSettingsStore();
  const loadChoreSets = useChoreSetStore((s) => s.load);
  // 割り勘の「settle: ›」などから、項目を指定して開かれることがある
  const [open, setOpen] = useState<SectionId | null>(
    settingsSection && settingsSection in SECTION ? (settingsSection as SectionId) : null,
  );
  const scroller = useRef<HTMLDivElement>(null);
  const groups = useRows();

  useEffect(() => {
    if (!householdId) return;
    load(householdId);
    loadChoreSets(householdId);
  }, [householdId, load, loadChoreSets]);

  // 開いている間に下の設定ボタンを押したら一覧に戻る
  const homeSignal = useRef(settingsHomeSignal);
  useEffect(() => {
    if (settingsHomeSignal !== homeSignal.current) {
      homeSignal.current = settingsHomeSignal;
      setOpen(null);
    }
  }, [settingsHomeSignal]);

  // 開く・戻るたびに一番上から
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [open]);

  return (
    // 下のタブのバーは隠さない（設定も他のタブと同じく、下のバーで行き来する）
    <div
      ref={scroller}
      className="fixed inset-x-0 top-0 bg-background z-40 overflow-y-auto"
      style={{ bottom: "calc(52px + var(--safe-bottom))" }}
    >
      <div className="max-w-xl mx-auto px-7 py-8">
        {open ? (
          <>
            <button
              onClick={() => setOpen(null)}
              className="flex items-center gap-1 -ml-1 mb-6 text-[11px] tracking-wider text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronLeft size={14} />
              settings
            </button>
            {SECTION[open]()}
          </>
        ) : (
          <>
            <h2 className="text-[22px] tracking-wide mb-8">settings</h2>

            <div className="space-y-7">
              {groups.map(({ group, rows }) => (
                <section key={group}>
                  <p className="text-[9px] tracking-[0.3em] text-muted-foreground uppercase mb-2 px-1">{group}</p>
                  <div className="border border-border rounded-2xl px-4">
                    {rows.map((r, i) => (
                      <button
                        key={r.id}
                        onClick={() => setOpen(r.id)}
                        className={
                          "w-full flex items-center gap-3 py-3.5 text-left" +
                          (i > 0 ? " border-t border-border/40" : "")
                        }
                      >
                        <span className="text-[13px] tracking-wide flex-shrink-0">{r.title}</span>
                        <span className="flex-1 min-w-0 text-right text-[11px] text-muted-foreground truncate">
                          {r.summary}
                        </span>
                        <ChevronRight size={14} className="text-muted-foreground/60 flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="mt-10 pt-6 border-t border-border space-y-6">
              <button
                onClick={signOut}
                className="flex items-center gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors tracking-wider"
              >
                <LogOut size={12} />
                sign out
              </button>

              <DeleteAccount />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
