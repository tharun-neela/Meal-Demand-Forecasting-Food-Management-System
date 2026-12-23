import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";

export interface FoodWasteLog {
  id: string;
  date: string;
  mealSession: "Breakfast" | "Lunch" | "Snacks" | "Dinner";
  dishName: string;
  wastedKg: number;
  extraKg: number;
  category: "Plate Waste" | "Kitchen Surplus / Extra Cooked" | "Prep Trimming";
  peopleFed: number | null;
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

// Kept empty so no fake sample waste records are ever seeded
export const INITIAL_WASTE_RECORDS: FoodWasteLog[] = [];

export function getStoredWaste(): FoodWasteLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(WASTE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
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

export async function fetchWasteLogsFromDb(hallId?: string): Promise<FoodWasteLog[]> {
  const qs = hallId ? `?hallId=${encodeURIComponent(hallId)}` : "";
  const res = await fetch(`${getApiBaseUrl()}/waste${qs}`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch food waste logs");
  }
  return Array.isArray(json.data) ? (json.data as FoodWasteLog[]) : [];
}

export async function saveWasteLogToDb(
  log: Partial<FoodWasteLog>
): Promise<FoodWasteLog> {
  const res = await fetch(`${getApiBaseUrl()}/waste`, {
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
    `${getApiBaseUrl()}/waste/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to delete food waste log");
  }
}

export async function fetchWasteBoardFromDb(hallId: string): Promise<AiBoardSummary | null> {
  const res = await fetch(
    `${getApiBaseUrl()}/waste/board?hallId=${encodeURIComponent(hallId)}`,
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
  const res = await fetch(`${getApiBaseUrl()}/waste/board`, {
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
