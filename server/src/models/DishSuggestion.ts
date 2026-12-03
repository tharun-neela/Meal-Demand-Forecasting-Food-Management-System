import mongoose, { Document, Schema } from 'mongoose';

export interface IDishSuggestion extends Document {
  suggestionId: string;
  studentId?: string;
  studentName?: string;
  mealType: string;
  mess: string;
  dishName: string;
  reason?: string;
  status: 'pending' | 'approved' | 'implemented';
  createdAt: Date;
  updatedAt: Date;
}

const DishSuggestionSchema = new Schema<IDishSuggestion>(
  {
    suggestionId: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, index: true },
    studentName: { type: String },
    mealType: { type: String, default: 'General' },
    mess: { type: String, default: 'BH-01 Mess', index: true },
    dishName: { type: String, required: true, trim: true },
    reason: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'implemented'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

DishSuggestionSchema.index({ mess: 1, createdAt: -1 });

export const DishSuggestion =
  mongoose.models.DishSuggestion ||
  mongoose.model<IDishSuggestion>('DishSuggestion', DishSuggestionSchema);
