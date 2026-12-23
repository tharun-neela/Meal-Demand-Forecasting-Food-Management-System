import mongoose from 'mongoose';
import { AttendanceStatus, MealAttendance } from '../models/MealAttendance';
import { AppState } from '../models/AppState';
import { ensureMongoConnected } from '../config/requireMongo';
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

function getBillingRateKey(hallId: string): string {
  const clean = String(hallId || '').trim().toUpperCase();
  const match = clean.match(/(BH|GH)-?0*(\d+)/i);
  if (match) {
    return `billing_rate_${match[1].toLowerCase()}-${String(Number(match[2])).padStart(2, '0')}`;
  }
  return `billing_rate_${clean.toLowerCase().replace(/[^a-z0-9-]/g, '') || 'default'}`;
}

export async function getPlateBillingRate(hallId: string): Promise<number> {
  await ensureMongoConnected('load agreed plate billing rate');
  const key = getBillingRateKey(hallId);
  const doc = await AppState.findOne({ key }).lean();
  const rate = Number((doc?.meta as { ratePerPlateInr?: number } | undefined)?.ratePerPlateInr);
  return Number.isFinite(rate) && rate >= 0 ? rate : 0;
}

export async function savePlateBillingRate(
  hallId: string,
  ratePerPlateInr: number
): Promise<number> {
  await ensureMongoConnected('save agreed plate billing rate');
  const cleanRate = Number(Math.max(0, Number(ratePerPlateInr) || 0).toFixed(2));
  const key = getBillingRateKey(hallId);
  await AppState.findOneAndUpdate(
    { key },
    {
      $set: {
        key,
        initialized: true,
        meta: {
          hallId: String(hallId || '').trim(),
          ratePerPlateInr: cleanRate,
          updatedAt: new Date().toISOString(),
        },
      },
    },
    { upsert: true }
  );
  return cleanRate;
}

export interface GateScanBillingSummaryDTO {
  hallId: string;
  dateKey: string;
  monthKey: string;
  todayTotalScans: number;
  byMeal: {
    breakfast: number;
    lunch: number;
    snacks: number;
    dinner: number;
  };
  monthTotalScans: number;
  ratePerPlateInr: number;
  todayPayableInr: number;
  monthPayableInr: number;
}

export async function getGateScanBillingSummary(
  hallId: string,
  dateKey?: string
): Promise<GateScanBillingSummaryDTO> {
  await ensureMongoConnected('load gate scan billing summary');
  const resolvedDate =
    dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey.trim())
      ? dateKey.trim()
      : new Date().toISOString().slice(0, 10);
  const monthKey = resolvedDate.slice(0, 7);

  const [monthDocs, ratePerPlateInr] = await Promise.all([
    MealAttendance.find({
      attendanceDate: { $regex: `^${monthKey}` },
      status: 'Approved',
    })
      .select('hallId hallName mealType mealName attendanceDate studentId')
      .lean(),
    getPlateBillingRate(hallId),
  ]);

  const hallDocs = hallId
    ? monthDocs.filter(
        (d) =>
          sameDiningHall(String(d.hallId || ''), hallId) ||
          sameDiningHall(String(d.hallName || ''), hallId)
      )
    : monthDocs;

  // Deduplicate per student + date + meal slot to ensure accurate plate count
  const seenPlates = new Set<string>();
  const byMeal = { breakfast: 0, lunch: 0, snacks: 0, dinner: 0 };
  let todayTotalScans = 0;
  let monthTotalScans = 0;

  for (const doc of hallDocs) {
    const mealNorm = normalizeMealKey(String(doc.mealType || doc.mealName || ''));
    const plateKey = `${String(doc.studentId || '').trim()}|${String(doc.attendanceDate || '').trim()}|${mealNorm}`;
    if (seenPlates.has(plateKey)) continue;
    seenPlates.add(plateKey);

    monthTotalScans += 1;
    if (String(doc.attendanceDate || '').trim() === resolvedDate) {
      todayTotalScans += 1;
      if (mealNorm === 'Breakfast') byMeal.breakfast += 1;
      else if (mealNorm === 'Lunch') byMeal.lunch += 1;
      else if (mealNorm === 'Snacks') byMeal.snacks += 1;
      else byMeal.dinner += 1;
    }
  }

  return {
    hallId,
    dateKey: resolvedDate,
    monthKey,
    todayTotalScans,
    byMeal,
    monthTotalScans,
    ratePerPlateInr,
    todayPayableInr: Number((todayTotalScans * ratePerPlateInr).toFixed(2)),
    monthPayableInr: Number((monthTotalScans * ratePerPlateInr).toFixed(2)),
  };
}
