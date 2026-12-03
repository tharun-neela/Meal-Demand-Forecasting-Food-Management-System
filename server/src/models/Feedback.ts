import mongoose, { Document, Schema } from 'mongoose';

export type MealType = 'breakfast' | 'lunch' | 'snacks' | 'dinner';
export type FeedbackStatus = 'pending' | 'reviewed' | 'resolved';

export interface IFeedback extends Document {
  feedbackId: string;
  studentId: string;
  studentName: string;
  studentHostel?: string;
  hallId: string;
  hallName: string;
  mealType: MealType;
  mealName: string;
  dateKey: string;
  dayOfWeek: string;
  overallRating: number;
  dishRatings: Map<string, number>;
  dishComments: Map<string, string>;
  selectedTags: string[];
  comments: string;
  photos: {
    id: string;
    name: string;
    size: string;
    dataUrl: string;
  }[];
  submittedAt: string;
  status: FeedbackStatus;
  adminReply?: string;
  repliedAt?: string;
  isFlagged: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackSchema = new Schema<IFeedback>(
  {
    feedbackId: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, required: true },
    studentHostel: { type: String },
    hallId: { type: String, required: true, index: true },
    hallName: { type: String, required: true },
    mealType: {
      type: String,
      required: true,
      enum: ['breakfast', 'lunch', 'snacks', 'dinner'],
    },
    mealName: { type: String, required: true },
    dateKey: { type: String, required: true, index: true },
    dayOfWeek: { type: String, required: true },
    overallRating: { type: Number, required: true, min: 1, max: 5 },
    dishRatings: { type: Map, of: Number, default: {} },
    dishComments: { type: Map, of: String, default: {} },
    selectedTags: [{ type: String }],
    comments: { type: String, default: '' },
    photos: [
      {
        id: String,
        name: String,
        size: String,
        dataUrl: String,
      },
    ],
    submittedAt: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'resolved'],
      default: 'pending',
      index: true,
    },
    adminReply: { type: String },
    repliedAt: { type: String },
    isFlagged: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

FeedbackSchema.index({ hallId: 1, dateKey: -1, mealType: 1 });
FeedbackSchema.index({ studentId: 1, dateKey: -1 });

export const Feedback =
  mongoose.models.Feedback || mongoose.model<IFeedback>('Feedback', FeedbackSchema);
