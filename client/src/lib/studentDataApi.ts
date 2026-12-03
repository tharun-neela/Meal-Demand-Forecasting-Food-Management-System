"use client";

import { getApiBaseUrl } from "../app/student/menu/menuSyncHelper";

export interface StudentAttendanceDto {
  id: string;
  studentId: string;
  studentName?: string;
  hallId: string;
  hallName: string;
  mealType: string;
  mealName: string;
  mealPlan?: string;
  dateKey: string;
  timestamp: string;
  status: "Approved" | "Not Approved" | "Fraud";
  verified: boolean;
  qrPayload: string;
  token: string;
  dayType?: string;
}

export interface DishSuggestionDto {
  id: string;
  studentId?: string;
  studentName?: string;
  mealType: string;
  mess: string;
  dishName: string;
  reason: string;
  status: "pending" | "approved" | "implemented";
  timestamp: string;
}

export async function fetchStudentAttendanceFromDb(
  studentId: string
): Promise<StudentAttendanceDto[]> {
  const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : "";
  const res = await fetch(`${getApiBaseUrl()}/attendance${qs}`, {
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch meal attendance from MongoDB");
  }
  return Array.isArray(json.data) ? (json.data as StudentAttendanceDto[]) : [];
}

export async function syncStudentAttendanceCacheFromDb(
  studentIdOverride?: string
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const studentId =
      studentIdOverride || localStorage.getItem("lpu_user_id") || "12204918";
    const rows = await fetchStudentAttendanceFromDb(studentId);
    const mapped = rows.map((r) => ({
      id: r.id,
      mealName: r.mealName,
      messHall: r.hallName,
      timestamp: r.timestamp,
      dateKey: r.dateKey,
      qrPayload: r.qrPayload,
      verified: r.verified,
    }));
    localStorage.setItem("student_meal_attendance_records", JSON.stringify(mapped));
    window.dispatchEvent(new Event("mealAttendanceUpdated"));
  } catch {
    // keep cached data when backend is offline
  }
}

export async function recordStudentMealScanToDb(payload: {
  studentId: string;
  studentName?: string;
  hallId: string;
  hallName?: string;
  mealName: string;
  mealType?: string;
  mealPlan?: string;
  dateKey: string;
  timestamp?: string;
  qrPayload: string;
  status?: "Approved" | "Not Approved" | "Fraud";
}): Promise<StudentAttendanceDto> {
  const res = await fetch(`${getApiBaseUrl()}/attendance/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to save meal attendance scan to MongoDB");
  }
  return json.data as StudentAttendanceDto;
}

export async function submitDishSuggestionToDb(payload: {
  studentId?: string;
  studentName?: string;
  mealType: string;
  mess: string;
  dishName: string;
  reason?: string;
}): Promise<DishSuggestionDto> {
  const res = await fetch(`${getApiBaseUrl()}/suggestions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.message || "Failed to save dish suggestion to MongoDB");
  }
  return json.data as DishSuggestionDto;
}

export async function fetchDishSuggestionsFromDb(
  mess?: string
): Promise<DishSuggestionDto[]> {
  const qs = mess ? `?mess=${encodeURIComponent(mess)}` : "";
  const res = await fetch(`${getApiBaseUrl()}/suggestions${qs}`, {
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || "Failed to fetch dish suggestions");
  }
  return Array.isArray(json.data) ? (json.data as DishSuggestionDto[]) : [];
}
