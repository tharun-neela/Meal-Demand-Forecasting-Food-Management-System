import mongoose, { Document, Schema } from 'mongoose';

export interface IAppState extends Document {
  key: string;
  initialized: boolean;
  clearedAll: boolean;
  revokedIds: string[];
  meta?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const AppStateSchema = new Schema<IAppState>(
  {
    key: { type: String, required: true, unique: true, index: true },
    initialized: { type: Boolean, default: false },
    clearedAll: { type: Boolean, default: false },
    revokedIds: { type: [String], default: [] },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

export const AppState =
  mongoose.models.AppState || mongoose.model<IAppState>('AppState', AppStateSchema);
