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
    const nextJson = JSON.stringify(menus);
    const prevJson = localStorage.getItem(ADMIN_SYNCED_MENUS_STORAGE_KEY);
    if (prevJson === nextJson) return;
    localStorage.setItem(ADMIN_SYNCED_MENUS_STORAGE_KEY, nextJson);
    window.dispatchEvent(new Event("messMenuUpdated"));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertSingleHostelInCache(
  updatedHostel: HostelMenuData,
  previousHostelId: string = updatedHostel.hostelId
): HostelMenuData[] {
  const existing = readCachedAdminMenus();
  const idx = existing.findIndex(
    (m) =>
      m.hostelId.toLowerCase() === previousHostelId.toLowerCase() ||
      m.hostelId.toLowerCase() === updatedHostel.hostelId.toLowerCase()
  );
  const next =
    idx >= 0
      ? existing.map((m, i) => (i === idx ? updatedHostel : m))
      : [...existing, updatedHostel];
  persistAdminMenusCache(next);
  return next;
}

let inFlightMenusFetch: Promise<HostelMenuData[]> | null = null;
let lastMenusSyncAt = 0;

if (typeof window !== "undefined") {
  window.addEventListener("messMenusUpdated", () => {
    lastMenusSyncAt = 0;
  });
}

export async function fetchAndSyncMenusFromServer(force = false): Promise<HostelMenuData[]> {
  if (!force && inFlightMenusFetch) {
    return inFlightMenusFetch;
  }
  const now = Date.now();
  if (!force && now - lastMenusSyncAt < 30000) {
    const cached = readCachedAdminMenus();
    if (cached.length > 0) return cached;
  }

  inFlightMenusFetch = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/menus`, { cache: "no-store" });
      if (!res.ok) return readCachedAdminMenus();
      const data = (await res.json()) as Partial<MenusApiResponse>;
      if (Array.isArray(data.menus)) {
        lastMenusSyncAt = Date.now();
        persistAdminMenusCache(data.menus);
        return data.menus;
      }
    } catch {
      // fall back cleanly to localStorage cache if backend is offline
    } finally {
      inFlightMenusFetch = null;
    }
    return readCachedAdminMenus();
  })();

  return inFlightMenusFetch;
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
  updatedBy?: string;
  isAdminCustomized: boolean;
}

export function findHostelMenuForHint(hallHint?: string): HostelMenuData | null {
  const menus = readCachedAdminMenus();
  if (menus.length === 0) return null;

  const targetHint = hallHint || resolveActiveStudentHallHint();
  if (!targetHint) return menus[0] || null;

  const normalizedTarget = normalizeHallKey(targetHint);
  const blockMatch = targetHint.toUpperCase().match(/[A-Z]{2,3}[-\s]?\d{1,2}/);
  const blockPrefix = blockMatch ? normalizeHallKey(blockMatch[0]) : "";

  const matched =
    menus.find((h) => {
      if (normalizeHallKey(h.hostelId) === normalizedTarget) return true;
      if (normalizeHallKey(h.hostelName) === normalizedTarget) return true;
      return (h.linkedHallIds || []).some((id) => normalizeHallKey(id) === normalizedTarget);
    }) ||
    (blockPrefix
      ? menus.find((h) => {
          if (normalizeHallKey(h.hostelId).startsWith(blockPrefix)) return true;
          if (normalizeHallKey(h.hostelName).startsWith(blockPrefix)) return true;
          return (h.linkedHallIds || []).some((id) =>
            normalizeHallKey(id).startsWith(blockPrefix)
          );
        })
      : undefined);

  return matched || null;
}

export function hasConfiguredMenuForHall(hallHint?: string): boolean {
  const menus = readCachedAdminMenus();
  if (menus.length === 0) return true; // default until backend cache hydrates
  const matched = findHostelMenuForHint(hallHint);
  return Boolean(matched && Array.isArray(matched.weeks) && matched.weeks.length > 0);
}

export function resolveAdminSyncedDishes(
  dayNameOrShort: string,
  mealId: "breakfast" | "lunch" | "snacks" | "dinner",
  targetWeekNumber?: 1 | 2,
  hallHint?: string,
  isTodayTarget: boolean = false
): ResolvedAdminMealDishes | null {
  const dayKey = SHORT_TO_DAY_OF_WEEK[dayNameOrShort.trim().toUpperCase()];
  const mealType = MEAL_ID_TO_TYPE[mealId];
  if (!dayKey || !mealType) return null;

  const matchedHostel = findHostelMenuForHint(hallHint);

  if (!matchedHostel || !Array.isArray(matchedHostel.weeks) || matchedHostel.weeks.length === 0) {
    return null;
  }

  const expectedRotationWeekId = targetWeekNumber === 1 ? "Week-01" : targetWeekNumber === 2 ? "Week-02" : undefined;
  const activeIsStandardCycle =
    matchedHostel.activeWeekId === "Week-01" || matchedHostel.activeWeekId === "Week-02";

  // Today honors the Admin's explicit Active Week; other rotation days alternate Week-01 / Week-02
  let targetWeek =
    !isTodayTarget && activeIsStandardCycle && expectedRotationWeekId
      ? matchedHostel.weeks.find((w) => w.weekId === expectedRotationWeekId)
      : matchedHostel.weeks.find((w) => w.weekId === matchedHostel!.activeWeekId);

  if (!targetWeek) {
    targetWeek =
      matchedHostel.weeks.find((w) => w.weekId === matchedHostel!.activeWeekId) ||
      matchedHostel.weeks[0];
  }
  if (!targetWeek || !targetWeek.days || !targetWeek.days[dayKey]) {
    return null;
  }

  const dishes = targetWeek.days[dayKey][mealType];
  if (!Array.isArray(dishes)) return null;

  const switchedActiveWeek = Boolean(
    isTodayTarget && expectedRotationWeekId && targetWeek.weekId !== expectedRotationWeekId
  );

  return {
    dishes,
    hostelId: matchedHostel.hostelId,
    hostelName: matchedHostel.hostelName,
    weekId: targetWeek.weekId,
    weekLabel: targetWeek.weekLabel,
    updatedAt: targetWeek.updatedAt,
    updatedBy: targetWeek.updatedBy,
    isAdminCustomized:
      switchedActiveWeek || targetWeek.updatedBy !== "Official PDF Seed",
  };
}
