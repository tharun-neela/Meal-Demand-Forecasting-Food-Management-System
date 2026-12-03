import { Request, Response } from 'express';
import { resolveDayTypeForMl } from '../services/calendarStore';
import { saveStudentAttendanceScan } from '../services/attendanceStore';
import { realtimeBus } from '../services/realtimeBus';
import { mlClient } from '../services/mlClient';
import {
  exportHistoryForMl,
  getPollSummary as fetchPollSummary,
  getStudentPollsForStudent,
  normalizeHallId,
  normalizeMealType,
  recordGateScanHeadcount,
  saveGeneratedForecast,
  saveKitchenEntries,
  upsertStudentPoll,
} from '../services/historyStore';

const DEFAULT_DISHES_BY_MEAL: Record<string, string[]> = {
  BREAKFAST: ['Aloo Prantha', 'Idli with Sambhar', 'Poha'],
  LUNCH: ['Dal Makhani', 'Jeera Rice', 'Roti', 'Boondi Raita'],
  SNACKS: ['Poha', 'Idli with Sambhar'],
  DINNER: ['Paneer Butter Masala', 'Yellow Moong Dal', 'Roti', 'Gulab Jamun'],
};

function computeLocalFallbackEvaluation(mealHistory: any[], dishHistory: any[]) {
  const scored = mealHistory.filter(
    (m) => typeof m.predictedHeadcount === 'number' && m.actualGateScanHeadcount > 0
  );
  const errors = scored.map((m) => {
    const err = m.actualGateScanHeadcount - m.predictedHeadcount;
    const pct = (Math.abs(err) / Math.max(1, m.actualGateScanHeadcount)) * 100;
    return { ...m, forecastError: err, absPctError: Number(pct.toFixed(2)) };
  });
  const count = Math.max(1, errors.length);
  const overallMapePct = Number(
    (errors.reduce((s, e) => s + e.absPctError, 0) / count).toFixed(2)
  );
  const overPredictedPct = Number(
    ((errors.filter((e) => e.forecastError < 0).length / count) * 100).toFixed(1)
  );
  const underPredictedPct = Number(
    ((errors.filter((e) => e.forecastError > 0).length / count) * 100).toFixed(1)
  );
  const meanSignedError = Number(
    (errors.reduce((s, e) => s + e.forecastError, 0) / count).toFixed(2)
  );

  const groupBy = (key: string) => {
    const map = new Map<string, typeof errors>();
    for (const row of errors) {
      const k = String(row[key] || 'UNKNOWN');
      const arr = map.get(k) || [];
      arr.push(row);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([group, grp]) => ({
      group,
      count: grp.length,
      mapePct: Number((grp.reduce((s, e) => s + e.absPctError, 0) / grp.length).toFixed(2)),
      meanSignedError: Number(
        (grp.reduce((s, e) => s + e.forecastError, 0) / grp.length).toFixed(2)
      ),
      overPredictedPct: Number(
        ((grp.filter((e) => e.forecastError < 0).length / grp.length) * 100).toFixed(1)
      ),
      underPredictedPct: Number(
        ((grp.filter((e) => e.forecastError > 0).length / grp.length) * 100).toFixed(1)
      ),
    }));
  };

  const worst5Meals = [...errors]
    .sort((a, b) => b.absPctError - a.absPctError)
    .slice(0, 5)
    .map((r) => ({
      scheduleDate: r.scheduleDate,
      hallId: r.hallId,
      mealType: r.mealType,
      dayType: r.dayType,
      predictedHeadcount: r.predictedHeadcount,
      actualGateScanHeadcount: r.actualGateScanHeadcount,
      forecastError: r.forecastError,
      absPctError: r.absPctError,
    }));

  // Rolling 6-meal dish taste signals
  const byDish = new Map<string, any[]>();
  for (const d of dishHistory) {
    const arr = byDish.get(d.dishName) || [];
    arr.push(d);
    byDish.set(d.dishName, arr);
  }
  const alerts: string[] = [];
  const tasteSignals = Array.from(byDish.entries()).map(([dishName, rows]) => {
    const recent = rows.slice(-6);
    const served = recent.reduce((s, r) => s + Math.max(0.01, r.foodMadeKg - r.kitchenSurplusKg), 0);
    const waste = recent.reduce((s, r) => s + r.plateWasteKg, 0);
    const pct = Number(((waste / Math.max(0.01, served)) * 100).toFixed(2));
    const signal = pct >= 18 ? 'DISLIKED' : pct <= 9 ? 'LIKED' : 'NEUTRAL';
    const alert =
      signal === 'DISLIKED'
        ? `Taste Alert: '${dishName}' averaged ${pct}% plate waste over last ${recent.length} meals (DISLIKED).`
        : null;
    if (alert) alerts.push(alert);
    return {
      dishName,
      mealsEvaluated: recent.length,
      rollingPlateWastePct: pct,
      tasteSignal: signal,
      alert,
    };
  });

  const recentWasteEntries = [...dishHistory]
    .slice(-20)
    .reverse()
    .map((d) => {
      const foodServedKg = Number(Math.max(0, d.foodMadeKg - d.kitchenSurplusKg).toFixed(2));
      const foodConsumedKg = Number(Math.max(0, foodServedKg - d.plateWasteKg).toFixed(2));
      const servedPerHeadKg = Number((foodServedKg / Math.max(1, d.actualHeadcount)).toFixed(4));
      return {
        dishName: d.dishName,
        hallId: d.hallId,
        scheduleDate: d.scheduleDate,
        mealType: d.mealType,
        foodMadeKg: d.foodMadeKg,
        foodServedKg,
        foodConsumedKg,
        predictedNeededKg: d.predictedNeededKg ?? foodServedKg,
        excessOrShortageStatus:
          d.shortageKg > 0 ? 'SHORTAGE' : d.kitchenSurplusKg > 3 ? 'EXCESS' : 'BALANCED',
        excessOrShortageKg: Number((d.kitchenSurplusKg - d.shortageKg).toFixed(2)),
        servedPerHeadKg,
        normPerHeadKg: 0.15,
        portionStatus: 'NORMAL',
        portionDeviationPct: 0,
      };
    });

  return {
    overallMapePct,
    overPredictedPct,
    underPredictedPct,
    meanSignedError,
    byMealType: groupBy('mealType'),
    byHall: groupBy('hallId'),
    byDayType: groupBy('dayType'),
    worst5Meals,
    recentWasteEntries,
    tasteSignals,
    alerts,
  };
}

export const getMlHealth = async (_req: Request, res: Response) => {
  try {
    const ml = await mlClient.health();
    return res.json({ success: true, online: true, ...ml });
  } catch (err: unknown) {
    return res.json({
      success: true,
      online: false,
      modelTrained: false,
      error: err instanceof Error ? err.message : 'Python ML service unreachable',
    });
  }
};

export const postStudentPoll = async (req: Request, res: Response) => {
  try {
    const { studentId, hallId = 'BH-01-M-1', targetDate, mealType, choice } = req.body;
    if (!studentId || !targetDate || !mealType || !['YES', 'NO'].includes(choice)) {
      return res.status(400).json({
        success: false,
        message: 'studentId, targetDate, mealType, and choice (YES|NO) are required.',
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
    let myVotes: Record<string, 'YES' | 'NO'> = {};
    if (studentId) {
      const votes = await getStudentPollsForStudent(studentId, hallId, targetDate);
      for (const v of votes) {
        myVotes[v.mealType] = v.choice;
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
      message: 'Gate scan headcount recorded and forecast error metrics updated.',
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
        message: 'entries array with per-dish kitchen metrics is required.',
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

    // Run Stage 6 evaluation via Python ML if online
    const history = await exportHistoryForMl();
    let stage6Evaluation: any = null;
    let evaluatorSource: 'PYTHON_ML' | 'FALLBACK_LOCAL' = 'PYTHON_ML';
    try {
      stage6Evaluation = await mlClient.evaluate({
        mealHistory: history.mealHistory,
        dishHistory: history.dishHistory,
        rollingWindowMeals: 6,
      });
    } catch {
      evaluatorSource = 'FALLBACK_LOCAL';
      stage6Evaluation = computeLocalFallbackEvaluation(
        history.mealHistory,
        history.dishHistory
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Kitchen actuals saved and Stage 6 waste/taste signals updated.',
      savedLogs,
      evaluatorSource,
      analysis: stage6Evaluation,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to save kitchen entry',
    });
  }
};

export const postRetrainModel = async (_req: Request, res: Response) => {
  try {
    const history = await exportHistoryForMl();
    const trainResp = await mlClient.train({
      mealHistory: history.mealHistory,
      dishHistory: history.dishHistory,
    });
    return res.status(200).json({
      success: true,
      storageSource: history.storageSource,
      ...trainResp,
    });
  } catch (err: unknown) {
    return res.status(502).json({
      success: false,
      message: `Failed to train Python ML model: ${
        err instanceof Error ? err.message : 'ML service unreachable'
      }`,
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
    } = req.body;
    const resolvedDateKey =
      typeof scheduleDate === 'string' && scheduleDate.trim()
        ? scheduleDate.trim().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    const calendarDayType = await resolveDayTypeForMl(resolvedDateKey, String(hallId || ''));
    const dayType =
      !rawDayType ||
      rawDayType === 'AUTO' ||
      (rawDayType === 'REGULAR' && calendarDayType !== 'REGULAR')
        ? calendarDayType
        : rawDayType;

    const normHall = normalizeHallId(hallId);
    const normMeal = normalizeMealType(mealType);
    const dateKey = String(scheduleDate || new Date().toISOString().split('T')[0]);

    const [pollSummary, history] = await Promise.all([
      fetchPollSummary(normHall, dateKey, normMeal),
      exportHistoryForMl(),
    ]);

    const rawDishNames: string[] =
      Array.isArray(dishes) && dishes.length > 0
        ? dishes.map((d: any) => (typeof d === 'string' ? d : String(d.dishName)))
        : DEFAULT_DISHES_BY_MEAL[normMeal] || DEFAULT_DISHES_BY_MEAL.LUNCH;

    const mlDishInputs = rawDishNames.map((dishName) => ({
      dishName,
      historicalRatings: history.dishRatingMap[dishName] || [],
      safetyBufferRatio: 1.08,
    }));

    const mlRequestPayload = {
      hallId: normHall,
      scheduleDate: dateKey,
      mealType: normMeal,
      dayType: String(dayType).toUpperCase(),
      weather: String(weather).toUpperCase(),
      registeredStudents: pollSummary.registeredStudents,
      pollYesCount: pollSummary.pollYesCount,
      pollNoCount: pollSummary.pollNoCount,
      noResponseCount: pollSummary.noResponseCount,
      dishes: mlDishInputs,
      recentDishLogs: history.dishHistory.slice(-60),
    };

    let modelSource: 'PYTHON_ML' | 'FALLBACK_LOCAL' = 'PYTHON_ML';
    let warning: string | null = null;
    let predictionResult: any = null;

    try {
      try {
        predictionResult = await mlClient.predict(mlRequestPayload);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        // Auto-train on initial cold start if model artifact does not exist yet (409)
        if (msg.includes('409') || msg.includes('not found')) {
          await mlClient.train({
            mealHistory: history.mealHistory,
            dishHistory: history.dishHistory,
          });
          predictionResult = await mlClient.predict(mlRequestPayload);
        } else {
          throw err;
        }
      }
    } catch (err: unknown) {
      modelSource = 'FALLBACK_LOCAL';
      warning = `Python ML microservice unavailable (${
        err instanceof Error ? err.message : 'offline'
      }). Using deterministic local fallback calculation.`;

      const learnedShowUpRate = 0.92;
      const pollEstimate = Number((pollSummary.pollYesCount * learnedShowUpRate).toFixed(2));
      const predictedHeadcount = Math.min(
        pollSummary.registeredStudents,
        Math.round(pollEstimate + pollSummary.noResponseCount * 0.22)
      );
      const uncertaintyMargin = Math.ceil(pollSummary.registeredStudents * 0.04);
      const headcountToCookFor = Math.min(
        pollSummary.registeredStudents,
        predictedHeadcount + uncertaintyMargin
      );

      predictionResult = {
        hallId: normHall,
        scheduleDate: dateKey,
        mealType: normMeal,
        learnedShowUpRate,
        pollEstimate,
        menuPopularityMultiplier: 1.0,
        predictedHeadcount,
        baseUncertaintyMargin90: uncertaintyMargin,
        closedLoopAdjustmentFactor: 1.0,
        uncertaintyMargin,
        headcountToCookFor,
        dishPrepPlans: rawDishNames.map((dishName) => ({
          dishName,
          foodQuantityPerHeadKg: 0.18,
          safetyBufferRatio: 1.08,
          predictedFoodKg: Number((headcountToCookFor * 0.18 * 1.08).toFixed(2)),
          tasteSignal: 'NEUTRAL',
          avgPlateWastePct: 10.0,
        })),
        explanations: {
          pollEstimate,
          learnedShowUpRate,
          menuDemandScore: 1.0,
          meanDishRating: 3.8,
          menuPopularityMultiplier: 1.0,
          modelDeltaOverPoll: Math.round(predictedHeadcount - pollEstimate),
        },
        modelBackend: 'LOCAL_DETERMINISTIC_FALLBACK',
      };
    }

    const mappedDishPlans = (predictionResult.dishPrepPlans || []).map((p: any, idx: number) => ({
      dishId: `D-${String(p.dishName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${idx}`,
      dishName: p.dishName,
      foodQuantityPerHeadKg: p.foodQuantityPerHeadKg,
      safetyBufferRatio: p.safetyBufferRatio,
      predictedFoodKg: p.predictedFoodKg,
      tasteSignal: p.tasteSignal,
      avgPlateWastePct: p.avgPlateWastePct,
    }));

    const saved = await saveGeneratedForecast({
      hallId: normHall,
      targetDate: dateKey,
      mealType: normMeal,
      totalRegistered: pollSummary.registeredStudents,
      pollYesCount: pollSummary.pollYesCount,
      pollNoCount: pollSummary.pollNoCount,
      noResponseCount: pollSummary.noResponseCount,
      learnedShowUpRate: predictionResult.learnedShowUpRate,
      pollEstimate: predictionResult.pollEstimate,
      dayType: String(dayType).toUpperCase() as any,
      weather: String(weather).toUpperCase() as any,
      menuPopularityMultiplier: predictionResult.menuPopularityMultiplier,
      predictedHeadcount: predictionResult.predictedHeadcount,
      predictedBeforeMargin: predictionResult.predictedHeadcount,
      baseUncertaintyMargin90: predictionResult.baseUncertaintyMargin90,
      closedLoopAdjustmentFactor: predictionResult.closedLoopAdjustmentFactor,
      uncertaintyMargin: predictionResult.uncertaintyMargin,
      headcountToCookFor: predictionResult.headcountToCookFor,
      dishPrepPlans: mappedDishPlans,
      dishNames: rawDishNames,
      explanations: predictionResult.explanations,
      modelSource,
    });

    return res.status(200).json({
      success: true,
      modelSource,
      warning,
      modelBackend: predictionResult.modelBackend,
      pollSummary,
      prediction: predictionResult,
      savedForecast: saved,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to generate demand forecast',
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

    let evaluatorSource: 'PYTHON_ML' | 'FALLBACK_LOCAL' = 'PYTHON_ML';
    let report: any = null;

    try {
      report = await mlClient.evaluate({
        mealHistory,
        dishHistory,
        rollingWindowMeals: 6,
      });
    } catch {
      evaluatorSource = 'FALLBACK_LOCAL';
      report = computeLocalFallbackEvaluation(mealHistory, dishHistory);
    }

    return res.status(200).json({
      success: true,
      evaluatorSource,
      storageSource: history.storageSource,
      totalRecordsEvaluated: mealHistory.length,
      recentForecasts: history.recentForecasts.slice(0, 12),
      ...report,
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: err instanceof Error ? err.message : 'Failed to run Stage 5/6 evaluation',
    });
  }
};
