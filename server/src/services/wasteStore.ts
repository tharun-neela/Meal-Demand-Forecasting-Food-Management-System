import mongoose from 'mongoose';
import { WasteCategory, WasteLog, WasteRepurposeStatus } from '../models/WasteLog';
import { KitchenPrepLog } from '../models/KitchenPrepLog';
import { AppState } from '../models/AppState';
import { ensureMongoConnected } from '../config/requireMongo';
import { INITIAL_DINING_HALLS, listDiningHalls } from './diningHallStore';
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

export interface AdminWasteDailyPoint {
  date: string;
  label: string;
  wasteKg: number;
  plateWasteKg: number;
  kitchenSurplusKg: number;
  manualWasteKg: number;
}

export interface AdminHallWasteSummary {
  hallId: string;
  name: string;
  registered: number;
  dailyKg: number;
  avgDailyKg: number;
  monthlyKg: number;
  monthToDateKg: number;
  yearlyKg: number;
  plateWasteKg: number;
  kitchenSurplusKg: number;
  manualWasteKg: number;
  daysTracked: number;
}

export interface AdminWasteOverviewDTO {
  latestDate: string;
  currentMonth: string;
  currentYear: string;
  totalsAcrossAllHalls: {
    dailyKg: number;
    avgDailyKg: number;
    monthlyKg: number;
    monthToDateKg: number;
    yearlyKg: number;
    plateWasteKg: number;
    kitchenSurplusKg: number;
    manualWasteKg: number;
  };
  halls: AdminHallWasteSummary[];
  dailySeriesByHall: Record<string, AdminWasteDailyPoint[]>;
  dailySeriesAll: AdminWasteDailyPoint[];
}

function formatShortDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function getAdminWasteOverview(): Promise<AdminWasteOverviewDTO> {
  await ensureMongoConnected('load admin waste overview');

  const [hallsResult, prepDocs, wasteDocs] = await Promise.all([
    listDiningHalls(),
    KitchenPrepLog.find({})
      .select('hallId scheduleDate plateWasteKg kitchenSurplusKg')
      .lean(),
    WasteLog.find({})
      .select('hallId scheduleDate totalFoodWastedKg mitigationNotes')
      .lean(),
  ]);

  const knownHalls =
    hallsResult.data.length > 0 ? hallsResult.data : INITIAL_DINING_HALLS;

  const hallMetaList = knownHalls.map((h) => ({
    hallId: String(h.id || h.hallId).trim(),
    name: String(h.name || h.id || h.hallId).trim(),
    registered: Number(h.registered) || 0,
  }));

  const resolveHallEntry = (rawHallId: string) => {
    const matched = hallMetaList.find(
      (h) => h.hallId.toLowerCase() === rawHallId.toLowerCase() || sameDiningHall(h.hallId, rawHallId)
    );
    if (matched) return matched;
    const fallbackId = String(rawHallId || 'bh-01').trim();
    const created = { hallId: fallbackId, name: fallbackId, registered: 0 };
    hallMetaList.push(created);
    return created;
  };

  type AccumBucket = {
    plateWasteKg: number;
    kitchenSurplusKg: number;
    manualWasteKg: number;
  };

  const perHallDate = new Map<string, Map<string, AccumBucket>>();
  const allDatesSet = new Set<string>();

  const ensureBucket = (hallId: string, date: string): AccumBucket => {
    if (!perHallDate.has(hallId)) {
      perHallDate.set(hallId, new Map<string, AccumBucket>());
    }
    const dateMap = perHallDate.get(hallId)!;
    if (!dateMap.has(date)) {
      dateMap.set(date, { plateWasteKg: 0, kitchenSurplusKg: 0, manualWasteKg: 0 });
    }
    return dateMap.get(date)!;
  };

  for (const doc of prepDocs) {
    const date = String(doc.scheduleDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const hall = resolveHallEntry(String(doc.hallId || 'BH-01-M-1'));
    const bucket = ensureBucket(hall.hallId, date);
    bucket.plateWasteKg += Math.max(0, Number(doc.plateWasteKg) || 0);
    bucket.kitchenSurplusKg += Math.max(0, Number(doc.kitchenSurplusKg) || 0);
    allDatesSet.add(date);
  }

  for (const doc of wasteDocs) {
    const note = String((doc as { mitigationNotes?: string }).mitigationNotes || '');
    if (note === 'Synced from Kitchen Prep Entry Portal') {
      continue;
    }
    const date = String(doc.scheduleDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const hall = resolveHallEntry(String(doc.hallId || 'BH-01-M-1'));
    const bucket = ensureBucket(hall.hallId, date);
    if (note === 'Synced from Kitchen Prep Entry Portal (Drum Plate Waste)') {
      bucket.plateWasteKg += Math.max(0, Number(doc.totalFoodWastedKg) || 0);
    } else {
      bucket.manualWasteKg += Math.max(0, Number(doc.totalFoodWastedKg) || 0);
    }
    allDatesSet.add(date);
  }

  const sortedDates = Array.from(allDatesSet).sort();
  const todayIso = new Date().toISOString().slice(0, 10);
  const latestDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : todayIso;
  const rolling30Start = shiftIsoDateDays(latestDate, -29);
  const rolling365Start = shiftIsoDateDays(latestDate, -364);
  const currentMonth = latestDate.slice(0, 7);
  const currentYear = latestDate.slice(0, 4);

  const dailySeriesByHall: Record<string, AdminWasteDailyPoint[]> = {};
  const allCombinedMap = new Map<string, AccumBucket>();
  const halls: AdminHallWasteSummary[] = [];

  for (const hall of hallMetaList) {
    const dateMap = perHallDate.get(hall.hallId) || new Map<string, AccumBucket>();
    const hallDates = Array.from(dateMap.keys()).sort();

    let dailyKg = 0;
    let monthlyKg = 0;
    let monthToDateKg = 0;
    let yearlyKg = 0;
    let plateWasteTotal = 0;
    let kitchenSurplusTotal = 0;
    let manualWasteTotal = 0;

    const series: AdminWasteDailyPoint[] = hallDates.map((d) => {
      const b = dateMap.get(d)!;
      const wasteKg = Number(
        (b.plateWasteKg + b.kitchenSurplusKg + b.manualWasteKg).toFixed(2)
      );
      const plate = Number(b.plateWasteKg.toFixed(2));
      const surplus = Number(b.kitchenSurplusKg.toFixed(2));
      const manual = Number(b.manualWasteKg.toFixed(2));

      if (d === latestDate) dailyKg += wasteKg;
      if (d >= rolling30Start && d <= latestDate) monthlyKg += wasteKg;
      if (d.startsWith(currentMonth)) monthToDateKg += wasteKg;
      if (d.startsWith(currentYear) || (d >= rolling365Start && d <= latestDate)) {
        yearlyKg += wasteKg;
      }

      plateWasteTotal += plate;
      kitchenSurplusTotal += surplus;
      manualWasteTotal += manual;

      if (!allCombinedMap.has(d)) {
        allCombinedMap.set(d, { plateWasteKg: 0, kitchenSurplusKg: 0, manualWasteKg: 0 });
      }
      const comb = allCombinedMap.get(d)!;
      comb.plateWasteKg += plate;
      comb.kitchenSurplusKg += surplus;
      comb.manualWasteKg += manual;

      return {
        date: d,
        label: formatShortDateLabel(d),
        wasteKg,
        plateWasteKg: plate,
        kitchenSurplusKg: surplus,
        manualWasteKg: manual,
      };
    });

    const totalAllLogged = series.reduce((s, p) => s + p.wasteKg, 0);
    dailySeriesByHall[hall.hallId] = series;

    halls.push({
      hallId: hall.hallId,
      name: hall.name,
      registered: hall.registered,
      dailyKg: Number(dailyKg.toFixed(1)),
      avgDailyKg: hallDates.length > 0 ? Number((totalAllLogged / hallDates.length).toFixed(1)) : 0,
      monthlyKg: Number(monthlyKg.toFixed(1)),
      monthToDateKg: Number(monthToDateKg.toFixed(1)),
      yearlyKg: Number(yearlyKg.toFixed(1)),
      plateWasteKg: Number(plateWasteTotal.toFixed(1)),
      kitchenSurplusKg: Number(kitchenSurplusTotal.toFixed(1)),
      manualWasteKg: Number(manualWasteTotal.toFixed(1)),
      daysTracked: hallDates.length,
    });
  }

  const dailySeriesAll: AdminWasteDailyPoint[] = sortedDates.map((d) => {
    const b = allCombinedMap.get(d) || { plateWasteKg: 0, kitchenSurplusKg: 0, manualWasteKg: 0 };
    return {
      date: d,
      label: formatShortDateLabel(d),
      wasteKg: Number((b.plateWasteKg + b.kitchenSurplusKg + b.manualWasteKg).toFixed(2)),
      plateWasteKg: Number(b.plateWasteKg.toFixed(2)),
      kitchenSurplusKg: Number(b.kitchenSurplusKg.toFixed(2)),
      manualWasteKg: Number(b.manualWasteKg.toFixed(2)),
    };
  });

  const sumDaily = halls.reduce((s, h) => s + h.dailyKg, 0);
  const sumMonthly = halls.reduce((s, h) => s + h.monthlyKg, 0);
  const sumMtd = halls.reduce((s, h) => s + h.monthToDateKg, 0);
  const sumYearly = halls.reduce((s, h) => s + h.yearlyKg, 0);
  const sumPlate = halls.reduce((s, h) => s + h.plateWasteKg, 0);
  const sumSurplus = halls.reduce((s, h) => s + h.kitchenSurplusKg, 0);
  const sumManual = halls.reduce((s, h) => s + h.manualWasteKg, 0);
  const totalCombined = dailySeriesAll.reduce((s, p) => s + p.wasteKg, 0);

  return {
    latestDate,
    currentMonth,
    currentYear,
    totalsAcrossAllHalls: {
      dailyKg: Number(sumDaily.toFixed(1)),
      avgDailyKg:
        dailySeriesAll.length > 0
          ? Number((totalCombined / dailySeriesAll.length).toFixed(1))
          : 0,
      monthlyKg: Number(sumMonthly.toFixed(1)),
      monthToDateKg: Number(sumMtd.toFixed(1)),
      yearlyKg: Number(sumYearly.toFixed(1)),
      plateWasteKg: Number(sumPlate.toFixed(1)),
      kitchenSurplusKg: Number(sumSurplus.toFixed(1)),
      manualWasteKg: Number(sumManual.toFixed(1)),
    },
    halls,
    dailySeriesByHall,
    dailySeriesAll,
  };
}
