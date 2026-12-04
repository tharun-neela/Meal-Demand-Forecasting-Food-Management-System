"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./managerForecast.module.css";
import { getEffectiveMenuForDate, MealService } from "../../student/menu/menuData";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import { useRealtimeSync } from "@/lib/realtimeSync";

interface DishPrepPlan {
  dishName: string;
  popularity?: "Popular" | "Regular" | "Less Popular";
  perStudentGrams?: number;
  foodQuantityPerHeadKg: number;
  predictedFoodKg: number;
  tasteSignal: "LIKED" | "NEUTRAL" | "DISLIKED";
}

interface ForecastResponseData {
  calendarContext?: {
    dayType: string;
    calendarDetectedDayType: string;
    eventTitles: string[];
  };
  previousContext?: {
    hasPreviousRecord: boolean;
    previousDate: string | null;
    previousWastageKg: number;
    previousArrivedStudents: number;
  };
  pollSummary: {
    registeredStudents: number;
    pollYesCount: number;
    pollNotSureCount: number;
    pollNoCount: number;
    noResponseCount: number;
    dbPollYesCount?: number;
    dbPollNotSureCount?: number;
    dbPollNoCount?: number;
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

interface WastageEntryRow {
  dishName: string;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  plateWasteKg: number;
}

interface HallOption {
  hallId: string;
  name: string;
  registered: number;
}

type MealSlot = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";

const DEFAULT_HALL_OPTIONS: HallOption[] = [
  { hallId: "BH-01-M-1", name: "BH-01 Mess", registered: 1500 },
  { hallId: "BH-02-M-1", name: "BH-02 Mess", registered: 1200 },
  { hallId: "BH-03-M-1", name: "BH-03 Mess", registered: 1100 },
  { hallId: "BH-04-M-1", name: "BH-04 Mess", registered: 1950 },
  { hallId: "BH-05-M-1", name: "BH-05 Mess", registered: 1400 },
];

const MEAL_LABELS: Record<MealSlot, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  SNACKS: "Snacks",
  DINNER: "Dinner",
};

function toCanonicalHallId(raw?: string | null): string {
  const clean = String(raw || "").trim().toUpperCase();
  const match = clean.match(/BH-?0*(\d+)/);
  if (match) {
    return `BH-${match[1].padStart(2, "0")}-M-1`;
  }
  return clean || "BH-01-M-1";
}

function getDefaultMealSlot(): MealSlot {
  const hr = new Date().getHours();
  if (hr < 11) return "BREAKFAST";
  if (hr < 16) return "LUNCH";
  if (hr < 19) return "SNACKS";
  return "DINNER";
}

function extractMenuDishes(dateStr: string, mealSlot: MealSlot): string[] {
  if (!dateStr) return ["Dal Makhani", "Jeera Rice", "Roti", "Boondi Raita"];
  const [y, m, d] = dateStr.split("-").map(Number);
  if (isNaN(y) || isNaN(m) || isNaN(d)) {
    return ["Dal Makhani", "Jeera Rice", "Roti", "Boondi Raita"];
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
  return flatDishes.length > 0
    ? flatDishes.slice(0, 6)
    : ["Dal Makhani", "Jeera Rice", "Roti", "Boondi Raita"];
}

export default function MessManagerForecastPage() {
  const [hallOptions, setHallOptions] = useState<HallOption[]>(DEFAULT_HALL_OPTIONS);
  const [hallId, setHallId] = useState("BH-01-M-1");
  const [targetDate, setTargetDate] = useState("");
  const [mealType, setMealType] = useState<MealSlot>("LUNCH");
  const [dayType, setDayType] = useState("AUTO");
  const [weather, setWeather] = useState("CLEAR");

  // Student Poll values (loaded from DB, editable for instant planning adjustments)
  const [pollYes, setPollYes] = useState<string>("");
  const [pollNotSure, setPollNotSure] = useState<string>("");
  const [pollNo, setPollNo] = useState<string>("");
  const [hasCustomPoll, setHasCustomPoll] = useState(false);

  const [cookingPlan, setCookingPlan] = useState<ForecastResponseData | null>(null);
  const [isLoadingPlan, setIsLoadingPlan] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Food wastage entry form
  const [studentsAte, setStudentsAte] = useState<number>(0);
  const [wastageRows, setWastageRows] = useState<WastageEntryRow[]>([
    { dishName: "Dal Makhani", foodMadeKg: 100, kitchenSurplusKg: 0, plateWasteKg: 0 },
  ]);
  const [isSavingWastage, setIsSavingWastage] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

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
        setStudentsAte(typed.prediction.predictedHeadcount);
        if (typed.prediction.dishPrepPlans.length > 0) {
          setWastageRows(
            typed.prediction.dishPrepPlans.map((p) => ({
              dishName: p.dishName,
              foodMadeKg: Number(p.predictedFoodKg.toFixed(1)),
              kitchenSurplusKg: 0,
              plateWasteKg: 0,
            }))
          );
        }
      } catch {
        setErrorMsg("Unable to load cooking plan right now. Please check connection and try again.");
      } finally {
        setIsLoadingPlan(false);
      }
    },
    []
  );

  // Initialize defaults & dining halls on mount
  useEffect(() => {
    let active = true;

    const init = async () => {
      const todayIso = new Date().toISOString().split("T")[0];
      const slot = getDefaultMealSlot();
      let resolvedHall = "BH-01-M-1";
      try {
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        if (storedHall) resolvedHall = toCanonicalHallId(storedHall);
      } catch {
        // ignore
      }

      if (!active) return;
      setTargetDate(todayIso);
      setMealType(slot);
      setHallId(resolvedHall);

      try {
        const hallsRes = await fetch(`${getApiBaseUrl()}/dining-halls`, { cache: "no-store" });
        const hallsJson = await hallsRes.json();
        if (active && hallsJson.success && Array.isArray(hallsJson.data) && hallsJson.data.length > 0) {
          setHallOptions(
            hallsJson.data.map(
              (h: { id?: string; hallId?: string; name?: string; registered?: number }) => ({
                hallId: toCanonicalHallId(h.id || h.hallId),
                name: String(h.name || h.id || "Mess Hall"),
                registered: Number(h.registered) || 1200,
              })
            )
          );
        }
      } catch {
        // keep default hall list
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, []);

  // Load cooking plan automatically when meal/date/hall/context changes (resets custom poll override)
  useEffect(() => {
    if (!targetDate) return;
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
      });
    })();
    return () => {
      active = false;
    };
  }, [hallId, targetDate, mealType, dayType, weather, menuDishes, fetchCookingPlan]);

  useRealtimeSync(["polls", "calendar", "attendance"], () => {
    if (!targetDate || hasCustomPoll) return;
    void fetchCookingPlan({
      hall: hallId,
      date: targetDate,
      meal: mealType,
      dType: dayType,
      wthr: weather,
      dishes: menuDishes,
      customPoll: null,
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
    });
  };

  const handleSaveFoodWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDate || wastageRows.length === 0) return;
    setIsSavingWastage(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/kitchen/entry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          scheduleDate: targetDate,
          mealType,
          actualHeadcount: Math.max(1, studentsAte),
          entries: wastageRows.map((r) => ({
            dishName: r.dishName.trim() || "Mess Item",
            foodMadeKg: Math.max(0, r.foodMadeKg),
            kitchenSurplusKg: Math.max(0, r.kitchenSurplusKg),
            shortageKg: 0,
            plateWasteKg: Math.max(0, r.plateWasteKg),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not save food wastage.");
      }

      setSavedNotice(`Saved food wastage for ${MEAL_LABELS[mealType]} (${targetDate}).`);
    } catch {
      setErrorMsg("Could not save food wastage. Please check connection and try again.");
    } finally {
      setIsSavingWastage(false);
    }
  };

  return (
    <div className={styles.forecastContainer}>
      {errorMsg && <div className={styles.alertBannerRed}>{errorMsg}</div>}

      {/* 1. WHAT & HOW MUCH TO COOK */}
      <section className={styles.panelCard} aria-label="What and How Much to Cook">
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>What &amp; How Much to Cook</h2>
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
              <option value="AUTO">
                Auto from Calendar
                {cookingPlan?.calendarContext?.calendarDetectedDayType
                  ? ` (${cookingPlan.calendarContext.calendarDetectedDayType})`
                  : ""}
              </option>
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

        {/* Live Student Poll Counts (Will Come / Not Sure / May Not Come) */}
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
              type="number"
              min={0}
              value={pollYes}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollYes(e.target.value);
              }}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Poll: Not Sure</label>
            <input
              type="number"
              min={0}
              value={pollNotSure}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollNotSure(e.target.value);
              }}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Poll: May Not Come</label>
            <input
              type="number"
              min={0}
              value={pollNo}
              onChange={(e) => {
                setHasCustomPoll(true);
                setPollNo(e.target.value);
              }}
              className={styles.fieldInput}
            />
          </div>
        </div>

        {cookingPlan && (
          <>
            <div className={styles.contextTagsRow}>
              <span className={styles.pillGray}>
                Calendar Day: {cookingPlan.calendarContext?.dayType || "REGULAR"}
                {cookingPlan.calendarContext?.eventTitles?.length
                  ? ` • ${cookingPlan.calendarContext.eventTitles[0]}`
                  : ""}
              </span>
              {cookingPlan.previousContext?.hasPreviousRecord ? (
                <span className={styles.pillGray}>
                  Previous on this menu ({cookingPlan.previousContext.previousDate}):{" "}
                  {cookingPlan.previousContext.previousArrivedStudents} arrived •{" "}
                  {cookingPlan.previousContext.previousWastageKg} kg wasted
                </span>
              ) : (
                <span className={styles.pillGray}>No previous wastage recorded on this menu</span>
              )}
            </div>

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
                    const grams =
                      plan.perStudentGrams ?? Math.round(plan.foodQuantityPerHeadKg * 1000);
                    return (
                      <tr key={plan.dishName}>
                        <td>
                          <strong>{plan.dishName}</strong>
                        </td>
                        <td>
                          <strong style={{ color: "#ea580c", fontSize: "1rem" }}>
                            {plan.predictedFoodKg} kg
                          </strong>
                        </td>
                        <td>{grams} g</td>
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

      {/* 2. ENTER FOOD WASTAGE */}
      <section className={styles.panelCard} aria-label="Enter Food Wastage">
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>
            Enter Food Wastage ({MEAL_LABELS[mealType]})
          </h2>
          {savedNotice && <span className={styles.pillGreen}>✓ {savedNotice}</span>}
        </div>

        <form
          onSubmit={handleSaveFoodWastage}
          style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
        >
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}>
            <div className={styles.fieldGroup} style={{ minWidth: "220px" }}>
              <label className={styles.fieldLabel}>Students Who Arrived</label>
              <input
                type="number"
                min={1}
                value={studentsAte}
                onChange={(e) => setStudentsAte(Number(e.target.value) || 0)}
                className={styles.fieldInput}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setWastageRows((prev) => [
                  ...prev,
                  { dishName: "", foodMadeKg: 50, kitchenSurplusKg: 0, plateWasteKg: 0 },
                ])
              }
              className={styles.btnDark}
            >
              + Add Dish
            </button>
          </div>

          <div className={styles.tableWrapper}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Dish Name</th>
                  <th>Food Prepared (kg)</th>
                  <th>Unserved Extra (kg)</th>
                  <th>Plate Waste (kg)</th>
                  <th>Total Wasted</th>
                  <th aria-label="Remove row" />
                </tr>
              </thead>
              <tbody>
                {wastageRows.map((row, idx) => {
                  const totalWasted = (row.kitchenSurplusKg || 0) + (row.plateWasteKg || 0);
                  return (
                    <tr key={`waste-row-${idx}`}>
                      <td>
                        <input
                          type="text"
                          placeholder="Dish name"
                          value={row.dishName}
                          onChange={(e) =>
                            setWastageRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, dishName: e.target.value } : r))
                            )
                          }
                          className={styles.fieldInput}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={row.foodMadeKg}
                          onChange={(e) =>
                            setWastageRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, foodMadeKg: Number(e.target.value) || 0 } : r
                              )
                            )
                          }
                          className={styles.fieldInput}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={row.kitchenSurplusKg}
                          onChange={(e) =>
                            setWastageRows((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, kitchenSurplusKg: Number(e.target.value) || 0 }
                                  : r
                              )
                            )
                          }
                          className={styles.fieldInput}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          value={row.plateWasteKg}
                          onChange={(e) =>
                            setWastageRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, plateWasteKg: Number(e.target.value) || 0 } : r
                              )
                            )
                          }
                          className={styles.fieldInput}
                        />
                      </td>
                      <td>
                        <strong>{totalWasted.toFixed(1)} kg</strong>
                      </td>
                      <td>
                        {wastageRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setWastageRows((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className={styles.removeRowBtn}
                            title="Remove dish"
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" disabled={isSavingWastage} className={styles.btnPrimary}>
              {isSavingWastage ? "Saving..." : "Save Food Wastage"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
