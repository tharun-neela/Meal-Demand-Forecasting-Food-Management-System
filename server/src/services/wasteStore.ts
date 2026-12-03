import mongoose from 'mongoose';
import { WasteCategory, WasteLog, WasteRepurposeStatus } from '../models/WasteLog';
import { AppState } from '../models/AppState';
import { sameDiningHall } from './staffStore';

export interface WasteLogDTO {
  id: string;
  date: string;
  mealSession: 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner';
  dishName: string;
  wastedKg: number;
  extraKg: number;
  category: WasteCategory;
  peopleFed: number | null;
  avgGramsPerPerson?: number;
  aiCalculationReason?: string;
  aiBoardNotice?: string;
  aiModel?: string;
  recordedBy: string;
  hallId: string;
  notes: string;
  repurposedDish?: string;
  repurposeStatus: WasteRepurposeStatus;
  createdAt: string;
}

export interface WasteAiBoardDTO {
  date: string;
  hallId: string;
  totalWasteKg: number;
  peopleFed: number;
  avgGramsPerPerson?: number;
  calculationBreakdown: string;
  boardDisplayText: string;
  studentAppeal: string;
  dailySlogan: string;
  model: string;
  generatedAt: string;
}

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function capitalizeSession(
  raw?: string
): 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner' {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('break')) return 'Breakfast';
  if (lower.includes('snack')) return 'Snacks';
  if (lower.includes('din')) return 'Dinner';
  return 'Lunch';
}

function toDto(doc: any): WasteLogDTO {
  return {
    id: String(doc.wasteId || doc.id || ''),
    date: String(doc.scheduleDate || doc.date || ''),
    mealSession: capitalizeSession(doc.mealSession || doc.mealType),
    dishName: String(doc.dishName || 'Single-Drum Bulk Waste'),
    wastedKg: Number(doc.totalFoodWastedKg ?? doc.wastedKg) || 0,
    extraKg: Number(doc.extraFoodPreparedKg ?? doc.extraKg) || 0,
    category: (doc.category || 'Plate Waste') as WasteCategory,
    peopleFed:
      typeof doc.peopleFed === 'number'
        ? doc.peopleFed
        : doc.peopleFed === null
        ? null
        : typeof doc.headcountServed === 'number' && doc.headcountServed > 0
        ? doc.headcountServed
        : null,
    avgGramsPerPerson:
      typeof doc.avgGramsPerPerson === 'number' ? doc.avgGramsPerPerson : undefined,
    aiCalculationReason: doc.aiCalculationReason
      ? String(doc.aiCalculationReason)
      : undefined,
    aiBoardNotice: doc.aiBoardNotice ? String(doc.aiBoardNotice) : undefined,
    aiModel: doc.aiModel ? String(doc.aiModel) : undefined,
    recordedBy: String(doc.recordedBy || doc.loggedByStaffId || 'Mess Manager'),
    hallId: String(doc.hallId || 'BH-01-M-1'),
    notes: String(doc.mitigationNotes || doc.notes || ''),
    repurposedDish: doc.repurposedDish ? String(doc.repurposedDish) : undefined,
    repurposeStatus: (doc.repurposeStatus || 'Pending') as WasteRepurposeStatus,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt).toISOString()
      : new Date().toISOString(),
  };
}

export async function listWasteLogs(hallFilter?: string): Promise<WasteLogDTO[]> {
  if (!isMongoConnected()) return [];

  const docs = await WasteLog.find({})
    .sort({ scheduleDate: -1, createdAt: -1 })
    .limit(300)
    .lean();

  let list = docs.map(toDto);
  if (hallFilter && hallFilter !== 'all') {
    list = list.filter((l) => sameDiningHall(l.hallId, hallFilter));
  }
  return list;
}

export async function upsertWasteLog(
  input: Partial<WasteLogDTO>
): Promise<WasteLogDTO> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB connection is required to save food waste logs.');
  }

  const wasteId =
    String(input.id || '').trim() || `FW-${Date.now().toString().slice(-6)}`;
  const mealSession = capitalizeSession(input.mealSession);
  const wastedKg = Math.max(0, Number(input.wastedKg) || 0);
  const extraKg = Math.max(0, Number(input.extraKg) || 0);

  const saved = await WasteLog.findOneAndUpdate(
    { wasteId },
    {
      $set: {
        wasteId,
        hallId: String(input.hallId || 'BH-01-M-1').trim(),
        scheduleDate:
          String(input.date || '').trim() || new Date().toISOString().split('T')[0],
        mealType: mealSession.toLowerCase(),
        mealSession,
        dishName: String(input.dishName || 'Mess Dish').trim(),
        category: input.category || 'Plate Waste',
        totalFoodWastedKg: wastedKg,
        extraFoodPreparedKg: extraKg,
        headcountServed:
          typeof input.peopleFed === 'number' ? input.peopleFed : 0,
        peopleFed:
          typeof input.peopleFed === 'number' ? input.peopleFed : null,
        avgGramsPerPerson: input.avgGramsPerPerson,
        aiCalculationReason: input.aiCalculationReason,
        aiBoardNotice: input.aiBoardNotice,
        aiModel: input.aiModel,
        costPerKgInr: 75,
        financialLossInr: Number((wastedKg * 75).toFixed(2)),
        recordedBy: String(input.recordedBy || 'Mess Manager').trim(),
        mitigationNotes: String(input.notes || '').trim(),
        repurposedDish: input.repurposedDish
          ? String(input.repurposedDish).trim()
          : undefined,
        repurposeStatus: input.repurposeStatus || 'Pending',
      },
    },
    { upsert: true, new: true }
  ).lean();

  return toDto(saved);
}

export async function deleteWasteLog(wasteId: string): Promise<void> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB connection is required to delete food waste logs.');
  }
  await WasteLog.deleteOne({ wasteId: wasteId.trim() });
}

function getBoardStateKey(hallId: string): string {
  const clean = hallId.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'default';
  return `waste_ai_board_${clean}`;
}

export async function getWasteAiBoard(hallId: string): Promise<WasteAiBoardDTO | null> {
  if (!isMongoConnected()) return null;
  const doc = await AppState.findOne({ key: getBoardStateKey(hallId) }).lean();
  if (!doc || !doc.meta) return null;
  return doc.meta as unknown as WasteAiBoardDTO;
}

export async function saveWasteAiBoard(
  hallId: string,
  board: WasteAiBoardDTO | null
): Promise<WasteAiBoardDTO | null> {
  if (!isMongoConnected()) return board;
  const key = getBoardStateKey(hallId);
  if (!board) {
    await AppState.deleteOne({ key });
    return null;
  }
  await AppState.findOneAndUpdate(
    { key },
    { $set: { key, initialized: true, meta: board } },
    { upsert: true }
  );
  return board;
}
