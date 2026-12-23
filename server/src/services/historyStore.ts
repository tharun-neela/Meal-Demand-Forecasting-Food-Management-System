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
import { AppState } from '../models/AppState';
import { ensureMongoConnected } from '../config/requireMongo';
import {
  detectDishUnit,
  estimateKgPerUnit,
  MeasureUnit,
  normalizeMeasureUnit,
} from '../utils/dishUnits';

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

function buildHallRegex(normHall: string): RegExp {
  const blockMatch = normHall.match(/^(BH|GH)-?0*(\d+)/i);
  if (blockMatch) {
    const prefix = blockMatch[1].toUpperCase();
    const num = Number(blockMatch[2]);
    return new RegExp(`^${prefix}-?0*${num}(?:$|[-\\s])`, 'i');
  }
  return new RegExp(`^${normHall.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
}

function buildMealRegex(normMeal: MealTypeUpper): RegExp {
  if (normMeal === 'BREAKFAST') return /break/i;
  if (normMeal === 'SNACKS') return /snack/i;
  if (normMeal === 'DINNER') return /din/i;
  return /lunch/i;
}

export async function getApprovedQrScanCount(
  hallId: string,
  targetDate: string,
  mealType: string
): Promise<number> {
  await ensureMongoConnected('count QR gate scans');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  const hallRegex = buildHallRegex(normHall);
  const mealRegex = buildMealRegex(normMeal);

  const uniqueStudents = await MealAttendance.distinct('studentId', {
    attendanceDate: targetDate,
    mealType: mealRegex,
    status: 'Approved',
    $or: [{ hallId: hallRegex }, { hallName: hallRegex }],
  });
  return uniqueStudents.length;
}

function getReuseTipsKey(normHall: string, scheduleDate: string, normMeal: MealTypeUpper): string {
  return `excess_reuse_tips_${normHall.toLowerCase()}_${scheduleDate}_${normMeal.toLowerCase()}`;
}

export async function saveExcessReuseTips(
  hallId: string,
  scheduleDate: string,
  mealType: string,
  tips: {
    dishName: string;
    surplusDisplay: string;
    suggestedDish: string;
    howToUse: string;
    bestFor: 'Next Meal' | 'Staff Meal' | 'Future Menu';
    storageTip: string;
  }[]
) {
  await ensureMongoConnected('save excess food reuse tips');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  const key = getReuseTipsKey(normHall, scheduleDate, normMeal);

  await AppState.findOneAndUpdate(
    { key },
    {
      $set: {
        key,
        initialized: true,
        meta: {
          hallId: normHall,
          scheduleDate,
          mealType: normMeal,
          tips,
          updatedAt: new Date().toISOString(),
        },
      },
    },
    { upsert: true }
  );

  // Sync short reuse summary onto WasteLog so Mess Administrators can also see repurposing plans
  if (tips.length > 0) {
    const summaryText = tips
      .map((t) => `${t.dishName} → ${t.suggestedDish}`)
      .join(' | ')
      .slice(0, 400);
    await WasteLog.findOneAndUpdate(
      { wasteId: `w-${scheduleDate}-${normMeal.toLowerCase()}-${normHall.toLowerCase()}` },
      { $set: { repurposedDish: summaryText } }
    );
  }
  return tips;
}

export async function getExcessReuseTips(
  hallId: string,
  scheduleDate: string,
  mealType: string
) {
  await ensureMongoConnected('load excess food reuse tips');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  const doc = await AppState.findOne({ key: getReuseTipsKey(normHall, scheduleDate, normMeal) }).lean();
  const meta = doc?.meta as { tips?: unknown[] } | undefined;
  return Array.isArray(meta?.tips) ? meta.tips : [];
}

export async function getKitchenEntries(
  hallId: string,
  scheduleDate: string,
  mealType: string
) {
  await ensureMongoConnected('load kitchen prep logs');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);

  const [logs, forecast, qrCount, wasteDoc, reuseTips] = await Promise.all([
    KitchenPrepLog.find({
      hallId: normHall,
      scheduleDate,
      mealType: normMeal,
    })
      .sort({ createdAt: 1 })
      .lean(),
    DemandForecast.findOne({
      hallId: normHall,
      targetDate: scheduleDate,
      mealType: normMeal,
    }).lean(),
    getApprovedQrScanCount(normHall, scheduleDate, normMeal),
    WasteLog.findOne({
      wasteId: `w-${scheduleDate}-${normMeal.toLowerCase()}-${normHall.toLowerCase()}`,
    }).lean(),
    getExcessReuseTips(normHall, scheduleDate, normMeal),
  ]);

  const savedHeadcountFromLogs =
    logs.length > 0 ? Math.max(0, ...logs.map((l) => Number(l.actualHeadcount) || 0)) : 0;
  const savedHeadcount =
    savedHeadcountFromLogs ||
    (forecast?.actualGateScanHeadcount ? Number(forecast.actualGateScanHeadcount) : 0) ||
    qrCount ||
    0;

  const sumDishPlateWaste = logs.reduce((s, l) => s + (Number(l.plateWasteKg) || 0), 0);
  const totalPlateWasteKg =
    wasteDoc && Number(wasteDoc.totalFoodWastedKg) > 0
      ? Number(wasteDoc.totalFoodWastedKg)
      : Number(sumDishPlateWaste.toFixed(2));

  return {
    hallId: normHall,
    scheduleDate,
    mealType: normMeal,
    actualHeadcount: savedHeadcount,
    qrScanCount: qrCount,
    totalPlateWasteKg,
    reuseTips,
    hasSavedEntries: logs.length > 0,
    entries: logs.map((l) => {
      const unit: MeasureUnit = l.unit
        ? normalizeMeasureUnit(l.unit)
        : detectDishUnit(l.dishName).unit;
      return {
        dishName: l.dishName,
        unit,
        preparedQty: Number(l.preparedQty ?? l.foodMadeKg) || 0,
        surplusQty: Number(l.surplusQty ?? l.kitchenSurplusKg) || 0,
        shortageQty: Number(l.shortageQty ?? l.shortageKg) || 0,
        plateWasteQty: Number(l.plateWasteQty ?? l.plateWasteKg) || 0,
        servedQty: Number(l.servedQty ?? l.foodServedKg) || 0,
        consumedQty: Number(l.consumedQty ?? l.foodConsumedKg) || 0,
        foodMadeKg: Number(l.foodMadeKg) || 0,
        kitchenSurplusKg: Number(l.kitchenSurplusKg) || 0,
        shortageKg: Number(l.shortageKg) || 0,
        plateWasteKg: Number(l.plateWasteKg) || 0,
        foodServedKg: Number(l.foodServedKg) || 0,
        foodConsumedKg: Number(l.foodConsumedKg) || 0,
        actualHeadcount: Number(l.actualHeadcount) || 0,
        excessOrShortageStatus: l.excessOrShortageStatus || 'BALANCED',
      };
    }),
  };
}

export async function getSavedForecast(
  hallId: string,
  targetDate: string,
  mealType: string
) {
  await ensureMongoConnected('load saved forecast');
  const normHall = normalizeHallId(hallId);
  const normMeal = normalizeMealType(mealType);
  return DemandForecast.findOne({
    hallId: normHall,
    targetDate,
    mealType: normMeal,
  }).lean();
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
      const basePred = Number(fc.predictedBeforeMargin ?? fc.predictedHeadcount) || 0;
      fc.actualGateScanHeadcount = actual;
      if (basePred > 0 && fc.modelSource !== 'ACTUAL_ONLY' && fc.modelSource !== 'NO_DATA') {
        const forecastError = actual - basePred;
        const mapeErrorPct = Number(((Math.abs(forecastError) / actual) * 100).toFixed(2));
        fc.forecastError = forecastError;
        fc.mapeErrorPct = mapeErrorPct;
      } else {
        fc.forecastError = undefined;
        fc.mapeErrorPct = undefined;
      }
      await fc.save();
      return fc.toObject();
    }

    const [hall, pollSummary] = await Promise.all([
      getHallInfo(normHall),
      getPollSummary(normHall, params.targetDate, normMeal),
    ]);
    const created = await DemandForecast.create({
      forecastId: `fc-${params.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`,
      hallId: normHall,
      targetDate: params.targetDate,
      mealType: normMeal,
      totalRegistered: hall.registered,
      pollYesCount: pollSummary.pollYesCount,
      pollNotSureCount: pollSummary.pollNotSureCount,
      pollNoCount: pollSummary.pollNoCount,
      noResponseCount: pollSummary.noResponseCount,
      learnedShowUpRate: 0,
      pollEstimate: 0,
      dayType: 'REGULAR',
      weather: 'CLEAR',
      menuPopularityMultiplier: 0,
      predictedHeadcount: 0,
      predictedBeforeMargin: 0,
      baseUncertaintyMargin90: 0,
      closedLoopAdjustmentFactor: 0,
      uncertaintyMargin: 0,
      headcountToCookFor: 0,
      dishPrepPlans: [],
      actualGateScanHeadcount: actual,
      modelSource: 'ACTUAL_ONLY',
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
  totalPlateWasteKg?: number;
  entries: {
    dishName: string;
    unit?: MeasureUnit;
    preparedQty?: number;
    surplusQty?: number;
    shortageQty?: number;
    plateWasteQty?: number;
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
      headcountUsed = headcountUsed || Number(fc.actualGateScanHeadcount) || 0;
      prepPlans = fc.dishPrepPlans || [];
    }
    if (!headcountUsed) {
      headcountUsed = await getApprovedQrScanCount(normHall, params.scheduleDate, normMeal);
    }

    const isDrumMode = params.totalPlateWasteKg !== undefined;
    const docsToSave = [];
    let totalPlateWasteKgSum = 0;
    let totalSurplusKgSum = 0;
    for (const item of params.entries) {
      const unit: MeasureUnit = item.unit
        ? normalizeMeasureUnit(item.unit)
        : detectDishUnit(item.dishName).unit;
      const kgPerUnit = estimateKgPerUnit(item.dishName, unit);

      const preparedQty = Number(
        Math.max(0, item.preparedQty ?? item.foodMadeKg).toFixed(2)
      );
      const surplusQty = Number(
        Math.max(0, item.surplusQty ?? item.kitchenSurplusKg).toFixed(2)
      );
      const shortageQty = Number(
        Math.max(0, item.shortageQty ?? item.shortageKg).toFixed(2)
      );
      const plateWasteQty = isDrumMode
        ? 0
        : Number(Math.max(0, item.plateWasteQty ?? item.plateWasteKg).toFixed(2));
      const servedQty = Number(Math.max(0, preparedQty - surplusQty).toFixed(2));
      const consumedQty = Number(Math.max(0, servedQty - plateWasteQty).toFixed(2));

      const foodMadeKg = Number((preparedQty * kgPerUnit).toFixed(2));
      const kitchenSurplusKg = Number((surplusQty * kgPerUnit).toFixed(2));
      const shortageKg = Number((shortageQty * kgPerUnit).toFixed(2));
      const plateWasteKg = Number((plateWasteQty * kgPerUnit).toFixed(2));
      const foodServedKg = Number((servedQty * kgPerUnit).toFixed(2));
      const foodConsumedKg = Number((consumedQty * kgPerUnit).toFixed(2));

      totalPlateWasteKgSum += plateWasteKg;
      totalSurplusKgSum += kitchenSurplusKg;

      const matchedPlan = prepPlans.find(
        (p) => p.dishName.toLowerCase() === item.dishName.toLowerCase()
      );
      const predictedNeededQty =
        matchedPlan?.predictedQty && matchedPlan.predictedQty > 0
          ? matchedPlan.predictedQty
          : matchedPlan?.predictedFoodKg && matchedPlan.predictedFoodKg > 0 && unit !== 'pcs'
          ? matchedPlan.predictedFoodKg
          : undefined;
      const predictedNeededKg =
        matchedPlan?.predictedFoodKg && matchedPlan.predictedFoodKg > 0
          ? matchedPlan.predictedFoodKg
          : undefined;

      let status: 'EXCESS' | 'SHORTAGE' | 'BALANCED' = 'BALANCED';
      if (
        shortageQty > 0 ||
        (predictedNeededQty !== undefined &&
          preparedQty - predictedNeededQty < -Math.max(2, predictedNeededQty * 0.08))
      ) {
        status = 'SHORTAGE';
      } else if (
        surplusQty > Math.max(2, preparedQty * 0.05) ||
        (predictedNeededQty !== undefined &&
          preparedQty - predictedNeededQty > Math.max(2, predictedNeededQty * 0.08))
      ) {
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
            unit,
            preparedQty,
            surplusQty,
            shortageQty,
            plateWasteQty,
            servedQty,
            consumedQty,
            predictedNeededQty,
            foodMadeKg,
            kitchenSurplusKg,
            shortageKg,
            plateWasteKg,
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

    const drumPlateWasteKg = isDrumMode
      ? Number(Math.max(0, Number(params.totalPlateWasteKg) || 0).toFixed(2))
      : Number(totalPlateWasteKgSum.toFixed(2));

    // Aggregate into WasteLog cleanly using kg-equivalent so pcs don't distort Admin kg totals
    await WasteLog.findOneAndUpdate(
      { wasteId: `w-${params.scheduleDate}-${normMeal.toLowerCase()}-${normHall.toLowerCase()}` },
      {
        $set: {
          hallId: normHall,
          scheduleDate: params.scheduleDate,
          mealType: normMeal.toLowerCase(),
          totalFoodWastedKg: drumPlateWasteKg,
          extraFoodPreparedKg: Number(totalSurplusKgSum.toFixed(2)),
          headcountServed: headcountUsed,
          costPerKgInr: 75,
          financialLossInr: Number((drumPlateWasteKg * 75).toFixed(2)),
          mitigationNotes: isDrumMode
            ? 'Synced from Kitchen Prep Entry Portal (Drum Plate Waste)'
            : 'Synced from Kitchen Prep Entry Portal',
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
  pollNotSureCount: number;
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
  modelSource: 'LLM_BOT' | 'PYTHON_ML' | 'FALLBACK_LOCAL' | 'NO_DATA' | 'ACTUAL_ONLY';
}) {
  const normHall = normalizeHallId(forecastPayload.hallId);
  const normMeal = normalizeMealType(forecastPayload.mealType);
  const forecastId = `fc-${forecastPayload.targetDate}-${normHall.toLowerCase()}-${normMeal.toLowerCase()}`;

  await ensureMongoConnected('save generated forecast');
  const existing = await DemandForecast.findOne({ forecastId }).lean();
  const updateFields: Record<string, unknown> = {
    ...forecastPayload,
    hallId: normHall,
    mealType: normMeal,
    forecastId,
  };

  if (existing && Number(existing.actualGateScanHeadcount) > 0) {
    const actual = Number(existing.actualGateScanHeadcount);
    const basePred = Number(forecastPayload.predictedBeforeMargin) || 0;
    if (
      basePred > 0 &&
      forecastPayload.modelSource !== 'NO_DATA' &&
      forecastPayload.modelSource !== 'ACTUAL_ONLY'
    ) {
      const forecastError = actual - basePred;
      updateFields.forecastError = forecastError;
      updateFields.mapeErrorPct = Number(((Math.abs(forecastError) / actual) * 100).toFixed(2));
    } else {
      updateFields.forecastError = undefined;
      updateFields.mapeErrorPct = undefined;
    }
  }

  const saved = await DemandForecast.findOneAndUpdate(
    { forecastId },
    { $set: updateFields },
    { upsert: true, new: true }
  ).lean();
  return saved;
}

export interface DishHistoricalStats {
  dishName: string;
  unit: MeasureUnit;
  comboNote?: string;
  sampleCount: number;
  avgFoodServedPerHeadKg: number;
  avgFoodConsumedPerHeadKg: number;
  avgServedPerHeadQty: number;
  avgConsumedPerHeadQty: number;
  avgPlateWastePct: number;
  totalMadeKg: number;
  totalSurplusKg: number;
  totalShortageKg: number;
  totalPlateWasteKg: number;
  totalServedKg: number;
  tasteSignal: 'LIKED' | 'NEUTRAL' | 'DISLIKED' | 'NO_DATA';
  portionCheck: 'ABOVE_NORMAL' | 'BELOW_NORMAL' | 'NORMAL' | 'NO_DATA';
  closedLoopAdjustmentFactor: number;
  safetyBufferRatio: number;
}

export interface PreviousDishContextItem {
  dishName: string;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  shortageKg: number;
  plateWasteKg: number;
  foodServedKg: number;
  foodConsumedKg: number;
  wastedKg: number;
  servedPerHeadKg: number;
}

export interface RecentMealContextItem {
  date: string;
  arrivedStudents: number;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  shortageKg: number;
  plateWasteKg: number;
  foodServedKg: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computePercentile90(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.9 * sorted.length) - 1));
  return Math.max(0, Math.round(sorted[idx]));
}

export async function getPreviousMenuContext(params: {
  hallId: string;
  mealType: string;
  targetDate: string;
  dishes: string[];
  dishUnits?: Record<string, MeasureUnit>;
}) {
  await ensureMongoConnected('load previous wastage and attendance context');
  const normHall = normalizeHallId(params.hallId);
  const normMeal = normalizeMealType(params.mealType);
  const targetDishSet = new Set(params.dishes.map((d) => d.trim().toLowerCase()));

  const [prepDocs, forecastDocs, wasteFallbackDoc] = await Promise.all([
    KitchenPrepLog.find({
      hallId: normHall,
      mealType: normMeal,
      scheduleDate: { $lt: params.targetDate },
    })
      .sort({ scheduleDate: -1 })
      .limit(120)
      .lean(),
    DemandForecast.find({
      hallId: normHall,
      mealType: normMeal,
      targetDate: { $lt: params.targetDate },
      actualGateScanHeadcount: { $gt: 0 },
    })
      .sort({ targetDate: -1 })
      .limit(30)
      .lean(),
    WasteLog.findOne({
      hallId: normHall,
      mealType: normMeal.toLowerCase(),
      scheduleDate: { $lt: params.targetDate },
    })
      .sort({ scheduleDate: -1 })
      .lean(),
  ]);

  // 1. Learned show-up rate strictly from real past same-(hallId, mealType) rows with poll votes
  let sumYes = 0;
  let sumActualForYes = 0;
  let showUpSampleCount = 0;
  const predictionResiduals: number[] = [];

  for (const fc of forecastDocs) {
    const actual = Number(fc.actualGateScanHeadcount) || 0;
    const yes = Number(fc.pollYesCount) || 0;
    const notSure = Number(fc.pollNotSureCount) || 0;
    const no = Number(fc.pollNoCount) || 0;
    const totalVoted = yes + notSure + no;

    if (actual > 0 && yes > 0 && totalVoted > 0) {
      const ratio = actual / yes;
      // Ignore extreme low-poll outliers where poll wasn't meaningfully answered
      if (ratio > 0 && ratio <= 1.5) {
        sumYes += yes;
        sumActualForYes += actual;
        showUpSampleCount += 1;
      }
    }

    const basePred = Number(fc.predictedBeforeMargin ?? fc.predictedHeadcount) || 0;
    if (
      actual > 0 &&
      basePred > 0 &&
      fc.modelSource !== 'ACTUAL_ONLY' &&
      fc.modelSource !== 'NO_DATA'
    ) {
      predictionResiduals.push(actual - basePred);
    }
  }

  const learnedShowUpRate =
    sumYes > 0 ? Number(clamp(sumActualForYes / sumYes, 0, 1.5).toFixed(3)) : 0;
  const baseUncertaintyMargin90 = computePercentile90(predictionResiduals);

  // Build average arrived students from up to last 6 distinct dates (forecasts + prep logs)
  const arrivedByDate = new Map<string, number>();
  for (const fc of forecastDocs) {
    const act = Number(fc.actualGateScanHeadcount) || 0;
    if (act > 0 && !arrivedByDate.has(fc.targetDate)) {
      arrivedByDate.set(fc.targetDate, act);
    }
  }
  for (const doc of prepDocs) {
    const act = Number(doc.actualHeadcount) || 0;
    if (act > 0 && !arrivedByDate.has(doc.scheduleDate)) {
      arrivedByDate.set(doc.scheduleDate, act);
    }
  }
  const recentArrivals = Array.from(arrivedByDate.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 6)
    .map(([, v]) => v);
  const avgArrivedStudents =
    recentArrivals.length > 0
      ? Math.round(recentArrivals.reduce((s, v) => s + v, 0) / recentArrivals.length)
      : 0;

  // 2. Per-dish 5-6 meal rolling stats strictly from same-(hallId, mealType) KitchenPrepLog
  const dishHistoryStats: DishHistoricalStats[] = params.dishes.map((dishName) => {
    const key = dishName.trim().toLowerCase();
    const detected = detectDishUnit(dishName);
    const overrideRaw = params.dishUnits?.[dishName] ?? params.dishUnits?.[key];
    const targetUnit: MeasureUnit = overrideRaw ? normalizeMeasureUnit(overrideRaw) : detected.unit;

    const matching = prepDocs
      .filter((d) => d.dishName.trim().toLowerCase() === key)
      .slice(0, 6);

    if (matching.length === 0) {
      return {
        dishName,
        unit: targetUnit,
        ...(detected.comboNote ? { comboNote: detected.comboNote } : {}),
        sampleCount: 0,
        avgFoodServedPerHeadKg: 0,
        avgFoodConsumedPerHeadKg: 0,
        avgServedPerHeadQty: 0,
        avgConsumedPerHeadQty: 0,
        avgPlateWastePct: 0,
        totalMadeKg: 0,
        totalSurplusKg: 0,
        totalShortageKg: 0,
        totalPlateWasteKg: 0,
        totalServedKg: 0,
        tasteSignal: 'NO_DATA',
        portionCheck: 'NO_DATA',
        closedLoopAdjustmentFactor: 0,
        safetyBufferRatio: 0,
      };
    }

    let totalMadeKg = 0;
    let totalSurplusKg = 0;
    let totalShortageKg = 0;
    let totalPlateWasteKg = 0;
    let totalServedKg = 0;
    let shortageEvents = 0;
    const servedPerHeadSeries: number[] = [];
    const consumedPerHeadSeries: number[] = [];
    const servedPerHeadQtySeries: number[] = [];
    const consumedPerHeadQtySeries: number[] = [];

    for (const row of matching) {
      const made = Math.max(0, Number(row.foodMadeKg) || 0);
      const surplus = Math.max(0, Number(row.kitchenSurplusKg) || 0);
      const shortage = Math.max(0, Number(row.shortageKg) || 0);
      const plateWaste = Math.max(0, Number(row.plateWasteKg) || 0);
      const served =
        row.foodServedKg !== undefined ? Math.max(0, Number(row.foodServedKg) || 0) : Math.max(0, made - surplus);
      const consumed =
        row.foodConsumedKg !== undefined
          ? Math.max(0, Number(row.foodConsumedKg) || 0)
          : Math.max(0, served - plateWaste);
      const actual = Number(row.actualHeadcount) || 0;

      const rowUnit: MeasureUnit = row.unit
        ? normalizeMeasureUnit(row.unit)
        : detectDishUnit(row.dishName).unit;

      totalMadeKg += made;
      totalSurplusKg += surplus;
      totalShortageKg += shortage;
      totalPlateWasteKg += plateWaste;
      totalServedKg += served;
      if (shortage > 0 || row.excessOrShortageStatus === 'SHORTAGE') shortageEvents += 1;

      if (actual > 0 && served > 0) {
        servedPerHeadSeries.push(served / actual);
        consumedPerHeadSeries.push(consumed / actual);
        if (rowUnit === targetUnit) {
          const rowServedQty =
            row.servedQty !== undefined
              ? Math.max(0, Number(row.servedQty) || 0)
              : row.preparedQty !== undefined
              ? Math.max(0, (Number(row.preparedQty) || 0) - (Number(row.surplusQty) || 0))
              : served;
          const rowConsumedQty =
            row.consumedQty !== undefined
              ? Math.max(0, Number(row.consumedQty) || 0)
              : Math.max(0, rowServedQty - (Number(row.plateWasteQty ?? plateWaste) || 0));
          servedPerHeadQtySeries.push(rowServedQty / actual);
          consumedPerHeadQtySeries.push(rowConsumedQty / actual);
        }
      }
    }

    const avgFoodServedPerHeadKg =
      servedPerHeadSeries.length > 0
        ? Number((servedPerHeadSeries.reduce((s, v) => s + v, 0) / servedPerHeadSeries.length).toFixed(4))
        : 0;
    const avgFoodConsumedPerHeadKg =
      consumedPerHeadSeries.length > 0
        ? Number(
            (consumedPerHeadSeries.reduce((s, v) => s + v, 0) / consumedPerHeadSeries.length).toFixed(4)
          )
        : 0;
    const avgServedPerHeadQty =
      servedPerHeadQtySeries.length > 0
        ? Number(
            (servedPerHeadQtySeries.reduce((s, v) => s + v, 0) / servedPerHeadQtySeries.length).toFixed(4)
          )
        : 0;
    const avgConsumedPerHeadQty =
      consumedPerHeadQtySeries.length > 0
        ? Number(
            (
              consumedPerHeadQtySeries.reduce((s, v) => s + v, 0) /
              consumedPerHeadQtySeries.length
            ).toFixed(4)
          )
        : 0;
    const avgPlateWastePct =
      totalServedKg > 0 ? Number(clamp((totalPlateWasteKg / totalServedKg) * 100, 0, 100).toFixed(1)) : 0;

    let tasteSignal: DishHistoricalStats['tasteSignal'] = 'NO_DATA';
    if (totalPlateWasteKg > 0 && totalServedKg > 0) {
      if (avgPlateWastePct < 8) tasteSignal = 'LIKED';
      else if (avgPlateWastePct > 15) tasteSignal = 'DISLIKED';
      else tasteSignal = 'NEUTRAL';
    } else if (totalMadeKg > 0) {
      // Single-drum plate waste mode: infer signal honestly from shortage vs surplus
      if (shortageEvents > 0) tasteSignal = 'LIKED';
      else if (totalSurplusKg > totalMadeKg * 0.12) tasteSignal = 'DISLIKED';
    }

    let portionCheck: DishHistoricalStats['portionCheck'] = 'NO_DATA';
    if (servedPerHeadSeries.length >= 2 && avgFoodServedPerHeadKg > 0) {
      const latestServed = servedPerHeadSeries[0];
      if (latestServed > avgFoodServedPerHeadKg * 1.12) portionCheck = 'ABOVE_NORMAL';
      else if (latestServed < avgFoodServedPerHeadKg * 0.88) portionCheck = 'BELOW_NORMAL';
      else portionCheck = 'NORMAL';
    }

    const excessRatio = totalMadeKg > 0 ? totalSurplusKg / totalMadeKg : 0;
    const shortageRatio = totalMadeKg > 0 ? totalShortageKg / totalMadeKg : 0;
    const wasteRatio = totalServedKg > 0 ? totalPlateWasteKg / totalServedKg : 0;
    const closedLoopAdjustmentFactor =
      totalMadeKg > 0
        ? Number(
            clamp(
              1 + shortageRatio * 0.6 - excessRatio * 0.5 - Math.max(0, wasteRatio - 0.08) * 0.4,
              0.85,
              1.15
            ).toFixed(3)
          )
        : 0;

    let safetyBufferRatio = 0;
    if (servedPerHeadSeries.length >= 2 && avgFoodServedPerHeadKg > 0) {
      const mean = avgFoodServedPerHeadKg;
      const variance =
        servedPerHeadSeries.reduce((s, v) => s + (v - mean) ** 2, 0) / servedPerHeadSeries.length;
      const cv = Math.sqrt(variance) / mean;
      const shortageFreq = shortageEvents / matching.length;
      safetyBufferRatio = Number(clamp(1 + Math.min(0.12, cv * 0.5) + shortageFreq * 0.05, 1.0, 1.15).toFixed(3));
    } else if (matching.length === 1 && shortageEvents > 0) {
      safetyBufferRatio = 1.05;
    } else if (matching.length >= 1) {
      safetyBufferRatio = 1.0;
    }

    return {
      dishName,
      unit: targetUnit,
      ...(detected.comboNote ? { comboNote: detected.comboNote } : {}),
      sampleCount: matching.length,
      avgFoodServedPerHeadKg,
      avgFoodConsumedPerHeadKg,
      avgServedPerHeadQty,
      avgConsumedPerHeadQty,
      avgPlateWastePct,
      totalMadeKg: Number(totalMadeKg.toFixed(1)),
      totalSurplusKg: Number(totalSurplusKg.toFixed(1)),
      totalShortageKg: Number(totalShortageKg.toFixed(1)),
      totalPlateWasteKg: Number(totalPlateWasteKg.toFixed(1)),
      totalServedKg: Number(totalServedKg.toFixed(1)),
      tasteSignal,
      portionCheck,
      closedLoopAdjustmentFactor,
      safetyBufferRatio,
    };
  });

  const activeAdjustments = dishHistoryStats
    .map((d) => d.closedLoopAdjustmentFactor)
    .filter((f) => f > 0);
  const closedLoopAdjustmentFactor =
    activeAdjustments.length > 0
      ? Number((activeAdjustments.reduce((s, v) => s + v, 0) / activeAdjustments.length).toFixed(3))
      : 0;

  // 3. Menu popularity multiplier strictly from same-(hallId, mealType) attendance vs overlapping dish dates
  let menuPopularityMultiplier = 0;
  if (prepDocs.length > 0) {
    const byDate = new Map<string, typeof prepDocs>();
    for (const d of prepDocs) {
      if (!byDate.has(d.scheduleDate)) byDate.set(d.scheduleDate, []);
      byDate.get(d.scheduleDate)!.push(d);
    }

    const overallArrivals: number[] = [];
    const matchingMenuArrivals: number[] = [];
    for (const list of byDate.values()) {
      const head = Math.max(0, ...list.map((x) => Number(x.actualHeadcount) || 0));
      if (head <= 0) continue;
      overallArrivals.push(head);
      if (list.some((item) => targetDishSet.has(item.dishName.trim().toLowerCase()))) {
        matchingMenuArrivals.push(head);
      }
    }
    if (overallArrivals.length >= 2 && matchingMenuArrivals.length >= 1) {
      const overallMean = overallArrivals.reduce((s, v) => s + v, 0) / overallArrivals.length;
      const matchingMean =
        matchingMenuArrivals.reduce((s, v) => s + v, 0) / matchingMenuArrivals.length;
      if (overallMean > 0) {
        menuPopularityMultiplier = Number(clamp(matchingMean / overallMean, 0.8, 1.2).toFixed(3));
      }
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
    const previousPlateWasteKg = Number(
      dayLogs.reduce((s, d) => s + (d.plateWasteKg || 0), 0).toFixed(1)
    );
    const previousSurplusKg = Number(
      dayLogs.reduce((s, d) => s + (d.kitchenSurplusKg || 0), 0).toFixed(1)
    );
    const previousShortageKg = Number(
      dayLogs.reduce((s, d) => s + (d.shortageKg || 0), 0).toFixed(1)
    );
    const previousFoodMadeKg = Number(
      dayLogs.reduce((s, d) => s + (d.foodMadeKg || 0), 0).toFixed(1)
    );
    const totalWastedKg = Number((previousPlateWasteKg + previousSurplusKg).toFixed(1));
    const previousArrivedStudents = Math.max(
      0,
      ...dayLogs.map((d) => Number(d.actualHeadcount) || 0)
    );

    const recentMeals: RecentMealContextItem[] = Array.from(byDate.entries())
      .slice(0, 6)
      .map(([date, list]) => {
        const foodMade = list.reduce((s, x) => s + (x.foodMadeKg || 0), 0);
        const surplus = list.reduce((s, x) => s + (x.kitchenSurplusKg || 0), 0);
        const shortage = list.reduce((s, x) => s + (x.shortageKg || 0), 0);
        const plateWaste = list.reduce((s, x) => s + (x.plateWasteKg || 0), 0);
        const served = list.reduce(
          (s, x) =>
            s +
            (x.foodServedKg !== undefined
              ? x.foodServedKg || 0
              : Math.max(0, (x.foodMadeKg || 0) - (x.kitchenSurplusKg || 0))),
          0
        );
        return {
          date,
          arrivedStudents: Math.max(0, ...list.map((x) => Number(x.actualHeadcount) || 0)),
          foodMadeKg: Number(foodMade.toFixed(1)),
          kitchenSurplusKg: Number(surplus.toFixed(1)),
          shortageKg: Number(shortage.toFixed(1)),
          plateWasteKg: Number(plateWaste.toFixed(1)),
          foodServedKg: Number(served.toFixed(1)),
        };
      });

    const previousDishBreakdown: PreviousDishContextItem[] = dayLogs.map((d) => {
      const made = Number((d.foodMadeKg || 0).toFixed(1));
      const surplus = Number((d.kitchenSurplusKg || 0).toFixed(1));
      const shortage = Number((d.shortageKg || 0).toFixed(1));
      const plateWaste = Number((d.plateWasteKg || 0).toFixed(1));
      const served = Number(
        (d.foodServedKg !== undefined ? d.foodServedKg || 0 : Math.max(0, made - surplus)).toFixed(1)
      );
      const consumed = Number(
        (d.foodConsumedKg !== undefined
          ? d.foodConsumedKg || 0
          : Math.max(0, served - plateWaste)
        ).toFixed(1)
      );
      return {
        dishName: d.dishName,
        foodMadeKg: made,
        kitchenSurplusKg: surplus,
        shortageKg: shortage,
        plateWasteKg: plateWaste,
        foodServedKg: served,
        foodConsumedKg: consumed,
        wastedKg: Number((plateWaste + surplus).toFixed(1)),
        servedPerHeadKg:
          previousArrivedStudents > 0 ? Number((served / previousArrivedStudents).toFixed(4)) : 0,
      };
    });

    return {
      hasPreviousRecord: true,
      previousDate: chosenDate,
      previousWastageKg: totalWastedKg,
      previousPlateWasteKg,
      previousSurplusKg,
      previousShortageKg,
      previousFoodMadeKg,
      previousArrivedStudents,
      previousDishBreakdown,
      recentMeals,
      dishHistoryStats,
      learnedShowUpRate,
      showUpSampleCount,
      avgArrivedStudents,
      baseUncertaintyMargin90,
      closedLoopAdjustmentFactor,
      menuPopularityMultiplier,
    };
  }

  // Fallback check against manual WasteLog for same hall & meal (include BOTH plate waste AND surplus)
  if (wasteFallbackDoc) {
    const plate = Number((wasteFallbackDoc.totalFoodWastedKg || 0).toFixed(1));
    const surplus = Number((wasteFallbackDoc.extraFoodPreparedKg || 0).toFixed(1));
    const combined = Number((plate + surplus).toFixed(1));
    const arrived = Number(wasteFallbackDoc.peopleFed || wasteFallbackDoc.headcountServed || 0);
    return {
      hasPreviousRecord: true,
      previousDate: wasteFallbackDoc.scheduleDate,
      previousWastageKg: combined,
      previousPlateWasteKg: plate,
      previousSurplusKg: surplus,
      previousShortageKg: 0,
      previousFoodMadeKg: 0,
      previousArrivedStudents: arrived,
      previousDishBreakdown: [
        {
          dishName: wasteFallbackDoc.dishName || `${normMeal} Service`,
          foodMadeKg: 0,
          kitchenSurplusKg: surplus,
          shortageKg: 0,
          plateWasteKg: plate,
          foodServedKg: 0,
          foodConsumedKg: 0,
          wastedKg: combined,
          servedPerHeadKg: 0,
        },
      ] as PreviousDishContextItem[],
      recentMeals: [
        {
          date: wasteFallbackDoc.scheduleDate,
          arrivedStudents: arrived,
          foodMadeKg: 0,
          kitchenSurplusKg: surplus,
          shortageKg: 0,
          plateWasteKg: plate,
          foodServedKg: 0,
        },
      ] as RecentMealContextItem[],
      dishHistoryStats,
      learnedShowUpRate,
      showUpSampleCount,
      avgArrivedStudents,
      baseUncertaintyMargin90,
      closedLoopAdjustmentFactor,
      menuPopularityMultiplier,
    };
  }

  return {
    hasPreviousRecord: false,
    previousDate: null as string | null,
    previousWastageKg: 0,
    previousPlateWasteKg: 0,
    previousSurplusKg: 0,
    previousShortageKg: 0,
    previousFoodMadeKg: 0,
    previousArrivedStudents: 0,
    previousDishBreakdown: [] as PreviousDishContextItem[],
    recentMeals: [] as RecentMealContextItem[],
    dishHistoryStats,
    learnedShowUpRate,
    showUpSampleCount,
    avgArrivedStudents,
    baseUncertaintyMargin90,
    closedLoopAdjustmentFactor,
    menuPopularityMultiplier,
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

    const mealHistory = forecasts
      .filter((f) => f.modelSource !== 'ACTUAL_ONLY' && f.modelSource !== 'NO_DATA')
      .map((f) => ({
        hallId: f.hallId,
        scheduleDate: f.targetDate,
        mealType: normalizeMealType(f.mealType),
        dayType: (f.dayType || 'REGULAR') as DayType,
        weather: (f.weather || 'CLEAR') as WeatherType,
        registeredStudents: Math.max(0, f.totalRegistered || 0),
        pollYesCount: f.pollYesCount || 0,
        pollNotSureCount: f.pollNotSureCount || 0,
        pollNoCount: f.pollNoCount || 0,
        noResponseCount:
          f.noResponseCount ??
          Math.max(
            0,
            (f.totalRegistered || 0) -
              (f.pollYesCount || 0) -
              (f.pollNotSureCount || 0) -
              (f.pollNoCount || 0)
          ),
        actualGateScanHeadcount: f.actualGateScanHeadcount || 0,
        predictedHeadcount: f.predictedBeforeMargin ?? f.predictedHeadcount,
        forecastError: f.forecastError ?? (f.actualGateScanHeadcount && (f.predictedBeforeMargin ?? f.predictedHeadcount) > 0 ? f.actualGateScanHeadcount - (f.predictedBeforeMargin ?? f.predictedHeadcount) : 0),
        mapeErrorPct: f.mapeErrorPct ?? 0,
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
        actualHeadcount: Math.max(0, k.actualHeadcount || 0),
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
