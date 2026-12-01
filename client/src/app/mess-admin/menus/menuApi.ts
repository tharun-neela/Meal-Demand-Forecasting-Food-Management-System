"use client";

import {
  DayOfWeek,
  getApiBaseUrl,
  HostelMenuData,
  MealType,
  MenusApiResponse,
  persistAdminMenusCache,
  upsertSingleHostelInCache,
} from "../../student/menu/menuSyncHelper";

export type MenuSyncSource = "mongodb" | "fallback";

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function fetchAllMenus(): Promise<MenusApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/menus`, { cache: "no-store" });
  const data = await parseJsonOrThrow<MenusApiResponse>(res);
  persistAdminMenusCache(data.menus);
  return data;
}

export async function createHostelApi(payload: {
  hostelId: string;
  hostelName: string;
  linkedHallIds?: string[];
  copyFromHostelId?: string;
  initialWeekId?: string;
  initialWeekLabel?: string;
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/hostel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function updateHostelMetaApi(
  hostelId: string,
  payload: { newHostelId?: string; hostelName?: string; activeWeekId?: string; linkedHallIds?: string[] }
): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(
    `${getApiBaseUrl()}/menus/hostel/${encodeURIComponent(hostelId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu, hostelId);
  return data;
}

export async function deleteHostelApi(
  hostelId: string
): Promise<{ deletedHostelId: string; source: MenuSyncSource }> {
  const res = await fetch(
    `${getApiBaseUrl()}/menus/hostel/${encodeURIComponent(hostelId)}`,
    {
      method: "DELETE",
    }
  );
  return parseJsonOrThrow<{ deletedHostelId: string; source: MenuSyncSource }>(res);
}

export async function createWeekApi(
  hostelId: string,
  payload: {
    weekId: string;
    weekLabel: string;
    notes?: string;
    duplicateFromHostelId?: string;
    duplicateFromWeekId?: string;
    setAsActive?: boolean;
    updatedBy?: string;
  }
): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(
    `${getApiBaseUrl()}/menus/hostel/${encodeURIComponent(hostelId)}/weeks`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function updateWeekApi(
  hostelId: string,
  weekId: string,
  payload: {
    newWeekId?: string;
    weekLabel?: string;
    notes?: string;
    setAsActive?: boolean;
    updatedBy?: string;
  }
): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(
    `${getApiBaseUrl()}/menus/hostel/${encodeURIComponent(hostelId)}/weeks/${encodeURIComponent(weekId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function deleteWeekApi(
  hostelId: string,
  weekId: string
): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(
    `${getApiBaseUrl()}/menus/hostel/${encodeURIComponent(hostelId)}/weeks/${encodeURIComponent(weekId)}`,
    {
      method: "DELETE",
    }
  );
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function replaceSlotDishesApi(payload: {
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType: MealType;
  dishes: string[];
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/slot`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function addDishesToSlotApi(payload: {
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType: MealType;
  dishes: string[];
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/dishes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function editDishInSlotApi(payload: {
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType: MealType;
  index: number;
  oldName: string;
  newName: string;
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/dishes`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function deleteDishFromSlotApi(payload: {
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType: MealType;
  index: number;
  dishName: string;
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/dishes`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function clearDayOrMealApi(payload: {
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType?: MealType;
  updatedBy?: string;
}): Promise<{ menu: HostelMenuData; source: MenuSyncSource }> {
  const res = await fetch(`${getApiBaseUrl()}/menus/day-clear`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ menu: HostelMenuData; source: MenuSyncSource }>(res);
  upsertSingleHostelInCache(data.menu);
  return data;
}

export async function syncAllMenusApi(menus: HostelMenuData[]): Promise<MenusApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/menus/sync`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ menus }),
  });
  const data = await parseJsonOrThrow<MenusApiResponse>(res);
  persistAdminMenusCache(data.menus);
  return data;
}

export async function resetMenusSeedApi(): Promise<MenusApiResponse> {
  const res = await fetch(`${getApiBaseUrl()}/menus/reset`, {
    method: "POST",
  });
  const data = await parseJsonOrThrow<MenusApiResponse>(res);
  persistAdminMenusCache(data.menus);
  return data;
}

export function parseDishInputText(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}
