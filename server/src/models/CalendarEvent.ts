import mongoose, { Document, Schema } from 'mongoose';

export type CalendarEventType = 'event' | 'holiday' | 'festival' | 'exam';

export interface ICalendarEvent extends Document {
  eventId: string;
  title: string;
  date: string; // YYYY-MM-DD
  type: CalendarEventType;
  time: string;
  diningHall: string; // "All Dining Halls" or specific hall name
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CalendarEventSchema = new Schema<ICalendarEvent>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    date: { type: String, required: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ['event', 'holiday', 'festival', 'exam'],
      index: true,
    },
    time: { type: String, default: 'All Day' },
    diningHall: { type: String, default: 'All Dining Halls', index: true },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

CalendarEventSchema.index({ date: 1, diningHall: 1, type: 1 });

export const CalendarEvent =
  mongoose.models.CalendarEvent ||
  mongoose.model<ICalendarEvent>('CalendarEvent', CalendarEventSchema);
