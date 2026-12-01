import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  IMealScheduleData,
  MealSchedule,
  TimingWindow,
} from '../models/MealSchedule';

const FALLBACK_DIR = path.resolve(__dirname, '../../data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'meal_schedules_fallback.json');

export class ScheduleServiceError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

const DEFAULT_WORKING_DAYS: TimingWindow = {
  Breakfast: '07:30 AM – 09:30 AM',
  Lunch: '11:30 AM – 03:00 PM',
  Snacks: '05:00 PM – 06:30 PM',
  Dinner: '07:30 PM – 09:30 PM',
};

const DEFAULT_SUNDAYS_HOLIDAYS: TimingWindow = {
  Breakfast: '08:00 AM – 10:00 AM',
  Lunch: '12:30 PM – 03:00 PM',
  Snacks: '05:00 PM – 06:30 PM',
  Dinner: '07:30 PM – 09:30 PM',
};

const NOW_ISO = new Date('2026-11-30T00:00:00.000Z').toISOString();

export const INITIAL_MEAL_SCHEDULES: IMealScheduleData[] = [
  {
    hallId: 'bh-01',
    hallName: 'BH-01 Mess',
    blockName: 'BH-01',
    capacity: 2000,
    status: 'Active',
    workingDays: { ...DEFAULT_WORKING_DAYS },
    sundaysHolidays: { ...DEFAULT_SUNDAYS_HOLIDAYS },
    notes: '',
    updatedBy: 'Official Schedule',
    updatedAt: NOW_ISO,
  },
  {
    hallId: 'bh-02',
    hallName: 'BH-02 Mess',
    blockName: 'BH-02',
    capacity: 1500,
    status: 'Active',
    workingDays: { ...DEFAULT_WORKING_DAYS },
    sundaysHolidays: { ...DEFAULT_SUNDAYS_HOLIDAYS },
    notes: '',
    updatedBy: 'Official Schedule',
    updatedAt: NOW_ISO,
  },
  {
    hallId: 'bh-03',
    hallName: 'BH-03 Mess',
    blockName: 'BH-03',
    capacity: 1800,
    status: 'Active',
    workingDays: { ...DEFAULT_WORKING_DAYS },
    sundaysHolidays: { ...DEFAULT_SUNDAYS_HOLIDAYS },
    notes: '',
    updatedBy: 'Official Schedule',
    updatedAt: NOW_ISO,
  },
  {
    hallId: 'bh-04',
    hallName: 'BH-04 Mess',
    blockName: 'BH-04',
    capacity: 2500,
    status: 'Active',
    workingDays: { ...DEFAULT_WORKING_DAYS },
    sundaysHolidays: { ...DEFAULT_SUNDAYS_HOLIDAYS },
    notes: '',
    updatedBy: 'Official Schedule',
    updatedAt: NOW_ISO,
  },
  {
    hallId: 'bh-05',
    hallName: 'BH-05 Mess',
    blockName: 'BH-05',
    capacity: 2200,
    status: 'Active',
    workingDays: { ...DEFAULT_WORKING_DAYS },
    sundaysHolidays: { ...DEFAULT_SUNDAYS_HOLIDAYS },
    notes: '',
    updatedBy: 'Official Schedule',
    updatedAt: NOW_ISO,
  },
];

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function sanitizeTimingWindow(raw: Partial<TimingWindow> | undefined, fallback: TimingWindow): TimingWindow {
  return {
    Breakfast: String(raw?.Breakfast || fallback.Breakfast).trim(),
    Lunch: String(raw?.Lunch || fallback.Lunch).trim(),
    Snacks: String(raw?.Snacks || fallback.Snacks).trim(),
    Dinner: String(raw?.Dinner || fallback.Dinner).trim(),
  };
}

function sanitizeSchedule(item: Partial<IMealScheduleData>): IMealScheduleData {
  const hallId = String(item.hallId || '').trim();
  const hallName = String(item.hallName || hallId).trim();
  const blockName = String(item.blockName || hallId.split('-').slice(0, 2).join('-') || 'Campus Block').trim();
  return {
    hallId,
    hallName,
    blockName,
    capacity: Number(item.capacity) > 0 ? Number(item.capacity) : 1200,
    status: item.status === 'Maintenance' ? 'Maintenance' : 'Active',
    workingDays: sanitizeTimingWindow(item.workingDays, DEFAULT_WORKING_DAYS),
    sundaysHolidays: sanitizeTimingWindow(item.sundaysHolidays, DEFAULT_SUNDAYS_HOLIDAYS),
    notes: item.notes ? String(item.notes).trim() : '',
    updatedBy: item.updatedBy ? String(item.updatedBy).trim() : 'Mess Admin',
    updatedAt: item.updatedAt ? new Date(item.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function isLegacyExpandedSchedules(list: unknown[]): boolean {
  return list.some((s) => {
    const id = String((s as { hallId?: string })?.hallId || '');
    return id === 'BH-10-M-2' || id === 'BH-01-M-1';
  });
}

function readFallbackStore(): IMealScheduleData[] {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) {
      const seeded = INITIAL_MEAL_SCHEDULES.map((s) => sanitizeSchedule(s));
      writeFallbackStore(seeded);
      return seeded;
    }
    const raw = fs.readFileSync(FALLBACK_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || isLegacyExpandedSchedules(parsed)) {
      const seeded = INITIAL_MEAL_SCHEDULES.map((s) => sanitizeSchedule(s));
      writeFallbackStore(seeded);
      return seeded;
    }
    return parsed.map((s) => sanitizeSchedule(s));
  } catch {
    const seeded = INITIAL_MEAL_SCHEDULES.map((s) => sanitizeSchedule(s));
    writeFallbackStore(seeded);
    return seeded;
  }
}

function writeFallbackStore(schedules: IMealScheduleData[]): void {
  if (!fs.existsSync(FALLBACK_DIR)) {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
  }
  const tmpFile = `${FALLBACK_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(schedules, null, 2), 'utf-8');
  fs.renameSync(tmpFile, FALLBACK_FILE);
}

async function ensureMongoSeeded(): Promise<void> {
  const count = await MealSchedule.countDocuments();
  if (count === 0) {
    await MealSchedule.insertMany(INITIAL_MEAL_SCHEDULES);
    return;
  }
  const existing = await MealSchedule.find({}).lean();
  if (isLegacyExpandedSchedules(existing as unknown[])) {
    await MealSchedule.deleteMany({});
    await MealSchedule.insertMany(INITIAL_MEAL_SCHEDULES);
  }
}

export async function listAllMealSchedules(): Promise<{
  schedules: IMealScheduleData[];
  source: 'mongodb' | 'fallback';
}> {
  if (isMongoConnected()) {
    await ensureMongoSeeded();
    const docs = await MealSchedule.find({}).sort({ hallId: 1 }).lean();
    return {
      schedules: docs.map((d) => sanitizeSchedule(d as unknown as IMealScheduleData)),
      source: 'mongodb',
    };
  }
  const schedules = readFallbackStore().sort((a, b) => a.hallId.localeCompare(b.hallId));
  return { schedules, source: 'fallback' };
}

export async function upsertDiningHallSchedule(
  hallId: string,
  payload: Partial<IMealScheduleData>
): Promise<{ schedule: IMealScheduleData; source: 'mongodb' | 'fallback' }> {
  const cleanId = hallId.trim();
  if (!cleanId) {
    throw new ScheduleServiceError(400, 'hallId is required');
  }

  const { schedules } = await listAllMealSchedules();
  const existing = schedules.find((s) => s.hallId.toLowerCase() === cleanId.toLowerCase());

  const merged = sanitizeSchedule({
    ...(existing || {
      hallId: cleanId,
      hallName: payload.hallName || cleanId,
      blockName: payload.blockName || cleanId,
    }),
    ...payload,
    hallId: existing?.hallId || cleanId,
    workingDays: {
      ...(existing?.workingDays || DEFAULT_WORKING_DAYS),
      ...(payload.workingDays || {}),
    },
    sundaysHolidays: {
      ...(existing?.sundaysHolidays || DEFAULT_SUNDAYS_HOLIDAYS),
      ...(payload.sundaysHolidays || {}),
    },
    updatedBy: payload.updatedBy || 'Dr. Neeraj Kumar (Admin)',
    updatedAt: new Date().toISOString(),
  });

  if (isMongoConnected()) {
    const saved = await MealSchedule.findOneAndUpdate(
      { hallId: merged.hallId },
      { $set: merged },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return {
      schedule: sanitizeSchedule(saved as unknown as IMealScheduleData),
      source: 'mongodb',
    };
  }

  const next = existing
    ? schedules.map((s) => (s.hallId === existing.hallId ? merged : s))
    : [...schedules, merged].sort((a, b) => a.hallId.localeCompare(b.hallId));
  writeFallbackStore(next);
  return { schedule: merged, source: 'fallback' };
}

export async function syncAllMealSchedules(
  rawSchedules: unknown
): Promise<{ schedules: IMealScheduleData[]; source: 'mongodb' | 'fallback' }> {
  if (!Array.isArray(rawSchedules)) {
    throw new ScheduleServiceError(400, 'schedules must be an array');
  }

  const seen = new Set<string>();
  const cleanList: IMealScheduleData[] = [];
  for (const raw of rawSchedules) {
    const clean = sanitizeSchedule((raw || {}) as Partial<IMealScheduleData>);
    if (!clean.hallId) {
      throw new ScheduleServiceError(400, 'Each dining hall schedule must include hallId');
    }
    const key = clean.hallId.toLowerCase();
    if (seen.has(key)) {
      throw new ScheduleServiceError(409, `Duplicate dining hall "${clean.hallId}"`);
    }
    seen.add(key);
    cleanList.push(clean);
  }

  if (isMongoConnected()) {
    await MealSchedule.deleteMany({});
    if (cleanList.length > 0) {
      await MealSchedule.insertMany(cleanList);
    }
    const docs = await MealSchedule.find({}).sort({ hallId: 1 }).lean();
    return {
      schedules: docs.map((d) => sanitizeSchedule(d as unknown as IMealScheduleData)),
      source: 'mongodb',
    };
  }

  const sorted = cleanList.sort((a, b) => a.hallId.localeCompare(b.hallId));
  writeFallbackStore(sorted);
  return { schedules: sorted, source: 'fallback' };
}

export async function resetAllMealSchedules(): Promise<{
  schedules: IMealScheduleData[];
  source: 'mongodb' | 'fallback';
}> {
  const seeded = INITIAL_MEAL_SCHEDULES.map((s) => sanitizeSchedule(s));
  if (isMongoConnected()) {
    await MealSchedule.deleteMany({});
    await MealSchedule.insertMany(seeded);
    return { schedules: seeded, source: 'mongodb' };
  }
  writeFallbackStore(seeded);
  return { schedules: seeded, source: 'fallback' };
}
