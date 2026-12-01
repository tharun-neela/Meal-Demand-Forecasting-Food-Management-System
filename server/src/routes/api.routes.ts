import { Router } from 'express';
import mongoose from 'mongoose';
import { getHealthStatus, getProjectInfo } from '../controllers/status.controller';
import { login, getMe } from '../controllers/auth.controller';
import {
  getNotifications,
  createNotification,
  markNotificationRead,
  deleteNotification,
} from '../controllers/notification.controller';
import {
  getMenus,
  getMenuByHostel,
  createHostel,
  patchHostel,
  removeHostel,
  createWeek,
  patchWeek,
  removeWeek,
  replaceMealSlot,
  addSlotDishes,
  editSlotDish,
  deleteSlotDish,
  clearDayOrMeal,
  syncMenus,
  resetMenus,
} from '../controllers/menu.controller';
import {
  getSchedules,
  saveHallSchedule,
  syncSchedules,
  resetSchedules,
} from '../controllers/schedule.controller';
import {
  getEvaluationAnalytics,
  getMlHealth,
  getPollSummary,
  postAttendanceScan,
  postGenerateForecast,
  postKitchenEntry,
  postRetrainModel,
  postStudentPoll,
} from '../controllers/forecast.controller';
import { DiningHall } from '../models/DiningHall';
import { User } from '../models/User';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware';

const router = Router();

// Public routes
router.get('/health', getHealthStatus);
router.get('/project-info', getProjectInfo);
router.post('/auth/login', login);

// Dining halls route for selection dropdowns
router.get('/dining-halls', async (_req, res) => {
  try {
    const halls = await DiningHall.find({ status: 'Active' }).sort({ hallId: 1 });
    res.json({ success: true, count: halls.length, data: halls });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dining halls',
      error: error.message,
    });
  }
});

// Student directory route for Mess Admin student management
router.get('/students', async (_req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      res.json({ success: true, count: 0, data: [] });
      return;
    }

    const students = await User.find({ role: 'Student' })
      .select('userId fullName hostelRoom diningHallId mealType status -_id')
      .sort({ userId: 1 });

    res.json({ success: true, count: students.length, data: students });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch students',
      error: error.message,
    });
  }
});

// Notifications routes
router.get('/notifications', getNotifications);
router.post('/notifications', createNotification);
router.patch('/notifications/:id/read', markNotificationRead);
router.delete('/notifications/:id', deleteNotification);

// 5-Level Mess Menu Management Routes
router.get('/menus', getMenus);
router.get('/menus/:hostelId', getMenuByHostel);
router.post('/menus/hostel', createHostel);
router.patch('/menus/hostel/:hostelId', patchHostel);
router.delete('/menus/hostel/:hostelId', removeHostel);
router.post('/menus/hostel/:hostelId/weeks', createWeek);
router.patch('/menus/hostel/:hostelId/weeks/:weekId', patchWeek);
router.delete('/menus/hostel/:hostelId/weeks/:weekId', removeWeek);
router.put('/menus/slot', replaceMealSlot);
router.post('/menus/dishes', addSlotDishes);
router.patch('/menus/dishes', editSlotDish);
router.delete('/menus/dishes', deleteSlotDish);
router.post('/menus/day-clear', clearDayOrMeal);
router.put('/menus/sync', syncMenus);
router.post('/menus/reset', resetMenus);

// Dining Hall Meal Schedules Routes
router.get('/schedules', getSchedules);
router.put('/schedules/sync', syncSchedules);
router.put('/schedules/:hallId', saveHallSchedule);
router.post('/schedules/reset', resetSchedules);

// 6-Stage ML Demand Forecasting & Food-Waste Orchestration Routes
router.get('/ml/health', getMlHealth);
router.post('/polls', postStudentPoll);
router.get('/polls/summary', getPollSummary);
router.post('/attendance/scan', postAttendanceScan);
router.post('/kitchen/entry', postKitchenEntry);
router.post('/forecasts/generate', postGenerateForecast);
router.post('/forecasts/retrain', postRetrainModel);
router.get('/forecasts/mape-report', getEvaluationAnalytics);
router.get('/waste/analysis', getEvaluationAnalytics);

// Protected routes (Requires valid JWT)
router.get('/auth/me', authenticateJWT, getMe);

// Example RBAC Protected Route: Only Mess Manager and Administrators can access
router.get(
  '/manager/forecast-dashboard',
  authenticateJWT,
  requireRole('Mess Manager', 'Mess Administrator', 'Administrator'),
  (_req, res) => {
    res.json({
      success: true,
      message: 'Access granted to Mess Demand Forecasting & Inventory metrics.',
      data: {
        forecastedAttendance: 1420,
        estimatedWasteReduction: '18.4%',
      },
    });
  }
);

export default router;
