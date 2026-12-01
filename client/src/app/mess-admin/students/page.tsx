"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  ChevronDown,
  FileSpreadsheet,
  Hash,
  RotateCcw,
  Search,
  User,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { downloadXlsx } from "@/lib/excelExport";
import { loadDiningHalls } from "../dining-halls/diningHallsData";
import {
  DEFAULT_STUDENTS,
  extractHostelCode,
  MEAL_PLAN_DETAILS,
  MEAL_TYPE_OPTIONS,
  MealPlanType,
  normalizeDiningHallLabel,
  StudentRecord,
} from "./studentsData";

type SortField = "registrationNo" | "name" | "hostel" | "diningHall" | "mealType";
type SortDirection = "asc" | "desc";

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

  // Selected Student Detail Modal
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);

  useEffect(() => {
    let active = true;

    const syncData = async () => {
      const hallNames = loadDiningHalls().map((h) => h.name);
      if (active && hallNames.length > 0) {
        setConfiguredHalls(hallNames);
      }

      try {
        const res = await fetch("http://localhost:5000/api/students");
        if (!res.ok) return;
        const json = await res.json();
        if (!active || !json?.success || !Array.isArray(json.data)) return;

        const apiRecords: StudentRecord[] = json.data
          .filter(
            (u: { userId?: string; fullName?: string }) =>
              u.userId && u.fullName
          )
          .map(
            (u: {
              userId: string;
              fullName: string;
              hostelRoom?: string;
              diningHallId?: string;
              mealType?: string;
            }) => {
              const mealType: MealPlanType =
                u.mealType === "2 Meal" ||
                u.mealType === "3 Meal" ||
                u.mealType === "4 Meal"
                  ? u.mealType
                  : "4 Meal";

              return {
                registrationNo: u.userId.trim(),
                name: u.fullName.trim(),
                hostel: extractHostelCode(u.hostelRoom, u.diningHallId),
                diningHall: normalizeDiningHallLabel(u.diningHallId, hallNames),
                mealType,
              };
            }
          );

        if (apiRecords.length > 0 && active) {
          const map = new Map<string, StudentRecord>();
          for (const s of DEFAULT_STUDENTS) {
            map.set(s.registrationNo, s);
          }
          for (const s of apiRecords) {
            map.set(s.registrationNo, s);
          }
          setStudents(Array.from(map.values()));
        }
      } catch {
        // Fallback silently to DEFAULT_STUDENTS when offline
      }
    };

    void syncData();

    const handleHallsUpdated = () => {
      const updated = loadDiningHalls().map((h) => h.name);
      if (updated.length > 0) setConfiguredHalls(updated);
    };

    window.addEventListener("diningHallsUpdated", handleHallsUpdated);
    return () => {
      active = false;
      window.removeEventListener("diningHallsUpdated", handleHallsUpdated);
    };
  }, []);

  // Close details modal on Escape
  useEffect(() => {
    if (!selectedStudent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedStudent(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStudent]);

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
      if (query && !student.registrationNo.toLowerCase().includes(query)) {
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
                Registration No
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="student-reg-search"
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Search by Registration No (e.g. 12204918)"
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

          {/* Record Count & Reset Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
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
                onClick={handleExportExcel}
                disabled={filteredStudents.length === 0}
                title="Download filtered student records as an Excel (.xlsx) sheet"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Simple Modern Student Records Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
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
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <Search className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          No students found
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Try a different registration number or adjust the active
                          filters.
                        </p>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Clear Filters</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student) => (
                    <tr
                      key={student.registrationNo}
                      onClick={() => setSelectedStudent(student)}
                      className="cursor-pointer transition-colors hover:bg-orange-50/45"
                      title="Click to inspect student details"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                          {student.registrationNo}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-medium whitespace-nowrap text-slate-900">
                        {student.name}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                        <span className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-100/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {student.hostel}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                        {student.diningHall}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${mealBadgeStyle(
                            student.mealType
                          )}`}
                        >
                          {student.mealType}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Student Details Modal on Row Click */}
        {selectedStudent && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
            onClick={() => setSelectedStudent(null)}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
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

              <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
