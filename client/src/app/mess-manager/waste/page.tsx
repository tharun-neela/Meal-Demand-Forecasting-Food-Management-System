"use client";

import React, { useState, useEffect, useMemo } from "react";
import styles from "./managerWaste.module.css";
import {
  FoodWasteLog,
  AiBoardSummary,
  getStoredWaste,
  saveStoredWaste,
  saveStoredAiBoardSummary,
  fetchWasteLogsFromDb,
  saveWasteLogToDb,
  saveWasteBoardToDb,
} from "./wasteData";
import { MealService, getEffectiveMenuForDate } from "../../student/menu/menuData";
import { fetchAndSyncMenusFromServer } from "../../student/menu/menuSyncHelper";

type MealSession = FoodWasteLog["mealSession"];
type FoodUnit = "kg" | "g" | "pieces" | "plates" | "loaves" | "liters";

interface FormFoodLine {
  id: string;
  item: string;
  quantity: string;
  unit: FoodUnit;
  unitManuallySet?: boolean;
}

interface MenuConnectionTip {
  surplusItem: string;
  targetMenuDish: string;
  targetMealSlot: string;
  recommendation: string;
}

interface SurplusTipItem {
  title: string;
  menuMatchLabel: string;
  whatToAdd: string[];
  howToMake: string[];
  foodSafety: string;
}

interface WasteAnalysisResult {
  peopleFedMin: number;
  peopleFedMax: number;
  peopleFedTypical: number;
  portionInsight: string;
  boardNotice: string;
  surplusPeopleNote: string;
  hasSurplus: boolean;
  menuConnections: MenuConnectionTip[];
  surplusTips: SurplusTipItem[];
  dailyAppeal: string;
  mealSession: MealSession;
  wastedSummary: string;
  surplusSummary: string;
  savedToDb: boolean;
}

const MEAL_OPTIONS: MealSession[] = ["Breakfast", "Lunch", "Snacks", "Dinner"];

const UNIT_OPTIONS: { value: FoodUnit; label: string }[] = [
  { value: "kg", label: "kg" },
  { value: "g", label: "grams (g)" },
  { value: "pieces", label: "pieces / slices" },
  { value: "plates", label: "plates" },
  { value: "loaves", label: "loaves / packs" },
  { value: "liters", label: "liters" },
];

function createEmptyLine(prefix: string): FormFoodLine {
  return {
    id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    item: "",
    quantity: "",
    unit: "kg",
    unitManuallySet: false,
  };
}

function suggestUnitForItem(dishName: string): FoodUnit {
  const lower = dishName.toLowerCase();
  if (!lower.trim()) return "kg";

  if (/\b(milk|tea|coffee|chai|lassi|buttermilk|juice|soup)\b/.test(lower)) {
    return "liters";
  }

  // Combo/gravy/bulk items weighed in kg take priority if paired with liquid/curry
  if (/\b(sambhar|sambar|dal|rice|pulao|biryani|sabzi|curry|gravy|chutney|curd|raita|poha|upma|khichdi|halwa|chole|rajma|chana)\b/.test(lower)) {
    return "kg";
  }

  if (
    /\b(paratha|prantha|roti|rotis|chapati|chapatis|poori|puri|bhatura|kulcha|naan|bread|sandwich|samosa|kachori|cutlet|pakoda|pakora|bonda|vada|idli|dosa|uttapam|egg|banana|tikki|gulab jamun|jalebi|bun|pav)\b/.test(
      lower
    )
  ) {
    return "pieces";
  }

  return "kg";
}

function detectDefaultMeal(): MealSession {
  const hour = new Date().getHours();
  if (hour < 11) return "Breakfast";
  if (hour < 16) return "Lunch";
  if (hour < 19) return "Snacks";
  return "Dinner";
}

function getMealDishesList(meal: MealService): string[] {
  const list: string[] = [];
  for (const sec of meal.sections) {
    for (const item of sec.items) {
      const clean = item.trim();
      if (clean && !list.includes(clean)) list.push(clean);
    }
  }
  return list;
}

function buildUpcomingMenuContext(
  baseDateStr: string,
  currentMeal: MealSession,
  hallId: string
) {
  const today = new Date();
  const [y, m, d] = baseDateStr.split("-").map(Number);
  const startDate =
    !isNaN(y) && !isNaN(m) && !isNaN(d)
      ? new Date(y, m - 1, d)
      : new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const mealOrder: MealService["id"][] = ["breakfast", "lunch", "snacks", "dinner"];
  const startIdx = mealOrder.indexOf(currentMeal.toLowerCase() as MealService["id"]);

  const slots: { slot: string; dishes: string[] }[] = [];

  for (let offset = 0; offset <= 1; offset++) {
    const target = new Date(startDate);
    target.setDate(startDate.getDate() + offset);
    const info = getEffectiveMenuForDate(target, today, hallId);
    const dayPrefix = offset === 0 ? "Today" : "Tomorrow";

    for (let i = 0; i < mealOrder.length; i++) {
      if (offset === 0 && i <= startIdx) continue;
      const mealId = mealOrder[i];
      const mealObj = info.dayMenu.meals[mealId];
      const dishes = getMealDishesList(mealObj);
      if (dishes.length > 0) {
        slots.push({
          slot: `${dayPrefix} ${mealObj.name}`,
          dishes,
        });
      }
    }
  }

  return slots;
}

export default function MessManagerFoodWastePage() {
  const [managerHallId, setManagerHallId] = useState("BH-01-M-1");
  const [managerName, setManagerName] = useState("Mess Manager");

  // Form fields
  const [formDate, setFormDate] = useState("");
  const [mealSession, setMealSession] = useState<MealSession>("Lunch");
  const [wastedLines, setWastedLines] = useState<FormFoodLine[]>([
    { id: "w-init", item: "", quantity: "", unit: "kg", unitManuallySet: false },
  ]);
  const [surplusLines, setSurplusLines] = useState<FormFoodLine[]>([
    { id: "s-init", item: "", quantity: "", unit: "kg", unitManuallySet: false },
  ]);
  const [notes, setNotes] = useState<string>("");
  const [menuSyncTick, setMenuSyncTick] = useState(0);

  // Submission & AI Result
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<WasteAnalysisResult | null>(null);
  const [copiedBoard, setCopiedBoard] = useState(false);

  useEffect(() => {
    let active = true;

    const init = async () => {
      await Promise.resolve();
      if (!active) return;

      const todayIso = new Date().toISOString().split("T")[0];
      setFormDate(todayIso);
      setMealSession(detectDefaultMeal());

      try {
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        const storedName = localStorage.getItem("lpu_user_name");
        if (storedHall) setManagerHallId(storedHall);
        if (storedName) setManagerName(storedName);
      } catch {
        // ignore storage restrictions
      }

      await fetchAndSyncMenusFromServer();
      if (active) setMenuSyncTick((n) => n + 1);
    };

    void init();
    return () => {
      active = false;
    };
  }, []);

  const currentMealDishes = useMemo(() => {
    void menuSyncTick;
    if (!formDate) return [];
    const today = new Date();
    const [y, m, d] = formDate.split("-").map(Number);
    const target =
      !isNaN(y) && !isNaN(m) && !isNaN(d)
        ? new Date(y, m - 1, d)
        : new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const info = getEffectiveMenuForDate(target, today, managerHallId);
    const key = mealSession.toLowerCase() as MealService["id"];
    return getMealDishesList(info.dayMenu.meals[key]);
  }, [formDate, mealSession, managerHallId, menuSyncTick]);

  const updateLine = (
    setter: React.Dispatch<React.SetStateAction<FormFoodLine[]>>,
    id: string,
    patch: Partial<FormFoodLine>
  ) => {
    setter((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        if (patch.item !== undefined && !row.unitManuallySet && !patch.unitManuallySet) {
          next.unit = suggestUnitForItem(patch.item);
        }
        return next;
      })
    );
  };

  const toggleMenuChip = (
    setter: React.Dispatch<React.SetStateAction<FormFoodLine[]>>,
    prefix: string,
    dish: string
  ) => {
    setter((prev) => {
      const existing = prev.find(
        (r) => r.item.trim().toLowerCase() === dish.toLowerCase()
      );
      if (existing) {
        if (prev.length === 1) {
          return [{ ...existing, item: "", quantity: "", unit: "kg", unitManuallySet: false }];
        }
        return prev.filter((r) => r.id !== existing.id);
      }

      const emptySlot = prev.find((r) => !r.item.trim() && !r.quantity.trim());
      const smartUnit = suggestUnitForItem(dish);
      if (emptySlot) {
        return prev.map((r) =>
          r.id === emptySlot.id
            ? { ...r, item: dish, unit: smartUnit, unitManuallySet: false }
            : r
        );
      }
      return [
        ...prev,
        {
          id: `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          item: dish,
          quantity: "",
          unit: smartUnit,
          unitManuallySet: false,
        },
      ];
    });
  };

  const isChipSelected = (lines: FormFoodLine[], dish: string) =>
    lines.some((r) => r.item.trim().toLowerCase() === dish.toLowerCase());

  const handleClear = () => {
    setWastedLines([createEmptyLine("w")]);
    setSurplusLines([createEmptyLine("s")]);
    setNotes("");
    setFormError(null);
    setAnalysisResult(null);
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const activeWaste = wastedLines.filter(
      (r) => r.item.trim().length > 0 || Number(r.quantity) > 0
    );
    const activeSurplus = surplusLines.filter(
      (r) => r.item.trim().length > 0 || Number(r.quantity) > 0
    );

    if (activeWaste.length === 0 && activeSurplus.length === 0) {
      setFormError("Please enter at least one wasted or surplus/excess food item.");
      return;
    }

    const missingQty = [...activeWaste, ...activeSurplus].find(
      (r) => r.item.trim().length > 0 && !(Number(r.quantity) > 0)
    );
    if (missingQty) {
      setFormError(`Please enter a quantity for "${missingQty.item}".`);
      return;
    }

    const formattedWastePayload = activeWaste.map((r) => ({
      item: r.item.trim() || `${mealSession} Food`,
      quantity: Math.max(0, Number(r.quantity) || 0),
      unit: r.unit,
    }));

    const formattedSurplusPayload = activeSurplus.map((r) => ({
      item: r.item.trim() || `${mealSession} Surplus`,
      quantity: Math.max(0, Number(r.quantity) || 0),
      unit: r.unit,
    }));

    setFormError(null);
    setIsAnalyzing(true);

    try {
      const targetDateStr = formDate || new Date().toISOString().split("T")[0];
      const upcomingMenuContext = buildUpcomingMenuContext(
        targetDateStr,
        mealSession,
        managerHallId
      );

      const res = await fetch("/api/waste-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze_wastage_and_surplus",
          hallId: managerHallId,
          date: targetDateStr,
          mealSession,
          wastedEntries: formattedWastePayload,
          surplusEntries: formattedSurplusPayload,
          upcomingMenuContext,
          additionalNotes: notes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Unable to analyze food details right now.");
      }

      const estWasteKg = Number(data.estimatedWastedKg ?? 0);
      const estExtraKg = Number(data.estimatedExtraKg ?? 0);
      const wastedSummaryText = String(data.wastedSummaryText || "");
      const surplusSummaryText = String(data.surplusSummaryText || "");

      const record: Partial<FoodWasteLog> = {
        id: `FW-${Date.now().toString().slice(-6)}`,
        date: targetDateStr,
        mealSession,
        dishName: wastedSummaryText || surplusSummaryText || `${mealSession} Meal`,
        wastedKg: estWasteKg,
        extraKg: estExtraKg,
        category:
          formattedSurplusPayload.length > 0 && formattedWastePayload.length === 0
            ? "Kitchen Surplus / Extra Cooked"
            : "Plate Waste",
        peopleFed: Number(data.peopleFedTypical ?? data.peopleFedMin ?? 0),
        aiCalculationReason: `Approx. ${data.peopleFedMin}–${data.peopleFedMax} people | ${data.portionInsight || ""}`,
        aiBoardNotice: String(data.boardNotice || ""),
        recordedBy: `${managerName} (Mess Manager)`,
        hallId: managerHallId,
        notes: [
          surplusSummaryText ? `Surplus: ${surplusSummaryText}` : "",
          notes.trim(),
        ]
          .filter(Boolean)
          .join(" | "),
        repurposedDish:
          Array.isArray(data.surplusTips) && data.surplusTips[0]?.title
            ? String(data.surplusTips[0].title)
            : undefined,
        repurposeStatus: "Pending",
        createdAt: new Date().toISOString(),
      };

      let savedToDb = false;
      try {
        const saved = await saveWasteLogToDb(record);
        const latestLogs = await fetchWasteLogsFromDb(managerHallId);
        saveStoredWaste(latestLogs.length > 0 ? latestLogs : [saved, ...getStoredWaste()]);

        const boardSummary: AiBoardSummary = {
          date: targetDateStr,
          hallId: managerHallId,
          totalWasteKg: estWasteKg,
          peopleFed: Number(data.peopleFedTypical ?? data.peopleFedMin ?? 0),
          calculationBreakdown: String(data.portionInsight || ""),
          boardDisplayText: String(data.boardNotice || ""),
          studentAppeal: String(data.dailyAppeal || ""),
          dailySlogan: "",
          model: "AI Meal Estimator",
          generatedAt: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };
        saveStoredAiBoardSummary(boardSummary);
        await saveWasteBoardToDb(managerHallId, boardSummary);
        savedToDb = true;
      } catch {
        // Keep UI result usable even if Express backend is restarting
      }

      setAnalysisResult({
        peopleFedMin: Number(data.peopleFedMin ?? 0),
        peopleFedMax: Number(data.peopleFedMax ?? 0),
        peopleFedTypical: Number(data.peopleFedTypical ?? 0),
        portionInsight: String(data.portionInsight || ""),
        boardNotice: String(data.boardNotice || ""),
        surplusPeopleNote: String(data.surplusPeopleNote || ""),
        hasSurplus: Boolean(data.hasSurplus),
        menuConnections: Array.isArray(data.menuConnections) ? data.menuConnections : [],
        surplusTips: Array.isArray(data.surplusTips) ? data.surplusTips : [],
        dailyAppeal: String(data.dailyAppeal || ""),
        mealSession,
        wastedSummary: wastedSummaryText,
        surplusSummary: surplusSummaryText,
        savedToDb,
      });
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Failed to analyze food wastage details."
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyBoardNotice = () => {
    if (!analysisResult?.boardNotice) return;
    navigator.clipboard.writeText(analysisResult.boardNotice);
    setCopiedBoard(true);
    setTimeout(() => setCopiedBoard(false), 2000);
  };

  const peopleRangeText = analysisResult
    ? analysisResult.peopleFedMin === analysisResult.peopleFedMax
      ? `${analysisResult.peopleFedMin} People`
      : `${analysisResult.peopleFedMin} – ${analysisResult.peopleFedMax} People`
    : "";

  const hasAnyInput =
    wastedLines.some((r) => r.item.trim() || r.quantity.trim()) ||
    surplusLines.some((r) => r.item.trim() || r.quantity.trim()) ||
    Boolean(notes.trim()) ||
    Boolean(analysisResult);

  return (
    <div className={styles.wasteContainer}>
      <form onSubmit={handleAnalyzeSubmit} className={styles.formCard}>
        {/* Date & Meal Type */}
        <div className={styles.topMetaRow}>
          <div className={styles.fieldGroup}>
            <label htmlFor="waste-date" className={styles.fieldLabel}>
              Date
            </label>
            <input
              id="waste-date"
              type="date"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              className={styles.textInput}
            />
          </div>

          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>Meal Type *</span>
            <div className={styles.mealPillsRow} role="group" aria-label="Meal Type">
              {MEAL_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setMealSession(option)}
                  className={`${styles.mealPillBtn} ${
                    mealSession === option ? styles.mealPillActive : ""
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Food Wasted Details */}
        <div className={styles.sectionBox}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Food Wasted</h2>
            <span className={styles.sectionTag}>Supports kg, grams, pieces, plates &amp; liters</span>
          </div>

          <div className={styles.itemRowsList}>
            {wastedLines.map((row, idx) => (
              <div key={row.id} className={styles.itemEntryRow}>
                <input
                  type="text"
                  aria-label={`Wasted dish ${idx + 1}`}
                  placeholder="Dish name (e.g. Idli-Sambhar or Tandoori Roti)"
                  value={row.item}
                  onChange={(e) =>
                    updateLine(setWastedLines, row.id, { item: e.target.value })
                  }
                  className={styles.textInput}
                />
                <input
                  type="number"
                  aria-label={`Wasted quantity ${idx + 1}`}
                  min="0"
                  step="any"
                  placeholder="Qty"
                  value={row.quantity}
                  onChange={(e) =>
                    updateLine(setWastedLines, row.id, { quantity: e.target.value })
                  }
                  className={styles.numberInput}
                />
                <select
                  aria-label={`Wasted unit ${idx + 1}`}
                  value={row.unit}
                  onChange={(e) =>
                    updateLine(setWastedLines, row.id, {
                      unit: e.target.value as FoodUnit,
                      unitManuallySet: true,
                    })
                  }
                  className={styles.unitSelect}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setWastedLines((prev) =>
                      prev.length > 1
                        ? prev.filter((r) => r.id !== row.id)
                        : [{ ...row, item: "", quantity: "", unit: "kg", unitManuallySet: false }]
                    )
                  }
                  className={styles.removeRowBtn}
                  title="Remove item"
                  aria-label="Remove item"
                >
                  &times;
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setWastedLines((prev) => [...prev, createEmptyLine("w")])}
              className={styles.addRowBtn}
            >
              + Add Another Wasted Item
            </button>
          </div>

          {currentMealDishes.length > 0 && (
            <div className={styles.chipsWrap}>
              <span className={styles.chipsLabel}>{mealSession} Menu:</span>
              {currentMealDishes.map((dish) => (
                <button
                  key={`waste-${dish}`}
                  type="button"
                  onClick={() => toggleMenuChip(setWastedLines, "w", dish)}
                  className={`${styles.dishChip} ${
                    isChipSelected(wastedLines, dish) ? styles.dishChipSelected : ""
                  }`}
                >
                  {dish}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Food Surplus / Excess / Extra */}
        <div className={styles.sectionSurplusBox}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Food Surplus / Excess / Extra Prepared</h2>
            <span className={`${styles.sectionTag} ${styles.sectionTagGreen}`}>
              AI matches with upcoming menu items
            </span>
          </div>

          <div className={styles.itemRowsList}>
            {surplusLines.map((row, idx) => (
              <div key={row.id} className={styles.itemEntryRow}>
                <input
                  type="text"
                  aria-label={`Surplus dish ${idx + 1}`}
                  placeholder="Excess item (e.g. Missi Prantha, Bread, Plain Rice)"
                  value={row.item}
                  onChange={(e) =>
                    updateLine(setSurplusLines, row.id, { item: e.target.value })
                  }
                  className={styles.textInput}
                />
                <input
                  type="number"
                  aria-label={`Surplus quantity ${idx + 1}`}
                  min="0"
                  step="any"
                  placeholder="Qty"
                  value={row.quantity}
                  onChange={(e) =>
                    updateLine(setSurplusLines, row.id, { quantity: e.target.value })
                  }
                  className={styles.numberInput}
                />
                <select
                  aria-label={`Surplus unit ${idx + 1}`}
                  value={row.unit}
                  onChange={(e) =>
                    updateLine(setSurplusLines, row.id, {
                      unit: e.target.value as FoodUnit,
                      unitManuallySet: true,
                    })
                  }
                  className={styles.unitSelect}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setSurplusLines((prev) =>
                      prev.length > 1
                        ? prev.filter((r) => r.id !== row.id)
                        : [{ ...row, item: "", quantity: "", unit: "kg", unitManuallySet: false }]
                    )
                  }
                  className={styles.removeRowBtn}
                  title="Remove item"
                  aria-label="Remove item"
                >
                  &times;
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => setSurplusLines((prev) => [...prev, createEmptyLine("s")])}
              className={styles.addRowBtn}
            >
              + Add Another Excess Item
            </button>
          </div>

          {currentMealDishes.length > 0 && (
            <div className={styles.chipsWrap}>
              <span className={styles.chipsLabel}>Quick add surplus:</span>
              {currentMealDishes.map((dish) => (
                <button
                  key={`extra-${dish}`}
                  type="button"
                  onClick={() => toggleMenuChip(setSurplusLines, "s", dish)}
                  className={`${styles.dishChip} ${
                    isChipSelected(surplusLines, dish) ? styles.dishChipGreenSelected : ""
                  }`}
                >
                  {dish}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Optional Notes */}
        <div className={styles.fieldGroup}>
          <label htmlFor="waste-notes" className={styles.fieldLabel}>
            Kitchen Notes <span className={styles.fieldHint}>(Optional)</span>
          </label>
          <input
            id="waste-notes"
            type="text"
            placeholder="e.g. Rainy morning reduced turnout; extra parathas kept covered in kitchen"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={styles.textInput}
          />
        </div>

        {formError && <div className={styles.errorBanner}>{formError}</div>}

        <div className={styles.formActions}>
          {hasAnyInput && (
            <button
              type="button"
              onClick={handleClear}
              disabled={isAnalyzing}
              className={styles.btnClear}
            >
              Clear
            </button>
          )}

          <button type="submit" disabled={isAnalyzing} className={styles.btnSubmit}>
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            {isAnalyzing ? "Analyzing Meal & Menu Tips..." : "Analyze with AI"}
          </button>
        </div>
      </form>

      {/* AI Results */}
      {analysisResult && (
        <div className={styles.resultsStack}>
          {/* People-Fed Board Estimate */}
          <div className={styles.impactCard}>
            <div className={styles.impactTopRow}>
              <div>
                <div className={styles.impactEyebrow}>
                  {analysisResult.wastedSummary
                    ? "Estimated People Who Could Eat Wasted Food"
                    : "Estimated People Surplus Food Can Serve"}
                </div>
                <div className={styles.impactRangeValue}>Approx. {peopleRangeText}</div>
              </div>

              <div className={styles.impactSubBadgeRow}>
                <span className={styles.darkPill}>{analysisResult.mealSession}</span>
                {analysisResult.wastedSummary && (
                  <span className={styles.darkPill}>
                    Wasted: {analysisResult.wastedSummary}
                  </span>
                )}
                {analysisResult.surplusSummary && (
                  <span className={styles.darkPill}>
                    Surplus: {analysisResult.surplusSummary}
                  </span>
                )}
              </div>
            </div>

            <div className={styles.boardNoticeBox}>
              <div>
                <div className={styles.boardNoticeLabel}>For Dining Hall Notice Board</div>
                <div className={styles.boardNoticeText}>{analysisResult.boardNotice}</div>
              </div>
              <button
                type="button"
                onClick={handleCopyBoardNotice}
                className={styles.btnCopyBoard}
              >
                {copiedBoard ? "Copied!" : "Copy Notice"}
              </button>
            </div>

            {analysisResult.portionInsight && (
              <p className={styles.portionReasonText}>{analysisResult.portionInsight}</p>
            )}

            {analysisResult.surplusPeopleNote && (
              <div className={styles.surplusExtraNote}>{analysisResult.surplusPeopleNote}</div>
            )}
          </div>

          {/* Surplus / Excess Repurposing Tips */}
          {analysisResult.hasSurplus &&
            (analysisResult.menuConnections.length > 0 ||
              analysisResult.surplusTips.length > 0) && (
              <div className={styles.tipsCard}>
                <div className={styles.tipsHeaderRow}>
                  <h2 className={styles.tipsTitle}>
                    AI Kitchen Tips for Excess / Surplus Food
                  </h2>
                  <span className={styles.tipsBadge}>Menu-Matched Reuse Plan</span>
                </div>

                {analysisResult.menuConnections.length > 0 && (
                  <div className={styles.menuMatchesGrid}>
                    {analysisResult.menuConnections.map((conn, idx) => (
                      <div key={`conn-${idx}`} className={styles.menuMatchBanner}>
                        <div className={styles.menuMatchHeading}>
                          Use Surplus {conn.surplusItem} in {conn.targetMenuDish} (
                          {conn.targetMealSlot})
                        </div>
                        <div className={styles.menuMatchBody}>{conn.recommendation}</div>
                      </div>
                    ))}
                  </div>
                )}

                {analysisResult.surplusTips.length > 0 && (
                  <div className={styles.tipsList}>
                    {analysisResult.surplusTips.map((tip, idx) => (
                      <div key={`tip-${idx}`} className={styles.tipItemCard}>
                        <div className={styles.tipItemHeader}>
                          <h3 className={styles.tipItemTitle}>{tip.title}</h3>
                          {tip.menuMatchLabel && (
                            <span className={styles.tipMenuTag}>{tip.menuMatchLabel}</span>
                          )}
                        </div>

                        {tip.whatToAdd.length > 0 && (
                          <div className={styles.tipSubRow}>
                            <strong>Add Ingredients:</strong> {tip.whatToAdd.join(" • ")}
                          </div>
                        )}

                        {tip.howToMake.length > 0 && (
                          <ol className={styles.tipStepsList}>
                            {tip.howToMake.map((step, sIdx) => (
                              <li key={`step-${idx}-${sIdx}`}>{step}</li>
                            ))}
                          </ol>
                        )}

                        {tip.foodSafety && (
                          <div className={styles.tipSafetyLine}>
                            <strong>Food Safety:</strong> {tip.foodSafety}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          {analysisResult.savedToDb && (
            <div className={styles.syncNote}>
              Saved to database for {managerHallId}.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
