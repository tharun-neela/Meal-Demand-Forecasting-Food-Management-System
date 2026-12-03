import mongoose from 'mongoose';
import { Feedback, FeedbackStatus, MealType } from '../models/Feedback';
import { areStudentsClearedSync } from './studentStore';
import { sameDiningHall } from './staffStore';

export interface FeedbackDTO {
  id: string;
  studentId: string;
  studentName: string;
  studentHostel: string;
  hallId: string;
  hallName: string;
  mealType: MealType;
  mealName: string;
  dateKey: string;
  dayOfWeek: string;
  overallRating: number;
  dishRatings: Record<string, number>;
  dishComments: Record<string, string>;
  selectedTags: string[];
  comments: string;
  photos: Array<{ id: string; name: string; size: string; dataUrl: string }>;
  submittedAt: string;
  status: FeedbackStatus;
  adminReply?: string;
  repliedAt?: string;
  isFlagged: boolean;
}

function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function mapToPlain<T>(raw: unknown): Record<string, T> {
  if (!raw) return {};
  if (raw instanceof Map) return Object.fromEntries(raw.entries()) as Record<string, T>;
  if (typeof raw === 'object') return raw as Record<string, T>;
  return {};
}

function toDto(doc: any): FeedbackDTO {
  return {
    id: String(doc.feedbackId || doc.id || ''),
    studentId: String(doc.studentId || ''),
    studentName: String(doc.studentName || 'Student'),
    studentHostel: String(doc.studentHostel || 'BH-01'),
    hallId: String(doc.hallId || 'bh-01'),
    hallName: String(doc.hallName || 'BH-01 Mess'),
    mealType: (doc.mealType || 'lunch') as MealType,
    mealName: String(doc.mealName || 'Meal Service'),
    dateKey: String(doc.dateKey || ''),
    dayOfWeek: String(doc.dayOfWeek || ''),
    overallRating: Number(doc.overallRating) || 3,
    dishRatings: mapToPlain<number>(doc.dishRatings),
    dishComments: mapToPlain<string>(doc.dishComments),
    selectedTags: Array.isArray(doc.selectedTags) ? doc.selectedTags.map(String) : [],
    comments: String(doc.comments || ''),
    photos: Array.isArray(doc.photos)
      ? doc.photos.map((p: any) => ({
          id: String(p.id || ''),
          name: String(p.name || ''),
          size: String(p.size || ''),
          dataUrl: String(p.dataUrl || ''),
        }))
      : [],
    submittedAt: String(doc.submittedAt || 'Recently'),
    status: (doc.status || 'pending') as FeedbackStatus,
    adminReply: doc.adminReply ? String(doc.adminReply) : undefined,
    repliedAt: doc.repliedAt ? String(doc.repliedAt) : undefined,
    isFlagged: Boolean(doc.isFlagged),
  };
}

export async function listFeedbacks(filters?: {
  hallId?: string;
  studentId?: string;
}): Promise<FeedbackDTO[]> {
  if (areStudentsClearedSync()) {
    return [];
  }

  if (!isMongoConnected()) {
    return [];
  }

  const query: Record<string, unknown> = {};
  if (filters?.studentId) {
    query.studentId = filters.studentId.trim();
  }

  const docs = await Feedback.find(query).sort({ createdAt: -1 }).limit(300).lean();
  let mapped = docs.map(toDto);

  if (filters?.hallId && filters.hallId !== 'all') {
    const target = filters.hallId.trim();
    mapped = mapped.filter(
      (f) =>
        sameDiningHall(f.hallId, target) ||
        sameDiningHall(f.hallName, target) ||
        f.hallId.toLowerCase() === target.toLowerCase()
    );
  }

  return mapped;
}

export async function createFeedbackRecord(
  input: Partial<FeedbackDTO>
): Promise<FeedbackDTO> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB connection is required to store student feedback.');
  }

  const feedbackId =
    String(input.id || '').trim() ||
    `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const created = await Feedback.create({
    feedbackId,
    studentId: String(input.studentId || '12204918').trim(),
    studentName: String(input.studentName || 'Student').trim(),
    studentHostel: String(input.studentHostel || 'BH-01'),
    hallId: String(input.hallId || 'bh-01').trim(),
    hallName: String(input.hallName || 'BH-01 Mess').trim(),
    mealType: input.mealType || 'lunch',
    mealName: String(input.mealName || 'Mess Meal').trim(),
    dateKey: String(input.dateKey || new Date().toISOString().split('T')[0]),
    dayOfWeek:
      String(input.dayOfWeek || '') ||
      new Date().toLocaleDateString('en-US', { weekday: 'long' }),
    overallRating: Math.min(5, Math.max(1, Number(input.overallRating) || 3)),
    dishRatings: input.dishRatings || {},
    dishComments: input.dishComments || {},
    selectedTags: Array.isArray(input.selectedTags) ? input.selectedTags : [],
    comments: String(input.comments || '').trim(),
    photos: Array.isArray(input.photos) ? input.photos : [],
    submittedAt:
      String(input.submittedAt || '') ||
      `Today, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    status: input.status || 'pending',
    isFlagged: Boolean(input.isFlagged),
  });

  return toDto(created.toObject());
}

export async function updateFeedbackRecord(
  feedbackId: string,
  patch: {
    status?: FeedbackStatus;
    isFlagged?: boolean;
    adminReply?: string;
    repliedAt?: string;
  }
): Promise<FeedbackDTO> {
  if (!isMongoConnected()) {
    throw new Error('MongoDB connection is required to update feedback.');
  }

  const setObj: Record<string, unknown> = {};
  if (patch.status !== undefined) setObj.status = patch.status;
  if (patch.isFlagged !== undefined) setObj.isFlagged = Boolean(patch.isFlagged);
  if (patch.adminReply !== undefined) setObj.adminReply = patch.adminReply;
  if (patch.repliedAt !== undefined) setObj.repliedAt = patch.repliedAt;

  const updated = await Feedback.findOneAndUpdate(
    { feedbackId: feedbackId.trim() },
    { $set: setObj },
    { new: true }
  ).lean();

  if (!updated) {
    throw new Error(`Feedback "${feedbackId}" not found.`);
  }
  return toDto(updated);
}
