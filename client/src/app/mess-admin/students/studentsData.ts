import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";

export type MealPlanType = "2 Meal" | "3 Meal" | "4 Meal";

export interface StudentRecord {
  registrationNo: string;
  name: string;
  hostel: string;
  diningHall: string;
  mealType: MealPlanType;
}

export const MEAL_TYPE_OPTIONS: MealPlanType[] = ["2 Meal", "3 Meal", "4 Meal"];

export const MEAL_PLAN_DETAILS: Record<MealPlanType, string> = {
  "2 Meal": "Breakfast & Dinner",
  "3 Meal": "Breakfast, Lunch & Dinner",
  "4 Meal": "Breakfast, Lunch, Evening Snacks & Dinner",
};

export const DEFAULT_STUDENTS: StudentRecord[] = [
  {
    registrationNo: "12204918",
    name: "Tharun Neela",
    hostel: "BH-01",
    diningHall: "BH-01 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12104523",
    name: "Aarav Sharma",
    hostel: "BH-01",
    diningHall: "BH-01 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12203104",
    name: "Kabir Malhotra",
    hostel: "BH-01",
    diningHall: "BH-01 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12201875",
    name: "Devansh Patel",
    hostel: "BH-01",
    diningHall: "BH-02 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12108912",
    name: "Rohan Verma",
    hostel: "BH-02",
    diningHall: "BH-02 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12206419",
    name: "Siddharth Menon",
    hostel: "BH-02",
    diningHall: "BH-02 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12301142",
    name: "Nikhil Bansal",
    hostel: "BH-02",
    diningHall: "BH-02 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12107722",
    name: "Kartik Iyer",
    hostel: "BH-03",
    diningHall: "BH-03 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12209310",
    name: "Pranav Kulkarni",
    hostel: "BH-03",
    diningHall: "BH-03 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12302854",
    name: "Ishaan Tiwari",
    hostel: "BH-03",
    diningHall: "BH-03 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12205581",
    name: "Yashwant Rao",
    hostel: "BH-03",
    diningHall: "BH-04 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12106633",
    name: "Arjun Reddy",
    hostel: "BH-04",
    diningHall: "BH-04 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12207809",
    name: "Harshvardhan Joshi",
    hostel: "BH-04",
    diningHall: "BH-04 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12304416",
    name: "Kunal Deshmukh",
    hostel: "BH-04",
    diningHall: "BH-04 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12109944",
    name: "Vikram Aditya",
    hostel: "BH-05",
    diningHall: "BH-05 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12208837",
    name: "Aditya Narayan",
    hostel: "BH-05",
    diningHall: "BH-05 Mess",
    mealType: "3 Meal",
  },
  {
    registrationNo: "12306129",
    name: "Manish Choudhary",
    hostel: "BH-05",
    diningHall: "BH-05 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12204190",
    name: "Raghavendra Singh",
    hostel: "BH-05",
    diningHall: "BH-05 Mess",
    mealType: "4 Meal",
  },
  {
    registrationNo: "12307503",
    name: "Saurabh Mishra",
    hostel: "BH-01",
    diningHall: "BH-01 Mess",
    mealType: "2 Meal",
  },
  {
    registrationNo: "12203965",
    name: "Tanmay Saxena",
    hostel: "BH-02",
    diningHall: "BH-03 Mess",
    mealType: "3 Meal",
  },
];

/**
 * Normalize backend hall strings like "BH-01-M-1" or "BH-01 Mess" into consistent display names
 * matching Dining Halls configuration.
 */
export function normalizeDiningHallLabel(
  rawHall?: string,
  knownHallNames?: string[]
): string {
  if (!rawHall || !rawHall.trim()) return "BH-01 Mess";
  const trimmed = rawHall.trim();
  if (knownHallNames && knownHallNames.includes(trimmed)) {
    return trimmed;
  }
  const blockMatch = trimmed.match(/^(BH-\d{2})/i);
  if (blockMatch) {
    const prefix = blockMatch[1].toUpperCase();
    const matched = knownHallNames?.find((n) =>
      n.toUpperCase().startsWith(prefix)
    );
    if (matched) return matched;
    return `${prefix} Mess`;
  }
  return trimmed;
}

export function extractHostelCode(hostelRoom?: string, fallbackHall?: string): string {
  const source = hostelRoom || fallbackHall || "";
  const match = source.match(/(BH-\d{2})/i);
  if (match) return match[1].toUpperCase();
  return source.trim() || "BH-01";
}

export const STUDENTS_STORAGE_KEY = "mess_admin_students_v1";
export const STUDENTS_CLEARED_KEY = "mess_admin_students_cleared_v1";

export function isStudentsCleared(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(STUDENTS_CLEARED_KEY) === "true";
  } catch {
    return false;
  }
}

export function clearAllStudentPortalLocalData(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STUDENTS_STORAGE_KEY, "[]");
    localStorage.setItem(STUDENTS_CLEARED_KEY, "true");
    localStorage.removeItem("student_meal_attendance_records");
    localStorage.removeItem("student_dish_suggestions");
    localStorage.removeItem("student_selected_mess");
    localStorage.removeItem("lpu_student_meal_polls_v1");
    localStorage.removeItem("lpu_student_meal_feedbacks");
    localStorage.removeItem("lpu_student_notifications_v5");
    localStorage.removeItem("menu_active_selected_date");
    window.dispatchEvent(new Event("studentsUpdated"));
    window.dispatchEvent(new Event("mealAttendanceUpdated"));
    window.dispatchEvent(new Event("notificationsUpdated"));
  } catch {
    // ignore storage errors
  }
}

export function loadStoredStudents(): StudentRecord[] {
  if (typeof window === "undefined") return DEFAULT_STUDENTS;
  try {
    if (localStorage.getItem(STUDENTS_CLEARED_KEY) === "true") {
      return [];
    }
    const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as StudentRecord[];
      }
    }
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(DEFAULT_STUDENTS));
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STUDENTS;
}

export function saveStoredStudents(list: StudentRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(list));
    if (list.length === 0) {
      localStorage.setItem(STUDENTS_CLEARED_KEY, "true");
    } else {
      localStorage.removeItem(STUDENTS_CLEARED_KEY);
    }
    window.dispatchEvent(new Event("studentsUpdated"));
  } catch {
    // ignore storage errors
  }
}

export function clearAllStoredStudents(): void {
  clearAllStudentPortalLocalData();
}

export function restoreStoredStudents(): StudentRecord[] {
  if (typeof window === "undefined") return DEFAULT_STUDENTS;
  try {
    localStorage.removeItem(STUDENTS_CLEARED_KEY);
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(DEFAULT_STUDENTS));
    window.dispatchEvent(new Event("studentsUpdated"));
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STUDENTS;
}

export async function fetchAndSyncStudentsFromServer(
  hallNames?: string[]
): Promise<{ cleared: boolean; data: StudentRecord[] }> {
  const local = loadStoredStudents();
  try {
    const res = await fetch(`${getApiBaseUrl()}/students`, { cache: "no-store" });
    if (!res.ok) return { cleared: isStudentsCleared(), data: local };
    const json = await res.json();
    if (!json?.success) return { cleared: isStudentsCleared(), data: local };

    if (json.cleared) {
      clearAllStudentPortalLocalData();
      return { cleared: true, data: [] };
    }

    if (!Array.isArray(json.data)) {
      return { cleared: false, data: local };
    }

    const mapped: StudentRecord[] = (
      json.data as Array<{
        registrationNo?: string;
        name?: string;
        hostel?: string;
        diningHall?: string;
        userId?: string;
        fullName?: string;
        hostelRoom?: string;
        diningHallId?: string;
        mealType?: string;
      }>
    )
      .filter((u) => (u.registrationNo || u.userId) && (u.name || u.fullName))
      .map((u) => {
        const mealType: MealPlanType =
          u.mealType === "2 Meal" ||
          u.mealType === "3 Meal" ||
          u.mealType === "4 Meal"
            ? u.mealType
            : "4 Meal";

        const registrationNo = String(u.registrationNo || u.userId || "").trim();
        const name = String(u.name || u.fullName || "").trim();
        const diningHall = u.diningHall
          ? String(u.diningHall).trim()
          : normalizeDiningHallLabel(u.diningHallId, hallNames);
        const hostel = u.hostel
          ? String(u.hostel).trim()
          : extractHostelCode(u.hostelRoom, u.diningHallId);

        return {
          registrationNo,
          name,
          hostel,
          diningHall,
          mealType,
        };
      });

    saveStoredStudents(mapped);
    return { cleared: false, data: mapped };
  } catch {
    return { cleared: isStudentsCleared(), data: local };
  }
}

export async function addStudentOnServer(
  student: StudentRecord
): Promise<StudentRecord> {
  const res = await fetch(`${getApiBaseUrl()}/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(student),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to add student.");
  }
  return (json.data as StudentRecord) || student;
}

export async function updateStudentOnServer(
  targetRegNo: string,
  patch: Partial<StudentRecord>
): Promise<StudentRecord> {
  const res = await fetch(
    `${getApiBaseUrl()}/students/${encodeURIComponent(targetRegNo)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to update student.");
  }
  return json.data as StudentRecord;
}

export async function deleteSingleStudentOnServer(regNo: string): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/students/${encodeURIComponent(regNo)}`,
    { method: "DELETE" }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to delete student.");
  }
}

export async function deleteAllStudentsOnServer(): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/students`, { method: "DELETE" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.message || "Failed to delete all students.");
  }
}

export async function restoreDefaultStudentsOnServer(): Promise<StudentRecord[]> {
  const res = await fetch(`${getApiBaseUrl()}/students/restore`, {
    method: "POST",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !Array.isArray(json.data)) {
    return DEFAULT_STUDENTS;
  }
  return json.data as StudentRecord[];
}
