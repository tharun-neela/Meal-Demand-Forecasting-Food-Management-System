"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Hash,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  Users,
  X,
} from "lucide-react";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import ModalPortal from "@/components/ModalPortal";
import { loadDiningHalls } from "../../mess-admin/dining-halls/diningHallsData";
import {
  KitchenOperationalRole,
  loadStaffList,
  MANAGER_UNDER_ROLES,
  roleBadgeStyle,
  sameDiningHallLabel,
  saveStaffList,
  StaffRecord,
} from "../../mess-admin/staff/staffData";

interface ManagerScopedStaff {
  uid: string;
  name: string;
  role: KitchenOperationalRole;
  diningHall: string;
}

type SortField = "uid" | "name" | "role";
type SortDirection = "asc" | "desc";

function isOperationalRole(role: string): role is KitchenOperationalRole {
  return (MANAGER_UNDER_ROLES as string[]).includes(role);
}

function resolveLocalManagerHallName(
  managerUid: string,
  hallHint: string
): string | null {
  const cleanUid = managerUid.trim().toLowerCase();
  const localStaff = loadStaffList();
  const localHalls = loadDiningHalls();

  if (cleanUid) {
    const matchedStaffMgr = localStaff.find(
      (s) => s.uid.trim().toLowerCase() === cleanUid && s.role === "Manager"
    );
    if (matchedStaffMgr) return matchedStaffMgr.diningHall;

    const matchedHallByMgr = localHalls.find((h) =>
      h.managers?.some((m) => m.uid.trim().toLowerCase() === cleanUid)
    );
    if (matchedHallByMgr) return matchedHallByMgr.name;
  }

  const cleanHint = hallHint.trim();
  if (cleanHint) {
    const matchedHall = localHalls.find(
      (h) =>
        h.id.toLowerCase() === cleanHint.toLowerCase() ||
        h.name.toLowerCase() === cleanHint.toLowerCase() ||
        sameDiningHallLabel(h.name, cleanHint)
    );
    if (matchedHall) return matchedHall.name;
  }

  return null;
}

export default function MessManagerStaffPage() {
  const [staffList, setStaffList] = useState<ManagerScopedStaff[]>([]);
  const [managerHallName, setManagerHallName] = useState<string | null>(null);
  const [managerUid, setManagerUid] = useState<string>("");
  const [hallHint, setHallHint] = useState<string>("");

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  // Sorting State
  const [sortField, setSortField] = useState<SortField>("uid");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");

  // Row detail modal (strictly UID, Name, Role only)
  const [selectedStaff, setSelectedStaff] = useState<ManagerScopedStaff | null>(
    null
  );
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
    }, 4000);
  }, []);

  const syncManagerScopedStaff = useCallback(async () => {
    let storedUid = "";
    let storedHallId = "";
    let storedHallName = "";
    let token: string | null = null;

    try {
      storedUid = localStorage.getItem("lpu_user_id") || "";
      storedHallId = localStorage.getItem("lpu_user_hall_id") || "";
      storedHallName = localStorage.getItem("lpu_user_hall_name") || "";
      token =
        sessionStorage.getItem("lpu_mess_jwt") ||
        localStorage.getItem("lpu_mess_jwt");
    } catch {
      // ignore storage errors
    }

    const hint = storedHallName || storedHallId;
    setManagerUid(storedUid);
    setHallHint(hint);

    // Local strictly scoped baseline
    const localResolvedHall = resolveLocalManagerHallName(storedUid, hint);
    const filterLocalForHall = (hall: string | null): ManagerScopedStaff[] => {
      if (!hall) return [];
      return loadStaffList()
        .filter(
          (m) =>
            m.role !== "Manager" &&
            isOperationalRole(m.role) &&
            sameDiningHallLabel(m.diningHall, hall)
        )
        .map((m) => ({
          uid: m.uid,
          name: m.name,
          role: m.role as KitchenOperationalRole,
          diningHall: m.diningHall,
        }));
    };

    if (localResolvedHall) {
      setManagerHallName(localResolvedHall);
      setStaffList(filterLocalForHall(localResolvedHall));
    }

    try {
      const qs = new URLSearchParams();
      if (storedUid) qs.set("managerUid", storedUid);
      if (hint) qs.set("hallHint", hint);

      const res = await fetch(
        `${getApiBaseUrl()}/manager/staff?${qs.toString()}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: "no-store",
        }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.success) {
        const resolvedHall =
          typeof json.diningHall === "string" && json.diningHall.trim()
            ? json.diningHall.trim()
            : localResolvedHall;

        setManagerHallName(resolvedHall);

        if (Array.isArray(json.data)) {
          const sanitized: ManagerScopedStaff[] = (
            json.data as Array<Partial<ManagerScopedStaff>>
          )
            .filter(
              (m): m is ManagerScopedStaff =>
                Boolean(m.uid && m.name && m.role && isOperationalRole(m.role)) &&
                (!resolvedHall || sameDiningHallLabel(m.diningHall, resolvedHall))
            )
            .map((m) => ({
              uid: m.uid,
              name: m.name,
              role: m.role,
              diningHall: m.diningHall,
            }));
          setStaffList(sanitized);
        }
      }
    } catch {
      // Offline fallback uses strictly hall-scoped local storage above
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (active) await syncManagerScopedStaff();
    };
    void init();

    const handleSync = () => {
      void syncManagerScopedStaff();
    };

    window.addEventListener("staffUpdated", handleSync);
    window.addEventListener("diningHallsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      window.removeEventListener("staffUpdated", handleSync);
      window.removeEventListener("diningHallsUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [syncManagerScopedStaff]);

  useEffect(() => {
    if (!selectedStaff) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedStaff(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedStaff]);

  const filteredStaff = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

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
      return true;
    });

    return [...list].sort((a, b) => {
      const valA = a[sortField].toLowerCase();
      const valB = b[sortField].toLowerCase();
      const cmp = valA.localeCompare(valB, undefined, { numeric: true });
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [staffList, searchQuery, roleFilter, sortField, sortDir]);

  const hasActiveFilters = searchQuery.trim().length > 0 || roleFilter !== "all";

  const handleResetFilters = () => {
    setSearchQuery("");
    setRoleFilter("all");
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

  const handleRoleChange = async (
    member: ManagerScopedStaff,
    nextRole: KitchenOperationalRole
  ) => {
    if (nextRole === member.role) return;
    const previousList = staffList;
    setUpdatingUid(member.uid);

    // Optimistic update
    const nextList = staffList.map((m) =>
      m.uid === member.uid ? { ...m, role: nextRole } : m
    );
    setStaffList(nextList);
    if (selectedStaff?.uid === member.uid) {
      setSelectedStaff({ ...selectedStaff, role: nextRole });
    }

    try {
      const token =
        sessionStorage.getItem("lpu_mess_jwt") ||
        localStorage.getItem("lpu_mess_jwt");

      const res = await fetch(
        `${getApiBaseUrl()}/manager/staff/${encodeURIComponent(member.uid)}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            role: nextRole,
            managerUid,
            hallHint,
          }),
        }
      );

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || "Unable to update staff role.");
      }

      // Sync updated role back into shared local staff storage (keeps Admin page in sync)
      const fullLocal = loadStaffList();
      const updatedFull: StaffRecord[] = fullLocal.map((r) =>
        r.uid.toLowerCase() === member.uid.toLowerCase()
          ? { ...r, role: nextRole }
          : r
      );
      saveStaffList(updatedFull);

      showFeedback(
        "success",
        `Updated role of ${member.name} (${member.uid}) from ${member.role} to ${nextRole}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update role.";
      if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network")) {
        const fullLocal = loadStaffList();
        const updatedFull: StaffRecord[] = fullLocal.map((r) =>
          r.uid.toLowerCase() === member.uid.toLowerCase()
            ? { ...r, role: nextRole }
            : r
        );
        saveStaffList(updatedFull);
        showFeedback(
          "success",
          `Updated role of ${member.name} (${member.uid}) to ${nextRole}.`
        );
      } else {
        setStaffList(previousList);
        showFeedback("error", msg);
      }
    } finally {
      setUpdatingUid(null);
    }
  };

  return (
    <div className="min-h-[calc(100vh-82px)] w-full bg-[#f8fafc]">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5 px-4 py-6 sm:px-8">
        {/* Search & Filters Bar (Same UI as Admin Portal, Scoped to Manager's Hall) */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
            {/* UID / Name Search */}
            <div className="flex flex-col gap-1.5 lg:col-span-7">
              <label
                htmlFor="manager-staff-search"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                UID / Staff Search
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="manager-staff-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by UID or name"
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Role Filter */}
            <div className="flex flex-col gap-1.5 lg:col-span-5">
              <label
                htmlFor="manager-filter-role"
                className="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
              >
                Role
              </label>
              <div className="relative flex items-center">
                <select
                  id="manager-filter-role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-300 bg-white pr-9 pl-3 text-sm font-medium text-slate-800 focus:border-[#f36f21] focus:ring-2 focus:ring-[#f36f21]/15 focus:outline-none"
                >
                  <option value="all">All Roles</option>
                  {MANAGER_UNDER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Record Count & Reset Row */}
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
            </div>
          </div>
        </div>

        {/* Role Update Feedback Banner */}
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

        {/* Scoped Staff & Roles Table (UID, Name, Role only) */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                  <th className="w-1/3 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("uid")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>UID</span>
                      {renderSortIcon("uid")}
                    </button>
                  </th>
                  <th className="w-1/3 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("name")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Name</span>
                      {renderSortIcon("name")}
                    </button>
                  </th>
                  <th className="w-1/3 px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort("role")}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-left uppercase transition-colors hover:text-slate-900"
                    >
                      <span>Role</span>
                      {renderSortIcon("role")}
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-14 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <Search className="h-5 w-5" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {staffList.length === 0
                            ? `No staff assigned to ${managerHallName || "your dining hall"}`
                            : "No staff records found"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {staffList.length === 0
                            ? "You can only view staff working directly inside your assigned dining hall."
                            : "Try a different UID/name or adjust the selected role filter."}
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
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((member) => (
                    <tr
                      key={member.uid}
                      onClick={() => setSelectedStaff(member)}
                      className="cursor-pointer transition-colors hover:bg-orange-50/45"
                      title="Click to inspect staff UID, name, and role"
                    >
                      <td className="w-1/3 px-5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                          {member.uid}
                        </span>
                      </td>

                      <td className="w-1/3 truncate px-5 py-3.5 font-medium whitespace-nowrap text-slate-900">
                        {member.name}
                      </td>

                      <td
                        className="w-1/3 px-5 py-3.5 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="relative inline-flex items-center">
                          <select
                            aria-label={`Change role for ${member.name}`}
                            value={member.role}
                            disabled={updatingUid === member.uid}
                            onChange={(e) =>
                              void handleRoleChange(
                                member,
                                e.target.value as KitchenOperationalRole
                              )
                            }
                            className={`cursor-pointer appearance-none rounded-full border py-1 pr-7 pl-3 text-xs font-semibold transition focus:ring-2 focus:ring-[#f36f21]/20 focus:outline-none disabled:opacity-60 ${roleBadgeStyle(
                              member.role
                            )}`}
                          >
                            {MANAGER_UNDER_ROLES.map((roleOption) => (
                              <option
                                key={roleOption}
                                value={roleOption}
                                className="bg-white text-slate-800"
                              >
                                {roleOption}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 opacity-70" />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Staff Details Modal (Strictly UID, Name, Role only) */}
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
                      <User className="h-3.5 w-3.5" />
                      <span>Name</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {selectedStaff.name}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Role ({managerHallName || selectedStaff.diningHall})</span>
                    </div>
                    <div className="mt-2">
                      <select
                        aria-label={`Update role for ${selectedStaff.name}`}
                        value={selectedStaff.role}
                        disabled={updatingUid === selectedStaff.uid}
                        onChange={(e) =>
                          void handleRoleChange(
                            selectedStaff,
                            e.target.value as KitchenOperationalRole
                          )
                        }
                        className="h-9.5 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-[#f36f21] focus:outline-none"
                      >
                        {MANAGER_UNDER_ROLES.map((roleOption) => (
                          <option key={roleOption} value={roleOption}>
                            {roleOption}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </div>
  );
}
