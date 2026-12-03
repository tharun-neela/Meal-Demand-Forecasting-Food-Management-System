import {
  Notification,
  NotificationCategory,
  NotificationPriority,
  NotificationSenderRole,
  NotificationTargetAudience,
} from '../models/Notification';
import { ensureMongoConnected } from '../config/requireMongo';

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

export function normalizeHallBlock(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim().toUpperCase();
  const blockMatch = trimmed.match(/(BH|GH)-?0*(\d+)/);
  if (blockMatch) return `${blockMatch[1]}-${Number(blockMatch[2])}`;
  return trimmed.replace(/[^A-Z0-9]/g, '');
}

function isMatchingHall(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const blockA = normalizeHallBlock(a);
  const blockB = normalizeHallBlock(b);
  return Boolean(blockA && blockB && blockA === blockB);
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
}): Promise<{ data: StoredNotification[]; source: 'mongodb' }> {
  await ensureMongoConnected('list notifications');
  const { role, hallId, userId } = filters;

  const docs = await Notification.find({}).sort({ createdAt: -1 }).limit(150).lean();
  const plain = docs.map(toPlainNotification);
  return { data: filterByRoleAndHall(plain, role, hallId, userId), source: 'mongodb' };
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
): Promise<{ data: StoredNotification; source: 'mongodb' }> {
  await ensureMongoConnected('create notification');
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

  if (senderRole === 'Mess Manager' && targetAudience !== 'Specific Dining Hall') {
    throw new NotificationServiceError(
      403,
      'Mess Managers can only send notifications to students of their assigned dining hall.'
    );
  }

  const trimmedTargetHallId =
    senderRole === 'Mess Manager'
      ? String(input.senderHallId || input.targetHallId || '').trim()
      : input.targetHallId
      ? String(input.targetHallId).trim()
      : '';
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
  return { data: saved, source: 'mongodb' };
}

export async function markNotificationAsRead(
  notificationId: string
): Promise<StoredNotification | null> {
  await ensureMongoConnected('mark notification read');
  const updated = await Notification.findOneAndUpdate(
    { notificationId },
    { isRead: true },
    { new: true }
  );
  return updated ? toPlainNotification(updated) : null;
}

export async function removeNotification(notificationId: string): Promise<boolean> {
  await ensureMongoConnected('delete notification');
  const deleted = await Notification.findOneAndDelete({ notificationId });
  return Boolean(deleted);
}
