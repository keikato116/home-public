import { CalendarEvent } from "@/types";
import { GOOGLE_COLOR_HEX } from "@/lib/calendar";
import { MONTH_NAMES } from "@/lib/dates";

export type ViewMode = "day" | "month" | "year";

export function eventColor(event: CalendarEvent): string {
  return event.colorId ? GOOGLE_COLOR_HEX[event.colorId] : "#888888";
}

export function parseTaskType(summary: string): "run" | "ride" | null {
  if (summary.startsWith("run:")) return "run";
  if (summary.startsWith("ride:")) return "ride";
  return null;
}

export function getPeriodLabel(viewMode: ViewMode, selectedDate: Date): string {
  if (viewMode === "day") {
    return selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  if (viewMode === "month") {
    return `${MONTH_NAMES[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;
  }
  // year は行事の一覧（今日から先へ）。期間を前後に動かさない
  return "Events";
}
