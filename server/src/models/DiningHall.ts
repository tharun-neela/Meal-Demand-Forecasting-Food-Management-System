import mongoose, { Document, Schema } from 'mongoose';

export interface IDiningHall extends Document {
  hallId: string;
  name: string;
  status: 'Active' | 'Inactive';
  capacity: number;
  registered: number;
  staff: number;
  qrCode?: string;
  qrSecretPayload?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DiningHallSchema = new Schema<IDiningHall>(
  {
    hallId: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, unique: true, trim: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    capacity: { type: Number, required: true, default: 1500 },
    registered: { type: Number, required: true, default: 0 },
    staff: { type: Number, required: true, default: 10 },
    qrCode: { type: String },
    qrSecretPayload: { type: String },
  },
  { timestamps: true }
);

export const DiningHall = mongoose.model<IDiningHall>('DiningHall', DiningHallSchema);
