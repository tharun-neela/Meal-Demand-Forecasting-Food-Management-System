import mongoose from 'mongoose';

export const connectDB = async (): Promise<void> => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lpu_mess_db';
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`[MongoDB] Connected successfully to database: ${mongoose.connection.name}`);
    console.log(`[MongoDB] Host: ${mongoose.connection.host}:${mongoose.connection.port}`);
  } catch (error) {
    console.warn('[MongoDB] Connection unavailable (using local fallback store until MongoDB starts):', (error as Error).message);
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('[MongoDB] Disconnected from database');
});

mongoose.connection.on('error', (err) => {
  console.error('[MongoDB] Runtime error:', err);
});
