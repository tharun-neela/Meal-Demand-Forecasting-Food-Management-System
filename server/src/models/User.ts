import mongoose, { Document, Schema } from 'mongoose';

export type UserRole = 'Student' | 'Mess Administrator' | 'Kitchen Staff' | 'Mess Manager' | 'Finance Officer';

export interface IUser extends Document {
  userId: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  hostelRoom?: string;
  diningHallId?: string;
  mealType?: '2 Meal' | '3 Meal' | '4 Meal';
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    userId: { type: String, required: true, unique: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: ['Student', 'Mess Administrator', 'Kitchen Staff', 'Mess Manager', 'Finance Officer'],
      default: 'Student',
    },
    hostelRoom: { type: String, trim: true },
    diningHallId: { type: String, trim: true, ref: 'DiningHall' },
    mealType: { type: String, enum: ['2 Meal', '3 Meal', '4 Meal'], default: '4 Meal' },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true }
);

UserSchema.index({ role: 1, diningHallId: 1 });

export const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
