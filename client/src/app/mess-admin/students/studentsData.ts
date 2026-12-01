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
