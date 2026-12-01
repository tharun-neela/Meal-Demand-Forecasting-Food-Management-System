import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  IMessMenuData,
  MEAL_TYPES,
  MealType,
  MenuWeekItem,
  MessMenu,
} from '../models/MessMenu';
import { cloneWeekDays, createEmptyWeekDays, INITIAL_MESS_MENUS } from '../data/menuSeedData';

const FALLBACK_DIR = path.resolve(__dirname, '../../data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'menus_fallback.json');

export class MenuServiceError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function assertValidDay(day: string): DayOfWeek {
  if (!DAYS_OF_WEEK.includes(day as DayOfWeek)) {
    throw new MenuServiceError(400, `Invalid day "${day}". Expected one of: ${DAYS_OF_WEEK.join(', ')}`);
  }
  return day as DayOfWeek;
}

export function assertValidMealType(mealType: string): MealType {
  if (!MEAL_TYPES.includes(mealType as MealType)) {
    throw new MenuServiceError(400, `Invalid mealType "${mealType}". Expected one of: ${MEAL_TYPES.join(', ')}`);
  }
  return mealType as MealType;
}

export function normalizeDishesList(rawDishes: unknown): string[] {
  if (!Array.isArray(rawDishes)) {
    throw new MenuServiceError(400, 'Dishes must be an array of dish names');
  }
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawDishes) {
    const text = String(item ?? '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
  }
  return cleaned;
}

function sanitizeHostelRecord(record: IMessMenuData): IMessMenuData {
  return {
    hostelId: String(record.hostelId).trim(),
    hostelName: String(record.hostelName).trim(),
    linkedHallIds: Array.isArray(record.linkedHallIds) ? record.linkedHallIds.map(String) : [],
    activeWeekId: String(record.activeWeekId || ''),
    weeks: (record.weeks || []).map((week) => ({
      weekId: String(week.weekId).trim(),
      weekLabel: String(week.weekLabel || week.weekId).trim(),
      notes: week.notes ? String(week.notes) : '',
      updatedBy: week.updatedBy ? String(week.updatedBy) : 'Mess Admin',
      updatedAt: week.updatedAt ? new Date(week.updatedAt).toISOString() : new Date().toISOString(),
      days: cloneWeekDays(week.days),
    })),
    createdAt: record.createdAt ? new Date(record.createdAt).toISOString() : undefined,
    updatedAt: record.updatedAt ? new Date(record.updatedAt).toISOString() : undefined,
  };
}

function isLegacyGenericSeed(parsed: unknown[]): boolean {
  const first = parsed[0] as { hostelName?: string; weeks?: Array<{ weekLabel?: string }> } | undefined;
  return Boolean(
    first?.hostelName?.includes('Central Boys Hostel') ||
      first?.weeks?.some(
        (w) =>
          w.weekLabel?.includes('Classic North & South Cycle') ||
          w.weekLabel?.includes('Boys Hostel Mess Menu (Sunday 1')
      )
  );
}

function readFallbackStore(): IMessMenuData[] {
  try {
    if (!fs.existsSync(FALLBACK_FILE)) {
      const seeded = INITIAL_MESS_MENUS.map((m) => sanitizeHostelRecord(m));
      writeFallbackStore(seeded);
      return seeded;
    }
    const raw = fs.readFileSync(FALLBACK_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || isLegacyGenericSeed(parsed)) {
      const seeded = INITIAL_MESS_MENUS.map((m) => sanitizeHostelRecord(m));
      writeFallbackStore(seeded);
      return seeded;
    }
    return parsed.map((m) => sanitizeHostelRecord(m));
  } catch {
    const seeded = INITIAL_MESS_MENUS.map((m) => sanitizeHostelRecord(m));
    writeFallbackStore(seeded);
    return seeded;
  }
}

function writeFallbackStore(menus: IMessMenuData[]): void {
  if (!fs.existsSync(FALLBACK_DIR)) {
    fs.mkdirSync(FALLBACK_DIR, { recursive: true });
  }
  const tmpFile = `${FALLBACK_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(menus, null, 2), 'utf-8');
  fs.renameSync(tmpFile, FALLBACK_FILE);
}

async function ensureMongoSeeded(): Promise<void> {
  const count = await MessMenu.countDocuments();
  if (count === 0) {
    await MessMenu.insertMany(INITIAL_MESS_MENUS);
    return;
  }
  const existingDocs = await MessMenu.find({}).lean();
  if (isLegacyGenericSeed(existingDocs as unknown[])) {
    await MessMenu.deleteMany({});
    await MessMenu.insertMany(INITIAL_MESS_MENUS);
  }
}

export async function listAllHostelMenus(): Promise<{ menus: IMessMenuData[]; source: 'mongodb' | 'fallback' }> {
  if (isMongoConnected()) {
    await ensureMongoSeeded();
    const docs = await MessMenu.find({}).sort({ hostelId: 1 }).lean();
    const sanitized = docs.map((d) => sanitizeHostelRecord(d as unknown as IMessMenuData));
    return { menus: sanitized, source: 'mongodb' };
  }
  const menus = readFallbackStore().sort((a, b) => a.hostelId.localeCompare(b.hostelId));
  return { menus, source: 'fallback' };
}

export async function getHostelMenuById(hostelId: string): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const cleanId = hostelId.trim();
  const { menus, source } = await listAllHostelMenus();
  const found = menus.find((m) => m.hostelId.toLowerCase() === cleanId.toLowerCase());
  if (!found) {
    throw new MenuServiceError(404, `Hostel / Mess "${cleanId}" not found`);
  }
  return { menu: found, source };
}

async function saveUpdatedHostelRecord(
  updated: IMessMenuData,
  lookupHostelId: string = updated.hostelId
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const cleanRecord = sanitizeHostelRecord(updated);
  if (isMongoConnected()) {
    const saved = await MessMenu.findOneAndUpdate(
      { hostelId: lookupHostelId },
      {
        $set: {
          hostelId: cleanRecord.hostelId,
          hostelName: cleanRecord.hostelName,
          linkedHallIds: cleanRecord.linkedHallIds,
          activeWeekId: cleanRecord.activeWeekId,
          weeks: cleanRecord.weeks,
        },
      },
      { new: true, runValidators: true }
    ).lean();
    if (!saved) {
      throw new MenuServiceError(404, `Hostel / Mess "${lookupHostelId}" not found`);
    }
    return { menu: sanitizeHostelRecord(saved as unknown as IMessMenuData), source: 'mongodb' };
  }

  const all = readFallbackStore();
  const idx = all.findIndex((m) => m.hostelId.toLowerCase() === lookupHostelId.toLowerCase());
  if (idx === -1) {
    throw new MenuServiceError(404, `Hostel / Mess "${lookupHostelId}" not found`);
  }
  cleanRecord.updatedAt = new Date().toISOString();
  all[idx] = cleanRecord;
  writeFallbackStore(all);
  return { menu: cleanRecord, source: 'fallback' };
}

export async function createHostelMenu(input: {
  hostelId: string;
  hostelName: string;
  linkedHallIds?: string[];
  copyFromHostelId?: string;
  initialWeekId?: string;
  initialWeekLabel?: string;
  updatedBy?: string;
}): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const hostelId = String(input.hostelId || '').trim().toUpperCase();
  const hostelName = String(input.hostelName || '').trim();
  if (!hostelId || !hostelName) {
    throw new MenuServiceError(400, 'hostelId and hostelName are required');
  }

  const { menus } = await listAllHostelMenus();
  if (menus.some((m) => m.hostelId.toLowerCase() === hostelId.toLowerCase())) {
    throw new MenuServiceError(409, `Hostel / Mess "${hostelId}" already exists`);
  }

  let weeks: MenuWeekItem[] = [];
  let activeWeekId = (input.initialWeekId || 'Week-01').trim();

  if (input.copyFromHostelId) {
    const sourceHostel = menus.find(
      (m) => m.hostelId.toLowerCase() === input.copyFromHostelId!.trim().toLowerCase()
    );
    if (!sourceHostel) {
      throw new MenuServiceError(404, `Source hostel "${input.copyFromHostelId}" not found`);
    }
    weeks = sourceHostel.weeks.map((w) => ({
      weekId: w.weekId,
      weekLabel: w.weekLabel,
      notes: w.notes || '',
      updatedBy: input.updatedBy || 'Mess Admin',
      updatedAt: new Date().toISOString(),
      days: cloneWeekDays(w.days),
    }));
    activeWeekId = sourceHostel.activeWeekId || weeks[0]?.weekId || 'Week-01';
  } else {
    weeks = [
      {
        weekId: activeWeekId,
        weekLabel: String(input.initialWeekLabel || `${activeWeekId} — Standard Menu`).trim(),
        notes: 'Created from Admin Menu Management portal',
        updatedBy: input.updatedBy || 'Mess Admin',
        updatedAt: new Date().toISOString(),
        days: createEmptyWeekDays(),
      },
    ];
  }

  const linkedHallIds = Array.isArray(input.linkedHallIds) && input.linkedHallIds.length > 0
    ? input.linkedHallIds.map((id) => String(id).trim()).filter(Boolean)
    : [hostelId];

  const newDoc: IMessMenuData = {
    hostelId,
    hostelName,
    linkedHallIds,
    activeWeekId,
    weeks,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (isMongoConnected()) {
    const created = await MessMenu.create(newDoc);
    return { menu: sanitizeHostelRecord(created.toObject() as unknown as IMessMenuData), source: 'mongodb' };
  }

  const all = readFallbackStore();
  all.push(newDoc);
  writeFallbackStore(all);
  return { menu: newDoc, source: 'fallback' };
}

export async function updateHostelMenuMeta(
  hostelId: string,
  updates: { newHostelId?: string; hostelName?: string; activeWeekId?: string; linkedHallIds?: string[] }
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const { menus } = await listAllHostelMenus();
  const menu = menus.find((m) => m.hostelId.toLowerCase() === hostelId.trim().toLowerCase());
  if (!menu) {
    throw new MenuServiceError(404, `Hostel / Mess "${hostelId.trim()}" not found`);
  }
  const originalHostelId = menu.hostelId;

  if (updates.newHostelId !== undefined) {
    const cleanNewId = String(updates.newHostelId).trim();
    if (!cleanNewId) throw new MenuServiceError(400, 'hostelId cannot be empty');
    if (
      cleanNewId.toLowerCase() !== originalHostelId.toLowerCase() &&
      menus.some((m) => m.hostelId.toLowerCase() === cleanNewId.toLowerCase())
    ) {
      throw new MenuServiceError(409, `Hostel / Mess "${cleanNewId}" already exists`);
    }
    menu.hostelId = cleanNewId;
    if (!menu.linkedHallIds.some((id) => id.toLowerCase() === cleanNewId.toLowerCase())) {
      menu.linkedHallIds = [...menu.linkedHallIds, cleanNewId];
    }
  }
  if (updates.hostelName !== undefined) {
    const cleanName = String(updates.hostelName).trim();
    if (!cleanName) throw new MenuServiceError(400, 'hostelName cannot be empty');
    menu.hostelName = cleanName;
  }
  if (updates.linkedHallIds !== undefined) {
    menu.linkedHallIds = updates.linkedHallIds.map((id) => String(id).trim()).filter(Boolean);
  }
  if (updates.activeWeekId !== undefined) {
    const targetWeek = menu.weeks.find(
      (w) => w.weekId.toLowerCase() === String(updates.activeWeekId).trim().toLowerCase()
    );
    if (!targetWeek) {
      throw new MenuServiceError(404, `Week "${updates.activeWeekId}" does not exist under ${menu.hostelId}`);
    }
    menu.activeWeekId = targetWeek.weekId;
  }
  return saveUpdatedHostelRecord(menu, originalHostelId);
}

export async function deleteHostelMenu(hostelId: string): Promise<{ deletedHostelId: string; source: 'mongodb' | 'fallback' }> {
  const cleanId = hostelId.trim();
  if (isMongoConnected()) {
    const deleted = await MessMenu.findOneAndDelete({ hostelId: cleanId });
    if (!deleted) {
      throw new MenuServiceError(404, `Hostel / Mess "${cleanId}" not found`);
    }
    return { deletedHostelId: cleanId, source: 'mongodb' };
  }

  const all = readFallbackStore();
  const next = all.filter((m) => m.hostelId.toLowerCase() !== cleanId.toLowerCase());
  if (next.length === all.length) {
    throw new MenuServiceError(404, `Hostel / Mess "${cleanId}" not found`);
  }
  writeFallbackStore(next);
  return { deletedHostelId: cleanId, source: 'fallback' };
}

export async function createWeekSchedule(
  hostelId: string,
  input: {
    weekId: string;
    weekLabel?: string;
    notes?: string;
    duplicateFromHostelId?: string;
    duplicateFromWeekId?: string;
    setAsActive?: boolean;
    updatedBy?: string;
  }
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const weekId = String(input.weekId || '').trim();
  if (!weekId) {
    throw new MenuServiceError(400, 'weekId is required (e.g. Week-04)');
  }

  const { menu } = await getHostelMenuById(hostelId);
  if (menu.weeks.some((w) => w.weekId.toLowerCase() === weekId.toLowerCase())) {
    throw new MenuServiceError(409, `Week "${weekId}" already exists under ${menu.hostelId}`);
  }

  let days = createEmptyWeekDays();
  if (input.duplicateFromWeekId) {
    const srcHostelId = (input.duplicateFromHostelId || menu.hostelId).trim();
    const { menu: srcHostel } = await getHostelMenuById(srcHostelId);
    const srcWeek = srcHostel.weeks.find(
      (w) => w.weekId.toLowerCase() === input.duplicateFromWeekId!.trim().toLowerCase()
    );
    if (!srcWeek) {
      throw new MenuServiceError(404, `Source week "${input.duplicateFromWeekId}" not found under ${srcHostelId}`);
    }
    days = cloneWeekDays(srcWeek.days);
  }

  menu.weeks.push({
    weekId,
    weekLabel: String(input.weekLabel || weekId).trim(),
    notes: input.notes ? String(input.notes).trim() : '',
    updatedBy: input.updatedBy || 'Mess Admin',
    updatedAt: new Date().toISOString(),
    days,
  });

  if (input.setAsActive || !menu.activeWeekId) {
    menu.activeWeekId = weekId;
  }

  return saveUpdatedHostelRecord(menu);
}

export async function updateWeekSchedule(
  hostelId: string,
  weekId: string,
  updates: {
    newWeekId?: string;
    weekLabel?: string;
    notes?: string;
    setAsActive?: boolean;
    updatedBy?: string;
  }
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const { menu } = await getHostelMenuById(hostelId);
  const idx = menu.weeks.findIndex((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (idx === -1) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  const target = menu.weeks[idx];
  const oldWeekId = target.weekId;

  if (updates.newWeekId !== undefined) {
    const cleanNewId = String(updates.newWeekId).trim();
    if (!cleanNewId) throw new MenuServiceError(400, 'newWeekId cannot be empty');
    if (
      cleanNewId.toLowerCase() !== oldWeekId.toLowerCase() &&
      menu.weeks.some((w) => w.weekId.toLowerCase() === cleanNewId.toLowerCase())
    ) {
      throw new MenuServiceError(409, `Week "${cleanNewId}" already exists under ${menu.hostelId}`);
    }
    target.weekId = cleanNewId;
    if (menu.activeWeekId === oldWeekId) {
      menu.activeWeekId = cleanNewId;
    }
  }

  if (updates.weekLabel !== undefined) {
    const cleanLabel = String(updates.weekLabel).trim();
    if (!cleanLabel) throw new MenuServiceError(400, 'weekLabel cannot be empty');
    target.weekLabel = cleanLabel;
  }
  if (updates.notes !== undefined) {
    target.notes = String(updates.notes).trim();
  }
  if (updates.setAsActive) {
    menu.activeWeekId = target.weekId;
  }
  target.updatedBy = updates.updatedBy || 'Mess Admin';
  target.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function deleteWeekSchedule(
  hostelId: string,
  weekId: string
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const { menu } = await getHostelMenuById(hostelId);
  const beforeLen = menu.weeks.length;
  const removed = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!removed) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }
  menu.weeks = menu.weeks.filter((w) => w.weekId.toLowerCase() !== weekId.trim().toLowerCase());
  if (menu.weeks.length === beforeLen) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }
  if (menu.activeWeekId === removed.weekId) {
    menu.activeWeekId = menu.weeks[0]?.weekId || '';
  }
  return saveUpdatedHostelRecord(menu);
}

export async function setSlotDishes(
  hostelId: string,
  weekId: string,
  dayRaw: string,
  mealRaw: string,
  dishesRaw: unknown,
  updatedBy?: string
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const day = assertValidDay(dayRaw);
  const mealType = assertValidMealType(mealRaw);
  const dishes = normalizeDishesList(dishesRaw);

  const { menu } = await getHostelMenuById(hostelId);
  const week = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!week) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  week.days[day][mealType] = dishes;
  week.updatedBy = updatedBy || 'Mess Admin';
  week.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function addDishesToSlot(
  hostelId: string,
  weekId: string,
  dayRaw: string,
  mealRaw: string,
  dishesRaw: unknown,
  updatedBy?: string
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const day = assertValidDay(dayRaw);
  const mealType = assertValidMealType(mealRaw);
  const incoming = normalizeDishesList(dishesRaw);
  if (incoming.length === 0) {
    throw new MenuServiceError(400, 'Provide at least one dish name');
  }

  const { menu } = await getHostelMenuById(hostelId);
  const week = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!week) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  const existing = week.days[day][mealType] || [];
  week.days[day][mealType] = normalizeDishesList([...existing, ...incoming]);
  week.updatedBy = updatedBy || 'Mess Admin';
  week.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function updateDishInSlot(
  hostelId: string,
  weekId: string,
  dayRaw: string,
  mealRaw: string,
  input: { index?: number; oldName?: string; newName: string; updatedBy?: string }
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const day = assertValidDay(dayRaw);
  const mealType = assertValidMealType(mealRaw);
  const cleanNew = String(input.newName || '').trim();
  if (!cleanNew) {
    throw new MenuServiceError(400, 'newName cannot be empty');
  }

  const { menu } = await getHostelMenuById(hostelId);
  const week = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!week) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  const dishes = [...(week.days[day][mealType] || [])];
  let targetIdx = typeof input.index === 'number' ? input.index : -1;
  if ((targetIdx < 0 || targetIdx >= dishes.length) && input.oldName) {
    targetIdx = dishes.findIndex((d) => d.toLowerCase() === input.oldName!.trim().toLowerCase());
  }
  if (targetIdx < 0 || targetIdx >= dishes.length) {
    throw new MenuServiceError(404, 'Target dish not found in meal slot');
  }

  dishes[targetIdx] = cleanNew;
  week.days[day][mealType] = normalizeDishesList(dishes);
  week.updatedBy = input.updatedBy || 'Mess Admin';
  week.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function deleteDishFromSlot(
  hostelId: string,
  weekId: string,
  dayRaw: string,
  mealRaw: string,
  input: { index?: number; dishName?: string; updatedBy?: string }
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const day = assertValidDay(dayRaw);
  const mealType = assertValidMealType(mealRaw);

  const { menu } = await getHostelMenuById(hostelId);
  const week = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!week) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  const dishes = [...(week.days[day][mealType] || [])];
  let targetIdx = typeof input.index === 'number' ? input.index : -1;
  if ((targetIdx < 0 || targetIdx >= dishes.length) && input.dishName) {
    targetIdx = dishes.findIndex((d) => d.toLowerCase() === input.dishName!.trim().toLowerCase());
  }
  if (targetIdx < 0 || targetIdx >= dishes.length) {
    throw new MenuServiceError(404, 'Dish not found in meal slot');
  }

  dishes.splice(targetIdx, 1);
  week.days[day][mealType] = dishes;
  week.updatedBy = input.updatedBy || 'Mess Admin';
  week.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function clearDayOrMealSlot(
  hostelId: string,
  weekId: string,
  dayRaw: string,
  mealRaw?: string,
  updatedBy?: string
): Promise<{ menu: IMessMenuData; source: 'mongodb' | 'fallback' }> {
  const day = assertValidDay(dayRaw);
  const { menu } = await getHostelMenuById(hostelId);
  const week = menu.weeks.find((w) => w.weekId.toLowerCase() === weekId.trim().toLowerCase());
  if (!week) {
    throw new MenuServiceError(404, `Week "${weekId}" not found under ${menu.hostelId}`);
  }

  if (mealRaw) {
    const mealType = assertValidMealType(mealRaw);
    week.days[day][mealType] = [];
  } else {
    week.days[day] = { Breakfast: [], Lunch: [], Snacks: [], Dinner: [] };
  }
  week.updatedBy = updatedBy || 'Mess Admin';
  week.updatedAt = new Date().toISOString();

  return saveUpdatedHostelRecord(menu);
}

export async function syncAllMenus(
  rawMenus: unknown
): Promise<{ menus: IMessMenuData[]; source: 'mongodb' | 'fallback' }> {
  if (!Array.isArray(rawMenus)) {
    throw new MenuServiceError(400, 'menus must be an array');
  }

  const seenHostels = new Set<string>();
  const cleanMenus: IMessMenuData[] = [];

  for (const item of rawMenus) {
    if (!item || typeof item !== 'object') {
      throw new MenuServiceError(400, 'Invalid hostel menu payload');
    }
    const sanitized = sanitizeHostelRecord(item as IMessMenuData);
    if (!sanitized.hostelId || !sanitized.hostelName) {
      throw new MenuServiceError(400, 'Each hostel requires hostelId and hostelName');
    }
    const hKey = sanitized.hostelId.toLowerCase();
    if (seenHostels.has(hKey)) {
      throw new MenuServiceError(409, `Duplicate hostelId "${sanitized.hostelId}" in payload`);
    }
    seenHostels.add(hKey);

    const seenWeeks = new Set<string>();
    for (const wk of sanitized.weeks) {
      if (!wk.weekId) {
        throw new MenuServiceError(400, `Week under ${sanitized.hostelId} is missing weekId`);
      }
      const wKey = wk.weekId.toLowerCase();
      if (seenWeeks.has(wKey)) {
        throw new MenuServiceError(409, `Duplicate weekId "${wk.weekId}" under ${sanitized.hostelId}`);
      }
      seenWeeks.add(wKey);
    }

    sanitized.updatedAt = new Date().toISOString();
    cleanMenus.push(sanitized);
  }

  if (isMongoConnected()) {
    await MessMenu.deleteMany({});
    if (cleanMenus.length > 0) {
      await MessMenu.insertMany(cleanMenus);
    }
    const saved = await MessMenu.find({}).sort({ hostelId: 1 }).lean();
    return {
      menus: saved.map((d) => sanitizeHostelRecord(d as unknown as IMessMenuData)),
      source: 'mongodb',
    };
  }

  writeFallbackStore(cleanMenus);
  return { menus: cleanMenus, source: 'fallback' };
}

export async function resetAllMenusToSeed(): Promise<{ menus: IMessMenuData[]; source: 'mongodb' | 'fallback' }> {
  const seeded = INITIAL_MESS_MENUS.map((m) => sanitizeHostelRecord(m));
  if (isMongoConnected()) {
    await MessMenu.deleteMany({});
    await MessMenu.insertMany(seeded);
    return { menus: seeded, source: 'mongodb' };
  }
  writeFallbackStore(seeded);
  return { menus: seeded, source: 'fallback' };
}
