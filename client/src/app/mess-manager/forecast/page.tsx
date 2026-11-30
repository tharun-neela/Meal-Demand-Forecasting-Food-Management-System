"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import styles from "./managerForecast.module.css";
import { getEffectiveMenuForDate, MealService } from "../../student/menu/menuData";

const API_BASE = "http://localhost:5000/api";

interface DishPrepPlan {
  dishName: string;
  foodQuantityPerHeadKg: number;
  safetyBufferRatio: number;
  predictedFoodKg: number;
  tasteSignal: "LIKED" | "NEUTRAL" | "DISLIKED";
  avgPlateWastePct: number;
}

interface ForecastResponseData {
  modelSource: "PYTHON_ML" | "FALLBACK_LOCAL";
  warning?: string | null;
  modelBackend: string;
  pollSummary: {
    registeredStudents: number;
    pollYesCount: number;
    pollNoCount: number;
    noResponseCount: number;
  };
  prediction: {
    hallId: string;
    scheduleDate: string;
    mealType: string;
    learnedShowUpRate: number;
    pollEstimate: number;
    menuPopularityMultiplier: number;
    predictedHeadcount: number;
    baseUncertaintyMargin90: number;
    closedLoopAdjustmentFactor: number;
    uncertaintyMargin: number;
    headcountToCookFor: number;
    dishPrepPlans: DishPrepPlan[];
    explanations: Record<string, number>;
  };
}

interface BreakdownMetric {
  group: string;
  count: number;
  mapePct: number;
  meanSignedError: number;
  overPredictedPct: number;
  underPredictedPct: number;
}

interface EvaluationReport {
  evaluatorSource: "PYTHON_ML" | "FALLBACK_LOCAL";
  storageSource?: string;
  totalRecordsEvaluated: number;
  overallMapePct: number;
  overPredictedPct: number;
  underPredictedPct: number;
  meanSignedError: number;
  byMealType: BreakdownMetric[];
  byHall: BreakdownMetric[];
  byDayType: BreakdownMetric[];
  worst5Meals: {
    scheduleDate: string;
    hallId: string;
    mealType: string;
    dayType: string;
    predictedHeadcount: number;
    actualGateScanHeadcount: number;
    forecastError: number;
    absPctError: number;
  }[];
  recentWasteEntries: {
    dishName: string;
    hallId: string;
    scheduleDate: string;
    mealType: string;
    foodMadeKg: number;
    foodServedKg: number;
    foodConsumedKg: number;
    predictedNeededKg: number | null;
    excessOrShortageStatus: "EXCESS" | "SHORTAGE" | "BALANCED";
    excessOrShortageKg: number;
    servedPerHeadKg: number;
    normPerHeadKg: number;
    portionStatus: "OVER_PORTION" | "UNDER_PORTION" | "NORMAL";
    portionDeviationPct: number;
  }[];
  tasteSignals: {
    dishName: string;
    mealsEvaluated: number;
    rollingPlateWastePct: number;
    tasteSignal: "LIKED" | "NEUTRAL" | "DISLIKED";
    alert?: string | null;
  }[];
  alerts: string[];
}

interface ActualEntryDraft {
  dishName: string;
  foodMadeKg: number;
  kitchenSurplusKg: number;
  shortageKg: number;
  plateWasteKg: number;
}

export default function MessManagerForecastPage() {
  const [hallId, setHallId] = useState("BH-01-M-1");
  const [targetDate, setTargetDate] = useState("");
  const [mealType, setMealType] = useState<"BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER">("LUNCH");
  const [dayType, setDayType] = useState("REGULAR");
  const [weather, setWeather] = useState("CLEAR");

  const [mlHealth, setMlHealth] = useState<{ online: boolean; modelTrained: boolean }>({
    online: false,
    modelTrained: false,
  });

  // Forecast & Training state
  const [forecastData, setForecastData] = useState<ForecastResponseData | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRetraining, setIsRetraining] = useState(false);
  const [trainMetricsBanner, setTrainMetricsBanner] = useState<string | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Evaluation Report (Stage 5 MAPE + Stage 6 Waste & Taste)
  const [evalReport, setEvalReport] = useState<EvaluationReport | null>(null);
  const [chartView, setChartView] = useState<"meal" | "hall" | "dayType">("meal");

  // Post-meal Gate Scan & Kitchen Actuals form
  const [actualGateCount, setActualGateCount] = useState<number>(720);
  const [actualDishDrafts, setActualDishDrafts] = useState<ActualEntryDraft[]>([
    { dishName: "Dal Makhani", foodMadeKg: 118, kitchenSurplusKg: 4, shortageKg: 0, plateWasteKg: 6.5 },
    { dishName: "Jeera Rice", foodMadeKg: 138, kitchenSurplusKg: 5, shortageKg: 0, plateWasteKg: 11.2 },
    { dishName: "Roti", foodMadeKg: 94, kitchenSurplusKg: 3, shortageKg: 0, plateWasteKg: 6.8 },
  ]);
  const [isSubmittingActuals, setIsSubmittingActuals] = useState(false);
  const [actualsSuccessMsg, setActualsSuccessMsg] = useState<string | null>(null);

  const loadHealthAndAnalytics = useCallback(async () => {
    try {
      const [hRes, eRes] = await Promise.all([
        fetch(`${API_BASE}/ml/health`),
        fetch(`${API_BASE}/forecasts/mape-report`),
      ]);
      const hJson = await hRes.json();
      if (hJson.success) {
        setMlHealth({ online: Boolean(hJson.online), modelTrained: Boolean(hJson.modelTrained) });
      }
      const eJson = await eRes.json();
      if (eJson.success) {
        setEvalReport(eJson);
      }
    } catch {
      // Backend offline
    }
  }, []);

  useEffect(() => {
    const todayIso = new Date().toISOString().split("T")[0];
    setTargetDate(todayIso);

    try {
      const storedHall = localStorage.getItem("lpu_user_hall_id");
      if (storedHall) setHallId(storedHall);
    } catch {
      // ignore
    }

    void loadHealthAndAnalytics();
  }, [loadHealthAndAnalytics]);

  // Extract dishes for current Date + Meal from menuData.ts
  const menuDishesForSelection = useMemo(() => {
    if (!targetDate) return ["Dal Makhani", "Jeera Rice", "Roti", "Boondi Raita"];
    const [y, m, d] = targetDate.split("-").map(Number);
    if (isNaN(y) || isNaN(m) || isNaN(d)) {
      return ["Dal Makhani", "Jeera Rice", "Roti", "Boondi Raita"];
    }
    const info = getEffectiveMenuForDate(new Date(y, m - 1, d));
    const mealKey = mealType.toLowerCase() as MealService["id"];
    const mealObj = info.dayMenu.meals[mealKey];
    const flatDishes: string[] = [];
    for (const sec of mealObj.sections) {
      if (sec.category.toLowerCase().includes("beverage")) continue;
      for (const item of sec.items) {
        flatDishes.push(item);
      }
    }
    return flatDishes.slice(0, 6);
  }, [targetDate, mealType]);

  const handleGenerateForecast = async () => {
    if (!targetDate) return;
    setIsGenerating(true);
    setForecastError(null);
    try {
      const res = await fetch(`${API_BASE}/forecasts/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          scheduleDate: targetDate,
          mealType,
          dayType,
          weather,
          dishes: menuDishesForSelection,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to generate demand forecast");
      }
      setForecastData(data);
      setActualGateCount(data.prediction.predictedHeadcount);
      if (Array.isArray(data.prediction.dishPrepPlans) && data.prediction.dishPrepPlans.length > 0) {
        setActualDishDrafts(
          data.prediction.dishPrepPlans.map((p: DishPrepPlan) => ({
            dishName: p.dishName,
            foodMadeKg: p.predictedFoodKg,
            kitchenSurplusKg: 2,
            shortageKg: 0,
            plateWasteKg: Number((p.predictedFoodKg * 0.07).toFixed(1)),
          }))
        );
      }
      void loadHealthAndAnalytics();
    } catch (err: unknown) {
      setForecastError(err instanceof Error ? err.message : "Network error generating forecast.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRetrainModel = async () => {
    setIsRetraining(true);
    setTrainMetricsBanner(null);
    setForecastError(null);
    try {
      const res = await fetch(`${API_BASE}/forecasts/retrain`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Retraining failed");
      }
      setTrainMetricsBanner(
        `Retrained ${data.modelBackend} on ${data.trainedSamples} historical meals (${data.dishCount} dishes) • CV MAE: ${data.cvMae} heads • CV RMSE: ${data.cvRmse} • CV MAPE: ${data.cvMapePct}%`
      );
      void loadHealthAndAnalytics();
    } catch (err: unknown) {
      setForecastError(err instanceof Error ? err.message : "Retraining failed.");
    } finally {
      setIsRetraining(false);
    }
  };

  const handleSubmitKitchenActuals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDate) return;
    setIsSubmittingActuals(true);
    setActualsSuccessMsg(null);
    try {
      const res = await fetch(`${API_BASE}/kitchen/entry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          scheduleDate: targetDate,
          mealType,
          actualHeadcount: actualGateCount,
          entries: actualDishDrafts,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to record kitchen actuals");
      }
      setActualsSuccessMsg(
        `Saved gate scan (${actualGateCount}) + ${actualDishDrafts.length} dish logs into History & refreshed Stage 5/6 analytics!`
      );
      if (json.analysis) {
        setEvalReport((prev) => ({
          ...(prev || { totalRecordsEvaluated: 0, recentForecasts: [] }),
          evaluatorSource: json.evaluatorSource,
          ...json.analysis,
        }));
      }
      void loadHealthAndAnalytics();
    } catch (err: unknown) {
      setForecastError(err instanceof Error ? err.message : "Failed to save kitchen actuals");
    } finally {
      setIsSubmittingActuals(false);
    }
  };

  const chartData = useMemo(() => {
    if (!evalReport) return [];
    if (chartView === "meal") return evalReport.byMealType;
    if (chartView === "hall") return evalReport.byHall;
    return evalReport.byDayType;
  }, [evalReport, chartView]);

  return (
    <div className={styles.forecastContainer}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div>
          <h1 className={styles.pageTitle}>ML Meal Demand Forecasting &amp; Food-Waste Analytics</h1>
          <p className={styles.pageSubtitle}>
            6-Stage closed-loop XGBoost forecasting pipeline connecting student attendance polls,
            live menu feedback, 90th-percentile safety margins, EWMA dish prep guidance, and MAPE
            waste alerts.
          </p>
        </div>

        <div className={styles.statusBadgesGroup}>
          <span className={mlHealth.online ? styles.mlBadgeOnline : styles.mlBadgeFallback}>
            {mlHealth.online
              ? `Python ML Service Online (${mlHealth.modelTrained ? "Model Trained" : "Ready"})`
              : "Python ML Offline (Local Fallback Active)"}
          </span>
          {evalReport?.storageSource && (
            <span className={styles.pillGray}>Store: {evalReport.storageSource}</span>
          )}
        </div>
      </div>

      {forecastError && <div className={styles.alertBannerRed}>{forecastError}</div>}
      {trainMetricsBanner && (
        <div
          style={{
            padding: "0.75rem 1rem",
            backgroundColor: "#ecfdf5",
            border: "1px solid #86efac",
            borderRadius: "10px",
            color: "#065f46",
            fontSize: "0.84rem",
            fontWeight: 650,
          }}
        >
          ✓ {trainMetricsBanner}
        </div>
      )}

      {/* PANEL 1: STAGE 1-4 FORECAST & KITCHEN PREP GENERATOR */}
      <section className={styles.panelCard} aria-label="Forecast and Kitchen Prep Generator">
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.panelTag}>STAGES 1 – 4 • INFERENCE &amp; DISH PREP PLAN</span>
            <h2 className={styles.panelTitle}>Generate Headcount Forecast &amp; Kitchen Prep Plan</h2>
          </div>

          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => void handleRetrainModel()}
              disabled={isRetraining}
              className={styles.btnDark}
            >
              {isRetraining ? "Training XGBoost..." : "⟳ Retrain ML Model"}
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateForecast()}
              disabled={isGenerating || !targetDate}
              className={styles.btnPrimary}
            >
              {isGenerating ? "Predicting..." : "⚡ Generate ML Forecast"}
            </button>
          </div>
        </div>

        <div className={styles.controlsGrid}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Dining Hall</label>
            <select
              value={hallId}
              onChange={(e) => setHallId(e.target.value)}
              className={styles.fieldSelect}
            >
              <option value="BH-01-M-1">BH-01-M-1 (Reg: 950)</option>
              <option value="BH-02-M-1">BH-02-M-1 (Reg: 880)</option>
              <option value="BH-03-M-1">BH-03-M-1 (Reg: 1050)</option>
              <option value="BH-04-M-1">BH-04-M-1 (Reg: 810)</option>
              <option value="BH-10-M-1">BH-10-M-1 (Reg: 1350)</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Target Date</label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className={styles.fieldInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Meal Type</label>
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value as any)}
              className={styles.fieldSelect}
            >
              <option value="BREAKFAST">BREAKFAST</option>
              <option value="LUNCH">LUNCH</option>
              <option value="SNACKS">SNACKS</option>
              <option value="DINNER">DINNER</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Day Type</label>
            <select
              value={dayType}
              onChange={(e) => setDayType(e.target.value)}
              className={styles.fieldSelect}
            >
              <option value="REGULAR">REGULAR</option>
              <option value="WEEKEND">WEEKEND</option>
              <option value="EXAM">EXAM</option>
              <option value="EVENT">EVENT</option>
              <option value="HOLIDAY">HOLIDAY</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Weather</label>
            <select
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
              className={styles.fieldSelect}
            >
              <option value="CLEAR">CLEAR</option>
              <option value="RAINY">RAINY</option>
              <option value="HOT">HOT</option>
              <option value="COLD">COLD</option>
            </select>
          </div>
        </div>

        {forecastData && (
          <>
            {forecastData.warning && (
              <div className={styles.warningBanner}>⚠ {forecastData.warning}</div>
            )}

            <div style={{ display: "flex", gap: "0.55rem", alignItems: "center", flexWrap: "wrap" }}>
              <span
                className={
                  forecastData.modelSource === "PYTHON_ML" ? styles.pillGreen : styles.pillAmber
                }
              >
                Source: {forecastData.modelSource} ({forecastData.modelBackend})
              </span>
              <span className={styles.pillGray}>
                Poll: Yes {forecastData.pollSummary.pollYesCount} • No{" "}
                {forecastData.pollSummary.pollNoCount} • No Resp{" "}
                {forecastData.pollSummary.noResponseCount}
              </span>
              <span className={styles.pillGray}>
                Learned Show-up Rate: {(forecastData.prediction.learnedShowUpRate * 100).toFixed(1)}%
              </span>
              <span className={styles.pillGray}>
                Menu Popularity Multiplier: {forecastData.prediction.menuPopularityMultiplier}x
              </span>
            </div>

            <div className={styles.metricsGrid}>
              <div className={styles.metricTile}>
                <span className={styles.metricLabel}>Poll Estimate (Stage 1)</span>
                <span className={styles.metricValue}>{forecastData.prediction.pollEstimate}</span>
                <span className={styles.metricSub}>
                  {forecastData.pollSummary.pollYesCount} YES ×{" "}
                  {forecastData.prediction.learnedShowUpRate}
                </span>
              </div>

              <div className={styles.metricTile}>
                <span className={styles.metricLabel}>Predicted Headcount (Base Stage 2)</span>
                <span className={styles.metricValue}>
                  {forecastData.prediction.predictedHeadcount}
                </span>
                <span className={styles.metricSub}>Saved before upper safety margin</span>
              </div>

              <div className={styles.metricTile}>
                <span className={styles.metricLabel}>Uncertainty Margin (90th %ile)</span>
                <span className={styles.metricValue}>
                  +{forecastData.prediction.uncertaintyMargin}
                </span>
                <span className={styles.metricSub}>
                  Base 90th: {forecastData.prediction.baseUncertaintyMargin90} × Stage 6 Adj:{" "}
                  {forecastData.prediction.closedLoopAdjustmentFactor}x
                </span>
              </div>

              <div className={`${styles.metricTile} ${styles.metricTileHighlight}`}>
                <span className={styles.metricLabel} style={{ color: "#c2410c" }}>
                  Headcount To Cook For
                </span>
                <span className={styles.metricValue} style={{ color: "#ea580c" }}>
                  {forecastData.prediction.headcountToCookFor}
                </span>
                <span className={styles.metricSub}>
                  Out of {forecastData.pollSummary.registeredStudents} registered
                </span>
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: "0.92rem", margin: "0 0 0.65rem 0", color: "#0f172a" }}>
                Per-Dish Kitchen Prep Plan (Stages 3 &amp; 4 EWMA Guidance)
              </h3>
              <div className={styles.tableWrapper}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Dish Name (From Menu)</th>
                      <th>EWMA kg / Head</th>
                      <th>Safety Buffer</th>
                      <th>Predicted Food To Prep</th>
                      <th>Avg Plate Waste</th>
                      <th>Rolling Taste Signal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecastData.prediction.dishPrepPlans.map((plan) => (
                      <tr key={plan.dishName}>
                        <td>
                          <strong>{plan.dishName}</strong>
                        </td>
                        <td>{plan.foodQuantityPerHeadKg.toFixed(4)} kg</td>
                        <td>{((plan.safetyBufferRatio - 1) * 100).toFixed(0)}%</td>
                        <td>
                          <strong style={{ color: "#ea580c", fontSize: "0.95rem" }}>
                            {plan.predictedFoodKg} kg
                          </strong>
                        </td>
                        <td>{plan.avgPlateWastePct.toFixed(1)}%</td>
                        <td>
                          <span
                            className={
                              plan.tasteSignal === "LIKED"
                                ? styles.pillGreen
                                : plan.tasteSignal === "DISLIKED"
                                ? styles.pillRed
                                : styles.pillGray
                            }
                          >
                            {plan.tasteSignal}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {/* PANEL 2: POST-MEAL GATE SCAN & KITCHEN ENTRY */}
      <section className={styles.panelCard} aria-label="Post-Meal Actuals Entry">
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.panelTag}>STAGE 5 &amp; 6 FEEDBACK CAPTURE</span>
            <h2 className={styles.panelTitle}>
              Log Post-Meal Gate Scan &amp; Kitchen Actuals ({hallId} • {mealType})
            </h2>
          </div>
          {actualsSuccessMsg && <span className={styles.pillGreen}>✓ {actualsSuccessMsg}</span>}
        </div>

        <form onSubmit={handleSubmitKitchenActuals} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}>
            <div className={styles.fieldGroup} style={{ minWidth: "240px" }}>
              <label className={styles.fieldLabel}>Actual Gate Scan Headcount (QR Scans)</label>
              <input
                type="number"
                min={1}
                value={actualGateCount}
                onChange={(e) => setActualGateCount(Number(e.target.value) || 0)}
                className={styles.fieldInput}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setActualDishDrafts((prev) => [
                  ...prev,
                  {
                    dishName: "New Dish Item",
                    foodMadeKg: 50,
                    kitchenSurplusKg: 2,
                    shortageKg: 0,
                    plateWasteKg: 4,
                  },
                ])
              }
              className={styles.btnDark}
            >
              + Add Dish Row
            </button>
          </div>

          <div className={styles.tableWrapper}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th>Dish Name</th>
                  <th>Food Made (kg)</th>
                  <th>Kitchen Surplus (kg)</th>
                  <th>Shortage (kg)</th>
                  <th>Plate Waste (kg)</th>
                  <th>Computed Served / Consumed</th>
                </tr>
              </thead>
              <tbody>
                {actualDishDrafts.map((row, idx) => {
                  const served = Math.max(0, row.foodMadeKg - row.kitchenSurplusKg);
                  const consumed = Math.max(0, served - row.plateWasteKg);
                  return (
                    <tr key={`${row.dishName}-${idx}`}>
                      <td>
                        <input
                          type="text"
                          value={row.dishName}
                          onChange={(e) =>
                            setActualDishDrafts((prev) =>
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
                            setActualDishDrafts((prev) =>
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
                            setActualDishDrafts((prev) =>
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
                          value={row.shortageKg}
                          onChange={(e) =>
                            setActualDishDrafts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, shortageKg: Number(e.target.value) || 0 } : r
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
                            setActualDishDrafts((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, plateWasteKg: Number(e.target.value) || 0 } : r
                              )
                            )
                          }
                          className={styles.fieldInput}
                        />
                      </td>
                      <td style={{ fontSize: "0.8rem", color: "#475569" }}>
                        Served: <strong>{served.toFixed(1)}kg</strong>
                        <br />
                        Consumed: <strong>{consumed.toFixed(1)}kg</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" disabled={isSubmittingActuals} className={styles.btnPrimary}>
              {isSubmittingActuals
                ? "Saving Actuals & Running Stage 6..."
                : "Save Actuals to History & Update Stage 5/6"}
            </button>
          </div>
        </form>
      </section>

      {/* PANEL 3: STAGE 5 FORECAST ACCURACY & MAPE ANALYTICS */}
      {evalReport && (
        <section className={styles.panelCard} aria-label="Forecast Accuracy MAPE Analytics">
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.panelTag}>STAGE 5 • PREDICTED (BEFORE MARGIN) VS ACTUAL SCANS</span>
              <h2 className={styles.panelTitle}>Forecast Accuracy (MAPE) &amp; Worst 5 Meals Audit</h2>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <span className={styles.pillGray}>
                Evaluator: {evalReport.evaluatorSource} ({evalReport.totalRecordsEvaluated} meals)
              </span>
              <div className={styles.tabGroup}>
                <button
                  type="button"
                  onClick={() => setChartView("meal")}
                  className={`${styles.tabBtn} ${chartView === "meal" ? styles.tabBtnActive : ""}`}
                >
                  Meal Type
                </button>
                <button
                  type="button"
                  onClick={() => setChartView("hall")}
                  className={`${styles.tabBtn} ${chartView === "hall" ? styles.tabBtnActive : ""}`}
                >
                  Dining Hall
                </button>
                <button
                  type="button"
                  onClick={() => setChartView("dayType")}
                  className={`${styles.tabBtn} ${chartView === "dayType" ? styles.tabBtnActive : ""}`}
                >
                  Day Type
                </button>
              </div>
            </div>
          </div>

          <div className={styles.metricsGrid}>
            <div className={`${styles.metricTile} ${styles.metricTileHighlight}`}>
              <span className={styles.metricLabel}>Overall Historical MAPE</span>
              <span className={styles.metricValue}>{evalReport.overallMapePct}%</span>
              <span className={styles.metricSub}>Base prediction vs Gate Scan</span>
            </div>
            <div className={styles.metricTile}>
              <span className={styles.metricLabel}>Over-Count Bias (Pred &gt; Act)</span>
              <span className={styles.metricValue}>{evalReport.overPredictedPct}%</span>
              <span className={styles.metricSub}>Meals over-predicted</span>
            </div>
            <div className={styles.metricTile}>
              <span className={styles.metricLabel}>Under-Count Bias (Act &gt; Pred)</span>
              <span className={styles.metricValue}>{evalReport.underPredictedPct}%</span>
              <span className={styles.metricSub}>Meals under-predicted</span>
            </div>
            <div className={styles.metricTile}>
              <span className={styles.metricLabel}>Mean Signed Error</span>
              <span className={styles.metricValue}>
                {evalReport.meanSignedError > 0 ? `+${evalReport.meanSignedError}` : evalReport.meanSignedError}
              </span>
              <span className={styles.metricSub}>Average (Actual − Predicted) heads</span>
            </div>
          </div>

          <div className={styles.twoColGrid}>
            {/* Recharts Bar Chart */}
            <div style={{ minHeight: "280px", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "1rem" }}>
              <h3 style={{ fontSize: "0.9rem", margin: "0 0 0.75rem 0", color: "#0f172a" }}>
                MAPE (%) Breakdown
              </h3>
              <div style={{ width: "100%", height: "235px" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="group" tick={{ fontSize: 11 }} />
                    <YAxis unit="%" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="mapePct" name="MAPE %" fill="#f36f21" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Worst 5 Meals Table */}
            <div>
              <h3 style={{ fontSize: "0.9rem", margin: "0 0 0.65rem 0", color: "#0f172a" }}>
                Worst 5 Meals (Highest % Forecast Error)
              </h3>
              <div className={styles.tableWrapper}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Date / Hall</th>
                      <th>Meal</th>
                      <th>Pred → Act</th>
                      <th>% Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evalReport.worst5Meals.map((w, i) => (
                      <tr key={`${w.scheduleDate}-${w.hallId}-${w.mealType}-${i}`}>
                        <td>
                          <strong>{w.scheduleDate}</strong>
                          <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
                            {w.hallId} ({w.dayType})
                          </div>
                        </td>
                        <td>{w.mealType}</td>
                        <td>
                          {w.predictedHeadcount} → <strong>{w.actualGateScanHeadcount}</strong>
                          <div style={{ fontSize: "0.73rem", color: w.forecastError > 0 ? "#b91c1c" : "#b45309" }}>
                            Δ {w.forecastError > 0 ? `+${w.forecastError}` : w.forecastError}
                          </div>
                        </td>
                        <td>
                          <span className={styles.pillRed}>{w.absPctError}%</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PANEL 4: STAGE 6 WASTE ANALYSIS, PORTION CHECK & TASTE SIGNALS */}
      {evalReport && (
        <section className={styles.panelCard} aria-label="Waste Analysis and Taste Signals">
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.panelTag}>STAGE 6 • CLOSED-LOOP FEEDBACK SIGNALS</span>
              <h2 className={styles.panelTitle}>
                Per-Dish Waste Analysis, Portion Check &amp; Rolling Taste Signals
              </h2>
            </div>
          </div>

          {evalReport.alerts.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {evalReport.alerts.slice(0, 6).map((alert, idx) => (
                <div key={idx} className={styles.alertBannerRed}>
                  ⚠ {alert}
                </div>
              ))}
            </div>
          )}

          <div>
            <h3 style={{ fontSize: "0.9rem", margin: "0 0 0.65rem 0", color: "#0f172a" }}>
              Rolling 5–6 Meal Dish Taste Signals (Feeds Back Into Stage 2)
            </h3>
            <div className={styles.tasteGrid}>
              {evalReport.tasteSignals.map((ts) => (
                <div key={ts.dishName} className={styles.tasteChipCard}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "0.84rem", color: "#0f172a" }}>
                      {ts.dishName}
                    </div>
                    <div style={{ fontSize: "0.73rem", color: "#64748b" }}>
                      Waste: {ts.rollingPlateWastePct}% ({ts.mealsEvaluated} meals)
                    </div>
                  </div>
                  <span
                    className={
                      ts.tasteSignal === "LIKED"
                        ? styles.pillGreen
                        : ts.tasteSignal === "DISLIKED"
                        ? styles.pillRed
                        : styles.pillGray
                    }
                  >
                    {ts.tasteSignal}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: "0.9rem", margin: "0 0 0.65rem 0", color: "#0f172a" }}>
              Recent Dish Waste &amp; Portion Checks
            </h3>
            <div className={styles.tableWrapper}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Dish / Date</th>
                    <th>Made / Served / Consumed</th>
                    <th>Excess or Shortage</th>
                    <th>Portion Check (vs EWMA Norm)</th>
                  </tr>
                </thead>
                <tbody>
                  {evalReport.recentWasteEntries.slice(0, 12).map((row, idx) => (
                    <tr key={`${row.scheduleDate}-${row.dishName}-${idx}`}>
                      <td>
                        <strong>{row.dishName}</strong>
                        <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
                          {row.scheduleDate} • {row.hallId} • {row.mealType}
                        </div>
                      </td>
                      <td style={{ fontSize: "0.81rem" }}>
                        Made: <strong>{row.foodMadeKg}</strong> | Served:{" "}
                        <strong>{row.foodServedKg}</strong> | Consumed:{" "}
                        <strong>{row.foodConsumedKg} kg</strong>
                      </td>
                      <td>
                        <span
                          className={
                            row.excessOrShortageStatus === "EXCESS"
                              ? styles.pillAmber
                              : row.excessOrShortageStatus === "SHORTAGE"
                              ? styles.pillRed
                              : styles.pillGreen
                          }
                        >
                          {row.excessOrShortageStatus} (
                          {row.excessOrShortageKg > 0
                            ? `+${row.excessOrShortageKg}`
                            : row.excessOrShortageKg}{" "}
                          kg)
                        </span>
                      </td>
                      <td>
                        <span
                          className={
                            row.portionStatus === "NORMAL" ? styles.pillGray : styles.pillAmber
                          }
                        >
                          {row.portionStatus} ({row.portionDeviationPct > 0 ? "+" : ""}
                          {row.portionDeviationPct}%)
                        </span>
                        <div style={{ fontSize: "0.72rem", color: "#64748b", marginTop: "0.2rem" }}>
                          {row.servedPerHeadKg} vs norm {row.normPerHeadKg} kg/head
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
