import mongoose, { Document, Schema } from 'mongoose';

export interface IWasteLog extends Document {
  wasteId: string;
  hallId: string;
  scheduleDate: string;
  mealType: string;
  // Single drum bulk waste
  totalFoodWastedKg: number; // Single drum total plate + service waste
  extraFoodPreparedKg: number; // Extra food quantity entered if prepared extra
  headcountServed: number;
  costPerKgInr: number;
  financialLossInr: number;
  loggedByStaffId?: string;
  mitigationNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WasteLogSchema = new Schema<IWasteLog>(
  {
    wasteId: { type: String, required: true, unique: true, index: true },
    hallId: { type: String, required: true, index: true },
    scheduleDate: { type: String, required: true, index: true },
    mealType: { type: String, required: true },
    totalFoodWastedKg: { type: Number, required: true, default: 0 },
    extraFoodPreparedKg: { type: Number, required: true, default: 0 },
    headcountServed: { type: Number, required: true },
    costPerKgInr: { type: Number, required: true, default: 75.0 },
    financialLossInr: { type: Number, required: true, default: 0.0 },
    loggedByStaffId: { type: String },
    mitigationNotes: { type: String },
  },
  { timestamps: true }
);

export const WasteLog = mongoose.model<IWasteLog>('WasteLog', WasteLogSchema);
