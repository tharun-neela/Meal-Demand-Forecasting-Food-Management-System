import { DiningHall, IDiningHallManager } from '../models/DiningHall';
import { realtimeBus } from './realtimeBus';
import { ensureMongoConnected } from '../config/requireMongo';

export interface StoredDiningHall {
  id: string;
  hallId: string;
  name: string;
  status: 'Active' | 'Inactive';
  capacity: number;
  registered: number;
  staff: number;
  qrCode?: string;
  managers: IDiningHallManager[];
}

export const INITIAL_DINING_HALLS: StoredDiningHall[] = [
  {
    id: 'bh-01',
    hallId: 'bh-01',
    name: 'BH-01 Mess',
    status: 'Active',
    capacity: 2000,
    registered: 1500,
    staff: 15,
    managers: [
      {
        uid: 'MM-101',
        name: 'Mr. Ramesh Verma',
        phone: '+91 98765 10101',
        salary: 52000,
      },
    ],
  },
  {
    id: 'bh-02',
    hallId: 'bh-02',
    name: 'BH-02 Mess',
    status: 'Active',
    capacity: 1500,
    registered: 1200,
    staff: 12,
    managers: [
      {
        uid: 'MM-201',
        name: 'Mr. Manoj Kumar',
        phone: '+91 98765 20101',
        salary: 50000,
      },
    ],
  },
  {
    id: 'bh-03',
    hallId: 'bh-03',
    name: 'BH-03 Mess',
    status: 'Active',
    capacity: 1800,
    registered: 1100,
    staff: 14,
    managers: [
      {
        uid: 'MM-301',
        name: 'Mr. Amit Sharma',
        phone: '+91 98765 30101',
        salary: 51000,
      },
    ],
  },
  {
    id: 'bh-04',
    hallId: 'bh-04',
    name: 'BH-04 Mess',
    status: 'Active',
    capacity: 2500,
    registered: 1950,
    staff: 18,
    managers: [
      {
        uid: 'MM-401',
        name: 'Mr. Deepak Mishra',
        phone: '+91 98765 40101',
        salary: 54000,
      },
    ],
  },
  {
    id: 'bh-05',
    hallId: 'bh-05',
    name: 'BH-05 Mess',
    status: 'Active',
    capacity: 2200,
    registered: 1400,
    staff: 16,
    managers: [
      {
        uid: 'MM-501',
        name: 'Mr. Anil Kapoor',
        phone: '+91 98765 50101',
        salary: 51500,
      },
    ],
  },
];

export async function listDiningHalls(): Promise<{
  data: StoredDiningHall[];
  source: 'mongodb';
}> {
  await ensureMongoConnected('list dining halls');
  const docs = await DiningHall.find({}).sort({ hallId: 1 }).lean();
  const plain = docs.map((d) =>
    sanitizeHall({
      id: String((d as { hallId?: string }).hallId || ''),
      hallId: String((d as { hallId?: string }).hallId || ''),
      name: String((d as { name?: string }).name || ''),
      status: (d as { status?: 'Active' | 'Inactive' }).status,
      capacity: Number((d as { capacity?: number }).capacity),
      registered: Number((d as { registered?: number }).registered),
      staff: Number((d as { staff?: number }).staff),
      qrCode: (d as { qrCode?: string }).qrCode,
      managers: (d as { managers?: IDiningHallManager[] }).managers,
    })
  );
  return { data: plain, source: 'mongodb' };
}

export async function syncDiningHalls(
  rawList: unknown
): Promise<{ data: StoredDiningHall[]; source: 'mongodb' }> {
  await ensureMongoConnected('sync dining halls');
  if (!Array.isArray(rawList)) {
    throw new Error('halls array is required');
  }

  const sanitized = rawList
    .map((h) => sanitizeHall(h as Partial<StoredDiningHall>))
    .filter((h) => h.id.length > 0 && h.name.length > 0);

  await DiningHall.deleteMany({});
  if (sanitized.length > 0) {
    await DiningHall.insertMany(
      sanitized.map((h) => ({
        hallId: h.hallId,
        name: h.name,
        status: h.status,
        capacity: h.capacity,
        registered: h.registered,
        staff: h.staff,
        qrCode: h.qrCode,
        managers: h.managers,
      }))
    );
  }
  realtimeBus.broadcast('diningHalls', 'synced', { count: sanitized.length });
  return { data: sanitized, source: 'mongodb' };
}

function sanitizeManagers(raw: unknown): IDiningHallManager[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m) => {
      const obj = m as Partial<IDiningHallManager>;
      return {
        uid: String(obj.uid || '').trim(),
        name: String(obj.name || '').trim(),
        phone: String(obj.phone || '').trim(),
        salary: Math.max(0, Number(obj.salary) || 0),
      };
    })
    .filter((m) => m.uid.length > 0 && m.name.length > 0);
}

function sanitizeHall(raw: Partial<StoredDiningHall>): StoredDiningHall {
  const hallId = String(raw.hallId || raw.id || '').trim();
  const id = String(raw.id || hallId).trim();
  return {
    id,
    hallId: hallId || id,
    name: String(raw.name || hallId || 'Mess Hall').trim(),
    status: raw.status === 'Inactive' ? 'Inactive' : 'Active',
    capacity: Math.max(0, Number(raw.capacity) || 0),
    registered: Math.max(0, Number(raw.registered) || 0),
    staff: Math.max(0, Number(raw.staff) || 0),
    qrCode: typeof raw.qrCode === 'string' && raw.qrCode.trim() ? raw.qrCode : undefined,
    managers: sanitizeManagers(raw.managers),
  };
}
