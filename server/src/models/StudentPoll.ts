import mongoose, { Schema, Document } from 'mongoose';

export interface IStudentPoll extends Document {
  studentId: string;
  hallId: string;
  targetDate: string; // YYYY-MM-DD
  mealType: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';
  choice: 'YES' | 'NOT_SURE' | 'NO';
  createdAt: Date;
  updatedAt: Date;
}

const StudentPollSchema = new Schema<IStudentPoll>(
  {
    studentId: { type: String, required: true, index: true },
    hallId: { type: String, required: true, index: true },
    targetDate: { type: String, required: true, index: true },
    mealType: {
      type: String,
      enum: ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'],
      required: true,
    },
    choice: { type: String, enum: ['YES', 'NOT_SURE', 'NO'], required: true },
  },
  { timestamps: true }
);

StudentPollSchema.index(
  { studentId: 1, hallId: 1, targetDate: 1, mealType: 1 },
  { unique: true }
);
StudentPollSchema.index({ hallId: 1, targetDate: 1, mealType: 1, choice: 1 });

export const StudentPoll =
  mongoose.models.StudentPoll ||
  mongoose.model<IStudentPoll>('StudentPoll', StudentPollSchema);
export default StudentPoll;
