import mongoose, { Schema, Document } from 'mongoose';

export const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type MealSlotsMap = Record<MealType, string[]>;
export type WeekDaysMap = Record<DayOfWeek, MealSlotsMap>;

export interface MenuWeekItem {
  weekId: string;
  weekLabel: string;
  notes?: string;
  updatedBy?: string;
  updatedAt: Date | string;
  days: WeekDaysMap;
}

export interface IMessMenuData {
  hostelId: string;
  hostelName: string;
  linkedHallIds: string[];
  activeWeekId: string;
  weeks: MenuWeekItem[];
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

export interface IMessMenu extends IMessMenuData, Document {}

const MealSlotsSchema = new Schema<MealSlotsMap>(
  {
    Breakfast: { type: [String], default: [] },
    Lunch: { type: [String], default: [] },
    Snacks: { type: [String], default: [] },
    Dinner: { type: [String], default: [] },
  },
  { _id: false }
);

const WeekDaysSchema = new Schema<WeekDaysMap>(
  {
    Sun: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Mon: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Tue: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Wed: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Thu: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Fri: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
    Sat: { type: MealSlotsSchema, default: () => ({ Breakfast: [], Lunch: [], Snacks: [], Dinner: [] }) },
  },
  { _id: false }
);

const MenuWeekSchema = new Schema<MenuWeekItem>(
  {
    weekId: { type: String, required: true, trim: true },
    weekLabel: { type: String, required: true, trim: true },
    notes: { type: String, default: '' },
    updatedBy: { type: String, default: 'Mess Admin' },
    updatedAt: { type: Date, default: Date.now },
    days: { type: WeekDaysSchema, required: true },
  },
  { _id: false }
);

const MessMenuSchema = new Schema<IMessMenu>(
  {
    hostelId: { type: String, required: true, unique: true, trim: true, index: true },
    hostelName: { type: String, required: true, trim: true },
    linkedHallIds: { type: [String], default: [] },
    activeWeekId: { type: String, default: 'Week-01', trim: true },
    weeks: { type: [MenuWeekSchema], default: [] },
  },
  { timestamps: true }
);

export const MessMenu =
  mongoose.models.MessMenu || mongoose.model<IMessMenu>('MessMenu', MessMenuSchema);
