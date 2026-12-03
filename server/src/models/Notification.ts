import mongoose, { Document, Schema } from 'mongoose';

export type NotificationSenderRole = 'Mess Administrator' | 'Mess Manager' | 'System';
export type NotificationTargetAudience = 'All Students' | 'All Mess Managers' | 'Everyone' | 'Specific Dining Hall';
export type NotificationCategory = 'announcement' | 'menu' | 'timing' | 'attendance' | 'waste' | 'general';
export type NotificationPriority = 'normal' | 'high' | 'urgent';

export interface INotification extends Document {
  notificationId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  senderRole: NotificationSenderRole;
  senderId: string;
  senderName: string;
  senderHallId?: string; // e.g. "BH-01-M-1" if sent by a Mess Manager
  targetAudience: NotificationTargetAudience;
  targetHallId?: string; // e.g. "BH-01-M-1" or "BH-01" or undefined for All
  time: string; // Formatted date/time
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    notificationId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['announcement', 'menu', 'timing', 'attendance', 'waste', 'general'],
      default: 'announcement',
    },
    priority: {
      type: String,
      enum: ['normal', 'high', 'urgent'],
      default: 'normal',
    },
    senderRole: {
      type: String,
      enum: ['Mess Administrator', 'Mess Manager', 'System'],
      required: true,
      index: true,
    },
    senderId: { type: String, required: true, index: true },
    senderName: { type: String, required: true },
    senderHallId: { type: String, index: true },
    targetAudience: {
      type: String,
      enum: ['All Students', 'All Mess Managers', 'Everyone', 'Specific Dining Hall'],
      required: true,
      index: true,
    },
    targetHallId: { type: String, index: true },
    time: { type: String, required: true },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

NotificationSchema.index({ targetAudience: 1, targetHallId: 1, createdAt: -1 });

export const Notification =
  mongoose.models.Notification ||
  mongoose.model<INotification>('Notification', NotificationSchema);
