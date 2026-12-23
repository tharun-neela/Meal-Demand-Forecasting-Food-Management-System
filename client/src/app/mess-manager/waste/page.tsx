"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "../forecast/managerForecast.module.css";
import { getEffectiveMenuForDate, MealService } from "../../student/menu/menuData";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import {
  detectDishUnit,
  MeasureUnit,
  normalizeMeasureUnit,
  UNIT_OPTIONS,
} from "@/lib/dishUnits";

interface WastageEntryRow {
  dishName: string;
  unit: MeasureUnit;
  preparedQty: string;
  surplusQty: string;
  shortageQty: string;
}

interface ExcessReuseTip {
  dishName: string;
  surplusDisplay: string;
  suggestedDish: string;
  howToUse: string;
  bestFor: "Next Meal" | "Staff Meal" | "Future Menu";
  storageTip: string;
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

function numOrEmpty(val: unknown): string {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return "";
  return String(num);
}

const MEAL_LABELS: Record<MealSlot, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  SNACKS: "Snacks",
  DINNER: "Dinner",
};

export default function MessManagerFoodWastePage() {
  const [hallOptions, setHallOptions] = useState<HallOption[]>([]);
  const [hallId, setHallId] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [mealType, setMealType] = useState<MealSlot>("LUNCH");

  // Typeable string inputs so users can clear/type freely without stuck 0 or click steppers
  const [studentsAte, setStudentsAte] = useState<string>("");
  const [totalPlateWasteKg, setTotalPlateWasteKg] = useState<string>("");
  const [wastageRows, setWastageRows] = useState<WastageEntryRow[]>([]);
  const [reuseTips, setReuseTips] = useState<ExcessReuseTip[]>([]);
  const [isLoadingTips, setIsLoadingTips] = useState(false);
  const [hasSavedWastage, setHasSavedWastage] = useState(false);
  const [isSavingWastage, setIsSavingWastage] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const menuDishes = useMemo(
    () => extractMenuDishes(targetDate, mealType),
    [targetDate, mealType]
  );

  const loadSavedKitchenEntry = useCallback(
    async (hall: string, date: string, meal: MealSlot, fallbackDishes: string[]) => {
      if (!date) return;
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/kitchen/entry?hallId=${encodeURIComponent(hall)}&scheduleDate=${encodeURIComponent(date)}&mealType=${encodeURIComponent(meal)}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setStudentsAte(numOrEmpty(json.data.actualHeadcount));
          setTotalPlateWasteKg(numOrEmpty(json.data.totalPlateWasteKg));
          setReuseTips(Array.isArray(json.data.reuseTips) ? json.data.reuseTips : []);

          if (json.data.hasSavedEntries && Array.isArray(json.data.entries) && json.data.entries.length > 0) {
            setHasSavedWastage(true);
            setWastageRows(
              json.data.entries.map(
                (entry: {
                  dishName?: string;
                  unit?: string;
                  preparedQty?: number;
                  surplusQty?: number;
                  shortageQty?: number;
                  foodMadeKg?: number;
                  kitchenSurplusKg?: number;
                  shortageKg?: number;
                }) => {
                  const name = String(entry.dishName || "");
                  const unit = entry.unit
                    ? normalizeMeasureUnit(entry.unit)
                    : detectDishUnit(name).unit;
                  return {
                    dishName: name,
                    unit,
                    preparedQty: numOrEmpty(entry.preparedQty ?? entry.foodMadeKg),
                    surplusQty: numOrEmpty(entry.surplusQty ?? entry.kitchenSurplusKg),
                    shortageQty: numOrEmpty(entry.shortageQty ?? entry.shortageKg),
                  };
                }
              )
            );
            return;
          }
        }
      } catch {
        // Fall through to empty menu rows
      }

      setHasSavedWastage(false);
      setTotalPlateWasteKg("");
      setReuseTips([]);
      setWastageRows(
        fallbackDishes.map((dishName) => ({
          dishName,
          unit: detectDishUnit(dishName).unit,
          preparedQty: "",
          surplusQty: "",
          shortageQty: "",
        }))
      );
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
      setSavedNotice(null);
      setErrorMsg(null);
      await loadSavedKitchenEntry(hallId, targetDate, mealType, menuDishes);
    })();
    return () => {
      active = false;
    };
  }, [hallId, targetDate, mealType, menuDishes, loadSavedKitchenEntry]);

  const handleFetchReuseTips = async () => {
    const excessItems = wastageRows
      .filter((r) => (Number(r.surplusQty) || 0) > 0 && r.dishName.trim())
      .map((r) => ({
        dishName: r.dishName.trim(),
        unit: r.unit,
        surplusQty: Number(r.surplusQty) || 0,
      }));
    if (excessItems.length === 0) {
      setErrorMsg("Enter Unserved Extra greater than 0 on at least one dish to get reuse tips.");
      return;
    }
    setIsLoadingTips(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/kitchen/reuse-tips`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          scheduleDate: targetDate,
          mealType,
          excessItems,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not load reuse suggestions.");
      }
      setReuseTips(Array.isArray(json.data) ? json.data : []);
    } catch {
      setErrorMsg("Could not load reuse suggestions. Please check connection and try again.");
    } finally {
      setIsLoadingTips(false);
    }
  };

  const handleSaveFoodWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDate || wastageRows.length === 0) return;
    const arrivedCount = Math.round(Number(studentsAte) || 0);
    if (arrivedCount <= 0) {
      setErrorMsg("Please enter how many students arrived (greater than 0) before saving.");
      return;
    }
    setIsSavingWastage(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      const drumWasteKg = Math.max(0, Number(totalPlateWasteKg) || 0);
      const res = await fetch(`${getApiBaseUrl()}/kitchen/entry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hallId,
          scheduleDate: targetDate,
          mealType,
          actualHeadcount: arrivedCount,
          totalPlateWasteKg: drumWasteKg,
          entries: wastageRows.map((r) => {
            const prepared = Math.max(0, Number(r.preparedQty) || 0);
            const surplus = Math.max(0, Number(r.surplusQty) || 0);
            const shortage = Math.max(0, Number(r.shortageQty) || 0);
            return {
              dishName: r.dishName.trim() || "Mess Item",
              unit: r.unit,
              preparedQty: prepared,
              surplusQty: surplus,
              shortageQty: shortage,
              plateWasteQty: 0,
              foodMadeKg: prepared,
              kitchenSurplusKg: surplus,
              shortageKg: shortage,
              plateWasteKg: 0,
            };
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Could not save food wastage.");
      }

      setHasSavedWastage(true);
      if (Array.isArray(json.reuseTips)) {
        setReuseTips(json.reuseTips);
      }
      setSavedNotice(`Saved food record for ${MEAL_LABELS[mealType]} (${targetDate}).`);
    } catch {
      setErrorMsg("Could not save food wastage. Please check connection and try again.");
    } finally {
      setIsSavingWastage(false);
    }
  };

  const hasAnyExcess = wastageRows.some((r) => (Number(r.surplusQty) || 0) > 0);

  return (
    <div className={styles.forecastContainer}>
      {errorMsg && <div className={styles.alertBannerRed}>{errorMsg}</div>}

      <section className={styles.panelCard} aria-label="Enter Food Wastage">
        <div className={styles.panelHeader}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", flexWrap: "wrap" }}>
            <h2 className={styles.panelTitle}>
              Enter Food Wastage ({MEAL_LABELS[mealType]})
            </h2>
            {hasSavedWastage && <span className={styles.pillGray}>Loaded from saved record</span>}
          </div>
          {savedNotice && <span className={styles.pillGreen}>✓ {savedNotice}</span>}
        </div>

        <div className={styles.controlsGrid} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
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
        </div>

        <form
          onSubmit={handleSaveFoodWastage}
          style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
        >
          <div style={{ display: "flex", alignItems: "flex-end", gap: "1rem", flexWrap: "wrap" }}>
            <div className={styles.fieldGroup} style={{ minWidth: "220px" }}>
              <label className={styles.fieldLabel}>Students Who Arrived</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Type count (e.g. 760)"
                value={studentsAte}
                onChange={(e) => setStudentsAte(sanitizeIntegerInput(e.target.value))}
                className={styles.fieldInput}
              />
            </div>

            <div className={styles.fieldGroup} style={{ minWidth: "240px" }}>
              <label className={styles.fieldLabel}>Total Plate Waste Drum (kg)</label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Type kg (e.g. 42.5)"
                value={totalPlateWasteKg}
                onChange={(e) => setTotalPlateWasteKg(sanitizeDecimalInput(e.target.value))}
                className={styles.fieldInput}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setWastageRows((prev) => [
                  ...prev,
                  {
                    dishName: "",
                    unit: "kg",
                    preparedQty: "",
                    surplusQty: "",
                    shortageQty: "",
                  },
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
                  <th>Unit</th>
                  <th>Food Prepared</th>
                  <th>Unserved Extra</th>
                  <th>Shortage</th>
                  <th aria-label="Remove row" />
                </tr>
              </thead>
              <tbody>
                {wastageRows.map((row, idx) => {
                  const comboNote = detectDishUnit(row.dishName).comboNote;
                  const inputMode = row.unit === "pcs" ? "numeric" : "decimal";
                  const sanitize =
                    row.unit === "pcs" ? sanitizeIntegerInput : sanitizeDecimalInput;
                  return (
                    <tr key={`waste-row-${idx}`}>
                      <td style={{ minWidth: "215px" }}>
                        <input
                          type="text"
                          placeholder="Dish name"
                          value={row.dishName}
                          onChange={(e) => {
                            const nextName = e.target.value;
                            const autoUnit = nextName.trim()
                              ? detectDishUnit(nextName).unit
                              : row.unit;
                            setWastageRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, dishName: nextName, unit: autoUnit } : r
                              )
                            );
                          }}
                          className={styles.fieldInput}
                        />
                        {comboNote && (
                          <span
                            style={{
                              display: "block",
                              fontSize: "0.7rem",
                              color: "#64748b",
                              marginTop: "0.2rem",
                            }}
                          >
                            Combo: {comboNote}
                          </span>
                        )}
                      </td>
                      <td style={{ minWidth: "150px" }}>
                        <select
                          aria-label={`Measurement unit for ${row.dishName || "dish"}`}
                          value={row.unit}
                          onChange={(e) => {
                            const nextUnit = normalizeMeasureUnit(e.target.value);
                            setWastageRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit: nextUnit } : r))
                            );
                          }}
                          className={styles.fieldSelect}
                        >
                          {UNIT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ minWidth: "125px" }}>
                        <input
                          type="text"
                          inputMode={inputMode}
                          placeholder={`0 ${row.unit}`}
                          value={row.preparedQty}
                          onChange={(e) => {
                            const val = sanitize(e.target.value);
                            setWastageRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, preparedQty: val } : r))
                            );
                          }}
                          className={styles.fieldInput}
                        />
                      </td>
                      <td style={{ minWidth: "125px" }}>
                        <input
                          type="text"
                          inputMode={inputMode}
                          placeholder={`0 ${row.unit}`}
                          value={row.surplusQty}
                          onChange={(e) => {
                            const val = sanitize(e.target.value);
                            setWastageRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, surplusQty: val } : r))
                            );
                          }}
                          className={styles.fieldInput}
                        />
                      </td>
                      <td style={{ minWidth: "125px" }}>
                        <input
                          type="text"
                          inputMode={inputMode}
                          placeholder={`0 ${row.unit}`}
                          value={row.shortageQty}
                          onChange={(e) => {
                            const val = sanitize(e.target.value);
                            setWastageRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, shortageQty: val } : r))
                            );
                          }}
                          className={styles.fieldInput}
                        />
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

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.65rem",
              flexWrap: "wrap",
            }}
          >
            {hasAnyExcess && (
              <button
                type="button"
                onClick={handleFetchReuseTips}
                disabled={isLoadingTips}
                className={styles.btnDark}
              >
                {isLoadingTips ? "Getting Tips..." : "Get Reuse Suggestions"}
              </button>
            )}
            <button type="submit" disabled={isSavingWastage} className={styles.btnPrimary}>
              {isSavingWastage ? "Saving..." : "Save Food Wastage"}
            </button>
          </div>
        </form>
      </section>

      {(reuseTips.length > 0 || isLoadingTips) && (
        <section className={styles.panelCard} aria-label="Excess Food Reuse Suggestions">
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Excess Food Reuse Suggestions</h2>
            <span className={styles.pillGreen}>
              {reuseTips.length} {reuseTips.length === 1 ? "idea" : "ideas"}
            </span>
          </div>

          {isLoadingTips && reuseTips.length === 0 ? (
            <p style={{ margin: 0, color: "#64748b", fontSize: "0.9rem" }}>
              Preparing practical reuse ideas for your leftover dishes...
            </p>
          ) : (
            <div className={styles.tableWrapper}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Excess Item</th>
                    <th>Suggested Reuse Dish</th>
                    <th>How to Use</th>
                    <th>Best For</th>
                    <th>Storage Tip</th>
                  </tr>
                </thead>
                <tbody>
                  {reuseTips.map((tip, idx) => (
                    <tr key={`reuse-tip-${idx}`}>
                      <td>
                        <strong>{tip.dishName}</strong>
                        <span
                          style={{
                            display: "block",
                            fontSize: "0.75rem",
                            color: "#64748b",
                          }}
                        >
                          {tip.surplusDisplay} extra
                        </span>
                      </td>
                      <td>
                        <strong style={{ color: "#15803d" }}>{tip.suggestedDish}</strong>
                      </td>
                      <td style={{ maxWidth: "300px", lineHeight: 1.45 }}>{tip.howToUse}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span
                          className={
                            tip.bestFor === "Next Meal"
                              ? styles.pillGreen
                              : tip.bestFor === "Future Menu"
                              ? styles.pillAmber
                              : styles.pillGray
                          }
                        >
                          {tip.bestFor}
                        </span>
                      </td>
                      <td
                        style={{
                          maxWidth: "230px",
                          fontSize: "0.82rem",
                          color: "#475569",
                          lineHeight: 1.4,
                        }}
                      >
                        {tip.storageTip}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
