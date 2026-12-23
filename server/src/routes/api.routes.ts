import { Router } from 'express';
import jwt from 'jsonwebtoken';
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
  getKitchenEntry,
  getKitchenReuseTips,
  getMlHealth,
  getPollSummary,
  postAttendanceScan,
  postGenerateForecast,
  postKitchenEntry,
  postKitchenReuseTips,
  postStudentPoll,
} from '../controllers/forecast.controller';
import { listDiningHalls, syncDiningHalls } from '../services/diningHallStore';
import {
  addStudentMember,
  deleteAllStudents,
  deleteSingleStudent,
  listStudentsDirectory,
  restoreDefaultStudents,
  updateStudentMember,
} from '../services/studentStore';
import {
  addStaffMember,
  addStaffMemberByManager,
  deleteAllStaffMembers,
  deleteStaffMember,
  deleteStaffMemberByManager,
  isStaffTokenValidSync,
  listStaffMembers,
  MANAGER_EDITABLE_ROLES,
  resolveManagerDiningHallName,
  restoreDefaultStaffMembers,
  sameDiningHall,
  syncHallManagersDirectory,
  updateStaffMember,
  updateStaffRoleByManager,
} from '../services/staffStore';
import { StaffRoleType } from '../models/StaffMember';
import { authenticateJWT, AuthRequest, requireRole } from '../middleware/auth.middleware';

const router = Router();

import { realtimeBus, RealtimeSyncEvent } from '../services/realtimeBus';
import {
  createFeedbackRecord,
  listFeedbacks,
  updateFeedbackRecord,
} from '../services/feedbackStore';
import {
  deleteWasteLog,
  getAdminWasteOverview,
  getWasteAiBoard,
  listWasteLogs,
  saveWasteAiBoard,
  upsertWasteLog,
} from '../services/wasteStore';
import {
  deleteCalendarEvent,
  listCalendarEvents,
  upsertCalendarEvent,
} from '../services/calendarStore';
import {
  getGateScanBillingSummary,
  listAttendanceRecords,
  savePlateBillingRate,
} from '../services/attendanceStore';
import {
  createDishSuggestion,
  listDishSuggestions,
} from '../services/suggestionStore';

// Public routes
router.get('/health', getHealthStatus);
router.get('/project-info', getProjectInfo);
router.post('/auth/login', login);

// Dining halls routes for directory, managers & QR sync
router.get('/dining-halls', async (_req, res) => {
  try {
    const { data, source } = await listDiningHalls();
    res.json({ success: true, source, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch dining halls';
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dining halls',
      error: message,
    });
  }
});

router.put('/dining-halls/sync', async (req, res) => {
  try {
    const { data, source } = await syncDiningHalls(req.body?.halls);
    await syncHallManagersDirectory(data);
    res.json({ success: true, source, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to sync dining halls';
    res.status(400).json({
      success: false,
      message: 'Failed to sync dining halls',
      error: message,
    });
  }
});

// Student directory routes for Mess Admin student management
router.get('/students', async (_req, res) => {
  try {
    const { cleared, data } = await listStudentsDirectory();
    res.json({ success: true, cleared, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch students';
    res.status(500).json({
      success: false,
      message: 'Failed to fetch students',
      error: message,
    });
  }
});

router.post('/students', async (req, res) => {
  try {
    const record = await addStudentMember(req.body || {});
    res.status(201).json({ success: true, data: record });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add student';
    res.status(400).json({ success: false, message });
  }
});

router.patch('/students/:regNo', async (req, res) => {
  try {
    const targetRegNo = decodeURIComponent(String(req.params.regNo || ''));
    const result = await updateStudentMember(targetRegNo, req.body || {});
    res.json({ success: true, data: result.record, previousRegNo: result.previousRegNo });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update student';
    const status = message.includes('not found') ? 404 : 400;
    res.status(status).json({ success: false, message });
  }
});

router.delete('/students', async (_req, res) => {
  try {
    const result = await deleteAllStudents();
    res.json({
      success: true,
      message: 'All student records and student portal data have been deleted.',
      ...result,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete students';
    res.status(500).json({
      success: false,
      message: 'Failed to delete students',
      error: message,
    });
  }
});

router.delete('/students/:regNo', async (req, res) => {
  try {
    const targetRegNo = decodeURIComponent(String(req.params.regNo || ''));
    await deleteSingleStudent(targetRegNo);
    res.json({
      success: true,
      message: `Student ${targetRegNo} deleted and login access revoked.`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete student';
    res.status(500).json({ success: false, message });
  }
});

router.post('/students/restore', async (_req, res) => {
  try {
    const data = await restoreDefaultStudents();
    res.json({ success: true, cleared: false, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to restore students';
    res.status(500).json({ success: false, message });
  }
});

// Admin Staff & Roles management routes (with UID revocation and auth sync)
router.get('/staff', async (_req, res) => {
  try {
    const { data, clearedAllStaff } = await listStaffMembers();
    res.json({ success: true, clearedAllStaff, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch staff records';
    res.status(500).json({
      success: false,
      message: 'Failed to fetch staff records',
      error: message,
    });
  }
});

router.post('/staff', async (req, res) => {
  try {
    const record = await addStaffMember(req.body || {});
    res.status(201).json({ success: true, data: record });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add staff member';
    res.status(400).json({ success: false, message });
  }
});

router.patch('/staff/:uid', async (req, res) => {
  try {
    const targetUid = decodeURIComponent(req.params.uid || '');
    const result = await updateStaffMember(targetUid, req.body || {});
    res.json({ success: true, data: result.record, previousUid: result.previousUid });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update staff member';
    const status = message.includes('not found') ? 404 : 400;
    res.status(status).json({ success: false, message });
  }
});

router.delete('/staff', async (_req, res) => {
  try {
    const result = await deleteAllStaffMembers();
    res.json({
      success: true,
      message: 'All staff records deleted and login credentials revoked.',
      ...result,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete all staff';
    res.status(500).json({ success: false, message });
  }
});

router.delete('/staff/:uid', async (req, res) => {
  try {
    const targetUid = decodeURIComponent(req.params.uid || '');
    await deleteStaffMember(targetUid);
    res.json({
      success: true,
      message: `Staff member ${targetUid} removed and login credentials revoked.`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete staff member';
    res.status(500).json({ success: false, message });
  }
});

router.post('/staff/restore', async (_req, res) => {
  try {
    const data = await restoreDefaultStaffMembers();
    res.json({ success: true, count: data.length, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to restore staff';
    res.status(500).json({ success: false, message });
  }
});

function readOptionalTokenContext(req: AuthRequest): {
  tokenValid: boolean;
  userId?: string;
  hallHint?: string;
} {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { tokenValid: true };
  }
  try {
    const secret = process.env.JWT_SECRET || 'lpu_mess_super_secret_jwt_key_2026_secure';
    const decoded = jwt.verify(authHeader.split(' ')[1], secret) as {
      userId?: string;
      role?: string;
      diningHallName?: string;
      diningHallId?: string;
    };
    if (decoded.userId && decoded.role && !isStaffTokenValidSync(decoded.userId, decoded.role)) {
      return { tokenValid: false };
    }
    return {
      tokenValid: true,
      userId: decoded.userId,
      hallHint: decoded.diningHallName || decoded.diningHallId,
    };
  } catch {
    return { tokenValid: false };
  }
}

// Manager-scoped Staff & Roles endpoints (strictly isolated to the logged-in manager's dining hall)
router.get('/manager/staff', async (req: AuthRequest, res) => {
  try {
    const tokenCtx = readOptionalTokenContext(req);
    if (!tokenCtx.tokenValid) {
      return res.status(401).json({ success: false, message: 'Invalid or revoked session.' });
    }
    const managerUid = tokenCtx.userId || String(req.query.managerUid || '').trim();
    const hallHint = tokenCtx.hallHint || String(req.query.hallHint || '').trim();
    const hallName = await resolveManagerDiningHallName(managerUid, hallHint);

    if (!hallName) {
      res.json({ success: true, diningHall: null, count: 0, data: [] });
      return;
    }

    const { data } = await listStaffMembers();
    const scoped = data
      .filter(
        (member) =>
          member.role !== 'Manager' &&
          (MANAGER_EDITABLE_ROLES as string[]).includes(member.role) &&
          sameDiningHall(member.diningHall, hallName)
      )
      .map((member) => ({
        uid: member.uid,
        name: member.name,
        role: member.role,
        diningHall: member.diningHall,
      }));

    res.json({
      success: true,
      diningHall: hallName,
      count: scoped.length,
      data: scoped,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch manager staff';
    res.status(500).json({ success: false, message });
  }
});

router.post('/manager/staff', async (req: AuthRequest, res) => {
  try {
    const tokenCtx = readOptionalTokenContext(req);
    if (!tokenCtx.tokenValid) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }

    const managerUid = tokenCtx.userId || String(req.body?.managerUid || '').trim();
    const hallHint = tokenCtx.hallHint || String(req.body?.hallHint || '').trim();
    const created = await addStaffMemberByManager({
      uid: String(req.body?.uid || ''),
      name: String(req.body?.name || ''),
      role: req.body?.role as StaffRoleType,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      salary: req.body?.salary !== undefined ? Number(req.body.salary) : undefined,
      managerUid,
      hallHint,
    });

    realtimeBus.broadcast('staff', 'created', { hallId: created.diningHall });
    res.status(201).json({
      success: true,
      data: {
        uid: created.uid,
        name: created.name,
        role: created.role,
        diningHall: created.diningHall,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add staff member';
    const status = message.includes('Access denied') || message.includes('Managers can only')
      ? 403
      : 400;
    res.status(status).json({ success: false, message });
  }
});

router.delete('/manager/staff/:uid', async (req: AuthRequest, res) => {
  try {
    const tokenCtx = readOptionalTokenContext(req);
    if (!tokenCtx.tokenValid) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }

    const managerUid = tokenCtx.userId || String(req.query.managerUid || req.body?.managerUid || '').trim();
    const hallHint = tokenCtx.hallHint || String(req.query.hallHint || req.body?.hallHint || '').trim();
    const targetUid = decodeURIComponent(String(req.params.uid || ''));

    const removed = await deleteStaffMemberByManager({
      uid: targetUid,
      managerUid,
      hallHint,
    });

    realtimeBus.broadcast('staff', 'deleted', { hallId: removed.diningHall });
    res.json({
      success: true,
      message: `Removed staff member ${removed.removedUid}.`,
      removedUid: removed.removedUid,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to remove staff member';
    const status =
      message.includes('Access denied') || message.includes('cannot remove')
        ? 403
        : message.includes('not found')
        ? 404
        : 400;
    res.status(status).json({ success: false, message });
  }
});

router.patch('/manager/staff/:uid/role', async (req: AuthRequest, res) => {
  try {
    const tokenCtx = readOptionalTokenContext(req);
    if (!tokenCtx.tokenValid) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }

    const managerUid = tokenCtx.userId || String(req.body?.managerUid || '').trim();
    const hallHint = tokenCtx.hallHint || String(req.body?.hallHint || '').trim();
    const targetUid = decodeURIComponent(String(req.params.uid || ''));
    const nextRole = req.body?.role as StaffRoleType;

    const updated = await updateStaffRoleByManager({
      uid: targetUid,
      role: nextRole,
      managerUid,
      hallHint,
    });

    res.json({
      success: true,
      data: {
        uid: updated.uid,
        name: updated.name,
        role: updated.role,
        diningHall: updated.diningHall,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update staff role';
    const status = message.includes('Access denied') || message.includes('cannot modify')
      ? 403
      : 400;
    res.status(status).json({ success: false, message });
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

// Demand Forecasting, Polls & Wastage Orchestration Routes
router.get('/ml/health', getMlHealth);
router.post('/polls', postStudentPoll);
router.get('/polls/summary', getPollSummary);
router.post('/attendance/scan', postAttendanceScan);
router.get('/attendance/summary', async (req, res) => {
  try {
    const hallId = String(req.query.hallId || '').trim();
    const dateKey = req.query.dateKey ? String(req.query.dateKey).trim() : undefined;
    const data = await getGateScanBillingSummary(hallId, dateKey);
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to load gate scan billing summary',
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
router.put('/attendance/rate', async (req, res) => {
  try {
    const hallId = String(req.body?.hallId || '').trim();
    const ratePerPlateInr = Number(req.body?.ratePerPlateInr);
    if (!hallId || !Number.isFinite(ratePerPlateInr) || ratePerPlateInr < 0) {
      res.status(400).json({
        success: false,
        message: 'Valid hallId and non-negative ratePerPlateInr are required.',
      });
      return;
    }
    const savedRate = await savePlateBillingRate(hallId, ratePerPlateInr);
    realtimeBus.broadcast('attendance', 'updated', { hallId });
    const summary = await getGateScanBillingSummary(hallId, req.body?.dateKey ? String(req.body.dateKey) : undefined);
    res.json({ success: true, ratePerPlateInr: savedRate, data: summary });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to save agreed per-plate rate',
      error: error instanceof Error ? error.message : String(error),
    });
  }
});
router.get('/attendance', async (req, res) => {
  try {
    const data = await listAttendanceRecords({
      studentId: req.query.studentId ? String(req.query.studentId) : undefined,
      hallId: req.query.hallId ? String(req.query.hallId) : undefined,
      dateKey: req.query.dateKey ? String(req.query.dateKey) : undefined,
    });
    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load meal attendance records', error: String(error) });
  }
});
router.get('/kitchen/entry', getKitchenEntry);
router.post('/kitchen/entry', postKitchenEntry);
router.get('/kitchen/reuse-tips', getKitchenReuseTips);
router.post('/kitchen/reuse-tips', postKitchenReuseTips);
router.post('/forecasts/generate', postGenerateForecast);
router.get('/forecasts/mape-report', getEvaluationAnalytics);
router.get('/waste/analysis', getEvaluationAnalytics);

// Real-Time Cross-Portal SSE Stream
router.get('/events/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`retry: 3000\nevent: connected\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);

  const onSync = (ev: RealtimeSyncEvent) => {
    try {
      res.write(`event: sync\ndata: ${JSON.stringify(ev)}\n\n`);
    } catch {
      // client closed stream
    }
  };
  realtimeBus.on('sync', onSync);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      // client closed stream
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeBus.off('sync', onSync);
  });
});

// Student Feedback & Ratings Routes (MongoDB Single Source of Truth)
router.get('/feedbacks', async (req, res) => {
  try {
    const data = await listFeedbacks({
      hallId: req.query.hallId ? String(req.query.hallId) : undefined,
      studentId: req.query.studentId ? String(req.query.studentId) : undefined,
    });
    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch feedbacks', error: String(error) });
  }
});

router.post('/feedbacks', async (req, res) => {
  try {
    const data = await createFeedbackRecord(req.body || {});
    realtimeBus.broadcast('feedbacks', 'created', { hallId: data.hallId, id: data.id });
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to create feedback' });
  }
});

router.patch('/feedbacks/:id', async (req, res) => {
  try {
    const data = await updateFeedbackRecord(String(req.params.id || ''), req.body || {});
    realtimeBus.broadcast('feedbacks', 'updated', { hallId: data.hallId, id: data.id });
    res.json({ success: true, data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to update feedback';
    res.status(msg.includes('not found') ? 404 : 400).json({ success: false, message: msg });
  }
});

// Food Waste Logs & AI Board Routes
router.get('/waste/admin-overview', async (_req, res) => {
  try {
    const data = await getAdminWasteOverview();
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to load admin waste overview',
    });
  }
});

router.get('/waste', async (req, res) => {
  try {
    const data = await listWasteLogs(req.query.hallId ? String(req.query.hallId) : undefined);
    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch food waste logs', error: String(error) });
  }
});

router.post('/waste', async (req, res) => {
  try {
    const data = await upsertWasteLog(req.body || {});
    realtimeBus.broadcast('waste', 'created', { hallId: data.hallId, id: data.id });
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to save food waste log' });
  }
});

router.patch('/waste/:id', async (req, res) => {
  try {
    const data = await upsertWasteLog({ ...(req.body || {}), id: String(req.params.id || '') });
    realtimeBus.broadcast('waste', 'updated', { hallId: data.hallId, id: data.id });
    res.json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to update food waste log' });
  }
});

router.delete('/waste/:id', async (req, res) => {
  try {
    await deleteWasteLog(String(req.params.id || ''));
    realtimeBus.broadcast('waste', 'deleted', { id: String(req.params.id || '') });
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to delete food waste log' });
  }
});

router.get('/waste/board', async (req, res) => {
  try {
    const hallId = String(req.query.hallId || 'BH-01');
    const data = await getWasteAiBoard(hallId);
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load waste AI board', error: String(error) });
  }
});

router.put('/waste/board', async (req, res) => {
  try {
    const hallId = String(req.body?.hallId || req.body?.board?.hallId || 'BH-01');
    const board = req.body && 'board' in req.body ? req.body.board : req.body;
    const data = await saveWasteAiBoard(hallId, board);
    realtimeBus.broadcast('waste', 'updated', { hallId });
    res.json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to save waste AI board' });
  }
});

// Campus Calendar & Events Routes (Also feeds ML dayType)
router.get('/calendar', async (_req, res) => {
  try {
    const data = await listCalendarEvents();
    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load calendar events', error: String(error) });
  }
});

router.post('/calendar', async (req, res) => {
  try {
    const data = await upsertCalendarEvent(req.body || {});
    realtimeBus.broadcast('calendar', 'created', { id: data.id, date: data.date });
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to save calendar event' });
  }
});

router.patch('/calendar/:id', async (req, res) => {
  try {
    const data = await upsertCalendarEvent({ ...(req.body || {}), id: String(req.params.id || '') });
    realtimeBus.broadcast('calendar', 'updated', { id: data.id, date: data.date });
    res.json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to update calendar event' });
  }
});

router.delete('/calendar/:id', async (req, res) => {
  try {
    await deleteCalendarEvent(String(req.params.id || ''));
    realtimeBus.broadcast('calendar', 'deleted', { id: String(req.params.id || '') });
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to delete calendar event' });
  }
});

// Dish Suggestions Routes
router.get('/suggestions', async (req, res) => {
  try {
    const data = await listDishSuggestions(req.query.mess ? String(req.query.mess) : undefined);
    res.json({ success: true, count: data.length, data });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch suggestions', error: String(error) });
  }
});

router.post('/suggestions', async (req, res) => {
  try {
    const data = await createDishSuggestion(req.body || {});
    realtimeBus.broadcast('suggestions', 'created', { id: data.id, mess: data.mess });
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(400).json({ success: false, message: error instanceof Error ? error.message : 'Failed to save dish suggestion' });
  }
});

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
