import { NextResponse } from "next/server";
import {
  PRIMARY_NVIDIA_MODEL,
  queryNvidiaWithFallback,
  extractJsonObject,
} from "@/lib/nvidiaAiClient";

interface WasteEntryInput {
  dishName: string;
  wastedKg: number;
  extraKg?: number;
  mealSession?: string;
  category?: string;
  notes?: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      action = "calculate_impact",
      dishName = "Mixed Dining Meal",
      extraQuantityKg = 0,
      wastedQuantityKg = 0,
      category = "Plate Waste",
      hallId = "BH-01-M-1",
      mealSession = "Lunch",
      additionalNotes = "",
      entries = [],
    } = body as {
      action?: string;
      dishName?: string;
      extraQuantityKg?: number;
      wastedQuantityKg?: number;
      category?: string;
      hallId?: string;
      mealSession?: string;
      additionalNotes?: string;
      entries?: WasteEntryInput[];
    };

    const wasteKgNum = Math.max(0, Number(wastedQuantityKg) || 0);
    const extraKgNum = Math.max(0, Number(extraQuantityKg) || 0);

    // ------------------------------------------------------------------
    // ACTION 1: CALCULATE PEOPLE FED BY AI (STRICTLY LLM-COMPUTED, NEVER DOUBLED)
    // ------------------------------------------------------------------
    if (action === "calculate_impact") {
      if (wasteKgNum <= 0 && (!entries || entries.length === 0)) {
        return NextResponse.json({
          success: true,
          source: "nvidia-nim",
          model: PRIMARY_NVIDIA_MODEL,
          peopleFed: 0,
          avgGramsPerPerson: 0,
          calculationBreakdown: "0 kg food wasted corresponds to 0 meals lost.",
          boardNotice: "Zero food waste recorded for this entry. Great job!",
          studentAppeal: "Thank you for helping keep our dining hall waste-free!",
          wasteKg: 0,
        });
      }

      const entriesSummary =
        Array.isArray(entries) && entries.length > 0
          ? entries
              .map(
                (e, i) =>
                  `${i + 1}. Dish: "${e.dishName}" | Wasted: ${e.wastedKg} kg | Session: ${
                    e.mealSession || "Meal"
                  } | Category: ${e.category || "Plate Waste"}${e.notes ? ` | Notes: ${e.notes}` : ""}`
              )
              .join("\n")
          : `1. Dish: "${dishName}" | Wasted: ${wasteKgNum} kg | Session: ${mealSession} | Category: ${category}${
              additionalNotes ? ` | Notes: ${additionalNotes}` : ""
            }`;

      const totalReportedKg =
        Array.isArray(entries) && entries.length > 0
          ? entries.reduce((sum, e) => sum + Math.max(0, Number(e.wastedKg) || 0), 0)
          : wasteKgNum;

      const systemPrompt =
        "You are an Institutional Nutrition & Food Sustainability Analyst for Lovely Professional University (LPU). " +
        "Your job is to accurately compute how many people could have eaten full meals from wasted university mess food.\n" +
        "CRITICAL RULES:\n" +
        "1. NEVER use a mechanical doubling rule (do NOT multiply kg by 2, e.g., 50 kg must NOT lazily become 100).\n" +
        "2. Instead, analyze the specific Indian dish(es), moisture/caloric/protein density, and realistic adult serving portion weight in grams per person:\n" +
        "   - Heavy rice + curry/dal combos typically require ~420g-480g per full adult meal.\n" +
        "   - Dry flatbreads (Roti/Paratha/Poori) + thick paneer/sabzi typically satisfy with ~340g-410g per meal.\n" +
        "   - Light breakfast/snacks (Poha/Idli/Chaat/Bread) weigh ~260g-340g per full serving.\n" +
        "   - Rich Biryani/Pulao + Raita meals average ~380g-440g per adult serving.\n" +
        "3. Exact math rule: 1 kg = 1,000 grams. Total wasted grams = wastedKg * 1000. Divide total grams by your dish-specific portionGramsPerPerson and round to a whole integer.\n" +
        "4. Return ONLY valid JSON with exact keys: " +
        '{"peopleFed": <integer>, "avgGramsPerPerson": <integer>, "calculationBreakdown": "<concise 1-2 sentence explanation showing exact grams math>", "boardNotice": "<ready-to-write dining hall whiteboard message without raw markdown fences>", "studentAppeal": "<2-sentence respectful appeal to students>"}.';

      const userPrompt = `Dining Hall: ${hallId}
Total Wasted Weight Reported: ${totalReportedKg} kg (${Math.round(totalReportedKg * 1000).toLocaleString()} grams)
Wasted Food Breakdown:
${entriesSummary}

Calculate realistically how many people could eat full wholesome meals from this exact wasted food, explain the portion size estimation, and write a dining hall menu board awareness notice.`;

      const aiRes = await queryNvidiaWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        1000,
        0.2
      );

      const parsed = extractJsonObject(aiRes.content);
      if (!parsed || typeof parsed.peopleFed !== "number") {
        throw new Error(`AI did not return valid JSON structure: ${aiRes.content.slice(0, 200)}`);
      }

      const peopleFed = Math.max(0, Math.round(parsed.peopleFed));
      const avgGramsPerPerson =
        typeof parsed.avgGramsPerPerson === "number" ? Math.round(parsed.avgGramsPerPerson) : undefined;
      const calculationBreakdown =
        typeof parsed.calculationBreakdown === "string"
          ? parsed.calculationBreakdown
          : `Calculated by ${aiRes.model} from ${totalReportedKg} kg of ${dishName}.`;
      const boardNotice =
        typeof parsed.boardNotice === "string"
          ? parsed.boardNotice
          : `Food Waste Alert (${hallId}): ${totalReportedKg} kg of ${dishName} wasted — enough to feed ${peopleFed} people.`;
      const studentAppeal =
        typeof parsed.studentAppeal === "string"
          ? parsed.studentAppeal
          : "Please take only what you can finish and respect every grain.";

      return NextResponse.json({
        success: true,
        source: "nvidia-nim",
        model: aiRes.model,
        peopleFed,
        avgGramsPerPerson,
        calculationBreakdown,
        boardNotice,
        studentAppeal,
        wasteKg: totalReportedKg,
        dishName,
      });
    }

    // ------------------------------------------------------------------
    // ACTION 2: GENERATE COMPLETE MENU BOARD AWARENESS SUMMARY WITH AI
    // ------------------------------------------------------------------
    if (action === "generate_awareness") {
      const entriesSummary =
        Array.isArray(entries) && entries.length > 0
          ? entries
              .map(
                (e, i) =>
                  `${i + 1}. ${e.dishName} (${e.mealSession || "Meal"}): ${e.wastedKg} kg wasted (${
                    e.category || "Plate Waste"
                  })`
              )
              .join("\n")
          : `1. ${dishName} (${mealSession}): ${wasteKgNum} kg wasted`;

      const totalReportedKg =
        Array.isArray(entries) && entries.length > 0
          ? Number(
              entries.reduce((sum, e) => sum + Math.max(0, Number(e.wastedKg) || 0), 0).toFixed(1)
            )
          : wasteKgNum;

      const systemPrompt =
        "You are the Campus Food Conservation & Social Impact Director at Lovely Professional University (LPU). " +
        "Analyze today's dining hall waste dishes and calculate realistically how many people could have filled their stomach with the wasted food. " +
        "Do NOT mechanically double kg by 2 — determine realistic Indian dish portion weights in grams per person (e.g. ~330g-470g depending on the actual dishes logged), remember 1 kg = 1,000 g, compute total people accurately, and generate a crisp, inspiring Dining Hall Menu Board notice.\n" +
        'Return ONLY valid JSON: {"peopleFed": <integer>, "avgGramsPerPerson": <integer>, "calculationBreakdown": "<1-2 sentence dish-weighted portion math>", "boardDisplayText": "<formatted multi-line notice ready for the dining hall entrance chalkboard>", "studentAppeal": "<short 2-sentence campus message>", "dailySlogan": "<short inspiring quote>"}.';

      const todayLabel = new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });

      const userPrompt = `Dining Hall: ${hallId}
Date: ${todayLabel}
Total Wasted Today: ${totalReportedKg} kg (${Math.round(totalReportedKg * 1000).toLocaleString()} grams)
Dishes Wasted Today:
${entriesSummary}
${additionalNotes ? `Additional Context: ${additionalNotes}` : ""}

Calculate the exact number of people who could eat with today's wasted food and write the Dining Hall Menu Board Awareness Notice.`;

      const aiRes = await queryNvidiaWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        1200,
        0.3
      );

      const parsed = extractJsonObject(aiRes.content);
      if (!parsed || typeof parsed.peopleFed !== "number") {
        throw new Error(`AI awareness response was not valid JSON: ${aiRes.content.slice(0, 200)}`);
      }

      const peopleFed = Math.max(0, Math.round(parsed.peopleFed));
      const avgGramsPerPerson =
        typeof parsed.avgGramsPerPerson === "number" ? Math.round(parsed.avgGramsPerPerson) : undefined;

      return NextResponse.json({
        success: true,
        source: "nvidia-nim",
        model: aiRes.model,
        peopleFed,
        avgGramsPerPerson,
        calculationBreakdown: parsed.calculationBreakdown || "",
        boardDisplayText: parsed.boardDisplayText || "",
        studentAppeal: parsed.studentAppeal || "",
        dailySlogan: parsed.dailySlogan || "",
        wasteKg: totalReportedKg,
      });
    }

    // ------------------------------------------------------------------
    // ACTION 3: REPURPOSE SURPLUS DISH & INGREDIENTS ADVISOR (NVIDIA AI)
    // ------------------------------------------------------------------
    const systemPrompt =
      "You are the Executive Master Chef and Food Sustainability Director for Lovely Professional University (LPU) dining halls. " +
      "Give practical, high-volume commercial kitchen repurposing instructions so kitchen staff know exactly which ingredients to add and how to safely prepare a delicious dish from extra/leftover cooked food. Be concise, well-structured, and completely practical (around 300-420 words).";

    const userPrompt = `Dining Hall: ${hallId}
Surplus / Extra Prepared Dish: ${dishName}
Surplus Quantity Available: ${extraKgNum > 0 ? extraKgNum : wasteKgNum} kg
Original Meal Session: ${mealSession}
${additionalNotes ? `Kitchen Notes: ${additionalNotes}` : ""}

Provide:
1. **Recommended Repurposed Dish**: Best high-demand mess dish to prepare with this leftover ${dishName}.
2. **Ingredients to Add**: Bullet list with realistic bulk quantities scaled for ${
      extraKgNum > 0 ? extraKgNum : wasteKgNum
    } kg.
3. **Commercial Preparation Steps**: 4-5 clear, actionable cooking steps.
4. **Food Safety & Temperature Rules**: Safe cooling, storage (< 4°C), and core reheating standard (>= 75°C).`;

    const aiRes = await queryNvidiaWithFallback(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      1800,
      0.3
    );

    return NextResponse.json({
      success: true,
      source: "nvidia-nim",
      model: aiRes.model,
      dishName,
      extraKg: extraKgNum,
      resultText: aiRes.content,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to process NVIDIA AI request";
    console.error("[waste-ai] Error:", message);
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 502 }
    );
  }
}
