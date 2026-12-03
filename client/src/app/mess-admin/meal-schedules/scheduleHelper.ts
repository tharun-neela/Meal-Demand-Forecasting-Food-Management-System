"use client";

import { getApiBaseUrl, normalizeHallKey, resolveActiveStudentHallHint } from "../../student/menu/menuSyncHelper";

export interface TimingWindow {
  Breakfast: string;
  Lunch: string;
  Snacks: string;
  Dinner: string;
}

export interface MealScheduleItem {
  hallId: string;
  hallName: string;
  blockName: string;
  capacity: number;
  status: "Active" | "Maintenance";
  isConfigured?: boolean;
  workingDays: TimingWindow;
  sundaysHolidays: TimingWindow;
  notes?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SchedulesApiResponse {
  schedules: MealScheduleItem[];
  source: "mongodb" | "fallback";
}

export const MEAL_SCHEDULES_STORAGE_KEY = "lpu_mess_meal_schedules_v1";

export const EMPTY_TIMINGS: TimingWindow = {
  Breakfast: "",
  Lunch: "",
  Snacks: "",
  Dinner: "",
};

export const DEFAULT_WORKING_TIMINGS: TimingWindow = {
  Breakfast: "07:30 AM – 09:30 AM",
  Lunch: "11:30 AM – 03:00 PM",
  Snacks: "05:00 PM – 06:30 PM",
  Dinner: "07:30 PM – 09:30 PM",
};

export const DEFAULT_SUNDAY_TIMINGS: TimingWindow = {
  Breakfast: "08:00 AM – 10:00 AM",
  Lunch: "12:30 PM – 03:00 PM",
  Snacks: "05:00 PM – 06:30 PM",
  Dinner: "07:30 PM – 09:30 PM",
};

export function readCachedSchedules(): MealScheduleItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MEAL_SCHEDULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSchedulesCache(schedules: MealScheduleItem[]): void {
  if (typeof window === "undefined") return;
  try {
    const nextJson = JSON.stringify(schedules);
    const prevJson = localStorage.getItem(MEAL_SCHEDULES_STORAGE_KEY);
    if (prevJson === nextJson) return;
    localStorage.setItem(MEAL_SCHEDULES_STORAGE_KEY, nextJson);
    window.dispatchEvent(new Event("messMenuUpdated"));
    window.dispatchEvent(new Event("mealSchedulesUpdated"));
  } catch {
    // ignore storage errors
  }
}

export async function fetchAllSchedulesApi(): Promise<SchedulesApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/schedules`, { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to load meal schedules (${res.status})`);
  }
  if (Array.isArray(data.schedules)) {
    persistSchedulesCache(data.schedules);
  }
  return data as SchedulesApiResponse;
}

let inFlightSchedulesFetch: Promise<MealScheduleItem[]> | null = null;
let lastSchedulesSyncAt = 0;

if (typeof window !== "undefined") {
  window.addEventListener("mealSchedulesUpdated", () => {
    lastSchedulesSyncAt = 0;
  });
}

export async function fetchAndSyncSchedulesFromServer(force = false): Promise<MealScheduleItem[]> {
  if (!force && inFlightSchedulesFetch) {
    return inFlightSchedulesFetch;
  }
  const now = Date.now();
  if (!force && now - lastSchedulesSyncAt < 30000) {
    const cached = readCachedSchedules();
    if (cached.length > 0) return cached;
  }

  inFlightSchedulesFetch = (async () => {
    try {
      const res = await fetchAllSchedulesApi();
      lastSchedulesSyncAt = Date.now();
      return res.schedules;
    } catch {
      return readCachedSchedules();
    } finally {
      inFlightSchedulesFetch = null;
    }
  })();

  return inFlightSchedulesFetch;
}

export async function saveSingleHallScheduleApi(
  hallId: string,
  payload: Partial<MealScheduleItem>
): Promise<{ schedule: MealScheduleItem; source: "mongodb" | "fallback" }> {
  const res = await fetch(
    `${getApiBaseUrl()}/schedules/${encodeURIComponent(hallId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to save schedule (${res.status})`);
  }
  const existing = readCachedSchedules();
  const next = existing.some(
    (s) => s.hallId.toLowerCase() === data.schedule.hallId.toLowerCase()
  )
    ? existing.map((s) =>
        s.hallId.toLowerCase() === data.schedule.hallId.toLowerCase()
          ? data.schedule
          : s
      )
    : [...existing, data.schedule];
  persistSchedulesCache(next);
  return data;
}

export async function syncAllSchedulesApi(
  schedules: MealScheduleItem[]
): Promise<SchedulesApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/schedules/sync`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schedules }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to sync schedules (${res.status})`);
  }
  if (Array.isArray(data.schedules)) {
    persistSchedulesCache(data.schedules);
  }
  return data;
}

export async function resetAllSchedulesApi(): Promise<SchedulesApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/schedules/reset`, {
    method: "POST",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Failed to reset schedules (${res.status})`);
  }
  if (Array.isArray(data.schedules)) {
    persistSchedulesCache(data.schedules);
  }
  return data;
}

export function resolveHallTimingForDate(
  isSunday: boolean,
  hallHint?: string
): TimingWindow | null {
  const configured = readCachedSchedules().filter(
    (s) => Boolean(s.workingDays?.Breakfast && s.sundaysHolidays?.Breakfast)
  );
  if (configured.length === 0) return null;

  const targetHint = hallHint || resolveActiveStudentHallHint();
  let matched: MealScheduleItem | undefined;
  if (targetHint) {
    const cleanTarget = normalizeHallKey(targetHint);
    matched =
      configured.find(
        (s) =>
          normalizeHallKey(s.hallId) === cleanTarget ||
          normalizeHallKey(s.hallName) === cleanTarget
      ) ||
      configured.find((s) => cleanTarget.includes(normalizeHallKey(s.blockName.replace(/Block/i, ""))));
  }
  if (!matched) {
    matched = configured[0];
  }
  if (!matched) return null;
  return isSunday ? matched.sundaysHolidays : matched.workingDays;
}

export function to24HourTime(ampmTime: string): string {
  const m = ampmTime.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return "";
  let hh = parseInt(m[1], 10);
  const mm = m[2];
  const mer = m[3].toUpperCase();
  if (mer === "PM" && hh !== 12) hh += 12;
  if (mer === "AM" && hh === 12) hh = 0;
  return `${String(hh).padStart(2, "0")}:${mm}`;
}

export function to12HourDisplay(time24: string): string {
  const m = time24.trim().match(/^(\d{2}):(\d{2})$/);
  if (!m) return "08:00 AM";
  const hh24 = parseInt(m[1], 10);
  const mm = m[2];
  const mer = hh24 >= 12 ? "PM" : "AM";
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${String(hh12).padStart(2, "0")}:${mm} ${mer}`;
}

export function parseRangeTo24h(rangeStr: string): { start: string; end: string } {
  if (!rangeStr || !rangeStr.trim()) return { start: "", end: "" };
  const parts = rangeStr.split(/[\u2013\u2014-]/);
  if (parts.length !== 2) return { start: "", end: "" };
  return {
    start: to24HourTime(parts[0]),
    end: to24HourTime(parts[1]),
  };
}

export function format24hRangeToDisplay(start24: string, end24: string): string {
  return `${to12HourDisplay(start24)} – ${to12HourDisplay(end24)}`;
}
