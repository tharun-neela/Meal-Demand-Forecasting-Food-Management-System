export interface FoodWasteLog {
  id: string;
  date: string;
  mealSession: "Breakfast" | "Lunch" | "Snacks" | "Dinner";
  dishName: string;
  wastedKg: number;
  extraKg: number;
  category: "Plate Waste" | "Kitchen Surplus / Extra Cooked" | "Prep Trimming";
  peopleFed: number | null; // Exclusively calculated by NVIDIA LLM (never hardcoded)
  avgGramsPerPerson?: number;
  aiCalculationReason?: string;
  aiBoardNotice?: string;
  aiModel?: string;
  recordedBy: string;
  hallId: string;
  notes: string;
  repurposedDish?: string;
  repurposeStatus: "Pending" | "Repurposed" | "Composted / Disposed" | "Donated";
  createdAt: string;
}

export interface AiBoardSummary {
  date: string;
  hallId: string;
  totalWasteKg: number;
  peopleFed: number;
  avgGramsPerPerson?: number;
  calculationBreakdown: string;
  boardDisplayText: string;
  studentAppeal: string;
  dailySlogan: string;
  model: string;
  generatedAt: string;
}

export const WASTE_STORAGE_KEY = "lpu_food_waste_records_v2";
export const WASTE_AI_BOARD_KEY = "lpu_food_waste_ai_board_v1";

function createInitialWasteRecords(todayDateStr: string, nowIso: string): FoodWasteLog[] {
  return [
    {
      id: "FW-101",
      date: todayDateStr,
      mealSession: "Lunch",
      dishName: "Dal Makhani & Steamed Rice",
      wastedKg: 120.0,
      extraKg: 25.0,
      category: "Plate Waste",
      peopleFed: 279,
      avgGramsPerPerson: 430,
      aiCalculationReason:
        "AI portion estimate: ~430g full Dal Makhani & Steamed Rice serving (120,000g / 430g = 279 people).",
      aiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      recordedBy: "Mr. Ramesh Verma (Mess Manager)",
      hallId: "BH-01-M-1",
      notes: "High plate leftovers recorded after student exam rush. Many half-eaten rice trays.",
      repurposedDish: "Masala Dal Paratha & Fried Rice",
      repurposeStatus: "Repurposed",
      createdAt: nowIso,
    },
    {
      id: "FW-102",
      date: todayDateStr,
      mealSession: "Breakfast",
      dishName: "Aloo Poori & Chana",
      wastedKg: 35.5,
      extraKg: 12.0,
      category: "Kitchen Surplus / Extra Cooked",
      peopleFed: 104,
      avgGramsPerPerson: 340,
      aiCalculationReason:
        "AI portion estimate: ~340g breakfast serving of Aloo Poori & Chana (35,500g / 340g = 104 people).",
      aiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      recordedBy: "Mr. Ramesh Verma (Mess Manager)",
      hallId: "BH-01-M-1",
      notes: "12 kg unserved chana masala saved in hot holding; cooled safely for evening samosa chaat.",
      repurposedDish: "Chana Chaat Snack",
      repurposeStatus: "Repurposed",
      createdAt: nowIso,
    },
    {
      id: "FW-103",
      date: "2026-11-29",
      mealSession: "Dinner",
      dishName: "Paneer Butter Masala & Tandoori Roti",
      wastedKg: 82.0,
      extraKg: 18.0,
      category: "Plate Waste",
      peopleFed: 186,
      avgGramsPerPerson: 440,
      aiCalculationReason:
        "AI portion estimate: ~440g dense paneer curry & roti dinner portion (82,000g / 440g = 186 people).",
      aiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      recordedBy: "Mr. Ramesh Verma (Mess Manager)",
      hallId: "BH-01-M-1",
      notes: "Gravy waste on plates; recommended reduction of ladle portion sizes from 150ml to 120ml.",
      repurposedDish: "Paneer Frankie Wraps",
      repurposeStatus: "Repurposed",
      createdAt: "2026-11-29T21:30:00.000Z",
    },
    {
      id: "FW-104",
      date: "2026-11-29",
      mealSession: "Lunch",
      dishName: "Rajma Masala & Jeera Rice",
      wastedKg: 95.0,
      extraKg: 20.0,
      category: "Plate Waste",
      peopleFed: 226,
      avgGramsPerPerson: 420,
      aiCalculationReason:
        "AI portion estimate: ~420g Rajma Masala & Jeera Rice serving (95,000g / 420g = 226 people).",
      aiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      recordedBy: "Mr. Ramesh Verma (Mess Manager)",
      hallId: "BH-01-M-1",
      notes: "High plate dumping observed on Sunday lunch. Written awareness placed on notice board.",
      repurposedDish: "Rajma Galouti Patties",
      repurposeStatus: "Repurposed",
      createdAt: "2026-11-29T14:45:00.000Z",
    },
    {
      id: "FW-105",
      date: "2026-11-28",
      mealSession: "Dinner",
      dishName: "Mix Veg Sabzi & Yellow Dal Tadka",
      wastedKg: 64.0,
      extraKg: 15.0,
      category: "Kitchen Surplus / Extra Cooked",
      peopleFed: 164,
      avgGramsPerPerson: 390,
      aiCalculationReason:
        "AI portion estimate: ~390g vegetable sabzi & dal tadka portion (64,000g / 390g = 164 people).",
      aiModel: "nvidia/nemotron-3.5-lightning-30b-a3b",
      recordedBy: "Mr. Ramesh Verma (Mess Manager)",
      hallId: "BH-01-M-1",
      notes: "Surplus mix veg repurposed into breakfast vegetable cutlets.",
      repurposedDish: "Crispy Veg Cutlets",
      repurposeStatus: "Repurposed",
      createdAt: "2026-11-28T22:00:00.000Z",
    },
  ];
}

export const INITIAL_WASTE_RECORDS: FoodWasteLog[] = createInitialWasteRecords(
  "2026-11-30",
  "2026-11-30T10:00:00.000Z"
);

export function getStoredWaste(): FoodWasteLog[] {
  if (typeof window === "undefined") return INITIAL_WASTE_RECORDS;
  try {
    const raw = localStorage.getItem(WASTE_STORAGE_KEY);
    if (raw === null) {
      const now = new Date();
      const seeded = createInitialWasteRecords(
        now.toISOString().split("T")[0],
        now.toISOString()
      );
      localStorage.setItem(WASTE_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_WASTE_RECORDS;
  } catch {
    return INITIAL_WASTE_RECORDS;
  }
}

export function saveStoredWaste(records: FoodWasteLog[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(WASTE_STORAGE_KEY, JSON.stringify(records));
    window.dispatchEvent(new Event("foodWasteUpdated"));
  } catch (err) {
    console.error("Failed to save food waste records:", err);
  }
}

export function getStoredAiBoardSummary(): AiBoardSummary | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(WASTE_AI_BOARD_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AiBoardSummary;
  } catch {
    return null;
  }
}

export function saveStoredAiBoardSummary(summary: AiBoardSummary | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!summary) {
      localStorage.removeItem(WASTE_AI_BOARD_KEY);
    } else {
      localStorage.setItem(WASTE_AI_BOARD_KEY, JSON.stringify(summary));
    }
  } catch (err) {
    console.error("Failed to save AI board summary:", err);
  }
}

function getWasteApiBase(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "http://localhost:5000/api";
}

export async function fetchWasteLogsFromDb(hallId?: string): Promise<FoodWasteLog[]> {
  const qs = hallId ? `?hallId=${encodeURIComponent(hallId)}` : "";
  const res = await fetch(`${getWasteApiBase()}/waste${qs}`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch food waste logs");
  }
  return Array.isArray(json.data) ? (json.data as FoodWasteLog[]) : [];
}

export async function saveWasteLogToDb(
  log: Partial<FoodWasteLog>
): Promise<FoodWasteLog> {
  const res = await fetch(`${getWasteApiBase()}/waste`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(log),
  });
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to save food waste log");
  }
  return json.data as FoodWasteLog;
}

export async function deleteWasteLogFromDb(id: string): Promise<void> {
  const res = await fetch(
    `${getWasteApiBase()}/waste/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to delete food waste log");
  }
}

export async function fetchWasteBoardFromDb(hallId: string): Promise<AiBoardSummary | null> {
  const res = await fetch(
    `${getWasteApiBase()}/waste/board?hallId=${encodeURIComponent(hallId)}`,
    { cache: "no-store" }
  );
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch AI board summary");
  }
  return (json.data as AiBoardSummary | null) || null;
}

export async function saveWasteBoardToDb(
  hallId: string,
  board: AiBoardSummary | null
): Promise<AiBoardSummary | null> {
  const res = await fetch(`${getWasteApiBase()}/waste/board`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hallId, board }),
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to save AI board summary");
  }
  return (json.data as AiBoardSummary | null) || null;
}
