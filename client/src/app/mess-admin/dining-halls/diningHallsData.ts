import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";

export interface DiningHallManager {
  uid: string;
  name: string;
  phone: string;
  salary: number;
}

export interface DiningHall {
  id: string;
  name: string;
  status: "Active" | "Inactive";
  capacity: number;
  registered: number;
  staff: number;
  qrCode?: string; // Base64 data URL or image URL; falls back to dummy QR
  managers?: DiningHallManager[];
}

export const DEFAULT_DINING_HALLS: DiningHall[] = [
  {
    id: "bh-01",
    name: "BH-01 Mess",
    status: "Active",
    capacity: 2000,
    registered: 1500,
    staff: 15,
    managers: [
      {
        uid: "MM-101",
        name: "Mr. Ramesh Verma",
        phone: "+91 98765 10101",
        salary: 52000,
      },
    ],
  },
  {
    id: "bh-02",
    name: "BH-02 Mess",
    status: "Active",
    capacity: 1500,
    registered: 1200,
    staff: 12,
    managers: [
      {
        uid: "MM-201",
        name: "Mr. Manoj Kumar",
        phone: "+91 98765 20101",
        salary: 50000,
      },
    ],
  },
  {
    id: "bh-03",
    name: "BH-03 Mess",
    status: "Active",
    capacity: 1800,
    registered: 1100,
    staff: 14,
    managers: [
      {
        uid: "MM-301",
        name: "Mr. Amit Sharma",
        phone: "+91 98765 30101",
        salary: 51000,
      },
    ],
  },
  {
    id: "bh-04",
    name: "BH-04 Mess",
    status: "Active",
    capacity: 2500,
    registered: 1950,
    staff: 18,
    managers: [
      {
        uid: "MM-401",
        name: "Mr. Deepak Mishra",
        phone: "+91 98765 40101",
        salary: 54000,
      },
    ],
  },
  {
    id: "bh-05",
    name: "BH-05 Mess",
    status: "Active",
    capacity: 2200,
    registered: 1400,
    staff: 16,
    managers: [
      {
        uid: "MM-501",
        name: "Mr. Anil Kapoor",
        phone: "+91 98765 50101",
        salary: 51500,
      },
    ],
  },
];

export const DINING_HALLS_STORAGE_KEY = "mess_admin_dining_halls";

function normalizeHallList(rawList: unknown[]): DiningHall[] {
  return rawList.map((raw) => {
    const item = raw as Partial<DiningHall> & { hallId?: string };
    const id = String(item.id || item.hallId || "").trim() || `hall-${Date.now()}`;
    const matchedDefault = DEFAULT_DINING_HALLS.find(
      (d) => d.id.toLowerCase() === id.toLowerCase()
    );
    const managers = Array.isArray(item.managers)
      ? item.managers
      : matchedDefault?.managers || [];
    return {
      id,
      name: String(item.name || id).trim(),
      status: item.status === "Inactive" ? "Inactive" : "Active",
      capacity: Number(item.capacity) || 0,
      registered: Number(item.registered) || 0,
      staff: Number(item.staff) || 0,
      qrCode: typeof item.qrCode === "string" && item.qrCode ? item.qrCode : undefined,
      managers,
    };
  });
}

export function loadDiningHalls(): DiningHall[] {
  if (typeof window === "undefined") return DEFAULT_DINING_HALLS;
  try {
    const stored = localStorage.getItem(DINING_HALLS_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalizeHallList(parsed);
      }
    }
    localStorage.setItem(DINING_HALLS_STORAGE_KEY, JSON.stringify(DEFAULT_DINING_HALLS));
  } catch {
    // ignore storage errors
  }
  return DEFAULT_DINING_HALLS;
}

export function createCleanHallId(name: string, existing: DiningHall[]): string {
  const baseSlug =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "dining-hall";

  const taken = new Set(existing.map((h) => h.id.toLowerCase()));
  if (!taken.has(baseSlug)) return baseSlug;

  let suffix = 2;
  while (taken.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

export async function syncDiningHallsToServer(halls: DiningHall[]): Promise<void> {
  try {
    await fetch(`${getApiBaseUrl()}/dining-halls/sync`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        halls: halls.map((h) => ({
          ...h,
          hallId: h.id,
        })),
      }),
    });
  } catch {
    // Local storage remains up-to-date even when server is restarting
  }
}

export async function fetchAndSyncDiningHallsFromServer(): Promise<DiningHall[]> {
  const local = loadDiningHalls();
  try {
    const res = await fetch(`${getApiBaseUrl()}/dining-halls`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && Array.isArray(json.data) && json.data.length > 0) {
      const rawServer = json.data as Array<{ id?: string; hallId?: string; name?: string }>;
      const isLegacySeed = rawServer.some(
        (h) => h.hallId === "BH-01-M-1" || h.hallId === "BH-10-M-2"
      );
      if (isLegacySeed) {
        await syncDiningHallsToServer(local);
        return local;
      }

      const normalizedServer = normalizeHallList(rawServer);
      // Merge any custom local QR or managers if server copy omitted qrCode during a cold start
      const merged = normalizedServer.map((srv) => {
        const matchLocal = local.find(
          (l) =>
            l.id.toLowerCase() === srv.id.toLowerCase() ||
            l.name.toLowerCase() === srv.name.toLowerCase()
        );
        return {
          ...srv,
          qrCode: srv.qrCode || matchLocal?.qrCode,
          managers:
            srv.managers && srv.managers.length > 0
              ? srv.managers
              : matchLocal?.managers || [],
        };
      });

      if (typeof window !== "undefined") {
        localStorage.setItem(DINING_HALLS_STORAGE_KEY, JSON.stringify(merged));
      }
      return merged;
    }
  } catch {
    // Fall back silently to local storage
  }
  return local;
}

function extractBlockCode(raw?: string): string {
  if (!raw) return "";
  const match = raw.trim().toUpperCase().match(/(BH|GH)-?0*(\d+)/);
  if (match) return `${match[1]}-${Number(match[2])}`;
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function findDiningHallForManager(
  params: { hallId?: string; managerId?: string; managerName?: string },
  halls: DiningHall[]
): DiningHall | null {
  if (halls.length === 0) return null;

  const uid = (params.managerId || "").trim().toLowerCase();
  if (uid) {
    const byManager = halls.find((h) =>
      h.managers?.some((m) => m.uid.trim().toLowerCase() === uid)
    );
    if (byManager) return byManager;
  }

  const rawHall = (params.hallId || "").trim();
  if (rawHall) {
    const cleanRaw = rawHall.toLowerCase();
    const exact = halls.find(
      (h) => h.id.toLowerCase() === cleanRaw || h.name.toLowerCase() === cleanRaw
    );
    if (exact) return exact;

    const targetBlock = extractBlockCode(rawHall);
    if (targetBlock) {
      const byBlock = halls.find(
        (h) => extractBlockCode(h.name) === targetBlock || extractBlockCode(h.id) === targetBlock
      );
      if (byBlock) return byBlock;
    }
  }

  return halls[0];
}
