import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { AppState } from '../models/AppState';
import { DiningHall } from '../models/DiningHall';
import { User } from '../models/User';
import { Notification } from '../models/Notification';
import { MessMenu } from '../models/MessMenu';
import { MealSchedule } from '../models/MealSchedule';
import { CalendarEvent } from '../models/CalendarEvent';
import { WasteLog } from '../models/WasteLog';
import { Feedback } from '../models/Feedback';
import { DemandForecast } from '../models/DemandForecast';
import { KitchenPrepLog } from '../models/KitchenPrepLog';
import { StudentPoll } from '../models/StudentPoll';
import { INITIAL_DINING_HALLS } from './diningHallStore';
import { hydrateStaffCacheFromMongo } from './staffStore';
import { hydrateStudentCacheFromMongo } from './studentStore';
import { INITIAL_NOTIFICATIONS } from './notificationStore';
import { INITIAL_CALENDAR_EVENTS } from './calendarStore';
import { INITIAL_MESS_MENUS } from '../data/menuSeedData';
import { INITIAL_MEAL_SCHEDULES } from './scheduleStore';
import { generateMlDataset } from '../data/mlDatasetGenerator';

let bootstrapPromise: Promise<void> | null = null;

/**
 * Ensures all 15 collections in MongoDB `lpu_mess_db` are initialized cleanly once,
 * indexed, and immediately visible in MongoDB Compass—without overwriting any
 * user edits or explicit deletions (`AppState` gates re-seeding).
 */
export async function bootstrapDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 1) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      const marker = await AppState.findOne({ key: 'bootstrap_v1' }).lean();

      // 1. Dining Halls (initial BH-01..BH-05 aligned with Admin UI)
      if (!marker && (await DiningHall.countDocuments()) === 0) {
        await DiningHall.insertMany(
          INITIAL_DINING_HALLS.map((h) => ({
            hallId: h.hallId,
            name: h.name,
            status: h.status,
            capacity: h.capacity,
            registered: h.registered,
            staff: h.staff,
            qrCode: h.qrCode,
            managers: h.managers,
          }))
        );
      }

      // 2. Mess Administrator core account (`MA-201`)
      if (!(await User.findOne({ userId: 'MA-201' }).lean())) {
        const adminHash = await bcrypt.hash('Admin@123', 10);
        await User.create({
          userId: 'MA-201',
          fullName: 'Dr. Rajesh Banerjee',
          email: 'admin@lpu.in',
          passwordHash: adminHash,
          role: 'Mess Administrator',
          diningHallId: 'bh-01',
          status: 'ACTIVE',
        });
      }

      // 3. Hydrate Staff & Student stores in MongoDB (seeds initial staff/students if AppState unset)
      await Promise.all([
        hydrateStaffCacheFromMongo(),
        hydrateStudentCacheFromMongo(),
      ]);

      // 4. Menus & Schedules
      if (!marker && (await MessMenu.countDocuments()) === 0) {
        await MessMenu.insertMany(INITIAL_MESS_MENUS);
      }
      if (!marker && (await MealSchedule.countDocuments()) === 0) {
        await MealSchedule.insertMany(INITIAL_MEAL_SCHEDULES);
      }

      // 5. Notifications
      if (!marker && (await Notification.countDocuments()) === 0) {
        await Notification.insertMany(INITIAL_NOTIFICATIONS);
      }

      // 6. Calendar Events (drives ML `dayType` automatically)
      if (!marker && (await CalendarEvent.countDocuments()) === 0) {
        await CalendarEvent.insertMany(
          INITIAL_CALENDAR_EVENTS.map((c) => ({
            eventId: c.id,
            title: c.title,
            date: c.date,
            type: c.type,
            time: c.time,
            diningHall: c.diningHall,
            description: c.description,
          }))
        );
      }

      // 7. Initial Waste Logs, Feedbacks & 28-Day ML Food Demand Dataset
      if (!marker) {
        const mlDataset = generateMlDataset();
        const todayStr = new Date().toISOString().split('T')[0];

        if ((await WasteLog.countDocuments()) === 0) {
          await WasteLog.insertMany([
            {
              wasteId: 'FW-101',
              hallId: 'BH-01-M-1',
              scheduleDate: todayStr,
              mealType: 'lunch',
              mealSession: 'Lunch',
              dishName: 'Dal Makhani & Steamed Rice',
              category: 'Plate Waste',
              totalFoodWastedKg: 54.5,
              extraFoodPreparedKg: 14,
              headcountServed: 155,
              peopleFed: 155,
              avgGramsPerPerson: 352,
              aiCalculationReason:
                'AI portion estimate: ~350g balanced dal & rice serving (54,500g / 352g = 155 people).',
              aiModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
              recordedBy: 'Mr. Ramesh Verma (Mess Manager)',
              mitigationNotes:
                'Students left extra rice on trays during second batch rush.',
              repurposeStatus: 'Composted / Disposed',
              costPerKgInr: 75,
              financialLossInr: 4087.5,
            },
            {
              wasteId: 'FW-102',
              hallId: 'BH-01-M-1',
              scheduleDate: todayStr,
              mealType: 'dinner',
              mealSession: 'Dinner',
              dishName: 'Mix Veg & Yellow Dal Tadka',
              category: 'Kitchen Surplus / Extra Cooked',
              totalFoodWastedKg: 64.0,
              extraFoodPreparedKg: 18,
              headcountServed: 164,
              peopleFed: 164,
              avgGramsPerPerson: 390,
              aiCalculationReason:
                'AI portion estimate: ~390g vegetable sabzi & dal tadka portion (64,000g / 390g = 164 people).',
              aiModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
              recordedBy: 'Mr. Ramesh Verma (Mess Manager)',
              mitigationNotes:
                'Surplus mix veg repurposed into breakfast vegetable cutlets.',
              repurposedDish: 'Crispy Veg Cutlets',
              repurposeStatus: 'Repurposed',
              costPerKgInr: 75,
              financialLossInr: 4800,
            },
          ]);
        }

        if ((await Feedback.countDocuments()) === 0) {
          await Feedback.insertMany(
            mlDataset.feedbacks.map((f) => ({
              ...f,
              dishRatings: new Map(Object.entries(f.dishRatings || {})),
            }))
          );
        }

        if ((await DemandForecast.countDocuments()) === 0) {
          await DemandForecast.insertMany(mlDataset.forecasts);
        }

        if ((await KitchenPrepLog.countDocuments()) === 0) {
          await KitchenPrepLog.insertMany(mlDataset.kitchenPrepLogs);
        }

        if ((await StudentPoll.countDocuments()) === 0) {
          await StudentPoll.insertMany(mlDataset.samplePolls);
        }

        await AppState.findOneAndUpdate(
          { key: 'bootstrap_v1' },
          { $set: { key: 'bootstrap_v1', initialized: true, meta: { version: 1 } } },
          { upsert: true }
        );
      }

      console.log('[MongoDB] Database bootstrap & auth caches ready (lpu_mess_db)');
    } catch (err) {
      console.warn('[MongoDB] Bootstrap warning:', (err as Error).message);
    } finally {
      bootstrapPromise = null;
    }
  })();

  return bootstrapPromise;
}
