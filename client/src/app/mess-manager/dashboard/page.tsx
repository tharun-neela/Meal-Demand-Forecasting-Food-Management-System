"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import styles from "./dashboard.module.css";
import PerformanceProfiler from "../../../components/PerformanceProfiler";
import {
  MealCategory,
  MealService,
  formatDateKey,
  getEffectiveMenuForDate,
  getUpcomingWeekDays,
  getMealLiveStatus,
  getOverallMessStatus,
  saveMenuOverride,
  removeMenuOverride,
  CalculatedDateInfo,
} from "../../student/menu/menuData";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import { StudentFeedback } from "../../mess-admin/feedback/feedbackData";
import { useRealtimeSync } from "@/lib/realtimeSync";
import MarkdownNotificationBody from "../../../components/MarkdownNotificationBody";

interface MenuNotice {
  notificationId: string;
  title: string;
  body: string;
  category: string;
  senderName: string;
  time: string;
}

interface GateScanBilling {
  hallId: string;
  dateKey: string;
  monthKey: string;
  todayTotalScans: number;
  byMeal: {
    breakfast: number;
    lunch: number;
    snacks: number;
    dinner: number;
  };
  monthTotalScans: number;
  ratePerPlateInr: number;
  todayPayableInr: number;
  monthPayableInr: number;
}

function getShortCategoryLabel(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("admin updated") || lower.includes("week-")) return "";
  if (lower.includes("north")) return "North";
  if (lower.includes("south")) return "South";
  if (lower.includes("bread")) return "Breads";
  if (lower.includes("dessert")) return "Dessert";
  if (lower.includes("snack")) return "Snacks";
  if (lower.includes("beverage") || lower.includes("tea") || lower.includes("coffee")) return "Beverages";
  if (lower.includes("curd") || lower.includes("raita")) return "Curd";
  if (lower.includes("healthy") || lower.includes("continental")) return "Healthy";
  return category;
}

function getCleanSectionHeading(category: string): string {
  const lower = category.toLowerCase();
  if (lower.includes("admin updated") || lower.includes("week-")) return "MENU ITEMS";
  return category.toUpperCase();
}

function detectDefaultMealId(minutesSinceMidnight: number): MealService["id"] {
  if (minutesSinceMidnight < 630) return "breakfast"; // before 10:30 AM
  if (minutesSinceMidnight < 990) return "lunch"; // 10:30 AM - 04:30 PM
  if (minutesSinceMidnight < 1140) return "snacks"; // 04:30 PM - 07:00 PM
  return "dinner";
}

export default function MessManagerDashboardPage() {
  const [managerName, setManagerName] = useState("Mess Manager");
  const [hallId, setHallId] = useState("");

  // Live clock & selected day/meal state
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string>("");
  const [activeMealTab, setActiveMealTab] = useState<MealService["id"]>("lunch");
  const [hasSetInitialMealTab, setHasSetInitialMealTab] = useState(false);
  const [menuVersion, setMenuVersion] = useState(0);

  // Operational stats from local modules
  const [staffCount, setStaffCount] = useState({ total: 0, active: 0 });
  const [wasteTodayStats, setWasteTodayStats] = useState<{
    kg: number;
    extraKg: number;
    peopleFed: number | null;
  }>({ kg: 0, extraKg: 0, peopleFed: 0 });
  const [feedbackStats, setFeedbackStats] = useState({ count: 0, avgRating: "0.0" });
  const [menuNotices, setMenuNotices] = useState<MenuNotice[]>([]);
  const [managerId, setManagerId] = useState("");
  const [gateBilling, setGateBilling] = useState<GateScanBilling>({
    hallId: "",
    dateKey: "",
    monthKey: "",
    todayTotalScans: 0,
    byMeal: { breakfast: 0, lunch: 0, snacks: 0, dinner: 0 },
    monthTotalScans: 0,
    ratePerPlateInr: 0,
    todayPayableInr: 0,
    monthPayableInr: 0,
  });
  const [isEditingRate, setIsEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState("");
  const [isSavingRate, setIsSavingRate] = useState(false);

  // Update Menu Modal State
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [editHighlight, setEditHighlight] = useState("");
  const [editTiming, setEditTiming] = useState("");
  const [editSectionsText, setEditSectionsText] = useState("");
  const [editUpdateNote, setEditUpdateNote] = useState("");

  const syncOperationalData = useCallback(async (targetHallId: string, targetManagerId: string) => {
    const apiBase = getApiBaseUrl();
    const todayKey = new Date().toISOString().split("T")[0];
    const token =
      typeof window !== "undefined"
        ? sessionStorage.getItem("lpu_mess_jwt") || localStorage.getItem("lpu_mess_jwt")
        : null;

    // 1. Live Staff count from MongoDB
    try {
      const qs = new URLSearchParams();
      if (targetManagerId) qs.set("managerUid", targetManagerId);
      if (targetHallId) qs.set("hallHint", targetHallId);
      const staffRes = await fetch(`${apiBase}/manager/staff?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
      });
      const staffJson = await staffRes.json().catch(() => null);
      if (staffRes.ok && staffJson?.success && Array.isArray(staffJson.data)) {
        setStaffCount({
          total: staffJson.data.length,
          active: staffJson.data.length,
        });
      } else {
        setStaffCount({ total: 0, active: 0 });
      }
    } catch {
      setStaffCount({ total: 0, active: 0 });
    }

    // 2. Live Waste today from MongoDB
    try {
      const qs = targetHallId ? `?hallId=${encodeURIComponent(targetHallId)}` : "";
      const wasteRes = await fetch(`${apiBase}/waste${qs}`, { cache: "no-store" });
      const wasteJson = await wasteRes.json().catch(() => null);
      if (wasteRes.ok && wasteJson?.success && Array.isArray(wasteJson.data)) {
        const todayHallWaste = wasteJson.data.filter(
          (w: { date?: string }) => String(w.date || "").slice(0, 10) === todayKey
        );
        const totalKg = Number(
          todayHallWaste.reduce((s: number, w: { wastedKg?: number }) => s + (Number(w.wastedKg) || 0), 0).toFixed(1)
        );
        const totalExtra = Number(
          todayHallWaste.reduce((s: number, w: { extraKg?: number }) => s + (Number(w.extraKg) || 0), 0).toFixed(1)
        );
        setWasteTodayStats({ kg: totalKg, extraKg: totalExtra, peopleFed: null });
      } else {
        setWasteTodayStats({ kg: 0, extraKg: 0, peopleFed: null });
      }
    } catch {
      setWasteTodayStats({ kg: 0, extraKg: 0, peopleFed: null });
    }

    // 3. Live Feedback ratings from MongoDB
    try {
      const qs = targetHallId ? `?hallId=${encodeURIComponent(targetHallId)}` : "";
      const fbRes = await fetch(`${apiBase}/feedbacks${qs}`, { cache: "no-store" });
      const fbJson = await fbRes.json().catch(() => null);
      if (fbRes.ok && fbJson?.success && Array.isArray(fbJson.data)) {
        const list = fbJson.data as StudentFeedback[];
        const avg =
          list.length > 0
            ? (list.reduce((s, f) => s + (Number(f.overallRating) || 0), 0) / list.length).toFixed(1)
            : "0.0";
        setFeedbackStats({ count: list.length, avgRating: avg });
      } else {
        setFeedbackStats({ count: 0, avgRating: "0.0" });
      }
    } catch {
      setFeedbackStats({ count: 0, avgRating: "0.0" });
    }

    // 4. Live QR Gate Scans & Plate Billing from MongoDB
    try {
      const qs = new URLSearchParams();
      if (targetHallId) qs.set("hallId", targetHallId);
      qs.set("dateKey", todayKey);
      const scanRes = await fetch(`${apiBase}/attendance/summary?${qs.toString()}`, {
        cache: "no-store",
      });
      const scanJson = await scanRes.json().catch(() => null);
      if (scanRes.ok && scanJson?.success && scanJson.data) {
        setGateBilling(scanJson.data as GateScanBilling);
      }
    } catch {
      // keep zeroed state on failure
    }
  }, []);

  useRealtimeSync(["staff", "waste", "feedbacks", "notifications", "attendance"], () => {
    void syncOperationalData(hallId, managerId);
  });

  const handleSavePlateRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hallId) return;
    const numericRate = Math.max(0, Number(rateDraft) || 0);
    setIsSavingRate(true);
    try {
      const res = await fetch(`${getApiBaseUrl()}/attendance/rate`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          ratePerPlateInr: numericRate,
          dateKey: new Date().toISOString().split("T")[0],
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        setGateBilling(json.data as GateScanBilling);
        setIsEditingRate(false);
      }
    } finally {
      setIsSavingRate(false);
    }
  };

  useEffect(() => {
    let active = true;
    let resolvedHall = "";
    let resolvedId = "";

    const init = async () => {
      await Promise.resolve();
      if (!active) return;

      try {
        const storedName = localStorage.getItem("lpu_user_name");
        const storedId = localStorage.getItem("lpu_user_id");
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        if (storedName) setManagerName(storedName);
        if (storedId) {
          resolvedId = storedId;
          setManagerId(storedId);
        }
        if (storedHall) {
          setHallId(storedHall);
          resolvedHall = storedHall;
        }
      } catch {
        // ignore
      }

      const now = new Date();
      setCurrentDate(now);
      setSelectedDateKey(formatDateKey(now));
      if (!hasSetInitialMealTab) {
        setActiveMealTab(detectDefaultMealId(now.getHours() * 60 + now.getMinutes()));
        setHasSetInitialMealTab(true);
      }

      void syncOperationalData(resolvedHall, resolvedId);

      // Fetch real Menu Update announcements from MongoDB
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/notifications?role=Mess Manager&hallId=${encodeURIComponent(
            resolvedHall
          )}&userId=${encodeURIComponent(resolvedId)}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (active && json.success && Array.isArray(json.data)) {
          const relevant = json.data
            .filter(
              (n: MenuNotice) =>
                n.category === "menu" || n.category === "timing" || n.category === "announcement"
            )
            .slice(0, 4);
          setMenuNotices(relevant);
          return;
        }
      } catch {
        // leave empty on failure
      }
      if (active) setMenuNotices([]);
    };
    void init();

    const clockTimer = setInterval(() => {
      setCurrentDate(new Date());
    }, 30000);

    const handleMenuSync = () => setMenuVersion((v) => v + 1);
    const handleOpsSync = () => {
      void syncOperationalData(resolvedHall, resolvedId);
    };

    window.addEventListener("messMenuUpdated", handleMenuSync);
    window.addEventListener("kitchenStaffUpdated", handleOpsSync);
    window.addEventListener("foodWasteUpdated", handleOpsSync);
    window.addEventListener("studentFeedbackUpdated", handleOpsSync);
    window.addEventListener("storage", handleMenuSync);
    window.addEventListener("storage", handleOpsSync);

    return () => {
      active = false;
      clearInterval(clockTimer);
      window.removeEventListener("messMenuUpdated", handleMenuSync);
      window.removeEventListener("kitchenStaffUpdated", handleOpsSync);
      window.removeEventListener("foodWasteUpdated", handleOpsSync);
      window.removeEventListener("studentFeedbackUpdated", handleOpsSync);
      window.removeEventListener("storage", handleMenuSync);
      window.removeEventListener("storage", handleOpsSync);
    };
  }, [hasSetInitialMealTab, syncOperationalData]);

  // Upcoming 7 days strip anchored to today
  const upcoming7Days: CalculatedDateInfo[] = useMemo(() => {
    if (!currentDate) return [];
    const anchor = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      currentDate.getDate()
    );
    return getUpcomingWeekDays(anchor, 7, anchor);
  }, [currentDate]);

  // Current selected day's effective updated menu
  const selectedDayInfo = useMemo(() => {
    void menuVersion;
    if (!currentDate) return null;
    const todayNormalized = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth(),
      currentDate.getDate()
    );
    let targetDate = todayNormalized;
    if (selectedDateKey) {
      const [y, m, d] = selectedDateKey.split("-").map(Number);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        targetDate = new Date(y, m - 1, d);
      }
    }
    return getEffectiveMenuForDate(targetDate, todayNormalized, hallId);
  }, [currentDate, selectedDateKey, menuVersion, hallId]);

  const currentMinutes = currentDate
    ? currentDate.getHours() * 60 + currentDate.getMinutes()
    : 0;

  const overallStatus = useMemo(() => {
    if (!selectedDayInfo || !currentDate) {
      return { status: "closed" as const, label: "Loading..." };
    }
    const mealsList = [
      selectedDayInfo.dayMenu.meals.breakfast,
      selectedDayInfo.dayMenu.meals.lunch,
      selectedDayInfo.dayMenu.meals.snacks,
      selectedDayInfo.dayMenu.meals.dinner,
    ];
    return getOverallMessStatus(mealsList, currentMinutes, selectedDayInfo.isToday);
  }, [selectedDayInfo, currentDate, currentMinutes]);

  const activeMeal = selectedDayInfo ? selectedDayInfo.dayMenu.meals[activeMealTab] : null;
  const activeMealOverride = selectedDayInfo ? selectedDayInfo.overrides[activeMealTab] : undefined;
  const activeMealStatus =
    activeMeal && selectedDayInfo
      ? getMealLiveStatus(activeMeal.timing, currentMinutes, selectedDayInfo.isToday)
      : null;

  // Open Menu Update Modal for selected meal
  const handleOpenUpdateModal = () => {
    if (!activeMeal) return;
    setEditHighlight(activeMeal.highlight);
    setEditTiming(activeMeal.timing);
    setEditSectionsText(
      activeMeal.sections
        .map((sec) => `${sec.category}: ${sec.items.join(", ")}`)
        .join("\n")
    );
    setEditUpdateNote(activeMealOverride?.updateNote || "");
    setIsUpdateModalOpen(true);
  };

  const handleSaveMenuUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDayInfo || !activeMeal) return;

    const parsedSections: MealCategory[] = editSectionsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const colonIdx = line.indexOf(":");
        if (colonIdx > 0) {
          const category = line.slice(0, colonIdx).trim();
          const items = line
            .slice(colonIdx + 1)
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
          return { category, items: items.length > 0 ? items : ["Updated Dish"] };
        }
        return {
          category: "Chef Special",
          items: line
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        };
      });

    saveMenuOverride({
      dateKey: selectedDayInfo.dateKey,
      mealId: activeMeal.id,
      timing: editTiming.trim() || activeMeal.timing,
      highlight: editHighlight.trim() || activeMeal.highlight,
      sections: parsedSections.length > 0 ? parsedSections : activeMeal.sections,
      updatedBy: `${managerName} (${hallId})`,
      updatedAt: new Date().toISOString(),
      updateNote: editUpdateNote.trim() || "Updated by Mess Manager for Dining Hall",
    });

    setMenuVersion((v) => v + 1);
    setIsUpdateModalOpen(false);
  };

  const handleResetMealToBase = () => {
    if (!selectedDayInfo || !activeMeal) return;
    removeMenuOverride(selectedDayInfo.dateKey, activeMeal.id);
    setMenuVersion((v) => v + 1);
  };

  const firstName = managerName
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, "")
    .split(" ")[0] || "Manager";

  const mealTabs: { id: MealService["id"]; label: string }[] = [
    { id: "breakfast", label: "Breakfast" },
    { id: "lunch", label: "Lunch" },
    { id: "snacks", label: "Evening Snacks" },
    { id: "dinner", label: "Dinner" },
  ];

  return (
    <PerformanceProfiler id="MessManagerDashboardPage">
      <div className={styles.dashboardContainer} suppressHydrationWarning>
        {/* Top Greeting & Live Operational Status */}
        <div className={styles.topHeaderRow}>
          <div className={styles.greetingPill}>
            <span>Welcome back, {firstName}!</span>
            <span className={styles.wavingHand} role="img" aria-label="Wave">
              👋
            </span>
          </div>

          <div className={styles.headerMetaRight}>
            {selectedDayInfo && (
              <span className={styles.cycleBadge}>
                📅 {selectedDayInfo.dayOfWeek}, {selectedDayInfo.dayOfMonth} {selectedDayInfo.monthName}{" "}
                • {selectedDayInfo.dayMenu.title}
              </span>
            )}

            {overallStatus.status !== "closed" && (
              <span
                className={
                  overallStatus.status === "ongoing"
                    ? styles.statusBadgeOngoing
                    : styles.statusBadgeUpcoming
                }
              >
                {overallStatus.status === "ongoing" && <span className={styles.pulseDot} />}
                {overallStatus.label}
              </span>
            )}
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <div className={styles.kpiTopRow}>
              <div className={`${styles.kpiIconBox} ${styles.kpiIconOrange}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M18 2v20M18 2a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3M6 2v7a3 3 0 0 0 6 0V2M9 9v13" />
                </svg>
              </div>
              <span className={styles.kpiSubText}>
                {selectedDayInfo?.isToday ? "Today's Cycle" : selectedDayInfo?.dayOfWeek}
              </span>
            </div>
            <div>
              <div className={styles.kpiValue}>{activeMeal ? activeMeal.name : "Loading..."}</div>
              <div className={styles.kpiLabel}>
                {activeMeal ? activeMeal.timing : "Meal Schedule"}
              </div>
            </div>
          </div>

          <Link href="/mess-manager/staff" prefetch={true} className={styles.kpiCard}>
            <div className={styles.kpiTopRow}>
              <div className={`${styles.kpiIconBox} ${styles.kpiIconBlue}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <span className={styles.kpiSubText}>Team</span>
            </div>
            <div>
              <div className={styles.kpiValue}>
                {staffCount.active} / {staffCount.total}
              </div>
              <div className={styles.kpiLabel}>Kitchen Staff Active</div>
            </div>
          </Link>

          <Link href="/mess-manager/waste" prefetch={true} className={styles.kpiCard}>
            <div className={styles.kpiTopRow}>
              <div className={`${styles.kpiIconBox} ${styles.kpiIconRed}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M3 6h18" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              </div>
              <span className={styles.kpiSubText}>Today</span>
            </div>
            <div>
              <div className={styles.kpiValue}>{wasteTodayStats.kg} kg</div>
              <div className={styles.kpiLabel}>Food Wasted Today</div>
            </div>
          </Link>

          <Link href="/mess-manager/feedback" prefetch={true} className={styles.kpiCard}>
            <div className={styles.kpiTopRow}>
              <div className={`${styles.kpiIconBox} ${styles.kpiIconGreen}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <span className={styles.kpiSubText}>{feedbackStats.count} Reviews</span>
            </div>
            <div>
              <div className={styles.kpiValue}>{feedbackStats.avgRating} ★</div>
              <div className={styles.kpiLabel}>Dining Hall Rating</div>
            </div>
          </Link>

          <a href="#gate-scan-billing" className={styles.kpiCard}>
            <div className={styles.kpiTopRow}>
              <div className={`${styles.kpiIconBox} ${styles.kpiIconGreen}`}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6" />
                </svg>
              </div>
              <span className={styles.kpiSubText}>
                {gateBilling.ratePerPlateInr > 0
                  ? `₹${gateBilling.todayPayableInr.toLocaleString("en-IN")}`
                  : "Set rate"}
              </span>
            </div>
            <div>
              <div className={styles.kpiValue}>
                {gateBilling.todayTotalScans.toLocaleString("en-IN")}
              </div>
              <div className={styles.kpiLabel}>QR Gate Scans Today</div>
            </div>
          </a>
        </div>

        {/* Main 2-Column Workspace */}
        <div className={styles.mainGrid}>
          {/* Left Column: Current Updated Menu + Day Selector */}
          <div className={styles.leftColumn}>
            {/* 7-Day Date Strip */}
            <section className={styles.dayStripCard} aria-label="Upcoming Mess Days">
              <div className={styles.dayStripHeader}>
                <h2 className={styles.dayStripTitle}>
                  Current &amp; Upcoming 7-Day Mess Menu Schedule
                </h2>
                {selectedDayInfo && !selectedDayInfo.isToday && currentDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDateKey(formatDateKey(currentDate));
                      setActiveMealTab(
                        detectDefaultMealId(
                          currentDate.getHours() * 60 + currentDate.getMinutes()
                        )
                      );
                    }}
                    className={styles.todayJumpBtn}
                  >
                    Jump to Today
                  </button>
                )}
              </div>

              <div className={styles.dayGrid7}>
                {upcoming7Days.map((day) => {
                  const isSelected = day.dateKey === selectedDateKey;
                  return (
                    <button
                      key={day.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(day.dateKey)}
                      className={`${styles.dayPill} ${isSelected ? styles.dayPillActive : ""}`}
                    >
                      <span className={styles.dayPillName}>{day.dayShort}</span>
                      <span className={styles.dayPillNum}>{day.dayOfMonth}</span>
                      <span className={styles.dayPillTag}>
                        {day.isToday ? "Today" : `Wk ${day.weekNumber}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Current Updated Menu Card */}
            {selectedDayInfo && activeMeal && (
              <section className={styles.menuHeroCard} aria-label="Current Updated Menu">
                <div className={styles.menuHeroTop}>
                  <div>
                    <div className={styles.menuSubLabelRow}>
                      <span className={styles.menuSubLabel}>
                        {selectedDayInfo.isToday
                          ? "CURRENT UPDATED MENU"
                          : `${selectedDayInfo.dayOfWeek.toUpperCase()} MENU`}
                      </span>
                      {activeMealOverride ? (
                        <span className={styles.liveUpdatedPill}>
                          ✓ Live Updated ({activeMealOverride.updatedBy || "Updated"})
                        </span>
                      ) : (
                        <span
                          className={styles.liveUpdatedPill}
                          style={{
                            backgroundColor: "#eff6ff",
                            color: "#1d4ed8",
                            borderColor: "#bfdbfe",
                          }}
                        >
                          Approved Week {selectedDayInfo.weekNumber} Cycle
                        </span>
                      )}
                    </div>

                    <h2 className={styles.menuHeading}>{activeMeal.name}</h2>
                    <span className={styles.menuTimingText}>
                      Service Timing: {activeMeal.timing}
                    </span>
                  </div>

                  <div className={styles.menuActionCluster}>
                    {selectedDayInfo.isToday &&
                      activeMealStatus &&
                      activeMealStatus.status !== "closed" && (
                        <span
                          className={
                            activeMealStatus.status === "ongoing"
                              ? styles.statusBadgeOngoing
                              : styles.statusBadgeUpcoming
                          }
                        >
                          {activeMealStatus.status === "ongoing" && (
                            <span className={styles.pulseDot} />
                          )}
                          {activeMealStatus.label}
                        </span>
                      )}

                    <button
                      type="button"
                      onClick={handleOpenUpdateModal}
                      className={styles.btnUpdateMenu}
                    >
                      ✎ Update / Alternate Item
                    </button>

                    {activeMealOverride && (
                      <button
                        type="button"
                        onClick={handleResetMealToBase}
                        className={styles.btnResetMenu}
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>

                {/* Meal Switcher Tabs */}
                <div className={styles.mealTabsRow}>
                  {mealTabs.map((tab) => {
                    const mealData = selectedDayInfo.dayMenu.meals[tab.id];
                    const isActive = activeMealTab === tab.id;
                    const hasOverride = Boolean(selectedDayInfo.overrides[tab.id]);
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveMealTab(tab.id)}
                        className={`${styles.mealTabBtn} ${
                          isActive ? styles.mealTabBtnActive : ""
                        }`}
                      >
                        <span>
                          {tab.label} {hasOverride ? "•" : ""}
                        </span>
                        <span className={styles.mealTabTiming}>{mealData.timing}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Menu Update Note if Overridden */}
                {activeMealOverride?.updateNote && (
                  <div className={styles.overrideNoteBanner}>
                    <strong>Menu Change Note:</strong> {activeMealOverride.updateNote}
                  </div>
                )}

                {/* Highlight Summary */}
                <div className={styles.highlightBanner}>
                  <strong>Menu Highlights:</strong> {activeMeal.highlight}
                </div>

                {/* Dish Categories & Cards */}
                <div className={styles.menuSectionsContainer}>
                  {activeMeal.sections.map((sec) => {
                    const shortLabel = getShortCategoryLabel(sec.category);
                    return (
                      <div key={sec.category} className={styles.sectionBlock}>
                        <h3 className={styles.sectionTitle}>
                          {getCleanSectionHeading(sec.category)}
                        </h3>
                        <div className={styles.dishCardsGrid}>
                          {sec.items.map((dish, idx) => (
                            <div key={`${dish}-${idx}`} className={styles.dishCard}>
                              {shortLabel && (
                                <span className={styles.dishCategoryPill}>{shortLabel}</span>
                              )}
                              <span className={styles.dishCardTitle}>{dish}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Gate Scan Billing, Menu Updates Notices, Wastage Snapshot & Quick Links */}
          <div className={styles.rightColumn}>
            {/* Gate Scans & Per-Plate Payout Card */}
            <section
              id="gate-scan-billing"
              className={styles.sideCard}
              aria-label="QR Gate Scans and Plate Billing"
            >
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Gate Scans &amp; Payout</h3>
                {!isEditingRate && (
                  <button
                    type="button"
                    onClick={() => {
                      setRateDraft(
                        gateBilling.ratePerPlateInr > 0
                          ? String(gateBilling.ratePerPlateInr)
                          : ""
                      );
                      setIsEditingRate(true);
                    }}
                    className={styles.sideCardLink}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      font: "inherit",
                    }}
                  >
                    {gateBilling.ratePerPlateInr > 0 ? "Edit Rate" : "Set Rate/Plate"}
                  </button>
                )}
              </div>

              {isEditingRate && (
                <form
                  onSubmit={handleSavePlateRate}
                  style={{
                    display: "flex",
                    gap: "0.45rem",
                    marginBottom: "0.85rem",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="₹ per plate (e.g. 50)"
                    value={rateDraft}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^\d.]/g, "");
                      const parts = cleaned.split(".");
                      setRateDraft(
                        parts.length <= 1 ? cleaned : `${parts[0]}.${parts.slice(1).join("")}`
                      );
                    }}
                    className={styles.formInput}
                    style={{ flex: 1, minWidth: "130px", padding: "0.42rem 0.65rem" }}
                  />
                  <button
                    type="submit"
                    disabled={isSavingRate}
                    style={{
                      padding: "0.44rem 0.85rem",
                      borderRadius: "8px",
                      border: "none",
                      backgroundColor: "#f36f21",
                      color: "#ffffff",
                      fontWeight: 700,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                    }}
                  >
                    {isSavingRate ? "..." : "Save"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingRate(false)}
                    style={{
                      padding: "0.44rem 0.7rem",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      backgroundColor: "#ffffff",
                      color: "#475569",
                      fontWeight: 600,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                </form>
              )}

              <div
                style={{
                  backgroundColor: "#f0fdf4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "12px",
                  padding: "1.05rem 1.15rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.7rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.87rem" }}>
                  <span style={{ color: "#166534", fontWeight: 600 }}>Today&apos;s Gate Scans</span>
                  <strong style={{ color: "#0f172a" }}>
                    {gateBilling.todayTotalScans.toLocaleString("en-IN")} plates
                  </strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.87rem" }}>
                  <span style={{ color: "#166534", fontWeight: 600 }}>Agreed Rate / Plate</span>
                  <strong style={{ color: "#0f172a" }}>
                    ₹{gateBilling.ratePerPlateInr.toLocaleString("en-IN")}
                  </strong>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "0.96rem",
                    borderTop: "1px solid #bbf7d0",
                    paddingTop: "0.7rem",
                  }}
                >
                  <span style={{ color: "#14532d", fontWeight: 700 }}>Today&apos;s Payable</span>
                  <strong style={{ color: "#15803d", fontSize: "1.08rem" }}>
                    ₹{gateBilling.todayPayableInr.toLocaleString("en-IN")}
                  </strong>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, 1fr)",
                    gap: "0.45rem",
                    paddingTop: "0.2rem",
                  }}
                >
                  {[
                    { label: "Bfast", value: gateBilling.byMeal.breakfast },
                    { label: "Lunch", value: gateBilling.byMeal.lunch },
                    { label: "Snacks", value: gateBilling.byMeal.snacks },
                    { label: "Dinner", value: gateBilling.byMeal.dinner },
                  ].map((m) => (
                    <div
                      key={m.label}
                      style={{
                        backgroundColor: "#ffffff",
                        border: "1px solid #dcfce7",
                        borderRadius: "8px",
                        padding: "0.35rem 0.25rem",
                        textAlign: "center",
                        fontSize: "0.72rem",
                      }}
                    >
                      <div style={{ color: "#64748b", fontWeight: 600 }}>{m.label}</div>
                      <div style={{ color: "#0f172a", fontWeight: 750, marginTop: "0.1rem" }}>
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "0.82rem",
                    color: "#475569",
                    borderTop: "1px dashed #bbf7d0",
                    paddingTop: "0.6rem",
                  }}
                >
                  <span>This Month Total</span>
                  <strong style={{ color: "#1e293b" }}>
                    {gateBilling.monthTotalScans.toLocaleString("en-IN")} plates · ₹
                    {gateBilling.monthPayableInr.toLocaleString("en-IN")}
                  </strong>
                </div>
              </div>
            </section>

            {/* Recent Menu Updates & Directives */}
            <section className={styles.sideCard} aria-label="Menu Updates and Directives">
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Recent Menu Updates &amp; Notices</h3>
                <Link href="/mess-manager/notifications" prefetch={true} className={styles.sideCardLink}>
                  View All &rarr;
                </Link>
              </div>

              <div className={styles.noticeList}>
                {menuNotices.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "#64748b" }}>
                    No recent notices yet.
                  </p>
                ) : (
                  menuNotices.map((notice) => (
                    <div key={notice.notificationId} className={styles.noticeItem}>
                      <h4 className={styles.noticeTitle}>{notice.title}</h4>
                      <div className={styles.noticeBody}>
                        <MarkdownNotificationBody content={notice.body} />
                      </div>
                      <div className={styles.noticeMeta}>
                        {notice.senderName} • {notice.time}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Food Wastage & AI Feeding Impact Snapshot */}
            <section className={styles.sideCard} aria-label="Food Wastage AI Summary">
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Today&apos;s Waste Summary</h3>
                <Link href="/mess-manager/waste" prefetch={true} className={styles.sideCardLink}>
                  Open Tracker &rarr;
                </Link>
              </div>

              <div className={styles.wasteSnapshotBox}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                  <span style={{ color: "#9a3412", fontWeight: 600 }}>Plate Waste Today:</span>
                  <strong style={{ color: "#dc2626" }}>{wasteTodayStats.kg} kg</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                  <span style={{ color: "#9a3412", fontWeight: 600 }}>Unserved Extra Today:</span>
                  <strong style={{ color: "#047857" }}>{wasteTodayStats.extraKg} kg</strong>
                </div>
              </div>
            </section>

            {/* Quick Navigation */}
            <section className={styles.sideCard} aria-label="Quick Actions">
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Manager Quick Actions</h3>
              </div>
              <div className={styles.quickActionsGrid}>
                <Link href="/mess-manager/waste" prefetch={true} className={styles.quickActionTile}>
                  <span>🥗 Log Food Waste</span>
                  <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 500 }}>
                    Surplus &amp; Reuse Tips
                  </span>
                </Link>
                <Link href="/mess-manager/staff" prefetch={true} className={styles.quickActionTile}>
                  <span>👨‍🍳 Kitchen Staff</span>
                  <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 500 }}>
                    Shifts &amp; Duty Logs
                  </span>
                </Link>
                <Link href="/mess-manager/feedback" prefetch={true} className={styles.quickActionTile}>
                  <span>💬 Student Reviews</span>
                  <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 500 }}>
                    Reply to {hallId || "your hall"}
                  </span>
                </Link>
                <Link href="/mess-manager/notifications" prefetch={true} className={styles.quickActionTile}>
                  <span>📢 Send Notice</span>
                  <span style={{ fontSize: "0.72rem", color: "#64748b", fontWeight: 500 }}>
                    Broadcast to Students
                  </span>
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* Update / Alternate Item Modal */}
        {isUpdateModalOpen && activeMeal && selectedDayInfo && (
          <div className={styles.modalOverlay} onClick={() => setIsUpdateModalOpen(false)}>
            <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
              <div className={styles.modalHeader}>
                <h2 className={styles.modalTitle}>
                  Update Menu: {activeMeal.name} ({selectedDayInfo.dayOfWeek}, {selectedDayInfo.dayOfMonth}{" "}
                  {selectedDayInfo.monthName})
                </h2>
                <button
                  type="button"
                  onClick={() => setIsUpdateModalOpen(false)}
                  className={styles.modalCloseBtn}
                  aria-label="Close modal"
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleSaveMenuUpdate}>
                <div className={styles.modalBody}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Service Timing</label>
                    <input
                      type="text"
                      value={editTiming}
                      onChange={(e) => setEditTiming(e.target.value)}
                      placeholder="e.g. 11:30 AM – 03:00 PM"
                      className={styles.formInput}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Highlights Summary</label>
                    <input
                      type="text"
                      value={editHighlight}
                      onChange={(e) => setEditHighlight(e.target.value)}
                      placeholder="e.g. Shahi Paneer, Dal Makhani, Jeera Rice"
                      className={styles.formInput}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>
                      Sections &amp; Dishes (one category per line: Category: Dish 1, Dish 2)
                    </label>
                    <textarea
                      rows={5}
                      value={editSectionsText}
                      onChange={(e) => setEditSectionsText(e.target.value)}
                      className={styles.formTextarea}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Update / Alternate Reason Note</label>
                    <input
                      type="text"
                      value={editUpdateNote}
                      onChange={(e) => setEditUpdateNote(e.target.value)}
                      placeholder="e.g. Seasonal item substituted after informing Warden / Special feast added"
                      className={styles.formInput}
                    />
                  </div>
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type="button"
                    onClick={() => setIsUpdateModalOpen(false)}
                    className={styles.btnCancel}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={styles.btnSave}>
                    Save &amp; Sync Updated Menu
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </PerformanceProfiler>
  );
}
