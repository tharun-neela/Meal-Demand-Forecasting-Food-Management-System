import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { User } from '../models/User';
import { DiningHall } from '../models/DiningHall';
import { Feedback } from '../models/Feedback';
import { DemandForecast } from '../models/DemandForecast';
import { WasteLog } from '../models/WasteLog';
import { Notification } from '../models/Notification';
import { StudentPoll } from '../models/StudentPoll';
import { KitchenPrepLog } from '../models/KitchenPrepLog';
import { MessMenu } from '../models/MessMenu';
import { MealSchedule } from '../models/MealSchedule';
import { INITIAL_MESS_MENUS } from '../data/menuSeedData';
import { INITIAL_MEAL_SCHEDULES } from '../services/scheduleStore';
import { generateMlDataset } from '../data/mlDatasetGenerator';

const seedDatabase = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lpu_mess_db';
  console.log(`[Seed] Connecting to MongoDB: ${uri}`);
  await mongoose.connect(uri);

  console.log('[Seed] Clearing all existing collections...');
  await Promise.all([
    User.deleteMany({}),
    DiningHall.deleteMany({}),
    Feedback.deleteMany({}),
    DemandForecast.deleteMany({}),
    WasteLog.deleteMany({}),
    Notification.deleteMany({}),
    StudentPoll.deleteMany({}),
    KitchenPrepLog.deleteMany({}),
    MessMenu.deleteMany({}),
    MealSchedule.deleteMany({}),
  ]);
  await MessMenu.insertMany(INITIAL_MESS_MENUS);
  await MealSchedule.insertMany(INITIAL_MEAL_SCHEDULES);
  console.log(`Seeded ${INITIAL_MESS_MENUS.length} MessMenu & ${INITIAL_MEAL_SCHEDULES.length} MealSchedule docs`);

  console.log('[Seed] Inserting 10 Dining Halls for Boys Hostels (BH-01 to BH-10)...');
  const diningHallsData = [
    { hallId: 'BH-01-M-1', name: 'BH-01 Dining Hall 1', status: 'Active', capacity: 1200, registered: 950, staff: 14, qrSecretPayload: 'LPU-MESS-BH01M1-PASS-2026' },
    { hallId: 'BH-01-M-2', name: 'BH-01 Dining Hall 2', status: 'Active', capacity: 1200, registered: 920, staff: 14, qrSecretPayload: 'LPU-MESS-BH01M2-PASS-2026' },
    { hallId: 'BH-02-M-1', name: 'BH-02 Dining Hall 1', status: 'Active', capacity: 1100, registered: 880, staff: 12, qrSecretPayload: 'LPU-MESS-BH02M1-PASS-2026' },
    { hallId: 'BH-02-M-2', name: 'BH-02 Dining Hall 2', status: 'Active', capacity: 1100, registered: 850, staff: 12, qrSecretPayload: 'LPU-MESS-BH02M2-PASS-2026' },
    { hallId: 'BH-03-M-1', name: 'BH-03 Dining Hall 1', status: 'Active', capacity: 1300, registered: 1050, staff: 15, qrSecretPayload: 'LPU-MESS-BH03M1-PASS-2026' },
    { hallId: 'BH-03-M-2', name: 'BH-03 Dining Hall 2', status: 'Active', capacity: 1300, registered: 1010, staff: 15, qrSecretPayload: 'LPU-MESS-BH03M2-PASS-2026' },
    { hallId: 'BH-04-M-1', name: 'BH-04 Dining Hall 1', status: 'Active', capacity: 1000, registered: 810, staff: 11, qrSecretPayload: 'LPU-MESS-BH04M1-PASS-2026' },
    { hallId: 'BH-04-M-2', name: 'BH-04 Dining Hall 2', status: 'Active', capacity: 1000, registered: 790, staff: 11, qrSecretPayload: 'LPU-MESS-BH04M2-PASS-2026' },
    { hallId: 'BH-10-M-1', name: 'BH-10 Dining Hall 1', status: 'Active', capacity: 1600, registered: 1350, staff: 18, qrSecretPayload: 'LPU-MESS-BH10M1-PASS-2026' },
    { hallId: 'BH-10-M-2', name: 'BH-10 Dining Hall 2', status: 'Active', capacity: 1600, registered: 1320, staff: 18, qrSecretPayload: 'LPU-MESS-BH10M2-PASS-2026' },
  ];
  await DiningHall.insertMany(diningHallsData);

  console.log('[Seed] Generating secure password hashes with bcrypt (10 rounds)...');
  const studentHash = await bcrypt.hash('Student@123', 10);
  const managerHash = await bcrypt.hash('Manager@123', 10);
  const adminHash = await bcrypt.hash('Admin@123', 10);
  const chefHash = await bcrypt.hash('Chef@123', 10);

  console.log('[Seed] Inserting Users (Hostels BH only, 1 Mess Manager per Dining Hall)...');
  const usersData = [
    // Mess Administrator
    {
      userId: 'MA-201',
      fullName: 'Dr. Rajesh Banerjee',
      email: 'admin@lpu.in',
      passwordHash: adminHash,
      role: 'Mess Administrator',
      diningHallId: 'BH-01-M-1',
      status: 'ACTIVE',
    },
    // Mess Managers (One per dining hall)
    {
      userId: 'MM-101',
      fullName: 'Mr. Ramesh Verma',
      email: 'mm101@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-01-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-102',
      fullName: 'Mr. Suresh Nair',
      email: 'mm102@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-01-M-2',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-201',
      fullName: 'Mr. Manoj Kumar',
      email: 'mm201@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-02-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-202',
      fullName: 'Mr. Vikram Joshi',
      email: 'mm202@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-02-M-2',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-301',
      fullName: 'Mr. Amit Sharma',
      email: 'mm301@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-03-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-302',
      fullName: 'Mr. Rajeev Gupta',
      email: 'mm302@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-03-M-2',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-401',
      fullName: 'Mr. Deepak Mishra',
      email: 'mm401@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-04-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-402',
      fullName: 'Mr. Pankaj Singh',
      email: 'mm402@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-04-M-2',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-1001',
      fullName: 'Mr. Anil Kapoor',
      email: 'mm1001@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-10-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'MM-1002',
      fullName: 'Mr. Sanjay Dutt',
      email: 'mm1002@lpu.in',
      passwordHash: managerHash,
      role: 'Mess Manager',
      diningHallId: 'BH-10-M-2',
      status: 'ACTIVE',
    },
    // Kitchen Staff
    {
      userId: 'KS-101',
      fullName: 'Chef Gurpreet Singh',
      email: 'chef.bh01m1@lpu.in',
      passwordHash: chefHash,
      role: 'Kitchen Staff',
      diningHallId: 'BH-01-M-1',
      status: 'ACTIVE',
    },
    {
      userId: 'KS-102',
      fullName: 'Chef Balwinder Sandhu',
      email: 'chef.bh01m2@lpu.in',
      passwordHash: chefHash,
      role: 'Kitchen Staff',
      diningHallId: 'BH-01-M-2',
      status: 'ACTIVE',
    },
    // Students (Strictly Boys Hostels BH-01, BH-02, BH-03, BH-04, BH-10)
    {
      userId: '12104523',
      fullName: 'Aarav Sharma',
      email: 'aarav.12104523@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-01 Room 314',
      diningHallId: 'BH-01-M-1',
      status: 'ACTIVE',
    },
    {
      userId: '12204918',
      fullName: 'Tharun Neela',
      email: 'tharun.12204918@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-01 Room 402',
      diningHallId: 'BH-01-M-1',
      status: 'ACTIVE',
    },
    {
      userId: '12108912',
      fullName: 'Rohan Verma',
      email: 'rohan.12108912@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-02 Room 215',
      diningHallId: 'BH-02-M-1',
      status: 'ACTIVE',
    },
    {
      userId: '12109944',
      fullName: 'Vikram Aditya',
      email: 'vikram.12109944@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-10 Room 518',
      diningHallId: 'BH-10-M-1',
      status: 'ACTIVE',
    },
    {
      userId: '12107722',
      fullName: 'Kartik Iyer',
      email: 'kartik.12107722@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-03 Room 112',
      diningHallId: 'BH-03-M-1',
      status: 'ACTIVE',
    },
    {
      userId: '12106633',
      fullName: 'Arjun Reddy',
      email: 'arjun.12106633@lpu.in',
      passwordHash: studentHash,
      role: 'Student',
      hostelRoom: 'BH-04 Room 204',
      diningHallId: 'BH-04-M-1',
      status: 'ACTIVE',
    },
  ];
  await User.insertMany(usersData);

  console.log('[Seed] Inserting Notifications (Admin + Mess Manager cross-communications)...');
  const notificationsData = [
    {
      notificationId: 'ntf-admin-01',
      title: 'Upcoming End-Term Examinations Mess Timings',
      body: 'All dining halls across BH-01 to BH-10 will serve early breakfast starting at 6:45 AM during the exam period from next Monday.',
      category: 'timing',
      priority: 'high',
      senderRole: 'Mess Administrator',
      senderId: 'MA-201',
      senderName: 'Dr. Rajesh Banerjee (Mess Admin)',
      targetAudience: 'All Students',
      time: 'Today, 09:30 AM',
      isRead: false,
    },
    {
      notificationId: 'ntf-admin-02',
      title: 'Monthly Food Hygiene & Single-Drum Waste Auditing Guidelines',
      body: 'All Mess Managers must record single-drum bulk waste daily by 3:00 PM and 10:00 PM. Any extra food prepared must be recorded in the extra food field.',
      category: 'waste',
      priority: 'urgent',
      senderRole: 'Mess Administrator',
      senderId: 'MA-201',
      senderName: 'Dr. Rajesh Banerjee (Mess Admin)',
      targetAudience: 'All Mess Managers',
      time: 'Today, 10:00 AM',
      isRead: false,
    },
    {
      notificationId: 'ntf-mgr-01',
      title: 'Special North-Indian Feast on Friday Dinner',
      body: 'BH-01 Dining Hall 1 will be serving Shahi Paneer, Dal Makhani, Gulab Jamun, and Garlic Naan this Friday. Kindly confirm your attendance poll.',
      category: 'menu',
      priority: 'normal',
      senderRole: 'Mess Manager',
      senderId: 'MM-101',
      senderName: 'Mr. Ramesh Verma (Mess Manager)',
      senderHallId: 'BH-01-M-1',
      targetAudience: 'Specific Dining Hall',
      targetHallId: 'BH-01-M-1',
      time: 'Today, 11:15 AM',
      isRead: false,
    },
    {
      notificationId: 'ntf-mgr-02',
      title: 'Dining Etiquette: Clean Tray Return Counter',
      body: 'Students are requested to empty remaining fluids in the wash sink and place trays gently on the conveyor to prevent breakage and maintain hygiene.',
      category: 'announcement',
      priority: 'normal',
      senderRole: 'Mess Manager',
      senderId: 'MM-101',
      senderName: 'Mr. Ramesh Verma (Mess Manager)',
      senderHallId: 'BH-01-M-1',
      targetAudience: 'All Students',
      time: 'Today, 01:20 PM',
      isRead: false,
    },
    {
      notificationId: 'ntf-mgr-03',
      title: 'BH-02-M-1 Kitchen Maintenance Notice',
      body: 'Water filter and steam kettle maintenance scheduled between 3:30 PM - 5:00 PM today. Evening snacks will be served on schedule.',
      category: 'timing',
      priority: 'normal',
      senderRole: 'Mess Manager',
      senderId: 'MM-201',
      senderName: 'Mr. Manoj Kumar (Mess Manager)',
      senderHallId: 'BH-02-M-1',
      targetAudience: 'Specific Dining Hall',
      targetHallId: 'BH-02-M-1',
      time: 'Today, 02:00 PM',
      isRead: false,
    },
  ];
  await Notification.insertMany(notificationsData);

  console.log('[Seed] Inserting Single-Drum Waste Logs (bulk waste metric in kg)...');
  await WasteLog.insertMany([
    {
      wasteId: 'w-20261128-lunch-bh01m1',
      hallId: 'BH-01-M-1',
      scheduleDate: '2026-11-28',
      mealType: 'lunch',
      totalFoodWastedKg: 28.5, // Single drum total plate + service waste
      extraFoodPreparedKg: 4.0, // Extra food quantity entered if prepared extra
      headcountServed: 915,
      costPerKgInr: 75.0,
      financialLossInr: 2137.5,
      loggedByStaffId: 'KS-101',
      mitigationNotes: 'Single drum waste recorded. Extra food was within acceptable 5kg buffer.',
    },
    {
      wasteId: 'w-20261128-lunch-bh02m1',
      hallId: 'BH-02-M-1',
      scheduleDate: '2026-11-28',
      mealType: 'lunch',
      totalFoodWastedKg: 22.0,
      extraFoodPreparedKg: 2.5,
      headcountServed: 840,
      costPerKgInr: 75.0,
      financialLossInr: 1650.0,
      loggedByStaffId: 'KS-102',
      mitigationNotes: 'Low waste today, students appreciated the dal tadka.',
    },
  ]);

  console.log('[Seed] Inserting Student Feedbacks for Boys Hostels...');
  const mlDataset = generateMlDataset();
  await Feedback.insertMany([
    {
      feedbackId: 'fb-101',
      studentId: '12104523',
      studentName: 'Aarav Sharma',
      studentHostel: 'BH-01 Room 314',
      hallId: 'BH-01-M-1',
      hallName: 'BH-01 Dining Hall 1',
      mealType: 'lunch',
      mealName: 'Executive North Indian Lunch',
      dateKey: '2026-11-28',
      dayOfWeek: 'Saturday',
      overallRating: 5,
      dishRatings: new Map([
        ['Paneer Butter Masala', 5],
        ['Dal Makhani', 5],
        ['Jeera Rice', 4],
      ]),
      selectedTags: ['Delicious Taste', 'Fresh & Piping Hot', 'Clean & Hygienic'],
      comments: 'Food quality in BH-01-M-1 was exceptional today. Dining hall hygiene was spot on.',
      photos: [],
      submittedAt: 'Today, 1:45 PM',
      status: 'reviewed',
      adminReply: 'Thank you Aarav! The culinary team put extra care into the spices today.',
      repliedAt: 'Today, 2:15 PM',
      isFlagged: false,
    },
    ...mlDataset.feedbacks,
  ]);

  console.log(`[Seed] Inserting ${mlDataset.forecasts.length} ML DemandForecast historical records (28 days)...`);
  await DemandForecast.insertMany(mlDataset.forecasts);

  console.log(`[Seed] Inserting ${mlDataset.kitchenPrepLogs.length} KitchenPrepLog per-dish records...`);
  await KitchenPrepLog.insertMany(mlDataset.kitchenPrepLogs);

  console.log(`[Seed] Inserting ${mlDataset.samplePolls.length} StudentPoll records...`);
  await StudentPoll.insertMany(mlDataset.samplePolls);

  console.log('✅ [Seed] Database successfully seeded with 10 BH Dining Halls, Mess Managers, Notifications, and 28-day ML Forecasting History!');
  await mongoose.connection.close();
  console.log('[Seed] Connection closed.');
};

seedDatabase().catch((err) => {
  console.error('❌ [Seed] Error populating database:', err);
  process.exit(1);
});
