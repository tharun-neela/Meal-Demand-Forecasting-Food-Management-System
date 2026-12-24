export type MealType = "breakfast" | "lunch" | "snacks" | "dinner";
export type FeedbackStatus = "pending" | "reviewed" | "resolved";

export interface UploadedPhoto {
  id: string;
  name: string;
  size: string;
  dataUrl: string;
}

export interface StudentFeedback {
  id: string;
  studentId: string;
  studentName: string;
  studentHostel: string;
  hallId: string;
  hallName: string;
  mealType: MealType;
  mealName: string;
  dateKey: string;
  dayOfWeek: string;
  overallRating: number; // 1-5
  dishRatings: Record<string, number>;
  dishComments: Record<string, string>;
  selectedTags: string[];
  comments: string;
  photos: UploadedPhoto[];
  submittedAt: string;
  status: FeedbackStatus;
  adminReply?: string;
  repliedAt?: string;
  isFlagged?: boolean;
}

export const FEEDBACK_STORAGE_KEY = "lpu_student_meal_feedbacks";

export const INITIAL_MOCK_FEEDBACKS: StudentFeedback[] = [];

export function loadFeedbacks(): StudentFeedback[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];

    const normalized: StudentFeedback[] = parsed.map((item, index) => ({
      id: item.id || `fb-${Date.now()}-${index}`,
      studentId: item.studentId || "",
      studentName: item.studentName || "Student",
      studentHostel: item.studentHostel || "",
      hallId: item.hallId || "",
      hallName: item.hallName || "",
      mealType: item.mealType || "lunch",
      mealName: item.mealName || "Meal",
      dateKey: item.dateKey || "",
      dayOfWeek: item.dayOfWeek || "",
      overallRating: Number(item.overallRating) || 0,
      dishRatings: item.dishRatings || {},
      dishComments: item.dishComments || {},
      selectedTags: Array.isArray(item.selectedTags) ? item.selectedTags : [],
      comments: item.comments || "",
      photos: Array.isArray(item.photos) ? item.photos : [],
      submittedAt: item.submittedAt || "Recently",
      status: item.status || "pending",
      adminReply: item.adminReply || undefined,
      repliedAt: item.repliedAt || undefined,
      isFlagged: Boolean(item.isFlagged),
    }));

    return normalized;
  } catch (err) {
    console.error("Error reading feedbacks from storage", err);
    return [];
  }
}

export function saveFeedbacks(feedbacks: StudentFeedback[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(feedbacks));
  } catch (err) {
    console.error("Error saving feedbacks", err);
  }
}

function getFeedbackApiBase(): string {
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }
  return "http://localhost:5000/api";
}

export async function fetchFeedbacksFromDb(filters?: {
  hallId?: string;
  studentId?: string;
}): Promise<StudentFeedback[]> {
  const params = new URLSearchParams();
  if (filters?.hallId && filters.hallId !== "all") params.set("hallId", filters.hallId);
  if (filters?.studentId) params.set("studentId", filters.studentId);
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${getFeedbackApiBase()}/feedbacks${qs}`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch feedbacks from MongoDB");
  }
  return Array.isArray(json.data) ? (json.data as StudentFeedback[]) : [];
}

export async function submitFeedbackToDb(
  payload: Partial<StudentFeedback>
): Promise<StudentFeedback> {
  const res = await fetch(`${getFeedbackApiBase()}/feedbacks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to submit feedback to MongoDB");
  }
  return json.data as StudentFeedback;
}

export async function updateFeedbackInDb(
  id: string,
  patch: {
    status?: FeedbackStatus;
    isFlagged?: boolean;
    adminReply?: string;
    repliedAt?: string;
  }
): Promise<StudentFeedback> {
  const res = await fetch(
    `${getFeedbackApiBase()}/feedbacks/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to update feedback in MongoDB");
  }
  return json.data as StudentFeedback;
}
