import mongoose from 'mongoose';
import { DishSuggestion } from '../models/DishSuggestion';

export interface DishSuggestionDTO {
  id: string;
  studentId?: string;
  studentName?: string;
  mealType: string;
  mess: string;
  dishName: string;
  reason: string;
  status: 'pending' | 'approved' | 'implemented';
  timestamp: string;
}

export async function listDishSuggestions(mess?: string): Promise<DishSuggestionDTO[]> {
  if (mongoose.connection.readyState !== 1) return [];
  const query = mess && mess !== 'all' ? { mess } : {};
  const docs = await DishSuggestion.find(query).sort({ createdAt: -1 }).limit(100).lean();
  return docs.map((d: any) => ({
    id: String(d.suggestionId || d._id),
    studentId: d.studentId ? String(d.studentId) : undefined,
    studentName: d.studentName ? String(d.studentName) : undefined,
    mealType: String(d.mealType || 'General'),
    mess: String(d.mess || 'BH-01 Mess'),
    dishName: String(d.dishName || ''),
    reason: String(d.reason || ''),
    status: d.status || 'pending',
    timestamp: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
  }));
}

export async function createDishSuggestion(
  input: Partial<DishSuggestionDTO>
): Promise<DishSuggestionDTO> {
  if (mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB connection is required to save dish suggestions.');
  }
  const dishName = String(input.dishName || '').trim();
  if (!dishName) {
    throw new Error('dishName is required.');
  }
  const suggestionId = `sug-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const created = await DishSuggestion.create({
    suggestionId,
    studentId: input.studentId,
    studentName: input.studentName,
    mealType: String(input.mealType || 'General'),
    mess: String(input.mess || 'BH-01 Mess'),
    dishName,
    reason: String(input.reason || '').trim(),
    status: 'pending',
  });
  return {
    id: created.suggestionId,
    studentId: created.studentId,
    studentName: created.studentName,
    mealType: created.mealType,
    mess: created.mess,
    dishName: created.dishName,
    reason: created.reason || '',
    status: created.status,
    timestamp: created.createdAt.toISOString(),
  };
}
