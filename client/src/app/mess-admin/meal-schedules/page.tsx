"use client";

import React, { useCallback, useEffect, useState } from "react";
import styles from "./mealSchedules.module.css";
import {
  DEFAULT_SUNDAY_TIMINGS,
  DEFAULT_WORKING_TIMINGS,
  EMPTY_TIMINGS,
  fetchAllSchedulesApi,
  format24hRangeToDisplay,
  MealScheduleItem,
  parseRangeTo24h,
  readCachedSchedules,
  saveSingleHallScheduleApi,
  syncAllSchedulesApi,
  TimingWindow,
} from "./scheduleHelper";
import { loadDiningHalls } from "../dining-halls/diningHallsData";

type MealSlotKey = keyof TimingWindow;
const MEAL_ORDER: Array<{ key: MealSlotKey; label: string; dotColor: string }> = [
  { key: "Breakfast", label: "Breakfast", dotColor: "#f59e0b" },
  { key: "Lunch", label: "Lunch", dotColor: "#10b981" },
  { key: "Snacks", label: "Evening Snacks", dotColor: "#8b5cf6" },
  { key: "Dinner", label: "Dinner", dotColor: "#3b82f6" },
];

type TimePickerWindow = Record<MealSlotKey, { start: string; end: string }>;

function windowToPickers(win: TimingWindow): TimePickerWindow {
  return {
    Breakfast: parseRangeTo24h(win.Breakfast),
    Lunch: parseRangeTo24h(win.Lunch),
    Snacks: parseRangeTo24h(win.Snacks),
    Dinner: parseRangeTo24h(win.Dinner),
  };
}

function pickersToWindow(pickers: TimePickerWindow): TimingWindow {
  return {
    Breakfast: format24hRangeToDisplay(pickers.Breakfast.start, pickers.Breakfast.end),
    Lunch: format24hRangeToDisplay(pickers.Lunch.start, pickers.Lunch.end),
    Snacks: format24hRangeToDisplay(pickers.Snacks.start, pickers.Snacks.end),
    Dinner: format24hRangeToDisplay(pickers.Dinner.start, pickers.Dinner.end),
  };
}

function validatePickers(pickers: TimePickerWindow, labelPrefix: string): string | null {
  for (const meal of MEAL_ORDER) {
    const slot = pickers[meal.key];
    if (!slot.start || !slot.end) {
      return `${labelPrefix} ${meal.label}: start and end times are required.`;
    }
    if (slot.end <= slot.start) {
      return `${labelPrefix} ${meal.label}: end time must be later than start time.`;
    }
  }
  return null;
}

function normalizeKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function getCleanHallCodeBadge(hallId: string, hallName: string): string | null {
  const trimmed = hallId.trim();
  if (!trimmed || /^dh-\d+$/i.test(trimmed)) return null;
  const upper = trimmed.toUpperCase();
  if (normalizeKey(upper) === normalizeKey(hallName)) return null;
  return upper;
}

export default function MealSchedulesPage() {
  const [schedules, setSchedules] = useState<MealScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit Hall Timings Modal State
  const [editingHall, setEditingHall] = useState<MealScheduleItem | null>(null);
  const [editStatus, setEditStatus] = useState<"Active" | "Maintenance">("Active");
  const [editNotes, setEditNotes] = useState("");
  const [workingPickers, setWorkingPickers] = useState<TimePickerWindow>(() =>
    windowToPickers(DEFAULT_WORKING_TIMINGS)
  );
  const [sundayPickers, setSundayPickers] = useState<TimePickerWindow>(() =>
    windowToPickers(DEFAULT_SUNDAY_TIMINGS)
  );
  const [applyToAllHalls, setApplyToAllHalls] = useState(false);
  const [modalError, setModalError] = useState("");

  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // Match the exact list & count of Dining Halls configured on /mess-admin/dining-halls
  const alignSchedulesWithDiningHalls = useCallback((serverList: MealScheduleItem[]) => {
    const diningHalls = loadDiningHalls();
    return diningHalls.map((dh) => {
      const dhIdKey = normalizeKey(dh.id);
      const dhNameKey = normalizeKey(dh.name);
      const existing = serverList.find((s) => {
        const sId = normalizeKey(s.hallId);
        const sName = normalizeKey(s.hallName);
        return (
          sId === dhIdKey ||
          sName === dhNameKey ||
          (dhIdKey.length >= 4 && sId.startsWith(dhIdKey))
        );
      });

      const isConfigured = Boolean(
        existing &&
        existing.isConfigured !== false &&
        existing.workingDays?.Breakfast &&
        existing.workingDays?.Lunch
      );

      return {
        hallId: dh.id,
        hallName: dh.name,
        blockName: getCleanHallCodeBadge(dh.id, dh.name) || dh.name,
        capacity: dh.capacity || existing?.capacity || 1200,
        status:
          dh.status === "Inactive"
            ? ("Maintenance" as const)
            : existing?.status || ("Active" as const),
        isConfigured,
        workingDays: isConfigured && existing ? existing.workingDays : { ...EMPTY_TIMINGS },
        sundaysHolidays:
          isConfigured && existing ? existing.sundaysHolidays : { ...EMPTY_TIMINGS },
        notes: existing?.notes || "",
        updatedBy: existing?.updatedBy,
        updatedAt: existing?.updatedAt,
      };
    });
  }, []);

  const loadSchedules = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    try {
      const res = await fetchAllSchedulesApi();
      setSchedules(alignSchedulesWithDiningHalls(res.schedules));
    } catch {
      setSchedules(alignSchedulesWithDiningHalls(readCachedSchedules()));
      showToast("Loaded dining hall schedules from local directory.", true);
    } finally {
      setLoading(false);
    }
  }, [alignSchedulesWithDiningHalls, showToast]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (active) await loadSchedules();
    };
    void init();

    const onHallsUpdated = () => {
      setSchedules((prev) => alignSchedulesWithDiningHalls(prev));
    };
    window.addEventListener("diningHallsUpdated", onHallsUpdated);
    window.addEventListener("storage", onHallsUpdated);
    return () => {
      active = false;
      window.removeEventListener("diningHallsUpdated", onHallsUpdated);
      window.removeEventListener("storage", onHallsUpdated);
    };
  }, [loadSchedules, alignSchedulesWithDiningHalls]);

  const openEditModal = (hall: MealScheduleItem) => {
    setEditingHall(hall);
    setEditStatus(hall.status);
    setEditNotes(hall.notes || "");
    const configured = Boolean(hall.isConfigured && hall.workingDays?.Breakfast);
    setWorkingPickers(windowToPickers(configured ? hall.workingDays : EMPTY_TIMINGS));
    setSundayPickers(windowToPickers(configured ? hall.sundaysHolidays : EMPTY_TIMINGS));
    setApplyToAllHalls(false);
    setModalError("");
  };

  const handleSaveHallTimings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHall) return;

    const errWork = validatePickers(workingPickers, "Working Days");
    if (errWork) {
      setModalError(errWork);
      return;
    }
    const errSun = validatePickers(sundayPickers, "Sundays & Holidays");
    if (errSun) {
      setModalError(errSun);
      return;
    }

    const updatedWorking = pickersToWindow(workingPickers);
    const updatedSunday = pickersToWindow(sundayPickers);

    setSaving(true);
    setModalError("");
    try {
      if (applyToAllHalls) {
        const updatedAll = schedules.map((s) => ({
          ...s,
          isConfigured: true,
          workingDays: { ...updatedWorking },
          sundaysHolidays: { ...updatedSunday },
          status: s.hallId === editingHall.hallId ? editStatus : s.status,
          notes: s.hallId === editingHall.hallId ? editNotes.trim() : s.notes,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
          updatedAt: new Date().toISOString(),
        }));
        const res = await syncAllSchedulesApi(updatedAll);
        setSchedules(alignSchedulesWithDiningHalls(res.schedules));
        showToast("Updated meal timings for all dining halls & synced across portals.");
      } else {
        const updatedSingle: MealScheduleItem = {
          ...editingHall,
          isConfigured: true,
          status: editStatus,
          notes: editNotes.trim(),
          workingDays: updatedWorking,
          sundaysHolidays: updatedSunday,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
          updatedAt: new Date().toISOString(),
        };
        const res = await saveSingleHallScheduleApi(editingHall.hallId, updatedSingle);
        setSchedules((prev) =>
          prev.map((s) =>
            s.hallId === res.schedule.hallId
              ? { ...res.schedule, isConfigured: true }
              : s
          )
        );
        showToast(`Saved updated meal timings for ${res.schedule.hallName}.`);
      }
      setEditingHall(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Failed to save timings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.pageContainer}>
      {loading ? (
        <div className={styles.hallCard}>
          <strong>Loading dining hall meal schedules...</strong>
        </div>
      ) : schedules.length === 0 ? (
        <div className={styles.hallCard}>
          <strong>No dining halls configured yet in Dining Halls.</strong>
        </div>
      ) : (
        <div className={styles.hallsGrid}>
          {schedules.map((hall) => {
            const cleanBadge = getCleanHallCodeBadge(hall.hallId, hall.hallName);
            const isConfigured = Boolean(hall.isConfigured && hall.workingDays?.Breakfast);

            return (
              <article key={hall.hallId} className={styles.hallCard}>
                <div className={styles.hallCardHeader}>
                  <div>
                    <div className={styles.hallTitleRow}>
                      <h3 className={styles.hallName}>{hall.hallName}</h3>
                      {cleanBadge && (
                        <span className={styles.hallIdBadge}>{cleanBadge}</span>
                      )}
                      <span
                        className={
                          hall.status === "Active"
                            ? styles.statusActive
                            : styles.statusMaintenance
                        }
                      >
                        {hall.status}
                      </span>
                      {!isConfigured && (
                        <span className={styles.statusUnconfigured}>
                          Timings Not Set
                        </span>
                      )}
                    </div>
                    <p className={styles.hallMetaText}>
                      Capacity {hall.capacity.toLocaleString()} seats
                    </p>
                  </div>

                  <button
                    type="button"
                    className={styles.editTimingsBtn}
                    onClick={() => openEditModal(hall)}
                  >
                    {isConfigured ? "✎ Change Timings" : "+ Set Timings"}
                  </button>
                </div>

                <div className={styles.schedulesTwoCol}>
                  <div className={styles.scheduleBox}>
                    <div className={styles.scheduleBoxTitle}>
                      <span>Working Days</span>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>Mon – Sat</span>
                    </div>
                    {MEAL_ORDER.map((meal) => {
                      const val = hall.workingDays[meal.key];
                      return (
                        <div key={`wk-${meal.key}`} className={styles.mealRow}>
                          <span className={styles.mealLabelGroup}>
                            <span
                              className={styles.mealDot}
                              style={{ backgroundColor: meal.dotColor }}
                            />
                            {meal.label}
                          </span>
                          <span className={val ? styles.mealTimePill : styles.mealTimeUnset}>
                            {val || "Not set"}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className={styles.scheduleBox}>
                    <div className={styles.scheduleBoxTitle}>
                      <span>Sundays &amp; Holidays</span>
                      <span style={{ color: "#f36f21", fontWeight: 650 }}>Weekend</span>
                    </div>
                    {MEAL_ORDER.map((meal) => {
                      const val = hall.sundaysHolidays[meal.key];
                      return (
                        <div key={`sun-${meal.key}`} className={styles.mealRow}>
                          <span className={styles.mealLabelGroup}>
                            <span
                              className={styles.mealDot}
                              style={{ backgroundColor: meal.dotColor }}
                            />
                            {meal.label}
                          </span>
                          <span className={val ? styles.mealTimePill : styles.mealTimeUnset}>
                            {val || "Not set"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {hall.notes && (
                  <div className={styles.hallNotesFooter}>
                    <span>Note: {hall.notes}</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Edit Meal Timings Modal */}
      {editingHall && (
        <div className={styles.modalOverlay} onClick={() => setEditingHall(null)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                Change Meal Timings — {editingHall.hallName}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setEditingHall(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveHallTimings}>
              <div className={styles.modalBody}>
                {modalError && <div className={styles.modalError}>{modalError}</div>}

                <div className={styles.modalTwoGrid}>
                  <div className={styles.modalSchedulePanel}>
                    <div className={styles.panelHeaderRow}>
                      <h4 className={styles.panelHeading}>Working Days (Mon – Sat)</h4>
                      <button
                        type="button"
                        className={styles.miniLinkBtn}
                        onClick={() => {
                          setWorkingPickers(windowToPickers(DEFAULT_WORKING_TIMINGS));
                          setSundayPickers(windowToPickers(DEFAULT_SUNDAY_TIMINGS));
                        }}
                      >
                        Load Standard Template
                      </button>
                    </div>
                    {MEAL_ORDER.map((meal) => (
                      <div key={`edit-wk-${meal.key}`} className={styles.timePickerRow}>
                        <label className={styles.timePickerLabel}>{meal.label}</label>
                        <div className={styles.timeInputsPair}>
                          <input
                            type="time"
                            className={styles.timeInput}
                            value={workingPickers[meal.key].start}
                            onChange={(e) =>
                              setWorkingPickers((prev) => ({
                                ...prev,
                                [meal.key]: { ...prev[meal.key], start: e.target.value },
                              }))
                            }
                          />
                          <span style={{ color: "#64748b", fontWeight: 700 }}>to</span>
                          <input
                            type="time"
                            className={styles.timeInput}
                            value={workingPickers[meal.key].end}
                            onChange={(e) =>
                              setWorkingPickers((prev) => ({
                                ...prev,
                                [meal.key]: { ...prev[meal.key], end: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className={styles.modalSchedulePanel}>
                    <div className={styles.panelHeaderRow}>
                      <h4 className={styles.panelHeading}>Sundays & Holidays</h4>
                      <button
                        type="button"
                        className={styles.miniLinkBtn}
                        onClick={() =>
                          setSundayPickers(
                            JSON.parse(JSON.stringify(workingPickers)) as TimePickerWindow
                          )
                        }
                      >
                        Copy Working Days
                      </button>
                    </div>
                    {MEAL_ORDER.map((meal) => (
                      <div key={`edit-sun-${meal.key}`} className={styles.timePickerRow}>
                        <label className={styles.timePickerLabel}>{meal.label}</label>
                        <div className={styles.timeInputsPair}>
                          <input
                            type="time"
                            className={styles.timeInput}
                            value={sundayPickers[meal.key].start}
                            onChange={(e) =>
                              setSundayPickers((prev) => ({
                                ...prev,
                                [meal.key]: { ...prev[meal.key], start: e.target.value },
                              }))
                            }
                          />
                          <span style={{ color: "#64748b", fontWeight: 700 }}>to</span>
                          <input
                            type="time"
                            className={styles.timeInput}
                            value={sundayPickers[meal.key].end}
                            onChange={(e) =>
                              setSundayPickers((prev) => ({
                                ...prev,
                                [meal.key]: { ...prev[meal.key], end: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={styles.modalTwoGrid}>
                  <div className={styles.fieldBlock}>
                    <label className={styles.fieldLabel}>Operational Status</label>
                    <select
                      className={styles.selectInput}
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as "Active" | "Maintenance")
                      }
                    >
                      <option value="Active">Active</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>
                  <div className={styles.fieldBlock}>
                    <label className={styles.fieldLabel}>Schedule Note (Optional)</label>
                    <input
                      className={styles.textInput}
                      placeholder="e.g., Extended breakfast window for exams"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={applyToAllHalls}
                    onChange={(e) => setApplyToAllHalls(e.target.checked)}
                  />
                  Apply these timings to all dining halls
                </label>

                <div style={{ display: "flex", gap: "0.6rem" }}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => setEditingHall(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className={styles.primaryBtn} disabled={saving}>
                    {saving ? "Saving..." : "Save Meal Timings"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`${styles.toastBanner} ${toast.isError ? styles.toastBannerError : ""}`}
          role="status"
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
