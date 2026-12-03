import { Request, Response } from 'express';
import {
  listAllMealSchedules,
  resetAllMealSchedules,
  ScheduleServiceError,
  syncAllMealSchedules,
  upsertDiningHallSchedule,
} from '../services/scheduleStore';
import { realtimeBus } from '../services/realtimeBus';

function handleScheduleError(res: Response, error: unknown, fallback: string): void {
  if (error instanceof ScheduleServiceError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
}

export async function getSchedules(_req: Request, res: Response): Promise<void> {
  try {
    const result = await listAllMealSchedules();
    res.json(result);
  } catch (error) {
    handleScheduleError(res, error, 'Failed to fetch meal schedules');
  }
}

export async function saveHallSchedule(req: Request, res: Response): Promise<void> {
  try {
    const hallId = String(req.params.hallId || req.body?.hallId || '');
    const result = await upsertDiningHallSchedule(hallId, req.body || {});
    realtimeBus.broadcast('schedules', 'updated', { hallId });
    res.json(result);
  } catch (error) {
    handleScheduleError(res, error, 'Failed to update dining hall meal schedule');
  }
}

export async function syncSchedules(req: Request, res: Response): Promise<void> {
  try {
    const list = req.body?.schedules ?? req.body;
    const result = await syncAllMealSchedules(list);
    realtimeBus.broadcast('schedules', 'synced');
    res.json(result);
  } catch (error) {
    handleScheduleError(res, error, 'Failed to synchronize meal schedules');
  }
}

export async function resetSchedules(_req: Request, res: Response): Promise<void> {
  try {
    const result = await resetAllMealSchedules();
    realtimeBus.broadcast('schedules', 'updated');
    res.json(result);
  } catch (error) {
    handleScheduleError(res, error, 'Failed to reset meal schedules');
  }
}
