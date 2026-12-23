export interface KitchenStaffMember {
  id: string;
  fullName: string;
  role:
    | "Head Chef"
    | "Sous Chef"
    | "Main Cook"
    | "Assistant Cook"
    | "Baker / Roti Specialist"
    | "Prep Assistant"
    | "Dishwasher & Hygiene Crew"
    | "Inventory & Storekeeper";
  hallId: string;
  hallName: string;
  phone: string;
  email: string;
  shift:
    | "Morning (06:00 - 14:00)"
    | "Evening (14:00 - 22:00)"
    | "Full Day / Rotating"
    | "Night Prep (22:00 - 06:00)";
  status: "Active" | "On Leave" | "Off Duty";
  specialty: string;
  joiningDate: string;
  experience: string;
}

export const STAFF_STORAGE_KEY = "lpu_kitchen_staff_records";

// Kept empty so no fake kitchen staff are ever seeded
export const INITIAL_KITCHEN_STAFF: KitchenStaffMember[] = [];

export function getStoredStaff(): KitchenStaffMember[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredStaff(staff: KitchenStaffMember[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(staff));
    window.dispatchEvent(new Event("kitchenStaffUpdated"));
  } catch (err) {
    console.error("Failed to persist kitchen staff records:", err);
  }
}

export function resetStoredStaff(): KitchenStaffMember[] {
  if (typeof window === "undefined") return [];
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new Event("kitchenStaffUpdated"));
    return [];
  } catch {
    return [];
  }
}

export function clearAllStoredStaff(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new Event("kitchenStaffUpdated"));
  } catch (err) {
    console.error("Failed to clear kitchen staff records:", err);
  }
}
