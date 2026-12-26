import type { StudyDaySlot } from "@/types/database";

const LAGOS_TIMEZONE = "Africa/Lagos";

/**
 * Returns YYYY-MM-DD for the current date (or given Date) in Africa/Lagos.
 */
export function getLagosDateISO(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns the weekday name (Monday..Sunday) in Africa/Lagos.
 */
export function getLagosWeekday(
  date: Date = new Date()
): StudyDaySlot["day"] {
  const dayName = new Intl.DateTimeFormat("en-US", {
    timeZone: LAGOS_TIMEZONE,
    weekday: "long",
  }).format(date);

  return dayName as StudyDaySlot["day"];
}

/**
 * Returns Monday..Sunday ISO date bounds (YYYY-MM-DD) for the current week in Africa/Lagos.
 */
export function getLagosWeekBounds(date: Date = new Date()): {
  weekStartISO: string;
  weekEndISO: string;
} {
  const todayISO = getLagosDateISO(date);
  const [y, m, d] = todayISO.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const monday = new Date(utcDate);
  monday.setUTCDate(utcDate.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    weekStartISO: monday.toISOString().slice(0, 10),
    weekEndISO: sunday.toISOString().slice(0, 10),
  };
}

export function formatLagosDateTime(isoString: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: LAGOS_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(isoString));
}

export function toLagosDateTimeLocal(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
