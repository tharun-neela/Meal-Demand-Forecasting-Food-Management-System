import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import { DINING_HALLS_STORAGE_KEY, DiningHall } from "../dining-halls/diningHallsData";

export type StaffRole =
  | "Manager"
  | "Head Cook"
  | "Prep Cook"
  | "Serving"
  | "Dishwashers & Cleaning Staff";

export type KitchenOperationalRole = Exclude<StaffRole, "Manager">;

export interface StaffRecord {
  uid: string;
  name: string;
  role: StaffRole;
  diningHall: string;
  phone: string;
  salary: number;
}

export const STAFF_ROLE_OPTIONS: StaffRole[] = [
  "Manager",
  "Head Cook",
  "Prep Cook",
  "Serving",
  "Dishwashers & Cleaning Staff",
];

export const MANAGER_UNDER_ROLES: KitchenOperationalRole[] = [
  "Head Cook",
  "Prep Cook",
  "Serving",
  "Dishwashers & Cleaning Staff",
];

export function formatSalaryInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function roleBadgeStyle(role: StaffRole): string {
  switch (role) {
    case "Manager":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "Head Cook":
      return "bg-orange-50 text-[#c2410c] border-orange-200";
    case "Prep Cook":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Serving":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Dishwashers & Cleaning Staff":
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function extractHallBlockCode(raw?: string): string {
  if (!raw) return "";
  const match = raw.trim().toUpperCase().match(/(BH|GH)-?0*(\d+)/);
  if (match) return `${match[1]}-${Number(match[2])}`;
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function sameDiningHallLabel(hallA?: string, hallB?: string): boolean {
  if (!hallA || !hallB) return false;
  const a = hallA.trim().toLowerCase();
  const b = hallB.trim().toLowerCase();
  if (a === b) return true;
  const codeA = extractHallBlockCode(hallA);
  const codeB = extractHallBlockCode(hallB);
  return Boolean(codeA && codeB && codeA === codeB);
}

export const DEFAULT_STAFF: StaffRecord[] = [
  // BH-01 Mess
  {
    uid: "MM-101",
    name: "Mr. Ramesh Verma",
    role: "Manager",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 10101",
    salary: 52000,
  },
  {
    uid: "KS-101",
    name: "Chef Gurpreet Singh",
    role: "Head Cook",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11201",
    salary: 38000,
  },
  {
    uid: "KS-102",
    name: "Balwinder Sandhu",
    role: "Prep Cook",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11202",
    salary: 24500,
  },
  {
    uid: "KS-103",
    name: "Raju Paswan",
    role: "Serving",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11203",
    salary: 18500,
  },
  {
    uid: "KS-104",
    name: "Mahesh Chauhan",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-01 Mess",
    phone: "+91 98765 11204",
    salary: 16000,
  },

  // BH-02 Mess
  {
    uid: "MM-201",
    name: "Mr. Manoj Kumar",
    role: "Manager",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 20101",
    salary: 50000,
  },
  {
    uid: "KS-201",
    name: "Chef Harjinder Gill",
    role: "Head Cook",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21201",
    salary: 36500,
  },
  {
    uid: "KS-202",
    name: "Sundeep Nair",
    role: "Prep Cook",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21202",
    salary: 23500,
  },
  {
    uid: "KS-203",
    name: "Dinesh Yadav",
    role: "Serving",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21203",
    salary: 18000,
  },
  {
    uid: "KS-204",
    name: "Satpal Meena",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-02 Mess",
    phone: "+91 98765 21204",
    salary: 15500,
  },

  // BH-03 Mess
  {
    uid: "MM-301",
    name: "Mr. Amit Sharma",
    role: "Manager",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 30101",
    salary: 51000,
  },
  {
    uid: "KS-301",
    name: "Chef Kuldeep Tiwari",
    role: "Head Cook",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31201",
    salary: 37000,
  },
  {
    uid: "KS-302",
    name: "Mohammad Aslam",
    role: "Prep Cook",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31202",
    salary: 25000,
  },
  {
    uid: "KS-303",
    name: "Vikash Mondal",
    role: "Serving",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31203",
    salary: 18500,
  },
  {
    uid: "KS-304",
    name: "Rameshwar Das",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-03 Mess",
    phone: "+91 98765 31204",
    salary: 16200,
  },

  // BH-04 Mess
  {
    uid: "MM-401",
    name: "Mr. Deepak Mishra",
    role: "Manager",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 40101",
    salary: 54000,
  },
  {
    uid: "KS-401",
    name: "Chef Parminder Brar",
    role: "Head Cook",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41201",
    salary: 39000,
  },
  {
    uid: "KS-402",
    name: "Arvind Rawat",
    role: "Prep Cook",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41202",
    salary: 25500,
  },
  {
    uid: "KS-403",
    name: "Pankaj Bisht",
    role: "Serving",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41203",
    salary: 19000,
  },
  {
    uid: "KS-404",
    name: "Bhola Prasad",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-04 Mess",
    phone: "+91 98765 41204",
    salary: 16500,
  },

  // BH-05 Mess
  {
    uid: "MM-501",
    name: "Mr. Anil Kapoor",
    role: "Manager",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 50101",
    salary: 51500,
  },
  {
    uid: "KS-501",
    name: "Chef Jaswant Bedi",
    role: "Head Cook",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51201",
    salary: 37500,
  },
  {
    uid: "KS-502",
    name: "Naresh Solanki",
    role: "Prep Cook",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51202",
    salary: 24000,
  },
  {
    uid: "KS-503",
    name: "Santosh Thakur",
    role: "Serving",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51203",
    salary: 18500,
  },
  {
    uid: "KS-504",
    name: "Lallan Kumar",
    role: "Dishwashers & Cleaning Staff",
    diningHall: "BH-05 Mess",
    phone: "+91 98765 51204",
    salary: 16000,
  },
];

export const STAFF_STORAGE_KEY = "mess_admin_staff_v1";
export const STAFF_CLEARED_KEY = "mess_admin_staff_cleared_v1";

export function loadStaffList(): StaffRecord[] {
  if (typeof window === "undefined") return DEFAULT_STAFF;
  try {
    if (localStorage.getItem(STAFF_CLEARED_KEY) === "true") {
      return [];
    }
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as StaffRecord[];
      }
    }
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(DEFAULT_STAFF));
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STAFF;
}

export function saveStaffList(list: StaffRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(list));
    if (list.length === 0) {
      localStorage.setItem(STAFF_CLEARED_KEY, "true");
    } else {
      localStorage.removeItem(STAFF_CLEARED_KEY);
    }
    window.dispatchEvent(new Event("staffUpdated"));
  } catch {
    // ignore storage errors
  }
}

export async function fetchAndSyncStaffFromServer(): Promise<StaffRecord[]> {
  const local = loadStaffList();
  try {
    const res = await fetch(`${getApiBaseUrl()}/staff`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && Array.isArray(json.data)) {
      const serverRecords = json.data as StaffRecord[];
      if (typeof window !== "undefined") {
        localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(serverRecords));
        if (json.clearedAllStaff || serverRecords.length === 0) {
          localStorage.setItem(STAFF_CLEARED_KEY, "true");
        } else {
          localStorage.removeItem(STAFF_CLEARED_KEY);
        }
      }
      return serverRecords;
    }
  } catch {
    // Fall back silently to localStorage when offline
  }
  return local;
}

export async function addStaffMemberOnServer(member: StaffRecord): Promise<StaffRecord> {
  const res = await fetch(`${getApiBaseUrl()}/staff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(member),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to add staff member.");
  }
  return (json.data as StaffRecord) || member;
}

export async function updateStaffMemberOnServer(
  targetUid: string,
  patch: Partial<StaffRecord>
): Promise<StaffRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/staff/${encodeURIComponent(targetUid)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to update staff details.");
  }
  return json.data as StaffRecord;
}

export async function deleteStaffMemberOnServer(uid: string): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/staff/${encodeURIComponent(uid)}`,
    { method: "DELETE" }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to delete staff member.");
  }
}

export async function deleteAllStaffOnServer(): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/staff`, { method: "DELETE" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to delete all staff.");
  }
}

export async function restoreDefaultStaffOnServer(): Promise<StaffRecord[]> {
  const res = await fetch(`${getApiBaseUrl()}/staff/restore`, { method: "POST" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(json.data)) {
    return DEFAULT_STAFF;
  }
  return json.data as StaffRecord[];
}

export function syncLocalDiningHallsAfterStaffChange(
  previousUid: string,
  updated?: StaffRecord
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(DINING_HALLS_STORAGE_KEY);
    if (!raw) return;
    const halls = JSON.parse(raw) as DiningHall[];
    if (!Array.isArray(halls)) return;

    const prevLower = previousUid.trim().toLowerCase();
    let changed = false;

    const nextHalls = halls.map((hall) => {
      const managers = Array.isArray(hall.managers) ? hall.managers : [];
      const idx = managers.findIndex((m) => m.uid.trim().toLowerCase() === prevLower);
      if (idx === -1) return hall;

      changed = true;
      if (!updated || updated.role !== "Manager") {
        return { ...hall, managers: managers.filter((_, i) => i !== idx) };
      }

      return {
        ...hall,
        managers: managers.map((m, i) =>
          i === idx
            ? {
                uid: updated.uid,
                name: updated.name,
                phone: updated.phone,
                salary: updated.salary,
              }
            : m
        ),
      };
    });

    if (changed) {
      localStorage.setItem(DINING_HALLS_STORAGE_KEY, JSON.stringify(nextHalls));
      window.dispatchEvent(new Event("diningHallsUpdated"));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearLocalDiningHallManagers(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(DINING_HALLS_STORAGE_KEY);
    if (!raw) return;
    const halls = JSON.parse(raw) as DiningHall[];
    if (!Array.isArray(halls)) return;
    const cleared = halls.map((h) => ({ ...h, managers: [] }));
    localStorage.setItem(DINING_HALLS_STORAGE_KEY, JSON.stringify(cleared));
    window.dispatchEvent(new Event("diningHallsUpdated"));
  } catch {
    // ignore storage errors
  }
}

export function syncHallManagersToStaff(
  hallName: string,
  managers: Array<{ uid: string; name: string; phone: string; salary: number }>,
  previousHallName?: string
): void {
  const current = loadStaffList();
  const prevLower = previousHallName?.trim().toLowerCase();
  const nextLower = hallName.trim().toLowerCase();

  // Keep non-manager staff and managers belonging to other halls
  const filtered = current.filter((member) => {
    if (member.role !== "Manager") return true;
    const memberHall = member.diningHall.trim().toLowerCase();
    return memberHall !== nextLower && (!prevLower || memberHall !== prevLower);
  });

  const newManagers: StaffRecord[] = managers.map((mgr) => ({
    uid: mgr.uid.trim(),
    name: mgr.name.trim(),
    role: "Manager",
    diningHall: hallName.trim(),
    phone: mgr.phone.trim(),
    salary: Math.max(0, Number(mgr.salary) || 0),
  }));

  saveStaffList([...newManagers, ...filtered]);
}

export function removeHallManagersFromStaff(hallName: string): void {
  const current = loadStaffList();
  const target = hallName.trim().toLowerCase();
  const next = current.filter(
    (member) => !(member.role === "Manager" && member.diningHall.trim().toLowerCase() === target)
  );
  saveStaffList(next);
}
