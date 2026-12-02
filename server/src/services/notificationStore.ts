import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  Notification,
  NotificationCategory,
  NotificationPriority,
  NotificationSenderRole,
  NotificationTargetAudience,
} from '../models/Notification';

const FALLBACK_DIR = path.resolve(__dirname, '../../data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'notifications_fallback.json');

export interface StoredNotification {
  notificationId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  senderRole: NotificationSenderRole;
  senderId: string;
  senderName: string;
  senderHallId?: string;
  targetAudience: NotificationTargetAudience;
  targetHallId?: string;
  time: string;
  isRead: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export class NotificationServiceError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const INITIAL_NOTIFICATIONS: StoredNotification[] = [
  {
    notificationId: 'ntf-mgr-01',
    title: 'Special North-Indian Feast on Friday Dinner',
    body: 'BH-01 Dining Hall 1 will be serving **Shahi Paneer**, **Dal Makhani**, **Gulab Jamun**, and **Garlic Naan** this Friday. Kindly confirm your attendance poll.',
    category: 'menu',
    priority: 'normal',
    senderRole: 'Mess Manager',
    senderId: 'MM-101',
    senderName: 'Mr. Ramesh Verma (Mess Manager - BH-01 Mess)',
    senderHallId: 'BH-01-M-1',
    targetAudience: 'Specific Dining Hall',
    targetHallId: 'BH-01 Mess',
    time: 'Today, 11:15 AM',
    isRead: false,
    createdAt: '2026-12-01T05:45:00.000Z',
  },
  {
    notificationId: 'ntf-admin-02',
    title: 'Monthly Food Hygiene & Single-Drum Waste Auditing Guidelines',
    body: 'All Mess Managers must record single-drum bulk waste daily by **3:00 PM** and **10:00 PM**. Any extra food prepared must be recorded in the extra food field.',
    category: 'waste',
    priority: 'urgent',
    senderRole: 'Mess Administrator',
    senderId: 'MA-201',
    senderName: 'Dr. Rajesh Banerjee (Mess Admin)',
    targetAudience: 'All Mess Managers',
    time: 'Today, 10:00 AM',
    isRead: false,
    createdAt: '2026-12-01T04:30:00.000Z',
  },
  {
    notificationId: 'ntf-admin-01',
    title: 'Upcoming End-Term Examinations Mess Timings',
    body: 'All dining halls across **BH-01 to BH-05** will serve early breakfast starting at ==6:45 AM== during the exam period from next Monday.',
    category: 'timing',
    priority: 'high',
    senderRole: 'Mess Administrator',
    senderId: 'MA-201',
    senderName: 'Dr. Rajesh Banerjee (Mess Admin)',
    targetAudience: 'All Students',
    time: 'Today, 09:30 AM',
    isRead: false,
    createdAt: '2026-12-01T04:00:00.000Z',
  },
];

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function normalizeHallBlock(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().toUpperCase();
  const blockMatch = trimmed.match(/BH-\d{2}/);
  if (blockMatch) return blockMatch[0];
  return trimmed.replace(/[^A-Z0-9]/g, '');
}

function isMatchingHall(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const blockA = normalizeHallBlock(a);
  const blockB = normalizeHallBlock(b);
  return Boolean(blockA && blockB && blockA === blockB);
}

function readFallbackList(): StoredNotification[] {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) {
      fs.mkdirSync(FALLBACK_DIR, { recursive: true });
      fs.writeFileSync(FALLBACK_FILE, JSON.stringify(INITIAL_NOTIFICATIONS, null, 2), 'utf8');
      return INITIAL_NOTIFICATIONS.map((n) => ({ ...n }));
    }
    const raw = fs.readFileSync(FALLBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (err) {
    console.warn('[NotificationStore] Failed reading fallback file, using defaults:', err);
  }
  return INITIAL_NOTIFICATIONS.map((n) => ({ ...n }));
}

function writeFallbackList(list: StoredNotification[]): void {
  try {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.warn('[NotificationStore] Failed writing fallback file:', err);
  }
}

function toPlainNotification(doc: any): StoredNotification {
  return {
    notificationId: String(doc.notificationId),
    title: String(doc.title),
    body: String(doc.body),
    category: doc.category || 'announcement',
    priority: doc.priority || 'normal',
    senderRole: doc.senderRole || 'Mess Administrator',
    senderId: String(doc.senderId || ''),
    senderName: String(doc.senderName || ''),
    senderHallId: doc.senderHallId ? String(doc.senderHallId) : undefined,
    targetAudience: doc.targetAudience || 'All Students',
    targetHallId: doc.targetHallId ? String(doc.targetHallId) : undefined,
    time: String(doc.time || 'Just now'),
    isRead: Boolean(doc.isRead),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

function filterByRoleAndHall(
  list: StoredNotification[],
  role?: string,
  hallId?: string,
  userId?: string
): StoredNotification[] {
  if (!role || role === 'Mess Administrator' || role === 'Administrator') {
    return list;
  }

  if (role === 'Mess Manager') {
    return list.filter((n) => {
      if (n.targetAudience === 'All Mess Managers' || n.targetAudience === 'Everyone') {
        return true;
      }
      if (userId && n.senderId === userId) return true;
      if (hallId && isMatchingHall(n.targetHallId, hallId)) return true;
      if (hallId && n.senderRole === 'Mess Manager' && isMatchingHall(n.senderHallId, hallId)) {
        return true;
      }
      return false;
    });
  }

  if (role === 'Student') {
    return list.filter((n) => {
      if (n.targetAudience === 'All Students' || n.targetAudience === 'Everyone') {
        return true;
      }
      if (n.targetAudience === 'Specific Dining Hall' && hallId && isMatchingHall(n.targetHallId, hallId)) {
        return true;
      }
      return false;
    });
  }

  return list;
}

export async function listNotifications(filters: {
  role?: string;
  hallId?: string;
  userId?: string;
}): Promise<{ data: StoredNotification[]; source: 'mongodb' | 'fallback' }> {
  const { role, hallId, userId } = filters;

  if (isMongoConnected()) {
    try {
      const docs = await Notification.find({}).sort({ createdAt: -1 }).limit(150).lean();
      const plain = docs.map(toPlainNotification);
      if (plain.length > 0) {
        writeFallbackList(plain);
        return { data: filterByRoleAndHall(plain, role, hallId, userId), source: 'mongodb' };
      }
    } catch (err) {
      console.warn('[NotificationStore] MongoDB read failed, using fallback store:', err);
    }
  }

  const list = readFallbackList().sort((a, b) => {
    const tA = a.createdAt ? Date.parse(a.createdAt) : 0;
    const tB = b.createdAt ? Date.parse(b.createdAt) : 0;
    return tB - tA;
  });

  return { data: filterByRoleAndHall(list, role, hallId, userId), source: 'fallback' };
}

export interface CreateNotificationInput {
  title: string;
  body: string;
  category?: NotificationCategory;
  priority?: NotificationPriority;
  senderRole: NotificationSenderRole;
  senderId: string;
  senderName?: string;
  senderHallId?: string;
  targetAudience: NotificationTargetAudience;
  targetHallId?: string;
}

const ALLOWED_SENDER_ROLES: ReadonlySet<string> = new Set([
  'Mess Administrator',
  'Mess Manager',
  'System',
]);

const ALLOWED_TARGET_AUDIENCES: ReadonlySet<string> = new Set([
  'All Students',
  'All Mess Managers',
  'Everyone',
  'Specific Dining Hall',
]);

const ALLOWED_CATEGORIES: ReadonlySet<NotificationCategory> = new Set([
  'announcement',
  'menu',
  'timing',
  'attendance',
  'waste',
  'general',
]);

const ALLOWED_PRIORITIES: ReadonlySet<NotificationPriority> = new Set([
  'normal',
  'high',
  'urgent',
]);

export async function addNotification(
  input: CreateNotificationInput
): Promise<{ data: StoredNotification; source: 'mongodb' | 'fallback' }> {
  const title = String(input.title || '').trim();
  const body = String(input.body || '').trim();
  const senderRole = input.senderRole;
  const senderId = String(input.senderId || '').trim();
  const targetAudience = input.targetAudience;

  if (!title || !body || !senderRole || !senderId || !targetAudience) {
    throw new NotificationServiceError(
      400,
      'Missing required notification fields (title, body, senderRole, senderId, targetAudience)'
    );
  }

  if (!ALLOWED_SENDER_ROLES.has(senderRole)) {
    throw new NotificationServiceError(
      403,
      'Only Mess Administrators or Mess Managers can publish notifications.'
    );
  }

  if (!ALLOWED_TARGET_AUDIENCES.has(targetAudience)) {
    throw new NotificationServiceError(400, 'Invalid targetAudience value.');
  }

  if (senderRole === 'Mess Manager' && targetAudience === 'All Mess Managers') {
    throw new NotificationServiceError(
      403,
      'Mess Managers cannot broadcast directly to All Mess Managers.'
    );
  }

  const trimmedTargetHallId = input.targetHallId ? String(input.targetHallId).trim() : '';
  if (targetAudience === 'Specific Dining Hall' && !trimmedTargetHallId) {
    throw new NotificationServiceError(
      400,
      'targetHallId is required when targeting a Specific Dining Hall.'
    );
  }

  const category: NotificationCategory =
    input.category && ALLOWED_CATEGORIES.has(input.category) ? input.category : 'announcement';
  const priority: NotificationPriority =
    input.priority && ALLOWED_PRIORITIES.has(input.priority) ? input.priority : 'normal';

  const now = new Date();
  const formattedTime = `Today, ${now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  const item: StoredNotification = {
    notificationId: `ntf-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    title,
    body,
    category,
    priority,
    senderRole,
    senderId,
    senderName: String(input.senderName || senderId).trim(),
    senderHallId: input.senderHallId ? String(input.senderHallId).trim() : undefined,
    targetAudience,
    targetHallId:
      targetAudience === 'Specific Dining Hall' ? trimmedTargetHallId : undefined,
    time: formattedTime,
    isRead: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  if (isMongoConnected()) {
    try {
      const doc = new Notification({
        notificationId: item.notificationId,
        title: item.title,
        body: item.body,
        category: item.category,
        priority: item.priority,
        senderRole: item.senderRole,
        senderId: item.senderId,
        senderName: item.senderName,
        senderHallId: item.senderHallId,
        targetAudience: item.targetAudience,
        targetHallId: item.targetHallId,
        time: item.time,
        isRead: item.isRead,
      });
      const saved = toPlainNotification(await doc.save());
      const current = readFallbackList().filter((n) => n.notificationId !== saved.notificationId);
      writeFallbackList([saved, ...current]);
      return { data: saved, source: 'mongodb' };
    } catch (err) {
      console.warn('[NotificationStore] MongoDB save failed, saving to fallback store:', err);
    }
  }

  const current = readFallbackList();
  writeFallbackList([item, ...current]);
  return { data: item, source: 'fallback' };
}

export async function markNotificationAsRead(
  notificationId: string
): Promise<StoredNotification | null> {
  if (isMongoConnected()) {
    try {
      const updated = await Notification.findOneAndUpdate(
        { notificationId },
        { isRead: true },
        { new: true }
      );
      if (updated) {
        const plain = toPlainNotification(updated);
        const list = readFallbackList().map((n) =>
          n.notificationId === notificationId ? { ...n, isRead: true } : n
        );
        writeFallbackList(list);
        return plain;
      }
    } catch (err) {
      console.warn('[NotificationStore] MongoDB mark-read failed, updating fallback:', err);
    }
  }

  const list = readFallbackList();
  let found: StoredNotification | null = null;
  const next = list.map((n) => {
    if (n.notificationId === notificationId) {
      found = { ...n, isRead: true, updatedAt: new Date().toISOString() };
      return found;
    }
    return n;
  });

  if (found) {
    writeFallbackList(next);
  }
  return found;
}

export async function removeNotification(notificationId: string): Promise<boolean> {
  let deletedFromMongo = false;
  if (isMongoConnected()) {
    try {
      const deleted = await Notification.findOneAndDelete({ notificationId });
      deletedFromMongo = Boolean(deleted);
    } catch (err) {
      console.warn('[NotificationStore] MongoDB delete failed, removing from fallback:', err);
    }
  }

  const list = readFallbackList();
  const next = list.filter((n) => n.notificationId !== notificationId);
  const deletedFromFallback = next.length !== list.length;
  if (deletedFromFallback) {
    writeFallbackList(next);
  }

  return deletedFromMongo || deletedFromFallback;
}
