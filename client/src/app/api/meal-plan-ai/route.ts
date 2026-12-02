import { NextResponse } from "next/server";
import { queryNvidiaWithFallback, extractJsonObject } from "@/lib/nvidiaAiClient";
import {
  analyzeMealHistoryLocally,
  answerMealPlanQuestionLocally,
  LiveScanRecord,
  MEAL_COST_PER_MEAL_INR,
  MessPlanTier,
  MonthlyMealAccessRow,
} from "@/lib/mealPlanAdvisor";

interface MealPlanAiRequestBody {
  action?: "recommend" | "chat";
  studentName?: string;
  currentPlan?: MessPlanTier;
  monthlyData?: MonthlyMealAccessRow[];
  liveScans?: LiveScanRecord[];
  question?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as MealPlanAiRequestBody;
    const {
      action = "recommend",
      studentName = "Student",
      currentPlan = "4 Meal",
      monthlyData = [],
      liveScans = [],
      question = "",
    } = body;

    const baseline = analyzeMealHistoryLocally({
      currentPlan,
      monthlyData,
      liveScans,
    });

    const scanMetricsSummary = baseline.sessionMetrics
      .map(
        (m) =>
          `- ${m.session}: ${m.approvedScans}/${m.totalScheduled} approved scans (${m.attendancePercent}%, ${m.missedScans} missed) [${m.statusTag}]`
      )
      .join("\n");

    if (action === "chat") {
      const trimmedQuestion = question.trim();
      if (!trimmedQuestion) {
        return NextResponse.json(
          { success: false, error: "Question is required for AI chat." },
          { status: 400 }
        );
      }

      try {
        const systemPrompt =
          "You are the LPU Mess Smart Meal Plan AI Advisor inside the student's Meal Analytics dashboard. " +
          "Interpret the student's QR scan and approval history accurately and concisely (2-4 sentences). " +
          "When morning Breakfast attendance is low while Lunch & Dinner are high, clearly recommend switching to the 2 Meal Plan (Lunch & Dinner) for next year and cite their exact attendance percentages and savings at ₹50/meal.";

        const userPrompt = `Student: ${studentName}
Current Mess Plan: ${baseline.currentPlan}
Computed Recommendation: ${baseline.recommendedPlan} (${baseline.recommendedMealsLabel})
Meal Access & Scan Approvals Summary:
${scanMetricsSummary}
Live Recent Scans Logged: ${liveScans.length}
Estimated Annual Savings: ₹${baseline.estimatedAnnualSavingsInr.toLocaleString("en-IN")} (${baseline.unusedMealsCount} unused meals @ ₹${MEAL_COST_PER_MEAL_INR}/meal)

Student Question: ${trimmedQuestion}`;

        const aiRes = await queryNvidiaWithFallback(
          [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          500,
          0.25
        );

        return NextResponse.json({
          success: true,
          source: "nvidia-nim",
          model: aiRes.model,
          reply: aiRes.content.trim(),
          recommendation: baseline,
        });
      } catch {
        return NextResponse.json({
          success: true,
          source: "smart-analyzer",
          reply: answerMealPlanQuestionLocally(trimmedQuestion, baseline),
          recommendation: baseline,
        });
      }
    }

    // Default action: "recommend"
    try {
      const systemPrompt =
        "You are an AI Meal Plan Advisor for Lovely Professional University (LPU) hostel mess students. " +
        "Analyze the student's QR meal scan approvals and missed meals across Breakfast, Lunch, Evening Snacks, and Dinner, and recommend the optimal mess plan (2 Meal, 3 Meal, or 4 Meal) for next year. " +
        "Specifically, if a student rarely attends morning Breakfast (and Snacks) but consistently attends Lunch & Dinner, recommend the 2 Meal Plan (Lunch & Dinner) so they stop wasting money on skipped mornings.\n" +
        'Return ONLY valid JSON with exact keys: {"recommendedPlan":"2 Meal"|"3 Meal"|"4 Meal","recommendedMealsLabel":"<e.g. Lunch & Dinner>","headline":"<max 9 words actionable recommendation>","interpretation":"<concise 2-sentence interpretation referencing exact Breakfast/Lunch/Dinner % and late morning pattern>","nextYearAction":"<1 short actionable sentence for next academic year>"}';

      const userPrompt = `Student: ${studentName}
Current Enrolled Plan: ${baseline.currentPlan}
Historical + Live Scan Approvals:
${scanMetricsSummary}
Skipped Meals on Unused Sessions: ${baseline.unusedMealsCount} meals (~₹${baseline.estimatedAnnualSavingsInr.toLocaleString("en-IN")}/year at ₹${MEAL_COST_PER_MEAL_INR}/meal)`;

      const aiRes = await queryNvidiaWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        600,
        0.2
      );

      const parsed = extractJsonObject(aiRes.content);
      if (!parsed) {
        return NextResponse.json({
          success: true,
          data: baseline,
        });
      }

      const planCandidate = parsed.recommendedPlan;
      const validPlan: MessPlanTier =
        planCandidate === "2 Meal" || planCandidate === "3 Meal" || planCandidate === "4 Meal"
          ? planCandidate
          : baseline.recommendedPlan;

      return NextResponse.json({
        success: true,
        data: {
          ...baseline,
          recommendedPlan: validPlan,
          recommendedMealsLabel:
            typeof parsed.recommendedMealsLabel === "string" && parsed.recommendedMealsLabel.trim()
              ? parsed.recommendedMealsLabel.trim()
              : baseline.recommendedMealsLabel,
          headline:
            typeof parsed.headline === "string" && parsed.headline.trim()
              ? parsed.headline.trim()
              : baseline.headline,
          interpretation:
            typeof parsed.interpretation === "string" && parsed.interpretation.trim()
              ? parsed.interpretation.trim()
              : baseline.interpretation,
          nextYearAction:
            typeof parsed.nextYearAction === "string" && parsed.nextYearAction.trim()
              ? parsed.nextYearAction.trim()
              : baseline.nextYearAction,
          source: "nvidia-nim" as const,
          model: aiRes.model,
        },
      });
    } catch {
      return NextResponse.json({
        success: true,
        data: baseline,
      });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to analyze meal plan";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}
