import fs from 'fs';
import https from 'https';
import path from 'path';
import tls from 'tls';
import { DayType } from '../models/DemandForecast';
import {
  detectDishUnit,
  estimateKgPerUnit,
  formatQtyWithUnit,
  MeasureUnit,
} from '../utils/dishUnits';
import type {
  DishHistoricalStats,
  PreviousDishContextItem,
  RecentMealContextItem,
} from './historyStore';

interface ModelAttemptConfig {
  model: string;
  extraBody: Record<string, unknown>;
}

const NVIDIA_API_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';

const MODEL_CHAIN: ModelAttemptConfig[] = [
  {
    model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
  },
  {
    model: 'minimaxai/minimax-m3.1-flash',
    extraBody: { reasoning_effort: 'low' },
  },
  {
    model: 'nvidia/nemotron-3.5-bolt-e4b',
    extraBody: {},
  },
];

let cachedFallbackKey: string | null = null;

export function getNvidiaApiKey(): string {
  const fromEnv = process.env.NVIDIA_API_KEY?.trim();
  if (fromEnv) return fromEnv;

  if (cachedFallbackKey !== null) return cachedFallbackKey;
  try {
    const clientEnvPath = path.resolve(__dirname, '../../../client/.env');
    if (fs.existsSync(clientEnvPath)) {
      const content = fs.readFileSync(clientEnvPath, 'utf-8');
      const match = content.match(/^NVIDIA_API_KEY\s*=\s*(.+)$/m);
      if (match && match[1]) {
        cachedFallbackKey = match[1].trim().replace(/^["']|["']$/g, '');
        return cachedFallbackKey;
      }
    }
  } catch {
    // ignore file lookup failure
  }
  cachedFallbackKey = '';
  return '';
}

function getTrustedCAs(): string[] | undefined {
  try {
    const tlsAny = tls as unknown as {
      getCACertificates?: (type: 'default' | 'system') => string[];
    };
    if (typeof tlsAny.getCACertificates === 'function') {
      const systemCAs = tlsAny.getCACertificates('system') || [];
      const defaultCAs = tlsAny.getCACertificates('default') || [];
      if (systemCAs.length > 0) {
        return [...defaultCAs, ...systemCAs];
      }
    }
  } catch {
    // Fallback to default CAs
  }
  return undefined;
}

function callNvidiaCompletion(
  apiKey: string,
  model: string,
  messages: { role: 'system' | 'user'; content: string }[],
  extraBody: Record<string, unknown>,
  maxTokens = 1400,
  temperature = 0.15
): Promise<{ content: string; model: string }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...extraBody,
    });

    const req = https.request(
      NVIDIA_API_ENDPOINT,
      {
        method: 'POST',
        ca: getTrustedCAs(),
        timeout: 22000,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let rawBody = '';
        res.on('data', (chunk) => {
          rawBody += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`NVIDIA API HTTP ${res.statusCode}: ${rawBody.slice(0, 200)}`));
            return;
          }
          try {
            const parsed = JSON.parse(rawBody);
            const msg = parsed.choices?.[0]?.message;
            const content =
              (typeof msg?.content === 'string' && msg.content.trim()) ||
              (typeof msg?.reasoning_content === 'string' && msg.reasoning_content.trim()) ||
              '';
            if (!content) {
              reject(new Error(`Empty response from ${model}`));
              return;
            }
            resolve({ content, model });
          } catch (err) {
            reject(err);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`NVIDIA API timeout on ${model}`));
    });
    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export interface LlmPredictInput {
  hallId: string;
  hallName: string;
  scheduleDate: string;
  mealType: string;
  dayType: DayType;
  calendarEvents: string[];
  weather: string;
  registeredStudents: number;
  willComeCount: number;
  notSureCount: number;
  mayNotComeCount: number;
  noResponseCount: number;
  dishes: string[];
  hasPreviousRecord: boolean;
  previousDate: string | null;
  previousWastageKg: number;
  previousPlateWasteKg: number;
  previousSurplusKg: number;
  previousShortageKg: number;
  previousFoodMadeKg: number;
  previousArrivedStudents: number;
  previousDishBreakdown: PreviousDishContextItem[];
  recentMeals: RecentMealContextItem[];
  dishHistoryStats: DishHistoricalStats[];
  learnedShowUpRate: number;
  showUpSampleCount: number;
  avgArrivedStudents: number;
  baseUncertaintyMargin90: number;
  closedLoopAdjustmentFactor: number;
  menuPopularityMultiplier: number;
}

export interface PredictedDishItem {
  dishName: string;
  unit: MeasureUnit;
  comboNote?: string;
  perHeadQty: number;
  predictedQty: number;
  popularity: 'Popular' | 'Regular' | 'Less Popular';
  tasteSignal: 'LIKED' | 'NEUTRAL' | 'DISLIKED' | 'NO_DATA';
  portionCheck: 'ABOVE_NORMAL' | 'BELOW_NORMAL' | 'NORMAL' | 'NO_DATA';
  perStudentGrams: number;
  foodQuantityPerHeadKg: number;
  safetyBufferRatio: number;
  closedLoopAdjustmentFactor: number;
  historicalSampleCount: number;
  predictedFoodKg: number;
  avgPlateWastePct: number;
}

export interface LlmPredictResult {
  modelSource: 'LLM_BOT' | 'FALLBACK_LOCAL' | 'NO_DATA';
  modelName: string;
  expectedStudents: number;
  headcountToCookFor: number;
  pollEstimate: number;
  reasoning: string;
  dishPrepPlans: PredictedDishItem[];
  note: string;
}

function normalizePopularityLabel(pop: string): 'Popular' | 'Regular' | 'Less Popular' {
  const lower = pop.toLowerCase();
  if (lower.includes('popular') && !lower.includes('less') && !lower.includes('low')) {
    return 'Popular';
  }
  if (lower.includes('less') || lower.includes('low') || lower.includes('unpopular')) {
    return 'Less Popular';
  }
  return 'Regular';
}

/**
 * Category-aware serving per student in the dish's native unit (pcs / Ltrs / kg),
 * used ONLY as an offline fallback when zero DB history exists and the LLM API is unreachable.
 */
function estimateFallbackPerHead(dishName: string, unit: MeasureUnit): number {
  const lower = dishName.toLowerCase();
  if (unit === 'pcs') {
    if (/\b(roti|chapati|poori|puri|idli|punugulu)\b/.test(lower)) return 3;
    if (/\b(prantha|paratha|bhatura|kulcha|bread|toast|gulab jamun|rasgulla|laddu|burfi|barfi|balushahi|bonda|bajji|vada|dahi bhalla)\b/.test(lower)) {
      return /\b(prantha|paratha|kulcha|bhatura|gulab jamun|rasgulla|bonda|bajji|vada)\b/.test(lower) ? 1.5 : 2;
    }
    return 1; // sandwich, samosa, kachauri, dabeli, vada pav, pav bhaji, banana, packed curd, butter sachet
  }
  if (unit === 'Ltrs') {
    if (/\b(raita|majjiga)\b/.test(lower)) return 0.08;
    if (/\b(kheer|custard)\b/.test(lower)) return 0.1;
    if (/\b(plain milk|milk dalia|ragi porridge)\b/.test(lower)) return 0.2;
    if (/\b(tea|chai|coffee|lemon water|rooh afza|aam panna|tang)\b/.test(lower)) return 0.15;
    return 0.15; // dal, sambhar, rasam, kadhi, rajma, chhole
  }
  // unit === 'kg'
  if (/\b(pickle|achaar|jam)\b/.test(lower)) return 0.015;
  if (/\b(chutney|ketchup|sauce|fryums|papad|dip)\b/.test(lower)) return 0.025;
  if (/\b(green salad|salad|pickled onion|sprouts|cut fruits)\b/.test(lower)) return 0.055;
  if (/\b(plain curd|halwa|sweet dalia)\b/.test(lower)) return 0.085;
  if (/\b(karela|ghiya|lauki|tinda|pumpkin|poriyal|vepudu|bhujia|fry|dry|methi)\b/.test(lower)) {
    return 0.095;
  }
  if (/\b(biryani|pulao|rice|khichdi|pongal|bisi bele|puliyodharai|chitranna|khuska|noodles|macaroni|upma|poha|tomato bath)\b/.test(lower)) {
    return 0.185;
  }
  return 0.135;
}

function getDishStat(input: LlmPredictInput, dishName: string): DishHistoricalStats {
  const found = input.dishHistoryStats.find(
    (s) => s.dishName.trim().toLowerCase() === dishName.trim().toLowerCase()
  );
  if (found) return found;
  const detected = detectDishUnit(dishName);
  return {
    dishName,
    unit: detected.unit,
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

function computeNoDataResult(input: LlmPredictInput): LlmPredictResult {
  return {
    modelSource: 'NO_DATA',
    modelName: 'awaiting-live-data',
    expectedStudents: 0,
    headcountToCookFor: 0,
    pollEstimate: 0,
    reasoning: 'Waiting for student poll votes or past meal records.',
    dishPrepPlans: input.dishes.map((dishName) => {
      const stat = getDishStat(input, dishName);
      return {
        dishName,
        unit: stat.unit,
        ...(stat.comboNote ? { comboNote: stat.comboNote } : {}),
        perHeadQty: 0,
        predictedQty: 0,
        popularity: 'Regular',
        tasteSignal: stat.tasteSignal,
        portionCheck: stat.portionCheck,
        perStudentGrams: 0,
        foodQuantityPerHeadKg: 0,
        safetyBufferRatio: stat.safetyBufferRatio,
        closedLoopAdjustmentFactor: stat.closedLoopAdjustmentFactor,
        historicalSampleCount: stat.sampleCount,
        predictedFoodKg: 0,
        avgPlateWastePct: stat.avgPlateWastePct,
      };
    }),
    note: 'No student poll responses or past same-meal records found yet.',
  };
}

function computePollEstimate(input: LlmPredictInput): number {
  if (input.willComeCount <= 0) return 0;
  if (input.learnedShowUpRate > 0) {
    return Math.min(
      input.registeredStudents,
      Math.round(input.willComeCount * input.learnedShowUpRate)
    );
  }
  return Math.min(input.registeredStudents, input.willComeCount);
}

/**
 * `rawLlmUnitValue` is in the LLM's natural schema unit:
 * - unit === 'pcs'  -> pieces per student (0.5..8)
 * - unit === 'Ltrs' -> ml per student (30..400)
 * - unit === 'kg'   -> g per student (10..400)
 */
function buildFinalDishPlan(
  dishName: string,
  popularity: 'Popular' | 'Regular' | 'Less Popular',
  rawLlmUnitValue: number | null,
  headcountToCookFor: number,
  stat: DishHistoricalStats
): PredictedDishItem {
  const unit: MeasureUnit = stat.unit;
  const kgPerUnit = estimateKgPerUnit(dishName, unit);
  let perHeadQty = 0;

  if (headcountToCookFor > 0) {
    const dbBaseQty =
      stat.avgConsumedPerHeadQty > 0
        ? stat.avgConsumedPerHeadQty
        : stat.avgServedPerHeadQty > 0
        ? stat.avgServedPerHeadQty
        : 0;

    let llmNativeQty: number | null = null;
    if (rawLlmUnitValue !== null && Number.isFinite(rawLlmUnitValue)) {
      if (unit === 'pcs' && rawLlmUnitValue >= 0.5 && rawLlmUnitValue <= 8) {
        llmNativeQty = rawLlmUnitValue;
      } else if (unit === 'Ltrs' && rawLlmUnitValue >= 20 && rawLlmUnitValue <= 450) {
        llmNativeQty = rawLlmUnitValue / 1000;
      } else if (unit === 'kg' && rawLlmUnitValue >= 10 && rawLlmUnitValue <= 450) {
        llmNativeQty = rawLlmUnitValue / 1000;
      }
    }

    if (dbBaseQty > 0) {
      const adj = stat.closedLoopAdjustmentFactor > 0 ? stat.closedLoopAdjustmentFactor : 1.0;
      const minBound = unit === 'pcs' ? 0.5 : 0.01;
      const maxBound = unit === 'pcs' ? 8 : 0.45;
      const dbTarget = clamp(dbBaseQty * adj, minBound, maxBound);
      if (llmNativeQty !== null) {
        perHeadQty = clamp(llmNativeQty, dbTarget * 0.88, dbTarget * 1.12);
      } else {
        perHeadQty = dbTarget;
      }
    } else if (llmNativeQty !== null) {
      perHeadQty = llmNativeQty;
    } else {
      perHeadQty = estimateFallbackPerHead(dishName, unit);
    }
  }

  const roundedPerHeadQty =
    unit === 'pcs' ? Number(perHeadQty.toFixed(1)) : Number(perHeadQty.toFixed(3));
  const effectiveBuffer = stat.safetyBufferRatio > 0 ? stat.safetyBufferRatio : 1.0;

  // Deterministic math: NEVER trust LLM mental multiplication for total quantity
  const predictedQty =
    headcountToCookFor > 0
      ? unit === 'pcs'
        ? Math.round(headcountToCookFor * roundedPerHeadQty * effectiveBuffer)
        : Number((headcountToCookFor * roundedPerHeadQty * effectiveBuffer).toFixed(1))
      : 0;

  const foodQuantityPerHeadKg = Number((roundedPerHeadQty * kgPerUnit).toFixed(3));
  const perStudentGrams = Math.round(foodQuantityPerHeadKg * 1000);
  const predictedFoodKg = Number((predictedQty * kgPerUnit).toFixed(1));

  return {
    dishName,
    unit,
    ...(stat.comboNote ? { comboNote: stat.comboNote } : {}),
    perHeadQty: roundedPerHeadQty,
    predictedQty,
    popularity,
    tasteSignal: stat.tasteSignal,
    portionCheck: stat.portionCheck,
    perStudentGrams,
    foodQuantityPerHeadKg,
    safetyBufferRatio: stat.safetyBufferRatio,
    closedLoopAdjustmentFactor: stat.closedLoopAdjustmentFactor,
    historicalSampleCount: stat.sampleCount,
    predictedFoodKg,
    avgPlateWastePct: stat.avgPlateWastePct,
  };
}

function computeDeterministicFallback(input: LlmPredictInput): LlmPredictResult {
  const totalResponses = input.willComeCount + input.notSureCount + input.mayNotComeCount;
  const pollEstimate = computePollEstimate(input);

  if (totalResponses === 0 && input.avgArrivedStudents === 0 && input.previousArrivedStudents === 0) {
    return computeNoDataResult(input);
  }

  let baseExpected = 0;
  let reasoning = '';
  if (totalResponses > 0) {
    const showUpWeight = input.learnedShowUpRate > 0 ? input.learnedShowUpRate : 1.0;
    const fromYes = input.willComeCount * showUpWeight;
    // Account for uncertain voters based on context when offline
    const notSureShare =
      input.dayType === 'HOLIDAY'
        ? 0.15
        : input.dayType === 'EVENT' || input.dayType === 'EXAM'
        ? 0.65
        : input.weather === 'RAINY'
        ? 0.25
        : 0.45;
    const fromNotSure = input.notSureCount * notSureShare;
    baseExpected = fromYes + fromNotSure;

    const dayFactor =
      input.dayType === 'HOLIDAY'
        ? 0.78
        : input.dayType === 'EVENT'
        ? 1.07
        : input.dayType === 'EXAM'
        ? 1.04
        : input.dayType === 'WEEKEND'
        ? input.mealType === 'BREAKFAST'
          ? 0.85
          : 0.96
        : 1.0;
    const weatherFactor =
      input.weather === 'RAINY'
        ? 0.9
        : input.weather === 'COLD'
        ? input.mealType === 'BREAKFAST' || input.mealType === 'DINNER'
          ? 1.04
          : 1.0
        : input.weather === 'HOT' && input.mealType === 'SNACKS'
        ? 0.94
        : 1.0;
    baseExpected *= dayFactor * weatherFactor;
    reasoning = `Offline estimate from ${input.willComeCount} will-come + ${input.notSureCount} not-sure voters adjusted for ${input.dayType} day and ${input.weather} weather.`;
  } else if (input.avgArrivedStudents > 0) {
    baseExpected = input.avgArrivedStudents;
    reasoning = `Offline estimate from average recent arrival count (${input.avgArrivedStudents}).`;
  } else {
    baseExpected = input.previousArrivedStudents;
    reasoning = `Offline estimate from previous meal arrival count (${input.previousArrivedStudents}).`;
  }

  // Only apply historical menu popularity multiplier when learned from DB
  if (input.menuPopularityMultiplier > 0) {
    baseExpected *= input.menuPopularityMultiplier;
  }

  let expectedStudents = Math.max(
    0,
    Math.min(input.registeredStudents, Math.round(baseExpected))
  );
  if (input.showUpSampleCount === 0 && input.avgArrivedStudents === 0 && totalResponses > 0) {
    const realisticCap = input.willComeCount + input.notSureCount;
    expectedStudents = Math.min(expectedStudents, realisticCap > 0 ? realisticCap : totalResponses);
  }
  const headcountToCookFor = Math.min(
    input.registeredStudents,
    expectedStudents + Math.max(0, input.baseUncertaintyMargin90)
  );

  const dishPrepPlans = input.dishes.map((dishName) => {
    const stat = getDishStat(input, dishName);
    const pop: 'Popular' | 'Regular' | 'Less Popular' =
      stat.tasteSignal === 'LIKED'
        ? 'Popular'
        : stat.tasteSignal === 'DISLIKED'
        ? 'Less Popular'
        : 'Regular';
    return buildFinalDishPlan(dishName, pop, null, headcountToCookFor, stat);
  });

  return {
    modelSource: 'FALLBACK_LOCAL',
    modelName: 'db-history-calculator',
    expectedStudents,
    headcountToCookFor,
    pollEstimate,
    reasoning,
    dishPrepPlans,
    note: 'Calculated from live poll counts, context adjustments, and same-meal database history.',
  };
}

export async function predictCookingPlanWithLlm(
  input: LlmPredictInput
): Promise<LlmPredictResult> {
  const totalResponses = input.willComeCount + input.notSureCount + input.mayNotComeCount;
  if (totalResponses === 0 && input.avgArrivedStudents === 0 && input.previousArrivedStudents === 0) {
    return computeNoDataResult(input);
  }

  const apiKey = getNvidiaApiKey();
  const fallback = computeDeterministicFallback(input);
  if (!apiKey) {
    return fallback;
  }

  const recentMealsText =
    input.recentMeals.length > 0
      ? input.recentMeals
          .map(
            (m) =>
              `${m.date}: arrived=${m.arrivedStudents}, made=${m.foodMadeKg}kg, served=${m.foodServedKg}kg, surplus=${m.kitchenSurplusKg}kg, shortage=${m.shortageKg}kg, plateWaste=${m.plateWasteKg}kg`
          )
          .join('\n  ')
      : 'None (0 historical meals recorded for this hall and meal type)';

  const dishStatsText = input.dishHistoryStats
    .map((s) => {
      const schemaUnit = s.unit === 'pcs' ? 'pcs' : s.unit === 'Ltrs' ? 'ml' : 'g';
      if (s.sampleCount === 0) {
        return `- ${s.dishName} [unit=${s.unit}, return perStudentValue in ${schemaUnit}]: no past records yet`;
      }
      const servedDesc =
        s.unit === 'pcs'
          ? `${s.avgServedPerHeadQty.toFixed(1)} pcs`
          : s.unit === 'Ltrs'
          ? `${Math.round(s.avgServedPerHeadQty * 1000)} ml`
          : `${Math.round(s.avgServedPerHeadQty * 1000)} g`;
      const consumedDesc =
        s.unit === 'pcs'
          ? `${s.avgConsumedPerHeadQty.toFixed(1)} pcs`
          : s.unit === 'Ltrs'
          ? `${Math.round(s.avgConsumedPerHeadQty * 1000)} ml`
          : `${Math.round(s.avgConsumedPerHeadQty * 1000)} g`;
      return (
        `- ${s.dishName} [unit=${s.unit}, return perStudentValue in ${schemaUnit}]: samples=${s.sampleCount}, avgServedPerHead=${servedDesc}, avgConsumedPerHead=${consumedDesc}, plateWaste=${s.avgPlateWastePct}%, surplusKg=${s.totalSurplusKg}, shortageKg=${s.totalShortageKg}, tasteSignal=${s.tasteSignal}, adjustFactor=${s.closedLoopAdjustmentFactor}`
      );
    })
    .join('\n');

  const calendarNote =
    input.calendarEvents.length > 0
      ? `${input.dayType} (${input.calendarEvents.join('; ')})`
      : input.dayType;

  const systemPrompt =
    'You are a real-world Campus Hostel Mess Kitchen Demand Planner LLM. ' +
    'You MUST reason carefully from live student polls, calendar day type, weather, menu appeal, and same-meal-type DB history. ' +
    'IMPORTANT: Do NOT lazily echo willComeCount verbatim! Every change in notSureCount, dayType, weather, mealType, or menu appeal MUST realistically move expectedStudents.\n' +
    'Rules:\n' +
    '1. Step-by-step headcount estimation (compute willComeAdjusted, notSureExpected, then expectedStudents = clamp(0, registeredStudents, willComeAdjusted + notSureExpected)):\n' +
    '   - Start from willComeCount (multiplied by learnedShowUpRate if learnedShowUpRate > 0).\n' +
    '   - Adjust for Day Type:\n' +
    '     * REGULAR: baseline turnout from willCome (most attend, slight drop if boring menu).\n' +
    '     * HOLIDAY: significant drop because hostel students travel home or dine out (reduce willComeAdjusted noticeably below willComeCount—roughly 15% to 25% lower—and keep notSureExpected very low).\n' +
    '     * WEEKEND: breakfast drops noticeably; lunch/dinner slightly lower unless special dishes.\n' +
    '     * EXAM: steady/high attendance on campus (students eat quickly at the mess; include a healthy share of notSure).\n' +
    '     * EVENT: high campus presence (include a large share of notSure voters, especially for popular dishes).\n' +
    '   - Adjust for Weather:\n' +
    '     * RAINY: noticeable drop in walk-in attendance (students avoid walking in rain).\n' +
    '     * COLD: slight increase for hot Breakfast/Dinner and warm dishes/snacks.\n' +
    '     * HOT: slight drop for heavy afternoon Snacks/Lunch.\n' +
    '     * CLEAR: neutral.\n' +
    '   - Count a realistic subset of notSureCount (not 0 when notSureCount > 0!). For example, on CLEAR REGULAR day roughly half or a solid fraction of notSure come; fewer on HOLIDAY/RAINY; more on EVENT/EXAM or popular menus.\n' +
    '   - Treat mayNotComeCount as unlikely to eat; do NOT invent phantom walk-ins from noResponseCount unless recentMeals actually prove students attend without voting.\n' +
    '   - If no poll votes exist, rely on recentMeals avgArrivedStudents adjusted for dayType, weather, and menu.\n' +
    '2. Decide each dish popularity ("Popular", "Regular", or "Less Popular") from Indian hostel preferences and dish history (low plate waste / shortages -> Popular; high plate waste / surplus -> Less Popular).\n' +
    '3. Predict perStudentValue in the exact unit specified for EACH dish:\n' +
    '   - If dish says [unit=pcs, return perStudentValue in pcs]: pieces per student (range 0.5..8):\n' +
    '     * Roti / chapati / poori / idli / punugulu: 3 pcs\n' +
    '     * Prantha / paratha / bhatura / kulcha / gulab jamun / rasgulla / bonda / bajji / vada: 1-2 pcs\n' +
    '     * Bread slices: 2 pcs; Sandwich / toast / samosa / kachauri / dabeli / vada pav / pav bhaji / banana / packed curd / butter sachet: 1 pc\n' +
    '   - If dish says [unit=Ltrs, return perStudentValue in ml]: milliliters per student (range 20..400):\n' +
    '     * Raita / majjiga pulusu: 70-100 ml\n' +
    '     * Kheer / custard: 90-120 ml\n' +
    '     * Dal / sambhar / rasam / kadhi / rajma / chhole / tea / coffee / lemon water / rooh afza / tang: 140-170 ml\n' +
    '     * Plain milk / milk dalia / ragi porridge: 180-220 ml\n' +
    '   - If dish says [unit=kg, return perStudentValue in g]: grams cooked weight per student (range 10..400):\n' +
    '     * Pickle / jam: 15-25 g; Chutney / ketchup / sauce / fryums: 20-35 g\n' +
    '     * Green salad / pickled onion / sprouts / cut fruits: 45-70 g\n' +
    '     * Plain curd / halwa / sweet dalia: 75-110 g\n' +
    '     * Dry sabzi / poriyal / bhujia: 85-120 g\n' +
    '     * Paneer / gravy curry / veg masala: 130-165 g\n' +
    '     * Rice / pulao / biryani / pongal / khichdi / noodles / macaroni / upma / poha: 170-210 g\n' +
    '   - If a dish has avgConsumedPerHead / avgServedPerHead in its history, stay closely anchored to it.\n' +
    '4. Return ONLY valid JSON with no markdown or extra prose. The backend computes total quantity deterministically from headcount * perStudentValue * buffer.';

  const userPrompt = `Predict expected attendance and realistic cooked grams per student:
- Dining Hall: ${input.hallName} (${input.hallId}) | Registered Students: ${input.registeredStudents}
- Meal & Date: ${input.mealType} on ${input.scheduleDate}
- Calendar Day Type: ${calendarNote}
- Weather: ${input.weather}
- Live Student Poll: willCome=${input.willComeCount}, notSure=${input.notSureCount}, mayNotCome=${input.mayNotComeCount}, noResponse=${input.noResponseCount}
- Learned Show-Up Rate (same hall & meal, 0 if no history): ${input.learnedShowUpRate} (samples=${input.showUpSampleCount})
- Average Arrived Students (recent same meals, 0 if no history): ${input.avgArrivedStudents}
- Historical Menu Popularity Multiplier (0 if no history): ${input.menuPopularityMultiplier}
- Past Same-Meal Records (last up to 6):
  ${recentMealsText}
- Today's Menu Dishes & Same-Meal History:
${dishStatsText}

Respond ONLY with JSON matching this schema (fill reasoning fields BEFORE expectedStudents; respect the integer ranges strictly):
{
  "willComeAdjusted": <integer 0..${input.registeredStudents}>,
  "notSureExpected": <integer 0..${input.notSureCount}>,
  "reasoning": "<1 concise sentence citing dayType, weather, notSure, and any history>",
  "expectedStudents": <integer equal to willComeAdjusted + notSureExpected>,
  "dishes": [
    {
      "dishName": "<exact dish name from Menu>",
      "popularity": "Popular" | "Regular" | "Less Popular",
      "perStudentValue": <number in the exact unit specified for that dish (pcs for pcs, ml for Ltrs, g for kg)>
    }
  ]
}`;

  for (const cfg of MODEL_CHAIN) {
    try {
      const res = await callNvidiaCompletion(
        apiKey,
        cfg.model,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        cfg.extraBody,
        1400,
        0.15
      );

      const parsed = extractJsonObject(res.content);
      if (!parsed || !Array.isArray(parsed.dishes)) continue;

      const expRaw = Number(parsed.expectedStudents);
      const willAdjRaw = Number(parsed.willComeAdjusted);
      const notSureExpRaw = Number(parsed.notSureExpected);

      let expectedStudents: number;
      if (Number.isFinite(willAdjRaw) && Number.isFinite(notSureExpRaw)) {
        const clampedWill = clamp(Math.round(willAdjRaw), 0, input.registeredStudents);
        const clampedNotSure = clamp(Math.round(notSureExpRaw), 0, input.notSureCount);
        expectedStudents = Math.min(input.registeredStudents, clampedWill + clampedNotSure);
      } else if (Number.isFinite(expRaw) && expRaw >= 0) {
        expectedStudents = Math.min(input.registeredStudents, Math.round(expRaw));
      } else {
        expectedStudents = fallback.expectedStudents;
      }

      // Guard against contradictory HOLIDAY output when there is zero DB history overriding it
      if (
        input.dayType === 'HOLIDAY' &&
        input.showUpSampleCount === 0 &&
        input.avgArrivedStudents === 0 &&
        input.willComeCount > 0 &&
        expectedStudents >= input.willComeCount
      ) {
        continue;
      }

      // Guard against phantom walk-ins when there is zero DB history showing non-responders attend
      if (input.showUpSampleCount === 0 && input.avgArrivedStudents === 0 && totalResponses > 0) {
        const realisticCap = input.willComeCount + input.notSureCount;
        expectedStudents = Math.min(expectedStudents, realisticCap > 0 ? realisticCap : totalResponses);
      }

      const headcountToCookFor = Math.min(
        input.registeredStudents,
        expectedStudents + Math.max(0, input.baseUncertaintyMargin90)
      );

      const reasoning =
        typeof parsed.reasoning === 'string' && parsed.reasoning.trim()
          ? parsed.reasoning.trim().slice(0, 260)
          : `Estimated from ${input.willComeCount} will-come, ${input.notSureCount} not-sure, ${input.dayType} day, and ${input.weather} weather.`;

      const parsedDishes = parsed.dishes as Record<string, unknown>[];
      const plans: PredictedDishItem[] = input.dishes.map((dishName) => {
        const match = parsedDishes.find(
          (item) =>
            typeof item?.dishName === 'string' &&
            item.dishName.trim().toLowerCase() === dishName.trim().toLowerCase()
        );
        const stat = getDishStat(input, dishName);
        if (!match) {
          const pop: 'Popular' | 'Regular' | 'Less Popular' =
            stat.tasteSignal === 'LIKED'
              ? 'Popular'
              : stat.tasteSignal === 'DISLIKED'
              ? 'Less Popular'
              : 'Regular';
          return buildFinalDishPlan(dishName, pop, null, headcountToCookFor, stat);
        }

        const popularity = normalizePopularityLabel(String(match.popularity || 'Regular'));
        const valRaw = Number(match.perStudentValue ?? match.perStudentGrams);
        const validVal = Number.isFinite(valRaw) ? valRaw : null;
        return buildFinalDishPlan(dishName, popularity, validVal, headcountToCookFor, stat);
      });

      return {
        modelSource: 'LLM_BOT',
        modelName: res.model,
        expectedStudents,
        headcountToCookFor,
        pollEstimate: computePollEstimate(input),
        reasoning,
        dishPrepPlans: plans,
        note: 'Calculated by live AI using poll votes, calendar day type, weather, and same-meal database history.',
      };
    } catch {
      // Try next fallback model
    }
  }

  return fallback;
}

export interface ExcessFoodInputItem {
  dishName: string;
  unit: MeasureUnit;
  surplusQty: number;
}

export interface ExcessReuseTip {
  dishName: string;
  surplusDisplay: string;
  suggestedDish: string;
  howToUse: string;
  bestFor: 'Next Meal' | 'Staff Meal' | 'Future Menu';
  storageTip: string;
}

function buildFallbackReuseTip(item: ExcessFoodInputItem): ExcessReuseTip {
  const lower = item.dishName.toLowerCase();
  const surplusDisplay = formatQtyWithUnit(item.surplusQty, item.unit);

  if (/\b(bread|toast|sandwich|kulcha|pav)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Breadcrumbs for Veg Cutlets / Bread Upma',
      howToUse:
        'Dry and grind excess bread into breadcrumbs for coating cutlets or tikkis, or toss diced bread with spices for staff breakfast bread upma.',
      bestFor: 'Future Menu',
      storageTip: 'Keep dry in airtight bags for breadcrumbs, or refrigerate fresh loaves and use within 24 hours.',
    };
  }
  if (/\b(roti|chapati|prantha|paratha|missi|poori|bhatura)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Masala Roti Noodles / Roti Upma / Churma',
      howToUse:
        'Cut into thin strips and stir-fry with onions, capsicum, and soy/tomato sauce for staff snacks, or crush sweet for churma.',
      bestFor: 'Staff Meal',
      storageTip: 'Cool completely, store covered in the chiller, and reheat thoroughly before serving.',
    };
  }
  if (/\b(rice|pulao|biryani|khuska|pongal)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Lemon Rice / Fried Rice / Curd Rice',
      howToUse:
        'Temper cooled rice with curry leaves, lemon juice, and mustard seeds, or stir-fry with seasonal veggies for the next meal or staff dining.',
      bestFor: 'Next Meal',
      storageTip: 'Cool quickly in shallow trays and refrigerate under 5°C; reheat piping hot once only.',
    };
  }
  if (/\b(idli|dosa|uthappam|vada)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Masala Fried Idli / Idli Upma / Vada Chaat',
      howToUse:
        'Cube or crumble leftover idlis and sauté with mustard seeds, onions, and podi/sambhar masala as a quick evening snack.',
      bestFor: 'Staff Meal',
      storageTip: 'Refrigerate covered and use within 24 hours.',
    };
  }
  if (/\b(dal|rajma|chhole|chole|chana|sambhar|pappu|rasam|kadhi)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Stuffed Dal Paratha / Thickened Gravy / Khichdi Base',
      howToUse:
        'Reduce excess dal or chana on low heat with atta/spices to make protein-rich stuffed parathas, or fold into khichdi/soup for staff meals.',
      bestFor: 'Next Meal',
      storageTip: 'Chill promptly in covered steel containers and bring to a full boil before serving.',
    };
  }
  if (/\b(paneer|sabzi|veg|aloo|matar|gobhi|gobi|bhindi|mushroom|kofta|poriyal|fry)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Veg Cutlets / Stuffed Paratha / Sandwich Filling',
      howToUse:
        'Mash and bind excess cooked vegetables with boiled potato and spices to prepare crispy cutlets, toasted sandwiches, or kathi roll fillings.',
      bestFor: 'Future Menu',
      storageTip: 'Strain extra oil/gravy, refrigerate under 5°C, and reuse within 24 hours.',
    };
  }
  if (/\b(raita|curd|milk|kheer|custard)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Kadhi Base / Buttermilk / Smoothie Base',
      howToUse:
        'Blend slightly sour curd or plain raita into Punjabi kadhi for the next lunch menu, or dilute lightly as spiced buttermilk for staff.',
      bestFor: 'Next Meal',
      storageTip: 'Keep refrigerated immediately and discard if odour or separation develops.',
    };
  }
  if (/\b(sweet|gulab|jamun|rasgulla|halwa|burfi|laddu|balushahi)\b/.test(lower)) {
    return {
      dishName: item.dishName,
      surplusDisplay,
      suggestedDish: 'Sweet Kheer Garnish / Rabri Trifle / Staff Dessert',
      howToUse:
        'Portion out cleanly for the staff meal or chop/crumble excess sweets as a rich topping for custard, kheer, or future dessert bowls.',
      bestFor: 'Staff Meal',
      storageTip: 'Store sealed and chilled; keep syrup-soaked sweets refrigerated.',
    };
  }
  return {
    dishName: item.dishName,
    surplusDisplay,
    suggestedDish: 'Staff Meal Portion / Repurposed Next-Day Side',
    howToUse:
      'Set aside clean unserved portions immediately after meal closing for staff dining or incorporate into the next meal prep plan.',
    bestFor: 'Staff Meal',
    storageTip: 'Label with time/date, cool fast, refrigerate under 5°C, and reheat thoroughly before serving.',
  };
}

export async function generateExcessFoodReuseTips(params: {
  hallName: string;
  mealType: string;
  scheduleDate: string;
  excessItems: ExcessFoodInputItem[];
}): Promise<ExcessReuseTip[]> {
  const validItems = params.excessItems.filter((i) => i.surplusQty > 0 && i.dishName.trim());
  if (validItems.length === 0) return [];

  const fallbacks = validItems.map(buildFallbackReuseTip);
  const apiKey = getNvidiaApiKey();
  if (!apiKey) return fallbacks;

  const listText = validItems
    .map((i) => `- ${i.dishName}: ${formatQtyWithUnit(i.surplusQty, i.unit)} excess unserved`)
    .join('\n');

  const systemPrompt =
    'You are an experienced Indian Campus Hostel Mess Kitchen Chef & Food Waste Reduction Advisor. ' +
    'Given clean, unserved excess food left over after a meal, suggest practical, safe, tasty ways to repurpose each item into a new dish—either for the Next Meal, Staff Meal, or Future Menu planning (for example: excess bread turned into breadcrumbs for cutlets or bread upma; excess rice into lemon rice or fried rice; excess roti into roti noodles or churma; excess dal into stuffed parathas; excess veggies into cutlet filling). ' +
    'Include one concise food-safety storage tip per item. ' +
    'Return ONLY valid JSON with no markdown and never mention model names.';

  const userPrompt = `Suggest practical repurposing ideas for these unserved excess dishes from ${params.hallName} (${params.mealType}, ${params.scheduleDate}):
${listText}

Respond ONLY in valid JSON with this exact schema:
{
  "tips": [
    {
      "dishName": "<exact dish name from list>",
      "suggestedDish": "<short new dish idea>",
      "howToUse": "<1-2 concise practical steps>",
      "bestFor": "Next Meal" | "Staff Meal" | "Future Menu",
      "storageTip": "<1 concise storage/food safety tip>"
    }
  ]
}`;

  for (const cfg of MODEL_CHAIN) {
    try {
      const res = await callNvidiaCompletion(
        apiKey,
        cfg.model,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        cfg.extraBody,
        1200,
        0.35
      );
      const parsed = extractJsonObject(res.content);
      if (!parsed || !Array.isArray(parsed.tips)) continue;

      const tipRows = parsed.tips as Record<string, unknown>[];
      return validItems.map((item, idx) => {
        const match = tipRows.find(
          (t) =>
            typeof t?.dishName === 'string' &&
            t.dishName.trim().toLowerCase() === item.dishName.trim().toLowerCase()
        );
        const fb = fallbacks[idx];
        if (!match) return fb;

        const rawBest = String(match.bestFor || '').trim();
        const bestFor: ExcessReuseTip['bestFor'] =
          rawBest === 'Next Meal' || rawBest === 'Future Menu' || rawBest === 'Staff Meal'
            ? rawBest
            : fb.bestFor;

        return {
          dishName: item.dishName,
          surplusDisplay: fb.surplusDisplay,
          suggestedDish: String(match.suggestedDish || fb.suggestedDish).trim().slice(0, 120),
          howToUse: String(match.howToUse || fb.howToUse).trim().slice(0, 280),
          bestFor,
          storageTip: String(match.storageTip || fb.storageTip).trim().slice(0, 200),
        };
      });
    } catch {
      // Try next model
    }
  }

  return fallbacks;
}
