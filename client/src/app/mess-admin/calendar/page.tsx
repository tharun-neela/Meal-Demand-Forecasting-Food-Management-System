"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  MapPin,
  Palmtree,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { loadDiningHalls } from "../dining-halls/diningHallsData";
import {
  buildMonthGrid,
  CALENDAR_STORAGE_KEY,
  CalendarEntry,
  CalendarEntryType,
  deleteCalendarEventFromDb,
  fetchCalendarEventsFromDb,
  formatReadableDate,
  FULL_WEEKDAY_NAMES,
  getDaysInMonth,
  INITIAL_CALENDAR_ENTRIES,
  MONTH_NAMES,
  saveCalendarEventToDb,
  SHORT_MONTH_NAMES,
  toDateKey,
  WEEKDAY_MON_FIRST,
} from "./calendarData";
import { useRealtimeSync } from "../../../lib/realtimeSync";

type FilterTab = "all" | CalendarEntryType;
type CalendarViewMode = "month" | "year";

interface TodayInfo {
  todayKey: string;
  year: number;
  month: number;
  day: number;
  shortMonth: string;
  fullLabel: string;
}

const DEFAULT_TODAY: TodayInfo = {
  todayKey: "",
  year: 2026,
  month: 11,
  day: 2,
  shortMonth: "DEC",
  fullLabel: "Wednesday, December 2, 2026",
};

function typeBadgeClasses(type: CalendarEntryType): {
  pill: string;
  dot: string;
  badge: string;
  label: string;
} {
  switch (type) {
    case "festival":
      return {
        pill: "bg-orange-50 text-[#c2410c] border-orange-200 hover:bg-orange-100/80",
        dot: "bg-[#f36f21]",
        badge: "bg-orange-50 text-[#c2410c] border-orange-200",
        label: "Festival",
      };
    case "holiday":
      return {
        pill: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/80",
        dot: "bg-rose-500",
        badge: "bg-rose-50 text-rose-700 border-rose-200",
        label: "Holiday",
      };
    case "exam":
      return {
        pill: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100/80",
        dot: "bg-purple-600",
        badge: "bg-purple-50 text-purple-700 border-purple-200",
        label: "Exam",
      };
    case "event":
      return {
        pill: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100/80",
        dot: "bg-blue-600",
        badge: "bg-blue-50 text-blue-700 border-blue-200",
        label: "Event",
      };
  }
}

function buildUpcomingYearOptions(currentYear: number): number[] {
  const out: number[] = [];
  for (let offset = 0; offset <= 5; offset++) {
    out.push(currentYear + offset);
  }
  return out;
}

export default function CalendarPage() {
  const [today, setToday] = useState<TodayInfo>(DEFAULT_TODAY);

  // Persisted calendar entries
  const [entries, setEntries] = useState<CalendarEntry[]>(INITIAL_CALENDAR_ENTRIES);
  const [diningHallOptions, setDiningHallOptions] = useState<string[]>([
    "All Dining Halls",
    "BH-01 Mess",
    "BH-02 Mess",
    "BH-03 Mess",
    "BH-04 Mess",
    "BH-05 Mess",
  ]);

  // Viewed Month & Year + Selected Day + Filter
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [viewedYearOverride, setViewedYear] = useState<number | null>(null);
  const [viewedMonthOverride, setViewedMonth] = useState<number | null>(null);
  const viewedYear = Math.max(today.year, viewedYearOverride ?? today.year);
  const viewedMonth = viewedMonthOverride ?? today.month;
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

  // Overflow List Modal (only opened when clicking "+N more..." on crowded days)
  const [overflowDateKey, setOverflowDateKey] = useState<string | null>(null);

  // Add / Edit Entry Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formType, setFormType] = useState<CalendarEntryType>("event");
  const [formTime, setFormTime] = useState("All Day");
  const [formDiningHall, setFormDiningHall] = useState("All Dining Halls");
  const [formDescription, setFormDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const persistEntries = useCallback((next: CalendarEntry[]) => {
    setEntries(next);
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const refreshCalendarFromDb = useCallback(async () => {
    try {
      const dbList = await fetchCalendarEventsFromDb();
      if (dbList.length > 0) {
        persistEntries(dbList);
        return;
      }
      persistEntries([]);
    } catch {
      // Fallback to localStorage snapshot if offline
      try {
        const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setEntries(parsed);
          }
        }
      } catch {
        // keep defaults
      }
    }
  }, [persistEntries]);

  useRealtimeSync(["calendar", "diningHalls"], () => {
    void refreshCalendarFromDb();
    const halls = loadDiningHalls().map((h) => h.name);
    if (halls.length > 0) {
      setDiningHallOptions(["All Dining Halls", ...halls]);
    }
  });

  // Hydrate live clock date, persisted entries & dining halls strictly on client after mount
  useEffect(() => {
    let active = true;

    const loadClientData = async () => {
      await Promise.resolve();
      if (!active) return;

      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const d = now.getDate();
      setToday({
        todayKey: toDateKey(y, m, d),
        year: y,
        month: m,
        day: d,
        shortMonth: SHORT_MONTH_NAMES[m] ?? "DEC",
        fullLabel: `${FULL_WEEKDAY_NAMES[now.getDay()]}, ${MONTH_NAMES[m]} ${d}, ${y}`,
      });

      await refreshCalendarFromDb();
      if (!active) return;

      const halls = loadDiningHalls().map((h) => h.name);
      if (active && halls.length > 0) {
        setDiningHallOptions(["All Dining Halls", ...halls]);
      }
    };

    void loadClientData();

    const handleHallsChange = () => {
      const halls = loadDiningHalls().map((h) => h.name);
      if (halls.length > 0) {
        setDiningHallOptions(["All Dining Halls", ...halls]);
      }
    };
    window.addEventListener("diningHallsUpdated", handleHallsChange);
    return () => {
      active = false;
      window.removeEventListener("diningHallsUpdated", handleHallsChange);
    };
  }, [refreshCalendarFromDb]);

  // Close modals on Escape
  useEffect(() => {
    if (!overflowDateKey && !isFormOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isFormOpen) setIsFormOpen(false);
        else setOverflowDateKey(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overflowDateKey, isFormOpen]);

  // Filtered entries
  const filteredEntries = useMemo(() => {
    if (activeFilter === "all") return entries;
    return entries.filter((item) => item.type === activeFilter);
  }, [entries, activeFilter]);

  // Group filtered entries by YYYY-MM-DD
  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const item of filteredEntries) {
      const existing = map.get(item.date);
      if (existing) existing.push(item);
      else map.set(item.date, [item]);
    }
    return map;
  }, [filteredEntries]);

  // Category Counts
  const counts = useMemo(() => {
    let eventCount = 0;
    let holidayCount = 0;
    let festivalCount = 0;
    let examCount = 0;
    for (const item of entries) {
      if (item.type === "event") eventCount++;
      else if (item.type === "holiday") holidayCount++;
      else if (item.type === "festival") festivalCount++;
      else if (item.type === "exam") examCount++;
    }
    return {
      all: entries.length,
      event: eventCount,
      holiday: holidayCount,
      festival: festivalCount,
      exam: examCount,
    };
  }, [entries]);

  const monthGridCells = useMemo(
    () => buildMonthGrid(viewedYear, viewedMonth),
    [viewedYear, viewedMonth]
  );

  // Only current year and upcoming years
  const yearOptions = useMemo(
    () => buildUpcomingYearOptions(today.year),
    [today.year]
  );

  const daysInViewedMonth = useMemo(
    () => getDaysInMonth(viewedYear, viewedMonth),
    [viewedYear, viewedMonth]
  );

  const isAtEarliestPeriod =
    viewedYear <= today.year && (viewMode === "year" || viewedMonth === 0);

  const overflowEntries = useMemo(() => {
    if (!overflowDateKey) return [];
    return entriesByDate.get(overflowDateKey) ?? [];
  }, [entriesByDate, overflowDateKey]);

  const handlePrev = () => {
    if (isAtEarliestPeriod) return;
    if (viewMode === "year") {
      setViewedYear(Math.max(today.year, viewedYear - 1));
      return;
    }
    if (viewedMonth === 0) {
      if (viewedYear > today.year) {
        setViewedYear(viewedYear - 1);
        setViewedMonth(11);
      }
    } else {
      setViewedMonth(viewedMonth - 1);
    }
  };

  const handleNext = () => {
    const maxYear = today.year + 5;
    if (viewMode === "year") {
      setViewedYear(Math.min(maxYear, viewedYear + 1));
      return;
    }
    if (viewedMonth === 11) {
      if (viewedYear < maxYear) {
        setViewedYear(viewedYear + 1);
        setViewedMonth(0);
      }
    } else {
      setViewedMonth(viewedMonth + 1);
    }
  };

  const handleGoToday = () => {
    setViewedYear(null);
    setViewedMonth(null);
    if (today.todayKey) setSelectedDateKey(today.todayKey);
  };

  const openAddModal = (presetDate?: string) => {
    const fallbackDate =
      presetDate ||
      selectedDateKey ||
      today.todayKey ||
      toDateKey(viewedYear, viewedMonth, 1);
    setEditingEntryId(null);
    setFormTitle("");
    setFormDate(fallbackDate);
    setFormType(activeFilter !== "all" ? activeFilter : "event");
    setFormTime("All Day");
    setFormDiningHall("All Dining Halls");
    setFormDescription("");
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (entry: CalendarEntry) => {
    setOverflowDateKey(null);
    setEditingEntryId(entry.id);
    setFormTitle(entry.title);
    setFormDate(entry.date);
    setFormType(entry.type);
    setFormTime(entry.time || "All Day");
    setFormDiningHall(entry.diningHall || "All Dining Halls");
    setFormDescription(entry.description || "");
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError("Please enter a title for the entry.");
      return;
    }
    if (!formDate) {
      setFormError("Please select a date.");
      return;
    }

    const draft: CalendarEntry = {
      id:
        editingEntryId ||
        `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: formTitle.trim(),
      date: formDate,
      type: formType,
      time: formTime.trim() || "All Day",
      diningHall: formDiningHall,
      description: formDescription.trim(),
    };

    let saved = draft;
    try {
      saved = await saveCalendarEventToDb(draft);
    } catch {
      // keep optimistic draft when offline
    }

    if (editingEntryId) {
      persistEntries(
        entries.map((item) => (item.id === editingEntryId ? saved : item))
      );
    } else {
      persistEntries([...entries, saved]);
    }

    const [yStr, mStr] = formDate.split("-");
    const targetY = Number(yStr);
    const targetM = Number(mStr) - 1;
    if (!Number.isNaN(targetY) && !Number.isNaN(targetM)) {
      setViewedYear(Math.max(today.year, targetY));
      setViewedMonth(targetM);
      setSelectedDateKey(formDate);
    }

    setIsFormOpen(false);
  };

  const handleDeleteEntry = async (id: string) => {
    persistEntries(entries.filter((item) => item.id !== id));
    if (editingEntryId === id) {
      setIsFormOpen(false);
      setEditingEntryId(null);
    }
    try {
      await deleteCalendarEventFromDb(id);
    } catch {
      // ignore offline
    }
  };

  const dateRangeSubtitle =
    viewMode === "year"
      ? `Jan 1, ${viewedYear} – Dec 31, ${viewedYear}`
      : `${MONTH_NAMES[viewedMonth].slice(0, 3)} 1, ${viewedYear} – ${MONTH_NAMES[
          viewedMonth
        ].slice(0, 3)} ${daysInViewedMonth}, ${viewedYear}`;

  return (
    <div className="min-h-[calc(100vh-82px)] w-full bg-[#f8fafc]">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-8">
        {/* Top Row: Segmented Filter Tabs (Left) + Live Current Date Pill (Right) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
            role="tablist"
            aria-label="Filter calendar entries"
          >
            {(
              [
                { id: "all", label: "All entries", count: counts.all },
                { id: "event", label: "Events", count: counts.event },
                { id: "holiday", label: "Holidays", count: counts.holiday },
                { id: "festival", label: "Festivals", count: counts.festival },
                { id: "exam", label: "Exams", count: counts.exam },
              ] as Array<{ id: FilterTab; label: string; count: number }>
            ).map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50/80 px-3.5 py-2 text-xs font-semibold text-[#c2410c]">
            <Calendar className="h-3.5 w-3.5 text-[#f36f21]" />
            <span>Today: {today.fullLabel}</span>
          </div>
        </div>

        {/* Main Calendar Container Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {/* Calendar Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-3.5 sm:px-5">
            {/* Left: Mini Current Date Tile + Month/Year Selectors & Range */}
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={handleGoToday}
                title="Jump to current date"
                className="flex h-12 w-12 shrink-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-center shadow-2xs transition hover:border-orange-300"
              >
                <span className="w-full bg-[#f36f21] py-0.5 text-[10px] font-bold tracking-wider text-white uppercase">
                  {today.shortMonth}
                </span>
                <span className="flex flex-1 items-center justify-center text-base font-extrabold text-slate-900 tabular-nums">
                  {today.day}
                </span>
              </button>

              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  {viewMode === "month" && (
                    <div className="relative inline-flex items-center">
                      <select
                        aria-label="Select month"
                        value={viewedMonth}
                        onChange={(e) => setViewedMonth(Number(e.target.value))}
                        className="cursor-pointer appearance-none rounded-lg py-0.5 pr-6 pl-1 text-lg font-bold tracking-tight text-slate-900 transition hover:bg-slate-100 focus:outline-none"
                      >
                        {MONTH_NAMES.map((mName, idx) => (
                          <option key={mName} value={idx}>
                            {mName}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-1 h-4 w-4 text-slate-400" />
                    </div>
                  )}

                  <div className="relative inline-flex items-center">
                    <select
                      aria-label="Select year"
                      value={viewedYear}
                      onChange={(e) => setViewedYear(Number(e.target.value))}
                      className="cursor-pointer appearance-none rounded-lg py-0.5 pr-6 pl-1 text-lg font-bold tracking-tight text-slate-900 transition hover:bg-slate-100 focus:outline-none"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-1 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <span className="pl-1 text-xs font-medium text-slate-500">
                  {dateRangeSubtitle}
                </span>
              </div>
            </div>

            {/* Right: Legend + Prev/Today/Next + Month/Year View + Add Event */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="hidden items-center gap-3 pr-2 text-xs font-medium text-slate-600 xl:flex">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-blue-600" />
                  Events
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Holidays
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#f36f21]" />
                  Festivals
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-purple-600" />
                  Exams
                </span>
              </div>

              <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={isAtEarliestPeriod}
                  aria-label={viewMode === "year" ? "Previous year" : "Previous month"}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center border-r border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleGoToday}
                  className="h-9 cursor-pointer border-r border-slate-200 px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label={viewMode === "year" ? "Next year" : "Next month"}
                  className="flex h-9 w-9 cursor-pointer items-center justify-center text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="relative flex items-center">
                <select
                  aria-label="Calendar view mode"
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as CalendarViewMode)}
                  className="h-9 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pr-8 pl-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 focus:border-[#f36f21] focus:outline-none"
                >
                  <option value="month">Month view</option>
                  <option value="year">Year view</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-400" />
              </div>

              <button
                type="button"
                onClick={() => openAddModal()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#d95811]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Event</span>
              </button>
            </div>
          </div>

          {/* MONTH VIEW */}
          {viewMode === "month" ? (
            <div className="overflow-x-auto">
              <div className="min-w-[760px]">
                {/* Weekday Header Row (Mon - Sun) */}
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                  {WEEKDAY_MON_FIRST.map((dayName) => (
                    <div
                      key={dayName}
                      className="border-r border-slate-200/70 py-2.5 text-center text-xs font-semibold text-slate-500 last:border-r-0"
                    >
                      {dayName}
                    </div>
                  ))}
                </div>

                {/* 42-Cell Calendar Grid */}
                <div className="grid grid-cols-7">
                  {monthGridCells.map((cell, idx) => {
                    const cellItems = entriesByDate.get(cell.dateKey) ?? [];
                    const isToday = Boolean(
                      today.todayKey && cell.dateKey === today.todayKey
                    );
                    const isSelected = selectedDateKey === cell.dateKey;
                    const isLastRow = idx >= 35;
                    const visibleItems = cellItems.slice(0, 3);
                    const overflowCount = cellItems.length - visibleItems.length;

                    return (
                      <div
                        key={cell.dateKey}
                        onClick={() => setSelectedDateKey(cell.dateKey)}
                        className={`group relative flex min-h-[124px] cursor-pointer flex-col border-slate-200/80 p-2 transition-colors ${
                          idx % 7 !== 6 ? "border-r" : ""
                        } ${!isLastRow ? "border-b" : ""} ${
                          isSelected
                            ? "ring-2 ring-inset ring-[#f36f21]/70"
                            : ""
                        } ${
                          !cell.isCurrentMonth
                            ? "bg-slate-50/75 text-slate-400 hover:bg-slate-100/70"
                            : isToday
                            ? "bg-orange-50/35 hover:bg-orange-50/60"
                            : "bg-white hover:bg-slate-50/80"
                        }`}
                      >
                        {/* Date Header Row */}
                        <div className="mb-1.5 flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${
                              isToday
                                ? "bg-[#f36f21] font-bold text-white shadow-2xs"
                                : cell.isCurrentMonth
                                ? "text-slate-800"
                                : "text-slate-400"
                            }`}
                          >
                            {cell.day}
                          </span>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openAddModal(cell.dateKey);
                            }}
                            title={`Add entry on ${cell.dateKey}`}
                            aria-label={`Add entry on ${cell.dateKey}`}
                            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-orange-100 hover:text-[#c2410c]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Stacked Event / Holiday / Festival / Exam Pills */}
                        <div className="flex flex-col gap-1">
                          {visibleItems.map((entry) => {
                            const theme = typeBadgeClasses(entry.type);
                            return (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(entry);
                                }}
                                title={`${theme.label}: ${entry.title} (click to edit or delete)`}
                                className={`flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-left text-[11px] font-medium transition ${theme.pill}`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${theme.dot}`}
                                  />
                                  <span className="truncate font-semibold">
                                    {entry.title}
                                  </span>
                                </span>
                                {entry.time && (
                                  <span className="shrink-0 text-[10px] opacity-75">
                                    {entry.time}
                                  </span>
                                )}
                              </button>
                            );
                          })}

                          {overflowCount > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOverflowDateKey(cell.dateKey);
                              }}
                              className="w-fit cursor-pointer px-1 pt-0.5 text-left text-[11px] font-semibold text-slate-500 hover:text-[#f36f21]"
                            >
                              +{overflowCount} more...
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* YEAR VIEW — All 12 Months of Selected Current / Upcoming Year */
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:p-5">
              {MONTH_NAMES.map((monthName, monthIdx) => {
                const miniCells = buildMonthGrid(viewedYear, monthIdx);
                const isCurrentMonthCard =
                  viewedYear === today.year && monthIdx === today.month;

                return (
                  <div
                    key={monthName}
                    className={`flex flex-col rounded-xl border p-3.5 transition ${
                      isCurrentMonthCard
                        ? "border-orange-300 bg-orange-50/20"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setViewedMonth(monthIdx);
                          setViewMode("month");
                        }}
                        className="cursor-pointer text-sm font-bold text-slate-900 transition hover:text-[#f36f21]"
                      >
                        {monthName} {viewedYear}
                      </button>

                      {isCurrentMonthCard && (
                        <span className="rounded-full bg-[#f36f21] px-2 py-0.5 text-[10px] font-bold text-white">
                          Current
                        </span>
                      )}
                    </div>

                    {/* Mini Weekday Header */}
                    <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-slate-400">
                      {["M", "T", "W", "T", "F", "S", "S"].map((w, idx) => (
                        <span key={`${monthName}-w-${idx}`}>{w}</span>
                      ))}
                    </div>

                    {/* Mini 42-day grid */}
                    <div className="grid grid-cols-7 gap-y-0.5 text-center">
                      {miniCells.map((cell) => {
                        const dayItems = entriesByDate.get(cell.dateKey) ?? [];
                        const isTodayCell = Boolean(
                          today.todayKey && cell.dateKey === today.todayKey
                        );
                        const hasHoliday = dayItems.some(
                          (i) => i.type === "holiday"
                        );
                        const hasFestival = dayItems.some(
                          (i) => i.type === "festival"
                        );
                        const hasEvent = dayItems.some((i) => i.type === "event");
                        const hasExam = dayItems.some((i) => i.type === "exam");

                        return (
                          <button
                            key={`${monthName}-${cell.dateKey}`}
                            type="button"
                            onClick={() => {
                              setViewedYear(Math.max(today.year, cell.year));
                              setViewedMonth(cell.month);
                              setSelectedDateKey(cell.dateKey);
                              setViewMode("month");
                            }}
                            title={
                              dayItems.length > 0
                                ? dayItems.map((i) => i.title).join(", ")
                                : cell.dateKey
                            }
                            className={`relative mx-auto flex h-7 w-7 cursor-pointer flex-col items-center justify-center rounded-lg text-[11px] font-medium tabular-nums transition ${
                              !cell.isCurrentMonth
                                ? "text-slate-300 hover:bg-slate-100"
                                : isTodayCell
                                ? "bg-[#f36f21] font-bold text-white"
                                : dayItems.length > 0
                                ? "bg-slate-100 font-semibold text-slate-900 hover:bg-orange-100"
                                : "text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            <span>{cell.day}</span>
                            {dayItems.length > 0 && !isTodayCell && (
                              <span className="mt-0.5 flex gap-0.5">
                                {hasFestival && (
                                  <span className="h-1 w-1 rounded-full bg-[#f36f21]" />
                                )}
                                {hasHoliday && (
                                  <span className="h-1 w-1 rounded-full bg-rose-500" />
                                )}
                                {hasEvent && (
                                  <span className="h-1 w-1 rounded-full bg-blue-600" />
                                )}
                                {hasExam && (
                                  <span className="h-1 w-1 rounded-full bg-purple-600" />
                                )}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Overflow List Modal (only shown when clicking "+N more..." on crowded day) */}
      {overflowDateKey && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          onClick={() => setOverflowDateKey(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {formatReadableDate(overflowDateKey)}
                </h2>
                <p className="text-xs text-slate-500">
                  {overflowEntries.length} scheduled items
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOverflowDateKey(null)}
                aria-label="Close day list"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto p-5">
              {overflowEntries.map((item) => {
                const theme = typeBadgeClasses(item.type);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${theme.badge}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${theme.dot}`}
                            />
                            {theme.label}
                          </span>
                          {item.time && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <Clock className="h-3 w-3" />
                              {item.time}
                            </span>
                          )}
                          {item.diningHall && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                              <MapPin className="h-3 w-3" />
                              {item.diningHall}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {item.title}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit"
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(item.id)}
                          title="Delete"
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.description && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setOverflowDateKey(null)}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const dt = overflowDateKey;
                  setOverflowDateKey(null);
                  openAddModal(dt);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add to This Day</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit / Delete Calendar Entry Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          onClick={() => setIsFormOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {editingEntryId
                  ? "Edit or Delete Entry"
                  : "Add Event, Holiday, Festival or Exam"}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry}>
              <div className="flex flex-col gap-4 p-5">
                {formError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                    {formError}
                  </div>
                )}

                {/* Entry Category */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                    Entry Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: "event", label: "Event", Icon: CalendarDays },
                        { id: "holiday", label: "Holiday", Icon: Palmtree },
                        { id: "festival", label: "Festival", Icon: Sparkles },
                        { id: "exam", label: "Exam", Icon: GraduationCap },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = formType === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFormType(id)}
                          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition ${
                            active
                              ? "border-[#f36f21] bg-orange-50 text-[#c2410c] ring-2 ring-[#f36f21]/15"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Title */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="cal-entry-title"
                    className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                  >
                    Title *
                  </label>
                  <input
                    id="cal-entry-title"
                    type="text"
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. Republic Day Holiday, Diwali Dinner, End-Term Exam"
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                  />
                </div>

                {/* Date & Time Row */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="cal-entry-date"
                      className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                    >
                      Date *
                    </label>
                    <input
                      id="cal-entry-date"
                      type="date"
                      min={toDateKey(today.year, 0, 1)}
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="cal-entry-time"
                      className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                    >
                      Timing
                    </label>
                    <input
                      id="cal-entry-time"
                      type="text"
                      value={formTime}
                      onChange={(e) => setFormTime(e.target.value)}
                      placeholder="e.g. All Day or 07:30 PM"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Dining Hall Scope */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="cal-entry-hall"
                    className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                  >
                    Dining Hall Scope
                  </label>
                  <div className="relative flex items-center">
                    <select
                      id="cal-entry-hall"
                      value={formDiningHall}
                      onChange={(e) => setFormDiningHall(e.target.value)}
                      className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                    >
                      {diningHallOptions.map((hall) => (
                        <option key={hall} value={hall}>
                          {hall}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="cal-entry-desc"
                    className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                  >
                    Notes / Description
                  </label>
                  <textarea
                    id="cal-entry-desc"
                    rows={3}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Optional details about special menu, adjusted meal timings, or exam schedule..."
                    className="w-full resize-none rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3.5">
                <div>
                  {editingEntryId && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(editingEntryId)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="cursor-pointer rounded-lg bg-[#f36f21] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                  >
                    {editingEntryId ? "Save Changes" : "Add to Calendar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
