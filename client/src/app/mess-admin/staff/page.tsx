"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  FileSpreadsheet,
  Hash,
  IndianRupee,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { downloadXlsx } from "@/lib/excelExport";
import { loadDiningHalls } from "../dining-halls/diningHallsData";
import {
  DEFAULT_STAFF,
  formatSalaryInr,
  STAFF_ROLE_OPTIONS,
  StaffRecord,
  StaffRole,
} from "./staffData";

type SortField = "uid" | "name" | "role" | "diningHall" | "phone" | "salary";
type SortDirection = "asc" | "desc";

function roleBadgeStyle(role: StaffRole): string {
  switch (role) {
    case "Manager":
      return "bg-purple-50 text-purple-700 border-purple-200";
    case "Head Cook":
      return "bg-orange-50 text-[#c2410c] border-orange-200";
    case "Prep Cook":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Serving":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Dishwashers & Cleaning Staff":
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function StaffPage() {
  const [staffList] = useState<StaffRecord[]>(DEFAULT_STAFF);
  const [configuredHalls, setConfiguredHalls] = useState<string[]>([
    "BH-01 Mess",
    "BH-02 Mess",
    "BH-03 Mess",
    "BH-04 Mess",
    "BH-05 Mess",
  ]);

  // Search & Filter State
  const [uidSearch, setUidSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [diningHallFilter, setDiningHallFilter] = useState<string>("all");

  // Sorting State
  const [sortField, setSortField] = useState<SortField>("uid");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");

  // Selected Staff Detail Modal
  const [selectedStaff, setSelectedStaff] = useState<StaffRecord | null>(null);

  useEffect(() => {
    let active = true;

    const syncHalls = async () => {
      const hallNames = loadDiningHalls().map((h) => h.name);
      if (active && hallNames.length > 0) {
        setConfiguredHalls(hallNames);
      }
    };

    void syncHalls();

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

  useEffect(() => {
    if (!selectedStaff) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedStaff(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStaff]);

  const diningHallOptions = useMemo(() => {
    const set = new Set<string>([
      ...configuredHalls,
      ...staffList.map((s) => s.diningHall),
    ]);
    return Array.from(set).sort();
  }, [configuredHalls, staffList]);

  const filteredStaff = useMemo(() => {
    const query = uidSearch.trim().toLowerCase();

    const list = staffList.filter((member) => {
      if (
        query &&
        !member.uid.toLowerCase().includes(query) &&
        !member.name.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (roleFilter !== "all" && member.role !== roleFilter) {
        return false;
      }
      if (diningHallFilter !== "all" && member.diningHall !== diningHallFilter) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortField === "salary") {
        const diff = a.salary - b.salary;
        return sortDir === "asc" ? diff : -diff;
      }
      const valA = a[sortField].toLowerCase();
      const valB = b[sortField].toLowerCase();
      const cmp = valA.localeCompare(valB, undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [staffList, uidSearch, roleFilter, diningHallFilter, sortField, sortDir]);

  const hasActiveFilters =
    uidSearch.trim().length > 0 ||
    roleFilter !== "all" ||
    diningHallFilter !== "all";

  const handleResetFilters = () => {
    setUidSearch("");
    setRoleFilter("all");
    setDiningHallFilter("all");
  };

  const handleExportExcel = () => {
    if (filteredStaff.length === 0) return;
    const today = new Date().toISOString().split("T")[0];
    downloadXlsx(
      `Staff_Roles_${today}.xlsx`,
      filteredStaff,
      [
        { header: "UID", accessor: (s) => s.uid, minWidth: 12 },
        { header: "Name", accessor: (s) => s.name, minWidth: 24 },
        { header: "Role", accessor: (s) => s.role, minWidth: 28 },
        { header: "Dining Hall", accessor: (s) => s.diningHall, minWidth: 16 },
        { header: "Phone Number", accessor: (s) => s.phone, minWidth: 18 },
        {
          header: "Salary",
          accessor: (s) => formatSalaryInr(s.salary),
          minWidth: 14,
        },
      ],
      "Staff & Roles"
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
            {/* UID Search */}
            <div className="flex flex-col gap-1.5 lg:col-span-5">
              <label
                htmlFor="staff-uid-search"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                UID / Staff Search
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="staff-uid-search"
                  type="text"
                  value={uidSearch}
                  onChange={(e) => setUidSearch(e.target.value)}
                  placeholder="Search by UID or name (e.g. MM-101, KS-102)"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                />
                {uidSearch && (
                  <button
                    type="button"
                    onClick={() => setUidSearch("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Role Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-4">
              <label
                htmlFor="filter-staff-role"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Role
              </label>
              <div className="relative flex items-center">
                <select
                  id="filter-staff-role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                >
                  <option value="all">All Roles</option>
                  {STAFF_ROLE_OPTIONS.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
              </div>
            </div>

            {/* Dining Hall Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-3">
              <label
                htmlFor="filter-staff-hall"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Dining Hall
              </label>
              <div className="relative flex items-center">
                <select
                  id="filter-staff-hall"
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

          {/* Record Count, Reset & Export Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
              <Users className="h-3.5 w-3.5 text-[#f36f21]" />
              <span>
                Showing{" "}
                <strong className="font-semibold text-slate-800">
                  {filteredStaff.length}
                </strong>{" "}
                of{" "}
                <strong className="font-semibold text-slate-800">
                  {staffList.length}
                </strong>{" "}
                staff members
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
                disabled={filteredStaff.length === 0}
                title="Download filtered staff records as an Excel (.xlsx) sheet"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Simple Modern Staff & Roles Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("uid")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>UID</span>
                      {renderSortIcon("uid")}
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
                      onClick={() => handleSort("role")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Role</span>
                      {renderSortIcon("role")}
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
                      onClick={() => handleSort("phone")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Phone Number</span>
                      {renderSortIcon("phone")}
                    </button>
                  </th>
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("salary")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Salary</span>
                      {renderSortIcon("salary")}
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <Search className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          No staff records found
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Try a different UID or adjust the selected role and
                          dining hall filters.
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
                  filteredStaff.map((member) => (
                    <tr
                      key={member.uid}
                      onClick={() => setSelectedStaff(member)}
                      className="cursor-pointer transition-colors hover:bg-orange-50/45"
                      title="Click to inspect staff details"
                    >
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                          {member.uid}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-medium whitespace-nowrap text-slate-900">
                        {member.name}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${roleBadgeStyle(
                            member.role
                          )}`}
                        >
                          {member.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                        {member.diningHall}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-slate-700 tabular-nums">
                        {member.phone}
                      </td>
                      <td className="px-5 py-3.5 font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                        {formatSalaryInr(member.salary)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Staff Details Modal on Row Click */}
        {selectedStaff && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
            onClick={() => setSelectedStaff(null)}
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
                      {selectedStaff.name}
                    </h2>
                    <p className="font-mono text-xs text-slate-500">
                      UID: {selectedStaff.uid}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStaff(null)}
                  aria-label="Close staff details"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <Hash className="h-3.5 w-3.5" />
                    <span>UID</span>
                  </div>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {selectedStaff.uid}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Role</span>
                  </div>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleBadgeStyle(
                        selectedStaff.role
                      )}`}
                    >
                      {selectedStaff.role}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <UtensilsCrossed className="h-3.5 w-3.5" />
                    <span>Dining Hall</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {selectedStaff.diningHall}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <Phone className="h-3.5 w-3.5" />
                    <span>Phone Number</span>
                  </div>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {selectedStaff.phone}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:col-span-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    <IndianRupee className="h-3.5 w-3.5" />
                    <span>Monthly Salary</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                    {formatSalaryInr(selectedStaff.salary)}
                  </p>
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedStaff(null)}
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
