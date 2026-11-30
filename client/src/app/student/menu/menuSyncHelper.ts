"use client";

export const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const MEAL_TYPES = ["Breakfast", "Lunch", "Snacks", "Dinner"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type MealSlotsMap = Record<MealType, string[]>;
export type WeekDaysMap = Record<DayOfWeek, MealSlotsMap>;

export interface MenuWeekItem {
  weekId: string;
  weekLabel: string;
  notes?: string;
  updatedBy?: string;
  updatedAt: string;
  days: WeekDaysMap;
}

export interface HostelMenuData {
  hostelId: string;
  hostelName: string;
  linkedHallIds: string[];
  activeWeekId: string;
  weeks: MenuWeekItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface MenusApiResponse {
  menus: HostelMenuData[];
  source: "mongodb" | "fallback";
}

export const ADMIN_SYNCED_MENUS_STORAGE_KEY = "lpu_admin_synced_weekly_menus_v1";

export function getApiBaseUrl(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "http://localhost:5000/api";
}

export function normalizeHallKey(value?: string | null): string {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function readCachedAdminMenus(): HostelMenuData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ADMIN_SYNCED_MENUS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistAdminMenusCache(menus: HostelMenuData[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ADMIN_SYNCED_MENUS_STORAGE_KEY, JSON.stringify(menus));
    window.dispatchEvent(new Event("messMenuUpdated"));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertSingleHostelInCache(updatedHostel: HostelMenuData): HostelMenuData[] {
  const existing = readCachedAdminMenus();
  const idx = existing.findIndex(
    (m) => m.hostelId.toLowerCase() === updatedHostel.hostelId.toLowerCase()
  );
  const next =
    idx >= 0
      ? existing.map((m, i) => (i === idx ? updatedHostel : m))
      : [...existing, updatedHostel];
  persistAdminMenusCache(next);
  return next;
}

export async function fetchAndSyncMenusFromServer(): Promise<HostelMenuData[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/menus`, { cache: "no-store" });
    if (!res.ok) return readCachedAdminMenus();
    const data = (await res.json()) as Partial<MenusApiResponse>;
    if (Array.isArray(data.menus)) {
      persistAdminMenusCache(data.menus);
      return data.menus;
    }
  } catch {
    // fall back cleanly to localStorage cache if backend is offline
  }
  return readCachedAdminMenus();
}

const SHORT_TO_DAY_OF_WEEK: Record<string, DayOfWeek> = {
  SUN: "Sun",
  SUNDAY: "Sun",
  MON: "Mon",
  MONDAY: "Mon",
  TUE: "Tue",
  TUESDAY: "Tue",
  WED: "Wed",
  WEDNESDAY: "Wed",
  THU: "Thu",
  THURSDAY: "Thu",
  FRI: "Fri",
  FRIDAY: "Fri",
  SAT: "Sat",
  SATURDAY: "Sat",
};

const MEAL_ID_TO_TYPE: Record<"breakfast" | "lunch" | "snacks" | "dinner", MealType> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snacks",
  dinner: "Dinner",
};

export function resolveActiveStudentHallHint(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const selectedHall = localStorage.getItem("student_selected_mess");
    if (selectedHall) return selectedHall;
    const rawUser = localStorage.getItem("lpu_mess_user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed?.assignedMessHall) return String(parsed.assignedMessHall);
      if (parsed?.messHall) return String(parsed.messHall);
    }
  } catch {
    // ignore
  }
  return undefined;
}

export interface ResolvedAdminMealDishes {
  dishes: string[];
  hostelId: string;
  hostelName: string;
  weekId: string;
  weekLabel: string;
  updatedAt?: string;
}

export function resolveAdminSyncedDishes(
  dayNameOrShort: string,
  mealId: "breakfast" | "lunch" | "snacks" | "dinner",
  hallHint?: string
): ResolvedAdminMealDishes | null {
  const menus = readCachedAdminMenus();
  if (menus.length === 0) return null;

  const dayKey = SHORT_TO_DAY_OF_WEEK[dayNameOrShort.trim().toUpperCase()];
  const mealType = MEAL_ID_TO_TYPE[mealId];
  if (!dayKey || !mealType) return null;

  const targetHint = hallHint || resolveActiveStudentHallHint();
  let matchedHostel: HostelMenuData | undefined;

  if (targetHint) {
    const normalizedTarget = normalizeHallKey(targetHint);
    matchedHostel = menus.find((h) => {
      if (normalizeHallKey(h.hostelId) === normalizedTarget) return true;
      return (h.linkedHallIds || []).some((id) => normalizeHallKey(id) === normalizedTarget);
    });
  }

  if (!matchedHostel) {
    matchedHostel = menus[0];
  }
  if (!matchedHostel || !Array.isArray(matchedHostel.weeks) || matchedHostel.weeks.length === 0) {
    return null;
  }

  const activeWeek =
    matchedHostel.weeks.find((w) => w.weekId === matchedHostel!.activeWeekId) ||
    matchedHostel.weeks[0];
  if (!activeWeek || !activeWeek.days || !activeWeek.days[dayKey]) {
    return null;
  }

  const dishes = activeWeek.days[dayKey][mealType];
  if (!Array.isArray(dishes)) return null;

  return {
    dishes,
    hostelId: matchedHostel.hostelId,
    hostelName: matchedHostel.hostelName,
    weekId: activeWeek.weekId,
    weekLabel: activeWeek.weekLabel,
    updatedAt: activeWeek.updatedAt,
  };
}
