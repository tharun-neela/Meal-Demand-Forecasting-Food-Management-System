import mongoose, { Document, Schema } from 'mongoose';

export interface TimingWindow {
  Breakfast: string;
  Lunch: string;
  Snacks: string;
  Dinner: string;
}

export interface IMealScheduleData {
  hallId: string;
  hallName: string;
  blockName: string;
  capacity: number;
  status: 'Active' | 'Maintenance';
  workingDays: TimingWindow;
  sundaysHolidays: TimingWindow;
  notes?: string;
  updatedBy?: string;
  updatedAt?: Date | string;
}

export interface IMealSchedule extends IMealScheduleData, Document {}

const TimingWindowSchema = new Schema<TimingWindow>(
  {
    Breakfast: { type: String, required: true, default: '07:30 AM – 09:30 AM' },
    Lunch: { type: String, required: true, default: '11:30 AM – 03:00 PM' },
    Snacks: { type: String, required: true, default: '05:00 PM – 06:30 PM' },
    Dinner: { type: String, required: true, default: '07:30 PM – 09:30 PM' },
  },
  { _id: false }
);

const MealScheduleSchema = new Schema<IMealSchedule>(
  {
    hallId: { type: String, required: true, unique: true, trim: true, index: true },
    hallName: { type: String, required: true, trim: true },
    blockName: { type: String, required: true, trim: true },
    capacity: { type: Number, default: 1200 },
    status: { type: String, enum: ['Active', 'Maintenance'], default: 'Active' },
    workingDays: { type: TimingWindowSchema, required: true },
    sundaysHolidays: { type: TimingWindowSchema, required: true },
    notes: { type: String, default: '' },
    updatedBy: { type: String, default: 'Mess Admin' },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const MealSchedule =
  mongoose.models.MealSchedule ||
  mongoose.model<IMealSchedule>('MealSchedule', MealScheduleSchema);
