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

export const INITIAL_KITCHEN_STAFF: KitchenStaffMember[] = [
  {
    id: "KS-101",
    fullName: "Chef Gurpreet Singh",
    role: "Head Chef",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11201",
    email: "gurpreet.ks101@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "North Indian Gravies, Paneer Specialties & Large Batch Cooking",
    joiningDate: "2022-04-10",
    experience: "12 Years",
  },
  {
    id: "KS-102",
    fullName: "Chef Balwinder Sandhu",
    role: "Sous Chef",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11202",
    email: "balwinder.ks102@lpu.in",
    shift: "Evening (14:00 - 22:00)",
    status: "Active",
    specialty: "Dal Makhani, Pulao & Dinner Service Coordination",
    joiningDate: "2023-01-15",
    experience: "8 Years",
  },
  {
    id: "KS-103",
    fullName: "Mohammad Aslam",
    role: "Baker / Roti Specialist",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11203",
    email: "aslam.ks103@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "Tandoori Roti, Naan & Paratha high-speed production",
    joiningDate: "2022-08-01",
    experience: "6 Years",
  },
  {
    id: "KS-104",
    fullName: "Raju Paswan",
    role: "Main Cook",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11204",
    email: "raju.ks104@lpu.in",
    shift: "Evening (14:00 - 22:00)",
    status: "Active",
    specialty: "Seasonal Sabzi, Mix Veg & Rice Cooking",
    joiningDate: "2023-06-20",
    experience: "5 Years",
  },
  {
    id: "KS-105",
    fullName: "Sundeep Nair",
    role: "Main Cook",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11205",
    email: "sundeep.ks105@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "South Indian Breakfast (Idli, Sambar, Dosa batter)",
    joiningDate: "2023-03-12",
    experience: "7 Years",
  },
  {
    id: "KS-106",
    fullName: "Vikram Chauhan",
    role: "Assistant Cook",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11206",
    email: "vikram.ks106@lpu.in",
    shift: "Full Day / Rotating",
    status: "Active",
    specialty: "Gravy Base Preps, Frying & Evening Snacks",
    joiningDate: "2024-01-08",
    experience: "3 Years",
  },
  {
    id: "KS-107",
    fullName: "Harpreet Kaur",
    role: "Prep Assistant",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11207",
    email: "harpreet.ks107@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "Vegetable Chopping, Marination & Salad Station",
    joiningDate: "2023-09-18",
    experience: "4 Years",
  },
  {
    id: "KS-108",
    fullName: "Dinesh Rawat",
    role: "Prep Assistant",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11208",
    email: "dinesh.ks108@lpu.in",
    shift: "Night Prep (22:00 - 06:00)",
    status: "Active",
    specialty: "Overnight Pulse Soaking & Bulk Dough Preparation",
    joiningDate: "2023-11-01",
    experience: "2 Years",
  },
  {
    id: "KS-109",
    fullName: "Ram Sevak",
    role: "Dishwasher & Hygiene Crew",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11209",
    email: "ramsevak.ks109@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "Industrial Tray Dishwashing & Water Temperature Audits",
    joiningDate: "2022-11-20",
    experience: "4 Years",
  },
  {
    id: "KS-110",
    fullName: "Karanbir Singh",
    role: "Dishwasher & Hygiene Crew",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11210",
    email: "karanbir.ks110@lpu.in",
    shift: "Evening (14:00 - 22:00)",
    status: "On Leave",
    specialty: "Dining Counter Sanitation & Waste Bin Sterilization",
    joiningDate: "2023-05-14",
    experience: "2 Years",
  },
  {
    id: "KS-111",
    fullName: "Sunil Thapa",
    role: "Inventory & Storekeeper",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11211",
    email: "sunil.ks111@lpu.in",
    shift: "Morning (06:00 - 14:00)",
    status: "Active",
    specialty: "Cold Storage Inspection, FIFO Inward Stocking & Ration Issue",
    joiningDate: "2022-03-01",
    experience: "9 Years",
  },
  {
    id: "KS-112",
    fullName: "Deepak Kumar",
    role: "Assistant Cook",
    hallId: "BH-01-M-1",
    hallName: "BH-01 Dining Hall 1",
    phone: "+91 98765-11212",
    email: "deepak.ks112@lpu.in",
    shift: "Evening (14:00 - 22:00)",
    status: "Off Duty",
    specialty: "Curd/Raita Prep, Sweet Distribution & Rice Fluffing",
    joiningDate: "2024-02-10",
    experience: "1 Year",
  },
];

export function getStoredStaff(): KitchenStaffMember[] {
  if (typeof window === "undefined") return INITIAL_KITCHEN_STAFF;
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (raw === null) {
      // First visit: initialize with initial staff
      localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(INITIAL_KITCHEN_STAFF));
      return INITIAL_KITCHEN_STAFF;
    }
    const parsed = JSON.parse(raw);
    // Respect empty array [] if the user deleted all staff
    return Array.isArray(parsed) ? parsed : INITIAL_KITCHEN_STAFF;
  } catch {
    return INITIAL_KITCHEN_STAFF;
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
  if (typeof window === "undefined") return INITIAL_KITCHEN_STAFF;
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(INITIAL_KITCHEN_STAFF));
    window.dispatchEvent(new Event("kitchenStaffUpdated"));
    return INITIAL_KITCHEN_STAFF;
  } catch {
    return INITIAL_KITCHEN_STAFF;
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
