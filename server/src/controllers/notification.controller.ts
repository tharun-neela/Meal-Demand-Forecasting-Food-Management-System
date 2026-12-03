import { Request, Response } from 'express';
import {
  addNotification,
  listNotifications,
  markNotificationAsRead,
  NotificationServiceError,
  removeNotification,
} from '../services/notificationStore';
import { areStudentsClearedSync } from '../services/studentStore';
import { realtimeBus } from '../services/realtimeBus';

export const getNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const { role, hallId, userId } = req.query as {
      role?: string;
      hallId?: string;
      userId?: string;
    };

    if (role === 'Student' && areStudentsClearedSync()) {
      res.status(200).json({ success: true, source: 'cleared', count: 0, data: [] });
      return;
    }

    const { data, source } = await listNotifications({ role, hallId, userId });
    res.status(200).json({ success: true, source, count: data.length, data });
  } catch (error: unknown) {
    console.error('[NotificationController] Error fetching notifications:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to fetch notifications';
    res.status(500).json({ success: false, message: 'Failed to fetch notifications', error: message });
  }
};

export const createNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { data, source } = await addNotification(req.body);
    realtimeBus.broadcast('notifications', 'created');
    res.status(201).json({
      success: true,
      source,
      message: 'Notification broadcast successfully',
      data,
    });
  } catch (error: unknown) {
    if (error instanceof NotificationServiceError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('[NotificationController] Error creating notification:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to create notification';
    res.status(500).json({ success: false, message: 'Failed to create notification', error: message });
  }
};

export const markNotificationRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const updated = await markNotificationAsRead(id);
    if (!updated) {
      res.status(404).json({ success: false, message: 'Notification not found' });
      return;
    }
    realtimeBus.broadcast('notifications', 'updated', { id });
    res.status(200).json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to mark read';
    res.status(500).json({ success: false, message: 'Failed to mark read', error: message });
  }
};

export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '');
    const removed = await removeNotification(id);
    if (!removed) {
      res.status(404).json({ success: false, message: 'Notification not found' });
      return;
    }
    realtimeBus.broadcast('notifications', 'deleted', { id });
    res.status(200).json({ success: true, message: 'Notification deleted successfully' });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to delete notification';
    res.status(500).json({ success: false, message: 'Failed to delete notification', error: message });
  }
};
