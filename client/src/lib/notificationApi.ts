"use client";

import { getApiBaseUrl } from "../app/student/menu/menuSyncHelper";

export type CampusNotificationCategory =
  | "announcement"
  | "menu"
  | "timing"
  | "attendance"
  | "waste"
  | "general";

export type CampusNotificationPriority = "normal" | "high" | "urgent";

export type CampusNotificationSenderRole =
  | "Mess Administrator"
  | "Mess Manager"
  | "System";

export type CampusNotificationAudience =
  | "All Students"
  | "All Mess Managers"
  | "Everyone"
  | "Specific Dining Hall";

export interface CampusNotificationItem {
  notificationId: string;
  title: string;
  body: string;
  category: CampusNotificationCategory;
  priority: CampusNotificationPriority;
  senderRole: CampusNotificationSenderRole;
  senderId: string;
  senderName: string;
  senderHallId?: string;
  targetAudience: CampusNotificationAudience;
  targetHallId?: string;
  time: string;
  isRead: boolean;
  createdAt?: string;
}

export interface CreateCampusNotificationPayload {
  title: string;
  body: string;
  category: CampusNotificationCategory;
  priority: CampusNotificationPriority;
  senderRole: CampusNotificationSenderRole;
  senderId: string;
  senderName: string;
  senderHallId?: string;
  targetAudience: CampusNotificationAudience;
  targetHallId?: string;
}

const SHARED_STORAGE_KEY = "lpu_shared_campus_notifications_v1";
const READ_IDS_STORAGE_KEY = "lpu_read_notification_ids_v1";

export const DEFAULT_CAMPUS_NOTIFICATIONS: CampusNotificationItem[] = [
  {
    notificationId: "ntf-mgr-01",
    title: "Special North-Indian Feast on Friday Dinner",
    body: "BH-01 Dining Hall 1 will be serving **Shahi Paneer**, **Dal Makhani**, **Gulab Jamun**, and **Garlic Naan** this Friday. Kindly confirm your attendance poll.",
    category: "menu",
    priority: "normal",
    senderRole: "Mess Manager",
    senderId: "MM-101",
    senderName: "Mr. Ramesh Verma (Mess Manager - BH-01 Mess)",
    senderHallId: "BH-01-M-1",
    targetAudience: "Specific Dining Hall",
    targetHallId: "BH-01 Mess",
    time: "Today, 11:15 AM",
    isRead: false,
    createdAt: "2026-12-01T05:45:00.000Z",
  },
  {
    notificationId: "ntf-admin-02",
    title: "Monthly Food Hygiene & Single-Drum Waste Auditing Guidelines",
    body: "All Mess Managers must record single-drum bulk waste daily by **3:00 PM** and **10:00 PM**. Any extra food prepared must be recorded in the extra food field.",
    category: "waste",
    priority: "urgent",
    senderRole: "Mess Administrator",
    senderId: "MA-201",
    senderName: "Dr. Rajesh Banerjee (Mess Admin)",
    targetAudience: "All Mess Managers",
    time: "Today, 10:00 AM",
    isRead: false,
    createdAt: "2026-12-01T04:30:00.000Z",
  },
  {
    notificationId: "ntf-admin-01",
    title: "Upcoming End-Term Examinations Mess Timings",
    body: "All dining halls across **BH-01 to BH-05** will serve early breakfast starting at ==6:45 AM== during the exam period from next Monday.",
    category: "timing",
    priority: "high",
    senderRole: "Mess Administrator",
    senderId: "MA-201",
    senderName: "Dr. Rajesh Banerjee (Mess Admin)",
    targetAudience: "All Students",
    time: "Today, 09:30 AM",
    isRead: false,
    createdAt: "2026-12-01T04:00:00.000Z",
  },
];

function normalizeHallBlock(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim().toUpperCase();
  const blockMatch = trimmed.match(/BH-\d{2}/);
  if (blockMatch) return blockMatch[0];
  return trimmed.replace(/[^A-Z0-9]/g, "");
}

function isMatchingHall(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const blockA = normalizeHallBlock(a);
  const blockB = normalizeHallBlock(b);
  return Boolean(blockA && blockB && blockA === blockB);
}

function readSharedStore(): CampusNotificationItem[] {
  if (typeof window === "undefined") return DEFAULT_CAMPUS_NOTIFICATIONS;
  try {
    const raw = localStorage.getItem(SHARED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    localStorage.setItem(
      SHARED_STORAGE_KEY,
      JSON.stringify(DEFAULT_CAMPUS_NOTIFICATIONS)
    );
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CAMPUS_NOTIFICATIONS;
}

function writeSharedStore(list: CampusNotificationItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SHARED_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event("notificationsUpdated"));
  } catch {
    // ignore storage errors
  }
}

export function getLocalReadIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(READ_IDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function addLocalReadId(notificationId: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = getLocalReadIds();
    current.add(notificationId);
    localStorage.setItem(
      READ_IDS_STORAGE_KEY,
      JSON.stringify(Array.from(current))
    );
  } catch {
    // ignore
  }
}

export function filterNotificationsForRole(
  list: CampusNotificationItem[],
  params: { role: string; hallId?: string; userId?: string }
): CampusNotificationItem[] {
  const { role, hallId, userId } = params;
  const readIds = getLocalReadIds();
  const withReadState = list.map((item) =>
    readIds.has(item.notificationId) ? { ...item, isRead: true } : item
  );

  if (role === "Mess Administrator" || role === "Administrator") {
    return withReadState;
  }

  if (role === "Mess Manager") {
    return withReadState.filter((n) => {
      if (
        n.targetAudience === "All Mess Managers" ||
        n.targetAudience === "Everyone"
      ) {
        return true;
      }
      if (userId && n.senderId === userId) return true;
      if (hallId && isMatchingHall(n.targetHallId, hallId)) return true;
      if (
        hallId &&
        n.senderRole === "Mess Manager" &&
        isMatchingHall(n.senderHallId, hallId)
      ) {
        return true;
      }
      return false;
    });
  }

  if (role === "Student") {
    return withReadState.filter((n) => {
      if (
        n.targetAudience === "All Students" ||
        n.targetAudience === "Everyone"
      ) {
        return true;
      }
      if (
        n.targetAudience === "Specific Dining Hall" &&
        hallId &&
        isMatchingHall(n.targetHallId, hallId)
      ) {
        return true;
      }
      return false;
    });
  }

  return withReadState;
}

export async function fetchNotificationsForRole(params: {
  role: string;
  hallId?: string;
  userId?: string;
}): Promise<CampusNotificationItem[]> {
  const qs = new URLSearchParams({ role: params.role });
  if (params.hallId) qs.set("hallId", params.hallId);
  if (params.userId) qs.set("userId", params.userId);

  try {
    const res = await fetch(`${getApiBaseUrl()}/notifications?${qs.toString()}`, {
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && Array.isArray(json.data)) {
      const apiList = json.data as CampusNotificationItem[];
      // Sync local store when admin fetches full campus feed
      if (
        (params.role === "Mess Administrator" || params.role === "Administrator") &&
        typeof window !== "undefined"
      ) {
        try {
          localStorage.setItem(SHARED_STORAGE_KEY, JSON.stringify(apiList));
        } catch {
          // ignore
        }
      }
      const readIds = getLocalReadIds();
      return apiList.map((item) =>
        readIds.has(item.notificationId) ? { ...item, isRead: true } : item
      );
    }
  } catch {
    // Fall back to shared browser store
  }

  return filterNotificationsForRole(readSharedStore(), params);
}

export async function createCampusNotification(
  payload: CreateCampusNotificationPayload
): Promise<{ data: CampusNotificationItem; source: "server" | "local" }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));

    if (res.status >= 400 && res.status < 500) {
      throw new Error(json?.message || "Invalid notification request.");
    }

    if (res.ok && json?.success && json.data) {
      const created = json.data as CampusNotificationItem;
      const existing = readSharedStore().filter(
        (n) => n.notificationId !== created.notificationId
      );
      writeSharedStore([created, ...existing]);
      return { data: created, source: "server" };
    }
  } catch (err) {
    // Re-throw genuine 4xx validation / role errors
    if (
      err instanceof Error &&
      !(err instanceof TypeError) &&
      !err.message.toLowerCase().includes("fetch") &&
      !err.message.toLowerCase().includes("network") &&
      !err.message.toLowerCase().includes("failed")
    ) {
      throw err;
    }
  }

  // Fallback local creation if backend is unreachable
  const now = new Date();
  const formattedTime = `Today, ${now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;

  const localItem: CampusNotificationItem = {
    notificationId: `ntf-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    title: payload.title.trim(),
    body: payload.body.trim(),
    category: payload.category,
    priority: payload.priority,
    senderRole: payload.senderRole,
    senderId: payload.senderId,
    senderName: payload.senderName,
    senderHallId: payload.senderHallId,
    targetAudience: payload.targetAudience,
    targetHallId:
      payload.targetAudience === "Specific Dining Hall"
        ? payload.targetHallId
        : undefined,
    time: formattedTime,
    isRead: false,
    createdAt: now.toISOString(),
  };

  const existing = readSharedStore();
  writeSharedStore([localItem, ...existing]);
  return { data: localItem, source: "local" };
}

export async function markCampusNotificationRead(
  notificationId: string
): Promise<void> {
  addLocalReadId(notificationId);

  const list = readSharedStore();
  const next = list.map((n) =>
    n.notificationId === notificationId ? { ...n, isRead: true } : n
  );
  writeSharedStore(next);

  try {
    await fetch(`${getApiBaseUrl()}/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: "PATCH",
    });
  } catch {
    // Read state is already persisted locally
  }
}

export async function deleteCampusNotification(
  notificationId: string
): Promise<void> {
  const next = readSharedStore().filter((n) => n.notificationId !== notificationId);
  writeSharedStore(next);

  try {
    await fetch(`${getApiBaseUrl()}/notifications/${encodeURIComponent(notificationId)}`, {
      method: "DELETE",
    });
  } catch {
    // Removed cleanly from local shared store
  }
}

export interface StudentNotificationFeedItem {
  id: string;
  category: "menu" | "timing" | "attendance" | "announcement" | "feedback" | "waste";
  title: string;
  body: string;
  time: string;
  isRead: boolean;
}

export function mergeStudentFeedWithLocal(
  apiItems: CampusNotificationItem[],
  localItems: StudentNotificationFeedItem[]
): StudentNotificationFeedItem[] {
  const readIds = getLocalReadIds();
  const mappedApi: StudentNotificationFeedItem[] = apiItems.map((item) => ({
    id: item.notificationId,
    category: item.category === "general" ? "announcement" : item.category,
    title: item.title,
    body: item.body,
    time: item.time,
    isRead: Boolean(item.isRead || readIds.has(item.notificationId)),
  }));
  const apiIds = new Set(mappedApi.map((item) => item.id));
  const uniqueLocal = localItems
    .filter((item) => !apiIds.has(item.id))
    .map((item) => (readIds.has(item.id) ? { ...item, isRead: true } : item));
  return [...mappedApi, ...uniqueLocal];
}
