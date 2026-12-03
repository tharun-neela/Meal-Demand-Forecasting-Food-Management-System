"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Hash,
  IndianRupee,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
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
  addStaffMemberOnServer,
  clearLocalDiningHallManagers,
  DEFAULT_STAFF,
  deleteAllStaffOnServer,
  deleteStaffMemberOnServer,
  fetchAndSyncStaffFromServer,
  formatSalaryInr,
  loadStaffList,
  restoreDefaultStaffOnServer,
  roleBadgeStyle,
  saveStaffList,
  STAFF_ROLE_OPTIONS,
  StaffRecord,
  StaffRole,
  syncLocalDiningHallsAfterStaffChange,
  updateStaffMemberOnServer,
} from "./staffData";

type SortField = "uid" | "name" | "role" | "diningHall" | "phone" | "salary";
type SortDirection = "asc" | "desc";
type EditableField = "uid" | "name" | "phone" | "salary";

export default function StaffPage() {
  const [staffList, setStaffList] = useState<StaffRecord[]>(DEFAULT_STAFF);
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

  // Modals State
  const [selectedStaff, setSelectedStaff] = useState<StaffRecord | null>(null);
  const [staffToDelete, setStaffToDelete] = useState<StaffRecord | null>(null);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Add Staff Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newUid, setNewUid] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<StaffRole>("Head Cook");
  const [newDiningHall, setNewDiningHall] = useState("BH-01 Mess");
  const [newPhone, setNewPhone] = useState("+91 ");
  const [newSalary, setNewSalary] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  // Double-Click Inline Edit State
  const [editingCell, setEditingCell] = useState<{
    uid: string;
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

    const syncLocalAndServer = async () => {
      await Promise.resolve();
      if (!active) return;

      setStaffList(loadStaffList());
      const hallNames = loadDiningHalls().map((h) => h.name);
      if (hallNames.length > 0) {
        setConfiguredHalls(hallNames);
      }

      const synced = await fetchAndSyncStaffFromServer();
      if (active) {
        setStaffList(synced);
      }
    };

    void syncLocalAndServer();

    const handleLocalSync = () => {
      setStaffList(loadStaffList());
      const hallNames = loadDiningHalls().map((h) => h.name);
      if (hallNames.length > 0) {
        setConfiguredHalls(hallNames);
      }
    };

    window.addEventListener("diningHallsUpdated", handleLocalSync);
    window.addEventListener("staffUpdated", handleLocalSync);
    window.addEventListener("storage", handleLocalSync);
    return () => {
      active = false;
      if (rowClickTimerRef.current) clearTimeout(rowClickTimerRef.current);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      window.removeEventListener("diningHallsUpdated", handleLocalSync);
      window.removeEventListener("staffUpdated", handleLocalSync);
      window.removeEventListener("storage", handleLocalSync);
    };
  }, []);

  useEffect(() => {
    if (!selectedStaff && !staffToDelete && !isDeleteAllOpen && !isAddOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedStaff(null);
        setStaffToDelete(null);
        setIsDeleteAllOpen(false);
        setIsAddOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStaff, staffToDelete, isDeleteAllOpen, isAddOpen]);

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

  // Start Double-Click Inline Editing
  const startInlineEdit = (
    member: StaffRecord,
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
    setEditingCell({ uid: member.uid, field });
    setEditValue(field === "salary" ? String(member.salary) : String(member[field]));
  };

  const handleRowSingleClick = (member: StaffRecord) => {
    if (editingCell) return;
    if (rowClickTimerRef.current) clearTimeout(rowClickTimerRef.current);
    rowClickTimerRef.current = setTimeout(() => {
      setSelectedStaff(member);
      rowClickTimerRef.current = null;
    }, 220);
  };

  const commitInlineEdit = async () => {
    if (!editingCell || isCommittingRef.current) return;
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      setEditingCell(null);
      return;
    }

    isCommittingRef.current = true;
    const { uid: originalUid, field } = editingCell;
    const trimmed = editValue.trim();

    const target = staffList.find((m) => m.uid === originalUid);
    if (!target) {
      setEditingCell(null);
      isCommittingRef.current = false;
      return;
    }

    const patch: Partial<StaffRecord> = {};

    if (field === "salary") {
      const parsed = Number(trimmed);
      if (trimmed === "" || !Number.isFinite(parsed) || parsed < 0) {
        showFeedback("error", "Salary must be a valid non-negative number.");
        setEditingCell(null);
        isCommittingRef.current = false;
        return;
      }
      const rounded = Math.round(parsed);
      if (rounded === target.salary) {
        setEditingCell(null);
        isCommittingRef.current = false;
        return;
      }
      patch.salary = rounded;
    } else {
      if (!trimmed) {
        showFeedback("error", `${field.toUpperCase()} cannot be empty.`);
        setEditingCell(null);
        isCommittingRef.current = false;
        return;
      }
      if (trimmed === target[field]) {
        setEditingCell(null);
        isCommittingRef.current = false;
        return;
      }
      if (field === "uid") {
        const duplicate = staffList.some(
          (m) =>
            m.uid !== originalUid &&
            m.uid.toLowerCase() === trimmed.toLowerCase()
        );
        if (duplicate) {
          showFeedback(
            "error",
            `UID "${trimmed}" is already assigned to another staff member.`
          );
          setEditingCell(null);
          isCommittingRef.current = false;
          return;
        }
      }
      patch[field] = trimmed;
    }

    try {
      const updatedMember = await updateStaffMemberOnServer(originalUid, patch);
      const nextList = staffList.map((m) =>
        m.uid === originalUid ? updatedMember : m
      );
      setStaffList(nextList);
      saveStaffList(nextList);
      if (updatedMember.role === "Manager") {
        syncLocalDiningHallsAfterStaffChange(originalUid, updatedMember);
      }
      setEditingCell(null);

      if (field === "uid") {
        showFeedback(
          "success",
          `Updated UID from ${originalUid} to ${updatedMember.uid}. Previous UID (${originalUid}) can no longer log in.`
        );
      } else {
        const label =
          field === "name"
            ? "Name"
            : field === "phone"
            ? "Phone Number"
            : "Salary";
        showFeedback(
          "success",
          `Updated ${label} for ${updatedMember.name} (${updatedMember.uid}).`
        );
      }
    } catch (err: unknown) {
      // Fall back to local update only if network offline, otherwise show server error
      const msg =
        err instanceof Error ? err.message : "Failed to save changes.";
      if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network")) {
        const localUpdated: StaffRecord = { ...target, ...patch };
        const nextList = staffList.map((m) =>
          m.uid === originalUid ? localUpdated : m
        );
        setStaffList(nextList);
        saveStaffList(nextList);
        if (localUpdated.role === "Manager") {
          syncLocalDiningHallsAfterStaffChange(originalUid, localUpdated);
        }
        setEditingCell(null);
        showFeedback(
          "success",
          `Updated ${localUpdated.name} (${localUpdated.uid}) locally.`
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
    if (!staffToDelete) return;
    setIsDeleting(true);
    const victim = staffToDelete;

    try {
      await deleteStaffMemberOnServer(victim.uid);
    } catch {
      // Proceed locally if server unreachable
    }

    const nextList = staffList.filter(
      (m) => m.uid.toLowerCase() !== victim.uid.toLowerCase()
    );
    setStaffList(nextList);
    saveStaffList(nextList);
    if (victim.role === "Manager") {
      syncLocalDiningHallsAfterStaffChange(victim.uid, undefined);
    }

    if (selectedStaff?.uid === victim.uid) {
      setSelectedStaff(null);
    }
    setStaffToDelete(null);
    setIsDeleting(false);
    showFeedback(
      "success",
      `Deleted ${victim.name} (${victim.uid}). Login access with this UID has been revoked.`
    );
  };

  const handleConfirmDeleteAll = async () => {
    setIsDeleting(true);
    const totalCount = staffList.length;

    try {
      await deleteAllStaffOnServer();
    } catch {
      // Proceed locally if server unreachable
    }

    setStaffList([]);
    saveStaffList([]);
    clearLocalDiningHallManagers();
    setSelectedStaff(null);
    setIsDeleteAllOpen(false);
    setIsDeleting(false);
    showFeedback(
      "success",
      `Deleted all ${totalCount} staff records and revoked all staff login credentials.`
    );
  };

  const handleRestoreSampleStaff = async () => {
    const restored = await restoreDefaultStaffOnServer();
    setStaffList(restored);
    saveStaffList(restored);
    showFeedback("success", "Restored default sample staff & roles.");
  };

  const handleOpenAddModal = () => {
    setNewUid(`KS-${Math.floor(105 + Math.random() * 890)}`);
    setNewName("");
    setNewRole("Head Cook");
    setNewDiningHall(diningHallOptions[0] || "BH-01 Mess");
    setNewPhone("+91 ");
    setNewSalary("24000");
    setAddError(null);
    setIsAddOpen(true);
  };

  const handleCreateStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = newUid.trim();
    const name = newName.trim();
    const phone = newPhone.trim();
    const salary = Number(newSalary);

    if (!uid || !name || !phone || !Number.isFinite(salary) || salary < 0 || newSalary === "") {
      setAddError("UID, Name, Phone Number, Dining Hall, and Salary are all required.");
      return;
    }

    if (staffList.some((m) => m.uid.toLowerCase() === uid.toLowerCase())) {
      setAddError(`UID "${uid}" already exists.`);
      return;
    }

    const record: StaffRecord = {
      uid,
      name,
      role: newRole,
      diningHall: newDiningHall,
      phone,
      salary: Math.round(salary),
    };

    try {
      const saved = await addStaffMemberOnServer(record);
      const nextList = [saved, ...staffList];
      setStaffList(nextList);
      saveStaffList(nextList);
      setIsAddOpen(false);
      showFeedback("success", `Added ${saved.name} (${saved.uid}) to ${saved.diningHall}.`);
    } catch (err: unknown) {
      setAddError(err instanceof Error ? err.message : "Failed to add staff member.");
    }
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

          {/* Record Count, Reset, Export, Add & Delete All Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
              <div className="inline-flex items-center gap-2">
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
              <span className="hidden text-slate-300 sm:inline">|</span>
              <span className="text-[11px] text-slate-400">
                Double-click UID, Name, Phone, or Salary to edit inline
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
                <span>Add Staff</span>
              </button>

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

              <button
                type="button"
                onClick={() => setIsDeleteAllOpen(true)}
                disabled={staffList.length === 0}
                title="Delete all staff records and revoke logins"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 shadow-2xs transition hover:border-red-300 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                <span>Delete All Staff</span>
              </button>
            </div>
          </div>
        </div>

        {/* Status Toast / Feedback Banner */}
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

        {/* Simple Modern Staff & Roles Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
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
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <Search className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {staffList.length === 0
                            ? "All staff records deleted"
                            : "No staff records found"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {staffList.length === 0
                            ? "You can add new staff members or restore the default roster."
                            : "Try a different UID or adjust the selected role and dining hall filters."}
                        </p>
                        {hasActiveFilters && staffList.length > 0 && (
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Clear Filters</span>
                          </button>
                        )}
                        {staffList.length === 0 && (
                          <div className="mt-4 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleOpenAddModal}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f36f21] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d95811]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add Staff</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleRestoreSampleStaff}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore Sample Staff</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((member) => {
                    const isEditingUid =
                      editingCell?.uid === member.uid && editingCell.field === "uid";
                    const isEditingName =
                      editingCell?.uid === member.uid && editingCell.field === "name";
                    const isEditingPhone =
                      editingCell?.uid === member.uid && editingCell.field === "phone";
                    const isEditingSalary =
                      editingCell?.uid === member.uid && editingCell.field === "salary";

                    return (
                      <tr
                        key={member.uid}
                        onClick={() => handleRowSingleClick(member)}
                        className="cursor-pointer transition-colors hover:bg-orange-50/45"
                      >
                        {/* UID (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 whitespace-nowrap"
                          onDoubleClick={(e) => startInlineEdit(member, "uid", e)}
                          title="Double-click to edit UID"
                        >
                          {isEditingUid ? (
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
                              {member.uid}
                            </span>
                          )}
                        </td>

                        {/* Name (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 font-medium whitespace-nowrap text-slate-900"
                          onDoubleClick={(e) => startInlineEdit(member, "name", e)}
                          title="Double-click to edit Name"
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
                              className="w-48 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 text-sm font-medium text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="rounded px-1 py-0.5 transition hover:bg-orange-100/60">
                              {member.name}
                            </span>
                          )}
                        </td>

                        {/* Role */}
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${roleBadgeStyle(
                              member.role
                            )}`}
                          >
                            {member.role}
                          </span>
                        </td>

                        {/* Dining Hall */}
                        <td className="px-5 py-3.5 whitespace-nowrap text-slate-700">
                          {member.diningHall}
                        </td>

                        {/* Phone Number (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 font-mono text-xs whitespace-nowrap text-slate-700 tabular-nums"
                          onDoubleClick={(e) => startInlineEdit(member, "phone", e)}
                          title="Double-click to edit Phone Number"
                        >
                          {isEditingPhone ? (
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
                              className="w-36 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 font-mono text-xs text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="rounded px-1 py-0.5 transition hover:bg-orange-100/60">
                              {member.phone}
                            </span>
                          )}
                        </td>

                        {/* Salary (Double-click editable) */}
                        <td
                          className="px-5 py-3.5 font-semibold whitespace-nowrap text-slate-900 tabular-nums"
                          onDoubleClick={(e) => startInlineEdit(member, "salary", e)}
                          title="Double-click to edit Salary"
                        >
                          {isEditingSalary ? (
                            <input
                              type="number"
                              min={0}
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
                              className="w-28 rounded-md border border-[#f36f21] bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 ring-2 ring-[#f36f21]/15 outline-none"
                            />
                          ) : (
                            <span className="rounded px-1 py-0.5 transition hover:bg-orange-100/60">
                              {formatSalaryInr(member.salary)}
                            </span>
                          )}
                        </td>

                        {/* Delete Single Staff Action */}
                        <td
                          className="px-5 py-3.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setStaffToDelete(member)}
                            title={`Delete ${member.name} (${member.uid})`}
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

        {/* Staff Details Modal on Single Click */}
        {selectedStaff && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => setSelectedStaff(null)}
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
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Delete Single Staff Confirmation Modal */}
        {staffToDelete && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[3px]"
              onClick={() => !isDeleting && setStaffToDelete(null)}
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
                      Remove Staff Member?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => !isDeleting && setStaffToDelete(null)}
                    aria-label="Close confirmation dialog"
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 px-5 py-4 text-sm text-slate-600">
                  <p>
                    Remove{" "}
                    <strong className="font-semibold text-slate-900">
                      {staffToDelete.name}
                    </strong>{" "}
                    (<span className="font-mono">{staffToDelete.uid}</span>) from{" "}
                    <strong className="font-semibold text-slate-900">
                      {staffToDelete.diningHall}
                    </strong>
                    ?
                  </p>
                  <p className="text-xs text-slate-500">
                    Their login credentials will be immediately revoked and they
                    will no longer be able to sign in with UID{" "}
                    <strong className="font-mono text-slate-700">
                      {staffToDelete.uid}
                    </strong>
                    .
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50 px-5 py-3">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setStaffToDelete(null)}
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
                    {isDeleting ? "Removing..." : "Yes, Delete & Revoke Login"}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Delete All Staff Confirmation Modal */}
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
                      Delete All Staff &amp; Roles?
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
                    Are you sure you want to delete all{" "}
                    <strong className="font-semibold text-slate-900">
                      {staffList.length}
                    </strong>{" "}
                    staff and manager records?
                  </p>
                  <p className="text-xs text-slate-500">
                    All staff &amp; manager login credentials will be permanently
                    revoked until new staff are added or restored.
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
                    onClick={handleConfirmDeleteAll}
                    className="cursor-pointer rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting..." : "Yes, Delete All Staff"}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* Add Staff Modal */}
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
                    Add New Staff Member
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

                <form onSubmit={handleCreateStaffSubmit}>
                  <div className="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        UID *
                      </label>
                      <input
                        type="text"
                        required
                        value={newUid}
                        onChange={(e) => setNewUid(e.target.value)}
                        placeholder="e.g. KS-601"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g. Chef Rajinder"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Role *
                      </label>
                      <select
                        value={newRole}
                        onChange={(e) => setNewRole(e.target.value as StaffRole)}
                        className="h-9.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      >
                        {STAFF_ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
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

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Phone Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="+91 98765 00000"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Monthly Salary (INR) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={newSalary}
                        onChange={(e) => setNewSalary(e.target.value)}
                        placeholder="e.g. 24000"
                        className="h-9.5 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#f36f21] focus:outline-none"
                      />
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
                      Save Staff Member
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
