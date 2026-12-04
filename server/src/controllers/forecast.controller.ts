import { Request, Response } from 'express';
import { resolveCalendarContextForMl, resolveDayTypeForMl } from '../services/calendarStore';
import { saveStudentAttendanceScan } from '../services/attendanceStore';
import { realtimeBus } from '../services/realtimeBus';
import {
  exportHistoryForMl,
  getHallInfo,
  getPollSummary as fetchPollSummary,
  getPreviousMenuContext,
  getStudentPollsForStudent,
  normalizeHallId,
  normalizeMealType,
  recordGateScanHeadcount,
  saveGeneratedForecast,
  saveKitchenEntries,
  upsertStudentPoll,
} from '../services/historyStore';
import { getNvidiaApiKey, predictCookingPlanWithLlm } from '../services/llmForecastService';
import { DayType } from '../models/DemandForecast';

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

export const postKitchenEntry = async (req: Request, res: Response) => {
  try {
    const {
      hallId = 'BH-01-M-1',
      scheduleDate,
      mealType = 'LUNCH',
      actualHeadcount,
      entries,
    } = req.body;

    const dateKey = String(scheduleDate || new Date().toISOString().split('T')[0]);
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'entries array with per-dish wastage metrics is required.',
      });
    }

    const parsedEntries = entries.map((e: any) => ({
      dishName: String(e.dishName || 'Meal Item'),
      foodMadeKg: Math.max(0, Number(e.foodMadeKg) || 0),
      kitchenSurplusKg: Math.max(0, Number(e.kitchenSurplusKg) || 0),
      shortageKg: Math.max(0, Number(e.shortageKg) || 0),
      plateWasteKg: Math.max(0, Number(e.plateWasteKg) || 0),
      dishRating: e.dishRating ? Number(e.dishRating) : undefined,
    }));

    const savedLogs = await saveKitchenEntries({
      hallId: String(hallId),
      scheduleDate: dateKey,
      mealType: String(mealType),
      actualHeadcount: actualHeadcount ? Number(actualHeadcount) : undefined,
      entries: parsedEntries,
    });
    realtimeBus.broadcast('waste', 'created', { hallId: String(hallId), date: dateKey });
    realtimeBus.broadcast('forecasts', 'updated', { hallId: String(hallId), date: dateKey });

    return res.status(200).json({
      success: true,
      message: 'Food wastage saved to history.',
      savedLogs,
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
      pollOverride,
    } = req.body;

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

    const [calendarCtx, dbPollSummary, prevContext, hallInfo] = await Promise.all([
      resolveCalendarContextForMl(dateKey, normHall),
      fetchPollSummary(normHall, dateKey, normMeal),
      getPreviousMenuContext({
        hallId: normHall,
        mealType: normMeal,
        targetDate: dateKey,
        dishes: rawDishNames,
      }),
      getHallInfo(normHall),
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
      previousArrivedStudents: prevContext.previousArrivedStudents,
      previousDishBreakdown: prevContext.previousDishBreakdown,
    });

    const mappedDishPlans = llmResult.dishPrepPlans.map((p, idx) => ({
      dishId: `D-${String(p.dishName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${idx}`,
      dishName: p.dishName,
      foodQuantityPerHeadKg: p.foodQuantityPerHeadKg,
      safetyBufferRatio: p.safetyBufferRatio,
      predictedFoodKg: p.predictedFoodKg,
      tasteSignal: p.tasteSignal,
      avgPlateWastePct: p.avgPlateWastePct,
    }));

    const margin = Math.max(0, llmResult.headcountToCookFor - llmResult.expectedStudents);
    const saved = await saveGeneratedForecast({
      hallId: normHall,
      targetDate: dateKey,
      mealType: normMeal,
      totalRegistered: registeredStudents,
      pollYesCount: willComeCount,
      pollNoCount: mayNotComeCount,
      noResponseCount,
      learnedShowUpRate: 0.92,
      pollEstimate: Math.round(willComeCount * 0.92 + notSureCount * 0.5),
      dayType,
      weather: String(weather).toUpperCase() as any,
      menuPopularityMultiplier: 1.0,
      predictedHeadcount: llmResult.expectedStudents,
      predictedBeforeMargin: llmResult.expectedStudents,
      baseUncertaintyMargin90: margin,
      closedLoopAdjustmentFactor: 1.0,
      uncertaintyMargin: margin,
      headcountToCookFor: llmResult.headcountToCookFor,
      dishPrepPlans: mappedDishPlans,
      dishNames: rawDishNames,
      modelSource: llmResult.modelSource,
    });

    return res.status(200).json({
      success: true,
      modelSource: llmResult.modelSource,
      modelName: llmResult.modelName,
      calendarContext: {
        dayType,
        calendarDetectedDayType: calendarCtx.dayType,
        eventTitles: calendarCtx.eventTitles,
      },
      previousContext: {
        hasPreviousRecord: prevContext.hasPreviousRecord,
        previousDate: prevContext.previousDate,
        previousWastageKg: prevContext.previousWastageKg,
        previousArrivedStudents: prevContext.previousArrivedStudents,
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
        headcountToCookFor: llmResult.headcountToCookFor,
        dishPrepPlans: llmResult.dishPrepPlans,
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

    const mealHistory = hallIdFilter
      ? history.mealHistory.filter((m) => m.hallId === hallIdFilter)
      : history.mealHistory;
    const dishHistory = hallIdFilter
      ? history.dishHistory.filter((d) => d.hallId === hallIdFilter)
      : history.dishHistory;

    return res.status(200).json({
      success: true,
      storageSource: history.storageSource,
      totalRecordsEvaluated: mealHistory.length,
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
