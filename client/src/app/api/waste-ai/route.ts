import { NextResponse } from "next/server";
import {
  PRIMARY_NVIDIA_MODEL,
  queryNvidiaWithFallback,
  extractJsonObject,
} from "@/lib/nvidiaAiClient";

type FoodUnit = "kg" | "g" | "pieces" | "plates" | "loaves" | "liters";

interface WasteItemLine {
  item: string;
  quantity: number;
  unit: FoodUnit;
}

interface WasteEntryInput {
  dishName: string;
  wastedKg: number;
  extraKg?: number;
  mealSession?: string;
  category?: string;
  notes?: string;
}

interface UpcomingMenuSlotInput {
  slot: string;
  dishes: string[];
}

function normalizeUnit(raw?: string): FoodUnit {
  const clean = String(raw || "kg").toLowerCase().trim();
  if (clean === "g" || clean === "grams" || clean === "gm") return "g";
  if (clean === "pieces" || clean === "piece" || clean === "pcs" || clean === "slices") return "pieces";
  if (clean === "plates" || clean === "plate") return "plates";
  if (clean === "loaves" || clean === "loaf" || clean === "packets" || clean === "packet") return "loaves";
  if (clean === "liters" || clean === "liter" || clean === "l" || clean === "ltr") return "liters";
  return "kg";
}

function summarizeItemLines(lines: WasteItemLine[]): string {
  return lines
    .map((l) => {
      const q = Number(l.quantity) || 0;
      const itemText = l.item.trim();
      if (q > 0 && itemText) return `${q} ${l.unit} ${itemText}`;
      if (q > 0) return `${q} ${l.unit}`;
      return itemText;
    })
    .filter(Boolean)
    .join(", ");
}

function inspectLinesWeight(lines: WasteItemLine[]): {
  knownKg: number;
  hasCountable: boolean;
} {
  let knownKg = 0;
  let hasCountable = false;
  for (const l of lines) {
    const q = Math.max(0, Number(l.quantity) || 0);
    if (l.unit === "kg" || l.unit === "liters") {
      knownKg += q;
    } else if (l.unit === "g") {
      knownKg += q / 1000;
    } else if (q > 0) {
      hasCountable = true;
    }
  }
  return { knownKg: Number(knownKg.toFixed(2)), hasCountable };
}

function sanitizeCount(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fallback;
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
      wastedItems = "",
      extraItems = "",
      wastedEntries = [],
      surplusEntries = [],
      upcomingMenuContext = [],
      date = "",
    } = body as {
      action?: string;
      dishName?: string;
      extraQuantityKg?: number;
      wastedQuantityKg?: number;
      wastedKg?: number;
      extraKg?: number;
      wastedItems?: string;
      extraItems?: string;
      wastedEntries?: WasteItemLine[];
      surplusEntries?: WasteItemLine[];
      upcomingMenuContext?: UpcomingMenuSlotInput[];
      date?: string;
      category?: string;
      hallId?: string;
      mealSession?: string;
      additionalNotes?: string;
      entries?: WasteEntryInput[];
    };

    const wasteKgNum = Math.max(0, Number(body.wastedKg ?? wastedQuantityKg) || 0);
    const extraKgNum = Math.max(0, Number(body.extraKg ?? extraQuantityKg) || 0);

    // ------------------------------------------------------------------
    // ACTION 0: UNIFIED FORM ANALYSIS (MULTI-UNIT RANGE + MENU-AWARE TIPS)
    // ------------------------------------------------------------------
    if (action === "analyze_wastage_and_surplus") {
      const normalizedWastedLines: WasteItemLine[] =
        Array.isArray(wastedEntries) && wastedEntries.length > 0
          ? wastedEntries
              .map((l) => ({
                item: String(l?.item || "").trim(),
                quantity: Math.max(0, Number(l?.quantity) || 0),
                unit: normalizeUnit(l?.unit),
              }))
              .filter((l) => l.quantity > 0 || l.item.length > 0)
          : wasteKgNum > 0 || String(wastedItems || "").trim().length > 0
          ? [
              {
                item: String(wastedItems || dishName || `${mealSession} Meal`).trim(),
                quantity: wasteKgNum,
                unit: "kg",
              },
            ]
          : [];

      const normalizedSurplusLines: WasteItemLine[] =
        Array.isArray(surplusEntries) && surplusEntries.length > 0
          ? surplusEntries
              .map((l) => ({
                item: String(l?.item || "").trim(),
                quantity: Math.max(0, Number(l?.quantity) || 0),
                unit: normalizeUnit(l?.unit),
              }))
              .filter((l) => l.quantity > 0 || l.item.length > 0)
          : extraKgNum > 0 || String(extraItems || "").trim().length > 0
          ? [
              {
                item: String(extraItems || `${mealSession} Surplus`).trim(),
                quantity: extraKgNum,
                unit: "kg",
              },
            ]
          : [];

      const hasWaste = normalizedWastedLines.length > 0;
      const hasSurplus = normalizedSurplusLines.length > 0;

      if (!hasWaste && !hasSurplus) {
        return NextResponse.json(
          {
            success: false,
            error: "Please enter at least one wasted or surplus/excess food item.",
          },
          { status: 400 }
        );
      }

      const wasteMeta = inspectLinesWeight(normalizedWastedLines);
      const surplusMeta = inspectLinesWeight(normalizedSurplusLines);

      const wastedSummaryText = summarizeItemLines(normalizedWastedLines);
      const surplusSummaryText = summarizeItemLines(normalizedSurplusLines);

      const formatLinesForPrompt = (lines: WasteItemLine[], kindLabel: string): string => {
        if (lines.length === 0) return "None reported";
        return lines
          .map((l, idx) => {
            const isWeighed = l.unit === "kg" || l.unit === "g" || l.unit === "liters";
            const unitMeaning = isWeighed
              ? `THIS IS THE TOTAL COMBINED WEIGHT for "${l.item || mealSession + " items"}" — DO NOT multiply ${l.quantity} ${l.unit} by number of dishes listed`
              : `COUNTABLE UNIT (${l.unit}) — NEVER treat ${l.quantity} ${l.unit} as ${l.quantity} kg! Estimate realistic weight per ${l.unit} and realistic ${l.unit} per student`;
            return `${idx + 1}. ${l.quantity} ${l.unit} of "${l.item || kindLabel}" [${unitMeaning}]`;
          })
          .join("\n");
      };

      const menuLines =
        Array.isArray(upcomingMenuContext) && upcomingMenuContext.length > 0
          ? upcomingMenuContext
              .filter((s) => Array.isArray(s.dishes) && s.dishes.length > 0)
              .map((s) => `- ${s.slot}: ${s.dishes.join(", ")}`)
              .join("\n")
          : "No upcoming schedule provided; suggest standard Indian university mess repurposing dishes (cutlets, pakodas, fried rice, parathas, chaat, halwa).";

      const systemPrompt = `You are a Culinary & Mess Sustainability Analyst for an Indian university dining hall (LPU).
Calculate strictly from the EXACT quantities and units provided. NEVER copy numbers from any template or invent arbitrary large numbers!

CRITICAL UNIT & MATH RULES:
1. WEIGHED LINES (kg, g, liters):
   - A line like "50 kg of Dal Makhani, Steamed Rice, Roti" means 50 kg TOTAL COMBINED weight (50,000 grams total), NEVER 50 kg per dish.
   - A line like "10 kg of Idli-Sambhar" means 10 kg TOTAL weight (10,000 grams total).
   - 1 kg = 1,000 grams. 1 liter ≈ 1,000 grams.
2. COUNTABLE LINES (pieces, plates, loaves):
   - NEVER equate pieces/plates/loaves with kg! (e.g., 20 pieces of Missi Prantha is roughly ~2.0–2.6 kg at ~100–130g per paratha, NOT 20 kg!).
   - Typical Indian item reference weights:
     * Tandoori Roti / Chapati ≈ 35–45g each (student eats 3–5 rotis)
     * Missi Prantha / Stuffed Paratha / Bhatura / Poori ≈ 95–130g each (student eats 2–3 pieces)
     * Single Idli ≈ 55–70g (student eats 3–5 idlis); Bread slice ≈ 28–35g (4–6 slices); Full Bread Loaf ≈ 450–700g
     * Samosa / Veg Cutlet / Aloo Bonda ≈ 65–90g (student eats 2–3 pieces)
3. REALISTIC PEOPLE-FED RANGE (NEVER BLIND kg*2, NEVER IGNORE WEIGHT MATH):
   - Estimate how many students could eat full wholesome meals from the ${hasWaste ? "WASTED items" : "EXCESS items"}:
     * Heavy rice + curry + dal + roti combo meals: lighter student eats ~380–450g, hearty student eats ~550–650g.
     * Moisture-rich Idli-Sambhar / Khichdi / Curd Rice: lighter eats ~320–380g, hearty eats ~480–580g.
     * Dry snacks / Poha / Upma / Sandwiches: lighter eats ~240–320g, hearty eats ~380–460g.
   - Check your division BEFORE answering:
     peopleFedMin ≈ totalGrams / heavyPortionGrams
     peopleFedMax ≈ totalGrams / lightPortionGrams
     For example, 10 kg (10,000g) divided by ~330g–550g realistically feeds roughly eighteen to thirty people, NEVER hundreds!
     And 20 pieces of Missi Paratha divided by 2–3 per person feeds roughly six to ten people!
   - NEVER collapse to fixed 500g = 1 person, and ALWAYS check that totalGrams / peopleFedMax is at least ~220g for meal servings!
4. EXCESS / SURPLUS REUSE TIPS (ONLY IF SURPLUS ITEMS EXIST):
   - ${hasSurplus ? `Excess items reported: ${surplusSummaryText}.` : "No surplus entered — return empty arrays for menuConnections and surplusTips, and empty string for surplusPeopleNote."}
   - ${hasSurplus ? "Match the entered excess food against the Upcoming Mess Menu Schedule below (e.g. bread -> fresh breadcrumbs for Veg Cutlet / Pakoda; cooked rice -> fried rice / pulao; leftover paratha/roti -> bhurji/chaat/crisp strips; leftover dal -> dal paratha/kofta)." : ""}
   - ${hasSurplus ? "Give 3 to 5 realistic commercial kitchen tips scaled to the actual surplus weight/piece count, listing ingredients to add, step-by-step prep, and hygiene/temperature safety (< 4°C storage, >= 75°C reheating, untouched kitchen surplus only)." : ""}

Return ONLY valid JSON matching this schema (no markdown fences):
{
  "estimatedWastedKg": <number, exact total wasted weight in kg>,
  "estimatedExtraKg": <number, exact total surplus weight in kg (convert pieces realistically!)>,
  "lightPortionGrams": <integer, realistic light student meal grams for primary dishes>,
  "heavyPortionGrams": <integer, realistic hearty student meal grams for primary dishes>,
  "peopleFedMin": <integer>,
  "peopleFedMax": <integer>,
  "peopleFedTypical": <integer>,
  "portionInsight": "<2 plain-English sentences referencing actual dish weights/pieces and appetite range>",
  "boardNotice": "<1 concise dining hall notice board sentence strictly about WASTED food only (or surplus if zero waste) showing exact entered quantity/units and peopleFedMin–peopleFedMax range; do NOT mix surplus count into waste boardNotice>",
  "surplusPeopleNote": "<REQUIRED when surplus items are entered alongside waste: 1 accurate sentence showing roughly how many people the surplus items alone could feed (converting pieces properly); else empty string>",
  "menuConnections": [
    {
      "surplusItem": "<item>",
      "targetMenuDish": "<dish on upcoming menu>",
      "targetMealSlot": "<e.g. Today Snacks>",
      "recommendation": "<1-2 sentence kitchen instruction>"
    }
  ],
  "surplusTips": [
    {
      "title": "<concise practical tip title>",
      "menuMatchLabel": "<Upcoming Menu dish + slot or Kitchen Reuse Idea>",
      "whatToAdd": ["<ingredient + bulk qty>", "<ingredient 2>"],
      "howToMake": ["<step 1>", "<step 2>"],
      "foodSafety": "<concise storage/temp rule>"
    }
  ],
  "dailyAppeal": "<1 motivating sentence for students>"
}`;

      const userPrompt = `Dining Hall: ${hallId}
Date: ${date || new Date().toISOString().split("T")[0]}
Meal Type: ${mealSession}

Wasted Food Lines (known weighed total = ${wasteMeta.knownKg} kg):
${formatLinesForPrompt(normalizedWastedLines, `${mealSession} Waste`)}

Surplus / Excess Food Lines (known weighed total = ${surplusMeta.knownKg} kg):
${formatLinesForPrompt(normalizedSurplusLines, `${mealSession} Surplus`)}

Manager Notes: ${additionalNotes || "None"}

Upcoming Mess Menu Schedule:
${menuLines}`;

      const aiRes = await queryNvidiaWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        2000,
        0.15
      );

      const parsed = extractJsonObject(aiRes.content);
      if (!parsed || (typeof parsed.peopleFedMin !== "number" && typeof parsed.peopleFedTypical !== "number")) {
        throw new Error("AI response could not be parsed cleanly. Please try again.");
      }

      // Ground known kg from exact weighed lines so LLM never multiplies 50kg by dish count
      let estimatedWastedKg = Number(parsed.estimatedWastedKg) || 0;
      if (!wasteMeta.hasCountable && wasteMeta.knownKg > 0) {
        estimatedWastedKg = wasteMeta.knownKg;
      } else if (wasteMeta.knownKg > 0 && estimatedWastedKg < wasteMeta.knownKg) {
        estimatedWastedKg = wasteMeta.knownKg;
      } else if (!hasWaste) {
        estimatedWastedKg = 0;
      }
      estimatedWastedKg = Number(Math.max(0, estimatedWastedKg).toFixed(2));

      let estimatedExtraKg = Number(parsed.estimatedExtraKg) || 0;
      if (!surplusMeta.hasCountable && surplusMeta.knownKg > 0) {
        estimatedExtraKg = surplusMeta.knownKg;
      } else if (surplusMeta.knownKg > 0 && estimatedExtraKg < surplusMeta.knownKg) {
        estimatedExtraKg = surplusMeta.knownKg;
      } else if (!hasSurplus) {
        estimatedExtraKg = 0;
      }
      estimatedExtraKg = Number(Math.max(0, estimatedExtraKg).toFixed(2));

      // Physics sanity verification on peopleFedMin & peopleFedMax using LLM's own portion grams
      const primaryKg = hasWaste ? estimatedWastedKg : estimatedExtraKg;
      const primaryHasCountableOnly = hasWaste
        ? wasteMeta.hasCountable && wasteMeta.knownKg === 0
        : surplusMeta.hasCountable && surplusMeta.knownKg === 0;

      const lightPortionGrams = Math.min(550, Math.max(220, sanitizeCount(parsed.lightPortionGrams, 340)));
      const heavyPortionGrams = Math.min(780, Math.max(lightPortionGrams + 70, sanitizeCount(parsed.heavyPortionGrams, 520)));

      const rawMinVal = Math.max(0, Math.round(Math.min(Number(parsed.peopleFedMin ?? 0), Number(parsed.peopleFedMax ?? parsed.peopleFedMin ?? 0))));
      const rawMaxVal = Math.max(rawMinVal, Math.round(Math.max(Number(parsed.peopleFedMin ?? 0), Number(parsed.peopleFedMax ?? parsed.peopleFedMin ?? 0))));
      let peopleFedMin = rawMinVal;
      let peopleFedMax = rawMaxVal;
      let wasAdjustedBySanityGuard = false;

      if (primaryKg > 0) {
        const totalGrams = primaryKg * 1000;
        const impliedLightG = totalGrams / Math.max(1, peopleFedMax);
        const impliedHeavyG = totalGrams / Math.max(1, peopleFedMin);
        const minAllowedG = primaryHasCountableOnly ? 110 : 190;
        const maxAllowedG = primaryHasCountableOnly ? 1000 : 880;

        if (impliedLightG < minAllowedG || impliedHeavyG > maxAllowedG || peopleFedMax === 0) {
          peopleFedMin = Math.max(1, Math.floor(totalGrams / heavyPortionGrams));
          peopleFedMax = Math.max(peopleFedMin + (totalGrams >= 1500 ? 1 : 0), Math.ceil(totalGrams / lightPortionGrams));
          wasAdjustedBySanityGuard = true;
        }
      }

      const rawTypical = Number(parsed.peopleFedTypical ?? Math.round((peopleFedMin + peopleFedMax) / 2));
      const peopleFedTypical = Math.min(
        peopleFedMax,
        Math.max(peopleFedMin, Math.round(rawTypical))
      );

      const rangeDisplay =
        peopleFedMin === peopleFedMax
          ? `${peopleFedMin}`
          : `${peopleFedMin}–${peopleFedMax}`;

      const defaultBoardNotice = hasWaste
        ? `Today's ${mealSession} Food Waste (${wastedSummaryText}): Could feed approx. ${rangeDisplay} people.`
        : `Today's ${mealSession} Surplus (${surplusSummaryText}): Could serve approx. ${rangeDisplay} people.`;

      // Ensure boardNotice and portionInsight stay 100% consistent with validated bounds
      let boardNotice = String(parsed.boardNotice || "").trim();
      if (
        wasAdjustedBySanityGuard ||
        !boardNotice ||
        !boardNotice.includes(String(peopleFedMin)) ||
        !boardNotice.includes(String(peopleFedMax))
      ) {
        boardNotice = defaultBoardNotice;
      }

      let portionInsight = String(parsed.portionInsight || "").trim();
      if (
        wasAdjustedBySanityGuard &&
        (portionInsight.includes(String(rawMaxVal)) || portionInsight.includes(String(rawMinVal)))
      ) {
        portionInsight = `Estimated using realistic ${mealSession.toLowerCase()} serving sizes (~${lightPortionGrams}g light to ~${heavyPortionGrams}g hearty meal portions) for ${hasWaste ? wastedSummaryText : surplusSummaryText}.`;
      }

      const menuConnections = hasSurplus && Array.isArray(parsed.menuConnections)
        ? parsed.menuConnections
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
            .map((c) => ({
              surplusItem: String(c.surplusItem || surplusSummaryText || "Surplus Food"),
              targetMenuDish: String(c.targetMenuDish || "Kitchen Special"),
              targetMealSlot: String(c.targetMealSlot || "Upcoming Meal"),
              recommendation: String(c.recommendation || ""),
            }))
            .filter((c) => c.recommendation.trim().length > 0)
        : [];

      const surplusTips = hasSurplus && Array.isArray(parsed.surplusTips)
        ? parsed.surplusTips
            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
            .map((t) => ({
              title: String(t.title || "Kitchen Repurposing Idea"),
              menuMatchLabel: String(t.menuMatchLabel || "Kitchen Reuse"),
              whatToAdd: Array.isArray(t.whatToAdd)
                ? t.whatToAdd.map((x) => String(x)).filter(Boolean)
                : typeof t.whatToAdd === "string" && t.whatToAdd
                ? [t.whatToAdd]
                : [],
              howToMake: Array.isArray(t.howToMake)
                ? t.howToMake.map((x) => String(x)).filter(Boolean)
                : typeof t.howToMake === "string" && t.howToMake
                ? [t.howToMake]
                : [],
              foodSafety: String(
                t.foodSafety || "Use only untouched kitchen surplus stored covered below 4°C; reheat thoroughly above 75°C."
              ),
            }))
        : [];

      return NextResponse.json({
        success: true,
        estimatedWastedKg,
        estimatedExtraKg,
        wastedSummaryText,
        surplusSummaryText,
        peopleFedMin,
        peopleFedMax,
        peopleFedTypical,
        portionInsight,
        boardNotice,
        surplusPeopleNote: hasSurplus ? String(parsed.surplusPeopleNote || "") : "",
        hasSurplus,
        menuConnections,
        surplusTips,
        dailyAppeal: String(
          parsed.dailyAppeal || "Please take only what you can finish on your plate."
        ),
      });
    }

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
    const message = error instanceof Error ? error.message : "Failed to process AI request";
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
