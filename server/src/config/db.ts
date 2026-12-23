import fs from 'fs';
import net from 'net';
import path from 'path';
import { spawn } from 'child_process';
import mongoose from 'mongoose';
import { bootstrapDatabase } from '../services/dbBootstrap';

const RETRY_INTERVAL_MS = 5000;
const AUTO_START_RETRY_MS = 1800;
const AUTO_START_COOLDOWN_MS = 30000;

let retryTimer: NodeJS.Timeout | null = null;
let isConnecting = false;
let hasLoggedUnavailable = false;
let lastAutoStartAttempt = 0;

function parseLocalMongoTarget(uri: string): { host: string; port: number } | null {
  try {
    if (!uri.startsWith('mongodb://')) return null;
    const parsed = new URL(uri);
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== '127.0.0.1' && hostname !== 'localhost') return null;
    const port = parsed.port ? Number(parsed.port) : 27017;
    return {
      host: '127.0.0.1',
      port: Number.isFinite(port) && port > 0 ? port : 27017,
    };
  } catch {
    return null;
  }
}

function isPortOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (open: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(500);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function findMongodBinary(): string {
  if (process.platform === 'win32') {
    const programFilesDirs = ['C:\\Program Files\\MongoDB\\Server', 'C:\\Program Files (x86)\\MongoDB\\Server'];
    for (const baseDir of programFilesDirs) {
      if (!fs.existsSync(baseDir)) continue;
      const versions = fs
        .readdirSync(baseDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

      for (const ver of versions) {
        const candidate = path.join(baseDir, ver, 'bin', 'mongod.exe');
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }
  return 'mongod';
}

async function tryAutoStartLocalMongo(uri: string): Promise<boolean> {
  if (process.env.DISABLE_AUTO_MONGO === 'true') return false;
  if (Date.now() - lastAutoStartAttempt < AUTO_START_COOLDOWN_MS) return false;

  const target = parseLocalMongoTarget(uri);
  if (!target) return false;

  const alreadyListening = await isPortOpen(target.host, target.port);
  if (alreadyListening) return false;

  lastAutoStartAttempt = Date.now();
  const dbPath = path.resolve(__dirname, '../../data/mongodb');
  fs.mkdirSync(dbPath, { recursive: true });
  const mongodBin = findMongodBinary();

  try {
    const child = spawn(
      mongodBin,
      ['--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--port', String(target.port)],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }
    );
    child.on('error', (spawnErr) => {
      console.warn('[MongoDB] Could not auto-start local mongod:', spawnErr.message);
    });
    child.unref();
    console.log(`[MongoDB] Starting local database daemon (${dbPath}) on port ${target.port}...`);
    return true;
  } catch (err) {
    console.warn('[MongoDB] Auto-start skipped:', (err as Error).message);
    return false;
  }
}

const scheduleReconnect = (delayMs = RETRY_INTERVAL_MS): void => {
  if (retryTimer || mongoose.connection.readyState === 1) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void connectDB();
  }, delayMs);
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
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 45000,
      family: 4,
    });
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    hasLoggedUnavailable = false;
    console.log(`[MongoDB] Connected successfully to database: ${mongoose.connection.name}`);
    console.log(`[MongoDB] Host: ${mongoose.connection.host}:${mongoose.connection.port}`);
    void bootstrapDatabase();
  } catch (error) {
    const startedLocal = await tryAutoStartLocalMongo(uri);
    if (!hasLoggedUnavailable) {
      hasLoggedUnavailable = true;
      console.warn(
        '[MongoDB] Connection unavailable (retrying automatically until MongoDB starts):',
        (error as Error).message
      );
    }
    scheduleReconnect(startedLocal ? AUTO_START_RETRY_MS : RETRY_INTERVAL_MS);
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
