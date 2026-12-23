import { Request, Response } from 'express';
import { resolveCalendarContextForMl, resolveDayTypeForMl } from '../services/calendarStore';
import { saveStudentAttendanceScan } from '../services/attendanceStore';
import { realtimeBus } from '../services/realtimeBus';
import {
  exportHistoryForMl,
  getApprovedQrScanCount,
  getExcessReuseTips,
  getHallInfo,
  getKitchenEntries,
  getPollSummary as fetchPollSummary,
  getPreviousMenuContext,
  getSavedForecast,
  getStudentPollsForStudent,
  normalizeHallId,
  normalizeMealType,
  recordGateScanHeadcount,
  saveExcessReuseTips,
  saveGeneratedForecast,
  saveKitchenEntries,
  upsertStudentPoll,
} from '../services/historyStore';
import {
  generateExcessFoodReuseTips,
  getNvidiaApiKey,
  predictCookingPlanWithLlm,
} from '../services/llmForecastService';
import { DayType } from '../models/DemandForecast';
import {
  detectDishUnit,
  estimateKgPerUnit,
  MeasureUnit,
  normalizeMeasureUnit,
} from '../utils/dishUnits';

const DEFAULT_DISHES_BY_MEAL: Record<string, string[]> = {
  BREAKFAST: ['Aloo Prantha', 'Idli with Sambhar', 'Poha'],
  LUNCH: ['Dal Makhani', 'Jeera Rice', 'Roti', 'Boondi Raita'],
  SNACKS: ['Samosa', 'Masala Chai'],
  DINNER: ['Paneer Butter Masala', 'Yellow Moong Dal', 'Roti', 'Gulab Jamun'],
};

export const getMlHealth = async (_req: Request, res: Response) => {
  const hasKey = Boolean(getNvidiaApiKey());
  return res.json({
    success: true,
    online: true,
    modelTrained: hasKey,
    provider: hasKey ? 'NVIDIA LLM' : 'Proportional Calculator',
  });
};

export const postStudentPoll = async (req: Request, res: Response) => {
  try {
    const { studentId, hallId = 'BH-01-M-1', targetDate, mealType, choice } = req.body;
    if (!studentId || !targetDate || !mealType || !['YES', 'NOT_SURE', 'NO'].includes(choice)) {
      return res.status(400).json({
        success: false,
        message: 'studentId, targetDate, mealType, and choice (YES|NOT_SURE|NO) are required.',
      });
    }
    const saved = await upsertStudentPoll({
      studentId: String(studentId),
      hallId: String(hallId),
      targetDate: String(targetDate),
      mealType: String(mealType),
      choice,
    });
    const summary = await fetchPollSummary(hallId, targetDate, mealType);
    realtimeBus.broadcast('polls', 'created', { hallId: String(hallId), targetDate: String(targetDate) });
    return res.status(200).json({ success: true, vote: saved, summary });
  } catch (err: unknown) {
    const typedErr = err as Error & { statusCode?: number; existingVote?: unknown };
    if (typedErr?.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: typedErr.message,
        vote: typedErr.existingVote,
      });
    }
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to save student poll',
    });
  }
};

export const getPollSummary = async (req: Request, res: Response) => {
  try {
    const hallId = String(req.query.hallId || 'BH-01-M-1');
    const targetDate = String(
      req.query.targetDate || new Date().toISOString().split('T')[0]
    );
    const mealType = String(req.query.mealType || 'LUNCH');
    const studentId = req.query.studentId ? String(req.query.studentId) : undefined;

    const summary = await fetchPollSummary(hallId, targetDate, mealType);
    let myVotes: Record<string, 'YES' | 'NOT_SURE' | 'NO'> = {};
    if (studentId) {
      const votes = await getStudentPollsForStudent(studentId, hallId, targetDate);
      for (const v of votes) {
        myVotes[v.mealType] = v.choice as 'YES' | 'NOT_SURE' | 'NO';
      }
    }
    return res.status(200).json({ success: true, data: summary, myVotes });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to get poll summary',
    });
  }
};

export const postAttendanceScan = async (req: Request, res: Response) => {
  try {
    const {
      hallId = 'BH-01-M-1',
      targetDate,
      mealType = 'LUNCH',
      actualGateScanHeadcount,
      studentId,
      studentName,
      hallName,
      mealName,
      mealPlan,
      dateKey: scanDateKey,
      timestamp,
      qrPayload,
      status,
    } = req.body;

    if (qrPayload || mealName) {
      const resolvedScanDate =
        typeof scanDateKey === 'string' && scanDateKey.trim()
          ? scanDateKey.trim().slice(0, 10)
          : String(targetDate || new Date().toISOString().split('T')[0]);
      const scanDayType = await resolveDayTypeForMl(resolvedScanDate, String(hallId || ''));
      const savedScan = await saveStudentAttendanceScan({
        studentId: String(studentId || '12204918'),
        studentName: studentName ? String(studentName) : undefined,
        hallId: String(hallId || 'bh-01'),
        hallName: hallName ? String(hallName) : undefined,
        mealName: String(mealName || mealType || 'Lunch'),
        mealType: String(mealType || mealName || 'LUNCH'),
        mealPlan: mealPlan ? String(mealPlan) : undefined,
        dateKey: resolvedScanDate,
        timestamp: timestamp ? String(timestamp) : undefined,
        qrPayload: qrPayload ? String(qrPayload) : undefined,
        status: (status as 'Approved' | 'Not Approved' | 'Fraud') || 'Approved',
        dayType: scanDayType,
      });
      realtimeBus.broadcast('attendance', 'created', {
        hallId: savedScan.hallId,
        studentId: savedScan.studentId,
      });
      if (actualGateScanHeadcount === undefined) {
        return res.status(201).json({
          success: true,
          message: 'Student meal scan saved to MongoDB.',
          data: savedScan,
        });
      }
    }

    const dateKey = String(targetDate || new Date().toISOString().split('T')[0]);
    const headcount = Number(actualGateScanHeadcount);

    if (!headcount || headcount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid positive actualGateScanHeadcount is required.',
      });
    }

    const updatedForecast = await recordGateScanHeadcount({
      hallId: String(hallId),
      targetDate: dateKey,
      mealType: String(mealType),
      actualGateScanHeadcount: headcount,
      studentId: studentId ? String(studentId) : undefined,
    });
    realtimeBus.broadcast('attendance', 'updated', { hallId: String(hallId) });
    realtimeBus.broadcast('forecasts', 'updated', { hallId: String(hallId) });

    return res.status(200).json({
      success: true,
      message: 'Gate scan headcount recorded.',
      data: updatedForecast,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to record attendance scan',
    });
  }
};

export const getKitchenEntry = async (req: Request, res: Response) => {
  try {
    const hallId = String(req.query.hallId || 'BH-01-M-1');
    const scheduleDate = String(
      req.query.scheduleDate || new Date().toISOString().split('T')[0]
    ).slice(0, 10);
    const mealType = String(req.query.mealType || 'LUNCH');
    const data = await getKitchenEntries(hallId, scheduleDate, mealType);
    return res.status(200).json({ success: true, data });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to load kitchen entries',
    });
  }
};

export const getKitchenReuseTips = async (req: Request, res: Response) => {
  try {
    const hallId = String(req.query.hallId || 'BH-01-M-1');
    const scheduleDate = String(
      req.query.scheduleDate || new Date().toISOString().split('T')[0]
    ).slice(0, 10);
    const mealType = String(req.query.mealType || 'LUNCH');
    const tips = await getExcessReuseTips(hallId, scheduleDate, mealType);
    return res.status(200).json({ success: true, data: tips });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to load reuse suggestions',
    });
  }
};

export const postKitchenReuseTips = async (req: Request, res: Response) => {
  try {
    const { hallId = 'BH-01-M-1', scheduleDate, mealType = 'LUNCH', excessItems } = req.body;
    const normHall = normalizeHallId(String(hallId));
    const normMeal = normalizeMealType(String(mealType));
    const dateKey = String(scheduleDate || new Date().toISOString().split('T')[0]).slice(0, 10);

    const parsedItems = Array.isArray(excessItems)
      ? excessItems
          .map((item: any) => {
            const dishName = String(item.dishName || '').trim();
            const unit = item.unit
              ? normalizeMeasureUnit(item.unit)
              : detectDishUnit(dishName).unit;
            const surplusQty = Math.max(0, Number(item.surplusQty ?? item.kitchenSurplusKg) || 0);
            return { dishName, unit, surplusQty };
          })
          .filter((i) => i.dishName && i.surplusQty > 0)
      : [];

    if (parsedItems.length === 0) {
      return res.status(200).json({ success: true, data: [] });
    }

    const hallInfo = await getHallInfo(normHall);
    const generated = await generateExcessFoodReuseTips({
      hallName: hallInfo.name,
      mealType: normMeal,
      scheduleDate: dateKey,
      excessItems: parsedItems,
    });
    const saved = await saveExcessReuseTips(normHall, dateKey, normMeal, generated);
    return res.status(200).json({ success: true, data: saved });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to generate reuse suggestions',
    });
  }
};

export const postKitchenEntry = async (req: Request, res: Response) => {
  try {
    const {
      hallId = 'BH-01-M-1',
      scheduleDate,
      mealType = 'LUNCH',
      actualHeadcount,
      totalPlateWasteKg,
      entries,
    } = req.body;

    const dateKey = String(scheduleDate || new Date().toISOString().split('T')[0]);
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'entries array with per-dish wastage metrics is required.',
      });
    }

    const parsedEntries = entries.map((e: any) => {
      const dishName = String(e.dishName || 'Meal Item');
      const unit: MeasureUnit = e.unit
        ? normalizeMeasureUnit(e.unit)
        : detectDishUnit(dishName).unit;
      const preparedQty = Math.max(0, Number(e.preparedQty ?? e.foodMadeKg) || 0);
      const surplusQty = Math.max(0, Number(e.surplusQty ?? e.kitchenSurplusKg) || 0);
      const shortageQty = Math.max(0, Number(e.shortageQty ?? e.shortageKg) || 0);
      const plateWasteQty = Math.max(0, Number(e.plateWasteQty ?? e.plateWasteKg) || 0);
      const kgPerUnit = estimateKgPerUnit(dishName, unit);
      return {
        dishName,
        unit,
        preparedQty,
        surplusQty,
        shortageQty,
        plateWasteQty,
        foodMadeKg: Number((preparedQty * kgPerUnit).toFixed(2)),
        kitchenSurplusKg: Number((surplusQty * kgPerUnit).toFixed(2)),
        shortageKg: Number((shortageQty * kgPerUnit).toFixed(2)),
        plateWasteKg: Number((plateWasteQty * kgPerUnit).toFixed(2)),
        dishRating: e.dishRating ? Number(e.dishRating) : undefined,
      };
    });

    const parsedHeadcount =
      actualHeadcount !== undefined && actualHeadcount !== null && Number(actualHeadcount) > 0
        ? Math.round(Number(actualHeadcount))
        : undefined;

    const parsedTotalPlateWasteKg =
      totalPlateWasteKg !== undefined && totalPlateWasteKg !== null
        ? Math.max(0, Number(totalPlateWasteKg) || 0)
        : undefined;

    const savedLogs = await saveKitchenEntries({
      hallId: String(hallId),
      scheduleDate: dateKey,
      mealType: String(mealType),
      actualHeadcount: parsedHeadcount,
      totalPlateWasteKg: parsedTotalPlateWasteKg,
      entries: parsedEntries,
    });

    const excessItems = parsedEntries
      .filter((e) => e.surplusQty > 0 && e.dishName.trim())
      .map((e) => ({
        dishName: e.dishName,
        unit: e.unit,
        surplusQty: e.surplusQty,
      }));

    let reuseTips: unknown[] = [];
    if (excessItems.length > 0) {
      const hallInfo = await getHallInfo(String(hallId));
      const generatedTips = await generateExcessFoodReuseTips({
        hallName: hallInfo.name,
        mealType: normalizeMealType(String(mealType)),
        scheduleDate: dateKey,
        excessItems,
      });
      reuseTips = await saveExcessReuseTips(
        String(hallId),
        dateKey,
        String(mealType),
        generatedTips
      );
    }

    realtimeBus.broadcast('waste', 'created', { hallId: String(hallId), date: dateKey });
    realtimeBus.broadcast('forecasts', 'updated', { hallId: String(hallId), date: dateKey });

    return res.status(200).json({
      success: true,
      message: 'Food wastage saved to history.',
      savedLogs,
      reuseTips,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to save food wastage',
    });
  }
};

export const postGenerateForecast = async (req: Request, res: Response) => {
  try {
    const {
      hallId = 'BH-01-M-1',
      scheduleDate,
      mealType = 'LUNCH',
      dayType: rawDayType = 'AUTO',
      weather = 'CLEAR',
      dishes,
      dishUnits: rawDishUnits,
      pollOverride,
      autoView = false,
      safetyMarginPct: rawSafetyMarginPct = 0,
    } = req.body;

    const dishUnits: Record<string, MeasureUnit> = {};
    if (rawDishUnits && typeof rawDishUnits === 'object') {
      for (const [k, v] of Object.entries(rawDishUnits as Record<string, unknown>)) {
        dishUnits[k] = normalizeMeasureUnit(String(v));
      }
    }

    const safetyMarginPct = Math.max(0, Math.min(30, Number(rawSafetyMarginPct) || 0));

    const normHall = normalizeHallId(hallId);
    const normMeal = normalizeMealType(mealType);
    const dateKey =
      typeof scheduleDate === 'string' && scheduleDate.trim()
        ? scheduleDate.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    const rawDishNames: string[] =
      Array.isArray(dishes) && dishes.length > 0
        ? dishes.map((d: any) => (typeof d === 'string' ? d : String(d.dishName)))
        : DEFAULT_DISHES_BY_MEAL[normMeal] || DEFAULT_DISHES_BY_MEAL.LUNCH;

    const [calendarCtx, dbPollSummary, prevContext, hallInfo, existingSaved, qrScanCount] =
      await Promise.all([
        resolveCalendarContextForMl(dateKey, normHall),
        fetchPollSummary(normHall, dateKey, normMeal),
        getPreviousMenuContext({
          hallId: normHall,
          mealType: normMeal,
          targetDate: dateKey,
          dishes: rawDishNames,
          dishUnits,
        }),
        getHallInfo(normHall),
        autoView ? getSavedForecast(normHall, dateKey, normMeal) : Promise.resolve(null),
        getApprovedQrScanCount(normHall, dateKey, normMeal),
      ]);

    const dayType: DayType =
      !rawDayType || rawDayType === 'AUTO'
        ? calendarCtx.dayType
        : (String(rawDayType).toUpperCase() as DayType);

    const useOverride =
      pollOverride &&
      typeof pollOverride === 'object' &&
      (pollOverride.pollYesCount !== undefined ||
        pollOverride.pollNotSureCount !== undefined ||
        pollOverride.pollNoCount !== undefined);

    const registeredStudents = Math.max(1, dbPollSummary.registeredStudents || hallInfo.registered);
    const willComeCount = useOverride
      ? Math.max(0, Math.min(registeredStudents, Math.round(Number(pollOverride.pollYesCount) || 0)))
      : dbPollSummary.pollYesCount;
    const notSureCount = useOverride
      ? Math.max(0, Math.min(registeredStudents - willComeCount, Math.round(Number(pollOverride.pollNotSureCount) || 0)))
      : dbPollSummary.pollNotSureCount;
    const mayNotComeCount = useOverride
      ? Math.max(
          0,
          Math.min(
            registeredStudents - willComeCount - notSureCount,
            Math.round(Number(pollOverride.pollNoCount) || 0)
          )
        )
      : dbPollSummary.pollNoCount;
    const noResponseCount = Math.max(
      0,
      registeredStudents - willComeCount - notSureCount - mayNotComeCount
    );

    // Do NOT silently overwrite a historical forecast that already has actual attendance logged
    if (
      autoView &&
      !useOverride &&
      existingSaved &&
      Number(existingSaved.actualGateScanHeadcount) > 0 &&
      existingSaved.modelSource !== 'ACTUAL_ONLY' &&
      existingSaved.modelSource !== 'NO_DATA' &&
      Array.isArray(existingSaved.dishPrepPlans) &&
      existingSaved.dishPrepPlans.length > 0
    ) {
      return res.status(200).json({
        success: true,
        modelSource: existingSaved.modelSource || 'LLM_BOT',
        modelName: 'saved-forecast',
        note: 'Loaded saved prediction for this completed meal.',
        calendarContext: {
          dayType: existingSaved.dayType || dayType,
          calendarDetectedDayType: calendarCtx.dayType,
          eventTitles: calendarCtx.eventTitles,
        },
        previousContext: {
          hasPreviousRecord: prevContext.hasPreviousRecord,
          previousDate: prevContext.previousDate,
          previousWastageKg: prevContext.previousWastageKg,
          previousPlateWasteKg: prevContext.previousPlateWasteKg,
          previousSurplusKg: prevContext.previousSurplusKg,
          previousShortageKg: prevContext.previousShortageKg,
          previousArrivedStudents: prevContext.previousArrivedStudents,
        },
        analytics: {
          learnedShowUpRate: existingSaved.learnedShowUpRate ?? prevContext.learnedShowUpRate,
          showUpSampleCount: prevContext.showUpSampleCount,
          baseUncertaintyMargin90:
            existingSaved.baseUncertaintyMargin90 ?? prevContext.baseUncertaintyMargin90,
          closedLoopAdjustmentFactor:
            existingSaved.closedLoopAdjustmentFactor ?? prevContext.closedLoopAdjustmentFactor,
          menuPopularityMultiplier:
            existingSaved.menuPopularityMultiplier ?? prevContext.menuPopularityMultiplier,
          avgArrivedStudents: prevContext.avgArrivedStudents,
          qrScanCount,
        },
        pollSummary: {
          registeredStudents: existingSaved.totalRegistered || registeredStudents,
          pollYesCount: existingSaved.pollYesCount || 0,
          pollNotSureCount: existingSaved.pollNotSureCount || 0,
          pollNoCount: existingSaved.pollNoCount || 0,
          noResponseCount: existingSaved.noResponseCount || 0,
          dbPollYesCount: dbPollSummary.pollYesCount,
          dbPollNotSureCount: dbPollSummary.pollNotSureCount,
          dbPollNoCount: dbPollSummary.pollNoCount,
        },
        prediction: {
          hallId: normHall,
          scheduleDate: dateKey,
          mealType: normMeal,
          predictedHeadcount: Number(existingSaved.predictedHeadcount) || 0,
          headcountToCookFor: Number(existingSaved.headcountToCookFor) || 0,
          dishPrepPlans: existingSaved.dishPrepPlans.map((p: any) => {
            const detected = detectDishUnit(p.dishName);
            const unit: MeasureUnit = p.unit ? normalizeMeasureUnit(p.unit) : detected.unit;
            const kgPerUnit = estimateKgPerUnit(p.dishName, unit);
            const perHeadQty =
              p.perHeadQty !== undefined
                ? Number(p.perHeadQty)
                : Number(((Number(p.foodQuantityPerHeadKg) || 0) / kgPerUnit).toFixed(unit === 'pcs' ? 1 : 3));
            const predictedQty =
              p.predictedQty !== undefined
                ? Number(p.predictedQty)
                : unit === 'pcs'
                ? Math.round((Number(p.predictedFoodKg) || 0) / kgPerUnit)
                : Number(p.predictedFoodKg) || 0;
            return {
              dishName: p.dishName,
              unit,
              ...(p.comboNote || detected.comboNote ? { comboNote: p.comboNote || detected.comboNote } : {}),
              perHeadQty,
              predictedQty,
              popularity:
                p.tasteSignal === 'LIKED'
                  ? 'Popular'
                  : p.tasteSignal === 'DISLIKED'
                  ? 'Less Popular'
                  : 'Regular',
              tasteSignal: p.tasteSignal || 'NO_DATA',
              portionCheck: p.portionCheck || 'NO_DATA',
              perStudentGrams: Math.round((Number(p.foodQuantityPerHeadKg) || 0) * 1000),
              foodQuantityPerHeadKg: Number(p.foodQuantityPerHeadKg) || 0,
              safetyBufferRatio: Number(p.safetyBufferRatio) || 0,
              closedLoopAdjustmentFactor: Number(p.closedLoopAdjustmentFactor) || 0,
              historicalSampleCount: Number(p.historicalSampleCount) || 0,
              predictedFoodKg: Number(p.predictedFoodKg) || 0,
              avgPlateWastePct: Number(p.avgPlateWastePct) || 0,
            };
          }),
        },
        savedForecast: existingSaved,
      });
    }

    const llmResult = await predictCookingPlanWithLlm({
      hallId: normHall,
      hallName: hallInfo.name,
      scheduleDate: dateKey,
      mealType: normMeal,
      dayType,
      calendarEvents: calendarCtx.eventTitles,
      weather: String(weather).toUpperCase(),
      registeredStudents,
      willComeCount,
      notSureCount,
      mayNotComeCount,
      noResponseCount,
      dishes: rawDishNames,
      hasPreviousRecord: prevContext.hasPreviousRecord,
      previousDate: prevContext.previousDate,
      previousWastageKg: prevContext.previousWastageKg,
      previousPlateWasteKg: prevContext.previousPlateWasteKg,
      previousSurplusKg: prevContext.previousSurplusKg,
      previousShortageKg: prevContext.previousShortageKg,
      previousFoodMadeKg: prevContext.previousFoodMadeKg,
      previousArrivedStudents: prevContext.previousArrivedStudents,
      previousDishBreakdown: prevContext.previousDishBreakdown,
      recentMeals: prevContext.recentMeals,
      dishHistoryStats: prevContext.dishHistoryStats,
      learnedShowUpRate: prevContext.learnedShowUpRate,
      showUpSampleCount: prevContext.showUpSampleCount,
      avgArrivedStudents: prevContext.avgArrivedStudents,
      baseUncertaintyMargin90: prevContext.baseUncertaintyMargin90,
      closedLoopAdjustmentFactor: prevContext.closedLoopAdjustmentFactor,
      menuPopularityMultiplier: prevContext.menuPopularityMultiplier,
    });

    const learnedMargin = Math.max(0, prevContext.baseUncertaintyMargin90);
    const manualBufferStudents =
      llmResult.expectedStudents > 0 && safetyMarginPct > 0
        ? Math.round((llmResult.expectedStudents * safetyMarginPct) / 100)
        : 0;
    const totalMargin = learnedMargin + manualBufferStudents;
    const finalHeadcountToCookFor = Math.min(
      registeredStudents,
      llmResult.expectedStudents + totalMargin
    );

    const adjustedDishPlans = llmResult.dishPrepPlans.map((p) => {
      const effectiveBuffer = p.safetyBufferRatio > 0 ? p.safetyBufferRatio : 1.0;
      const kgPerUnit = estimateKgPerUnit(p.dishName, p.unit);
      const predictedQty =
        finalHeadcountToCookFor > 0
          ? p.unit === 'pcs'
            ? Math.round(finalHeadcountToCookFor * p.perHeadQty * effectiveBuffer)
            : Number((finalHeadcountToCookFor * p.perHeadQty * effectiveBuffer).toFixed(1))
          : 0;
      const predictedFoodKg = Number((predictedQty * kgPerUnit).toFixed(1));
      return {
        ...p,
        predictedQty,
        predictedFoodKg,
      };
    });

    const mappedDishPlans = adjustedDishPlans.map((p, idx) => ({
      dishId: `D-${String(p.dishName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${idx}`,
      dishName: p.dishName,
      unit: p.unit,
      ...(p.comboNote ? { comboNote: p.comboNote } : {}),
      perHeadQty: p.perHeadQty,
      predictedQty: p.predictedQty,
      foodQuantityPerHeadKg: p.foodQuantityPerHeadKg,
      safetyBufferRatio: p.safetyBufferRatio,
      predictedFoodKg: p.predictedFoodKg,
      tasteSignal: p.tasteSignal,
      avgPlateWastePct: p.avgPlateWastePct,
      portionCheck: p.portionCheck,
      closedLoopAdjustmentFactor: p.closedLoopAdjustmentFactor,
      historicalSampleCount: p.historicalSampleCount,
    }));

    const margin = Math.max(0, finalHeadcountToCookFor - llmResult.expectedStudents);
    const shouldPersist = !(autoView && llmResult.modelSource === 'NO_DATA');
    const saved = shouldPersist
      ? await saveGeneratedForecast({
          hallId: normHall,
          targetDate: dateKey,
          mealType: normMeal,
          totalRegistered: registeredStudents,
          pollYesCount: willComeCount,
          pollNotSureCount: notSureCount,
          pollNoCount: mayNotComeCount,
          noResponseCount,
          learnedShowUpRate: prevContext.learnedShowUpRate,
          pollEstimate: llmResult.pollEstimate,
          dayType,
          weather: String(weather).toUpperCase() as any,
          menuPopularityMultiplier: prevContext.menuPopularityMultiplier,
          predictedHeadcount: llmResult.expectedStudents,
          predictedBeforeMargin: llmResult.expectedStudents,
          baseUncertaintyMargin90: prevContext.baseUncertaintyMargin90,
          closedLoopAdjustmentFactor: prevContext.closedLoopAdjustmentFactor,
          uncertaintyMargin: margin,
          headcountToCookFor: finalHeadcountToCookFor,
          dishPrepPlans: mappedDishPlans,
          dishNames: rawDishNames,
          modelSource: llmResult.modelSource,
        })
      : null;

    return res.status(200).json({
      success: true,
      modelSource: llmResult.modelSource,
      modelName: llmResult.modelName,
      reasoning: llmResult.reasoning,
      note: llmResult.note,
      marginBreakdown: {
        learnedP90Margin: learnedMargin,
        safetyMarginPct,
        manualBufferStudents,
        totalMargin: margin,
      },
      calendarContext: {
        dayType,
        calendarDetectedDayType: calendarCtx.dayType,
        eventTitles: calendarCtx.eventTitles,
      },
      previousContext: {
        hasPreviousRecord: prevContext.hasPreviousRecord,
        previousDate: prevContext.previousDate,
        previousWastageKg: prevContext.previousWastageKg,
        previousPlateWasteKg: prevContext.previousPlateWasteKg,
        previousSurplusKg: prevContext.previousSurplusKg,
        previousShortageKg: prevContext.previousShortageKg,
        previousArrivedStudents: prevContext.previousArrivedStudents,
      },
      analytics: {
        learnedShowUpRate: prevContext.learnedShowUpRate,
        showUpSampleCount: prevContext.showUpSampleCount,
        baseUncertaintyMargin90: prevContext.baseUncertaintyMargin90,
        closedLoopAdjustmentFactor: prevContext.closedLoopAdjustmentFactor,
        menuPopularityMultiplier: prevContext.menuPopularityMultiplier,
        avgArrivedStudents: prevContext.avgArrivedStudents,
        qrScanCount,
      },
      pollSummary: {
        registeredStudents,
        pollYesCount: willComeCount,
        pollNotSureCount: notSureCount,
        pollNoCount: mayNotComeCount,
        noResponseCount,
        dbPollYesCount: dbPollSummary.pollYesCount,
        dbPollNotSureCount: dbPollSummary.pollNotSureCount,
        dbPollNoCount: dbPollSummary.pollNoCount,
      },
      prediction: {
        hallId: normHall,
        scheduleDate: dateKey,
        mealType: normMeal,
        predictedHeadcount: llmResult.expectedStudents,
        headcountToCookFor: finalHeadcountToCookFor,
        dishPrepPlans: adjustedDishPlans,
      },
      savedForecast: saved,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to generate cooking plan',
    });
  }
};

export const getEvaluationAnalytics = async (req: Request, res: Response) => {
  try {
    const hallIdFilter = req.query.hallId ? normalizeHallId(String(req.query.hallId)) : undefined;
    const history = await exportHistoryForMl();

    const mealHistory = (hallIdFilter
      ? history.mealHistory.filter((m) => m.hallId === hallIdFilter)
      : history.mealHistory
    ).filter((m) => m.actualGateScanHeadcount > 0 && m.predictedHeadcount > 0);
    const dishHistory = hallIdFilter
      ? history.dishHistory.filter((d) => d.hallId === hallIdFilter)
      : history.dishHistory;

    const evaluated = mealHistory.map((m) => {
      const error = m.actualGateScanHeadcount - m.predictedHeadcount;
      const pctErr = (Math.abs(error) / m.actualGateScanHeadcount) * 100;
      return { ...m, error, pctErr: Number(pctErr.toFixed(2)) };
    });

    const overPredictionCount = evaluated.filter((e) => e.error < 0).length;
    const underPredictionCount = evaluated.filter((e) => e.error > 0).length;
    const overallMapePct =
      evaluated.length > 0
        ? Number((evaluated.reduce((s, e) => s + e.pctErr, 0) / evaluated.length).toFixed(2))
        : 0;
    const sortedErrors = evaluated.map((e) => e.error).sort((a, b) => a - b);
    const p90Error =
      sortedErrors.length > 0
        ? Math.max(
            0,
            Math.round(
              sortedErrors[
                Math.min(sortedErrors.length - 1, Math.max(0, Math.ceil(0.9 * sortedErrors.length) - 1))
              ]
            )
          )
        : 0;

    const groupMape = (keyFn: (e: (typeof evaluated)[number]) => string) => {
      const buckets = new Map<string, { sum: number; count: number }>();
      for (const e of evaluated) {
        const k = keyFn(e);
        const cur = buckets.get(k) || { sum: 0, count: 0 };
        cur.sum += e.pctErr;
        cur.count += 1;
        buckets.set(k, cur);
      }
      return Array.from(buckets.entries()).map(([key, val]) => ({
        key,
        count: val.count,
        mapePct: Number((val.sum / val.count).toFixed(2)),
      }));
    };

    const worst5Meals = [...evaluated]
      .sort((a, b) => b.pctErr - a.pctErr)
      .slice(0, 5)
      .map((e) => ({
        hallId: e.hallId,
        scheduleDate: e.scheduleDate,
        mealType: e.mealType,
        dayType: e.dayType,
        predictedHeadcount: e.predictedHeadcount,
        actualGateScanHeadcount: e.actualGateScanHeadcount,
        forecastError: e.error,
        mapeErrorPct: e.pctErr,
      }));

    return res.status(200).json({
      success: true,
      storageSource: history.storageSource,
      totalRecordsEvaluated: evaluated.length,
      overallMapePct,
      overPredictionCount,
      underPredictionCount,
      p90Error,
      byMealType: groupMape((e) => e.mealType),
      byHall: groupMape((e) => e.hallId),
      byDayType: groupMape((e) => e.dayType),
      worst5Meals,
      recentForecasts: (hallIdFilter
        ? history.recentForecasts.filter((f) => f.hallId === hallIdFilter)
        : history.recentForecasts
      ).slice(0, 20),
      dishLogCount: dishHistory.length,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to load forecast history',
    });
  }
};
