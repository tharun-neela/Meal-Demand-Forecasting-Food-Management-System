import mongoose from 'mongoose';
import { CalendarEvent, CalendarEventType } from '../models/CalendarEvent';
import { DayType } from '../models/DemandForecast';
import { ensureMongoConnected } from '../config/requireMongo';

export interface CalendarEventDTO {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  type: CalendarEventType;
  time: string;
  diningHall: string;
  description?: string;
}

export const INITIAL_CALENDAR_EVENTS: CalendarEventDTO[] = [
  {
    id: 'cal-seed-1',
    title: 'Mid-Term Examinations (Mess Early Breakfast)',
    date: '2026-12-07',
    type: 'exam',
    time: '06:45 AM – 09:00 AM',
    diningHall: 'All Dining Halls',
    description: 'Breakfast starts 45 minutes early across BH hostels during examination week.',
  },
  {
    id: 'cal-seed-2',
    title: 'Winter Cultural Mess Special Dinner',
    date: '2026-12-12',
    type: 'festival',
    time: '07:30 PM – 09:45 PM',
    diningHall: 'All Dining Halls',
    description: 'Special North & South Indian festive thali served for all registered hostel residents.',
  },
  {
    id: 'cal-seed-3',
    title: 'Semester Break Mess Closure Notice',
    date: '2026-12-25',
    type: 'holiday',
    time: 'All Day',
    diningHall: 'All Dining Halls',
    description: 'Reduced holiday dining schedule across campus hostels.',
  },
];

function toDto(doc: any): CalendarEventDTO {
  return {
    id: String(doc.eventId || doc.id || ''),
    title: String(doc.title || ''),
    date: String(doc.date || ''),
    type: (doc.type || 'event') as CalendarEventType,
    time: String(doc.time || 'All Day'),
    diningHall: String(doc.diningHall || 'All Dining Halls'),
    description: doc.description ? String(doc.description) : '',
  };
}

export async function listCalendarEvents(): Promise<CalendarEventDTO[]> {
  await ensureMongoConnected('list calendar events');
  const docs = await CalendarEvent.find({}).sort({ date: 1, createdAt: 1 }).lean();
  return docs.map(toDto);
}

export async function upsertCalendarEvent(
  raw: Partial<CalendarEventDTO>
): Promise<CalendarEventDTO> {
  const id = String(raw.id || '').trim() || `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const dto: CalendarEventDTO = {
    id,
    title: String(raw.title || '').trim(),
    date: String(raw.date || '').trim(),
    type: (['event', 'holiday', 'festival', 'exam'].includes(String(raw.type))
      ? raw.type
      : 'event') as CalendarEventType,
    time: String(raw.time || 'All Day').trim() || 'All Day',
    diningHall: String(raw.diningHall || 'All Dining Halls').trim() || 'All Dining Halls',
    description: String(raw.description || '').trim(),
  };

  if (!dto.title || !dto.date) {
    throw new Error('Title and date (YYYY-MM-DD) are required.');
  }

  await ensureMongoConnected('save calendar event');
  const saved = await CalendarEvent.findOneAndUpdate(
    { eventId: dto.id },
    {
      $set: {
        eventId: dto.id,
        title: dto.title,
        date: dto.date,
        type: dto.type,
        time: dto.time,
        diningHall: dto.diningHall,
        description: dto.description,
      },
    },
    { upsert: true, new: true }
  ).lean();
  return toDto(saved);
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  await ensureMongoConnected('delete calendar event');
  await CalendarEvent.deleteOne({ eventId: eventId.trim() });
}

/**
 * Resolves ML DayType automatically from MongoDB CalendarEvent collection for any target date & hall.
 */
export async function resolveCalendarContextForMl(
  dateKey: string,
  hallLabel?: string
): Promise<{ dayType: DayType; eventTitles: string[] }> {
  await ensureMongoConnected('resolve calendar ML dayType');
  const events = (await CalendarEvent.find({ date: dateKey }).lean()).map(toDto);

  const hallClean = (hallLabel || '').trim().toLowerCase();
  const blockMatch = hallClean.match(/(bh|gh)-?0*(\d+)/i);
  const blockPrefix = blockMatch ? `${blockMatch[1].toLowerCase()}-${blockMatch[2].padStart(2, '0')}` : '';

  const relevant = events.filter((ev) => {
    const target = ev.diningHall.trim().toLowerCase();
    if (target === 'all dining halls' || target === 'all') return true;
    if (!hallClean) return true;
    if (target === hallClean) return true;
    if (blockPrefix && target.includes(blockPrefix)) return true;
    return false;
  });

  const eventTitles = relevant.map((e) => `${e.title} (${e.type})`);
  let dayType: DayType = 'REGULAR';
  if (relevant.some((e) => e.type === 'holiday')) dayType = 'HOLIDAY';
  else if (relevant.some((e) => e.type === 'exam')) dayType = 'EXAM';
  else if (relevant.some((e) => e.type === 'festival' || e.type === 'event')) dayType = 'EVENT';
  else {
    const parsedDate = new Date(`${dateKey}T12:00:00Z`);
    if (!Number.isNaN(parsedDate.getTime())) {
      const dow = parsedDate.getUTCDay();
      if (dow === 0 || dow === 6) dayType = 'WEEKEND';
    }
  }
  return { dayType, eventTitles };
}

export async function resolveDayTypeForMl(
  dateKey: string,
  hallLabel?: string
): Promise<DayType> {
  const ctx = await resolveCalendarContextForMl(dateKey, hallLabel);
  return ctx.dayType;
}
