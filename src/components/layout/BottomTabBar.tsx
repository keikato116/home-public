"use client";

import { useAuthStore } from "@/store/authStore";
import { useSubscriptionStore } from "@/store/subscriptionStore";
import { usePrefsStore } from "@/store/prefsStore";
import { PREMIUM_TABS, PAIR_ONLY_TABS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  Home, Calendar, ChefHat,
  ShoppingCart, Receipt, BookOpen, Settings,
} from "lucide-react";

const TABS = [
  { id: "home",     icon: Home },
  { id: "calendar", icon: Calendar },
  { id: "cook",     icon: ChefHat },
  { id: "shopping", icon: ShoppingCart },
  { id: "split",    icon: Receipt },
  { id: "recipe",   icon: BookOpen },
];

export function BottomTabBar() {
  const { activeTab, setActiveTab, settingsOpen, setSettingsOpen, bumpCalendarView, bumpSettingsHome, memberCount } = useAuthStore();
  const entitled = useSubscriptionStore((s) => s.entitled);
  const hiddenTabs = usePrefsStore((s) => s.hiddenTabs);

  // 判定が終わるまで（null）はプレミアムタブを出さない。先に出してから消すと
  // 起動のたびにタブがちらついて、購入済みユーザーには不具合に見える。
  // ソロ判定は逆で、未取得（null）のうちは隠さない。ペアの人のタブが
  // 起動のたびに消えて見えるほうが目立つため。
  const solo = memberCount !== null && memberCount <= 1;
  const tabs = TABS.filter((t) => {
    if (!entitled && (PREMIUM_TABS as readonly string[]).includes(t.id)) return false;
    if (solo && (PAIR_ONLY_TABS as readonly string[]).includes(t.id)) return false;
    // 設定で非表示にしたタブ（ホームは非表示にできない）
    if (t.id !== "home" && hiddenTabs.includes(t.id)) return false;
    return true;
  });

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-background border-t border-border/50 flex items-center"
      style={{ paddingBottom: "var(--safe-bottom)" }}
    >
      <div className="flex flex-1 items-center justify-evenly">
        {tabs.map(({ id, icon: Icon }) => {
          // 設定を開いている間は、設定のボタンだけを選択中にする
          const active = !settingsOpen && activeTab === id;
          return (
            <button
              key={id}
              onClick={() => {
                // 設定は他のタブと同じ扱い。別のタブを押せば設定を閉じてそのタブへ
                if (settingsOpen) { setSettingsOpen(false); setActiveTab(id); return; }
                if (activeTab === id && id === "calendar") bumpCalendarView();
                else setActiveTab(id);
              }}
              className="relative flex flex-col items-center justify-center pt-3 px-2 transition-colors"
              style={{ paddingBottom: "var(--tabbar-pad-bottom)" }}
            >
              <Icon
                size={20}
                strokeWidth={active ? 2 : 1.5}
                className={cn(
                  "transition-colors",
                  active ? "text-foreground" : "text-muted-foreground/60"
                )}
              />
              {active && (
                <span
                  className="absolute w-1 h-1 rounded-full bg-foreground"
                  style={{ bottom: "var(--tabbar-dot-bottom)" }}
                />
              )}
            </button>
          );
        })}
      </div>
      <button
        onClick={() => (settingsOpen ? bumpSettingsHome() : setSettingsOpen(true))}
        className="relative w-10 flex-shrink-0 flex items-center justify-center pt-3 transition-colors"
        style={{ paddingBottom: "var(--tabbar-pad-bottom)" }}
        aria-label="settings"
        aria-current={settingsOpen ? "page" : undefined}
      >
        <Settings
          size={18}
          strokeWidth={settingsOpen ? 2 : 1.5}
          className={settingsOpen ? "text-foreground" : "text-muted-foreground/60"}
        />
        {settingsOpen && (
          <span
            className="absolute w-1 h-1 rounded-full bg-foreground"
            style={{ bottom: "var(--tabbar-dot-bottom)" }}
          />
        )}
      </button>
    </nav>
  );
}
