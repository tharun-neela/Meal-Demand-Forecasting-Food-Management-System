import mongoose, { Document, Schema } from 'mongoose';

export type DayType = 'REGULAR' | 'WEEKEND' | 'EXAM' | 'EVENT' | 'HOLIDAY';
export type WeatherType = 'CLEAR' | 'RAINY' | 'HOT' | 'COLD';
export type MealTypeUpper = 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';

export interface IDishPrepPlan {
  dishId: string;
  dishName: string;
  foodQuantityPerHeadKg: number;
  safetyBufferRatio: number;
  predictedFoodKg: number;
  tasteSignal?: string;
  avgPlateWastePct?: number;
}

export interface IDemandForecast extends Document {
  forecastId: string;
  hallId: string;
  targetDate: string;
  mealType: string;
  totalRegistered: number;
  pollYesCount: number;
  pollNoCount: number;
  noResponseCount?: number;
  learnedShowUpRate: number;
  pollEstimate: number;
  dayType: string;
  weather?: 'CLEAR' | 'RAINY' | 'HOT' | 'COLD';
  menuPopularityMultiplier: number;
  predictedHeadcount: number;
  predictedBeforeMargin?: number;
  baseUncertaintyMargin90?: number;
  closedLoopAdjustmentFactor?: number;
  uncertaintyMargin: number;
  headcountToCookFor: number;
  dishPrepPlans: IDishPrepPlan[];
  actualGateScanHeadcount?: number;
  forecastError?: number;
  mapeErrorPct?: number;
  excessOrShortageStatus?: 'EXCESS' | 'SHORTAGE' | 'BALANCED';
  modelSource?: 'LLM_BOT' | 'PYTHON_ML' | 'FALLBACK_LOCAL';
  dishNames?: string[];
  explanations?: Record<string, number>;
  createdAt: Date;
  updatedAt: Date;
}

const DemandForecastSchema = new Schema<IDemandForecast>(
  {
    forecastId: { type: String, required: true, unique: true, index: true },
    hallId: { type: String, required: true, index: true },
    targetDate: { type: String, required: true, index: true },
    mealType: { type: String, required: true },
    totalRegistered: { type: Number, required: true, default: 0 },
    pollYesCount: { type: Number, default: 0 },
    pollNoCount: { type: Number, default: 0 },
    noResponseCount: { type: Number, default: 0 },
    learnedShowUpRate: { type: Number, default: 0.85 },
    pollEstimate: { type: Number, default: 0 },
    dayType: { type: String, default: 'REGULAR' },
    weather: { type: String, enum: ['CLEAR', 'RAINY', 'HOT', 'COLD'], default: 'CLEAR' },
    menuPopularityMultiplier: { type: Number, default: 1.0 },
    predictedHeadcount: { type: Number, required: true },
    predictedBeforeMargin: { type: Number },
    baseUncertaintyMargin90: { type: Number },
    closedLoopAdjustmentFactor: { type: Number },
    uncertaintyMargin: { type: Number, default: 50 },
    headcountToCookFor: { type: Number, required: true },
    dishPrepPlans: [
      {
        dishId: String,
        dishName: String,
        foodQuantityPerHeadKg: Number,
        safetyBufferRatio: Number,
        predictedFoodKg: Number,
        tasteSignal: String,
        avgPlateWastePct: Number,
      },
    ],
    actualGateScanHeadcount: { type: Number },
    forecastError: { type: Number },
    mapeErrorPct: { type: Number },
    excessOrShortageStatus: { type: String, enum: ['EXCESS', 'SHORTAGE', 'BALANCED'] },
    modelSource: { type: String, enum: ['LLM_BOT', 'PYTHON_ML', 'FALLBACK_LOCAL'], default: 'LLM_BOT' },
    dishNames: [{ type: String }],
    explanations: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

DemandForecastSchema.index({ hallId: 1, targetDate: -1, mealType: 1 });

export const DemandForecast =
  mongoose.models.DemandForecast ||
  mongoose.model<IDemandForecast>('DemandForecast', DemandForecastSchema);
