"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./menuManagement.module.css";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  HostelMenuData,
  MEAL_TYPES,
  MealType,
  MenuWeekItem,
  WeekDaysMap,
} from "../../student/menu/menuSyncHelper";
import { fetchAllMenus, syncAllMenusApi } from "./menuApi";
import WeeklyGridView from "./components/WeeklyGridView";
import DayTabView from "./components/DayTabView";
import EditableSelect from "./components/EditableSelect";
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
  | null;

function cloneMenusList(list: HostelMenuData[]): HostelMenuData[] {
  return JSON.parse(JSON.stringify(list)) as HostelMenuData[];
}

function createEmptyDaysLocal(): WeekDaysMap {
  const days = {} as WeekDaysMap;
  for (const d of DAYS_OF_WEEK) {
    days[d] = { Breakfast: [], Lunch: [], Snacks: [], Dinner: [] };
  }
  return days;
}

function normalizeDishList(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const t = item.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

export default function AdminMenuManagementPage() {
  const [savedHostels, setSavedHostels] = useState<HostelMenuData[]>([]);
  const [hostels, setHostels] = useState<HostelMenuData[]>([]);
  const [pendingChangesCount, setPendingChangesCount] = useState(0);
  const [selectedHostelId, setSelectedHostelId] = useState<string>("");
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>("Mon");
  const [todayDayKey, setTodayDayKey] = useState<DayOfWeek | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
  const [editingPillWeek, setEditingPillWeek] = useState<{ weekId: string; draft: string } | null>(null);
  const [editingBannerWeek, setEditingBannerWeek] = useState<string | null>(null);
  const pillHandledRef = useRef(false);
  const bannerHandledRef = useRef(false);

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
      const { menus } = await fetchAllMenus();
      setSavedHostels(cloneMenusList(menus));
      setHostels(cloneMenusList(menus));
      setPendingChangesCount(0);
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

  const hasUnsavedChanges = useMemo(
    () =>
      pendingChangesCount > 0 ||
      JSON.stringify(hostels) !== JSON.stringify(savedHostels),
    [hostels, savedHostels, pendingChangesCount]
  );

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hasUnsavedChanges]);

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

  const updateDraftHostels = useCallback(
    (updater: (prev: HostelMenuData[]) => HostelMenuData[], hintMessage?: string) => {
      setHostels((prev) => updater(cloneMenusList(prev)));
      setPendingChangesCount((c) => c + 1);
      if (hintMessage) {
        showToast(hintMessage);
      }
    },
    [showToast]
  );

  const handleSaveAllChanges = async () => {
    setSaving(true);
    try {
      const { menus, source } = await syncAllMenusApi(hostels);
      setSavedHostels(cloneMenusList(menus));
      setHostels(cloneMenusList(menus));
      setPendingChangesCount(0);
      showToast(
        `Saved all changes to ${
          source === "mongodb" ? "MongoDB" : "Database"
        } & synced across Student and Mess Manager portals!`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save changes", true);
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardChanges = () => {
    const reverted = cloneMenusList(savedHostels);
    setHostels(reverted);
    setPendingChangesCount(0);
    if (
      reverted.length > 0 &&
      !reverted.some((h) => h.hostelId === selectedHostelId)
    ) {
      setSelectedHostelId(reverted[0].hostelId);
    }
    showToast("Discarded unsaved edits and restored saved database menu.");
  };

  const handleCreateHostel = async (payload: {
    hostelId: string;
    hostelName: string;
    linkedHallIds: string[];
    copyFromHostelId?: string;
    initialWeekId: string;
    initialWeekLabel: string;
  }) => {
    const cleanId = payload.hostelId.trim().toUpperCase();
    const cleanName = payload.hostelName.trim();
    if (hostels.some((h) => h.hostelId.toLowerCase() === cleanId.toLowerCase())) {
      throw new Error(`Hostel / Mess "${cleanId}" already exists.`);
    }

    let weeks: MenuWeekItem[] = [];
    let activeWeekId = payload.initialWeekId.trim() || "Week-01";
    if (payload.copyFromHostelId) {
      const sourceHostel = hostels.find(
        (h) => h.hostelId.toLowerCase() === payload.copyFromHostelId!.toLowerCase()
      );
      if (!sourceHostel) throw new Error(`Source hostel "${payload.copyFromHostelId}" not found.`);
      weeks = cloneMenusList([sourceHostel])[0].weeks.map((w) => ({
        ...w,
        updatedBy: "Dr. Neeraj Kumar (Admin)",
        updatedAt: new Date().toISOString(),
      }));
      activeWeekId = sourceHostel.activeWeekId || weeks[0]?.weekId || "Week-01";
    } else {
      weeks = [
        {
          weekId: activeWeekId,
          weekLabel: payload.initialWeekLabel.trim() || activeWeekId,
          notes: "",
          updatedBy: "Dr. Neeraj Kumar (Admin)",
          updatedAt: new Date().toISOString(),
          days: createEmptyDaysLocal(),
        },
      ];
    }

    const newHostel: HostelMenuData = {
      hostelId: cleanId,
      hostelName: cleanName,
      linkedHallIds: payload.linkedHallIds.length > 0 ? payload.linkedHallIds : [cleanId],
      activeWeekId,
      weeks,
    };

    updateDraftHostels(
      (prev) => [...prev, newHostel],
      `Staged new hostel "${cleanId}". Click Save Changes to persist.`
    );
    setSelectedHostelId(cleanId);
    setSelectedWeekId(activeWeekId);
    setIsCreateHostelOpen(false);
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
    const cleanWeekId = payload.weekId.trim();
    if (currentHostel.weeks.some((w) => w.weekId.toLowerCase() === cleanWeekId.toLowerCase())) {
      throw new Error(`Week "${cleanWeekId}" already exists under ${currentHostel.hostelId}.`);
    }

    let days = createEmptyDaysLocal();
    if (payload.duplicateFromWeekId) {
      const srcHostel = hostels.find(
        (h) =>
          h.hostelId.toLowerCase() ===
          (payload.duplicateFromHostelId || currentHostel.hostelId).toLowerCase()
      );
      const srcWeek = srcHostel?.weeks.find(
        (w) => w.weekId.toLowerCase() === payload.duplicateFromWeekId!.toLowerCase()
      );
      if (srcWeek) {
        days = JSON.parse(JSON.stringify(srcWeek.days)) as WeekDaysMap;
      }
    }

    const newWeek: MenuWeekItem = {
      weekId: cleanWeekId,
      weekLabel: payload.weekLabel.trim() || cleanWeekId,
      notes: payload.notes.trim(),
      updatedBy: "Dr. Neeraj Kumar (Admin)",
      updatedAt: new Date().toISOString(),
      days,
    };

    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          activeWeekId: payload.setAsActive || !h.activeWeekId ? cleanWeekId : h.activeWeekId,
          weeks: [...h.weeks, newWeek],
        };
      })
    );
    setSelectedWeekId(cleanWeekId);
    setIsCreateWeekOpen(false);
  };

  const handleEditWeek = async (payload: {
    newWeekId: string;
    weekLabel: string;
    notes: string;
    setAsActive: boolean;
  }) => {
    if (!currentHostel || !currentWeek) return;
    const cleanNewId = payload.newWeekId.trim();
    if (
      cleanNewId.toLowerCase() !== currentWeek.weekId.toLowerCase() &&
      currentHostel.weeks.some((w) => w.weekId.toLowerCase() === cleanNewId.toLowerCase())
    ) {
      throw new Error(`Week "${cleanNewId}" already exists.`);
    }

    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          activeWeekId: payload.setAsActive
            ? cleanNewId
            : h.activeWeekId === currentWeek.weekId
              ? cleanNewId
              : h.activeWeekId,
          weeks: h.weeks.map((w) =>
            w.weekId === currentWeek.weekId
              ? {
                  ...w,
                  weekId: cleanNewId,
                  weekLabel: payload.weekLabel.trim() || cleanNewId,
                  notes: payload.notes.trim(),
                  updatedBy: "Dr. Neeraj Kumar (Admin)",
                  updatedAt: new Date().toISOString(),
                }
              : w
          ),
        };
      })
    );
    setSelectedWeekId(cleanNewId);
    setIsEditWeekOpen(false);
  };

  const handleSetActiveWeek = (weekId: string) => {
    if (!currentHostel) return;
    updateDraftHostels((prev) =>
      prev.map((h) =>
        h.hostelId === currentHostel.hostelId
          ? {
              ...h,
              activeWeekId: weekId,
              weeks: h.weeks.map((w) =>
                w.weekId === weekId
                  ? { ...w, updatedBy: "Dr. Neeraj Kumar (Admin)", updatedAt: new Date().toISOString() }
                  : w
              ),
            }
          : h
      )
    );
  };

  const handleRenameHostelInline = async (hostelId: string, newLabel: string) => {
    const clean = newLabel.trim();
    if (!clean) return;
    if (
      clean.toLowerCase() !== hostelId.toLowerCase() &&
      hostels.some((h) => h.hostelId.toLowerCase() === clean.toLowerCase())
    ) {
      showToast(`Hostel / Mess "${clean}" already exists.`, true);
      return;
    }

    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId.toLowerCase() !== hostelId.toLowerCase()) return h;
        const linked = h.linkedHallIds.some((id) => id.toLowerCase() === clean.toLowerCase())
          ? h.linkedHallIds
          : [...h.linkedHallIds, clean];
        return {
          ...h,
          hostelId: clean,
          hostelName: clean,
          linkedHallIds: linked,
        };
      })
    );
    if (selectedHostelId.toLowerCase() === hostelId.toLowerCase()) {
      setSelectedHostelId(clean);
    }
  };

  const handleRenameWeekInline = async (weekId: string, newLabel: string) => {
    if (!currentHostel) return;
    const clean = newLabel.trim();
    if (!clean) return;
    updateDraftHostels((prev) =>
      prev.map((h) =>
        h.hostelId === currentHostel.hostelId
          ? {
              ...h,
              weeks: h.weeks.map((w) =>
                w.weekId === weekId
                  ? {
                      ...w,
                      weekLabel: clean,
                      updatedBy: "Dr. Neeraj Kumar (Admin)",
                      updatedAt: new Date().toISOString(),
                    }
                  : w
              ),
            }
          : h
      )
    );
  };

  const handleAddDishes = async (day: DayOfWeek, mealType: MealType, dishes: string[]) => {
    if (!currentHostel || !currentWeek || dishes.length === 0) return;
    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          weeks: h.weeks.map((w) => {
            if (w.weekId !== currentWeek.weekId) return w;
            const merged = normalizeDishList([...(w.days[day]?.[mealType] || []), ...dishes]);
            return {
              ...w,
              updatedBy: "Dr. Neeraj Kumar (Admin)",
              updatedAt: new Date().toISOString(),
              days: {
                ...w.days,
                [day]: {
                  ...w.days[day],
                  [mealType]: merged,
                },
              },
            };
          }),
        };
      })
    );
  };

  const handleEditDish = async (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    oldName: string,
    newName: string
  ) => {
    if (!currentHostel || !currentWeek) return;
    const cleanNew = newName.trim();
    if (!cleanNew || cleanNew === oldName) return;

    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          weeks: h.weeks.map((w) => {
            if (w.weekId !== currentWeek.weekId) return w;
            const existing = [...(w.days[day]?.[mealType] || [])];
            if (index < 0 || index >= existing.length) return w;
            existing[index] = cleanNew;
            return {
              ...w,
              updatedBy: "Dr. Neeraj Kumar (Admin)",
              updatedAt: new Date().toISOString(),
              days: {
                ...w.days,
                [day]: {
                  ...w.days[day],
                  [mealType]: normalizeDishList(existing),
                },
              },
            };
          }),
        };
      })
    );
  };

  const handleDeleteDish = async (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    _dishName: string
  ) => {
    if (!currentHostel || !currentWeek) return;
    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          weeks: h.weeks.map((w) => {
            if (w.weekId !== currentWeek.weekId) return w;
            const nextDishes = (w.days[day]?.[mealType] || []).filter((_, i) => i !== index);
            return {
              ...w,
              updatedBy: "Dr. Neeraj Kumar (Admin)",
              updatedAt: new Date().toISOString(),
              days: {
                ...w.days,
                [day]: {
                  ...w.days[day],
                  [mealType]: nextDishes,
                },
              },
            };
          }),
        };
      })
    );
  };

  const handleSaveSlotDishes = async (dishes: string[]) => {
    if (!currentHostel || !currentWeek || !slotModalTarget) return;
    const { day, mealType } = slotModalTarget;
    updateDraftHostels((prev) =>
      prev.map((h) => {
        if (h.hostelId !== currentHostel.hostelId) return h;
        return {
          ...h,
          weeks: h.weeks.map((w) => {
            if (w.weekId !== currentWeek.weekId) return w;
            return {
              ...w,
              updatedBy: "Dr. Neeraj Kumar (Admin)",
              updatedAt: new Date().toISOString(),
              days: {
                ...w.days,
                [day]: {
                  ...w.days[day],
                  [mealType]: normalizeDishList(dishes),
                },
              },
            };
          }),
        };
      })
    );
    setSlotModalTarget(null);
  };

  const handleConfirmDestructiveAction = async () => {
    if (!confirmState) return;
    if (confirmState.kind === "delete-week") {
      updateDraftHostels((prev) =>
        prev.map((h) => {
          if (h.hostelId !== confirmState.hostelId) return h;
          const remaining = h.weeks.filter((w) => w.weekId !== confirmState.weekId);
          const nextActive =
            h.activeWeekId === confirmState.weekId ? remaining[0]?.weekId || "" : h.activeWeekId;
          if (selectedWeekId === confirmState.weekId) {
            setSelectedWeekId(nextActive || remaining[0]?.weekId || "");
          }
          return { ...h, activeWeekId: nextActive, weeks: remaining };
        })
      );
    } else if (confirmState.kind === "delete-hostel") {
      const deletedId = confirmState.hostelId;
      updateDraftHostels((prev) => {
        const remaining = prev.filter((h) => h.hostelId !== deletedId);
        if (selectedHostelId === deletedId) {
          setSelectedHostelId(remaining[0]?.hostelId || "");
        }
        return remaining;
      });
    } else if (confirmState.kind === "clear-day") {
      updateDraftHostels((prev) =>
        prev.map((h) => {
          if (h.hostelId !== confirmState.hostelId) return h;
          return {
            ...h,
            weeks: h.weeks.map((w) =>
              w.weekId === confirmState.weekId
                ? {
                    ...w,
                    updatedBy: "Dr. Neeraj Kumar (Admin)",
                    updatedAt: new Date().toISOString(),
                    days: {
                      ...w.days,
                      [confirmState.day]: {
                        Breakfast: [],
                        Lunch: [],
                        Snacks: [],
                        Dinner: [],
                      },
                    },
                  }
                : w
            ),
          };
        })
      );
    } else if (confirmState.kind === "clear-slot") {
      updateDraftHostels((prev) =>
        prev.map((h) => {
          if (h.hostelId !== confirmState.hostelId) return h;
          return {
            ...h,
            weeks: h.weeks.map((w) =>
              w.weekId === confirmState.weekId
                ? {
                    ...w,
                    updatedBy: "Dr. Neeraj Kumar (Admin)",
                    updatedAt: new Date().toISOString(),
                    days: {
                      ...w.days,
                      [confirmState.day]: {
                        ...w.days[confirmState.day],
                        [confirmState.mealType]: [],
                      },
                    },
                  }
                : w
            ),
          };
        })
      );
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
    }
  }, [confirmState]);

  const isViewingLiveWeek =
    Boolean(currentHostel && currentWeek && currentHostel.activeWeekId === currentWeek.weekId);

  return (
    <div className={styles.pageContainer}>
      {/* Top Filter & Hierarchy Selector Card */}
      <div className={styles.filterCard}>
        <div className={styles.filterTopRow}>
          <div className={styles.selectorGroupRow}>
            <div className={styles.fieldBlock}>
              <label htmlFor="hostel-selector" className={styles.fieldLabel}>
                1. Hostel / Mess
              </label>
              <EditableSelect
                id="hostel-selector"
                options={hostels.map((h) => ({
                  id: h.hostelId,
                  label: h.hostelName || h.hostelId,
                }))}
                selectedId={currentHostel?.hostelId || ""}
                disabled={hostels.length === 0}
                onSelect={(id) => setSelectedHostelId(id)}
                onRename={handleRenameHostelInline}
              />
            </div>

            <div className={styles.fieldBlockCompact}>
              <label htmlFor="week-selector" className={styles.fieldLabel}>
                2. Rotating Week
              </label>
              <EditableSelect
                id="week-selector"
                options={(currentHostel?.weeks || []).map((w) => ({
                  id: w.weekId,
                  label: w.weekLabel || w.weekId,
                  badgeText: currentHostel?.activeWeekId === w.weekId ? "Active" : undefined,
                }))}
                selectedId={currentWeek?.weekId || ""}
                disabled={!currentHostel || currentHostel.weeks.length === 0}
                onSelect={(id) => setSelectedWeekId(id)}
                onRename={handleRenameWeekInline}
              />
            </div>
          </div>

          <div className={styles.actionButtonRow}>
            {hasUnsavedChanges && (
              <button
                type="button"
                className={styles.saveChangesBtn}
                disabled={saving}
                onClick={handleSaveAllChanges}
              >
                {saving ? "Saving..." : "✓ Save Changes"}
              </button>
            )}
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
              const isEditingPill = editingPillWeek?.weekId === w.weekId;

              if (isEditingPill && editingPillWeek) {
                return (
                  <input
                    key={w.weekId}
                    autoFocus
                    className={styles.weekPillInlineInput}
                    value={editingPillWeek.draft}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) =>
                      setEditingPillWeek({ weekId: w.weekId, draft: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (pillHandledRef.current) return;
                        pillHandledRef.current = true;
                        const nextName = editingPillWeek.draft.trim();
                        setEditingPillWeek(null);
                        if (nextName && nextName !== w.weekLabel) {
                          void handleRenameWeekInline(w.weekId, nextName);
                        }
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        pillHandledRef.current = true;
                        setEditingPillWeek(null);
                      }
                    }}
                    onBlur={() => {
                      if (pillHandledRef.current) return;
                      pillHandledRef.current = true;
                      const nextName = editingPillWeek.draft.trim();
                      setEditingPillWeek(null);
                      if (nextName && nextName !== w.weekLabel) {
                        void handleRenameWeekInline(w.weekId, nextName);
                      }
                    }}
                  />
                );
              }

              return (
                <button
                  key={w.weekId}
                  type="button"
                  title="Click to switch • Double-click to rename"
                  className={`${styles.weekPill} ${isSelected ? styles.weekPillActive : ""}`}
                  onClick={() => setSelectedWeekId(w.weekId)}
                  onDoubleClick={(e) => {
                    e.preventDefault();
                    pillHandledRef.current = false;
                    setEditingPillWeek({ weekId: w.weekId, draft: w.weekLabel || w.weekId });
                  }}
                >
                  <span>{w.weekLabel || w.weekId}</span>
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

      {/* Unsaved Draft Changes Sticky Save Bar */}
      {hasUnsavedChanges && (
        <div className={styles.unsavedBar} role="region" aria-label="Unsaved menu changes">
          <div className={styles.unsavedBarLeft}>
            <span className={styles.unsavedPulseDot} />
            <div>
              <div className={styles.unsavedTitle}>
                Unsaved Menu Changes ({pendingChangesCount > 0 ? `${pendingChangesCount} edit${pendingChangesCount === 1 ? "" : "s"}` : "Modified"})
              </div>
              <div className={styles.unsavedSub}>
                Click Save Changes to push your updates to the database, Student Portal, and Mess Manager Dashboard.
              </div>
            </div>
          </div>
          <div className={styles.unsavedActions}>
            <button
              type="button"
              className={styles.discardBtn}
              disabled={saving}
              onClick={handleDiscardChanges}
            >
              Discard
            </button>
            <button
              type="button"
              className={styles.saveChangesBtn}
              disabled={saving}
              onClick={handleSaveAllChanges}
            >
              {saving ? "Saving to DB..." : "✓ Save & Sync All Changes"}
            </button>
          </div>
        </div>
      )}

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
                {editingBannerWeek !== null ? (
                  <input
                    autoFocus
                    className={styles.weekBannerTitleInput}
                    value={editingBannerWeek}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setEditingBannerWeek(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (bannerHandledRef.current) return;
                        bannerHandledRef.current = true;
                        const nextName = editingBannerWeek.trim();
                        setEditingBannerWeek(null);
                        if (nextName && nextName !== currentWeek.weekLabel) {
                          void handleRenameWeekInline(currentWeek.weekId, nextName);
                        }
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        bannerHandledRef.current = true;
                        setEditingBannerWeek(null);
                      }
                    }}
                    onBlur={() => {
                      if (bannerHandledRef.current) return;
                      bannerHandledRef.current = true;
                      const nextName = editingBannerWeek.trim();
                      setEditingBannerWeek(null);
                      if (nextName && nextName !== currentWeek.weekLabel) {
                        void handleRenameWeekInline(currentWeek.weekId, nextName);
                      }
                    }}
                  />
                ) : (
                  <h3
                    className={styles.weekSummaryTitle}
                    style={{ cursor: "text" }}
                    title="Double-click to rename this week"
                    onDoubleClick={() => {
                      bannerHandledRef.current = false;
                      setEditingBannerWeek(currentWeek.weekLabel || currentWeek.weekId);
                    }}
                  >
                    {currentWeek.weekLabel}
                  </h3>
                )}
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
