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
import { getStoredStaff } from "../staff/staffData";
import { getStoredWaste, getStoredAiBoardSummary } from "../waste/wasteData";
import {
  FEEDBACK_STORAGE_KEY,
  INITIAL_MOCK_FEEDBACKS,
  StudentFeedback,
} from "../../mess-admin/feedback/feedbackData";

interface MenuNotice {
  notificationId: string;
  title: string;
  body: string;
  category: string;
  senderName: string;
  time: string;
}

function getShortCategoryLabel(category: string): string {
  const lower = category.toLowerCase();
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

function detectDefaultMealId(minutesSinceMidnight: number): MealService["id"] {
  if (minutesSinceMidnight < 630) return "breakfast"; // before 10:30 AM
  if (minutesSinceMidnight < 990) return "lunch"; // 10:30 AM - 04:30 PM
  if (minutesSinceMidnight < 1140) return "snacks"; // 04:30 PM - 07:00 PM
  return "dinner";
}

export default function MessManagerDashboardPage() {
  const [managerName, setManagerName] = useState("Mr. Ramesh Verma");
  const [managerId, setManagerId] = useState("MM-101");
  const [hallId, setHallId] = useState("BH-01-M-1");
  const [hallName, setHallName] = useState("BH-01 Dining Hall 1");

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

  // Update Menu Modal State
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [editHighlight, setEditHighlight] = useState("");
  const [editTiming, setEditTiming] = useState("");
  const [editSectionsText, setEditSectionsText] = useState("");
  const [editUpdateNote, setEditUpdateNote] = useState("");

  const syncOperationalData = useCallback((targetHallId: string) => {
    try {
      const prefix = targetHallId.toLowerCase().split("-")[0];

      // Staff metrics
      const allStaff = getStoredStaff();
      const hallStaff = allStaff.filter(
        (s) =>
          !targetHallId ||
          s.hallId.toLowerCase() === targetHallId.toLowerCase() ||
          s.hallId.toLowerCase().includes(prefix)
      );
      setStaffCount({
        total: hallStaff.length,
        active: hallStaff.filter((s) => s.status === "Active").length,
      });

      // Food waste today metrics (using AI numbers, never doubling)
      const todayKey = new Date().toISOString().split("T")[0];
      const allWaste = getStoredWaste();
      const todayHallWaste = allWaste.filter(
        (w) =>
          w.date === todayKey &&
          (w.hallId.toLowerCase() === targetHallId.toLowerCase() ||
            w.hallId.toLowerCase().includes(prefix))
      );
      const totalKg = Number(todayHallWaste.reduce((s, w) => s + w.wastedKg, 0).toFixed(1));
      const totalExtra = Number(todayHallWaste.reduce((s, w) => s + w.extraKg, 0).toFixed(1));

      const aiBoard = getStoredAiBoardSummary();
      let peopleFed: number | null = null;
      if (aiBoard && aiBoard.date === todayKey && Math.abs(aiBoard.totalWasteKg - totalKg) < 0.05) {
        peopleFed = aiBoard.peopleFed;
      } else if (todayHallWaste.length > 0 && todayHallWaste.every((w) => typeof w.peopleFed === "number")) {
        peopleFed = todayHallWaste.reduce((s, w) => s + (w.peopleFed || 0), 0);
      } else if (todayHallWaste.length === 0) {
        peopleFed = 0;
      }
      setWasteTodayStats({ kg: totalKg, extraKg: totalExtra, peopleFed });

      // Feedback metrics
      const rawFb = localStorage.getItem(FEEDBACK_STORAGE_KEY);
      const allFb: StudentFeedback[] = rawFb ? JSON.parse(rawFb) : INITIAL_MOCK_FEEDBACKS;
      const hallPrefix2 = targetHallId.toLowerCase().split("-").slice(0, 2).join("-");
      const hallFb = (Array.isArray(allFb) ? allFb : INITIAL_MOCK_FEEDBACKS).filter(
        (fb) =>
          fb.hallId.toLowerCase() === targetHallId.toLowerCase() ||
          fb.hallId.toLowerCase().includes(hallPrefix2) ||
          fb.hallName.toLowerCase().includes(hallPrefix2)
      );
      const avg =
        hallFb.length > 0
          ? (hallFb.reduce((s, f) => s + f.overallRating, 0) / hallFb.length).toFixed(1)
          : "0.0";
      setFeedbackStats({ count: hallFb.length, avgRating: avg });
    } catch {
      // Ignore parse issues
    }
  }, []);

  useEffect(() => {
    let resolvedHall = "BH-01-M-1";
    let resolvedId = "MM-101";
    try {
      const storedName = localStorage.getItem("lpu_user_name");
      const storedId = localStorage.getItem("lpu_user_id");
      const storedHall = localStorage.getItem("lpu_user_hall_id");
      if (storedName) setManagerName(storedName);
      if (storedId) {
        setManagerId(storedId);
        resolvedId = storedId;
      }
      if (storedHall) {
        setHallId(storedHall);
        resolvedHall = storedHall;
        if (storedHall.includes("BH-01")) setHallName("BH-01 Dining Hall 1");
        else if (storedHall.includes("BH-02")) setHallName("BH-02 Dining Hall 1");
        else if (storedHall.includes("BH-03")) setHallName("BH-03 Dining Hall 1");
        else if (storedHall.includes("BH-04")) setHallName("BH-04 Dining Hall 1");
        else if (storedHall.includes("BH-10")) setHallName("BH-10 Dining Hall 1");
        else setHallName(storedHall);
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

    syncOperationalData(resolvedHall);

    // Fetch Menu Update announcements
    const fetchNotices = async () => {
      try {
        const res = await fetch(
          `http://localhost:5000/api/notifications?role=Mess Manager&hallId=${encodeURIComponent(
            resolvedHall
          )}&userId=${encodeURIComponent(resolvedId)}`
        );
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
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
        // Fallback notices if backend offline
      }
      setMenuNotices([
        {
          notificationId: "ntf-menu-1",
          title: "Seasonal Vegetable Menu Rotation Active",
          body: "Week 2 (Monday-2) with Nov–Feb seasonal vegetables & winter coffee service is active across all counters.",
          category: "menu",
          senderName: "Dr. Rajesh Banerjee (Mess Admin)",
          time: "Today, 09:00 AM",
        },
        {
          notificationId: "ntf-menu-2",
          title: "Dinner Counter Preparation Guideline",
          body: "Keep North Indian & South Indian counters stocked cleanly during peak 8:00 PM – 9:00 PM rush.",
          category: "timing",
          senderName: "Central Mess Office",
          time: "Today, 11:30 AM",
        },
      ]);
    };
    void fetchNotices();

    const clockTimer = setInterval(() => {
      setCurrentDate(new Date());
    }, 30000);

    const handleMenuSync = () => setMenuVersion((v) => v + 1);
    const handleOpsSync = () => syncOperationalData(resolvedHall);

    window.addEventListener("messMenuUpdated", handleMenuSync);
    window.addEventListener("kitchenStaffUpdated", handleOpsSync);
    window.addEventListener("foodWasteUpdated", handleOpsSync);
    window.addEventListener("studentFeedbackUpdated", handleOpsSync);
    window.addEventListener("storage", handleMenuSync);
    window.addEventListener("storage", handleOpsSync);

    return () => {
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

            <span
              className={
                overallStatus.status === "ongoing"
                  ? styles.statusBadgeOngoing
                  : overallStatus.status === "upcoming"
                  ? styles.statusBadgeUpcoming
                  : styles.statusBadgeClosed
              }
            >
              {overallStatus.status === "ongoing" && <span className={styles.pulseDot} />}
              {overallStatus.label}
            </span>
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
              <span className={styles.kpiSubText}>{hallId}</span>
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
              <span className={styles.kpiSubText}>
                {wasteTodayStats.peopleFed !== null
                  ? `AI: ${wasteTodayStats.peopleFed} meals lost`
                  : "Run AI Analysis"}
              </span>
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
        </div>

        {/* Main 2-Column Workspace */}
        <div className={styles.mainGrid}>
          {/* Left Column: Current Updated Menu + Day Selector */}
          <div className={styles.leftColumn}>
            {/* 7-Day Date Strip */}
            <section className={styles.dayStripCard} aria-label="Upcoming Mess Days">
              <div className={styles.dayStripHeader}>
                <h2 className={styles.dayStripTitle}>
                  Current &amp; Upcoming 7-Day Mess Menu Schedule ({hallName})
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
                    {selectedDayInfo.isToday && activeMealStatus && (
                      <span
                        className={
                          activeMealStatus.status === "ongoing"
                            ? styles.statusBadgeOngoing
                            : activeMealStatus.status === "upcoming"
                            ? styles.statusBadgeUpcoming
                            : styles.statusBadgeClosed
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
                  {activeMeal.sections.map((sec) => (
                    <div key={sec.category} className={styles.sectionBlock}>
                      <h3 className={styles.sectionTitle}>{sec.category.toUpperCase()}</h3>
                      <div className={styles.dishCardsGrid}>
                        {sec.items.map((dish, idx) => (
                          <div key={`${dish}-${idx}`} className={styles.dishCard}>
                            <span className={styles.dishCategoryPill}>
                              {getShortCategoryLabel(sec.category)}
                            </span>
                            <span className={styles.dishCardTitle}>{dish}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Menu Updates Notices, Wastage Snapshot & Quick Links */}
          <div className={styles.rightColumn}>
            {/* Recent Menu Updates & Directives */}
            <section className={styles.sideCard} aria-label="Menu Updates and Directives">
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Recent Menu Updates &amp; Notices</h3>
                <Link href="/mess-manager/notifications" prefetch={true} className={styles.sideCardLink}>
                  View All &rarr;
                </Link>
              </div>

              <div className={styles.noticeList}>
                {menuNotices.map((notice) => (
                  <div key={notice.notificationId} className={styles.noticeItem}>
                    <h4 className={styles.noticeTitle}>{notice.title}</h4>
                    <p className={styles.noticeBody}>{notice.body}</p>
                    <div className={styles.noticeMeta}>
                      {notice.senderName} • {notice.time}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Food Wastage & AI Feeding Impact Snapshot */}
            <section className={styles.sideCard} aria-label="Food Wastage AI Summary">
              <div className={styles.sideCardHeader}>
                <h3 className={styles.sideCardTitle}>Today&apos;s Waste &amp; AI Impact</h3>
                <Link href="/mess-manager/waste" prefetch={true} className={styles.sideCardLink}>
                  Open Tracker &rarr;
                </Link>
              </div>

              <div className={styles.wasteSnapshotBox}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                  <span style={{ color: "#9a3412", fontWeight: 600 }}>Food Wasted Today:</span>
                  <strong style={{ color: "#dc2626" }}>{wasteTodayStats.kg} kg</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                  <span style={{ color: "#9a3412", fontWeight: 600 }}>AI People Could Eat:</span>
                  <strong style={{ color: "#b45309" }}>
                    {wasteTodayStats.peopleFed !== null
                      ? `${wasteTodayStats.peopleFed} People`
                      : "Pending AI Calc"}
                  </strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.86rem" }}>
                  <span style={{ color: "#9a3412", fontWeight: 600 }}>Extra Food Prepared:</span>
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
                    + AI Chef Repurpose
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
                    Reply to {hallId}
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
