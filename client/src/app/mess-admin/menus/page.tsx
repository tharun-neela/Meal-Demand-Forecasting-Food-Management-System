"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./menuManagement.module.css";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  HostelMenuData,
  MEAL_TYPES,
  MealType,
  MenuWeekItem,
  persistAdminMenusCache,
} from "../../student/menu/menuSyncHelper";
import {
  addDishesToSlotApi,
  clearDayOrMealApi,
  createHostelApi,
  createWeekApi,
  deleteDishFromSlotApi,
  deleteHostelApi,
  deleteWeekApi,
  editDishInSlotApi,
  fetchAllMenus,
  MenuSyncSource,
  replaceSlotDishesApi,
  resetMenusSeedApi,
  updateHostelMetaApi,
  updateWeekApi,
} from "./menuApi";
import WeeklyGridView from "./components/WeeklyGridView";
import DayTabView from "./components/DayTabView";
import {
  ConfirmActionModal,
  CreateHostelModal,
  CreateWeekModal,
  EditWeekModal,
  MealSlotModal,
} from "./components/MenuModals";

type ViewMode = "grid" | "tabs";

type ConfirmState =
  | { kind: "delete-week"; hostelId: string; weekId: string; weekLabel: string }
  | { kind: "delete-hostel"; hostelId: string; hostelName: string }
  | { kind: "clear-day"; hostelId: string; weekId: string; day: DayOfWeek; count: number }
  | {
      kind: "clear-slot";
      hostelId: string;
      weekId: string;
      day: DayOfWeek;
      mealType: MealType;
      count: number;
    }
  | { kind: "reset-seed" }
  | null;

export default function AdminMenuManagementPage() {
  const [hostels, setHostels] = useState<HostelMenuData[]>([]);
  const [selectedHostelId, setSelectedHostelId] = useState<string>("");
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>("Mon");
  const [todayDayKey, setTodayDayKey] = useState<DayOfWeek | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncSource, setSyncSource] = useState<MenuSyncSource>("fallback");
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  // Modals
  const [isCreateHostelOpen, setIsCreateHostelOpen] = useState(false);
  const [isCreateWeekOpen, setIsCreateWeekOpen] = useState(false);
  const [isEditWeekOpen, setIsEditWeekOpen] = useState(false);
  const [slotModalTarget, setSlotModalTarget] = useState<{
    day: DayOfWeek;
    mealType: MealType;
    dishes: string[];
  } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(id);
  }, [toast]);

  // Compute today's day on client mount only (required for Next.js 16 SSR safety)
  useEffect(() => {
    const idx = new Date().getDay();
    const dayKey = DAYS_OF_WEEK[idx] || "Mon";
    setTodayDayKey(dayKey);
    setSelectedDay(dayKey);
  }, []);

  const loadMenusFromBackend = useCallback(async () => {
    setLoading(true);
    try {
      const { menus, source } = await fetchAllMenus();
      setHostels(menus);
      setSyncSource(source);
      if (menus.length > 0) {
        setSelectedHostelId((prev) =>
          prev && menus.some((h) => h.hostelId === prev) ? prev : menus[0].hostelId
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load menus from backend server",
        true
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadMenusFromBackend();
  }, [loadMenusFromBackend]);

  const currentHostel = useMemo(
    () => hostels.find((h) => h.hostelId === selectedHostelId) || hostels[0] || null,
    [hostels, selectedHostelId]
  );

  // Keep selectedWeekId aligned when switching hostel
  useEffect(() => {
    if (!currentHostel) {
      setSelectedWeekId("");
      return;
    }
    const exists = currentHostel.weeks.some((w) => w.weekId === selectedWeekId);
    if (!exists) {
      setSelectedWeekId(
        currentHostel.activeWeekId || currentHostel.weeks[0]?.weekId || ""
      );
    }
  }, [currentHostel, selectedWeekId]);

  const currentWeek: MenuWeekItem | null = useMemo(() => {
    if (!currentHostel) return null;
    return (
      currentHostel.weeks.find((w) => w.weekId === selectedWeekId) ||
      currentHostel.weeks[0] ||
      null
    );
  }, [currentHostel, selectedWeekId]);

  const applyUpdatedHostel = useCallback((updatedHostel: HostelMenuData, source: MenuSyncSource) => {
    setSyncSource(source);
    setHostels((prev) => {
      const next = prev.some((h) => h.hostelId === updatedHostel.hostelId)
        ? prev.map((h) => (h.hostelId === updatedHostel.hostelId ? updatedHostel : h))
        : [...prev, updatedHostel];
      persistAdminMenusCache(next);
      return next;
    });
  }, []);

  const runMutation = useCallback(
    async <T,>(task: () => Promise<T>, successMessage: string): Promise<T | null> => {
      setSaving(true);
      try {
        const res = await task();
        showToast(successMessage);
        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Update failed", true);
        throw err;
      } finally {
        setSaving(false);
      }
    },
    [showToast]
  );

  const handleCreateHostel = async (payload: {
    hostelId: string;
    hostelName: string;
    linkedHallIds: string[];
    copyFromHostelId?: string;
    initialWeekId: string;
    initialWeekLabel: string;
  }) => {
    const res = await runMutation(
      () => createHostelApi({ ...payload, updatedBy: "Dr. Neeraj Kumar (Admin)" }),
      `Created hostel menu ${payload.hostelId} and synced to database.`
    );
    if (res) {
      applyUpdatedHostel(res.menu, res.source);
      setSelectedHostelId(res.menu.hostelId);
      setSelectedWeekId(res.menu.activeWeekId || res.menu.weeks[0]?.weekId || "");
      setIsCreateHostelOpen(false);
    }
  };

  const handleCreateWeek = async (payload: {
    weekId: string;
    weekLabel: string;
    notes: string;
    duplicateFromHostelId?: string;
    duplicateFromWeekId?: string;
    setAsActive: boolean;
  }) => {
    if (!currentHostel) return;
    const res = await runMutation(
      () =>
        createWeekApi(currentHostel.hostelId, {
          ...payload,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Created ${payload.weekId} under ${currentHostel.hostelId}.`
    );
    if (res) {
      applyUpdatedHostel(res.menu, res.source);
      setSelectedWeekId(payload.weekId);
      setIsCreateWeekOpen(false);
    }
  };

  const handleEditWeek = async (payload: {
    newWeekId: string;
    weekLabel: string;
    notes: string;
    setAsActive: boolean;
  }) => {
    if (!currentHostel || !currentWeek) return;
    const res = await runMutation(
      () =>
        updateWeekApi(currentHostel.hostelId, currentWeek.weekId, {
          ...payload,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Updated ${payload.newWeekId} details and synced.`
    );
    if (res) {
      applyUpdatedHostel(res.menu, res.source);
      setSelectedWeekId(payload.newWeekId);
      setIsEditWeekOpen(false);
    }
  };

  const handleSetActiveWeek = async (weekId: string) => {
    if (!currentHostel) return;
    const res = await runMutation(
      () => updateHostelMetaApi(currentHostel.hostelId, { activeWeekId: weekId }),
      `${weekId} is now Live for ${currentHostel.hostelId} across Student & Manager portals.`
    );
    if (res) applyUpdatedHostel(res.menu, res.source);
  };

  const handleAddDishes = async (day: DayOfWeek, mealType: MealType, dishes: string[]) => {
    if (!currentHostel || !currentWeek) return;
    const res = await runMutation(
      () =>
        addDishesToSlotApi({
          hostelId: currentHostel.hostelId,
          weekId: currentWeek.weekId,
          day,
          mealType,
          dishes,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Added ${dishes.length} dish${dishes.length > 1 ? "es" : ""} to ${day} ${mealType}.`
    );
    if (res) applyUpdatedHostel(res.menu, res.source);
  };

  const handleEditDish = async (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    oldName: string,
    newName: string
  ) => {
    if (!currentHostel || !currentWeek) return;
    const res = await runMutation(
      () =>
        editDishInSlotApi({
          hostelId: currentHostel.hostelId,
          weekId: currentWeek.weekId,
          day,
          mealType,
          index,
          oldName,
          newName,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Renamed "${oldName}" to "${newName}".`
    );
    if (res) applyUpdatedHostel(res.menu, res.source);
  };

  const handleDeleteDish = async (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    dishName: string
  ) => {
    if (!currentHostel || !currentWeek) return;
    const res = await runMutation(
      () =>
        deleteDishFromSlotApi({
          hostelId: currentHostel.hostelId,
          weekId: currentWeek.weekId,
          day,
          mealType,
          index,
          dishName,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Removed "${dishName}" from ${day} ${mealType}.`
    );
    if (res) applyUpdatedHostel(res.menu, res.source);
  };

  const handleSaveSlotDishes = async (dishes: string[]) => {
    if (!currentHostel || !currentWeek || !slotModalTarget) return;
    const { day, mealType } = slotModalTarget;
    const res = await runMutation(
      () =>
        replaceSlotDishesApi({
          hostelId: currentHostel.hostelId,
          weekId: currentWeek.weekId,
          day,
          mealType,
          dishes,
          updatedBy: "Dr. Neeraj Kumar (Admin)",
        }),
      `Saved ${dishes.length} dishes for ${day} ${mealType}.`
    );
    if (res) {
      applyUpdatedHostel(res.menu, res.source);
      setSlotModalTarget(null);
    }
  };

  const handleConfirmDestructiveAction = async () => {
    if (!confirmState) return;
    if (confirmState.kind === "delete-week") {
      const res = await runMutation(
        () => deleteWeekApi(confirmState.hostelId, confirmState.weekId),
        `Deleted ${confirmState.weekId} from ${confirmState.hostelId}.`
      );
      if (res) {
        applyUpdatedHostel(res.menu, res.source);
        setSelectedWeekId(res.menu.activeWeekId || res.menu.weeks[0]?.weekId || "");
      }
    } else if (confirmState.kind === "delete-hostel") {
      const deletedId = confirmState.hostelId;
      await runMutation(
        () => deleteHostelApi(deletedId),
        `Deleted hostel menu ${deletedId}.`
      );
      setHostels((prev) => {
        const next = prev.filter((h) => h.hostelId !== deletedId);
        persistAdminMenusCache(next);
        if (selectedHostelId === deletedId) {
          setSelectedHostelId(next[0]?.hostelId || "");
        }
        return next;
      });
    } else if (confirmState.kind === "clear-day") {
      const res = await runMutation(
        () =>
          clearDayOrMealApi({
            hostelId: confirmState.hostelId,
            weekId: confirmState.weekId,
            day: confirmState.day,
            updatedBy: "Dr. Neeraj Kumar (Admin)",
          }),
        `Cleared all meals for ${confirmState.day}.`
      );
      if (res) applyUpdatedHostel(res.menu, res.source);
    } else if (confirmState.kind === "clear-slot") {
      const res = await runMutation(
        () =>
          clearDayOrMealApi({
            hostelId: confirmState.hostelId,
            weekId: confirmState.weekId,
            day: confirmState.day,
            mealType: confirmState.mealType,
            updatedBy: "Dr. Neeraj Kumar (Admin)",
          }),
        `Cleared ${confirmState.day} ${confirmState.mealType}.`
      );
      if (res) applyUpdatedHostel(res.menu, res.source);
    } else if (confirmState.kind === "reset-seed") {
      const res = await runMutation(
        () => resetMenusSeedApi(),
        "Restored sample rotating menus for BH-01-M1 & BH-02-M2."
      );
      if (res) {
        setHostels(res.menus);
        setSyncSource(res.source);
        setSelectedHostelId(res.menus[0]?.hostelId || "");
        setSelectedWeekId(res.menus[0]?.activeWeekId || "");
      }
    }
    setConfirmState(null);
  };

  const weekTotalDishes = useMemo(() => {
    if (!currentWeek?.days) return 0;
    return DAYS_OF_WEEK.reduce((total, day) => {
      const dayMap = currentWeek.days[day];
      if (!dayMap) return total;
      return total + MEAL_TYPES.reduce((mSum, m) => mSum + (dayMap[m]?.length || 0), 0);
    }, 0);
  }, [currentWeek]);

  const confirmDialogProps = useMemo(() => {
    if (!confirmState) {
      return { title: "", message: "", confirmLabel: "Confirm" };
    }
    switch (confirmState.kind) {
      case "delete-week":
        return {
          title: `Delete ${confirmState.weekId}?`,
          message: `This will permanently delete "${confirmState.weekLabel}" (${confirmState.weekId}) and all 7 days of scheduled dishes under ${confirmState.hostelId}. This cannot be undone.`,
          confirmLabel: "Delete Week",
        };
      case "delete-hostel":
        return {
          title: `Delete ${confirmState.hostelId}?`,
          message: `Are you sure you want to delete "${confirmState.hostelName}" and all of its rotating weekly menus?`,
          confirmLabel: "Delete Hostel Menu",
        };
      case "clear-day":
        return {
          title: `Clear ${confirmState.day} Menu?`,
          message: `This will remove all ${confirmState.count} dishes across Breakfast, Lunch, Snacks, and Dinner for ${confirmState.day} in ${confirmState.weekId}.`,
          confirmLabel: `Clear ${confirmState.day}`,
        };
      case "clear-slot":
        return {
          title: `Clear ${confirmState.day} ${confirmState.mealType}?`,
          message: `Remove all ${confirmState.count} dishes from ${confirmState.day} ${confirmState.mealType} (${confirmState.weekId})?`,
          confirmLabel: "Clear Meal Slot",
        };
      case "reset-seed":
        return {
          title: "Restore Default Sample Menus?",
          message: "This will reset all hostel weekly schedules back to the seeded BH-01-M1 (Weeks 1–3) and BH-02-M2 (Weeks 1–2) templates.",
          confirmLabel: "Restore Defaults",
        };
    }
  }, [confirmState]);

  const isViewingLiveWeek =
    Boolean(currentHostel && currentWeek && currentHostel.activeWeekId === currentWeek.weekId);

  return (
    <div className={styles.pageContainer}>
      {/* Header & Live Sync Banner */}
      <div className={styles.headerBar}>
        <div className={styles.headerTitleGroup}>
          <div className={styles.breadcrumbRow}>
            <span>Hostel / Mess</span>
            <span>›</span>
            <span className={styles.breadcrumbActive}>{currentHostel?.hostelId || "None"}</span>
            <span>›</span>
            <span>{currentWeek?.weekId || "No Week"}</span>
            <span>›</span>
            <span>{viewMode === "grid" ? "Sun–Sat × 4 Meals" : `${selectedDay} × 4 Meals`}</span>
          </div>
          <h2 className={styles.pageTitle}>5-Level Mess Menu Management</h2>
          <p className={styles.pageSub}>
            Manage rotating weekly dining schedules per hostel, pushed live to Express DB, Mess Manager & Student portals.
          </p>
        </div>

        <div className={styles.headerStatusCluster}>
          <span
            className={`${styles.syncBadge} ${saving ? styles.syncBadgeSaving : ""}`}
            title={
              syncSource === "mongodb"
                ? "Connected & persisting directly to MongoDB MessMenu collection"
                : "Synced with Express persistent store (auto-promotes to MongoDB when DB service starts)"
            }
          >
            <span className={`${styles.syncDot} ${saving ? styles.syncDotSaving : ""}`} />
            {saving
              ? "Saving & Syncing..."
              : syncSource === "mongodb"
                ? "Synced · MongoDB Connected"
                : "Synced · Express API Store"}
          </span>

          <button
            type="button"
            className={styles.secondaryBtn}
            style={{ height: "34px", fontSize: "0.78rem" }}
            onClick={() => setConfirmState({ kind: "reset-seed" })}
          >
            Reset Sample Data
          </button>
        </div>
      </div>

      {/* Top Filter & Hierarchy Selector Card */}
      <div className={styles.filterCard}>
        <div className={styles.filterTopRow}>
          <div className={styles.selectorGroupRow}>
            <div className={styles.fieldBlock}>
              <label htmlFor="hostel-selector" className={styles.fieldLabel}>
                1. Hostel / Mess
              </label>
              <select
                id="hostel-selector"
                className={styles.selectInput}
                value={currentHostel?.hostelId || ""}
                onChange={(e) => setSelectedHostelId(e.target.value)}
                disabled={hostels.length === 0}
              >
                {hostels.map((h) => (
                  <option key={h.hostelId} value={h.hostelId}>
                    {h.hostelId} — {h.hostelName}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.fieldBlockCompact}>
              <label htmlFor="week-selector" className={styles.fieldLabel}>
                2. Rotating Week
              </label>
              <select
                id="week-selector"
                className={styles.selectInput}
                value={currentWeek?.weekId || ""}
                onChange={(e) => setSelectedWeekId(e.target.value)}
                disabled={!currentHostel || currentHostel.weeks.length === 0}
              >
                {(currentHostel?.weeks || []).map((w) => (
                  <option key={w.weekId} value={w.weekId}>
                    {w.weekId} {currentHostel?.activeWeekId === w.weekId ? "★ Active" : ""} — {w.weekLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.fieldBlockCompact}>
              <label htmlFor="dish-search-filter" className={styles.fieldLabel}>
                Search Dish
              </label>
              <div className={styles.searchInputWrap}>
                <svg
                  className={styles.searchIcon}
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  id="dish-search-filter"
                  className={styles.searchInput}
                  placeholder="Highlight dish (e.g., Paneer)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className={styles.actionButtonRow}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setIsCreateHostelOpen(true)}
            >
              + Add Hostel/Mess
            </button>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!currentHostel}
              onClick={() => setIsCreateWeekOpen(true)}
            >
              + Create New Week
            </button>
            {currentHostel && hostels.length > 1 && (
              <button
                type="button"
                className={styles.dangerOutlineBtn}
                title="Delete selected Hostel/Mess menu"
                onClick={() =>
                  setConfirmState({
                    kind: "delete-hostel",
                    hostelId: currentHostel.hostelId,
                    hostelName: currentHostel.hostelName,
                  })
                }
              >
                Delete Hostel
              </button>
            )}
          </div>
        </div>

        <div className={styles.filterBottomRow}>
          <div className={styles.weekTabsRow}>
            {(currentHostel?.weeks || []).map((w) => {
              const isSelected = currentWeek?.weekId === w.weekId;
              const isLive = currentHostel?.activeWeekId === w.weekId;
              return (
                <button
                  key={w.weekId}
                  type="button"
                  className={`${styles.weekPill} ${isSelected ? styles.weekPillActive : ""}`}
                  onClick={() => setSelectedWeekId(w.weekId)}
                >
                  <span>{w.weekId}</span>
                  {isLive && <span className={styles.activeLiveDot}>Live</span>}
                </button>
              );
            })}
          </div>

          <div className={styles.viewAndMetaControls}>
            <div className={styles.segmentedControl} role="group" aria-label="View layout">
              <button
                type="button"
                className={`${styles.segmentedBtn} ${viewMode === "grid" ? styles.segmentedBtnActive : ""}`}
                onClick={() => setViewMode("grid")}
              >
                Weekly Grid
              </button>
              <button
                type="button"
                className={`${styles.segmentedBtn} ${viewMode === "tabs" ? styles.segmentedBtnActive : ""}`}
                onClick={() => setViewMode("tabs")}
              >
                Day-by-Day Tabs
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Body */}
      {loading ? (
        <div className={styles.emptyStateCard}>
          <strong>Loading 5-level weekly mess schedules...</strong>
        </div>
      ) : !currentHostel ? (
        <div className={styles.emptyStateCard}>
          <strong>No Hostel/Mess schedules configured yet.</strong>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setIsCreateHostelOpen(true)}
          >
            + Add First Hostel/Mess
          </button>
        </div>
      ) : !currentWeek ? (
        <div className={styles.emptyStateCard}>
          <strong>{currentHostel.hostelId} currently has no weekly schedules.</strong>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => setIsCreateWeekOpen(true)}
          >
            + Create First Week Schedule
          </button>
        </div>
      ) : (
        <>
          {/* Active Week Context & Actions Strip */}
          <div className={styles.weekSummaryStrip}>
            <div className={styles.weekSummaryLeft}>
              <div className={styles.weekSummaryTitleRow}>
                <h3 className={styles.weekSummaryTitle}>{currentWeek.weekLabel}</h3>
                {isViewingLiveWeek ? (
                  <span className={styles.liveBadge}>● Active Live Menu (Synced to Portals)</span>
                ) : (
                  <span className={styles.draftBadge}>Standby Rotation Week</span>
                )}
              </div>
              <p className={styles.weekSummarySub}>
                {currentHostel.hostelId} · {weekTotalDishes} dishes scheduled across 7 days & 4 meals
                {currentWeek.notes ? ` · ${currentWeek.notes}` : ""}
              </p>
            </div>

            <div className={styles.weekSummaryActions}>
              {!isViewingLiveWeek && (
                <button
                  type="button"
                  className={styles.darkBarBtnPrimary}
                  onClick={() => handleSetActiveWeek(currentWeek.weekId)}
                >
                  Set as Active Week
                </button>
              )}
              <button
                type="button"
                className={styles.darkBarBtn}
                onClick={() => setIsEditWeekOpen(true)}
              >
                Edit Week Details
              </button>
              <button
                type="button"
                className={styles.darkBarBtn}
                onClick={() => setIsCreateWeekOpen(true)}
              >
                Duplicate / New Week
              </button>
              <button
                type="button"
                className={styles.darkBarBtnDanger}
                onClick={() =>
                  setConfirmState({
                    kind: "delete-week",
                    hostelId: currentHostel.hostelId,
                    weekId: currentWeek.weekId,
                    weekLabel: currentWeek.weekLabel,
                  })
                }
              >
                Delete Week
              </button>
            </div>
          </div>

          {viewMode === "grid" ? (
            <WeeklyGridView
              week={currentWeek}
              todayDayKey={todayDayKey}
              searchQuery={searchQuery}
              onAddDishes={handleAddDishes}
              onEditDish={handleEditDish}
              onDeleteDish={handleDeleteDish}
              onOpenSlotModal={(day, mealType, dishes) =>
                setSlotModalTarget({ day, mealType, dishes })
              }
              onOpenDayTab={(day) => {
                setSelectedDay(day);
                setViewMode("tabs");
              }}
              onRequestClearSlot={(day, mealType, count) =>
                setConfirmState({
                  kind: "clear-slot",
                  hostelId: currentHostel.hostelId,
                  weekId: currentWeek.weekId,
                  day,
                  mealType,
                  count,
                })
              }
              onRequestClearDay={(day, count) =>
                setConfirmState({
                  kind: "clear-day",
                  hostelId: currentHostel.hostelId,
                  weekId: currentWeek.weekId,
                  day,
                  count,
                })
              }
            />
          ) : (
            <DayTabView
              week={currentWeek}
              selectedDay={selectedDay}
              todayDayKey={todayDayKey}
              searchQuery={searchQuery}
              onSelectDay={setSelectedDay}
              onAddDishes={handleAddDishes}
              onEditDish={handleEditDish}
              onDeleteDish={handleDeleteDish}
              onOpenSlotModal={(day, mealType, dishes) =>
                setSlotModalTarget({ day, mealType, dishes })
              }
              onRequestClearSlot={(day, mealType, count) =>
                setConfirmState({
                  kind: "clear-slot",
                  hostelId: currentHostel.hostelId,
                  weekId: currentWeek.weekId,
                  day,
                  mealType,
                  count,
                })
              }
              onRequestClearDay={(day, count) =>
                setConfirmState({
                  kind: "clear-day",
                  hostelId: currentHostel.hostelId,
                  weekId: currentWeek.weekId,
                  day,
                  count,
                })
              }
            />
          )}
        </>
      )}

      {/* Modals */}
      <CreateHostelModal
        isOpen={isCreateHostelOpen}
        hostels={hostels}
        submitting={saving}
        onClose={() => setIsCreateHostelOpen(false)}
        onSubmit={handleCreateHostel}
      />

      <CreateWeekModal
        isOpen={isCreateWeekOpen}
        hostel={currentHostel}
        allHostels={hostels}
        submitting={saving}
        onClose={() => setIsCreateWeekOpen(false)}
        onSubmit={handleCreateWeek}
      />

      <EditWeekModal
        isOpen={isEditWeekOpen}
        week={currentWeek}
        isActiveWeek={isViewingLiveWeek}
        submitting={saving}
        onClose={() => setIsEditWeekOpen(false)}
        onSubmit={handleEditWeek}
      />

      {slotModalTarget && currentHostel && currentWeek && (
        <MealSlotModal
          isOpen={true}
          hostelId={currentHostel.hostelId}
          weekId={currentWeek.weekId}
          day={slotModalTarget.day}
          mealType={slotModalTarget.mealType}
          initialDishes={slotModalTarget.dishes}
          submitting={saving}
          onClose={() => setSlotModalTarget(null)}
          onSaveDishes={handleSaveSlotDishes}
        />
      )}

      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmDialogProps.title}
        message={confirmDialogProps.message}
        confirmLabel={confirmDialogProps.confirmLabel}
        submitting={saving}
        onClose={() => setConfirmState(null)}
        onConfirm={handleConfirmDestructiveAction}
      />

      {toast && (
        <div
          className={`${styles.toastBanner} ${toast.isError ? styles.toastBannerError : ""}`}
          role="status"
        >
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
