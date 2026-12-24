export type CalendarEntryType = "event" | "holiday" | "festival" | "exam";

export interface CalendarEntry {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  type: CalendarEntryType;
  time?: string; // e.g. "07:30 PM" or "All Day"
  diningHall?: string; // e.g. "All Dining Halls" or "BH-01 Mess"
  description?: string;
}

export const CALENDAR_STORAGE_KEY = "lpu_mess_admin_calendar_events_v1";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const SHORT_MONTH_NAMES = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

export const WEEKDAY_MON_FIRST = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export const FULL_WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function toDateKey(year: number, monthZeroBased: number, day: number): string {
  const m = String(monthZeroBased + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function getDaysInMonth(year: number, monthZeroBased: number): number {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    monthZeroBased === 1 &&
    ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0)
  ) {
    return 29;
  }
  return days[monthZeroBased] ?? 30;
}

export function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [year, month, day] = parts;
  const dt = new Date(year, month - 1, day);
  return `${FULL_WEEKDAY_NAMES[dt.getDay()]}, ${MONTH_NAMES[dt.getMonth()]} ${day}, ${year}`;
}

export interface MonthGridCell {
  dateKey: string;
  year: number;
  month: number; // 0-indexed
  day: number;
  isCurrentMonth: boolean;
}

/**
 * Build a 42-cell (6 rows x 7 cols, Monday-first) month calendar grid.
 */
export function buildMonthGrid(year: number, monthZeroBased: number): MonthGridCell[] {
  const firstDay = new Date(year, monthZeroBased, 1);
  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthZeroBased, 1 - startOffset);

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    const y = cur.getFullYear();
    const m = cur.getMonth();
    const d = cur.getDate();
    cells.push({
      dateKey: toDateKey(y, m, d),
      year: y,
      month: m,
      day: d,
      isCurrentMonth: y === year && m === monthZeroBased,
    });
  }
  return cells;
}

export const INITIAL_CALENDAR_ENTRIES: CalendarEntry[] = [];

function getCalendarApiBase(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "http://localhost:5000/api";
}

export async function fetchCalendarEventsFromDb(): Promise<CalendarEntry[]> {
  const res = await fetch(`${getCalendarApiBase()}/calendar`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch calendar events from MongoDB");
  }
  return Array.isArray(json.data) ? (json.data as CalendarEntry[]) : [];
}

export async function saveCalendarEventToDb(
  entry: Partial<CalendarEntry>
): Promise<CalendarEntry> {
  const res = await fetch(`${getCalendarApiBase()}/calendar`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  });
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to save calendar event to MongoDB");
  }
  return json.data as CalendarEntry;
}

export async function deleteCalendarEventFromDb(id: string): Promise<void> {
  const res = await fetch(
    `${getCalendarApiBase()}/calendar/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to delete calendar event from MongoDB");
  }
}
