import mongoose, { Document, Schema } from 'mongoose';

export interface IDiningHallManager {
  uid: string;
  name: string;
  phone: string;
  salary: number;
}

export interface IDiningHall extends Document {
  hallId: string;
  name: string;
  status: 'Active' | 'Inactive';
  capacity: number;
  registered: number;
  staff: number;
  qrCode?: string;
  qrSecretPayload?: string;
  managers?: IDiningHallManager[];
  createdAt: Date;
  updatedAt: Date;
}

const DiningHallManagerSchema = new Schema<IDiningHallManager>(
  {
    uid: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    salary: { type: Number, required: true, default: 50000 },
  },
  { _id: false }
);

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
    managers: { type: [DiningHallManagerSchema], default: [] },
  },
  { timestamps: true }
);

export const DiningHall =
  mongoose.models.DiningHall || mongoose.model<IDiningHall>('DiningHall', DiningHallSchema);
