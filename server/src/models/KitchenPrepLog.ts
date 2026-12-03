import mongoose, { Schema, Document } from 'mongoose';

export interface IKitchenPrepLog extends Document {
  hallId: string;
  scheduleDate: string; // YYYY-MM-DD
  mealType: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';
  dishName: string;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  shortageKg: number;
  plateWasteKg: number;
  foodServedKg: number;
  foodConsumedKg: number;
  actualHeadcount: number;
  predictedNeededKg?: number;
  excessOrShortageStatus?: 'EXCESS' | 'SHORTAGE' | 'BALANCED';
  createdAt: Date;
  updatedAt: Date;
}

const KitchenPrepLogSchema = new Schema<IKitchenPrepLog>(
  {
    hallId: { type: String, required: true, index: true },
    scheduleDate: { type: String, required: true, index: true },
    mealType: {
      type: String,
      enum: ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'],
      required: true,
    },
    dishName: { type: String, required: true },
    foodMadeKg: { type: Number, required: true, min: 0 },
    kitchenSurplusKg: { type: Number, default: 0, min: 0 },
    shortageKg: { type: Number, default: 0, min: 0 },
    plateWasteKg: { type: Number, default: 0, min: 0 },
    foodServedKg: { type: Number, required: true, min: 0 },
    foodConsumedKg: { type: Number, required: true, min: 0 },
    actualHeadcount: { type: Number, default: 1, min: 1 },
    predictedNeededKg: { type: Number },
    excessOrShortageStatus: { type: String, enum: ['EXCESS', 'SHORTAGE', 'BALANCED'] },
  },
  { timestamps: true }
);

KitchenPrepLogSchema.index(
  { hallId: 1, scheduleDate: 1, mealType: 1, dishName: 1 },
  { unique: true }
);
KitchenPrepLogSchema.index({ hallId: 1, scheduleDate: -1, mealType: 1 });
KitchenPrepLogSchema.index({ dishName: 1, scheduleDate: -1 });

export const KitchenPrepLog =
  mongoose.models.KitchenPrepLog ||
  mongoose.model<IKitchenPrepLog>('KitchenPrepLog', KitchenPrepLogSchema);
export default KitchenPrepLog;
