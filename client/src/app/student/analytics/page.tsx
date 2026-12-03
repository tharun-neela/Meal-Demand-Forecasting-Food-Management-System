"use client";

import { syncStudentAttendanceCacheFromDb } from "@/lib/studentDataApi";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import styles from "./analytics.module.css";
import PerformanceProfiler from "@/components/PerformanceProfiler";
import {
  clearAllStudentPortalLocalData,
  isStudentsCleared,
  loadStoredStudents,
  type MealPlanType,
} from "@/app/mess-admin/students/studentsData";
import { getApiBaseUrl } from "../menu/menuSyncHelper";
import {
  analyzeMealHistoryLocally,
  type LiveScanRecord,
  type MealPlanRecommendation,
} from "@/lib/mealPlanAdvisor";

// Dynamic import for Recharts chart to code-split and avoid dev-mode compilation lag
const MealAnalyticsChart = dynamic(() => import("./MealAnalyticsChart"), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: 295,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#94a3b8",
        fontSize: "0.85rem",
      }}
    >
      Loading meal attendance trends...
    </div>
  ),
});

// Helper for calculating exact SVG donut arc paths
function polarToCartesian(cx: number, cy: number, radius: number, angleInDegrees: number) {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: Number((cx + radius * Math.cos(angleInRadians)).toFixed(3)),
    y: Number((cy + radius * Math.sin(angleInRadians)).toFixed(3)),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
) {
  const p1 = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2 = polarToCartesian(cx, cy, rOuter, endAngle);
  const p3 = polarToCartesian(cx, cy, rInner, endAngle);
  const p4 = polarToCartesian(cx, cy, rInner, startAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;

  return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 ${largeArcFlag} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 ${largeArcFlag} 0 ${p4.x} ${p4.y} Z`;
}

interface WasteItem {
  name: string;
  weightKg: number;
  percentage: number;
  color: string;
  stroke: string;
  dotColor: string;
  dotBorder?: string;
  timing: string;
}

// Daily meal waste breakdown in order: (Breakfast, Lunch, Snack, Dinner)
const DAILY_WASTE_DATA: WasteItem[] = [
  {
    name: "Breakfast",
    weightKg: 16.6,
    percentage: 20,
    color: "#2563eb", // Blue
    stroke: "#ffffff",
    dotColor: "#2563eb",
    timing: "07:30 AM - 10:00 AM",
  },
  {
    name: "Lunch",
    weightKg: 24.9,
    percentage: 30,
    color: "#fbf6ee", // White / Soft Cream from sample pic
    stroke: "#e2e8f0",
    dotColor: "#fbf6ee",
    dotBorder: "1.5px solid #94a3b8",
    timing: "12:00 PM - 02:30 PM",
  },
  {
    name: "Snack",
    weightKg: 0,
    percentage: 0,
    color: "#c026d3", // Snack signature purple
    stroke: "#ffffff",
    dotColor: "#c026d3",
    timing: "04:30 PM - 06:00 PM",
  },
  {
    name: "Dinner",
    weightKg: 41.5,
    percentage: 50,
    color: "#f36f21", // Website signature orange
    stroke: "#ffffff",
    dotColor: "#f36f21",
    timing: "07:30 PM - 10:00 PM",
  },
];

const TOTAL_WASTE_KG = 83;

// ============================================================
// MONTHLY MEAL ACCESS DATASET (12 Months, 4 Grouped Sessions)
// ============================================================
interface MonthlyMealRecord {
  month: string;
  fullName: string;
  breakfast: number;
  lunch: number;
  snacks: number;
  dinner: number;
}

const MONTHLY_MEAL_ACCESS_DATA: MonthlyMealRecord[] = [
  { month: "Jan", fullName: "January", breakfast: 5, lunch: 29, snacks: 7, dinner: 28 },
  { month: "Feb", fullName: "February", breakfast: 4, lunch: 27, snacks: 6, dinner: 26 },
  { month: "Mar", fullName: "March", breakfast: 5, lunch: 30, snacks: 8, dinner: 29 },
  { month: "Apr", fullName: "April", breakfast: 4, lunch: 29, snacks: 7, dinner: 28 },
  { month: "May", fullName: "May", breakfast: 3, lunch: 20, snacks: 4, dinner: 19 },
  { month: "Jun", fullName: "June", breakfast: 1, lunch: 6, snacks: 1, dinner: 6 },
  { month: "Jul", fullName: "July", breakfast: 2, lunch: 15, snacks: 3, dinner: 14 },
  { month: "Aug", fullName: "August", breakfast: 5, lunch: 31, snacks: 8, dinner: 30 },
  { month: "Sep", fullName: "September", breakfast: 4, lunch: 30, snacks: 7, dinner: 29 },
  { month: "Oct", fullName: "October", breakfast: 5, lunch: 28, snacks: 6, dinner: 28 },
  { month: "Nov", fullName: "November", breakfast: 4, lunch: 30, snacks: 7, dinner: 30 },
  { month: "Dec", fullName: "December", breakfast: 4, lunch: 24, snacks: 5, dinner: 22 },
];

const ATTENDANCE_STORAGE_KEY = "student_meal_attendance_records";

interface BotChatMessage {
  id: string;
  role: "bot" | "user";
  text: string;
}

export default function MealAnalyticsPage() {
  const [showInfoModal, setShowInfoModal] = useState<boolean>(false);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  // Grouped bar chart controls
  const [selectedFilter, setSelectedFilter] = useState<string>("all");
  const [isFilterOpen, setIsFilterOpen] = useState<boolean>(false);
  const [selectedYear, setSelectedYear] = useState<string>("2026");
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState<boolean>(false);

  // Student identity & AI Meal Plan Advisor state
  const [isPortalCleared, setIsPortalCleared] = useState<boolean>(false);
  const [studentName, setStudentName] = useState<string>("Tharun Neela");
  const [currentPlan, setCurrentPlan] = useState<MealPlanType>("4 Meal");
  const [liveScans, setLiveScans] = useState<LiveScanRecord[]>([]);
  const [isAnalyzingPlan, setIsAnalyzingPlan] = useState<boolean>(false);
  const [planRecommendation, setPlanRecommendation] = useState<MealPlanRecommendation>(() =>
    analyzeMealHistoryLocally({
      currentPlan: "4 Meal",
      monthlyData: MONTHLY_MEAL_ACCESS_DATA,
      liveScans: [],
    })
  );

  // Interactive AI Bot Chat modal state
  const chatMsgIdRef = useRef<number>(0);
  const [showBotModal, setShowBotModal] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>("");
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<BotChatMessage[]>([]);

  // Simultaneous rapid count-up state for cards & donut graph
  const [counts, setCounts] = useState({
    accessed: 0,
    missed: 0,
    moneyLost: 0,
    waste: 0,
    attendance: 0,
  });

  useEffect(() => {
    if (isPortalCleared) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) {
          setCounts({
            accessed: 0,
            missed: 0,
            moneyLost: 0,
            waste: 0,
            attendance: 0,
          });
        }
      });
      return () => {
        cancelled = true;
      };
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      const id = requestAnimationFrame(() => {
        setCounts({
          accessed: 170,
          missed: 30,
          moneyLost: 1500,
          waste: 83,
          attendance: 80,
        });
      });
      return () => cancelAnimationFrame(id);
    }

    const duration = 1200; // 1.2s rapid simultaneous counter
    let animationFrameId: number;
    let startTimestamp: number | null = null;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);

      // easeOutCubic: rapid initial surge, smoothly decelerates into final numbers
      const ease = 1 - Math.pow(1 - progress, 3);

      setCounts({
        accessed: Math.round(ease * 170),
        missed: Math.round(ease * 30),
        moneyLost: Math.round(ease * 1500),
        waste: Math.round(ease * 83),
        attendance: Math.round(ease * 80),
      });

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setCounts({
          accessed: 170,
          missed: 30,
          moneyLost: 1500,
          waste: 83,
          attendance: 80,
        });
      }
    };

    animationFrameId = requestAnimationFrame(step);

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [isPortalCleared]);

  const runAiMealPlanAnalysis = useCallback(
    async (scans: LiveScanRecord[], plan: MealPlanType, name: string) => {
      await Promise.resolve();
      setIsAnalyzingPlan(true);

      // Immediate local calculation while AI enriches insight
      const localBaseline = analyzeMealHistoryLocally({
        currentPlan: plan,
        monthlyData: MONTHLY_MEAL_ACCESS_DATA,
        liveScans: scans,
      });
      setPlanRecommendation(localBaseline);

      try {
        const res = await fetch("/api/meal-plan-ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "recommend",
            studentName: name,
            currentPlan: plan,
            monthlyData: MONTHLY_MEAL_ACCESS_DATA,
            liveScans: scans,
          }),
        });
        const json = await res.json();
        if (res.ok && json?.success && json.data) {
          setPlanRecommendation(json.data as MealPlanRecommendation);
        }
      } catch {
        // Keep baseline smart recommendation if network fails
      } finally {
        setIsAnalyzingPlan(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    const loadStudentScanContext = async () => {
      await Promise.resolve();
      if (!active) return;

      if (isStudentsCleared()) {
        setIsPortalCleared(true);
        setLiveScans([]);
        setStudentName("Student");
        return;
      }

      try {
        const studentRes = await fetch(`${getApiBaseUrl()}/students`, { cache: "no-store" });
        const studentJson = await studentRes.json().catch(() => ({}));
        if (studentRes.ok && studentJson?.cleared) {
          clearAllStudentPortalLocalData();
          if (active) {
            setIsPortalCleared(true);
            setLiveScans([]);
            setStudentName("Student");
          }
          return;
        }
      } catch {
        // Offline check handled via localStorage
      }

      if (!active) return;
      setIsPortalCleared(false);

      let resolvedName = "Tharun Neela";
      let resolvedPlan: MealPlanType = "4 Meal";
      let scans: LiveScanRecord[] = [];

      try {
        const userId = localStorage.getItem("lpu_user_id") || "12204918";
        const storedName = localStorage.getItem("lpu_user_name");
        const localStudents = loadStoredStudents();
        const matchedStudent = localStudents.find(
          (s) => s.registrationNo.toLowerCase() === userId.toLowerCase()
        );
        if (matchedStudent) {
          resolvedName = matchedStudent.name;
          resolvedPlan = matchedStudent.mealType;
        } else if (storedName) {
          resolvedName = storedName;
        }

        const rawScans = localStorage.getItem(ATTENDANCE_STORAGE_KEY);
        if (rawScans) {
          const parsed = JSON.parse(rawScans);
          if (Array.isArray(parsed)) scans = parsed as LiveScanRecord[];
        }
      } catch {
        // ignore storage errors
      }

      if (!active) return;
      setStudentName(resolvedName);
      setCurrentPlan(resolvedPlan);
      setLiveScans(scans);

      await runAiMealPlanAnalysis(scans, resolvedPlan, resolvedName);
    };

    void loadStudentScanContext();

    const handleSync = () => {
      void loadStudentScanContext();
    };
    void syncStudentAttendanceCacheFromDb();
    window.addEventListener("mealAttendanceUpdated", handleSync);
    window.addEventListener("studentsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
      window.removeEventListener("mealAttendanceUpdated", handleSync);
      window.removeEventListener("studentsUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [runAiMealPlanAnalysis]);

  const handleOpenBotChat = () => {
    setChatMessages((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: "bot-welcome",
          role: "bot",
          text: `${planRecommendation.headline}. ${planRecommendation.interpretation} Ask me anything about your scan history or next year's meal plan!`,
        },
      ];
    });
    setShowBotModal(true);
  };

  const handleAskBotQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isChatLoading) return;

    chatMsgIdRef.current += 1;
    const userMsg: BotChatMessage = {
      id: `usr-${chatMsgIdRef.current}`,
      role: "user",
      text: trimmed,
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setIsChatLoading(true);

    try {
      const res = await fetch("/api/meal-plan-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          studentName,
          currentPlan,
          monthlyData: MONTHLY_MEAL_ACCESS_DATA,
          liveScans,
          question: trimmed,
        }),
      });
      const json = await res.json();
      const replyText =
        res.ok && json?.success && typeof json.reply === "string"
          ? json.reply
          : `${planRecommendation.headline}. ${planRecommendation.nextYearAction}`;

      chatMsgIdRef.current += 1;
      const botId = `bot-${chatMsgIdRef.current}`;
      setChatMessages((prev) => [
        ...prev,
        { id: botId, role: "bot", text: replyText },
      ]);
    } catch {
      chatMsgIdRef.current += 1;
      const botId = `bot-${chatMsgIdRef.current}`;
      setChatMessages((prev) => [
        ...prev,
        {
          id: botId,
          role: "bot",
          text: `${planRecommendation.headline}. ${planRecommendation.nextYearAction}`,
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // SVG Geometry
  const cx = 105;
  const cy = 105;
  const rOuter = 88;
  const rInner = 58;

  // Donut slices matching reference photo cached with useMemo
  // 1. Dinner (Orange) on the right side: 0° to 180° (50%)
  const orangePath = useMemo(
    () => describeDonutArc(cx, cy, rInner, rOuter, 0.05, 179.95),
    [cx, cy, rInner, rOuter]
  );
  // 2. Lunch (White) on the bottom-left: 180° to 288° (30%)
  const whitePath = useMemo(
    () => describeDonutArc(cx, cy, rInner, rOuter, 180.05, 287.95),
    [cx, cy, rInner, rOuter]
  );
  // 3. Breakfast (Blue) on the top-left: 288° to 360° (20%)
  const bluePath = useMemo(
    () => describeDonutArc(cx, cy, rInner, rOuter, 288.05, 359.95),
    [cx, cy, rInner, rOuter]
  );

  // Semi-circular Attendance Gauge Geometry
  const gaugeAngleDeg = 180 - ((counts.attendance || 0) / 100) * 180;
  const gaugeRad = (gaugeAngleDeg * Math.PI) / 180;
  const needleCoords = useMemo(
    () => ({
      x1: 125 + 64 * Math.cos(gaugeRad),
      y1: 118 - 64 * Math.sin(gaugeRad),
      x2: 125 + 100 * Math.cos(gaugeRad),
      y2: 118 - 100 * Math.sin(gaugeRad),
    }),
    [gaugeRad]
  );

  return (
    <PerformanceProfiler id="StudentAnalyticsPage">
      <div className={styles.analyticsContainer}>
      {/* ============================================================
          LEFT COLUMN: 3 Top Summary Cards (Side by Side with Donut Card)
          ============================================================ */}
      <div className={styles.leftColumn}>
        <section className={styles.topCardsGrid} aria-label="Student meal access summary">
          {/* Card 1: Accessed Meals */}
          <div className={`${styles.topCard} ${styles.heroCard}`}>
            <div className={styles.cardHeaderCol}>
              <h3 className={styles.titleWhite}>Accessed</h3>
              <span className={styles.subLabelWhite}>Mess Provided</span>
            </div>

            <div className={styles.bigNumberRow}>
              <div className={styles.bigNumberWhite}>{counts.accessed}</div>
            </div>
          </div>

          {/* Card 2: Missed Meals */}
          <div className={`${styles.topCard} ${styles.whiteCard}`}>
            <div className={styles.cardHeaderCol}>
              <h3 className={styles.titleDark}>Missed</h3>
              <span className={styles.subLabelDark}>Not Accessed</span>
            </div>

            <div className={styles.bigNumberRow}>
              <div className={styles.bigNumberDark}>{counts.missed}</div>
            </div>
          </div>

          {/* Card 3: Money Lost */}
          <div className={`${styles.topCard} ${styles.whiteCard}`}>
            <div className={styles.cardHeaderCol}>
              <h3 className={styles.titleDark}>Money Lost</h3>
              <span className={styles.subLabelDark}>₹50 / Meal</span>
            </div>

            <div className={styles.bigNumberRow}>
              <div className={styles.bigNumberDark}>₹{counts.moneyLost.toLocaleString("en-IN")}</div>
            </div>
          </div>
        </section>

        {/* ============================================================
            GROUPED BAR CHART: Monthly Meals Accessed (12 Months, 4 Sessions)
            ============================================================ */}
        <div className={styles.yearlyChartCard}>
          {/* Header Row: Title & Controls */}
          <div className={styles.chartHeaderRow}>
            {/* Title with dropdown indicator */}
            <div
              className={styles.chartTitleWrapper}
              onClick={() => setIsYearDropdownOpen(!isYearDropdownOpen)}
              title="Change Academic Year"
            >
              <h2 className={styles.chartMainTitle}>Meals Accessed Yearly</h2>
              <span
                className={styles.chartChevron}
                style={{
                  transform: isYearDropdownOpen ? "rotate(180deg)" : "rotate(0deg)",
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>

              {isYearDropdownOpen && (
                <div
                  className={styles.yearDropdownMenu}
                  onClick={(e) => e.stopPropagation()}
                >
                  {["2024", "2025", "2026"].map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      className={`${styles.filterMenuItem} ${selectedYear === yr ? styles.filterMenuItemActive : ""}`}
                      onClick={() => {
                        setSelectedYear(yr);
                        setIsYearDropdownOpen(false);
                      }}
                    >
                      <span>Academic Year {yr}</span>
                      {selectedYear === yr && <span>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Legend Pills & Filter Button */}
            <div className={styles.chartControlsRight}>
              <div className={styles.chartLegendPills}>
                <span className={styles.legendPill}>
                  <span className={styles.legendColorDot} style={{ backgroundColor: "#2563eb" }} />
                  Breakfast
                </span>
                <span className={styles.legendPill}>
                  <span className={styles.legendColorDot} style={{ backgroundColor: "#0f172a" }} />
                  Lunch
                </span>
                <span className={styles.legendPill}>
                  <span className={styles.legendColorDot} style={{ backgroundColor: "#10b981" }} />
                  Snacks
                </span>
                <span className={styles.legendPill}>
                  <span className={styles.legendColorDot} style={{ backgroundColor: "#f36f21" }} />
                  Dinner
                </span>
              </div>

              {/* Filter Dropdown */}
              <div className={styles.filterDropdownWrapper}>
                <button
                  type="button"
                  className={styles.filterBtn}
                  onClick={() => setIsFilterOpen(!isFilterOpen)}
                  aria-label="Filter sessions"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="4" y1="21" x2="4" y2="14" />
                    <line x1="4" y1="10" x2="4" y2="3" />
                    <line x1="12" y1="21" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12" y2="3" />
                    <line x1="20" y1="21" x2="20" y2="16" />
                    <line x1="20" y1="12" x2="20" y2="3" />
                    <line x1="1" y1="14" x2="7" y2="14" />
                    <line x1="9" y1="8" x2="15" y2="8" />
                    <line x1="17" y1="16" x2="23" y2="16" />
                  </svg>
                  <span>{selectedFilter === "all" ? "Filter" : selectedFilter}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      transform: isFilterOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 0.15s ease",
                    }}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {isFilterOpen && (
                  <div className={styles.filterMenu}>
                    {[
                      { key: "all", label: "All Sessions (4)" },
                      { key: "Breakfast", label: "Breakfast Only" },
                      { key: "Lunch", label: "Lunch Only" },
                      { key: "Snacks", label: "Snacks Only" },
                      { key: "Dinner", label: "Dinner Only" },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={`${styles.filterMenuItem} ${selectedFilter === opt.key ? styles.filterMenuItemActive : ""}`}
                        onClick={() => {
                          setSelectedFilter(opt.key);
                          setIsFilterOpen(false);
                        }}
                      >
                        <span>{opt.label}</span>
                        {selectedFilter === opt.key && <span>✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Grouped Bar Chart Render (Code-Split & Dynamically Loaded) */}
          <MealAnalyticsChart
            data={
              isPortalCleared
                ? MONTHLY_MEAL_ACCESS_DATA.map((m) => ({
                    ...m,
                    breakfast: 0,
                    lunch: 0,
                    snacks: 0,
                    dinner: 0,
                  }))
                : MONTHLY_MEAL_ACCESS_DATA
            }
            selectedFilter={selectedFilter}
          />
        </div>

        {/* ============================================================
            ATTENDANCE GAUGE KPI CARD (Below Grouped Bar Chart, Left Side)
            ============================================================ */}
        <div className={styles.bottomRowLeft}>
          <div className={styles.attendanceGaugeCard}>
            {/* Header: Title "Attendance" with 3-dots removed */}
            <div className={styles.gaugeHeader}>
              <h3 className={styles.gaugeCardTitle}>Attendance</h3>
            </div>

            {/* Semi-circular Gauge Chart */}
            <div className={styles.gaugeChartWrapper}>
              <svg
                viewBox="0 0 250 135"
                className={styles.gaugeSvg}
                role="img"
                aria-label={`Attendance rate ${counts.attendance}%`}
              >
                {/* Gray Background Track */}
                <path
                  d="M 43 118 A 82 82 0 0 1 207 118"
                  fill="none"
                  stroke="#e5e7eb"
                  strokeWidth="22"
                  strokeLinecap="butt"
                />

                {/* Indigo/Purple Progress Arc */}
                <path
                  d="M 43 118 A 82 82 0 0 1 207 118"
                  fill="none"
                  stroke="#5846f6"
                  strokeWidth="22"
                  strokeLinecap="butt"
                  strokeDasharray={`${((counts.attendance || 0) / 100) * 257.61} 257.61`}
                  strokeDashoffset="0"
                />

                {/* Target Indicator Needle */}
                <line
                  x1={needleCoords.x1}
                  y1={needleCoords.y1}
                  x2={needleCoords.x2}
                  y2={needleCoords.y2}
                  stroke="#4338ca"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />

                {/* Large Bold Orange Percentage */}
                <text
                  x={125}
                  y={108}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#ea580c"
                  fontSize="40"
                  fontWeight="800"
                  fontFamily="inherit"
                >
                  {counts.attendance}%
                </text>
              </svg>
            </div>

            {/* Bottom Trend Pill Badge */}
            <div className={styles.gaugePill}>
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#ea580c"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                <polyline points="17 6 23 6 23 12" />
              </svg>
              <span>
                {isPortalCleared ? (
                  "Student meal data cleared"
                ) : (
                  <>
                    Attendance is <strong className={styles.gaugeHighlight}>8.5%</strong> more than last Month
                  </>
                )}
              </span>
            </div>
          </div>

          {/* AI Meal Plan Recommendation Card beside Attendance */}
          <div className={styles.aiPlanBotCard} aria-label="AI Meal Plan Advisor">
            <div className={styles.aiCardTopRow}>
              <div className={styles.aiTitleGroup}>
                <div className={styles.aiBotIconBadge} aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 8V4H8" />
                    <rect width="16" height="12" x="4" y="8" rx="2" />
                    <path d="M2 14h2" />
                    <path d="M20 14h2" />
                    <path d="M15 13v2" />
                    <path d="M9 13v2" />
                  </svg>
                </div>
                <div>
                  <h3 className={styles.aiCardTitle}>
                    <span>AI Plan Advisor</span>
                  </h3>
                  <p className={styles.aiCardSubtitle}>
                    Next-year plan suggestion from your scan &amp; approval history
                  </p>
                </div>
              </div>

              <span className={styles.aiPlanPill}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                {planRecommendation.recommendedPlan} ({planRecommendation.recommendedMealsLabel})
              </span>
            </div>

            {/* Per-Meal Approved Scan Rates (2x2 compact grid) */}
            <div className={styles.aiSessionGrid}>
              {(isPortalCleared
                ? planRecommendation.sessionMetrics.map((m) => ({
                    ...m,
                    attendancePercent: 0,
                    approvedScans: 0,
                  }))
                : planRecommendation.sessionMetrics
              ).map((m) => {
                const isLow = m.attendancePercent < 45;
                return (
                  <div
                    key={m.session}
                    className={styles.aiSessionItem}
                    title={`${m.session}: ${m.approvedScans} approved scans / ${m.totalScheduled} scheduled`}
                  >
                    <div className={styles.aiSessionLabelRow}>
                      <span>{m.session}</span>
                      <span className={isLow ? styles.aiSessionPctLow : styles.aiSessionPctGood}>
                        {m.attendancePercent}%
                      </span>
                    </div>
                    <div className={styles.aiProgressTrack}>
                      <div
                        className={isLow ? styles.aiProgressFillLow : styles.aiProgressFillGood}
                        style={{
                          width: `${
                            isPortalCleared
                              ? 0
                              : Math.min(100, Math.max(4, m.attendancePercent))
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className={styles.aiInterpretationText}>
              {isPortalCleared
                ? "Student records and meal scan history have been deleted by the Mess Administrator."
                : planRecommendation.interpretation}
            </p>

            <div className={styles.aiCardFooterRow}>
              <div className={styles.aiSavingsPill}>
                <span>
                  Current: <strong>{currentPlan}</strong> &bull;{" "}
                  {planRecommendation.estimatedAnnualSavingsInr > 0 ? (
                    <>
                      Save{" "}
                      <strong className={styles.aiSavingsHighlight}>
                        ~₹{planRecommendation.estimatedAnnualSavingsInr.toLocaleString("en-IN")}/yr
                      </strong>
                    </>
                  ) : (
                    "Optimal match"
                  )}
                </span>
              </div>

              <div className={styles.aiActionsGroup}>
                <button
                  type="button"
                  className={styles.aiRefreshBtn}
                  onClick={() => void runAiMealPlanAnalysis(liveScans, currentPlan, studentName)}
                  disabled={isAnalyzingPlan}
                  title="Re-analyze latest scan approvals"
                  aria-label="Re-analyze meal scan history"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={styles.aiAskBtn}
                  onClick={handleOpenBotChat}
                  id="ask-meal-plan-ai-btn"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  <span>Ask AI Bot</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          RIGHT COLUMN: Daily Food Wastage Donut Card (Side by Side)
          ============================================================ */}
      <div className={styles.rightColumn}>
        <div className={styles.wastageCard}>
          {/* Card Title */}
          <h2 className={styles.cardTitle}>Daily Food Wastage</h2>

          {/* Donut Chart with Centered Total Weight */}
          <div className={styles.chartContainer}>
            <svg
              viewBox="0 0 210 210"
              className={styles.donutSvg}
              role="img"
              aria-label="Daily food wastage donut chart showing 83kg across Dinner, Lunch, and Breakfast"
            >
              {isPortalCleared ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(rOuter + rInner) / 2}
                  fill="none"
                  stroke="#e5e7eb"
                  strokeWidth={rOuter - rInner}
                />
              ) : (
                <>
                  {/* Dinner Slice: Orange (50%) on Right */}
                  <path
                    d={orangePath}
                    fill="#f36f21"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    className={styles.donutSegment}
                    onMouseEnter={() => setHoveredSlice("Dinner")}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{
                      opacity: hoveredSlice && hoveredSlice !== "Dinner" ? 0.6 : 1,
                    }}
                  >
                    <title>Dinner: 41.5 kg (50%)</title>
                  </path>

                  {/* Lunch Slice: White/Cream (30%) on Bottom-Left */}
                  <path
                    d={whitePath}
                    fill="#fbf6ee"
                    stroke="#e2e8f0"
                    strokeWidth="2.5"
                    className={styles.donutSegment}
                    onMouseEnter={() => setHoveredSlice("Lunch")}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{
                      opacity: hoveredSlice && hoveredSlice !== "Lunch" ? 0.6 : 1,
                    }}
                  >
                    <title>Lunch: 24.9 kg (30%)</title>
                  </path>

                  {/* Breakfast Slice: Blue (20%) on Top-Left */}
                  <path
                    d={bluePath}
                    fill="#2563eb"
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    className={styles.donutSegment}
                    onMouseEnter={() => setHoveredSlice("Breakfast")}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{
                      opacity: hoveredSlice && hoveredSlice !== "Breakfast" ? 0.6 : 1,
                    }}
                  >
                    <title>Breakfast: 16.6 kg (20%)</title>
                  </path>
                </>
              )}
            </svg>

            {/* Centered Total Stat ("Daily Wastage" removed above 83) */}
            <div className={styles.chartCenterOverlay}>
              <span className={styles.centerNumber}>{counts.waste}</span>
              <span className={styles.centerUnit}>kg</span>
            </div>
          </div>

          {/* Subtitle / Context Note */}
          <p className={styles.subtitleNote}>
            Daily mess food waste reduced by 14% today!
          </p>

          {/* More Information Button */}
          <button
            type="button"
            className={styles.moreInfoBtn}
            onClick={() => setShowInfoModal(true)}
            id="more-info-wastage-btn"
          >
            More Information
          </button>

          {/* Legend List at the Bottom - Reordered: (Breakfast, Lunch, Snack, Dinner) */}
          <div className={styles.legendList}>
            {(isPortalCleared
              ? DAILY_WASTE_DATA.map((item) => ({ ...item, weightKg: 0, percentage: 0 }))
              : DAILY_WASTE_DATA
            ).map((item) => (
              <div
                key={item.name}
                className={styles.legendItem}
                onMouseEnter={() => item.percentage > 0 && setHoveredSlice(item.name)}
                onMouseLeave={() => setHoveredSlice(null)}
              >
                <div className={styles.legendLeft}>
                  <span
                    className={styles.legendDot}
                    style={{
                      backgroundColor: item.dotColor,
                      border: item.dotBorder || "none",
                    }}
                  />
                  <span className={styles.legendLabel}>{item.name}</span>
                </div>
                <div className={styles.legendRight}>
                  <span className={styles.legendKg}>{item.weightKg} kg</span>
                  <span className={styles.legendPercent}>{item.percentage}%</span>
                </div>
              </div>
            ))}
          </div>

          {/* Zero Food Waste Awareness & Motivation Banner */}
          <div className={styles.wasteAwarenessCard}>
            <div className={styles.awarenessHeader}>
              <span className={styles.awarenessBadge}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8z" />
                  <path d="M12 6v6l4 2" />
                </svg>
                Every Grain Matters
              </span>
              <h4 className={styles.awarenessTitle}>Don&apos;t Waste Food</h4>
            </div>

            <p className={styles.awarenessQuote}>
              &ldquo;The food you waste today can fulfill the hunger of an empty stomach. Thousands go to bed without a single meal.&rdquo;
            </p>

            <div className={styles.awarenessTipBox}>
              <span className={styles.awarenessTipIcon} aria-hidden="true">🍲</span>
              <div className={styles.awarenessTipText}>
                <strong>Take Little &bull; Refill Frequently:</strong> Put small portions on your plate first. Mess meals are unlimited &mdash; you can always go back and refill as many times as you want!
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Detail Modal Dialog when clicking "More Information" */}
      {showInfoModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowInfoModal(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Daily Food Wastage Breakdown</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowInfoModal(false)}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={styles.modalDetailRows}>
              {(isPortalCleared
              ? DAILY_WASTE_DATA.map((item) => ({ ...item, weightKg: 0, percentage: 0 }))
              : DAILY_WASTE_DATA
            ).map((item) => (
                <div key={item.name} className={styles.modalDetailItem}>
                  <div className={styles.modalDetailLeft}>
                    <span
                      className={styles.legendDot}
                      style={{
                        backgroundColor: item.dotColor,
                        border: item.dotBorder || "none",
                      }}
                    />
                    <div>
                      <div className={styles.modalDetailTitle}>{item.name}</div>
                      <div className={styles.modalDetailTiming}>{item.timing}</div>
                    </div>
                  </div>
                  <div className={styles.modalDetailRight}>
                    <div className={styles.modalDetailWeight}>{item.weightKg} kg</div>
                    <div className={styles.modalDetailPercent}>
                      {item.percentage > 0 ? `${item.percentage}% of daily total` : "Zero waste logged"}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.modalFooterNote}>
              📍 <strong>Mess Location:</strong> Boys Hostel 1 • Central Kitchen Hall 07
              <br />
              Total recorded waste today: <strong>{TOTAL_WASTE_KG} kg</strong> (Reduced from 96.5 kg daily baseline).
            </div>
          </div>
        </div>
      )}
      {/* Interactive AI Meal Plan Bot Dialog */}
      {showBotModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowBotModal(false)}>
          <div className={styles.aiChatModalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>AI Meal Plan Bot</h3>
                <p style={{ margin: "0.15rem 0 0 0", fontSize: "0.78rem", color: "#64748b" }}>
                  Recommended for next year:{" "}
                  <strong style={{ color: "#059669" }}>
                    {planRecommendation.recommendedPlan} ({planRecommendation.recommendedMealsLabel})
                  </strong>
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowBotModal(false)}
                aria-label="Close AI Bot dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={styles.aiQuickPrompts}>
              {[
                "Why 2 Meal Plan (Lunch & Dinner)?",
                "How much money can I save?",
                "How are my morning Breakfast scans?",
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  className={styles.aiQuickPromptChip}
                  onClick={() => void handleAskBotQuestion(q)}
                  disabled={isChatLoading}
                >
                  {q}
                </button>
              ))}
            </div>

            <div className={styles.aiChatMessages}>
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={msg.role === "user" ? styles.aiChatBubbleUser : styles.aiChatBubbleBot}
                >
                  {msg.text}
                </div>
              ))}
              {isChatLoading && (
                <div className={styles.aiChatBubbleBot}>
                  Interpreting your meal scan &amp; approval logs...
                </div>
              )}
            </div>

            <form
              className={styles.aiChatForm}
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskBotQuestion(chatInput);
              }}
            >
              <input
                type="text"
                className={styles.aiChatInput}
                placeholder="Ask about Breakfast skips, 2 Meal Plan, or savings..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={isChatLoading}
              />
              <button
                type="submit"
                className={styles.aiChatSendBtn}
                disabled={isChatLoading || !chatInput.trim()}
              >
                Ask
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
    </PerformanceProfiler>
  );
}
