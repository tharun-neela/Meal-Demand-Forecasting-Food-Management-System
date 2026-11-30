export type DayType = 'REGULAR' | 'WEEKEND' | 'EXAM' | 'EVENT' | 'HOLIDAY';
export type WeatherType = 'CLEAR' | 'RAINY' | 'HOT' | 'COLD';
export type MealTypeUpper = 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';

export interface SeededForecastRow {
  forecastId: string;
  hallId: string;
  targetDate: string;
  mealType: MealTypeUpper;
  totalRegistered: number;
  pollYesCount: number;
  pollNoCount: number;
  noResponseCount: number;
  learnedShowUpRate: number;
  pollEstimate: number;
  dayType: DayType;
  weather: WeatherType;
  menuPopularityMultiplier: number;
  predictedHeadcount: number;
  predictedBeforeMargin: number;
  uncertaintyMargin: number;
  headcountToCookFor: number;
  dishPrepPlans: {
    dishId: string;
    dishName: string;
    foodQuantityPerHeadKg: number;
    safetyBufferRatio: number;
    predictedFoodKg: number;
  }[];
  actualGateScanHeadcount: number;
  forecastError: number;
  mapeErrorPct: number;
  dishNames: string[];
  modelSource: 'PYTHON_ML' | 'FALLBACK_LOCAL';
  excessOrShortageStatus: 'EXCESS' | 'SHORTAGE' | 'BALANCED';
}

export interface SeededKitchenPrepRow {
  hallId: string;
  scheduleDate: string;
  mealType: MealTypeUpper;
  dishName: string;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  shortageKg: number;
  plateWasteKg: number;
  foodServedKg: number;
  foodConsumedKg: number;
  actualHeadcount: number;
  predictedNeededKg: number;
  excessOrShortageStatus: 'EXCESS' | 'SHORTAGE' | 'BALANCED';
  dishRating: number;
}

export interface SeededFeedbackRow {
  feedbackId: string;
  studentId: string;
  studentName: string;
  studentHostel: string;
  hallId: string;
  hallName: string;
  mealType: 'breakfast' | 'lunch' | 'snacks' | 'dinner';
  mealName: string;
  dateKey: string;
  dayOfWeek: string;
  overallRating: number;
  dishRatings: Record<string, number>;
  selectedTags: string[];
  comments: string;
  photos: never[];
  submittedAt: string;
  status: 'pending' | 'reviewed' | 'resolved';
  isFlagged: boolean;
}

export interface SeededStudentPollRow {
  studentId: string;
  hallId: string;
  targetDate: string;
  mealType: MealTypeUpper;
  choice: 'YES' | 'NO';
}

interface DishProfile {
  kgPerHead: number;
  baseRating: number;
  wasteRatio: number; // plateWaste / foodServed
}

const DISH_PROFILES: Record<string, DishProfile> = {
  'Aloo Prantha': { kgPerHead: 0.19, baseRating: 4.6, wasteRatio: 0.065 },
  'Idli with Sambhar': { kgPerHead: 0.21, baseRating: 4.5, wasteRatio: 0.072 },
  'Poha': { kgPerHead: 0.16, baseRating: 4.3, wasteRatio: 0.068 },
  'Dal Makhani': { kgPerHead: 0.15, baseRating: 4.7, wasteRatio: 0.058 },
  'Paneer Butter Masala': { kgPerHead: 0.14, baseRating: 4.8, wasteRatio: 0.052 },
  'Rajma Masala': { kgPerHead: 0.15, baseRating: 4.6, wasteRatio: 0.06 },
  'Jeera Rice': { kgPerHead: 0.18, baseRating: 4.2, wasteRatio: 0.088 },
  'Plain Rice': { kgPerHead: 0.17, baseRating: 3.6, wasteRatio: 0.125 },
  'Roti': { kgPerHead: 0.12, baseRating: 4.1, wasteRatio: 0.075 },
  'Boondi Raita': { kgPerHead: 0.09, baseRating: 4.0, wasteRatio: 0.095 },
  'Mix Veg Sabzi': { kgPerHead: 0.12, baseRating: 3.4, wasteRatio: 0.135 },
  'Yellow Moong Dal': { kgPerHead: 0.13, baseRating: 3.5, wasteRatio: 0.118 },
  'Pindi Chhole': { kgPerHead: 0.15, baseRating: 4.5, wasteRatio: 0.068 },
  'Gulab Jamun': { kgPerHead: 0.08, baseRating: 4.9, wasteRatio: 0.035 },
  // Deliberately disliked dishes so Stage 6 triggers real Taste Alerts & adjusts Stage 2 demand
  'Karela Fry': { kgPerHead: 0.1, baseRating: 2.1, wasteRatio: 0.225 },
  'Aloo Gobhi': { kgPerHead: 0.12, baseRating: 2.4, wasteRatio: 0.198 },
  'Ghiya Curry': { kgPerHead: 0.12, baseRating: 2.3, wasteRatio: 0.205 },
};

const HALL_SEED_CONFIGS = [
  { hallId: 'BH-01-M-1', name: 'BH-01 Dining Hall 1', registered: 950 },
  { hallId: 'BH-02-M-1', name: 'BH-02 Dining Hall 1', registered: 880 },
  { hallId: 'BH-03-M-1', name: 'BH-03 Dining Hall 1', registered: 1050 },
];

const MEAL_MENUS: Record<MealTypeUpper, string[][]> = {
  BREAKFAST: [
    ['Aloo Prantha', 'Poha', 'Idli with Sambhar'],
    ['Aloo Prantha', 'Idli with Sambhar', 'Poha'],
  ],
  LUNCH: [
    ['Dal Makhani', 'Jeera Rice', 'Roti', 'Boondi Raita'],
    ['Rajma Masala', 'Plain Rice', 'Roti', 'Aloo Gobhi'],
    ['Pindi Chhole', 'Jeera Rice', 'Roti', 'Karela Fry'],
    ['Yellow Moong Dal', 'Plain Rice', 'Roti', 'Ghiya Curry'],
  ],
  DINNER: [
    ['Paneer Butter Masala', 'Yellow Moong Dal', 'Roti', 'Gulab Jamun'],
    ['Dal Makhani', 'Plain Rice', 'Roti', 'Mix Veg Sabzi'],
    ['Rajma Masala', 'Jeera Rice', 'Roti', 'Aloo Gobhi'],
  ],
  SNACKS: [['Poha', 'Idli with Sambhar']],
};

function seededRand(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateMlDataset(referenceNow = new Date()) {
  const forecasts: SeededForecastRow[] = [];
  const kitchenPrepLogs: SeededKitchenPrepRow[] = [];
  const feedbacks: SeededFeedbackRow[] = [];
  const samplePolls: SeededStudentPollRow[] = [];

  const totalDays = 28;
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const weathers: WeatherType[] = ['CLEAR', 'CLEAR', 'HOT', 'RAINY', 'COLD'];

  let stepCounter = 1;

  for (let offset = totalDays; offset >= 1; offset--) {
    const dt = new Date(
      referenceNow.getFullYear(),
      referenceNow.getMonth(),
      referenceNow.getDate() - offset
    );
    const dateKey = formatDate(dt);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;

    let dayType: DayType = isWeekend ? 'WEEKEND' : 'REGULAR';
    if (offset >= 10 && offset <= 13) dayType = 'EXAM';
    else if (offset === 18) dayType = 'EVENT';
    else if (offset === 22) dayType = 'HOLIDAY';

    const weather: WeatherType = weathers[(offset * 3 + dow) % weathers.length];

    for (let hIdx = 0; hIdx < HALL_SEED_CONFIGS.length; hIdx++) {
      const hall = HALL_SEED_CONFIGS[hIdx];
      const mealList: MealTypeUpper[] = ['BREAKFAST', 'LUNCH', 'DINNER'];

      for (let mIdx = 0; mIdx < mealList.length; mIdx++) {
        const mealType = mealList[mIdx];
        const rSeed = stepCounter++;
        const noise = (seededRand(rSeed) - 0.5) * 0.06;

        const menuVariants = MEAL_MENUS[mealType];
        const dishes = menuVariants[(offset + hIdx + mIdx) % menuVariants.length];

        const meanRating =
          dishes.reduce((sum, d) => sum + (DISH_PROFILES[d]?.baseRating ?? 3.8), 0) /
          dishes.length;

        const mealParticipationBase =
          mealType === 'LUNCH' ? 0.86 : mealType === 'DINNER' ? 0.82 : 0.72;
        const dayMult =
          dayType === 'WEEKEND'
            ? 0.78
            : dayType === 'HOLIDAY'
            ? 0.68
            : dayType === 'EXAM'
            ? 0.91
            : dayType === 'EVENT'
            ? 1.07
            : 1.0;
        const weatherMult =
          weather === 'RAINY' ? 0.91 : weather === 'COLD' && mealType === 'BREAKFAST' ? 0.94 : 1.0;
        const menuPopularityMultiplier = Number(
          (0.92 + (meanRating - 3.5) * 0.055).toFixed(4)
        );

        const pollRate = Math.min(0.94, Math.max(0.45, mealParticipationBase * dayMult * 0.88));
        const pollYesCount = Math.round(hall.registered * pollRate);
        const pollNoCount = Math.round((hall.registered - pollYesCount) * (0.42 + seededRand(rSeed + 7) * 0.18));
        const noResponseCount = Math.max(0, hall.registered - pollYesCount - pollNoCount);

        // True show-up behavior includes non-responders & menu popularity
        const trueShowUpRate =
          (mealType === 'LUNCH' ? 0.95 : mealType === 'DINNER' ? 0.93 : 0.89) *
          weatherMult *
          menuPopularityMultiplier;

        let actualHeadcount = Math.round(
          pollYesCount * trueShowUpRate + noResponseCount * 0.22 + hall.registered * noise * 0.35
        );

        // Inject 3 realistic surprise deviations so Worst 5 Meals & 90th percentile errors are realistic
        const isSurpriseDrop =
          (offset === 5 && hIdx === 0 && mealType === 'BREAKFAST') ||
          (offset === 12 && hIdx === 1 && mealType === 'LUNCH');
        const isSurpriseSpike = offset === 8 && hIdx === 0 && mealType === 'DINNER';

        let predictedBeforeMargin = Math.round(
          actualHeadcount * (1 + (seededRand(rSeed + 99) - 0.48) * 0.07)
        );

        if (isSurpriseDrop) {
          actualHeadcount = Math.round(actualHeadcount * 0.77);
        } else if (isSurpriseSpike) {
          actualHeadcount = Math.round(actualHeadcount * 1.18);
        }

        actualHeadcount = Math.max(80, Math.min(hall.registered, actualHeadcount));
        predictedBeforeMargin = Math.max(80, Math.min(hall.registered, predictedBeforeMargin));

        const forecastError = actualHeadcount - predictedBeforeMargin;
        const mapeErrorPct = Number(
          ((Math.abs(forecastError) / Math.max(1, actualHeadcount)) * 100).toFixed(2)
        );
        const learnedShowUpRate = Number((actualHeadcount / Math.max(1, pollYesCount)).toFixed(4));
        const uncertaintyMargin = 14 + (hIdx + mIdx) * 3;
        const headcountToCookFor = Math.min(hall.registered, predictedBeforeMargin + uncertaintyMargin);

        const dishPrepPlans = dishes.map((dishName, dIdx) => {
          const prof = DISH_PROFILES[dishName] ?? { kgPerHead: 0.15, baseRating: 3.8, wasteRatio: 0.1 };
          const predictedFoodKg = Number((headcountToCookFor * prof.kgPerHead * 1.08).toFixed(2));
          return {
            dishId: `D-${dishName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}-${dIdx}`,
            dishName,
            foodQuantityPerHeadKg: prof.kgPerHead,
            safetyBufferRatio: 1.08,
            predictedFoodKg,
          };
        });

        // Deliberate closed-loop scenarios in most recent 4 days
        const isRecentBh01LunchExcess = offset <= 4 && hall.hallId === 'BH-01-M-1' && mealType === 'LUNCH';
        const isRecentBh02DinnerShortage = offset <= 4 && hall.hallId === 'BH-02-M-1' && mealType === 'DINNER';

        let mealStatus: 'EXCESS' | 'SHORTAGE' | 'BALANCED' = 'BALANCED';
        if (isRecentBh01LunchExcess) mealStatus = 'EXCESS';
        if (isRecentBh02DinnerShortage) mealStatus = 'SHORTAGE';

        forecasts.push({
          forecastId: `fc-${dateKey}-${hall.hallId.toLowerCase()}-${mealType.toLowerCase()}`,
          hallId: hall.hallId,
          targetDate: dateKey,
          mealType,
          totalRegistered: hall.registered,
          pollYesCount,
          pollNoCount,
          noResponseCount,
          learnedShowUpRate,
          pollEstimate: Number((pollYesCount * learnedShowUpRate).toFixed(2)),
          dayType,
          weather,
          menuPopularityMultiplier,
          predictedHeadcount: predictedBeforeMargin,
          predictedBeforeMargin,
          uncertaintyMargin,
          headcountToCookFor,
          dishPrepPlans,
          actualGateScanHeadcount: actualHeadcount,
          forecastError,
          mapeErrorPct,
          dishNames: dishes,
          modelSource: 'PYTHON_ML',
          excessOrShortageStatus: mealStatus,
        });

        // Generate per-dish kitchen logs + ratings
        const feedbackDishRatings: Record<string, number> = {};
        for (let dIdx = 0; dIdx < dishes.length; dIdx++) {
          const dishName = dishes[dIdx];
          const prof = DISH_PROFILES[dishName] ?? { kgPerHead: 0.15, baseRating: 3.8, wasteRatio: 0.1 };
          const plan = dishPrepPlans[dIdx];
          const neededKg = plan.predictedFoodKg;

          let foodMadeKg = neededKg;
          let kitchenSurplusKg = Number((foodMadeKg * (0.02 + seededRand(rSeed + dIdx) * 0.03)).toFixed(2));
          let shortageKg = 0;

          if (isRecentBh01LunchExcess) {
            foodMadeKg = Number((neededKg * 1.15).toFixed(2));
            kitchenSurplusKg = Number((foodMadeKg * 0.14).toFixed(2));
          } else if (isRecentBh02DinnerShortage) {
            foodMadeKg = Number((neededKg * 0.88).toFixed(2));
            kitchenSurplusKg = 0;
            shortageKg = Number((neededKg * 0.1).toFixed(2));
          }

          // Deliberate portion deviation on one recent entry for Stage 6 Portion Check demo
          if (offset === 1 && hIdx === 0 && mealType === 'DINNER' && dIdx === 0) {
            foodMadeKg = Number((actualHeadcount * prof.kgPerHead * 1.28).toFixed(2));
            kitchenSurplusKg = Number((foodMadeKg * 0.04).toFixed(2));
          }

          const foodServedKg = Number(Math.max(0.5, foodMadeKg - kitchenSurplusKg).toFixed(2));
          const plateWasteKg = Number(
            (foodServedKg * (prof.wasteRatio + (seededRand(rSeed + dIdx * 13) - 0.5) * 0.025)).toFixed(2)
          );
          const foodConsumedKg = Number(Math.max(0, foodServedKg - plateWasteKg).toFixed(2));

          const dishRating = Number(
            Math.min(5, Math.max(1, prof.baseRating + (seededRand(rSeed + dIdx * 5) - 0.5) * 0.4)).toFixed(1)
          );
          feedbackDishRatings[dishName] = dishRating;

          let exStatus: 'EXCESS' | 'SHORTAGE' | 'BALANCED' = 'BALANCED';
          if (shortageKg > 0 || foodMadeKg - neededKg < -Math.max(2, neededKg * 0.08)) {
            exStatus = 'SHORTAGE';
          } else if (kitchenSurplusKg > 4 || foodMadeKg - neededKg > Math.max(2, neededKg * 0.08)) {
            exStatus = 'EXCESS';
          }

          kitchenPrepLogs.push({
            hallId: hall.hallId,
            scheduleDate: dateKey,
            mealType,
            dishName,
            foodMadeKg,
            kitchenSurplusKg,
            shortageKg,
            plateWasteKg,
            foodServedKg,
            foodConsumedKg,
            actualHeadcount,
            predictedNeededKg: neededKg,
            excessOrShortageStatus: exStatus,
            dishRating,
          });
        }

        // Seed feedback record every 2 days per hall/meal
        if (offset % 2 === 1 && hIdx === 0) {
          const avgDishScore = Number(
            (
              Object.values(feedbackDishRatings).reduce((a, b) => a + b, 0) /
              Object.keys(feedbackDishRatings).length
            ).toFixed(1)
          );
          feedbacks.push({
            feedbackId: `fb-seed-${dateKey}-${hall.hallId}-${mealType}`,
            studentId: '12204918',
            studentName: 'Tharun Neela',
            studentHostel: 'BH-01 Room 402',
            hallId: hall.hallId,
            hallName: hall.name,
            mealType: mealType.toLowerCase() as 'breakfast' | 'lunch' | 'dinner',
            mealName: `${mealType[0]}${mealType.slice(1).toLowerCase()} Service`,
            dateKey,
            dayOfWeek: dayNames[dow],
            overallRating: Math.round(avgDishScore),
            dishRatings: feedbackDishRatings,
            selectedTags:
              avgDishScore >= 4 ? ['Delicious Taste', 'Good Portions'] : ['Needs Seasoning Adjustment'],
            comments:
              avgDishScore >= 4
                ? 'Good preparation and consistent quality.'
                : 'Some items left unfinished on plates.',
            photos: [],
            submittedAt: `${dateKey} 20:00`,
            status: 'reviewed',
            isFlagged: avgDishScore < 3,
          });
        }
      }
    }
  }

  // Also seed sample active polls for today so student poll summary shows immediate responses
  const todayKey = formatDate(referenceNow);
  const sampleStudents = ['12104523', '12204918', '12108912'];
  (['BREAKFAST', 'LUNCH', 'DINNER'] as MealTypeUpper[]).forEach((mealType) => {
    sampleStudents.forEach((studentId, idx) => {
      samplePolls.push({
        studentId,
        hallId: 'BH-01-M-1',
        targetDate: todayKey,
        mealType,
        choice: idx === 2 && mealType === 'BREAKFAST' ? 'NO' : 'YES',
      });
    });
  });

  return {
    forecasts,
    kitchenPrepLogs,
    feedbacks,
    samplePolls,
    halls: HALL_SEED_CONFIGS,
  };
}
