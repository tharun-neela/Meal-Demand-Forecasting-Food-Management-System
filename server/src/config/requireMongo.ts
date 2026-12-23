import mongoose from 'mongoose';

/**
 * Ensures MongoDB is connected before executing any read/write operation.
 * Waits briefly if a connection handshake is currently in progress (readyState === 2),
 * and never falls back to flat files.
 */
export async function ensureMongoConnected(
  context = 'database operation',
  waitMs = 12000
): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline && (mongoose.connection.readyState as number) === 2) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    if ((mongoose.connection.readyState as number) === 1) return;
  }

  throw new Error(
    `MongoDB database is not connected (readyState=${mongoose.connection.readyState}). Cannot perform ${context}.`
  );
}
