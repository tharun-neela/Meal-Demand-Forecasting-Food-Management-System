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

export const INITIAL_CALENDAR_ENTRIES: CalendarEntry[] = [
  // Key 2026 Campus Holidays, Festivals & Mess Events
  {
    id: "cal-2026-01",
    title: "New Year Special Breakfast",
    date: "2026-01-01",
    type: "festival",
    time: "08:00 AM",
    diningHall: "All Dining Halls",
    description: "Festive breakfast with Poori Bhaji, Halwa, and Masala Chai.",
  },
  {
    id: "cal-2026-02",
    title: "Lohri Feast & Bonfire Night",
    date: "2026-01-13",
    type: "festival",
    time: "07:30 PM",
    diningHall: "All Dining Halls",
    description: "Traditional Sarson Ka Saag, Makki Di Roti, and Gajak distribution.",
  },
  {
    id: "cal-2026-03",
    title: "Republic Day Holiday",
    date: "2026-01-26",
    type: "holiday",
    time: "All Day",
    diningHall: "All Dining Halls",
    description: "Sunday holiday meal schedule followed across all hostels.",
  },
  {
    id: "cal-2026-04",
    title: "Holi Color & Sweet Feast",
    date: "2026-03-04",
    type: "festival",
    time: "12:30 PM",
    diningHall: "All Dining Halls",
    description: "Special Holi lunch featuring Gujiya, Thandai, and Chole Bhature.",
  },
  {
    id: "cal-2026-05",
    title: "Independence Day Holiday",
    date: "2026-08-15",
    type: "holiday",
    time: "All Day",
    diningHall: "All Dining Halls",
    description: "National Holiday — holiday meal timings active across campus.",
  },
  {
    id: "cal-2026-06",
    title: "Gandhi Jayanti Holiday",
    date: "2026-10-02",
    type: "holiday",
    time: "All Day",
    diningHall: "All Dining Halls",
    description: "Campus holiday schedule with Satvik lunch menu.",
  },
  {
    id: "cal-2026-07",
    title: "Diwali Grand Gala Dinner",
    date: "2026-11-08",
    type: "festival",
    time: "07:30 PM",
    diningHall: "All Dining Halls",
    description: "Festive Diwali thali with Paneer Makhani, Biryani, and Gulab Jamun.",
  },
  {
    id: "cal-2026-08",
    title: "Guru Nanak Jayanti",
    date: "2026-11-24",
    type: "festival",
    time: "All Day",
    diningHall: "All Dining Halls",
    description: "Special Langar-style Kada Prasad and Dal Makhani lunch.",
  },
  // December 2026 Campus Mess Calendar Items
  {
    id: "cal-2026-dec-01",
    title: "Monthly Menu Review Meeting",
    date: "2026-12-02",
    type: "event",
    time: "11:00 AM",
    diningHall: "All Dining Halls",
    description: "Admin & Mess Managers alignment on December winter menu.",
  },
  {
    id: "cal-2026-dec-02",
    title: "Winter Special Menu Launch",
    date: "2026-12-02",
    type: "event",
    time: "07:30 PM",
    diningHall: "All Dining Halls",
    description: "Hot Badam Milk and Gajar Ka Halwa added for winter evenings.",
  },
  {
    id: "cal-2026-dec-03",
    title: "Zero-Waste Awareness Drive",
    date: "2026-12-05",
    type: "event",
    time: "12:00 PM",
    diningHall: "BH-01 Mess",
    description: "Portion awareness campaign and single-drum audit check.",
  },
  {
    id: "cal-2026-dec-04",
    title: "End-Term Examinations",
    date: "2026-12-10",
    type: "exam",
    time: "06:45 AM",
    diningHall: "All Dining Halls",
    description: "Early breakfast starts at 6:45 AM across all dining halls during exams.",
  },
  {
    id: "cal-2026-dec-04b",
    title: "End-Term Exam Day 2",
    date: "2026-12-11",
    type: "exam",
    time: "06:45 AM",
    diningHall: "All Dining Halls",
    description: "Early breakfast service for morning examination shift.",
  },
  {
    id: "cal-2026-dec-05",
    title: "Kitchen Hygiene & FSSAI Inspection",
    date: "2026-12-14",
    type: "event",
    time: "10:30 AM",
    diningHall: "BH-02 Mess",
    description: "Scheduled monthly food safety and storage inspection.",
  },
  {
    id: "cal-2026-dec-06",
    title: "Student Feedback Open House",
    date: "2026-12-18",
    type: "event",
    time: "04:30 PM",
    diningHall: "BH-03 Mess",
    description: "Tasting feedback session with hostel student representatives.",
  },
  {
    id: "cal-2026-dec-07",
    title: "Christmas Eve Special Dinner",
    date: "2026-12-24",
    type: "festival",
    time: "07:30 PM",
    diningHall: "All Dining Halls",
    description: "Plum cake dessert, Veg Pulao, and Paneer Lababdar served.",
  },
  {
    id: "cal-2026-dec-08",
    title: "Christmas Day Holiday",
    date: "2026-12-25",
    type: "holiday",
    time: "All Day",
    diningHall: "All Dining Halls",
    description: "Official campus holiday — Sunday/Holiday meal timings apply.",
  },
  {
    id: "cal-2026-dec-09",
    title: "Winter Break Mess Consolidation",
    date: "2026-12-28",
    type: "holiday",
    time: "All Day",
    diningHall: "BH-04 Mess",
    description: "Vacation schedule active; combined dining service in BH-01 & BH-04.",
  },
  {
    id: "cal-2026-dec-10",
    title: "Year-End Inventory & Waste Audit",
    date: "2026-12-31",
    type: "event",
    time: "03:00 PM",
    diningHall: "All Dining Halls",
    description: "Annual stock closing and sustainability metrics sign-off.",
  },
];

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
