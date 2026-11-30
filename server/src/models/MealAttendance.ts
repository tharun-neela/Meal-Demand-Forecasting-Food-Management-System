import mongoose, { Document, Schema } from 'mongoose';

export interface IMealAttendance extends Document {
  attendanceId: string;
  studentId: string;
  hallId: string;
  mealType: string;
  attendanceDate: string;
  scannedAt: Date;
  verificationMethod: 'QR_SCAN' | 'MANUAL';
  gateTerminalId?: string;
}

const MealAttendanceSchema = new Schema<IMealAttendance>(
  {
    attendanceId: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, required: true, index: true },
    hallId: { type: String, required: true, index: true },
    mealType: { type: String, required: true },
    attendanceDate: { type: String, required: true, index: true },
    scannedAt: { type: Date, default: Date.now },
    verificationMethod: { type: String, enum: ['QR_SCAN', 'MANUAL'], default: 'QR_SCAN' },
    gateTerminalId: { type: String },
  },
  { timestamps: true }
);

// Prevent double scans for the same student on the same date and meal
MealAttendanceSchema.index({ studentId: 1, attendanceDate: 1, mealType: 1 }, { unique: true });

export const MealAttendance = mongoose.model<IMealAttendance>('MealAttendance', MealAttendanceSchema);
