import { Request, Response } from 'express';
import { Notification, INotification } from '../models/Notification';

export const getNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const { role, hallId, userId } = req.query as {
      role?: string;
      hallId?: string;
      userId?: string;
    };

    let query: Record<string, any> = {};

    if (role === 'Mess Administrator') {
      // Administrator can view all notifications (including broadcasts by Mess Managers)
      query = {};
    } else if (role === 'Mess Manager') {
      // Mess Manager sees:
      // 1. Announcements sent to 'All Mess Managers' or 'Everyone'
      // 2. Announcements targeted to their specific hall
      // 3. Announcements sent BY themselves
      query = {
        $or: [
          { targetAudience: { $in: ['All Mess Managers', 'Everyone'] } },
          { targetHallId: hallId },
          { senderId: userId },
          { senderRole: 'Mess Manager', senderHallId: hallId },
        ],
      };
    } else if (role === 'Student') {
      // Student sees:
      // 1. Announcements targeted to 'All Students' or 'Everyone'
      // 2. Announcements targeted to their specific dining hall
      query = {
        $or: [
          { targetAudience: { $in: ['All Students', 'Everyone'] } },
          ...(hallId ? [{ targetHallId: hallId }] : []),
        ],
      };
    }

    const notifications = await Notification.find(query).sort({ createdAt: -1 }).limit(100);
    res.status(200).json({ success: true, count: notifications.length, data: notifications });
  } catch (error: any) {
    console.error('[NotificationController] Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch notifications', error: error.message });
  }
};

export const createNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      title,
      body,
      category = 'announcement',
      priority = 'normal',
      senderRole,
      senderId,
      senderName,
      senderHallId,
      targetAudience,
      targetHallId,
    } = req.body;

    if (!title || !body || !senderRole || !senderId || !targetAudience) {
      res.status(400).json({
        success: false,
        message: 'Missing required notification fields (title, body, senderRole, senderId, targetAudience)',
      });
      return;
    }

    // Role verification: Mess Manager can only send to students or their hall
    if (senderRole === 'Mess Manager' && targetAudience === 'All Mess Managers') {
      res.status(403).json({
        success: false,
        message: 'Mess Managers cannot broadcast directly to All Mess Managers.',
      });
      return;
    }

    const now = new Date();
    const formattedTime = `Today, ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

    const newNotification = new Notification({
      notificationId: `ntf-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: title.trim(),
      body: body.trim(),
      category,
      priority,
      senderRole,
      senderId,
      senderName,
      senderHallId,
      targetAudience,
      targetHallId: targetHallId || undefined,
      time: formattedTime,
      isRead: false,
    });

    const saved = await newNotification.save();
    res.status(201).json({ success: true, message: 'Notification broadcast successfully', data: saved });
  } catch (error: any) {
    console.error('[NotificationController] Error creating notification:', error);
    res.status(500).json({ success: false, message: 'Failed to create notification', error: error.message });
  }
};

export const markNotificationRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const updated = await Notification.findOneAndUpdate(
      { notificationId: id },
      { isRead: true },
      { new: true }
    );
    if (!updated) {
      res.status(404).json({ success: false, message: 'Notification not found' });
      return;
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Failed to mark read', error: error.message });
  }
};

export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await Notification.findOneAndDelete({ notificationId: id });
    if (!deleted) {
      res.status(404).json({ success: false, message: 'Notification not found' });
      return;
    }
    res.status(200).json({ success: true, message: 'Notification deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Failed to delete notification', error: error.message });
  }
};
