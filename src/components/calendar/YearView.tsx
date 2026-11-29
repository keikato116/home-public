"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";
import { safeExternalUrl } from "@/lib/recipeSteps";
import { useAuthStore } from "@/store/authStore";
import { useHouseholdEventStore } from "@/store/householdEventStore";
import {
  buildEventList, dateLabel, CATEGORIES, CATEGORY_COLOR, CATEGORY_LABEL,
  type EventCategory, type EventStatus, type HouseholdEvent, type Occurrence,
} from "@/lib/householdEvents";
import { EventSheet } from "./EventSheet";

// カレンダータブの year。2人で共有する行事を、月ごとの見出しで時間順に並べる。
// Google の予定は出さない（それは day / week / month）。

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-[10px] tracking-wide px-2 py-1 rounded transition-colors flex-shrink-0",
        active ? "bg-foreground text-background" : "text-muted-foreground"
      )}
    >
      {children}
    </button>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 pt-5 pb-1.5">
      <span className="text-[9px] tracking-[0.3em] text-muted-foreground uppercase flex-shrink-0">{children}</span>
      <span className="flex-1 border-t border-border" />
    </div>
  );
}

// 行頭の ● で maybe ⇄ confirmed を切り替える。塗りつぶし = confirmed、輪 = maybe。
// 押せる範囲を広げるため、点のまわりに余白を持たせたボタンにしてある。
function EventRow({ o, onOpen, onToggle, muted }: {
  o: Occurrence; onOpen: () => void; onToggle: () => void; muted?: boolean;
}) {
  const e = o.event;
  const link = safeExternalUrl(e.url);
  const label = dateLabel(o);
  const maybe = e.status === "maybe";
  const color = CATEGORY_COLOR[e.category];
  return (
    <div className="flex items-center gap-1.5 border-b border-border/40">
      <button
        type="button"
        onClick={onToggle}
        aria-label={maybe ? "mark as confirmed" : "mark as maybe"}
        className="p-2 -ml-2 flex-shrink-0"
      >
        <span
          className="block w-2 h-2 rounded-full"
          style={maybe ? { boxShadow: `inset 0 0 0 1.5px ${color}` } : { background: color }}
        />
      </button>
      <button
        type="button"
        onClick={onOpen}
        className={cn("flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left", (maybe || muted) && "opacity-45")}
      >
        {label && (
          <span className="text-[11px] text-muted-foreground tabular-nums w-[5.5rem] flex-shrink-0">{label}</span>
        )}
        <span className="text-[13px] truncate">{e.title}</span>
      </button>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer" aria-label="open link"
          className={cn("text-muted-foreground p-1 -m-1 flex-shrink-0", (maybe || muted) && "opacity-45")}>
          <ExternalLink size={12} />
        </a>
      )}
    </div>
  );
}

export function YearView() {
  const householdId = useAuthStore((s) => s.householdId);
  const { events, loaded, error, load, save, remove, setStatus: setEventStatus } = useHouseholdEventStore();
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [category, setCategory] = useState<EventCategory | "all">("all");
  const [status, setStatus] = useState<EventStatus | "all">("all");
  const [editing, setEditing] = useState<HouseholdEvent | "new" | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    if (householdId) load(householdId);
  }, [householdId, load]);

  const today = toDateStr(new Date());
  const list = useMemo(() => {
    const shown = events.filter((e) =>
      (category === "all" || e.category === category) && (status === "all" || e.status === status));
    return buildEventList(shown, today);
  }, [events, category, status, today]);

  const open = (e: HouseholdEvent) => setEditing(e);
  const toggle = async (e: HouseholdEvent) => {
    setToggleError(null);
    const failed = await setEventStatus(e.id, e.status === "maybe" ? "confirmed" : "maybe");
    if (failed) setToggleError(failed);
  };
  const empty = list.upcoming.length === 0 && list.tbd.length === 0 && list.past.length === 0;

  return (
    <div className="flex-1 overflow-y-auto px-7 pb-8">
      {/* 絞り込み: 種類 / 候補・決定 */}
      <div className="flex flex-wrap gap-y-1 gap-x-0.5 pb-1 -mx-1">
        <FilterChip active={category === "all"} onClick={() => setCategory("all")}>all</FilterChip>
        {CATEGORIES.map((c) => (
          <FilterChip key={c} active={category === c} onClick={() => setCategory(c)}>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: CATEGORY_COLOR[c] }} />
              {CATEGORY_LABEL[c]}
            </span>
          </FilterChip>
        ))}
      </div>
      <div className="flex gap-0.5 pb-1 -mx-1">
        <FilterChip active={status === "all"} onClick={() => setStatus("all")}>all</FilterChip>
        <FilterChip active={status === "maybe"} onClick={() => setStatus("maybe")}>maybe</FilterChip>
        <FilterChip active={status === "confirmed"} onClick={() => setStatus("confirmed")}>confirmed</FilterChip>
      </div>

      {error && <p className="text-[11px] text-muted-foreground pt-4">{error}</p>}
      {toggleError && <p className="text-[11px] text-red-500 pt-2">{toggleError}</p>}
      {!loaded && <p className="text-[11px] text-muted-foreground pt-4">loading...</p>}
      {loaded && !error && empty && (
        <p className="text-[11px] text-muted-foreground pt-6">no events yet</p>
      )}

      {list.upcoming.map((g) => (
        <div key={g.key}>
          <SectionHeader>{g.label}</SectionHeader>
          {g.items.map((o) => <EventRow key={o.event.id} o={o} onOpen={() => open(o.event)} onToggle={() => toggle(o.event)} />)}
        </div>
      ))}

      {list.tbd.length > 0 && (
        <div>
          <SectionHeader>TBD</SectionHeader>
          {list.tbd.map((o) => <EventRow key={o.event.id} o={o} onOpen={() => open(o.event)} onToggle={() => toggle(o.event)} />)}
        </div>
      )}

      {!error && (
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="mt-4 text-[10px] tracking-wider text-muted-foreground hover:text-foreground transition-colors"
        >
          + add
        </button>
      )}

      {list.past.length > 0 && (
        <div className="mt-8">
          <button type="button" onClick={() => setShowPast((v) => !v)}
            className="text-[10px] tracking-widest text-muted-foreground">
            past {showPast ? "▾" : "▸"}
          </button>
          {showPast && list.past.map((o) => <EventRow key={o.event.id} o={o} muted onOpen={() => open(o.event)} onToggle={() => toggle(o.event)} />)}
        </div>
      )}

      {editing && householdId && (
        <EventSheet
          initial={editing === "new" ? null : editing}
          onSave={(input) => save(householdId, input, editing === "new" ? undefined : editing.id)}
          onDelete={editing === "new" ? undefined : () => remove(editing.id)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
