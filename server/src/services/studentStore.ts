import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { ensureMongoConnected } from '../config/requireMongo';
import { AppState } from '../models/AppState';
import { User } from '../models/User';
import { MealAttendance } from '../models/MealAttendance';
import { Feedback } from '../models/Feedback';
import { StudentPoll } from '../models/StudentPoll';
import { DishSuggestion } from '../models/DishSuggestion';
import { listDiningHalls } from './diningHallStore';
import { sameDiningHall } from './staffStore';
import { realtimeBus } from './realtimeBus';

const STUDENT_STATE_KEY = 'student_state';

export type StudentMealType = '2 Meal' | '3 Meal' | '4 Meal';

export interface StudentMemberDTO {
  registrationNo: string;
  name: string;
  hostel: string;
  diningHall: string;
  mealType: StudentMealType;
}

interface StudentStateSnapshot {
  initialized: boolean;
  clearedAllStudents: boolean;
  revokedRegNos: string[];
  records: StudentMemberDTO[];
}

export const INITIAL_STUDENTS: StudentMemberDTO[] = [
  { registrationNo: '12204918', name: 'Tharun Neela', hostel: 'BH-01', diningHall: 'BH-01 Mess', mealType: '4 Meal' },
  { registrationNo: '12104523', name: 'Aarav Sharma', hostel: 'BH-01', diningHall: 'BH-01 Mess', mealType: '4 Meal' },
  { registrationNo: '12203104', name: 'Kabir Malhotra', hostel: 'BH-01', diningHall: 'BH-01 Mess', mealType: '3 Meal' },
  { registrationNo: '12201875', name: 'Devansh Patel', hostel: 'BH-01', diningHall: 'BH-02 Mess', mealType: '2 Meal' },
  { registrationNo: '12108912', name: 'Rohan Verma', hostel: 'BH-02', diningHall: 'BH-02 Mess', mealType: '4 Meal' },
  { registrationNo: '12206419', name: 'Siddharth Menon', hostel: 'BH-02', diningHall: 'BH-02 Mess', mealType: '3 Meal' },
  { registrationNo: '12301142', name: 'Nikhil Bansal', hostel: 'BH-02', diningHall: 'BH-02 Mess', mealType: '2 Meal' },
  { registrationNo: '12107722', name: 'Kartik Iyer', hostel: 'BH-03', diningHall: 'BH-03 Mess', mealType: '4 Meal' },
  { registrationNo: '12209310', name: 'Pranav Kulkarni', hostel: 'BH-03', diningHall: 'BH-03 Mess', mealType: '3 Meal' },
  { registrationNo: '12302854', name: 'Ishaan Tiwari', hostel: 'BH-03', diningHall: 'BH-03 Mess', mealType: '2 Meal' },
  { registrationNo: '12205581', name: 'Yashwant Rao', hostel: 'BH-03', diningHall: 'BH-04 Mess', mealType: '3 Meal' },
  { registrationNo: '12106633', name: 'Arjun Reddy', hostel: 'BH-04', diningHall: 'BH-04 Mess', mealType: '4 Meal' },
  { registrationNo: '12207809', name: 'Harshvardhan Joshi', hostel: 'BH-04', diningHall: 'BH-04 Mess', mealType: '3 Meal' },
  { registrationNo: '12304416', name: 'Kunal Deshmukh', hostel: 'BH-04', diningHall: 'BH-04 Mess', mealType: '2 Meal' },
  { registrationNo: '12109944', name: 'Vikram Aditya', hostel: 'BH-05', diningHall: 'BH-05 Mess', mealType: '4 Meal' },
  { registrationNo: '12208837', name: 'Aditya Narayan', hostel: 'BH-05', diningHall: 'BH-05 Mess', mealType: '3 Meal' },
  { registrationNo: '12306129', name: 'Manish Choudhary', hostel: 'BH-05', diningHall: 'BH-05 Mess', mealType: '2 Meal' },
  { registrationNo: '12204190', name: 'Raghavendra Singh', hostel: 'BH-05', diningHall: 'BH-05 Mess', mealType: '4 Meal' },
  { registrationNo: '12307503', name: 'Saurabh Mishra', hostel: 'BH-01', diningHall: 'BH-01 Mess', mealType: '2 Meal' },
  { registrationNo: '12203965', name: 'Tanmay Saxena', hostel: 'BH-02', diningHall: 'BH-03 Mess', mealType: '3 Meal' },
];

const KNOWN_STATIC_STUDENT_IDS = INITIAL_STUDENTS.map((s) => s.registrationNo.toLowerCase());

let cachedStudentSnapshot: StudentStateSnapshot = {
  initialized: false,
  clearedAllStudents: false,
  revokedRegNos: [],
  records: INITIAL_STUDENTS,
};

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeMealType(raw?: string): StudentMealType {
  if (raw === '2 Meal' || raw === '3 Meal' || raw === '4 Meal') return raw;
  return '4 Meal';
}

function extractHostelFromHall(hallLabel: string): string {
  const match = hallLabel.trim().toUpperCase().match(/(BH|GH)-?0*(\d+)/);
  if (match) return `${match[1]}-${String(Number(match[2])).padStart(2, '0')}`;
  return 'BH-01';
}

function sanitizeStudent(raw: Partial<StudentMemberDTO>): StudentMemberDTO {
  const diningHall = String(raw.diningHall || '').trim() || 'BH-01 Mess';
  const hostel = String(raw.hostel || '').trim() || extractHostelFromHall(diningHall);
  return {
    registrationNo: String(raw.registrationNo || '').trim(),
    name: String(raw.name || '').trim(),
    hostel,
    diningHall,
    mealType: normalizeMealType(raw.mealType),
  };
}

function updateCaches(state: StudentStateSnapshot): StudentStateSnapshot {
  cachedStudentSnapshot = state;
  return state;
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

async function upsertStudentAuthUser(
  student: StudentMemberDTO,
  previousRegNo?: string
): Promise<void> {
  if (!isMongoConnected()) return;

  const diningHallId = await resolveHallIdForLabel(student.diningHall);
  const hostelRoom = student.hostel.includes('Room')
    ? student.hostel
    : `${student.hostel} Room 101`;

  try {
    if (
      previousRegNo &&
      previousRegNo.trim().toLowerCase() !== student.registrationNo.trim().toLowerCase()
    ) {
      const oldUser = await User.findOne({
        userId: { $regex: new RegExp(`^${escapeRegex(previousRegNo.trim())}$`, 'i') },
        role: 'Student',
      });
      if (oldUser) {
        oldUser.userId = student.registrationNo;
        oldUser.fullName = student.name;
        oldUser.hostelRoom = hostelRoom;
        oldUser.diningHallId = diningHallId;
        oldUser.mealType = student.mealType;
        await oldUser.save();
        return;
      }
    }

    const existing = await User.findOne({
      userId: { $regex: new RegExp(`^${escapeRegex(student.registrationNo.trim())}$`, 'i') },
      role: 'Student',
    });
    if (existing) {
      existing.userId = student.registrationNo;
      existing.fullName = student.name;
      existing.hostelRoom = hostelRoom;
      existing.diningHallId = diningHallId;
      existing.mealType = student.mealType;
      await existing.save();
      return;
    }

    const passwordHash = await bcrypt.hash('Student@123', 10);
    const slug = student.registrationNo.toLowerCase().replace(/[^a-z0-9]/g, '') || 'student';
    const baseEmail = `student.${slug}@lpu.in`;
    const conflict = await User.findOne({ email: baseEmail });
    const safeEmail = conflict ? `student.${slug}.${Date.now()}@lpu.in` : baseEmail;

    await User.create({
      userId: student.registrationNo,
      fullName: student.name,
      email: safeEmail,
      passwordHash,
      role: 'Student',
      hostelRoom,
      diningHallId,
      mealType: student.mealType,
      status: 'ACTIVE',
    });
  } catch (err) {
    console.warn('[StudentStore] Failed syncing MongoDB student user:', err);
  }
}

/**
 * MongoDB-first loader for students: reads User (role: 'Student') + AppState ('student_state').
 */
export async function loadAuthoritativeStudentSnapshot(): Promise<StudentStateSnapshot> {
  await ensureMongoConnected('load student directory');
  if (isMongoConnected()) {
    const [stateDoc, dbStudents, hallsRes] = await Promise.all([
      AppState.findOne({ key: STUDENT_STATE_KEY }).lean(),
      User.find({ role: 'Student' }).sort({ userId: 1 }).lean(),
      listDiningHalls(),
    ]);

    const halls = hallsRes.data;
    const hallNames = halls.map((h) => h.name);

    const mapDbStudentsToDto = (docs: any[]): StudentMemberDTO[] => {
      return docs.map((u) => {
        const reg = String(u.userId || '').trim();
        const matchedHall = halls.find(
          (h) =>
            h.id.toLowerCase() === String(u.diningHallId || '').toLowerCase() ||
            sameDiningHall(h.name, u.diningHallId)
        );
        const hallName =
          matchedHall?.name ||
          hallNames.find((n) => sameDiningHall(n, u.diningHallId)) ||
          String(u.diningHallId || 'BH-01 Mess');
        const hostelMatch = String(u.hostelRoom || u.diningHallId || '').match(
          /(BH|GH)-?0*(\d+)/i
        );
        const hostel = hostelMatch
          ? `${hostelMatch[1].toUpperCase()}-${String(Number(hostelMatch[2])).padStart(2, '0')}`
          : 'BH-01';

        return {
          registrationNo: reg,
          name: String(u.fullName || reg).trim(),
          hostel,
          diningHall: hallName,
          mealType: normalizeMealType(u.mealType),
        };
      });
    };

    if (!stateDoc) {
      let initialRecords: StudentMemberDTO[] = [];
      if (dbStudents.length === 0) {
        const studentHash = await bcrypt.hash('Student@123', 10);
        const docsToInsert = INITIAL_STUDENTS.map((s) => ({
          userId: s.registrationNo,
          fullName: s.name,
          email: `student.${s.registrationNo.toLowerCase()}@lpu.in`,
          passwordHash: studentHash,
          role: 'Student' as const,
          hostelRoom: `${s.hostel} Room 101`,
          diningHallId: s.diningHall.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-mess$/, ''),
          mealType: s.mealType,
          status: 'ACTIVE' as const,
        }));
        try {
          await User.insertMany(docsToInsert, { ordered: false });
        } catch {
          // ignore duplicate email on parallel startup
        }
        initialRecords = INITIAL_STUDENTS;
      } else {
        // Ensure all INITIAL_STUDENTS exist if only partial seed existed
        initialRecords = mapDbStudentsToDto(dbStudents);
      }

      await AppState.findOneAndUpdate(
        { key: STUDENT_STATE_KEY },
        {
          $set: {
            key: STUDENT_STATE_KEY,
            initialized: true,
            clearedAll: false,
            revokedIds: [],
          },
        },
        { upsert: true }
      );

      return updateCaches({
        initialized: true,
        clearedAllStudents: false,
        revokedRegNos: [],
        records: initialRecords,
      });
    }

    const clearedAll = Boolean((stateDoc as any).clearedAll);
    const revokedRegNos: string[] = Array.isArray((stateDoc as any).revokedIds)
      ? (stateDoc as any).revokedIds.map((u: string) => String(u).toLowerCase())
      : [];

    if (clearedAll) {
      return updateCaches({
        initialized: true,
        clearedAllStudents: true,
        revokedRegNos,
        records: [],
      });
    }

    const records = mapDbStudentsToDto(dbStudents).filter(
      (s) => !revokedRegNos.includes(s.registrationNo.toLowerCase())
    );

    return updateCaches({
      initialized: true,
      clearedAllStudents: false,
      revokedRegNos,
      records,
    });
  }

  throw new Error('MongoDB connection required for student directory.');
}

export async function hydrateStudentCacheFromMongo(): Promise<void> {
  if (!isMongoConnected()) return;
  await loadAuthoritativeStudentSnapshot();
}

export async function listStudentsDirectory(): Promise<{
  cleared: boolean;
  source: 'mongodb';
  data: Array<
    StudentMemberDTO & {
      userId: string;
      fullName: string;
      hostelRoom: string;
      diningHallId: string;
    }
  >;
}> {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const source = 'mongodb' as const;
  if (snapshot.clearedAllStudents) {
    return { cleared: true, source, data: [] };
  }

  const list = snapshot.records.map((s) => ({
    ...s,
    userId: s.registrationNo,
    fullName: s.name,
    hostelRoom: s.hostel,
    diningHallId: s.diningHall,
  }));

  return { cleared: false, source, data: list };
}

export async function addStudentMember(
  raw: Partial<StudentMemberDTO>
): Promise<StudentMemberDTO> {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const next = sanitizeStudent(raw);

  if (!next.registrationNo || !next.name) {
    throw new Error('Registration No and Student Name are required.');
  }

  const duplicate = snapshot.records.some(
    (s) => s.registrationNo.toLowerCase() === next.registrationNo.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Registration No "${next.registrationNo}" already exists.`);
  }

  const nextKey = next.registrationNo.toLowerCase();
  const revokedNext = snapshot.revokedRegNos.filter((r) => r !== nextKey);

  await upsertStudentAuthUser(next);
  if (isMongoConnected()) {
    await AppState.findOneAndUpdate(
      { key: STUDENT_STATE_KEY },
      {
        $set: {
          key: STUDENT_STATE_KEY,
          initialized: true,
          clearedAll: false,
          revokedIds: revokedNext,
        },
      },
      { upsert: true }
    );
  }

  updateCaches({
    initialized: true,
    clearedAllStudents: false,
    revokedRegNos: revokedNext,
    records: [next, ...snapshot.records],
  });
  realtimeBus.broadcast('students', 'created', { registrationNo: next.registrationNo });

  return next;
}

export async function updateStudentMember(
  targetRegNo: string,
  patch: Partial<StudentMemberDTO>
): Promise<{ record: StudentMemberDTO; previousRegNo: string }> {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const targetLower = targetRegNo.trim().toLowerCase();
  const existingIdx = snapshot.records.findIndex(
    (s) => s.registrationNo.toLowerCase() === targetLower
  );

  if (existingIdx === -1) {
    throw new Error(`Student "${targetRegNo}" not found.`);
  }

  const existing = snapshot.records[existingIdx];
  const merged = sanitizeStudent({
    registrationNo:
      patch.registrationNo !== undefined ? patch.registrationNo : existing.registrationNo,
    name: patch.name !== undefined ? patch.name : existing.name,
    hostel: patch.hostel !== undefined ? patch.hostel : existing.hostel,
    diningHall: patch.diningHall !== undefined ? patch.diningHall : existing.diningHall,
    mealType: patch.mealType !== undefined ? patch.mealType : existing.mealType,
  });

  if (!merged.registrationNo || !merged.name || !merged.hostel || !merged.diningHall) {
    throw new Error('Registration No, Name, Hostel, and Dining Hall cannot be empty.');
  }

  const newRegLower = merged.registrationNo.toLowerCase();
  if (newRegLower !== targetLower) {
    const duplicate = snapshot.records.some(
      (s, idx) => idx !== existingIdx && s.registrationNo.toLowerCase() === newRegLower
    );
    if (duplicate) {
      throw new Error(
        `Registration No "${merged.registrationNo}" is already assigned to another student.`
      );
    }
  }

  const revokedSet = new Set(snapshot.revokedRegNos);
  if (newRegLower !== targetLower) {
    revokedSet.add(targetLower);
  }
  revokedSet.delete(newRegLower);
  const revokedNext = Array.from(revokedSet);

  await upsertStudentAuthUser(merged, existing.registrationNo);

  if (isMongoConnected()) {
    await AppState.findOneAndUpdate(
      { key: STUDENT_STATE_KEY },
      {
        $set: {
          key: STUDENT_STATE_KEY,
          initialized: true,
          clearedAll: false,
          revokedIds: revokedNext,
        },
      },
      { upsert: true }
    );

    if (newRegLower !== targetLower) {
      const regRegex = { $regex: new RegExp(`^${escapeRegex(existing.registrationNo)}$`, 'i') };
      await Promise.all([
        MealAttendance.updateMany({ studentId: regRegex }, { $set: { studentId: merged.registrationNo, studentName: merged.name } }),
        Feedback.updateMany({ studentId: regRegex }, { $set: { studentId: merged.registrationNo, studentName: merged.name } }),
        StudentPoll.updateMany({ studentId: regRegex }, { $set: { studentId: merged.registrationNo } }),
        DishSuggestion.updateMany({ studentId: regRegex }, { $set: { studentId: merged.registrationNo, studentName: merged.name } }),
      ]);
    }
  }

  const updatedRecords = snapshot.records.map((s, idx) =>
    idx === existingIdx ? merged : s
  );

  updateCaches({
    initialized: true,
    clearedAllStudents: false,
    revokedRegNos: revokedNext,
    records: updatedRecords,
  });
  realtimeBus.broadcast('students', 'updated', { registrationNo: merged.registrationNo });

  return { record: merged, previousRegNo: existing.registrationNo };
}

export async function deleteSingleStudent(regNo: string): Promise<void> {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const targetLower = regNo.trim().toLowerCase();

  const revokedSet = new Set(snapshot.revokedRegNos);
  revokedSet.add(targetLower);
  const revokedNext = Array.from(revokedSet);

  const nextRecords = snapshot.records.filter(
    (s) => s.registrationNo.toLowerCase() !== targetLower
  );
  const clearedAll = nextRecords.length === 0;

  if (isMongoConnected()) {
    const regRegex = { $regex: new RegExp(`^${escapeRegex(regNo.trim())}$`, 'i') };
    await Promise.all([
      User.deleteMany({ userId: regRegex, role: 'Student' }),
      MealAttendance.deleteMany({ studentId: regRegex }),
      Feedback.deleteMany({ studentId: regRegex }),
      StudentPoll.deleteMany({ studentId: regRegex }),
      DishSuggestion.deleteMany({ studentId: regRegex }),
      AppState.findOneAndUpdate(
        { key: STUDENT_STATE_KEY },
        {
          $set: {
            key: STUDENT_STATE_KEY,
            initialized: true,
            clearedAll,
            revokedIds: revokedNext,
          },
        },
        { upsert: true }
      ),
    ]);
  }

  updateCaches({
    initialized: true,
    clearedAllStudents: clearedAll,
    revokedRegNos: revokedNext,
    records: nextRecords,
  });
  realtimeBus.broadcast('students', 'deleted', { registrationNo: regNo.trim(), clearedAll });
}

export async function deleteAllStudents() {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const revokedSet = new Set(snapshot.revokedRegNos);
  for (const s of snapshot.records) {
    revokedSet.add(s.registrationNo.toLowerCase());
  }
  for (const knownId of KNOWN_STATIC_STUDENT_IDS) {
    revokedSet.add(knownId);
  }
  const revokedNext = Array.from(revokedSet);

  let deletedCount = snapshot.records.length;
  if (isMongoConnected()) {
    const [userRes] = await Promise.all([
      User.deleteMany({ role: 'Student' }),
      MealAttendance.deleteMany({}),
      Feedback.deleteMany({}),
      StudentPoll.deleteMany({}),
      DishSuggestion.deleteMany({}),
      AppState.findOneAndUpdate(
        { key: STUDENT_STATE_KEY },
        {
          $set: {
            key: STUDENT_STATE_KEY,
            initialized: true,
            clearedAll: true,
            revokedIds: revokedNext,
          },
        },
        { upsert: true }
      ),
    ]);
    if (userRes.deletedCount) {
      deletedCount = Math.max(deletedCount, userRes.deletedCount);
    }
  }

  updateCaches({
    initialized: true,
    clearedAllStudents: true,
    revokedRegNos: revokedNext,
    records: [],
  });
  realtimeBus.broadcast('students', 'deleted', { clearedAll: true });

  return { cleared: true, deletedCount };
}

export async function restoreDefaultStudents(): Promise<StudentMemberDTO[]> {
  if (isMongoConnected()) {
    await User.deleteMany({ role: 'Student' });
    await AppState.findOneAndUpdate(
      { key: STUDENT_STATE_KEY },
      {
        $set: {
          key: STUDENT_STATE_KEY,
          initialized: true,
          clearedAll: false,
          revokedIds: [],
        },
      },
      { upsert: true }
    );
  }

  for (const student of INITIAL_STUDENTS) {
    await upsertStudentAuthUser(student);
  }

  updateCaches({
    initialized: true,
    clearedAllStudents: false,
    revokedRegNos: [],
    records: INITIAL_STUDENTS,
  });
  realtimeBus.broadcast('students', 'synced', { restored: true });

  return INITIAL_STUDENTS;
}

export function clearStudentsClearedFlag(): void {
  updateCaches({
    initialized: true,
    clearedAllStudents: false,
    revokedRegNos: [],
    records: INITIAL_STUDENTS,
  });
}

export function areStudentsClearedSync(): boolean {
  return cachedStudentSnapshot.initialized ? cachedStudentSnapshot.clearedAllStudents : false;
}

export async function checkStudentAuthState(userId: string): Promise<{
  isExplicitlyRevoked: boolean;
  clearedAllStudents: boolean;
  activeStudent: (StudentMemberDTO & { resolvedDiningHallId: string }) | null;
}> {
  const snapshot = await loadAuthoritativeStudentSnapshot();
  const uidLower = userId.trim().toLowerCase();
  const active =
    snapshot.records.find((s) => s.registrationNo.toLowerCase() === uidLower) || null;

  if (active) {
    const resolvedDiningHallId = await resolveHallIdForLabel(active.diningHall);
    return {
      isExplicitlyRevoked: false,
      clearedAllStudents: snapshot.clearedAllStudents,
      activeStudent: { ...active, resolvedDiningHallId },
    };
  }

  return {
    isExplicitlyRevoked: snapshot.revokedRegNos.includes(uidLower),
    clearedAllStudents: snapshot.clearedAllStudents,
    activeStudent: null,
  };
}

export function isStudentTokenValidSync(userId: string, role: string): boolean {
  if (role !== 'Student') return true;
  if (!cachedStudentSnapshot.initialized) return true;
  const snapshot = cachedStudentSnapshot;
  const uidLower = userId.trim().toLowerCase();
  const active = snapshot.records.some(
    (s) => s.registrationNo.toLowerCase() === uidLower
  );
  if (active) return true;
  if (snapshot.revokedRegNos.includes(uidLower) || snapshot.clearedAllStudents) {
    return false;
  }
  return true;
}
