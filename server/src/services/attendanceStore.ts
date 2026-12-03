import mongoose from 'mongoose';
import { AttendanceStatus, MealAttendance } from '../models/MealAttendance';
import { areStudentsClearedSync } from './studentStore';
import { sameDiningHall } from './staffStore';

export interface AttendanceRecordDTO {
  id: string;
  studentId: string;
  studentName?: string;
  hallId: string;
  hallName: string;
  mealType: string;
  mealName: string;
  mealPlan?: string;
  dateKey: string;
  timestamp: string;
  status: AttendanceStatus;
  verified: boolean;
  qrPayload: string;
  token: string;
  dayType?: string;
}

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function normalizeMealKey(raw: string): string {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('break')) return 'Breakfast';
  if (lower.includes('lunch')) return 'Lunch';
  if (lower.includes('snack')) return 'Snacks';
  return 'Dinner';
}

function toDto(doc: any): AttendanceRecordDTO {
  const status = (doc.status || 'Approved') as AttendanceStatus;
  return {
    id: String(doc.attendanceId || doc._id || ''),
    studentId: String(doc.studentId || ''),
    studentName: doc.studentName ? String(doc.studentName) : undefined,
    hallId: String(doc.hallId || 'bh-01'),
    hallName: String(doc.hallName || doc.hallId || 'BH-01 Mess'),
    mealType: normalizeMealKey(doc.mealType || doc.mealName),
    mealName: String(doc.mealName || doc.mealType || 'Dinner'),
    mealPlan: doc.mealPlan ? String(doc.mealPlan) : undefined,
    dateKey: String(doc.attendanceDate || ''),
    timestamp: String(doc.timestampLabel || 'Today'),
    status,
    verified: status === 'Approved',
    qrPayload: String(doc.qrPayload || ''),
    token: String(doc.token || `Token #${String(doc.qrPayload || '8800').replace(/^#/, '')}`),
    dayType: doc.dayType ? String(doc.dayType) : 'REGULAR',
  };
}

export async function listAttendanceRecords(filters?: {
  studentId?: string;
  hallId?: string;
  dateKey?: string;
}): Promise<AttendanceRecordDTO[]> {
  if (areStudentsClearedSync()) return [];
  if (!isMongoConnected()) return [];

  const query: Record<string, unknown> = {};
  if (filters?.studentId) query.studentId = filters.studentId.trim();
  if (filters?.dateKey) query.attendanceDate = filters.dateKey.trim();

  const docs = await MealAttendance.find(query)
    .sort({ attendanceDate: -1, scannedAt: -1 })
    .limit(400)
    .lean();

  let list = docs.map(toDto);
  if (filters?.hallId && filters.hallId !== 'all') {
    list = list.filter(
      (r) =>
        sameDiningHall(r.hallId, filters.hallId!) ||
        sameDiningHall(r.hallName, filters.hallId!)
    );
  }
  return list;
}

export async function saveStudentAttendanceScan(input: {
  studentId: string;
  studentName?: string;
  hallId: string;
  hallName?: string;
  mealName: string;
  mealType?: string;
  mealPlan?: string;
  dateKey: string;
  timestamp?: string;
  qrPayload?: string;
  status?: AttendanceStatus;
  dayType?: string;
}): Promise<AttendanceRecordDTO> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB connection is required to record meal attendance.');
  }

  const normMeal = normalizeMealKey(input.mealType || input.mealName);
  const attendanceId = `att-${input.studentId.trim()}-${input.dateKey}-${normMeal.toLowerCase()}`;
  const qrPayload = String(input.qrPayload || 'BH1M07').trim();
  const token = `Token #${qrPayload.replace(/^#/, '')}`;

  const saved = await MealAttendance.findOneAndUpdate(
    {
      studentId: input.studentId.trim(),
      attendanceDate: input.dateKey,
      mealType: normMeal,
    },
    {
      $set: {
        attendanceId,
        studentId: input.studentId.trim(),
        studentName: input.studentName,
        hallId: input.hallId.trim() || 'bh-01',
        hallName: input.hallName || input.hallId || 'BH-01 Mess',
        mealType: normMeal,
        mealName: input.mealName || normMeal,
        mealPlan: input.mealPlan,
        attendanceDate: input.dateKey,
        timestampLabel:
          input.timestamp ||
          `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        status: input.status || 'Approved',
        qrPayload,
        token,
        dayType: input.dayType || 'REGULAR',
        scannedAt: new Date(),
        verificationMethod: 'QR_SCAN',
      },
    },
    { upsert: true, new: true }
  ).lean();

  return toDto(saved);
}
