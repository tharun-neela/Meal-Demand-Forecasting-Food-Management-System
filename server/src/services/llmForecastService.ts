import fs from 'fs';
import https from 'https';
import path from 'path';
import tls from 'tls';
import { DayType } from '../models/DemandForecast';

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
  maxTokens = 1100,
  temperature = 0.2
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
  previousArrivedStudents: number;
  previousDishBreakdown: { dishName: string; foodMadeKg: number; wastedKg: number }[];
}

export interface PredictedDishItem {
  dishName: string;
  popularity: 'Popular' | 'Regular' | 'Less Popular';
  tasteSignal: 'LIKED' | 'NEUTRAL' | 'DISLIKED';
  perStudentGrams: number;
  foodQuantityPerHeadKg: number;
  safetyBufferRatio: number;
  predictedFoodKg: number;
  avgPlateWastePct: number;
}

export interface LlmPredictResult {
  modelSource: 'LLM_BOT' | 'FALLBACK_LOCAL';
  modelName: string;
  expectedStudents: number;
  headcountToCookFor: number;
  dishPrepPlans: PredictedDishItem[];
  note: string;
}

function popularityToSignal(pop: string): {
  popularity: 'Popular' | 'Regular' | 'Less Popular';
  tasteSignal: 'LIKED' | 'NEUTRAL' | 'DISLIKED';
} {
  const lower = pop.toLowerCase();
  if (lower.includes('popular') && !lower.includes('less') && !lower.includes('low')) {
    return { popularity: 'Popular', tasteSignal: 'LIKED' };
  }
  if (lower.includes('less') || lower.includes('low') || lower.includes('unpopular')) {
    return { popularity: 'Less Popular', tasteSignal: 'DISLIKED' };
  }
  return { popularity: 'Regular', tasteSignal: 'NEUTRAL' };
}

function computeDeterministicFallback(input: LlmPredictInput): LlmPredictResult {
  const totalResponses = input.willComeCount + input.notSureCount + input.mayNotComeCount;
  let baseExpected: number;

  if (totalResponses > 0) {
    // Count 92% of "Will Come", 50% of "Not Sure", 12% of "May Not Come", and 20% of non-responders
    baseExpected =
      input.willComeCount * 0.92 +
      input.notSureCount * 0.5 +
      input.mayNotComeCount * 0.12 +
      input.noResponseCount * 0.18;
  } else if (input.previousArrivedStudents > 0) {
    baseExpected = input.previousArrivedStudents;
  } else {
    baseExpected = Math.round(input.registeredStudents * 0.65);
  }

  const dayFactor =
    input.dayType === 'HOLIDAY'
      ? 0.78
      : input.dayType === 'EVENT'
      ? 1.08
      : input.dayType === 'EXAM'
      ? 1.05
      : input.dayType === 'WEEKEND'
      ? 0.94
      : 1.0;

  const expectedStudents = Math.max(
    1,
    Math.min(input.registeredStudents, Math.round(baseExpected * dayFactor))
  );
  const headcountToCookFor = Math.min(
    input.registeredStudents,
    Math.round(expectedStudents * 1.04)
  );

  // Reduce portion factor slightly if significant previous wastage occurred
  const wastePerHeadPrev =
    input.hasPreviousRecord && input.previousArrivedStudents > 0
      ? input.previousWastageKg / input.previousArrivedStudents
      : 0;
  const wasteTrim = wastePerHeadPrev > 0.08 ? 0.92 : wastePerHeadPrev > 0.04 ? 0.96 : 1.0;

  const dishPrepPlans: PredictedDishItem[] = input.dishes.map((dishName) => {
    const lower = dishName.toLowerCase();
    const isSweetOrRaita = /\b(raita|gulab|jamun|halwa|sweet|curd|pickle|chutney)\b/.test(lower);
    const isLessPopular = /\b(karela|ghiya|lauki|tinda|pumpkin)\b/.test(lower);
    const isPopular = /\b(paneer|makhani|rajma|chhole|chole|prantha|paratha|dosa|idli|biryani|pav bhaji|samosa)\b/.test(
      lower
    );

    const baseGrams = isSweetOrRaita ? 95 : isLessPopular ? 115 : isPopular ? 170 : 145;
    const perStudentGrams = Math.round(baseGrams * wasteTrim);
    const foodQuantityPerHeadKg = Number((perStudentGrams / 1000).toFixed(3));
    const predictedFoodKg = Number((headcountToCookFor * foodQuantityPerHeadKg).toFixed(1));
    const pop = isLessPopular ? 'Less Popular' : isPopular ? 'Popular' : 'Regular';
    const mapped = popularityToSignal(pop);

    return {
      dishName,
      popularity: mapped.popularity,
      tasteSignal: mapped.tasteSignal,
      perStudentGrams,
      foodQuantityPerHeadKg,
      safetyBufferRatio: 1.04,
      predictedFoodKg,
      avgPlateWastePct: isLessPopular ? 20 : isPopular ? 6 : 11,
    };
  });

  return {
    modelSource: 'FALLBACK_LOCAL',
    modelName: 'proportional-poll-calculator',
    expectedStudents,
    headcountToCookFor,
    dishPrepPlans,
    note: 'Calculated from student poll responses, calendar day type, and previous wastage.',
  };
}

export async function predictCookingPlanWithLlm(
  input: LlmPredictInput
): Promise<LlmPredictResult> {
  const apiKey = getNvidiaApiKey();
  if (!apiKey) {
    return computeDeterministicFallback(input);
  }

  const prevBreakdownText =
    input.previousDishBreakdown.length > 0
      ? input.previousDishBreakdown
          .map((d) => `${d.dishName}: ${d.wastedKg} kg wasted`)
          .join(', ')
      : 'No dish breakdown recorded yet';

  const calendarNote =
    input.calendarEvents.length > 0
      ? `${input.dayType} (${input.calendarEvents.join('; ')})`
      : input.dayType;

  const systemPrompt =
    'You are an expert Campus Hostel Mess Kitchen Demand Planner System Bot. ' +
    'Given student attendance poll responses (Coming / Not Sure / May Not Come / No Response), the calendar day type, weather, the meal menu dishes, and previous day food wastage & attendance on this menu, do three things accurately:\n' +
    '1. Decide each dish popularity ("Popular", "Regular", or "Less Popular") based on Indian hostel student preferences and any past wastage.\n' +
    '2. Predict how many students will actually dine:\n' +
    '   - Count ~92% of "Will Come" students\n' +
    '   - Count ~50% of "Not Sure" students\n' +
    '   - Count ~5-10% of "May Not Come" students\n' +
    '   - Count at most 5-10% of "No Response" students as walk-ins (students who ignore the poll usually skip or eat outside — NEVER assume most non-responders arrive unless previous arrival history proves otherwise)\n' +
    '   - Adjust realistically for Day Type (Holiday drops attendance ~20-30%, Exam/Event can nudge +5-10%).\n' +
    '3. Predict exact preparation quantity in kg for every dish in the menu (typical hostel serving is 130-190g for popular mains/rice/roti, 90-130g for regular dals/sides, 75-110g for less popular dishes/sweets), reducing portions if previous wastage was high.\n' +
    'Return ONLY valid JSON with no markdown or extra prose.';

  const userPrompt = `Predict how much quantity of food to prepare:
- Dining Hall: ${input.hallName} (${input.hallId}) — Total Registered Students: ${input.registeredStudents}
- Target Meal & Date: ${input.mealType} on ${input.scheduleDate}
- Today Day Type (from Calendar): ${calendarNote}
- Weather: ${input.weather}
- Student Poll Data: ${input.willComeCount} students will come, ${input.notSureCount} students are not sure, ${input.mayNotComeCount} students may not come, ${input.noResponseCount} no response
- Menu Dishes: ${input.dishes.join(', ')}
- Previous day food wastage on this menu: ${input.hasPreviousRecord ? `${input.previousWastageKg} kg on ${input.previousDate} (${prevBreakdownText})` : 'No previous wastage logged yet (0 kg)'}
- People arrived previously on this menu: ${input.hasPreviousRecord ? `${input.previousArrivedStudents} students` : 'No previous arrival count logged yet'}

Respond ONLY in valid JSON with this exact schema:
{
  "expectedStudents": <integer>,
  "headcountToCookFor": <integer>,
  "dishes": [
    {
      "dishName": "<exact dish name from Menu>",
      "popularity": "Popular" | "Regular" | "Less Popular",
      "perStudentGrams": <integer 70..260>,
      "predictedFoodKg": <number rounded to 1 decimal>
    }
  ]
}`;

  const fallback = computeDeterministicFallback(input);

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
        1000,
        0.2
      );

      const parsed = extractJsonObject(res.content);
      if (!parsed || !Array.isArray(parsed.dishes)) continue;

      const expRaw = Number(parsed.expectedStudents);
      const cookRaw = Number(parsed.headcountToCookFor);
      const expectedStudents =
        Number.isFinite(expRaw) && expRaw > 0
          ? Math.min(input.registeredStudents, Math.round(expRaw))
          : fallback.expectedStudents;
      const headcountToCookFor =
        Number.isFinite(cookRaw) && cookRaw > 0
          ? Math.min(input.registeredStudents, Math.max(expectedStudents, Math.round(cookRaw)))
          : Math.min(input.registeredStudents, Math.max(expectedStudents, Math.round(expectedStudents * 1.04)));

      const parsedDishes = parsed.dishes as Record<string, unknown>[];
      const plans: PredictedDishItem[] = input.dishes.map((dishName) => {
        const match = parsedDishes.find(
          (item) =>
            typeof item?.dishName === 'string' &&
            item.dishName.trim().toLowerCase() === dishName.trim().toLowerCase()
        );
        const fbDish = fallback.dishPrepPlans.find((f) => f.dishName === dishName) || fallback.dishPrepPlans[0];
        if (!match) return fbDish;

        const mapped = popularityToSignal(String(match.popularity || fbDish.popularity));
        const gramsRaw = Number(match.perStudentGrams);
        const perStudentGrams =
          Number.isFinite(gramsRaw) && gramsRaw >= 70 && gramsRaw <= 280
            ? Math.round(gramsRaw)
            : fbDish.perStudentGrams;
        const kgRaw = Number(match.predictedFoodKg);
        const predictedFoodKg =
          Number.isFinite(kgRaw) && kgRaw > 0
            ? Number(kgRaw.toFixed(1))
            : Number(((headcountToCookFor * perStudentGrams) / 1000).toFixed(1));

        return {
          dishName,
          popularity: mapped.popularity,
          tasteSignal: mapped.tasteSignal,
          perStudentGrams,
          foodQuantityPerHeadKg: Number((perStudentGrams / 1000).toFixed(3)),
          safetyBufferRatio: 1.04,
          predictedFoodKg,
          avgPlateWastePct:
            mapped.tasteSignal === 'DISLIKED' ? 20 : mapped.tasteSignal === 'LIKED' ? 6 : 11,
        };
      });

      return {
        modelSource: 'LLM_BOT',
        modelName: res.model,
        expectedStudents,
        headcountToCookFor,
        dishPrepPlans: plans,
        note: 'Calculated by kitchen demand LLM using poll votes, calendar day type, and previous wastage.',
      };
    } catch {
      // Try next fallback model
    }
  }

  return fallback;
}
