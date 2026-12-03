import mongoose, { Document, Schema } from 'mongoose';

export type AttendanceStatus = 'Approved' | 'Not Approved' | 'Fraud';

export interface IMealAttendance extends Document {
  attendanceId: string;
  studentId: string;
  studentName?: string;
  hallId: string;
  hallName?: string;
  mealType: string;
  mealName?: string;
  mealPlan?: string;
  attendanceDate: string; // YYYY-MM-DD
  timestampLabel?: string;
  status: AttendanceStatus;
  qrPayload?: string;
  token?: string;
  dayType?: string;
  scannedAt: Date;
  verificationMethod: 'QR_SCAN' | 'MANUAL';
  gateTerminalId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const MealAttendanceSchema = new Schema<IMealAttendance>(
  {
    attendanceId: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String },
    hallId: { type: String, required: true, index: true },
    hallName: { type: String },
    mealType: { type: String, required: true },
    mealName: { type: String },
    mealPlan: { type: String },
    attendanceDate: { type: String, required: true, index: true },
    timestampLabel: { type: String },
    status: {
      type: String,
      enum: ['Approved', 'Not Approved', 'Fraud'],
      default: 'Approved',
    },
    qrPayload: { type: String },
    token: { type: String },
    dayType: { type: String, default: 'REGULAR' },
    scannedAt: { type: Date, default: Date.now },
    verificationMethod: {
      type: String,
      enum: ['QR_SCAN', 'MANUAL'],
      default: 'QR_SCAN',
    },
    gateTerminalId: { type: String },
  },
  { timestamps: true }
);

// Prevent double scans for the same student on the same date and meal
MealAttendanceSchema.index(
  { studentId: 1, attendanceDate: 1, mealType: 1 },
  { unique: true }
);
MealAttendanceSchema.index({ studentId: 1, attendanceDate: -1 });
MealAttendanceSchema.index({ hallId: 1, attendanceDate: -1, mealType: 1 });

export const MealAttendance =
  mongoose.models.MealAttendance ||
  mongoose.model<IMealAttendance>('MealAttendance', MealAttendanceSchema);
