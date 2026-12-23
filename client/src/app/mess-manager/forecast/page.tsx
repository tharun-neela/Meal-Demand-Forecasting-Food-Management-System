"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import styles from "./managerForecast.module.css";
import { getEffectiveMenuForDate, MealService } from "../../student/menu/menuData";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import { useRealtimeSync } from "@/lib/realtimeSync";
import {
  detectDishUnit,
  formatPerStudentServing,
  formatQtyWithUnit,
  MeasureUnit,
  normalizeMeasureUnit,
} from "@/lib/dishUnits";

interface DishPrepPlan {
  dishName: string;
  unit?: MeasureUnit;
  comboNote?: string;
  perHeadQty?: number;
  predictedQty?: number;
  popularity?: "Popular" | "Regular" | "Less Popular";
  perStudentGrams?: number;
  foodQuantityPerHeadKg: number;
  predictedFoodKg: number;
  tasteSignal: "LIKED" | "NEUTRAL" | "DISLIKED" | "NO_DATA";
  avgPlateWastePct?: number;
  historicalSampleCount?: number;
}

interface ForecastResponseData {
  modelSource?: "LLM_BOT" | "PYTHON_ML" | "FALLBACK_LOCAL" | "NO_DATA" | "ACTUAL_ONLY";
  marginBreakdown?: {
    learnedP90Margin: number;
    safetyMarginPct: number;
    manualBufferStudents: number;
    totalMargin: number;
  };
  analytics?: {
    qrScanCount: number;
  };
  pollSummary: {
    registeredStudents: number;
    pollYesCount: number;
    pollNotSureCount: number;
    pollNoCount: number;
    noResponseCount: number;
  };
  prediction: {
    hallId: string;
    scheduleDate: string;
    mealType: string;
    predictedHeadcount: number;
    headcountToCookFor: number;
    dishPrepPlans: DishPrepPlan[];
  };
}

interface HallOption {
  hallId: string;
  name: string;
  registered: number;
}

type MealSlot = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";

function toCanonicalHallId(raw?: string | null): string {
  const clean = String(raw || "").trim().toUpperCase();
  const match = clean.match(/BH-?0*(\d+)/);
  if (match) {
    return `BH-${match[1].padStart(2, "0")}-M-1`;
  }
  return clean;
}

function getDefaultMealSlot(): MealSlot {
  const hr = new Date().getHours();
  if (hr < 11) return "BREAKFAST";
  if (hr < 16) return "LUNCH";
  if (hr < 19) return "SNACKS";
  return "DINNER";
}

function extractMenuDishes(dateStr: string, mealSlot: MealSlot): string[] {
  if (!dateStr) return [];
  const [y, m, d] = dateStr.split("-").map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d)) {
    return [];
  }
  const info = getEffectiveMenuForDate(new Date(y, m - 1, d));
  const mealKey = mealSlot.toLowerCase() as MealService["id"];
  const mealObj = info.dayMenu.meals[mealKey];
  const flatDishes: string[] = [];
  for (const sec of mealObj.sections) {
    if (sec.category.toLowerCase().includes("beverage")) continue;
    for (const item of sec.items) {
      flatDishes.push(item);
    }
  }
  return flatDishes.slice(0, 10);
}

function sanitizeIntegerInput(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const parts = cleaned.split(".");
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join("")}`;
}

export default function MessManagerForecastPage() {
  const [hallOptions, setHallOptions] = useState<HallOption[]>([]);
  const [hallId, setHallId] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [mealType, setMealType] = useState<MealSlot>("LUNCH");
  const [dayType, setDayType] = useState("AUTO");
  const [weather, setWeather] = useState("CLEAR");

  // Typeable string inputs (loaded from DB, freely editable)
  const [pollYes, setPollYes] = useState<string>("");
  const [pollNotSure, setPollNotSure] = useState<string>("");
  const [pollNo, setPollNo] = useState<string>("");
  const [safetyMarginPct, setSafetyMarginPct] = useState<string>("0");
  const safetyMarginRef = useRef<string>("0");
  useEffect(() => {
    safetyMarginRef.current = safetyMarginPct;
  }, [safetyMarginPct]);
  const [hasCustomPoll, setHasCustomPoll] = useState(false);

  const [cookingPlan, setCookingPlan] = useState<ForecastResponseData | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const menuDishes = useMemo(
    () => extractMenuDishes(targetDate, mealType),
    [targetDate, mealType]
  );

  const fetchCookingPlan = useCallback(
    async (params: {
      hall: string;
      date: string;
      meal: MealSlot;
      dType: string;
      wthr: string;
      dishes: string[];
      customPoll?: { pollYesCount: number; pollNotSureCount: number; pollNoCount: number } | null;
      marginPct?: number;
      autoView?: boolean;
    }) => {
      if (!params.date) return;
      setIsLoadingPlan(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`${getApiBaseUrl()}/forecasts/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hallId: params.hall,
            scheduleDate: params.date,
            mealType: params.meal,
            dayType: params.dType,
            weather: params.wthr,
            dishes: params.dishes,
            safetyMarginPct: Math.max(
              0,
              Math.min(30, Number(params.marginPct ?? safetyMarginRef.current) || 0)
            ),
            autoView: Boolean(params.autoView),
            ...(params.customPoll ? { pollOverride: params.customPoll } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error("Unable to load cooking plan right now.");
        }
        const typed = data as ForecastResponseData;
        setCookingPlan(typed);
        if (!params.customPoll) {
          setPollYes(String(typed.pollSummary.pollYesCount));
          setPollNotSure(String(typed.pollSummary.pollNotSureCount));
          setPollNo(String(typed.pollSummary.pollNoCount));
        }
      } catch {
        setErrorMsg("Unable to load cooking plan right now. Please check connection and try again.");
      } finally {
        setIsLoadingPlan(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;

    const init = async () => {
      const todayIso = new Date().toISOString().split("T")[0];
      const slot = getDefaultMealSlot();
      let resolvedHall = "";
      try {
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        if (storedHall) resolvedHall = toCanonicalHallId(storedHall);
      } catch {
        // ignore
      }

      if (!active) return;
      setTargetDate(todayIso);
      setMealType(slot);

      try {
        const hallsRes = await fetch(`${getApiBaseUrl()}/dining-halls`, { cache: "no-store" });
        const hallsJson = await hallsRes.json();
        if (active && hallsJson.success && Array.isArray(hallsJson.data) && hallsJson.data.length > 0) {
          const loaded: HallOption[] = hallsJson.data.map(
            (h: { id?: string; hallId?: string; name?: string; registered?: number }) => ({
              hallId: toCanonicalHallId(h.id || h.hallId),
              name: String(h.name || h.id || "Mess Hall"),
              registered: Number(h.registered) || 0,
            })
          );
          setHallOptions(loaded);
          const matched = loaded.find((h) => h.hallId === resolvedHall);
          setHallId(matched ? matched.hallId : loaded[0].hallId);
        } else if (active && resolvedHall) {
          setHallId(resolvedHall);
        }
      } catch {
        if (active && resolvedHall) setHallId(resolvedHall);
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!targetDate || !hallId) return;
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      setHasCustomPoll(false);
      await fetchCookingPlan({
        hall: hallId,
        date: targetDate,
        meal: mealType,
        dType: dayType,
        wthr: weather,
        dishes: menuDishes,
        customPoll: null,
        autoView: true,
      });
    })();
    return () => {
      active = false;
    };
  }, [hallId, targetDate, mealType, dayType, weather, menuDishes, fetchCookingPlan]);

  useRealtimeSync(["polls", "calendar", "attendance"], () => {
    if (!targetDate || !hallId || hasCustomPoll) return;
    void fetchCookingPlan({
      hall: hallId,
      date: targetDate,
      meal: mealType,
      dType: dayType,
      wthr: weather,
      dishes: menuDishes,
      customPoll: null,
      autoView: true,
    });
  });

  const handleManualUpdatePlan = () => {
    if (!targetDate) return;
    const override = hasCustomPoll
      ? {
          pollYesCount: Math.max(0, Number(pollYes) || 0),
          pollNotSureCount: Math.max(0, Number(pollNotSure) || 0),
          pollNoCount: Math.max(0, Number(pollNo) || 0),
        }
      : null;
    void fetchCookingPlan({
      hall: hallId,
      date: targetDate,
      meal: mealType,
      dType: dayType,
      wthr: weather,
      dishes: menuDishes,
      customPoll: override,
      marginPct: Math.max(0, Math.min(30, Number(safetyMarginPct) || 0)),
      autoView: false,
    });
  };

  const handleResetToLivePoll = () => {
    setHasCustomPoll(false);
    void fetchCookingPlan({
      hall: hallId,
      date: targetDate,
      meal: mealType,
      dType: dayType,
      wthr: weather,
      dishes: menuDishes,
      customPoll: null,
      autoView: false,
    });
  };

  const statusBadge = cookingPlan?.modelSource;

  return (
    <div className={styles.forecastContainer}>
      {errorMsg && <div className={styles.alertBannerRed}>{errorMsg}</div>}

      <section className={styles.panelCard} aria-label="What and How Much to Cook">
        <div className={styles.panelHeader}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
            <h2 className={styles.panelTitle}>What &amp; How Much to Cook</h2>
            {statusBadge === "NO_DATA" && <span className={styles.pillGray}>Needs Data</span>}
          </div>
          <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
            {hasCustomPoll && (
              <button
                type="button"
                onClick={handleResetToLivePoll}
                className={styles.btnDark}
              >
                Use Live Student Poll
              </button>
            )}
            <button
              type="button"
              onClick={handleManualUpdatePlan}
              disabled={isLoadingPlan || !targetDate}
              className={styles.btnPrimary}
            >
              {isLoadingPlan ? "Calculating..." : "Calculate Quantity"}
            </button>
          </div>
        </div>

        <div className={styles.controlsGrid}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Mess Hall</label>
            <select
              value={hallId}
              onChange={(e) => setHallId(e.target.value)}
              className={styles.fieldSelect}
            >
              {hallOptions.map((h) => (
                <option key={h.hallId} value={h.hallId}>
                  {h.name} ({h.registered} students)
                </option>
              ))}
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Date</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Meal</label>
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value as MealSlot)}
              className={styles.fieldSelect}
            >
              <option value="BREAKFAST">Breakfast</option>
              <option value="LUNCH">Lunch</option>
              <option value="SNACKS">Snacks</option>
              <option value="DINNER">Dinner</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Day Type</label>
            <select
              value={dayType}
              onChange={(e) => setDayType(e.target.value)}
              className={styles.fieldSelect}
            >
              <option value="AUTO">Auto from Calendar</option>
              <option value="REGULAR">Regular Day</option>
              <option value="WEEKEND">Weekend</option>
              <option value="EXAM">Exam Day</option>
              <option value="EVENT">Event</option>
              <option value="HOLIDAY">Holiday</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Weather</label>
            <select
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
              className={styles.fieldSelect}
            >
              <option value="CLEAR">Clear</option>
              <option value="RAINY">Rainy</option>
              <option value="HOT">Hot</option>
              <option value="COLD">Cold</option>
            </select>
          </div>
        </div>

        <div className={styles.pollInputsRow}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Registered Students</label>
            <input
              type="text"
              readOnly
              value={cookingPlan ? cookingPlan.pollSummary.registeredStudents : "—"}
              className={styles.fieldInput}
              style={{ backgroundColor: "#f1f5f9", color: "#475569", fontWeight: 700 }}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Poll: Will Come</label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={pollYes}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollYes(sanitizeIntegerInput(e.target.value));
              }}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Poll: Not Sure</label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={pollNotSure}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollNotSure(sanitizeIntegerInput(e.target.value));
              }}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Poll: May Not Come</label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={pollNo}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollNo(sanitizeIntegerInput(e.target.value));
              }}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup} style={{ gridColumn: "1 / -1" }}>
            <label className={styles.fieldLabel}>Safety Margin / Buffer (%)</label>
            <div style={{ display: "flex", gap: "0.45rem", alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={safetyMarginPct}
                onChange={(e) => setSafetyMarginPct(sanitizeDecimalInput(e.target.value))}
                className={styles.fieldInput}
                style={{ width: "90px" }}
              />
              {[0, 5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setSafetyMarginPct(String(pct))}
                  style={{
                    padding: "0.42rem 0.7rem",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    backgroundColor: Number(safetyMarginPct) === pct ? "#f36f21" : "#ffffff",
                    color: Number(safetyMarginPct) === pct ? "#ffffff" : "#334155",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {pct}%
                </button>
              ))}
              <span style={{ fontSize: "0.78rem", color: "#64748b", marginLeft: "0.25rem" }}>
                Extra safety buffer added on top of expected students and any learned error margin.
              </span>
            </div>
          </div>
        </div>

        {cookingPlan && (
          <>
            {cookingPlan.analytics && cookingPlan.analytics.qrScanCount > 0 && (
              <div className={styles.contextTagsRow}>
                <span className={styles.pillGreen}>
                  QR Scans Today: {cookingPlan.analytics.qrScanCount}
                </span>
              </div>
            )}

            {cookingPlan.modelSource === "NO_DATA" && (
              <div className={styles.pillGray} style={{ padding: "0.75rem 1rem", borderRadius: "10px" }}>
                No poll votes or past records yet for this meal. Enter poll numbers above and click{" "}
                <strong>Calculate Quantity</strong>, or log a meal on <strong>Food Wastage &amp; AI</strong>.
              </div>
            )}

            <div className={styles.summaryGrid}>
              <div className={styles.metricTile}>
                <span className={styles.metricLabel}>Registered Students</span>
                <span className={styles.metricValue}>
                  {cookingPlan.pollSummary.registeredStudents.toLocaleString("en-IN")}
                </span>
              </div>

              <div className={styles.metricTile}>
                <span className={styles.metricLabel}>Expected Students</span>
                <span className={styles.metricValue}>
                  {cookingPlan.prediction.predictedHeadcount.toLocaleString("en-IN")}
                </span>
              </div>

              <div className={`${styles.metricTile} ${styles.metricTileHighlight}`}>
                <span className={styles.metricLabel} style={{ color: "#c2410c" }}>
                  Prepare Food For
                </span>
                <span className={styles.metricValue} style={{ color: "#ea580c" }}>
                  {cookingPlan.prediction.headcountToCookFor.toLocaleString("en-IN")} students
                </span>
                {cookingPlan.marginBreakdown && cookingPlan.marginBreakdown.totalMargin > 0 && (
                  <span style={{ fontSize: "0.75rem", color: "#9a3412", fontWeight: 600 }}>
                    {cookingPlan.prediction.predictedHeadcount} expected
                    {cookingPlan.marginBreakdown.learnedP90Margin > 0
                      ? ` + ${cookingPlan.marginBreakdown.learnedP90Margin} past error`
                      : ""}
                    {cookingPlan.marginBreakdown.manualBufferStudents > 0
                      ? ` + ${cookingPlan.marginBreakdown.manualBufferStudents} buffer (${cookingPlan.marginBreakdown.safetyMarginPct}%)`
                      : ""}
                  </span>
                )}
              </div>
            </div>

            <div className={styles.tableWrapper}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Dish to Cook</th>
                    <th>Quantity to Prepare</th>
                    <th>Per Student</th>
                    <th>Popularity</th>
                  </tr>
                </thead>
                <tbody>
                  {cookingPlan.prediction.dishPrepPlans.map((plan) => {
                    const popLabel =
                      plan.popularity ||
                      (plan.tasteSignal === "LIKED"
                        ? "Popular"
                        : plan.tasteSignal === "DISLIKED"
                        ? "Less Popular"
                        : "Regular");
                    const unit: MeasureUnit = plan.unit
                      ? normalizeMeasureUnit(plan.unit)
                      : detectDishUnit(plan.dishName).unit;
                    const qtyVal =
                      plan.predictedQty !== undefined ? plan.predictedQty : plan.predictedFoodKg;
                    const perHeadVal =
                      plan.perHeadQty !== undefined ? plan.perHeadQty : plan.foodQuantityPerHeadKg;
                    const comboNote = plan.comboNote || detectDishUnit(plan.dishName).comboNote;
                    return (
                      <tr key={plan.dishName}>
                        <td>
                          <strong>{plan.dishName}</strong>
                          {comboNote && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "0.72rem",
                                color: "#64748b",
                                fontWeight: 500,
                              }}
                            >
                              {comboNote}
                            </span>
                          )}
                        </td>
                        <td>
                          <strong style={{ color: "#ea580c", fontSize: "1rem" }}>
                            {formatQtyWithUnit(qtyVal, unit)}
                          </strong>
                        </td>
                        <td>{formatPerStudentServing(perHeadVal, unit)}</td>
                        <td>
                          <span
                            className={
                              popLabel === "Popular"
                                ? styles.pillGreen
                                : popLabel === "Less Popular"
                                ? styles.pillAmber
                                : styles.pillGray
                            }
                          >
                            {popLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
