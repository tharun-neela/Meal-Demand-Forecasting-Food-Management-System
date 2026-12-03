import mongoose, { Document, Schema } from 'mongoose';

export type StaffRoleType =
  | 'Manager'
  | 'Head Cook'
  | 'Prep Cook'
  | 'Serving'
  | 'Dishwashers & Cleaning Staff';

export interface IStaffMember extends Document {
  uid: string;
  name: string;
  role: StaffRoleType;
  diningHall: string;
  phone: string;
  salary: number;
  createdAt: Date;
  updatedAt: Date;
}

const StaffMemberSchema = new Schema<IStaffMember>(
  {
    uid: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      required: true,
      enum: [
        'Manager',
        'Head Cook',
        'Prep Cook',
        'Serving',
        'Dishwashers & Cleaning Staff',
      ],
    },
    diningHall: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    salary: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export const StaffMember =
  mongoose.models.StaffMember ||
  mongoose.model<IStaffMember>('StaffMember', StaffMemberSchema);
