import mongoose, { Document, Schema } from 'mongoose';

export type WasteCategory =
  | 'Plate Waste'
  | 'Kitchen Surplus / Extra Cooked'
  | 'Prep Trimming';

export type WasteRepurposeStatus =
  | 'Pending'
  | 'Repurposed'
  | 'Composted / Disposed'
  | 'Donated';

export interface IWasteLog extends Document {
  wasteId: string;
  hallId: string;
  scheduleDate: string; // YYYY-MM-DD
  mealType: string; // breakfast | lunch | snacks | dinner (lowercase normalized)
  mealSession: 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner';
  dishName: string;
  category: WasteCategory;
  totalFoodWastedKg: number;
  extraFoodPreparedKg: number;
  headcountServed: number;
  peopleFed: number | null;
  avgGramsPerPerson?: number;
  aiCalculationReason?: string;
  aiBoardNotice?: string;
  aiModel?: string;
  costPerKgInr: number;
  financialLossInr: number;
  loggedByStaffId?: string;
  recordedBy?: string;
  mitigationNotes?: string;
  repurposedDish?: string;
  repurposeStatus: WasteRepurposeStatus;
  createdAt: Date;
  updatedAt: Date;
}

const WasteLogSchema = new Schema<IWasteLog>(
  {
    wasteId: { type: String, required: true, unique: true, index: true },
    hallId: { type: String, required: true, index: true },
    scheduleDate: { type: String, required: true, index: true },
    mealType: { type: String, required: true, lowercase: true },
    mealSession: {
      type: String,
      enum: ['Breakfast', 'Lunch', 'Snacks', 'Dinner'],
      default: 'Lunch',
    },
    dishName: { type: String, default: 'Single-Drum Bulk Waste' },
    category: {
      type: String,
      enum: ['Plate Waste', 'Kitchen Surplus / Extra Cooked', 'Prep Trimming'],
      default: 'Plate Waste',
    },
    totalFoodWastedKg: { type: Number, required: true, default: 0 },
    extraFoodPreparedKg: { type: Number, required: true, default: 0 },
    headcountServed: { type: Number, default: 0 },
    peopleFed: { type: Number, default: null },
    avgGramsPerPerson: { type: Number },
    aiCalculationReason: { type: String },
    aiBoardNotice: { type: String },
    aiModel: { type: String },
    costPerKgInr: { type: Number, required: true, default: 75.0 },
    financialLossInr: { type: Number, required: true, default: 0.0 },
    loggedByStaffId: { type: String },
    recordedBy: { type: String },
    mitigationNotes: { type: String },
    repurposedDish: { type: String },
    repurposeStatus: {
      type: String,
      enum: ['Pending', 'Repurposed', 'Composted / Disposed', 'Donated'],
      default: 'Pending',
    },
  },
  { timestamps: true }
);

WasteLogSchema.index({ hallId: 1, scheduleDate: -1, mealType: 1 });

export const WasteLog =
  mongoose.models.WasteLog || mongoose.model<IWasteLog>('WasteLog', WasteLogSchema);
