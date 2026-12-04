import { DiningHall } from '../models/DiningHall';
import { StudentPoll } from '../models/StudentPoll';
import { MealAttendance } from '../models/MealAttendance';
import { KitchenPrepLog } from '../models/KitchenPrepLog';
import {
  DemandForecast,
  IDishPrepPlan,
  DayType,
  MealTypeUpper,
  WeatherType,
} from '../models/DemandForecast';
import { Feedback } from '../models/Feedback';
import { WasteLog } from '../models/WasteLog';
import { ensureMongoConnected } from '../config/requireMongo';

function isDbConnected(): boolean {
  return true;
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

export async function getHallInfo(hallId: string): Promise<{ hallId: string; name: string; registered: number }> {
  await ensureMongoConnected('fetch hall info for ML');
  const normId = normalizeHallId(hallId);
  const blockPrefix = normId.slice(0, 5);
  const hall =
    (await DiningHall.findOne({ hallId: normId }).lean()) ||
    (await DiningHall.findOne({ hallId: new RegExp(`^${blockPrefix}`, 'i') }).lean());
  if (hall) {
    return { hallId: normId, name: hall.name, registered: hall.registered || 950 };
  }
  return { hallId: normId, name: `${normId} Dining Hall`, registered: 950 };
}

export async function upsertStudentPoll(params: {
  studentId: string;
  hallId: string;
  targetDate: string;
  mealType: string;
  choice: 'YES' | 'NOT_SURE' | 'NO';
}) {
  await ensureMongoConnected('save student poll');
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);

  const existing = await StudentPoll.findOne({
    studentId: params.studentId,
    hallId: normHall,
    targetDate: params.targetDate,
    mealType: normMeal,
  }).lean();

  if (existing) {
    const err = new Error('Your response for this meal poll is already locked and cannot be changed.') as Error & {
      statusCode?: number;
      existingVote?: unknown;
    };
    err.statusCode = 409;
    err.existingVote = existing;
    throw err;
  }

  const created = await StudentPoll.create({
    studentId: params.studentId,
    hallId: normHall,
    targetDate: params.targetDate,
    mealType: normMeal,
    choice: params.choice,
  });
  return created.toObject();
}

export async function getStudentPollsForStudent(studentId: string, hallId: string, targetDate: string) {
  await ensureMongoConnected('load student polls');
  const normHall = normalizeHallId(hallId);
  return StudentPoll.find({ studentId, hallId: normHall, targetDate }).lean();
}

export async function getPollSummary(hallId: string, targetDate: string, mealType: string) {
  await ensureMongoConnected('summarize meal polls');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  const hall = await getHallInfo(normHall);

  let yesCount = 0;
  let notSureCount = 0;
  let noCount = 0;

  const agg = await StudentPoll.aggregate([
    { $match: { hallId: normHall, targetDate, mealType: normMeal } },
    { $group: { _id: '$choice', count: { $sum: 1 } } },
  ]);
  for (const row of agg) {
    if (row._id === 'YES') yesCount = row.count;
    if (row._id === 'NOT_SURE') notSureCount = row.count;
    if (row._id === 'NO') noCount = row.count;
  }

  const noResponseCount = Math.max(0, hall.registered - yesCount - notSureCount - noCount);
  return {
    hallId: normHall,
    hallName: hall.name,
    targetDate,
    mealType: normMeal,
    registeredStudents: hall.registered,
    pollYesCount: yesCount,
    pollNotSureCount: notSureCount,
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
  await ensureMongoConnected('record gate scan headcount');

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
      modelSource: 'LLM_BOT',
    });
    return created.toObject();
  }
  throw new Error('MongoDB connection required for gate scan headcount.');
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
  throw new Error('MongoDB connection required for saving kitchen prep logs.');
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
  modelSource: 'LLM_BOT' | 'PYTHON_ML' | 'FALLBACK_LOCAL';
}) {
  const normHall = normalizeHallId(forecastPayload.hallId);
  const normMeal = normalizeMealType(forecastPayload.mealType);
  const forecastId = `fc-${forecastPayload.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`;

  await ensureMongoConnected('save generated forecast');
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

export async function getPreviousMenuContext(params: {
  hallId: string;
  mealType: string;
  targetDate: string;
  dishes: string[];
}) {
  await ensureMongoConnected('load previous wastage and attendance context');
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);
  const targetDishSet = new Set(params.dishes.map((d) => d.trim().toLowerCase()));

  const prepDocs = await KitchenPrepLog.find({
    hallId: normHall,
    mealType: normMeal,
    scheduleDate: { $lt: params.targetDate },
  })
    .sort({ scheduleDate: -1 })
    .limit(60)
    .lean();

  if (prepDocs.length > 0) {
    // Group by scheduleDate preserving most recent order
    const byDate = new Map<string, typeof prepDocs>();
    for (const d of prepDocs) {
      if (!byDate.has(d.scheduleDate)) byDate.set(d.scheduleDate, []);
      byDate.get(d.scheduleDate)!.push(d);
    }

    let chosenDate = prepDocs[0].scheduleDate;
    for (const [dateStr, list] of byDate.entries()) {
      const hasOverlap = list.some((item) =>
        targetDishSet.has(item.dishName.trim().toLowerCase())
      );
      if (hasOverlap) {
        chosenDate = dateStr;
        break;
      }
    }

    const dayLogs = byDate.get(chosenDate) || [];
    const totalWastedKg = Number(
      dayLogs.reduce((s, d) => s + (d.plateWasteKg || 0) + (d.kitchenSurplusKg || 0), 0).toFixed(1)
    );
    const previousArrivedStudents = Math.max(
      0,
      ...dayLogs.map((d) => Number(d.actualHeadcount) || 0)
    );

    return {
      hasPreviousRecord: true,
      previousDate: chosenDate,
      previousWastageKg: totalWastedKg,
      previousArrivedStudents,
      previousDishBreakdown: dayLogs.map((d) => ({
        dishName: d.dishName,
        foodMadeKg: Number((d.foodMadeKg || 0).toFixed(1)),
        wastedKg: Number(((d.plateWasteKg || 0) + (d.kitchenSurplusKg || 0)).toFixed(1)),
      })),
    };
  }

  // Fallback check against manual WasteLog for same hall & meal
  const wasteLog = await WasteLog.findOne({
    hallId: normHall,
    mealType: normMeal.toLowerCase(),
    scheduleDate: { $lt: params.targetDate },
  })
    .sort({ scheduleDate: -1 })
    .lean();

  if (wasteLog) {
    return {
      hasPreviousRecord: true,
      previousDate: wasteLog.scheduleDate,
      previousWastageKg: Number((wasteLog.totalFoodWastedKg || 0).toFixed(1)),
      previousArrivedStudents: Number(wasteLog.peopleFed || wasteLog.headcountServed || 0),
      previousDishBreakdown: [
        {
          dishName: wasteLog.dishName || `${normMeal} Service`,
          foodMadeKg: 0,
          wastedKg: Number((wasteLog.totalFoodWastedKg || 0).toFixed(1)),
        },
      ],
    };
  }

  return {
    hasPreviousRecord: false,
    previousDate: null as string | null,
    previousWastageKg: 0,
    previousArrivedStudents: 0,
    previousDishBreakdown: [] as { dishName: string; foodMadeKg: number; wastedKg: number }[],
  };
}

export async function exportHistoryForMl() {
  await ensureMongoConnected('export ML history');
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
          : (f.dishPrepPlans || []).map((p: any) => p.dishName),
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
      recentForecasts: [...forecasts].reverse().slice(0, 60),
      storageSource: 'MONGODB' as const,
    };
  }
  throw new Error('MongoDB connection required for ML history.');
}
