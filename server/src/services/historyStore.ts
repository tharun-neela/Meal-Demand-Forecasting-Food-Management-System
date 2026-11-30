import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { DiningHall } from '../models/DiningHall';
import { StudentPoll } from '../models/StudentPoll';
import { MealAttendance } from '../models/MealAttendance';
import { KitchenPrepLog } from '../models/KitchenPrepLog';
import { DemandForecast, IDishPrepPlan } from '../models/DemandForecast';
import { Feedback } from '../models/Feedback';
import { WasteLog } from '../models/WasteLog';
import {
  DayType,
  MealTypeUpper,
  SeededFeedbackRow,
  SeededForecastRow,
  SeededKitchenPrepRow,
  SeededStudentPollRow,
  WeatherType,
  generateMlDataset,
} from '../data/mlDatasetGenerator';

const FALLBACK_FILE_PATH = path.resolve(__dirname, '../../data/ml_history_fallback.json');

interface FallbackStoreData {
  halls: { hallId: string; name: string; registered: number }[];
  forecasts: SeededForecastRow[];
  kitchenPrepLogs: SeededKitchenPrepRow[];
  feedbacks: SeededFeedbackRow[];
  polls: SeededStudentPollRow[];
}

function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function normalizeMealType(mealType: string): MealTypeUpper {
  const upper = String(mealType || 'LUNCH').trim().toUpperCase();
  if (upper.includes('BREAK')) return 'BREAKFAST';
  if (upper.includes('SNACK')) return 'SNACKS';
  if (upper.includes('DINNER')) return 'DINNER';
  return 'LUNCH';
}

export function normalizeHallId(hallId: string): string {
  const clean = String(hallId || 'BH-01-M-1').trim().toUpperCase();
  if (/^BH-\d{2}$/.test(clean)) return `${clean}-M-1`;
  return clean;
}

function readFallbackStore(): FallbackStoreData {
  try {
    if (fs.existsSync(FALLBACK_FILE_PATH)) {
      const raw = fs.readFileSync(FALLBACK_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as FallbackStoreData;
      if (parsed && Array.isArray(parsed.forecasts) && Array.isArray(parsed.kitchenPrepLogs)) {
        return parsed;
      }
    }
  } catch {
    // Regenerate on corruption
  }
  const generated = generateMlDataset();
  const store: FallbackStoreData = {
    halls: [
      ...generated.halls,
      { hallId: 'BH-01-M-2', name: 'BH-01 Dining Hall 2', registered: 920 },
      { hallId: 'BH-02-M-2', name: 'BH-02 Dining Hall 2', registered: 850 },
      { hallId: 'BH-04-M-1', name: 'BH-04 Dining Hall 1', registered: 810 },
      { hallId: 'BH-10-M-1', name: 'BH-10 Dining Hall 1', registered: 1350 },
    ],
    forecasts: generated.forecasts,
    kitchenPrepLogs: generated.kitchenPrepLogs,
    feedbacks: generated.feedbacks,
    polls: generated.samplePolls,
  };
  writeFallbackStore(store);
  return store;
}

function writeFallbackStore(store: FallbackStoreData): void {
  try {
    fs.mkdirSync(path.dirname(FALLBACK_FILE_PATH), { recursive: true });
    fs.writeFileSync(FALLBACK_FILE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[historyStore] Failed writing fallback JSON store:', err);
  }
}

export async function getHallInfo(hallId: string): Promise<{ hallId: string; name: string; registered: number }> {
  const normId = normalizeHallId(hallId);
  if (isDbConnected()) {
    const hall = await DiningHall.findOne({ hallId: normId }).lean();
    if (hall) {
      return { hallId: hall.hallId, name: hall.name, registered: hall.registered || 950 };
    }
  }
  const store = readFallbackStore();
  const found = store.halls.find((h) => h.hallId === normId);
  return found || { hallId: normId, name: `${normId} Dining Hall`, registered: 950 };
}

export async function upsertStudentPoll(params: {
  studentId: string;
  hallId: string;
  targetDate: string;
  mealType: string;
  choice: 'YES' | 'NO';
}) {
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);

  if (isDbConnected()) {
    const saved = await StudentPoll.findOneAndUpdate(
      {
        studentId: params.studentId,
        hallId: normHall,
        targetDate: params.targetDate,
        mealType: normMeal,
      },
      { $set: { choice: params.choice } },
      { upsert: true, new: true }
    ).lean();
    return saved;
  }

  const store = readFallbackStore();
  const idx = store.polls.findIndex(
    (p) =>
      p.studentId === params.studentId &&
      p.hallId === normHall &&
      p.targetDate === params.targetDate &&
      p.mealType === normMeal
  );
  const row: SeededStudentPollRow = {
    studentId: params.studentId,
    hallId: normHall,
    targetDate: params.targetDate,
    mealType: normMeal,
    choice: params.choice,
  };
  if (idx >= 0) store.polls[idx] = row;
  else store.polls.push(row);
  writeFallbackStore(store);
  return row;
}

export async function getStudentPollsForStudent(studentId: string, hallId: string, targetDate: string) {
  const normHall = normalizeHallId(hallId);
  if (isDbConnected()) {
    return StudentPoll.find({ studentId, hallId: normHall, targetDate }).lean();
  }
  const store = readFallbackStore();
  return store.polls.filter(
    (p) => p.studentId === studentId && p.hallId === normHall && p.targetDate === targetDate
  );
}

export async function getPollSummary(hallId: string, targetDate: string, mealType: string) {
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  const hall = await getHallInfo(normHall);

  let yesCount = 0;
  let noCount = 0;

  if (isDbConnected()) {
    const agg = await StudentPoll.aggregate([
      { $match: { hallId: normHall, targetDate, mealType: normMeal } },
      { $group: { _id: '$choice', count: { $sum: 1 } } },
    ]);
    for (const row of agg) {
      if (row._id === 'YES') yesCount = row.count;
      if (row._id === 'NO') noCount = row.count;
    }
    // If today's live poll only has a few individual student clicks vs realistic hall scale,
    // use any pre-existing DemandForecast baseline if poll count is tiny and forecast already holds simulated poll counts,
    // otherwise calculate directly from individual votes cleanly.
    const existingForecast = await DemandForecast.findOne({
      hallId: normHall,
      targetDate,
      mealType: normMeal,
    }).lean();
    if (yesCount + noCount <= 10 && existingForecast && existingForecast.pollYesCount > 10) {
      yesCount = existingForecast.pollYesCount;
      noCount = existingForecast.pollNoCount;
    }
  } else {
    const store = readFallbackStore();
    const matching = store.polls.filter(
      (p) => p.hallId === normHall && p.targetDate === targetDate && p.mealType === normMeal
    );
    yesCount = matching.filter((p) => p.choice === 'YES').length;
    noCount = matching.filter((p) => p.choice === 'NO').length;

    const existingForecast = store.forecasts.find(
      (f) => f.hallId === normHall && f.targetDate === targetDate && f.mealType === normMeal
    );
    if (existingForecast && existingForecast.pollYesCount > yesCount + noCount) {
      yesCount = existingForecast.pollYesCount;
      noCount = existingForecast.pollNoCount;
    }
  }

  // Realistic active poll baseline when testing a fresh date with <= 5 raw clicks
  if (yesCount === 0 && noCount === 0) {
    const baseParticipation = normMeal === 'LUNCH' ? 0.68 : normMeal === 'DINNER' ? 0.64 : 0.56;
    yesCount = Math.round(hall.registered * baseParticipation);
    noCount = Math.round(hall.registered * 0.14);
  } else if (yesCount + noCount < 15) {
    // Augment sparse manual demo clicks with baseline hostel poll population so headcount forecast reflects hall capacity
    const baseParticipation = normMeal === 'LUNCH' ? 0.68 : normMeal === 'DINNER' ? 0.64 : 0.56;
    yesCount += Math.round(hall.registered * baseParticipation);
    noCount += Math.round(hall.registered * 0.14);
  }

  const noResponseCount = Math.max(0, hall.registered - yesCount - noCount);
  return {
    hallId: normHall,
    hallName: hall.name,
    targetDate,
    mealType: normMeal,
    registeredStudents: hall.registered,
    pollYesCount: yesCount,
    pollNoCount: noCount,
    noResponseCount,
  };
}

export async function recordGateScanHeadcount(params: {
  hallId: string;
  targetDate: string;
  mealType: string;
  actualGateScanHeadcount: number;
  studentId?: string;
}) {
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);
  const actual = Math.max(1, Math.round(params.actualGateScanHeadcount));

  if (params.studentId && isDbConnected()) {
    try {
      await MealAttendance.findOneAndUpdate(
        {
          studentId: params.studentId,
          attendanceDate: params.targetDate,
          mealType: normMeal,
        },
        {
          $setOnInsert: {
            attendanceId: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            hallId: normHall,
            verificationMethod: 'QR_SCAN',
          },
        },
        { upsert: true }
      );
    } catch {
      // Ignore duplicate
    }
  }

  if (isDbConnected()) {
    const fc = await DemandForecast.findOne({
      hallId: normHall,
      targetDate: params.targetDate,
      mealType: normMeal,
    });
    if (fc) {
      const basePred = fc.predictedBeforeMargin ?? fc.predictedHeadcount;
      const forecastError = actual - basePred;
      const mapeErrorPct = Number(((Math.abs(forecastError) / actual) * 100).toFixed(2));
      fc.actualGateScanHeadcount = actual;
      fc.forecastError = forecastError;
      fc.mapeErrorPct = mapeErrorPct;
      await fc.save();
      return fc.toObject();
    }
    const hall = await getHallInfo(normHall);
    const created = await DemandForecast.create({
      forecastId: `fc-${params.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`,
      hallId: normHall,
      targetDate: params.targetDate,
      mealType: normMeal,
      totalRegistered: hall.registered,
      pollYesCount: Math.round(actual * 0.95),
      pollNoCount: Math.round((hall.registered - actual) * 0.4),
      noResponseCount: Math.max(0, hall.registered - actual),
      learnedShowUpRate: 0.93,
      pollEstimate: actual,
      dayType: 'REGULAR',
      weather: 'CLEAR',
      menuPopularityMultiplier: 1.0,
      predictedHeadcount: actual,
      predictedBeforeMargin: actual,
      uncertaintyMargin: 15,
      headcountToCookFor: actual + 15,
      dishPrepPlans: [],
      actualGateScanHeadcount: actual,
      forecastError: 0,
      mapeErrorPct: 0,
      modelSource: 'PYTHON_ML',
    });
    return created.toObject();
  }

  const store = readFallbackStore();
  const fc = store.forecasts.find(
    (f) => f.hallId === normHall && f.targetDate === params.targetDate && f.mealType === normMeal
  );
  if (fc) {
    const basePred = fc.predictedBeforeMargin ?? fc.predictedHeadcount;
    fc.actualGateScanHeadcount = actual;
    fc.forecastError = actual - basePred;
    fc.mapeErrorPct = Number(((Math.abs(fc.forecastError) / actual) * 100).toFixed(2));
    writeFallbackStore(store);
    return fc;
  }
  const hall = await getHallInfo(normHall);
  const created: SeededForecastRow = {
    forecastId: `fc-${params.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`,
    hallId: normHall,
    targetDate: params.targetDate,
    mealType: normMeal,
    totalRegistered: hall.registered,
    pollYesCount: Math.round(actual * 0.95),
    pollNoCount: Math.round((hall.registered - actual) * 0.4),
    noResponseCount: Math.max(0, hall.registered - actual),
    learnedShowUpRate: 0.93,
    pollEstimate: actual,
    dayType: 'REGULAR',
    weather: 'CLEAR',
    menuPopularityMultiplier: 1.0,
    predictedHeadcount: actual,
    predictedBeforeMargin: actual,
    uncertaintyMargin: 15,
    headcountToCookFor: actual + 15,
    dishPrepPlans: [],
    actualGateScanHeadcount: actual,
    forecastError: 0,
    mapeErrorPct: 0,
    dishNames: [],
    modelSource: 'PYTHON_ML',
    excessOrShortageStatus: 'BALANCED',
  };
  store.forecasts.unshift(created);
  writeFallbackStore(store);
  return created;
}

export async function saveKitchenEntries(params: {
  hallId: string;
  scheduleDate: string;
  mealType: string;
  actualHeadcount?: number;
  entries: {
    dishName: string;
    foodMadeKg: number;
    kitchenSurplusKg: number;
    shortageKg: number;
    plateWasteKg: number;
    dishRating?: number;
  }[];
}) {
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);

  let savedForecast: any = null;
  if (params.actualHeadcount && params.actualHeadcount > 0) {
    savedForecast = await recordGateScanHeadcount({
      hallId: normHall,
      targetDate: params.scheduleDate,
      mealType: normMeal,
      actualGateScanHeadcount: params.actualHeadcount,
    });
  }

  let headcountUsed = params.actualHeadcount || 0;
  let prepPlans: IDishPrepPlan[] = [];

  if (isDbConnected()) {
    const fc =
      savedForecast ||
      (await DemandForecast.findOne({
        hallId: normHall,
        targetDate: params.scheduleDate,
        mealType: normMeal,
      }).lean());
    if (fc) {
      headcountUsed = headcountUsed || fc.actualGateScanHeadcount || fc.predictedHeadcount || 650;
      prepPlans = fc.dishPrepPlans || [];
    } else {
      headcountUsed = headcountUsed || 650;
    }

    const docsToSave = [];
    for (const item of params.entries) {
      const foodServedKg = Number(Math.max(0, item.foodMadeKg - item.kitchenSurplusKg).toFixed(2));
      const foodConsumedKg = Number(Math.max(0, foodServedKg - item.plateWasteKg).toFixed(2));
      const matchedPlan = prepPlans.find(
        (p) => p.dishName.toLowerCase() === item.dishName.toLowerCase()
      );
      const predictedNeededKg = matchedPlan?.predictedFoodKg;

      let status: 'EXCESS' | 'SHORTAGE' | 'BALANCED' = 'BALANCED';
      if (item.shortageKg > 0 || (predictedNeededKg && item.foodMadeKg - predictedNeededKg < -Math.max(2, predictedNeededKg * 0.08))) {
        status = 'SHORTAGE';
      } else if (item.kitchenSurplusKg > 3 || (predictedNeededKg && item.foodMadeKg - predictedNeededKg > Math.max(2, predictedNeededKg * 0.08))) {
        status = 'EXCESS';
      }

      const upserted = await KitchenPrepLog.findOneAndUpdate(
        {
          hallId: normHall,
          scheduleDate: params.scheduleDate,
          mealType: normMeal,
          dishName: item.dishName.trim(),
        },
        {
          $set: {
            foodMadeKg: item.foodMadeKg,
            kitchenSurplusKg: item.kitchenSurplusKg,
            shortageKg: item.shortageKg,
            plateWasteKg: item.plateWasteKg,
            foodServedKg,
            foodConsumedKg,
            actualHeadcount: headcountUsed,
            predictedNeededKg,
            excessOrShortageStatus: status,
          },
        },
        { upsert: true, new: true }
      ).lean();
      docsToSave.push(upserted);
    }

    // Aggregate into WasteLog cleanly
    const totalPlateWaste = params.entries.reduce((s, e) => s + e.plateWasteKg, 0);
    const totalSurplus = params.entries.reduce((s, e) => s + e.kitchenSurplusKg, 0);
    await WasteLog.findOneAndUpdate(
      { wasteId: `w-${params.scheduleDate}-${normMeal.toLowerCase()}-${normHall.toLowerCase()}` },
      {
        $set: {
          hallId: normHall,
          scheduleDate: params.scheduleDate,
          mealType: normMeal.toLowerCase(),
          totalFoodWastedKg: Number(totalPlateWaste.toFixed(2)),
          extraFoodPreparedKg: Number(totalSurplus.toFixed(2)),
          headcountServed: headcountUsed,
          costPerKgInr: 75,
          financialLossInr: Number((totalPlateWaste * 75).toFixed(2)),
          mitigationNotes: 'Synced from Kitchen Prep Entry Portal',
        },
      },
      { upsert: true }
    );

    return docsToSave;
  }

  const store = readFallbackStore();
  const fc = store.forecasts.find(
    (f) => f.hallId === normHall && f.targetDate === params.scheduleDate && f.mealType === normMeal
  );
  headcountUsed = headcountUsed || fc?.actualGateScanHeadcount || fc?.predictedHeadcount || 650;
  prepPlans = fc?.dishPrepPlans || [];

  const savedRows: SeededKitchenPrepRow[] = [];
  for (const item of params.entries) {
    const foodServedKg = Number(Math.max(0, item.foodMadeKg - item.kitchenSurplusKg).toFixed(2));
    const foodConsumedKg = Number(Math.max(0, foodServedKg - item.plateWasteKg).toFixed(2));
    const matchedPlan = prepPlans.find(
      (p) => p.dishName.toLowerCase() === item.dishName.toLowerCase()
    );
    const predictedNeededKg = matchedPlan?.predictedFoodKg ?? foodServedKg;

    let status: 'EXCESS' | 'SHORTAGE' | 'BALANCED' = 'BALANCED';
    if (item.shortageKg > 0 || item.foodMadeKg - predictedNeededKg < -Math.max(2, predictedNeededKg * 0.08)) {
      status = 'SHORTAGE';
    } else if (item.kitchenSurplusKg > 3 || item.foodMadeKg - predictedNeededKg > Math.max(2, predictedNeededKg * 0.08)) {
      status = 'EXCESS';
    }

    const row: SeededKitchenPrepRow = {
      hallId: normHall,
      scheduleDate: params.scheduleDate,
      mealType: normMeal,
      dishName: item.dishName.trim(),
      foodMadeKg: item.foodMadeKg,
      kitchenSurplusKg: item.kitchenSurplusKg,
      shortageKg: item.shortageKg,
      plateWasteKg: item.plateWasteKg,
      foodServedKg,
      foodConsumedKg,
      actualHeadcount: headcountUsed,
      predictedNeededKg,
      excessOrShortageStatus: status,
      dishRating: item.dishRating ?? 3.8,
    };
    const idx = store.kitchenPrepLogs.findIndex(
      (k) =>
        k.hallId === normHall &&
        k.scheduleDate === params.scheduleDate &&
        k.mealType === normMeal &&
        k.dishName.toLowerCase() === row.dishName.toLowerCase()
    );
    if (idx >= 0) store.kitchenPrepLogs[idx] = row;
    else store.kitchenPrepLogs.push(row);
    savedRows.push(row);
  }
  writeFallbackStore(store);
  return savedRows;
}

export async function saveGeneratedForecast(forecastPayload: {
  hallId: string;
  targetDate: string;
  mealType: string;
  totalRegistered: number;
  pollYesCount: number;
  pollNoCount: number;
  noResponseCount: number;
  learnedShowUpRate: number;
  pollEstimate: number;
  dayType: DayType;
  weather: WeatherType;
  menuPopularityMultiplier: number;
  predictedHeadcount: number;
  predictedBeforeMargin: number;
  baseUncertaintyMargin90: number;
  closedLoopAdjustmentFactor: number;
  uncertaintyMargin: number;
  headcountToCookFor: number;
  dishPrepPlans: IDishPrepPlan[];
  dishNames: string[];
  explanations?: Record<string, number>;
  modelSource: 'PYTHON_ML' | 'FALLBACK_LOCAL';
}) {
  const normHall = normalizeHallId(forecastPayload.hallId);
  const normMeal = normalizeMealType(forecastPayload.mealType);
  const forecastId = `fc-${forecastPayload.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`;

  if (isDbConnected()) {
    const saved = await DemandForecast.findOneAndUpdate(
      { forecastId },
      {
        $set: {
          ...forecastPayload,
          hallId: normHall,
          mealType: normMeal,
          forecastId,
        },
      },
      { upsert: true, new: true }
    ).lean();
    return saved;
  }

  const store = readFallbackStore();
  const existingIdx = store.forecasts.findIndex((f) => f.forecastId === forecastId);
  const existingActual = existingIdx >= 0 ? store.forecasts[existingIdx].actualGateScanHeadcount : undefined;
  const row: any = {
    ...forecastPayload,
    hallId: normHall,
    mealType: normMeal,
    forecastId,
    ...(existingActual
      ? {
          actualGateScanHeadcount: existingActual,
          forecastError: existingActual - forecastPayload.predictedBeforeMargin,
          mapeErrorPct: Number(
            ((Math.abs(existingActual - forecastPayload.predictedBeforeMargin) / existingActual) * 100).toFixed(2)
          ),
        }
      : {}),
  };
  if (existingIdx >= 0) store.forecasts[existingIdx] = row;
  else store.forecasts.unshift(row);
  writeFallbackStore(store);
  return row;
}

export async function exportHistoryForMl() {
  if (isDbConnected()) {
    const [forecasts, kitchenLogs, feedbackDocs] = await Promise.all([
      DemandForecast.find({ actualGateScanHeadcount: { $gt: 0 } })
        .sort({ targetDate: 1 })
        .lean(),
      KitchenPrepLog.find({}).sort({ scheduleDate: 1 }).lean(),
      Feedback.find({}).lean(),
    ]);

    // Build dish rating map from Feedback.dishRatings
    const ratingSums = new Map<string, { sum: number; count: number }>();
    for (const fb of feedbackDocs) {
      const ratingsObj: Record<string, number> =
        fb.dishRatings instanceof Map
          ? Object.fromEntries(fb.dishRatings.entries())
          : (fb.dishRatings as unknown as Record<string, number>) || {};
      for (const [dish, val] of Object.entries(ratingsObj)) {
        const prev = ratingSums.get(dish) || { sum: 0, count: 0 };
        prev.sum += Number(val);
        prev.count += 1;
        ratingSums.set(dish, prev);
      }
    }

    const dishRatingAverages: Record<string, number[]> = {};
    for (const fb of feedbackDocs) {
      const ratingsObj: Record<string, number> =
        fb.dishRatings instanceof Map
          ? Object.fromEntries(fb.dishRatings.entries())
          : (fb.dishRatings as unknown as Record<string, number>) || {};
      for (const [dish, val] of Object.entries(ratingsObj)) {
        if (!dishRatingAverages[dish]) dishRatingAverages[dish] = [];
        dishRatingAverages[dish].push(Number(val));
      }
    }

    const mealHistory = forecasts.map((f) => ({
      hallId: f.hallId,
      scheduleDate: f.targetDate,
      mealType: normalizeMealType(f.mealType),
      dayType: (f.dayType || 'REGULAR') as DayType,
      weather: (f.weather || 'CLEAR') as WeatherType,
      registeredStudents: Math.max(1, f.totalRegistered || 950),
      pollYesCount: f.pollYesCount || 0,
      pollNoCount: f.pollNoCount || 0,
      noResponseCount:
        f.noResponseCount ?? Math.max(0, (f.totalRegistered || 950) - (f.pollYesCount || 0) - (f.pollNoCount || 0)),
      actualGateScanHeadcount: f.actualGateScanHeadcount || 1,
      predictedHeadcount: f.predictedBeforeMargin ?? f.predictedHeadcount,
      meanDishRating: undefined as number | undefined,
      dishNames:
        f.dishNames && f.dishNames.length > 0
          ? f.dishNames
          : (f.dishPrepPlans || []).map((p) => p.dishName),
    }));

    const dishHistory = kitchenLogs.map((k) => {
      const ratingInfo = ratingSums.get(k.dishName);
      return {
        hallId: k.hallId,
        scheduleDate: k.scheduleDate,
        mealType: normalizeMealType(k.mealType),
        dishName: k.dishName,
        foodMadeKg: k.foodMadeKg,
        kitchenSurplusKg: k.kitchenSurplusKg,
        shortageKg: k.shortageKg,
        plateWasteKg: k.plateWasteKg,
        actualHeadcount: Math.max(1, k.actualHeadcount || 1),
        predictedNeededKg: k.predictedNeededKg,
        dishRating: ratingInfo ? Number((ratingInfo.sum / ratingInfo.count).toFixed(2)) : undefined,
      };
    });

    return {
      mealHistory,
      dishHistory,
      dishRatingMap: dishRatingAverages,
      recentForecasts: [...forecasts].reverse().slice(0, 20),
      storageSource: 'MONGODB' as const,
    };
  }

  const store = readFallbackStore();
  const scoredForecasts = store.forecasts.filter(
    (f) => typeof f.actualGateScanHeadcount === 'number' && f.actualGateScanHeadcount > 0
  );

  const dishRatingMap: Record<string, number[]> = {};
  for (const fb of store.feedbacks) {
    for (const [dish, val] of Object.entries(fb.dishRatings || {})) {
      if (!dishRatingMap[dish]) dishRatingMap[dish] = [];
      dishRatingMap[dish].push(Number(val));
    }
  }

  const mealHistory = scoredForecasts.map((f) => ({
    hallId: f.hallId,
    scheduleDate: f.targetDate,
    mealType: f.mealType,
    dayType: f.dayType,
    weather: f.weather,
    registeredStudents: f.totalRegistered,
    pollYesCount: f.pollYesCount,
    pollNoCount: f.pollNoCount,
    noResponseCount: f.noResponseCount,
    actualGateScanHeadcount: f.actualGateScanHeadcount,
    predictedHeadcount: f.predictedBeforeMargin ?? f.predictedHeadcount,
    dishNames: f.dishNames,
  }));

  const dishHistory = store.kitchenPrepLogs.map((k) => ({
    hallId: k.hallId,
    scheduleDate: k.scheduleDate,
    mealType: k.mealType,
    dishName: k.dishName,
    foodMadeKg: k.foodMadeKg,
    kitchenSurplusKg: k.kitchenSurplusKg,
    shortageKg: k.shortageKg,
    plateWasteKg: k.plateWasteKg,
    actualHeadcount: k.actualHeadcount,
    predictedNeededKg: k.predictedNeededKg,
    dishRating: k.dishRating,
  }));

  return {
    mealHistory,
    dishHistory,
    dishRatingMap,
    recentForecasts: store.forecasts.slice(0, 20),
    storageSource: 'FALLBACK_JSON' as const,
  };
}
