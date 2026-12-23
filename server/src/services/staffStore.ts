import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { AppState } from '../models/AppState';
import { StaffMember, StaffRoleType } from '../models/StaffMember';
import { User } from '../models/User';
import { ensureMongoConnected } from '../config/requireMongo';
import {
  listDiningHalls,
  StoredDiningHall,
  syncDiningHalls,
} from './diningHallStore';
import { realtimeBus } from './realtimeBus';

const STAFF_STATE_KEY = 'staff_state';

export interface StaffMemberDTO {
  uid: string;
  name: string;
  role: StaffRoleType;
  diningHall: string;
  phone: string;
  salary: number;
}

export interface StaffStateSnapshot {
  initialized: boolean;
  clearedAllStaff: boolean;
  revokedUids: string[];
  records: StaffMemberDTO[];
}

export const STAFF_ROLES: StaffRoleType[] = [
  'Manager',
  'Head Cook',
  'Prep Cook',
  'Serving',
  'Dishwashers & Cleaning Staff',
];

export const MANAGER_EDITABLE_ROLES: StaffRoleType[] = [
  'Head Cook',
  'Prep Cook',
  'Serving',
  'Dishwashers & Cleaning Staff',
];

export const INITIAL_STAFF: StaffMemberDTO[] = [
  { uid: 'MM-101', name: 'Mr. Ramesh Verma', role: 'Manager', diningHall: 'BH-01 Mess', phone: '+91 98765 10101', salary: 52000 },
  { uid: 'KS-101', name: 'Chef Gurpreet Singh', role: 'Head Cook', diningHall: 'BH-01 Mess', phone: '+91 98765 11201', salary: 38000 },
  { uid: 'KS-102', name: 'Balwinder Sandhu', role: 'Prep Cook', diningHall: 'BH-01 Mess', phone: '+91 98765 11202', salary: 24500 },
  { uid: 'KS-103', name: 'Raju Paswan', role: 'Serving', diningHall: 'BH-01 Mess', phone: '+91 98765 11203', salary: 18500 },
  { uid: 'KS-104', name: 'Mahesh Chauhan', role: 'Dishwashers & Cleaning Staff', diningHall: 'BH-01 Mess', phone: '+91 98765 11204', salary: 16000 },

  { uid: 'MM-201', name: 'Mr. Manoj Kumar', role: 'Manager', diningHall: 'BH-02 Mess', phone: '+91 98765 20101', salary: 50000 },
  { uid: 'KS-201', name: 'Chef Harjinder Gill', role: 'Head Cook', diningHall: 'BH-02 Mess', phone: '+91 98765 21201', salary: 36500 },
  { uid: 'KS-202', name: 'Sundeep Nair', role: 'Prep Cook', diningHall: 'BH-02 Mess', phone: '+91 98765 21202', salary: 23500 },
  { uid: 'KS-203', name: 'Dinesh Yadav', role: 'Serving', diningHall: 'BH-02 Mess', phone: '+91 98765 21203', salary: 18000 },
  { uid: 'KS-204', name: 'Satpal Meena', role: 'Dishwashers & Cleaning Staff', diningHall: 'BH-02 Mess', phone: '+91 98765 21204', salary: 15500 },

  { uid: 'MM-301', name: 'Mr. Amit Sharma', role: 'Manager', diningHall: 'BH-03 Mess', phone: '+91 98765 30101', salary: 51000 },
  { uid: 'KS-301', name: 'Chef Kuldeep Tiwari', role: 'Head Cook', diningHall: 'BH-03 Mess', phone: '+91 98765 31201', salary: 37000 },
  { uid: 'KS-302', name: 'Mohammad Aslam', role: 'Prep Cook', diningHall: 'BH-03 Mess', phone: '+91 98765 31202', salary: 25000 },
  { uid: 'KS-303', name: 'Vikash Mondal', role: 'Serving', diningHall: 'BH-03 Mess', phone: '+91 98765 31203', salary: 18500 },
  { uid: 'KS-304', name: 'Rameshwar Das', role: 'Dishwashers & Cleaning Staff', diningHall: 'BH-03 Mess', phone: '+91 98765 31204', salary: 16200 },

  { uid: 'MM-401', name: 'Mr. Deepak Mishra', role: 'Manager', diningHall: 'BH-04 Mess', phone: '+91 98765 40101', salary: 54000 },
  { uid: 'KS-401', name: 'Chef Parminder Brar', role: 'Head Cook', diningHall: 'BH-04 Mess', phone: '+91 98765 41201', salary: 39000 },
  { uid: 'KS-402', name: 'Arvind Rawat', role: 'Prep Cook', diningHall: 'BH-04 Mess', phone: '+91 98765 41202', salary: 25500 },
  { uid: 'KS-403', name: 'Pankaj Bisht', role: 'Serving', diningHall: 'BH-04 Mess', phone: '+91 98765 41203', salary: 19000 },
  { uid: 'KS-404', name: 'Bhola Prasad', role: 'Dishwashers & Cleaning Staff', diningHall: 'BH-04 Mess', phone: '+91 98765 41204', salary: 16500 },

  { uid: 'MM-501', name: 'Mr. Anil Kapoor', role: 'Manager', diningHall: 'BH-05 Mess', phone: '+91 98765 50101', salary: 51500 },
  { uid: 'KS-501', name: 'Chef Jaswant Bedi', role: 'Head Cook', diningHall: 'BH-05 Mess', phone: '+91 98765 51201', salary: 37500 },
  { uid: 'KS-502', name: 'Naresh Solanki', role: 'Prep Cook', diningHall: 'BH-05 Mess', phone: '+91 98765 51202', salary: 24000 },
  { uid: 'KS-503', name: 'Santosh Thakur', role: 'Serving', diningHall: 'BH-05 Mess', phone: '+91 98765 51203', salary: 18500 },
  { uid: 'KS-504', name: 'Lallan Kumar', role: 'Dishwashers & Cleaning Staff', diningHall: 'BH-05 Mess', phone: '+91 98765 51204', salary: 16000 },
];

const KNOWN_STATIC_STAFF_UIDS = [
  'mm-101',
  'mm-102',
  'mm-108',
  'mm-201',
  'mm-202',
  'mm-301',
  'mm-302',
  'mm-401',
  'mm-402',
  'mm-501',
  'mm-1001',
  'mm-1002',
  'ks-304',
];

let cachedSnapshot: StaffStateSnapshot = {
  initialized: false,
  clearedAllStaff: false,
  revokedUids: [],
  records: INITIAL_STAFF,
};

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRole(raw?: string): StaffRoleType {
  if (raw && (STAFF_ROLES as string[]).includes(raw)) {
    return raw as StaffRoleType;
  }
  return 'Serving';
}

function sanitizeRecord(raw: Partial<StaffMemberDTO>): StaffMemberDTO {
  return {
    uid: String(raw.uid || '').trim(),
    name: String(raw.name || '').trim(),
    role: normalizeRole(raw.role),
    diningHall: String(raw.diningHall || '').trim() || 'BH-01 Mess',
    phone: String(raw.phone || '').trim() || '+91 98765 00000',
    salary: Math.max(0, Math.round(Number(raw.salary) || 0)),
  };
}

function updateCaches(snapshot: StaffStateSnapshot): StaffStateSnapshot {
  cachedSnapshot = snapshot;
  return snapshot;
}

/**
 * MongoDB-only snapshot loader: queries MongoDB StaffMember + AppState.
 */
export async function loadAuthoritativeStaffSnapshot(): Promise<StaffStateSnapshot> {
  await ensureMongoConnected('load staff directory');
  if (isMongoConnected()) {
    const [stateDoc, dbStaff] = await Promise.all([
      AppState.findOne({ key: STAFF_STATE_KEY }).lean(),
      StaffMember.find({}).sort({ createdAt: 1 }).lean(),
    ]);

    if (!stateDoc) {
      const initialRecords =
        dbStaff.length > 0
          ? dbStaff.map((d: any) => sanitizeRecord(d))
          : INITIAL_STAFF;

      if (dbStaff.length === 0) {
        await StaffMember.insertMany(INITIAL_STAFF);
      }

      await AppState.findOneAndUpdate(
        { key: STAFF_STATE_KEY },
        {
          $set: {
            key: STAFF_STATE_KEY,
            initialized: true,
            clearedAll: false,
            revokedIds: [],
          },
        },
        { upsert: true }
      );

      return updateCaches({
        initialized: true,
        clearedAllStaff: false,
        revokedUids: [],
        records: initialRecords,
      });
    }

    const mapped = dbStaff
      .map((d: any) => sanitizeRecord(d))
      .filter((r) => r.uid.length > 0 && r.name.length > 0);

    return updateCaches({
      initialized: true,
      clearedAllStaff: Boolean((stateDoc as any).clearedAll),
      revokedUids: Array.isArray((stateDoc as any).revokedIds)
        ? (stateDoc as any).revokedIds.map((u: string) => String(u).toLowerCase())
        : [],
      records: mapped,
    });
  }

  throw new Error('MongoDB connection required for staff directory.');
}

export async function hydrateStaffCacheFromMongo(): Promise<void> {
  if (!isMongoConnected()) return;
  await loadAuthoritativeStaffSnapshot();
}

async function persistSnapshot(snapshot: StaffStateSnapshot): Promise<void> {
  updateCaches(snapshot);
  realtimeBus.broadcast('staff', 'updated', { count: snapshot.records.length, cleared: snapshot.clearedAllStaff });

  if (isMongoConnected()) {
    await Promise.all([
      AppState.findOneAndUpdate(
        { key: STAFF_STATE_KEY },
        {
          $set: {
            key: STAFF_STATE_KEY,
            initialized: true,
            clearedAll: snapshot.clearedAllStaff,
            revokedIds: snapshot.revokedUids,
          },
        },
        { upsert: true }
      ),
      (async () => {
        await StaffMember.deleteMany({});
        if (snapshot.records.length > 0) {
          await StaffMember.insertMany(snapshot.records);
        }
      })(),
    ]);
  }
}

function extractBlockCode(raw?: string): string {
  if (!raw) return '';
  const match = raw.trim().toUpperCase().match(/(BH|GH)-?0*(\d+)/);
  if (match) return `${match[1]}-${Number(match[2])}`;
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function sameDiningHall(hallA?: string, hallB?: string): boolean {
  if (!hallA || !hallB) return false;
  const a = hallA.trim().toLowerCase();
  const b = hallB.trim().toLowerCase();
  if (a === b) return true;
  const codeA = extractBlockCode(hallA);
  const codeB = extractBlockCode(hallB);
  return Boolean(codeA && codeB && codeA === codeB);
}

async function resolveHallIdForLabel(hallLabel: string): Promise<string> {
  try {
    const { data } = await listDiningHalls();
    const matched = data.find(
      (h) =>
        h.name.trim().toLowerCase() === hallLabel.trim().toLowerCase() ||
        sameDiningHall(h.name, hallLabel) ||
        h.id.trim().toLowerCase() === hallLabel.trim().toLowerCase()
    );
    if (matched) return matched.id;
  } catch {
    // ignore hall lookup errors
  }
  return (
    hallLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bh-01'
  );
}

async function upsertAuthUserForStaff(
  staff: StaffMemberDTO,
  previousUid?: string
): Promise<void> {
  if (!isMongoConnected()) return;

  const portalRole = staff.role === 'Manager' ? 'Mess Manager' : 'Kitchen Staff';
  const defaultPassword = staff.role === 'Manager' ? 'Manager@123' : 'Chef@123';
  const diningHallId = await resolveHallIdForLabel(staff.diningHall);
  const generatedEmail = `${staff.uid.toLowerCase().replace(/[^a-z0-9]/g, '') || 'staff'}@lpu.in`;

  try {
    if (previousUid && previousUid.trim().toLowerCase() !== staff.uid.trim().toLowerCase()) {
      const oldUser = await User.findOne({
        userId: { $regex: new RegExp(`^${escapeRegex(previousUid.trim())}$`, 'i') },
      });
      if (oldUser) {
        oldUser.userId = staff.uid;
        oldUser.fullName = staff.name;
        oldUser.role = portalRole;
        oldUser.diningHallId = diningHallId;
        await oldUser.save();
        return;
      }
    }

    const existing = await User.findOne({
      userId: { $regex: new RegExp(`^${escapeRegex(staff.uid.trim())}$`, 'i') },
    });
    if (existing) {
      existing.userId = staff.uid;
      existing.fullName = staff.name;
      existing.role = portalRole;
      existing.diningHallId = diningHallId;
      await existing.save();
      return;
    }

    const passwordHash = await bcrypt.hash(defaultPassword, 10);
    const emailConflict = await User.findOne({ email: generatedEmail });
    const safeEmail = emailConflict
      ? `${staff.uid.toLowerCase().replace(/[^a-z0-9]/g, '')}.${Date.now()}@lpu.in`
      : generatedEmail;

    await User.create({
      userId: staff.uid,
      fullName: staff.name,
      email: safeEmail,
      passwordHash,
      role: portalRole,
      diningHallId,
      status: 'ACTIVE',
    });
  } catch (err) {
    console.warn('[StaffStore] Failed syncing auth user:', err);
  }
}

async function deleteAuthUserByUid(uid: string): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await User.deleteMany({
      userId: { $regex: new RegExp(`^${escapeRegex(uid.trim())}$`, 'i') },
      role: { $in: ['Mess Manager', 'Kitchen Staff'] },
    });
  } catch (err) {
    console.warn('[StaffStore] Failed removing auth user:', err);
  }
}

async function syncManagerChangeToDiningHalls(
  previousUid: string,
  updated?: StaffMemberDTO
): Promise<void> {
  try {
    const { data: halls } = await listDiningHalls();
    const prevLower = previousUid.trim().toLowerCase();
    let changed = false;

    const nextHalls: StoredDiningHall[] = halls.map((hall) => {
      const managers = Array.isArray(hall.managers) ? hall.managers : [];
      const idx = managers.findIndex((m) => m.uid.trim().toLowerCase() === prevLower);
      if (idx === -1) return hall;

      changed = true;
      if (!updated || updated.role !== 'Manager') {
        return { ...hall, managers: managers.filter((_, i) => i !== idx) };
      }

      return {
        ...hall,
        managers: managers.map((m, i) =>
          i === idx
            ? {
                uid: updated.uid,
                name: updated.name,
                phone: updated.phone,
                salary: updated.salary,
              }
            : m
        ),
      };
    });

    if (changed) {
      await syncDiningHalls(nextHalls);
    }
  } catch (err) {
    console.warn('[StaffStore] Failed syncing manager change to dining halls:', err);
  }
}

export async function listStaffMembers(): Promise<{
  data: StaffMemberDTO[];
  clearedAllStaff: boolean;
  source: 'mongodb';
}> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  return {
    data: snapshot.records,
    clearedAllStaff: snapshot.clearedAllStaff,
    source: 'mongodb',
  };
}

export async function addStaffMember(raw: Partial<StaffMemberDTO>): Promise<StaffMemberDTO> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const next = sanitizeRecord(raw);
  if (!next.uid || !next.name) {
    throw new Error('UID and Name are required.');
  }

  const duplicate = snapshot.records.some(
    (s) => s.uid.toLowerCase() === next.uid.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Staff UID "${next.uid}" already exists.`);
  }

  const nextUidLower = next.uid.toLowerCase();
  const nextSnapshot: StaffStateSnapshot = {
    initialized: true,
    clearedAllStaff: false,
    revokedUids: snapshot.revokedUids.filter((u) => u !== nextUidLower),
    records: [next, ...snapshot.records],
  };

  await persistSnapshot(nextSnapshot);
  await upsertAuthUserForStaff(next);

  if (next.role === 'Manager') {
    const { data: halls } = await listDiningHalls();
    const updatedHalls = halls.map((hall) => {
      if (!sameDiningHall(hall.name, next.diningHall)) return hall;
      const existingManagers = Array.isArray(hall.managers) ? hall.managers : [];
      if (existingManagers.some((m) => m.uid.toLowerCase() === nextUidLower)) return hall;
      return {
        ...hall,
        managers: [
          ...existingManagers,
          { uid: next.uid, name: next.name, phone: next.phone, salary: next.salary },
        ],
      };
    });
    await syncDiningHalls(updatedHalls);
  }

  return next;
}

export async function updateStaffMember(
  targetUid: string,
  patch: Partial<StaffMemberDTO>
): Promise<{ record: StaffMemberDTO; previousUid: string }> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const targetLower = targetUid.trim().toLowerCase();
  const existingIndex = snapshot.records.findIndex(
    (r) => r.uid.toLowerCase() === targetLower
  );

  if (existingIndex === -1) {
    throw new Error(`Staff member "${targetUid}" not found.`);
  }

  const existing = snapshot.records[existingIndex];
  const merged = sanitizeRecord({
    uid: patch.uid !== undefined ? patch.uid : existing.uid,
    name: patch.name !== undefined ? patch.name : existing.name,
    role: patch.role !== undefined ? patch.role : existing.role,
    diningHall: patch.diningHall !== undefined ? patch.diningHall : existing.diningHall,
    phone: patch.phone !== undefined ? patch.phone : existing.phone,
    salary: patch.salary !== undefined ? patch.salary : existing.salary,
  });

  if (!merged.uid || !merged.name || !merged.phone) {
    throw new Error('UID, Name, and Phone Number cannot be empty.');
  }

  const newUidLower = merged.uid.toLowerCase();
  if (newUidLower !== targetLower) {
    const duplicate = snapshot.records.some(
      (r, idx) => idx !== existingIndex && r.uid.toLowerCase() === newUidLower
    );
    if (duplicate) {
      throw new Error(`Staff UID "${merged.uid}" is already assigned to another member.`);
    }
  }

  const revokedSet = new Set(snapshot.revokedUids);
  if (newUidLower !== targetLower) {
    revokedSet.add(targetLower);
  }
  revokedSet.delete(newUidLower);

  const updatedRecords = snapshot.records.map((r, idx) =>
    idx === existingIndex ? merged : r
  );

  await persistSnapshot({
    initialized: true,
    clearedAllStaff: false,
    revokedUids: Array.from(revokedSet),
    records: updatedRecords,
  });

  await upsertAuthUserForStaff(merged, existing.uid);

  if (existing.role === 'Manager' || merged.role === 'Manager') {
    await syncManagerChangeToDiningHalls(existing.uid, merged);
  }

  return { record: merged, previousUid: existing.uid };
}

export async function deleteStaffMember(uid: string): Promise<void> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const targetLower = uid.trim().toLowerCase();
  const existing = snapshot.records.find((r) => r.uid.toLowerCase() === targetLower);

  const revokedSet = new Set(snapshot.revokedUids);
  revokedSet.add(targetLower);

  const nextRecords = snapshot.records.filter(
    (r) => r.uid.toLowerCase() !== targetLower
  );

  await persistSnapshot({
    initialized: true,
    clearedAllStaff: nextRecords.length === 0,
    revokedUids: Array.from(revokedSet),
    records: nextRecords,
  });

  await deleteAuthUserByUid(uid);

  if (existing?.role === 'Manager') {
    await syncManagerChangeToDiningHalls(existing.uid, undefined);
  }
}

export async function deleteAllStaffMembers(): Promise<{ deletedCount: number }> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const deletedCount = snapshot.records.length;

  const revokedSet = new Set(snapshot.revokedUids);
  for (const r of snapshot.records) {
    revokedSet.add(r.uid.toLowerCase());
  }
  for (const knownUid of KNOWN_STATIC_STAFF_UIDS) {
    revokedSet.add(knownUid);
  }

  await persistSnapshot({
    initialized: true,
    clearedAllStaff: true,
    revokedUids: Array.from(revokedSet),
    records: [],
  });

  if (isMongoConnected()) {
    try {
      await User.deleteMany({ role: { $in: ['Mess Manager', 'Kitchen Staff'] } });
    } catch (err) {
      console.warn('[StaffStore] Failed deleting MongoDB staff users:', err);
    }
  }

  try {
    const { data: halls } = await listDiningHalls();
    const clearedHalls = halls.map((h) => ({ ...h, managers: [] }));
    await syncDiningHalls(clearedHalls);
  } catch (err) {
    console.warn('[StaffStore] Failed clearing dining hall managers:', err);
  }

  return { deletedCount };
}

export async function restoreDefaultStaffMembers(): Promise<StaffMemberDTO[]> {
  await persistSnapshot({
    initialized: true,
    clearedAllStaff: false,
    revokedUids: [],
    records: INITIAL_STAFF,
  });

  for (const member of INITIAL_STAFF) {
    await upsertAuthUserForStaff(member);
  }

  try {
    const { data: halls } = await listDiningHalls();
    const restoredHalls = halls.map((hall) => {
      const hallManagers = INITIAL_STAFF.filter(
        (s) => s.role === 'Manager' && sameDiningHall(s.diningHall, hall.name)
      ).map((s) => ({
        uid: s.uid,
        name: s.name,
        phone: s.phone,
        salary: s.salary,
      }));
      return hallManagers.length > 0 ? { ...hall, managers: hallManagers } : hall;
    });
    await syncDiningHalls(restoredHalls);
  } catch {
    // ignore hall sync error on restore
  }

  return INITIAL_STAFF;
}

export async function syncHallManagersDirectory(
  halls: StoredDiningHall[]
): Promise<void> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const previousManagers = snapshot.records.filter((r) => r.role === 'Manager');
  const nonManagers = snapshot.records.filter((r) => r.role !== 'Manager');

  const nextManagers: StaffMemberDTO[] = [];
  const nextManagerUidSet = new Set<string>();

  for (const hall of halls) {
    const mgrs = Array.isArray(hall.managers) ? hall.managers : [];
    for (const mgr of mgrs) {
      const uid = String(mgr.uid || '').trim();
      const name = String(mgr.name || '').trim();
      if (!uid || !name) continue;
      const uidLower = uid.toLowerCase();
      if (nextManagerUidSet.has(uidLower)) continue;
      nextManagerUidSet.add(uidLower);
      nextManagers.push({
        uid,
        name,
        role: 'Manager',
        diningHall: hall.name.trim(),
        phone: String(mgr.phone || '').trim() || '+91 98765 00000',
        salary: Math.max(0, Math.round(Number(mgr.salary) || 0)),
      });
    }
  }

  const revokedSet = new Set(snapshot.revokedUids);
  for (const oldMgr of previousManagers) {
    const oldLower = oldMgr.uid.toLowerCase();
    if (!nextManagerUidSet.has(oldLower)) {
      revokedSet.add(oldLower);
      await deleteAuthUserByUid(oldMgr.uid);
    }
  }
  for (const activeUid of nextManagerUidSet) {
    revokedSet.delete(activeUid);
  }

  const combined = [...nextManagers, ...nonManagers];
  await persistSnapshot({
    initialized: true,
    clearedAllStaff: combined.length === 0 && snapshot.clearedAllStaff,
    revokedUids: Array.from(revokedSet),
    records: combined,
  });

  for (const mgr of nextManagers) {
    await upsertAuthUserForStaff(mgr);
  }
}

export async function resolveManagerDiningHallName(
  managerUid?: string,
  hallHint?: string
): Promise<string | null> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const uidLower = (managerUid || '').trim().toLowerCase();

  if (uidLower) {
    const staffMgr = snapshot.records.find(
      (s) => s.uid.toLowerCase() === uidLower && s.role === 'Manager'
    );
    if (staffMgr) return staffMgr.diningHall;
  }

  const { data: halls } = await listDiningHalls();
  if (uidLower) {
    const hallByMgr = halls.find((h) =>
      h.managers?.some((m) => m.uid.trim().toLowerCase() === uidLower)
    );
    if (hallByMgr) return hallByMgr.name;
  }

  const cleanHint = (hallHint || '').trim();
  if (cleanHint) {
    const matchedHall = halls.find(
      (h) =>
        h.id.toLowerCase() === cleanHint.toLowerCase() ||
        h.name.toLowerCase() === cleanHint.toLowerCase() ||
        sameDiningHall(h.name, cleanHint)
    );
    if (matchedHall) return matchedHall.name;
  }

  return null;
}

export async function updateStaffRoleByManager(params: {
  uid: string;
  role: StaffRoleType;
  managerUid?: string;
  hallHint?: string;
}): Promise<StaffMemberDTO> {
  if (!(MANAGER_EDITABLE_ROLES as string[]).includes(params.role)) {
    throw new Error(
      'Managers can only assign kitchen/service roles (Head Cook, Prep Cook, Serving, Dishwashers & Cleaning Staff).'
    );
  }

  const managerHall = await resolveManagerDiningHallName(params.managerUid, params.hallHint);
  if (!managerHall) {
    throw new Error('Unable to verify your assigned dining hall.');
  }

  const snapshot = await loadAuthoritativeStaffSnapshot();
  const targetLower = params.uid.trim().toLowerCase();
  const target = snapshot.records.find((r) => r.uid.toLowerCase() === targetLower);
  if (!target) {
    throw new Error(`Staff member "${params.uid}" not found.`);
  }

  if (target.role === 'Manager') {
    throw new Error('Managers cannot modify other manager accounts.');
  }

  if (!sameDiningHall(target.diningHall, managerHall)) {
    throw new Error('Access denied: you can only manage staff assigned to your own dining hall.');
  }

  const { record } = await updateStaffMember(target.uid, { role: params.role });
  return record;
}

export async function addStaffMemberByManager(params: {
  uid: string;
  name: string;
  role: StaffRoleType;
  phone?: string;
  salary?: number;
  managerUid?: string;
  hallHint?: string;
}): Promise<StaffMemberDTO> {
  if (!(MANAGER_EDITABLE_ROLES as string[]).includes(params.role)) {
    throw new Error(
      'Managers can only add kitchen/service roles (Head Cook, Prep Cook, Serving, Dishwashers & Cleaning Staff).'
    );
  }

  const managerHall = await resolveManagerDiningHallName(params.managerUid, params.hallHint);
  if (!managerHall) {
    throw new Error('Unable to verify your assigned dining hall.');
  }

  const created = await addStaffMember({
    uid: String(params.uid || '').trim(),
    name: String(params.name || '').trim(),
    role: params.role,
    diningHall: managerHall,
    phone: String(params.phone || '').trim() || 'Not Provided',
    salary: Math.max(0, Math.round(Number(params.salary) || 0)),
  });
  return created;
}

export async function deleteStaffMemberByManager(params: {
  uid: string;
  managerUid?: string;
  hallHint?: string;
}): Promise<{ removedUid: string; diningHall: string }> {
  const managerHall = await resolveManagerDiningHallName(params.managerUid, params.hallHint);
  if (!managerHall) {
    throw new Error('Unable to verify your assigned dining hall.');
  }

  const snapshot = await loadAuthoritativeStaffSnapshot();
  const targetLower = params.uid.trim().toLowerCase();
  const target = snapshot.records.find((r) => r.uid.toLowerCase() === targetLower);
  if (!target) {
    throw new Error(`Staff member "${params.uid}" not found.`);
  }

  if (target.role === 'Manager') {
    throw new Error('Managers cannot remove manager accounts.');
  }

  if (!sameDiningHall(target.diningHall, managerHall)) {
    throw new Error('Access denied: you can only remove staff assigned to your own dining hall.');
  }

  await deleteStaffMember(target.uid);
  return { removedUid: target.uid, diningHall: target.diningHall };
}

export async function checkStaffAuthState(userId: string): Promise<{
  isExplicitlyRevoked: boolean;
  clearedAllStaff: boolean;
  activeStaff: (StaffMemberDTO & { resolvedDiningHallId: string }) | null;
}> {
  const snapshot = await loadAuthoritativeStaffSnapshot();
  const uidLower = userId.trim().toLowerCase();
  const active = snapshot.records.find((r) => r.uid.toLowerCase() === uidLower) || null;

  if (active) {
    const resolvedDiningHallId = await resolveHallIdForLabel(active.diningHall);
    return {
      isExplicitlyRevoked: false,
      clearedAllStaff: snapshot.clearedAllStaff,
      activeStaff: { ...active, resolvedDiningHallId },
    };
  }

  return {
    isExplicitlyRevoked: snapshot.revokedUids.includes(uidLower),
    clearedAllStaff: snapshot.clearedAllStaff,
    activeStaff: null,
  };
}

export function isStaffTokenValidSync(userId: string, role: string): boolean {
  if (role !== 'Mess Manager' && role !== 'Kitchen Staff') return true;
  if (!cachedSnapshot.initialized) return true;
  const snapshot = cachedSnapshot;
  const uidLower = userId.trim().toLowerCase();
  const active = snapshot.records.some((r) => r.uid.toLowerCase() === uidLower);
  if (active) return true;
  if (snapshot.revokedUids.includes(uidLower) || snapshot.clearedAllStaff) {
    return false;
  }
  return true;
}
