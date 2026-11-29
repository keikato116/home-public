"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { toDateStr } from "@/lib/dates";
import {
  CATEGORIES, CATEGORY_COLOR, CATEGORY_LABEL, validateEvent,
  type EventCategory, type EventPrecision, type EventStatus, type HouseholdEvent,
} from "@/lib/householdEvents";
import type { EventInput } from "@/store/householdEventStore";

// 行事の入力・編集。year の + add と、行を押したときに開く。
// 画面の文字は英語、入力する中身は日本語のまま。

const PRECISIONS: { value: EventPrecision; label: string }[] = [
  { value: "date", label: "date" },
  { value: "range", label: "range" },
  { value: "part", label: "early·mid·late" },
  { value: "month", label: "month" },
  { value: "tbd", label: "TBD" },
];
const PARTS = [{ value: 1, label: "early" }, { value: 2, label: "mid" }, { value: 3, label: "late" }];

// iOS は 16px 未満の入力欄を押すと画面を拡大してしまう
const inputStyle = { fontSize: "16px" };
const inputClass = "w-full bg-transparent border-b border-border py-1.5 outline-none placeholder:text-muted-foreground/50";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-[11px] tracking-wide px-2.5 py-1 rounded border transition-colors",
        active ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground"
      )}
    >
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[9px] tracking-[0.25em] text-muted-foreground uppercase">{label}</p>
      {children}
    </div>
  );
}

export function EventSheet({ initial, onSave, onDelete, onClose }: {
  initial: HouseholdEvent | null;
  onSave: (input: EventInput) => Promise<string | null>;
  onDelete?: () => Promise<string | null>;
  onClose: () => void;
}) {
  const today = toDateStr(new Date());
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<EventCategory>(initial?.category ?? "event");
  const [status, setStatus] = useState<EventStatus>(initial?.status ?? "confirmed");
  const [precision, setPrecision] = useState<EventPrecision>(initial?.precision ?? "date");
  const [start, setStart] = useState(initial?.start_date ?? today);
  const [end, setEnd] = useState(initial?.end_date ?? "");
  const [part, setPart] = useState<number>(initial?.part ?? 1);
  const [yearly, setYearly] = useState(initial?.yearly ?? false);
  const [url, setUrl] = useState(initial?.url ?? "");
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewport, setViewport] = useState<{ height: number; top: number } | null>(null);

  // 後ろの画面を動かさない。この画面のスクロール欄の中だけは指で動かせる
  useEffect(() => {
    const prevent = (e: TouchEvent) => {
      if ((e.target as Element | null)?.closest?.("[data-sheet-scroll]")) return;
      e.preventDefault();
    };
    document.addEventListener("touchmove", prevent, { passive: false });
    return () => document.removeEventListener("touchmove", prevent);
  }, []);

  // キーボードが出ても見出しが画面の外に押し出されないよう、見えている範囲に合わせる
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setViewport({ height: vv.height, top: vv.offsetTop });
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    update();
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  const month = start ? start.slice(0, 7) : today.slice(0, 7);

  const toInput = (): EventInput => {
    const monthStart = `${month}-01`;
    return {
      title,
      category,
      status,
      precision,
      start_date: precision === "tbd" ? null : precision === "part" || precision === "month" ? monthStart : start || null,
      end_date: precision === "range" ? end || null : null,
      part: precision === "part" ? part : null,
      yearly,
      url: url.trim() || null,
      memo: memo.trim() || null,
    };
  };

  const save = async () => {
    const input = toInput();
    const invalid = validateEvent(input);
    if (invalid) { setError(invalid); return; }
    setBusy(true);
    setError(null);
    const failed = await onSave(input);
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  };

  const remove = async () => {
    if (!onDelete) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setBusy(true);
    const failed = await onDelete();
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  };

  return (
    <div
      className="fixed inset-x-0 z-50 bg-background flex flex-col"
      style={{ top: viewport ? `${viewport.top}px` : 0, height: viewport ? `${viewport.height}px` : "100dvh" }}
    >
      <div className="flex items-center justify-between px-6 pt-12 pb-4 border-b border-border/30">
        <button onClick={onClose} className="text-muted-foreground p-1" aria-label="close">
          <X size={16} />
        </button>
        <p className="text-[11px] tracking-widest text-muted-foreground uppercase">{initial ? "edit event" : "add event"}</p>
        <div className="w-6" />
      </div>

      <div data-sheet-scroll className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="px-6 py-6 space-y-6">
          <Field label="name">
            <input
              autoFocus={!initial}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              placeholder="ライブ、大掃除…"
              style={inputStyle}
              className={inputClass}
            />
          </Field>

          <Field label="type">
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: CATEGORY_COLOR[c] }} />
                    {CATEGORY_LABEL[c]}
                  </span>
                </Chip>
              ))}
            </div>
          </Field>

          <Field label="status">
            <div className="flex gap-2">
              <Chip active={status === "confirmed"} onClick={() => setStatus("confirmed")}>confirmed</Chip>
              <Chip active={status === "maybe"} onClick={() => setStatus("maybe")}>maybe</Chip>
            </div>
          </Field>

          <Field label="when">
            <div className="flex flex-wrap gap-2">
              {PRECISIONS.map((p) => (
                <Chip key={p.value} active={precision === p.value} onClick={() => setPrecision(p.value)}>{p.label}</Chip>
              ))}
            </div>
            <div className="pt-2">
              {(precision === "date" || precision === "range") && (
                <div className="flex items-center gap-3">
                  <input type="date" value={start} onChange={(e) => setStart(e.target.value)}
                    style={inputStyle} className={cn(inputClass, "flex-1 min-w-0")} aria-label={precision === "range" ? "from" : "date"} />
                  {precision === "range" && (
                    <>
                      <span className="text-muted-foreground text-[12px]">–</span>
                      <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)}
                        style={inputStyle} className={cn(inputClass, "flex-1 min-w-0")} aria-label="to" />
                    </>
                  )}
                </div>
              )}
              {(precision === "part" || precision === "month") && (
                <div className="space-y-3">
                  <input type="month" value={month} onChange={(e) => e.target.value && setStart(`${e.target.value}-01`)}
                    style={inputStyle} className={inputClass} aria-label="month" />
                  {precision === "part" && (
                    <div className="flex gap-2">
                      {PARTS.map((p) => (
                        <Chip key={p.value} active={part === p.value} onClick={() => setPart(p.value)}>{p.label}</Chip>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {precision === "tbd" && (
                <p className="text-[11px] text-muted-foreground">listed under TBD until a date is set</p>
              )}
            </div>
          </Field>

          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={yearly} onChange={(e) => setYearly(e.target.checked)}
              className="w-3.5 h-3.5 accent-foreground" />
            <span className="text-[12px] tracking-wide">every year</span>
          </label>

          <Field label="url">
            <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)}
              placeholder="https://" autoCapitalize="off" autoCorrect="off"
              style={inputStyle} className={inputClass} />
          </Field>

          <Field label="memo">
            <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={3} maxLength={500}
              style={inputStyle} className={cn(inputClass, "resize-none")} />
          </Field>

          {error && <p className="text-[11px] text-red-500">{error}</p>}
        </div>
      </div>

      <div className="px-5 py-4 bg-background border-t border-border/30 flex gap-3"
        style={{ paddingBottom: "calc(1rem + var(--safe-bottom))" }}>
        {onDelete && (
          <button onClick={remove} disabled={busy}
            className={cn("rounded-xl px-4 py-3.5 text-[12px] tracking-wider border transition-colors disabled:opacity-40",
              confirmDelete ? "border-red-500 text-red-500" : "border-border text-muted-foreground")}>
            {confirmDelete ? "tap to delete" : "delete"}
          </button>
        )}
        <button onClick={save} disabled={busy}
          className="flex-1 bg-foreground text-background rounded-xl py-3.5 text-[13px] tracking-wider disabled:opacity-40">
          {busy ? "saving..." : "save"}
        </button>
      </div>
    </div>
  );
}
