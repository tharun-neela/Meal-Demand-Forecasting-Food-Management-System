export type MealSessionKey = "Breakfast" | "Lunch" | "Snacks" | "Dinner";
export type MessPlanTier = "2 Meal" | "3 Meal" | "4 Meal";

export interface MonthlyMealAccessRow {
  month: string;
  fullName: string;
  breakfast: number;
  lunch: number;
  snacks: number;
  dinner: number;
}

export interface LiveScanRecord {
  id?: string;
  mealName?: string;
  messHall?: string;
  timestamp?: string;
  dateKey?: string;
  qrPayload?: string;
  verified?: boolean;
}

export interface SessionScanMetric {
  session: MealSessionKey;
  approvedScans: number;
  missedScans: number;
  totalScheduled: number;
  attendancePercent: number;
  statusTag: "Regular" | "Moderate" | "Low";
}

export interface MealPlanRecommendation {
  recommendedPlan: MessPlanTier;
  recommendedMealsLabel: string;
  currentPlan: MessPlanTier;
  confidencePercent: number;
  estimatedAnnualSavingsInr: number;
  unusedMealsCount: number;
  headline: string;
  interpretation: string;
  nextYearAction: string;
  sessionMetrics: SessionScanMetric[];
  source: "nvidia-nim" | "smart-analyzer";
  model?: string;
}

export const MEAL_COST_PER_MEAL_INR = 50;

function normalizeScanSession(mealName?: string): MealSessionKey {
  const lower = (mealName || "").toLowerCase();
  if (lower.includes("breakfast")) return "Breakfast";
  if (lower.includes("lunch")) return "Lunch";
  if (lower.includes("snack")) return "Snacks";
  return "Dinner";
}

export function computeSessionScanMetrics(
  monthlyData: MonthlyMealAccessRow[],
  liveScans: LiveScanRecord[] = []
): SessionScanMetric[] {
  const totals: Record<MealSessionKey, { approved: number; missed: number; total: number }> = {
    Breakfast: { approved: 0, missed: 0, total: 0 },
    Lunch: { approved: 0, missed: 0, total: 0 },
    Snacks: { approved: 0, missed: 0, total: 0 },
    Dinner: { approved: 0, missed: 0, total: 0 },
  };

  for (const row of monthlyData) {
    const activeDays = Math.max(row.breakfast, row.lunch, row.snacks, row.dinner, 1);

    const bApproved = Math.min(activeDays, Math.max(0, row.breakfast));
    const lApproved = Math.min(activeDays, Math.max(0, row.lunch));
    const sApproved = Math.min(activeDays, Math.max(0, row.snacks));
    const dApproved = Math.min(activeDays, Math.max(0, row.dinner));

    totals.Breakfast.approved += bApproved;
    totals.Breakfast.missed += Math.max(0, activeDays - bApproved);
    totals.Breakfast.total += activeDays;

    totals.Lunch.approved += lApproved;
    totals.Lunch.missed += Math.max(0, activeDays - lApproved);
    totals.Lunch.total += activeDays;

    totals.Snacks.approved += sApproved;
    totals.Snacks.missed += Math.max(0, activeDays - sApproved);
    totals.Snacks.total += activeDays;

    totals.Dinner.approved += dApproved;
    totals.Dinner.missed += Math.max(0, activeDays - dApproved);
    totals.Dinner.total += activeDays;
  }

  for (const scan of liveScans) {
    const key = normalizeScanSession(scan.mealName);
    totals[key].total += 1;
    if (scan.verified !== false) {
      totals[key].approved += 1;
    } else {
      totals[key].missed += 1;
    }
  }

  const orderedKeys: MealSessionKey[] = ["Breakfast", "Lunch", "Snacks", "Dinner"];
  return orderedKeys.map((session) => {
    const { approved, missed, total } = totals[session];
    const attendancePercent = total > 0 ? Math.round((approved / total) * 100) : 0;
    const statusTag: SessionScanMetric["statusTag"] =
      attendancePercent >= 65 ? "Regular" : attendancePercent >= 40 ? "Moderate" : "Low";

    return {
      session,
      approvedScans: approved,
      missedScans: missed,
      totalScheduled: total,
      attendancePercent,
      statusTag,
    };
  });
}

export function analyzeMealHistoryLocally(params: {
  currentPlan?: MessPlanTier;
  monthlyData: MonthlyMealAccessRow[];
  liveScans?: LiveScanRecord[];
}): MealPlanRecommendation {
  const currentPlan: MessPlanTier = params.currentPlan || "4 Meal";
  const sessionMetrics = computeSessionScanMetrics(params.monthlyData, params.liveScans || []);

  const byKey = Object.fromEntries(sessionMetrics.map((m) => [m.session, m])) as Record<
    MealSessionKey,
    SessionScanMetric
  >;

  const regularOrModerate = sessionMetrics.filter((m) => m.attendancePercent >= 45);
  const sortedByUsage = [...sessionMetrics].sort(
    (a, b) => b.attendancePercent - a.attendancePercent
  );

  let recommendedPlan: MessPlanTier = "2 Meal";
  let recommendedSessions: MealSessionKey[] = ["Lunch", "Dinner"];

  const order: MealSessionKey[] = ["Breakfast", "Lunch", "Snacks", "Dinner"];
  if (regularOrModerate.length >= 4) {
    recommendedPlan = "4 Meal";
    recommendedSessions = [...order];
  } else if (regularOrModerate.length === 3) {
    recommendedPlan = "3 Meal";
    const topThree = sortedByUsage.slice(0, 3).map((m) => m.session);
    recommendedSessions = order.filter((s) => topThree.includes(s));
  } else {
    recommendedPlan = "2 Meal";
    const topTwo = sortedByUsage.slice(0, 2).map((m) => m.session);
    recommendedSessions = order.filter((s) => topTwo.includes(s));
  }

  const formatSessionsList = (list: MealSessionKey[]): string => {
    if (list.length === 4) return "All 4 Meals";
    if (list.length === 2) return `${list[0]} & ${list[1]}`;
    return `${list.slice(0, -1).join(", ")} & ${list[list.length - 1]}`;
  };

  const recommendedMealsLabel = formatSessionsList(recommendedSessions);
  const droppedSessions = sessionMetrics.filter(
    (m) => !recommendedSessions.includes(m.session)
  );
  const unusedMealsCount = droppedSessions.reduce((sum, m) => sum + m.missedScans, 0);
  const estimatedAnnualSavingsInr =
    recommendedPlan === currentPlan ? 0 : unusedMealsCount * MEAL_COST_PER_MEAL_INR;

  const bPct = byKey.Breakfast.attendancePercent;
  const lPct = byKey.Lunch.attendancePercent;
  const sPct = byKey.Snacks.attendancePercent;
  const dPct = byKey.Dinner.attendancePercent;

  const isLateRiserLunchDinnerPattern =
    recommendedPlan === "2 Meal" &&
    recommendedSessions.includes("Lunch") &&
    recommendedSessions.includes("Dinner") &&
    bPct < 40;

  let headline = `Recommended: ${recommendedPlan} Plan (${recommendedMealsLabel})`;
  let interpretation = "";
  let nextYearAction = `Select the ${recommendedPlan} Plan (${recommendedMealsLabel}) during next year's mess renewal.`;

  if (isLateRiserLunchDinnerPattern) {
    headline = `Switch to 2 Meal Plan (Lunch & Dinner) Next Year`;
    interpretation = `Scan & approval logs show low morning attendance (Breakfast ${bPct}%, Snacks ${sPct}%), while Lunch (${lPct}%) and Dinner (${dPct}%) are consistently approved. Switching from ${currentPlan} to 2 Meal (Lunch & Dinner) stops paying for unaccessed morning meals.`;
    nextYearAction = `Pick 2 Meal Plan (Lunch & Dinner) next academic year to save ~₹${estimatedAnnualSavingsInr.toLocaleString(
      "en-IN"
    )}/year.`;
  } else if (recommendedPlan === "3 Meal") {
    headline = `Switch to 3 Meal Plan (${recommendedMealsLabel})`;
    interpretation = `Your QR scan approvals are strong across 3 sessions (Breakfast ${bPct}%, Lunch ${lPct}%, Dinner ${dPct}%), while Snacks (${sPct}%) is mostly skipped. Upgrading to a 3 Meal Plan matches your routine cleanly.`;
  } else if (recommendedPlan === "4 Meal") {
    headline = `Keep Your 4 Meal Plan Next Year`;
    interpretation = `You consistently scan across all 4 sessions (Breakfast ${bPct}%, Lunch ${lPct}%, Snacks ${sPct}%, Dinner ${dPct}%), so the 4 Meal Plan delivers maximum value.`;
    nextYearAction = `Renew your 4 Meal Plan next year.`;
  } else {
    interpretation = `Scan history shows highest attendance for ${recommendedMealsLabel}. Choosing the ${recommendedPlan} Plan (${recommendedMealsLabel}) aligns your next-year plan with your real dining habits.`;
  }

  const confidencePercent = Math.min(
    97,
    Math.max(
      76,
      Math.round(
        60 +
          Math.abs(
            (sortedByUsage[0]?.attendancePercent || 80) -
              (sortedByUsage[3]?.attendancePercent || 20)
          ) *
            0.45
      )
    )
  );

  return {
    recommendedPlan,
    recommendedMealsLabel,
    currentPlan,
    confidencePercent,
    estimatedAnnualSavingsInr,
    unusedMealsCount,
    headline,
    interpretation,
    nextYearAction,
    sessionMetrics,
    source: "smart-analyzer",
  };
}

export function answerMealPlanQuestionLocally(
  question: string,
  rec: MealPlanRecommendation
): string {
  const q = question.toLowerCase();
  const byKey = Object.fromEntries(rec.sessionMetrics.map((m) => [m.session, m])) as Record<
    MealSessionKey,
    SessionScanMetric
  >;

  if (q.includes("save") || q.includes("money") || q.includes("cost") || q.includes("₹")) {
    return `You missed ${rec.unusedMealsCount} scheduled meals across your rarely used sessions (Breakfast: ${byKey.Breakfast.missedScans} missed, Snacks: ${byKey.Snacks.missedScans} missed). At ₹${MEAL_COST_PER_MEAL_INR}/meal, switching to the ${rec.recommendedPlan} Plan (${rec.recommendedMealsLabel}) saves roughly ₹${rec.estimatedAnnualSavingsInr.toLocaleString(
      "en-IN"
    )} per year.`;
  }

  if (q.includes("breakfast") || q.includes("morning") || q.includes("late")) {
    return `Your QR scan approvals show only ${byKey.Breakfast.approvedScans}/${byKey.Breakfast.totalScheduled} morning Breakfast scans (${byKey.Breakfast.attendancePercent}%), whereas Lunch (${byKey.Lunch.attendancePercent}%) and Dinner (${byKey.Dinner.attendancePercent}%) are regularly accessed. That is why a 2 Meal Plan (${rec.recommendedMealsLabel}) fits your morning schedule far better next year.`;
  }

  return `${rec.headline}. Based on your QR scan approvals — Breakfast ${byKey.Breakfast.attendancePercent}%, Lunch ${byKey.Lunch.attendancePercent}%, Snacks ${byKey.Snacks.attendancePercent}%, Dinner ${byKey.Dinner.attendancePercent}% — ${rec.nextYearAction}`;
}
