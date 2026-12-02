import mongoose from 'mongoose';

const RETRY_INTERVAL_MS = 5000;
let retryTimer: NodeJS.Timeout | null = null;
let isConnecting = false;
let hasLoggedUnavailable = false;

const scheduleReconnect = (): void => {
  if (retryTimer || mongoose.connection.readyState === 1) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void connectDB();
  }, RETRY_INTERVAL_MS);
  retryTimer.unref?.();
};

export const connectDB = async (): Promise<void> => {
  if (isConnecting || mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
    return;
  }

  isConnecting = true;
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lpu_mess_db';

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    hasLoggedUnavailable = false;
    console.log(`[MongoDB] Connected successfully to database: ${mongoose.connection.name}`);
    console.log(`[MongoDB] Host: ${mongoose.connection.host}:${mongoose.connection.port}`);
  } catch (error) {
    if (!hasLoggedUnavailable) {
      hasLoggedUnavailable = true;
      console.warn(
        '[MongoDB] Connection unavailable (retrying automatically every 5s until MongoDB starts):',
        (error as Error).message
      );
    }
    scheduleReconnect();
  } finally {
    isConnecting = false;
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('[MongoDB] Disconnected from database');
  scheduleReconnect();
});

mongoose.connection.on('error', (err) => {
  console.error('[MongoDB] Runtime error:', err.message);
});
