import mongoose, { Schema, Document } from 'mongoose';

export type MeasureUnit = 'kg' | 'Ltrs' | 'pcs';

export interface IKitchenPrepLog extends Document {
  hallId: string;
  scheduleDate: string; // YYYY-MM-DD
  mealType: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';
  dishName: string;
  unit: MeasureUnit;
  preparedQty?: number;
  surplusQty?: number;
  shortageQty?: number;
  plateWasteQty?: number;
  servedQty?: number;
  consumedQty?: number;
  predictedNeededQty?: number;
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
    unit: {
      type: String,
      enum: ['kg', 'Ltrs', 'pcs'],
      default: 'kg',
    },
    preparedQty: { type: Number, min: 0 },
    surplusQty: { type: Number, min: 0 },
    shortageQty: { type: Number, min: 0 },
    plateWasteQty: { type: Number, min: 0 },
    servedQty: { type: Number, min: 0 },
    consumedQty: { type: Number, min: 0 },
    predictedNeededQty: { type: Number, min: 0 },
    foodMadeKg: { type: Number, required: true, min: 0 },
    kitchenSurplusKg: { type: Number, default: 0, min: 0 },
    shortageKg: { type: Number, default: 0, min: 0 },
    plateWasteKg: { type: Number, default: 0, min: 0 },
    foodServedKg: { type: Number, required: true, min: 0 },
    foodConsumedKg: { type: Number, required: true, min: 0 },
    actualHeadcount: { type: Number, default: 0, min: 0 },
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
