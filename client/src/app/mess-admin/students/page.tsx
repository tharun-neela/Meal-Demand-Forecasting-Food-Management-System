"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Hash,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  User,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { downloadXlsx } from "@/lib/excelExport";
import ModalPortal from "@/components/ModalPortal";
import { loadDiningHalls } from "../dining-halls/diningHallsData";
import {
  addStudentOnServer,
  clearAllStoredStudents,
  DEFAULT_STUDENTS,
  deleteAllStudentsOnServer,
  deleteSingleStudentOnServer,
  fetchAndSyncStudentsFromServer,
  loadStoredStudents,
  MEAL_PLAN_DETAILS,
  MEAL_TYPE_OPTIONS,
  MealPlanType,
  restoreDefaultStudentsOnServer,
  restoreStoredStudents,
  saveStoredStudents,
  StudentRecord,
  updateStudentOnServer,
} from "./studentsData";

type SortField = "registrationNo" | "name" | "hostel" | "diningHall" | "mealType";
type SortDirection = "asc" | "desc";
type EditableField =
  | "registrationNo"
  | "name"
  | "hostel"
  | "diningHall"
  | "mealType";

function mealBadgeStyle(mealType: MealPlanType): string {
  switch (mealType) {
    case "4 Meal":
      return "bg-orange-50 text-[#c2410c] border-orange-200";
    case "3 Meal":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "2 Meal":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
}

export default function StudentsPage() {
  const [students, setStudents] = useState<StudentRecord[]>(DEFAULT_STUDENTS);
  const [configuredHalls, setConfiguredHalls] = useState<string[]>([
    "BH-01 Mess",
    "BH-02 Mess",
    "BH-03 Mess",
    "BH-04 Mess",
    "BH-05 Mess",
  ]);

  // Search & Filter State
  const [regSearch, setRegSearch] = useState("");
  const [mealTypeFilter, setMealTypeFilter] = useState<string>("all");
  const [hostelFilter, setHostelFilter] = useState<string>("all");
  const [diningHallFilter, setDiningHallFilter] = useState<string>("all");

  // Sorting State
  const [sortField, setSortField] = useState<SortField>("registrationNo");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");

  // Modals State
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<StudentRecord | null>(null);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Add Student Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newRegNo, setNewRegNo] = useState("");
  const [newName, setNewName] = useState("");
  const [newHostel, setNewHostel] = useState("BH-01");
  const [newDiningHall, setNewDiningHall] = useState("BH-01 Mess");
  const [newMealType, setNewMealType] = useState<MealPlanType>("4 Meal");
  const [addError, setAddError] = useState<string | null>(null);

  // Double-Click Inline Edit State
  const [editingCell, setEditingCell] = useState<{
    registrationNo: string;
    field: EditableField;
  } | null>(null);
  const [editValue, setEditValue] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const rowClickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelEditRef = useRef(false);
  const isCommittingRef = useRef(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 4500);
  }, []);

  useEffect(() => {
    let active = true;

    const syncData = async () => {
      await Promise.resolve();
      if (!active) return;

      const hallNames = loadDiningHalls().map((h) => h.name);
      if (hallNames.length > 0) {
        setConfiguredHalls(hallNames);
      }

      setStudents(loadStoredStudents());

      const synced = await fetchAndSyncStudentsFromServer(hallNames);
      if (active) {
        setStudents(synced.data);
      }
    };

    void syncData();

    const handleHallsUpdated = () => {
      const updated = loadDiningHalls().map((h) => h.name);
      if (updated.length > 0) setConfiguredHalls(updated);
    };

    const handleStudentsUpdated = () => {
      setStudents(loadStoredStudents());
    };

    window.addEventListener("diningHallsUpdated", handleHallsUpdated);
    window.addEventListener("studentsUpdated", handleStudentsUpdated);
    window.addEventListener("storage", handleStudentsUpdated);
    return () => {
      active = false;
      if (rowClickTimerRef.current) clearTimeout(rowClickTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      window.removeEventListener("diningHallsUpdated", handleHallsUpdated);
      window.removeEventListener("studentsUpdated", handleStudentsUpdated);
      window.removeEventListener("storage", handleStudentsUpdated);
    };
  }, []);

  // Close modals on Escape
  useEffect(() => {
    if (!selectedStudent && !studentToDelete && !isDeleteAllOpen && !isAddOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedStudent(null);
        setStudentToDelete(null);
        setIsDeleteAllOpen(false);
        setIsAddOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStudent, studentToDelete, isDeleteAllOpen, isAddOpen]);

  // Derived filter options
  const hostelOptions = useMemo(() => {
    const set = new Set<string>(students.map((s) => s.hostel));
    return Array.from(set).sort();
  }, [students]);

  const diningHallOptions = useMemo(() => {
    const set = new Set<string>([
      ...configuredHalls,
      ...students.map((s) => s.diningHall),
    ]);
    return Array.from(set).sort();
  }, [configuredHalls, students]);

  // Filtered and Sorted Students
  const filteredStudents = useMemo(() => {
    const query = regSearch.trim().toLowerCase();

    const list = students.filter((student) => {
      if (
        query &&
        !student.registrationNo.toLowerCase().includes(query) &&
        !student.name.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (mealTypeFilter !== "all" && student.mealType !== mealTypeFilter) {
        return false;
      }
      if (hostelFilter !== "all" && student.hostel !== hostelFilter) {
        return false;
      }
      if (diningHallFilter !== "all" && student.diningHall !== diningHallFilter) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const valA = a[sortField].toLowerCase();
      const valB = b[sortField].toLowerCase();
      const cmp = valA.localeCompare(valB, undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [
    students,
    regSearch,
    mealTypeFilter,
    hostelFilter,
    diningHallFilter,
    sortField,
    sortDir,
  ]);

  const hasActiveFilters =
    regSearch.trim().length > 0 ||
    mealTypeFilter !== "all" ||
    hostelFilter !== "all" ||
    diningHallFilter !== "all";

  const handleResetFilters = () => {
    setRegSearch("");
    setMealTypeFilter("all");
    setHostelFilter("all");
    setDiningHallFilter("all");
  };

  const handleExportExcel = () => {
    if (filteredStudents.length === 0) return;
    const today = new Date().toISOString().split("T")[0];
    downloadXlsx(
      `Student_Records_${today}.xlsx`,
      filteredStudents,
      [
        { header: "Registration No", accessor: (s) => s.registrationNo, minWidth: 16 },
        { header: "Name", accessor: (s) => s.name, minWidth: 22 },
        { header: "Hostel", accessor: (s) => s.hostel, minWidth: 12 },
        { header: "Dining Hall", accessor: (s) => s.diningHall, minWidth: 16 },
        { header: "Meal Type", accessor: (s) => s.mealType, minWidth: 14 },
      ],
      "Students"
    );
  };

  const startInlineEdit = (
    student: StudentRecord,
    field: EditableField,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (rowClickTimerRef.current) {
      clearTimeout(rowClickTimerRef.current);
      rowClickTimerRef.current = null;
    }
    cancelEditRef.current = false;
    isCommittingRef.current = false;
    setEditingCell({ registrationNo: student.registrationNo, field });
    setEditValue(student[field]);
  };

  const handleRowSingleClick = (student: StudentRecord) => {
    if (editingCell) return;
    if (rowClickTimerRef.current) clearTimeout(rowClickTimerRef.current);
    rowClickTimerRef.current = setTimeout(() => {
      setSelectedStudent(student);
      rowClickTimerRef.current = null;
    }, 220);
  };

  const commitInlineEdit = async (overrideValue?: string) => {
    if (!editingCell || isCommittingRef.current) return;
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      setEditingCell(null);
      return;
    }

    isCommittingRef.current = true;
    const { registrationNo: originalRegNo, field } = editingCell;
    const trimmed = (overrideValue !== undefined ? overrideValue : editValue).trim();

    const target = students.find((s) => s.registrationNo === originalRegNo);
    if (!target) {
      setEditingCell(null);
      isCommittingRef.current = false;
      return;
    }

    if (!trimmed) {
      showFeedback("error", `${field} cannot be empty.`);
      setEditingCell(null);
      isCommittingRef.current = false;
      return;
    }

    if (trimmed === target[field]) {
      setEditingCell(null);
      isCommittingRef.current = false;
      return;
    }

    if (field === "registrationNo") {
      const duplicate = students.some(
        (s) =>
          s.registrationNo !== originalRegNo &&
          s.registrationNo.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        showFeedback(
          "error",
          `Registration No "${trimmed}" is already assigned to another student.`
        );
        setEditingCell(null);
        isCommittingRef.current = false;
        return;
      }
    }

    const patch: Partial<StudentRecord> = {
      [field]: field === "mealType" ? (trimmed as MealPlanType) : trimmed,
    };

    try {
      const updated = await updateStudentOnServer(originalRegNo, patch);
      const nextList = students.map((s) =>
        s.registrationNo === originalRegNo ? updated : s
      );
      setStudents(nextList);
      saveStoredStudents(nextList);
      setEditingCell(null);

      if (field === "registrationNo") {
        showFeedback(
          "success",
          `Updated Registration No from ${originalRegNo} to ${updated.registrationNo}. Previous Reg No (${originalRegNo}) can no longer log in.`
        );
      } else {
        const label =
          field === "name"
            ? "Name"
            : field === "hostel"
            ? "Hostel"
            : field === "diningHall"
            ? "Dining Hall"
            : "Meal Plan";
        showFeedback(
          "success",
          `Updated ${label} for ${updated.name} (${updated.registrationNo}).`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save changes.";
      if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network")) {
        const localUpdated: StudentRecord = { ...target, ...patch };
        const nextList = students.map((s) =>
          s.registrationNo === originalRegNo ? localUpdated : s
        );
        setStudents(nextList);
        saveStoredStudents(nextList);
        setEditingCell(null);
        showFeedback(
          "success",
          `Updated ${localUpdated.name} (${localUpdated.registrationNo}) locally.`
        );
      } else {
        showFeedback("error", msg);
        setEditingCell(null);
      }
    } finally {
      isCommittingRef.current = false;
    }
  };

  const handleConfirmDeleteSingle = async () => {
    if (!studentToDelete) return;
    setIsDeleting(true);
    const victim = studentToDelete;

    try {
      await deleteSingleStudentOnServer(victim.registrationNo);
    } catch {
      // Proceed locally if server unreachable
    }

    const nextList = students.filter(
      (s) => s.registrationNo.toLowerCase() !== victim.registrationNo.toLowerCase()
    );
    setStudents(nextList);
    saveStoredStudents(nextList);

    if (selectedStudent?.registrationNo === victim.registrationNo) {
      setSelectedStudent(null);
    }
    setStudentToDelete(null);
    setIsDeleting(false);
    showFeedback(
      "success",
      `Deleted student ${victim.name} (${victim.registrationNo}). Login access and personal meal records cleared.`
    );
  };

  const handleDeleteAllStudents = async () => {
    setIsDeleting(true);
    const totalCount = students.length;
    try {
      await deleteAllStudentsOnServer();
    } catch {
      // Proceed with clearing local storage even if backend is restarting
    }
    clearAllStoredStudents();
    setStudents([]);
    setSelectedStudent(null);
    setIsDeleteAllOpen(false);
    setIsDeleting(false);
    showFeedback(
      "success",
      `Deleted all ${totalCount} students and cleared all Student Portal data & login access.`
    );
  };

  const handleRestoreSampleStudents = async () => {
    const restoredFromServer = await restoreDefaultStudentsOnServer();
    restoreStoredStudents();
    saveStoredStudents(restoredFromServer);
    setStudents(restoredFromServer);
    showFeedback("success", "Restored sample student records.");
  };

  const handleOpenAddModal = () => {
    setNewRegNo(`1230${Math.floor(1000 + Math.random() * 8999)}`);
    setNewName("");
    setNewHostel("BH-01");
    setNewDiningHall(diningHallOptions[0] || "BH-01 Mess");
    setNewMealType("4 Meal");
    setAddError(null);
    setIsAddOpen(true);
  };

  const handleCreateStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const regNo = newRegNo.trim();
    const name = newName.trim();
    const hostel = newHostel.trim();
    const diningHall = newDiningHall.trim();

    if (!regNo || !name || !hostel || !diningHall) {
      setAddError("Registration No, Name, Hostel, Dining Hall, and Meal Type are required.");
      return;
    }

    if (students.some((s) => s.registrationNo.toLowerCase() === regNo.toLowerCase())) {
      setAddError(`Registration No "${regNo}" already exists.`);
      return;
    }

    const record: StudentRecord = {
      registrationNo: regNo,
      name,
      hostel,
      diningHall,
      mealType: newMealType,
    };

    try {
      const saved = await addStudentOnServer(record);
      const nextList = [saved, ...students];
      setStudents(nextList);
      saveStoredStudents(nextList);
      setIsAddOpen(false);
      showFeedback("success", `Added student ${saved.name} (${saved.registrationNo}).`);
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Failed to add student.");
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#f36f21]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#f36f21]" />
    );
  };

  return (
    <div className="min-h-[calc(100vh-82px)] w-full bg-[#f8fafc]">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-8">
        {/* Search & Filters Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
            {/* Registration No Search */}
            <div className="flex flex-col gap-1.5 lg:col-span-4">
              <label
                htmlFor="student-reg-search"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Registration No / Name
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="student-reg-search"
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Search by Reg No or name (e.g. 12204918)"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                />
                {regSearch && (
                  <button
                    type="button"
                    onClick={() => setRegSearch("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Meal Type Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-2">
              <label
                htmlFor="filter-meal-type"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Meal Type
              </label>
              <div className="relative flex items-center">
                <select
                  id="filter-meal-type"
                  value={mealTypeFilter}
                  onChange={(e) => setMealTypeFilter(e.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                >
                  <option value="all">All Meal Types</option>
                  {MEAL_TYPE_OPTIONS.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {/* Hostel Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-3">
              <label
                htmlFor="filter-hostel"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Hostel
              </label>
              <div className="relative flex items-center">
                <select
                  id="filter-hostel"
                  value={hostelFilter}
                  onChange={(e) => setHostelFilter(e.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                >
                  <option value="all">All Hostels</option>
                  {hostelOptions.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {/* Dining Hall Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-3">
              <label
                htmlFor="filter-dining-hall"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Dining Hall
              </label>
              <div className="relative flex items-center">
                <select
                  id="filter-dining-hall"
                  value={diningHallFilter}
                  onChange={(e) => setDiningHallFilter(e.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                >
                  <option value="all">All Dining Halls</option>
                  {diningHallOptions.map((hall) => (
                    <option key={hall} value={hall}>
                      {hall}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Record Count & Action Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
              <div className="inline-flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-[#f36f21]" />
                <span>
                  Showing{" "}
                  <strong className="font-semibold text-slate-800">
                    {filteredStudents.length}
                  </strong>{" "}
                  of{" "}
                  <strong className="font-semibold text-slate-800">
                    {students.length}
                  </strong>{" "}
                  students
                </span>
              </div>
              <span className="hidden text-slate-300 sm:inline">|</span>
              <span className="text-[11px] text-slate-400">
                Double-click Reg No, Name, Hostel, Dining Hall, or Meal Type to edit inline
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#d95811]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Student</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={filteredStudents.length === 0}
                title="Download filtered student records as an Excel (.xlsx) sheet"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>Export Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDeleteAllOpen(true)}
                disabled={students.length === 0}
                title="Delete all student records and student portal data"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 shadow-2xs transition hover:border-red-300 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                <span>Delete All Students</span>
              </button>
            </div>
          </div>
        </div>

        {/* Status Toast Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-2xs ${
              feedback.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "error" ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer rounded p-0.5 hover:bg-black/5"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Student Records Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("registrationNo")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Registration No</span>
                      {renderSortIcon("registrationNo")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Name</span>
                      {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("hostel")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Hostel</span>
                      {renderSortIcon("hostel")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("diningHall")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Dining Hall</span>
                      {renderSortIcon("diningHall")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("mealType")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Meal Type</span>
                      {renderSortIcon("mealType")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <Search className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {students.length === 0
                            ? "All student records deleted"
                            : "No students found"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {students.length === 0
                            ? "The student directory and student portal data have been cleared."
                            : "Try a different registration number or adjust the active filters."}
                        </p>
                        {hasActiveFilters && students.length > 0 && (
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Clear Filters</span>
                          </button>
                        )}
                        {students.length === 0 && (
                          <div className="mt-4 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleOpenAddModal}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Student</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleRestoreSampleStudents}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore Sample Students</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student) => {
                    const isEditingReg =
                      editingCell?.registrationNo === student.registrationNo &&
                      editingCell.field === "registrationNo";
                    const isEditingName =
                      editingCell?.registrationNo === student.registrationNo &&
                      editingCell.field === "name";
                    const isEditingHostel =
                      editingCell?.registrationNo === student.registrationNo &&
                      editingCell.field === "hostel";
                    const isEditingHall =
                      editingCell?.registrationNo === student.registrationNo &&
                      editingCell.field === "diningHall";
                    const isEditingMeal =
                      editingCell?.registrationNo === student.registrationNo &&
                      editingCell.field === "mealType";

                    return (
                      <tr
                        key={student.registrationNo}
                        onClick={() => handleRowSingleClick(student)}
                        className="cursor-pointer transition-colors hover:bg-orange-50/45"
                      >
                        {/* Registration No (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 whitespace-nowrap"
                          onDoubleClick={(e) =>
                            startInlineEdit(student, "registrationNo", e)
                          }
                          title="Double-click to edit Registration No"
                        >
                          {isEditingReg ? (
                            <input
                              type="text"
                              autoFocus
                              value={editValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => void commitInlineEdit()}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void commitInlineEdit();
                                } else if (e.key === "Escape") {
                                  cancelEditRef.current = true;
                                  setEditingCell(null);
                                }
                              }}
                              className="w-28 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums hover:border-[#f36f21]/50">
                              {student.registrationNo}
                            </span>
                          )}
                        </td>

                        {/* Name (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 font-medium whitespace-nowrap text-slate-900"
                          onDoubleClick={(e) => startInlineEdit(student, "name", e)}
                          title="Double-click to edit Student Name"
                        >
                          {isEditingName ? (
                            <input
                              type="text"
                              autoFocus
                              value={editValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => void commitInlineEdit()}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void commitInlineEdit();
                                } else if (e.key === "Escape") {
                                  cancelEditRef.current = true;
                                  setEditingCell(null);
                                }
                              }}
                              className="w-44 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 text-sm font-medium text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="rounded px-1 py-0.5 transition hover:bg-orange-100/60">
                              {student.name}
                            </span>
                          )}
                        </td>

                        {/* Hostel (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 whitespace-nowrap text-slate-700"
                          onDoubleClick={(e) => startInlineEdit(student, "hostel", e)}
                          title="Double-click to edit Hostel"
                        >
                          {isEditingHostel ? (
                            <input
                              type="text"
                              autoFocus
                              value={editValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => void commitInlineEdit()}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void commitInlineEdit();
                                } else if (e.key === "Escape") {
                                  cancelEditRef.current = true;
                                  setEditingCell(null);
                                }
                              }}
                              className="w-24 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-100/80 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#f36f21]/50">
                              {student.hostel}
                            </span>
                          )}
                        </td>

                        {/* Dining Hall (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 whitespace-nowrap text-slate-700"
                          onDoubleClick={(e) =>
                            startInlineEdit(student, "diningHall", e)
                          }
                          title="Double-click to edit Dining Hall"
                        >
                          {isEditingHall ? (
                            <select
                              autoFocus
                              value={editValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                setEditValue(e.target.value);
                                void commitInlineEdit(e.target.value);
                              }}
                              onBlur={() => void commitInlineEdit()}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  cancelEditRef.current = true;
                                  setEditingCell(null);
                                }
                              }}
                              className="h-8 rounded-md border border-[#f36f21] bg-white px-2 text-xs font-semibold text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            >
                              {Array.from(
                                new Set([...diningHallOptions, student.diningHall])
                              ).map((hall) => (
                                <option key={hall} value={hall}>
                                  {hall}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded px-1 py-0.5 transition hover:bg-orange-100/60">
                              {student.diningHall}
                            </span>
                          )}
                        </td>

                        {/* Meal Type (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 whitespace-nowrap"
                          onDoubleClick={(e) => startInlineEdit(student, "mealType", e)}
                          title="Double-click to edit Meal Plan"
                        >
                          {isEditingMeal ? (
                            <select
                              autoFocus
                              value={editValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                setEditValue(e.target.value);
                                void commitInlineEdit(e.target.value);
                              }}
                              onBlur={() => void commitInlineEdit()}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  cancelEditRef.current = true;
                                  setEditingCell(null);
                                }
                              }}
                              className="h-8 rounded-md border border-[#f36f21] bg-white px-2 text-xs font-semibold text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            >
                              {MEAL_TYPE_OPTIONS.map((plan) => (
                                <option key={plan} value={plan}>
                                  {plan}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${mealBadgeStyle(
                                student.mealType
                              )}`}
                            >
                              {student.mealType}
                            </span>
                          )}
                        </td>

                        {/* Delete Single Student */}
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setStudentToDelete(student)}
                            title={`Delete ${student.name} (${student.registrationNo})`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Student Details Modal on Row Click (Full Viewport Overlay via Portal, single top-right close) */}
        {selectedStudent && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => setSelectedStudent(null)}
            >
              <div
                className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-50 text-[#f36f21]">
                      <User className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {selectedStudent.name}
                      </h2>
                      <p className="font-mono text-xs text-slate-500">
                        Reg. No: {selectedStudent.registrationNo}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    aria-label="Close student details"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <Hash className="h-3.5 w-3.5" />
                      <span>Registration No</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                      {selectedStudent.registrationNo}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <Building2 className="h-3.5 w-3.5" />
                      <span>Hostel</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {selectedStudent.hostel}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <UtensilsCrossed className="h-3.5 w-3.5" />
                      <span>Allotted Dining Hall</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {selectedStudent.diningHall}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      Meal Type
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5">
                      <span
                        className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${mealBadgeStyle(
                          selectedStudent.mealType
                        )}`}
                      >
                        {selectedStudent.mealType}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {MEAL_PLAN_DETAILS[selectedStudent.mealType]}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Delete Single Student Confirmation Modal */}
        {studentToDelete && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => !isDeleting && setStudentToDelete(null)}
            >
              <div
                className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Delete Student Record?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => !isDeleting && setStudentToDelete(null)}
                    aria-label="Close confirmation dialog"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 px-5 py-4 text-sm text-slate-600">
                  <p>
                    Delete{" "}
                    <strong className="font-semibold text-slate-900">
                      {studentToDelete.name}
                    </strong>{" "}
                    (<span className="font-mono">{studentToDelete.registrationNo}</span>)
                    from{" "}
                    <strong className="font-semibold text-slate-900">
                      {studentToDelete.diningHall}
                    </strong>
                    ?
                  </p>
                  <p className="text-xs text-slate-500">
                    This revokes their student portal login with Registration No{" "}
                    <strong className="font-mono text-slate-700">
                      {studentToDelete.registrationNo}
                    </strong>{" "}
                    and deletes their meal scan, feedback, and poll records.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setStudentToDelete(null)}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleConfirmDeleteSingle}
                    className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting..." : "Yes, Delete Student"}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Delete All Students Confirmation Modal */}
        {isDeleteAllOpen && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => !isDeleting && setIsDeleteAllOpen(false)}
            >
              <div
                className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Delete All Student Data?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => !isDeleting && setIsDeleteAllOpen(false)}
                    aria-label="Close confirmation dialog"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 px-5 py-4 text-sm text-slate-600">
                  <p>
                    This will permanently delete all{" "}
                    <strong className="font-semibold text-slate-900">
                      {students.length}
                    </strong>{" "}
                    student records, revoke all student logins, and delete all data
                    across the Student Portal (Meal History, Analytics, Polls,
                    Feedback &amp; Attendance).
                  </p>
                  <p className="text-xs text-slate-500">
                    All student views will stay empty across page reloads until new
                    students are added or restored.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setIsDeleteAllOpen(false)}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDeleteAllStudents}
                    className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting..." : "Yes, Delete All Students"}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Add Student Modal */}
        {isAddOpen && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => setIsAddOpen(false)}
            >
              <div
                className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-bold text-slate-900">
                    Add New Student
                  </h2>
                  <button
                    type="button"
                    onClick={() => setIsAddOpen(false)}
                    aria-label="Close modal"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleCreateStudentSubmit}>
                  <div className="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Registration No *
                      </label>
                      <input
                        type="text"
                        required
                        value={newRegNo}
                        onChange={(e) => setNewRegNo(e.target.value)}
                        placeholder="e.g. 12304567"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Student Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g. Rohit Kumar"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Hostel *
                      </label>
                      <input
                        type="text"
                        required
                        value={newHostel}
                        onChange={(e) => setNewHostel(e.target.value)}
                        placeholder="e.g. BH-01"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Dining Hall *
                      </label>
                      <select
                        value={newDiningHall}
                        onChange={(e) => setNewDiningHall(e.target.value)}
                        className="h-9.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      >
                        {diningHallOptions.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700">
                        Meal Plan *
                      </label>
                      <select
                        value={newMealType}
                        onChange={(e) => setNewMealType(e.target.value as MealPlanType)}
                        className="h-9.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      >
                        {MEAL_TYPE_OPTIONS.map((plan) => (
                          <option key={plan} value={plan}>
                            {plan} ({MEAL_PLAN_DETAILS[plan]})
                          </option>
                        ))}
                      </select>
                    </div>

                    {addError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:col-span-2">
                        {addError}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setIsAddOpen(false)}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-lg bg-[#f36f21] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                    >
                      Save Student
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </div>
  );
}
