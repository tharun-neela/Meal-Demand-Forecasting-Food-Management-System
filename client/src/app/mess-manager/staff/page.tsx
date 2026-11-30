"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./managerStaff.module.css";
import {
  KitchenStaffMember,
  getStoredStaff,
  saveStoredStaff,
  resetStoredStaff,
  clearAllStoredStaff,
} from "./staffData";

export default function MessManagerStaffPage() {
  const [staffList, setStaffList] = useState<KitchenStaffMember[]>([]);
  const [managerHallId, setManagerHallId] = useState("BH-01-M-1");
  const [managerHallName, setManagerHallName] = useState("BH-01 Dining Hall 1");

  // Filter & Search states
  const [hallScope, setHallScope] = useState<"my_hall" | "all">("my_hall");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [shiftFilter, setShiftFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Modal states
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isClearAllModalOpen, setIsClearAllModalOpen] = useState(false);
  const [staffToDelete, setStaffToDelete] = useState<KitchenStaffMember | null>(null);

  // Form Fields
  const [formName, setFormName] = useState("");
  const [formId, setFormId] = useState("");
  const [formRole, setFormRole] = useState<KitchenStaffMember["role"]>("Main Cook");
  const [formShift, setFormShift] = useState<KitchenStaffMember["shift"]>("Morning (06:00 - 14:00)");
  const [formStatus, setFormStatus] = useState<KitchenStaffMember["status"]>("Active");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formSpecialty, setFormSpecialty] = useState("");
  const [formExperience, setFormExperience] = useState("");

  // Load manager hall and staff on mount
  useEffect(() => {
    try {
      const storedHall = localStorage.getItem("lpu_user_hall_id");
      if (storedHall) {
        setManagerHallId(storedHall);
        if (storedHall.includes("BH-01")) setManagerHallName("BH-01 Dining Hall 1");
        else if (storedHall.includes("BH-02")) setManagerHallName("BH-02 Dining Hall 1");
        else if (storedHall.includes("BH-03")) setManagerHallName("BH-03 Dining Hall 1");
        else if (storedHall.includes("BH-04")) setManagerHallName("BH-04 Dining Hall 1");
        else if (storedHall.includes("BH-10")) setManagerHallName("BH-10 Dining Hall 1");
      }
    } catch {
      // ignore
    }

    const loaded = getStoredStaff();
    setStaffList(loaded);

    const handleUpdate = () => {
      setStaffList(getStoredStaff());
    };
    window.addEventListener("kitchenStaffUpdated", handleUpdate);
    return () => window.removeEventListener("kitchenStaffUpdated", handleUpdate);
  }, []);

  // Filter staff working under this manager's hall or all halls
  const hallStaff = useMemo(() => {
    if (hallScope === "all") return staffList;
    return staffList.filter(
      (s) =>
        !managerHallId ||
        s.hallId.toLowerCase() === managerHallId.toLowerCase() ||
        s.hallId.toLowerCase().includes(managerHallId.toLowerCase().split("-")[0])
    );
  }, [staffList, managerHallId, hallScope]);

  // Filtered by query & dropdowns
  const filteredStaff = useMemo(() => {
    return hallStaff.filter((staff) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        staff.fullName.toLowerCase().includes(q) ||
        staff.id.toLowerCase().includes(q) ||
        staff.specialty.toLowerCase().includes(q) ||
        staff.phone.includes(q);

      const matchesRole = roleFilter === "All" || staff.role === roleFilter;
      const matchesShift = shiftFilter === "All" || staff.shift === shiftFilter;
      const matchesStatus = statusFilter === "All" || staff.status === statusFilter;

      return matchesSearch && matchesRole && matchesShift && matchesStatus;
    });
  }, [hallStaff, searchQuery, roleFilter, shiftFilter, statusFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = hallStaff.length;
    const active = hallStaff.filter((s) => s.status === "Active").length;
    const onLeave = hallStaff.filter((s) => s.status === "On Leave").length;
    const chefs = hallStaff.filter(
      (s) => s.role === "Head Chef" || s.role === "Sous Chef" || s.role === "Main Cook"
    ).length;
    return { total, active, onLeave, chefs };
  }, [hallStaff]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingStaffId(null);
    setFormName("");
    setFormId(`KS-${Math.floor(100 + Math.random() * 900)}`);
    setFormRole("Main Cook");
    setFormShift("Morning (06:00 - 14:00)");
    setFormStatus("Active");
    setFormPhone("+91 ");
    setFormEmail("");
    setFormSpecialty("");
    setFormExperience("3 Years");
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (staff: KitchenStaffMember) => {
    setEditingStaffId(staff.id);
    setFormName(staff.fullName);
    setFormId(staff.id);
    setFormRole(staff.role);
    setFormShift(staff.shift);
    setFormStatus(staff.status);
    setFormPhone(staff.phone);
    setFormEmail(staff.email);
    setFormSpecialty(staff.specialty);
    setFormExperience(staff.experience);
    setIsFormModalOpen(true);
  };

  // Save (Create or Edit)
  const handleSaveStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formId.trim()) return;

    if (editingStaffId) {
      // Edit existing
      const updated = staffList.map((s) => {
        if (s.id === editingStaffId) {
          return {
            ...s,
            fullName: formName.trim(),
            role: formRole,
            shift: formShift,
            status: formStatus,
            phone: formPhone.trim(),
            email: formEmail.trim() || `${formName.toLowerCase().replace(/\s+/g, ".")}.${formId.toLowerCase()}@lpu.in`,
            specialty: formSpecialty.trim() || s.specialty,
            experience: formExperience.trim() || s.experience,
          };
        }
        return s;
      });
      setStaffList(updated);
      saveStoredStaff(updated);
    } else {
      // Create new
      const newStaff: KitchenStaffMember = {
        id: formId.trim().toUpperCase(),
        fullName: formName.trim(),
        role: formRole,
        hallId: managerHallId,
        hallName: managerHallName,
        phone: formPhone.trim() || "+91 98765-00000",
        email: formEmail.trim() || `${formName.toLowerCase().replace(/\s+/g, ".")}@lpu.in`,
        shift: formShift,
        status: formStatus,
        specialty: formSpecialty.trim() || "General Kitchen Prep & Meal Distribution",
        joiningDate: new Date().toISOString().split("T")[0],
        experience: formExperience.trim() || "2 Years",
      };
      const updated = [newStaff, ...staffList];
      setStaffList(updated);
      saveStoredStaff(updated);
    }

    setIsFormModalOpen(false);
  };

  // Open Delete Dialog
  const handleOpenDelete = (staff: KitchenStaffMember) => {
    setStaffToDelete(staff);
    setIsDeleteModalOpen(true);
  };

  // Confirm Delete Individual
  const handleConfirmDelete = () => {
    if (!staffToDelete) return;
    const updated = staffList.filter((s) => s.id !== staffToDelete.id);
    setStaffList(updated);
    saveStoredStaff(updated);
    setIsDeleteModalOpen(false);
    setStaffToDelete(null);
  };

  // Confirm Clear All Staff
  const handleConfirmClearAll = () => {
    clearAllStoredStaff();
    setStaffList([]);
    setIsClearAllModalOpen(false);
  };

  // Restore Default Sample Staff
  const handleRestoreDemo = () => {
    const restored = resetStoredStaff();
    setStaffList(restored);
  };

  return (
    <div className={styles.staffContainer}>
      {/* Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerTextGroup}>
          <h1 className={styles.pageTitle}>Kitchen Staff Management</h1>
        </div>

        <div className={styles.headerActionGroup}>
          {staffList.length > 0 && (
            <button
              type="button"
              onClick={() => setIsClearAllModalOpen(true)}
              className={styles.btnClearRoster}
              title="Delete all kitchen staff from roster"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              <span>Clear All Staff</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreate}
            className={styles.btnAddStaff}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>+ Add Kitchen Staff</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconOrange}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.total}</span>
            <span className={styles.kpiLabel}>Total Kitchen Personnel</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconGreen}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.active}</span>
            <span className={styles.kpiLabel}>On Duty / Active Today</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconAmber}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.onLeave}</span>
            <span className={styles.kpiLabel}>On Leave / Off Duty</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconBlue}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.chefs}</span>
            <span className={styles.kpiLabel}>Chefs &amp; Main Cooks</span>
          </div>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className={styles.controlsBar}>
        <div className={styles.hallScopeToggle}>
          <button
            type="button"
            onClick={() => setHallScope("my_hall")}
            className={`${styles.hallScopeBtn} ${hallScope === "my_hall" ? styles.hallScopeBtnActive : ""}`}
          >
            My Hall ({managerHallId})
          </button>
          <button
            type="button"
            onClick={() => setHallScope("all")}
            className={`${styles.hallScopeBtn} ${hallScope === "all" ? styles.hallScopeBtnActive : ""}`}
          >
            All Campus Halls
          </button>
        </div>

        <div className={styles.searchBox}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search staff by name, ID, specialty, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filtersGroup}>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Role"
          >
            <option value="All">All Roles</option>
            <option value="Head Chef">Head Chef</option>
            <option value="Sous Chef">Sous Chef</option>
            <option value="Main Cook">Main Cook</option>
            <option value="Assistant Cook">Assistant Cook</option>
            <option value="Baker / Roti Specialist">Baker / Roti Specialist</option>
            <option value="Prep Assistant">Prep Assistant</option>
            <option value="Dishwasher & Hygiene Crew">Dishwasher & Hygiene Crew</option>
            <option value="Inventory & Storekeeper">Inventory & Storekeeper</option>
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Shift"
          >
            <option value="All">All Shifts</option>
            <option value="Morning (06:00 - 14:00)">Morning (06:00 - 14:00)</option>
            <option value="Evening (14:00 - 22:00)">Evening (14:00 - 22:00)</option>
            <option value="Full Day / Rotating">Full Day / Rotating</option>
            <option value="Night Prep (22:00 - 06:00)">Night Prep (22:00 - 06:00)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Status"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="On Leave">On Leave</option>
            <option value="Off Duty">Off Duty</option>
          </select>
        </div>
      </div>

      {/* Staff Grid */}
      {filteredStaff.length === 0 ? (
        <div className={styles.emptyState}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 1rem auto" }}>
            <circle cx="12" cy="12" r="10" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
          <h3 style={{ margin: "0 0 0.5rem 0", color: "#1e293b" }}>
            {staffList.length === 0 ? "No Kitchen Staff in Roster" : "No Kitchen Staff Found"}
          </h3>
          <p style={{ margin: "0 0 1.25rem 0" }}>
            {staffList.length === 0
              ? "All kitchen staff have been deleted. You can create new kitchen staff or restore the initial sample roster."
              : "Try adjusting your search criteria or role/shift filters."}
          </p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
            <button
              type="button"
              onClick={handleOpenCreate}
              className={styles.btnSave}
            >
              + Add Kitchen Staff
            </button>
            {staffList.length === 0 && (
              <button
                type="button"
                onClick={handleRestoreDemo}
                className={styles.btnCancel}
              >
                Restore Demo Staff
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.staffGrid}>
          {filteredStaff.map((staff) => {
            const initials = staff.fullName
              .split(" ")
              .filter(Boolean)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();

            return (
              <div key={staff.id} className={styles.staffCard}>
                <div>
                  <div className={styles.cardTopRow}>
                    <div className={styles.staffIdentity}>
                      <div className={styles.avatarCircle}>{initials}</div>
                      <div className={styles.nameGroup}>
                        <span className={styles.staffName}>{staff.fullName}</span>
                        <span className={styles.staffIdBadge}>{staff.id}</span>
                      </div>
                    </div>

                    <div>
                      {staff.status === "Active" && (
                        <span className={styles.statusBadgeActive}>
                          <span className={styles.statusDotActive} />
                          Active
                        </span>
                      )}
                      {staff.status === "On Leave" && (
                        <span className={styles.statusBadgeLeave}>
                          <span className={styles.statusDotLeave} />
                          On Leave
                        </span>
                      )}
                      {staff.status === "Off Duty" && (
                        <span className={styles.statusBadgeOff}>
                          <span className={styles.statusDotOff} />
                          Off Duty
                        </span>
                      )}
                    </div>
                  </div>

                  <div className={styles.cardDetailsList}>
                    <div className={styles.detailRow}>
                      <span className={styles.detailKey}>Role</span>
                      <span className={styles.roleTag}>{staff.role}</span>
                    </div>

                    <div className={styles.detailRow}>
                      <span className={styles.detailKey}>Assigned Shift</span>
                      <span className={styles.detailValue}>{staff.shift}</span>
                    </div>

                    <div className={styles.detailRow}>
                      <span className={styles.detailKey}>Contact Phone</span>
                      <span className={styles.detailValue}>{staff.phone}</span>
                    </div>

                    <div className={styles.detailRow}>
                      <span className={styles.detailKey}>Experience</span>
                      <span className={styles.detailValue}>{staff.experience}</span>
                    </div>
                  </div>

                  <div className={styles.specialtyBox}>
                    <span className={styles.specialtyLabel}>Specialty:</span>
                    {staff.specialty}
                  </div>
                </div>

                <div className={styles.cardActionsRow}>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(staff)}
                    className={styles.btnEdit}
                    title="Edit staff details"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenDelete(staff)}
                    className={styles.btnDelete}
                    title="Remove staff member"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isFormModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsFormModalOpen(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {editingStaffId ? "Edit Kitchen Staff Member" : "Add New Kitchen Staff"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className={styles.modalCloseBtn}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveStaff}>
              <div className={styles.modalBody}>
                <div className={styles.formGrid}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Chef Gurpreet Singh"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className={styles.inputField}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Staff ID *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. KS-105"
                      value={formId}
                      onChange={(e) => setFormId(e.target.value)}
                      className={styles.inputField}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Role &amp; Title *</label>
                    <select
                      value={formRole}
                      onChange={(e) => setFormRole(e.target.value as KitchenStaffMember["role"])}
                      className={styles.selectField}
                    >
                      <option value="Head Chef">Head Chef</option>
                      <option value="Sous Chef">Sous Chef</option>
                      <option value="Main Cook">Main Cook</option>
                      <option value="Assistant Cook">Assistant Cook</option>
                      <option value="Baker / Roti Specialist">Baker / Roti Specialist</option>
                      <option value="Prep Assistant">Prep Assistant</option>
                      <option value="Dishwasher & Hygiene Crew">Dishwasher &amp; Hygiene Crew</option>
                      <option value="Inventory & Storekeeper">Inventory &amp; Storekeeper</option>
                    </select>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Shift Timing *</label>
                    <select
                      value={formShift}
                      onChange={(e) => setFormShift(e.target.value as KitchenStaffMember["shift"])}
                      className={styles.selectField}
                    >
                      <option value="Morning (06:00 - 14:00)">Morning (06:00 - 14:00)</option>
                      <option value="Evening (14:00 - 22:00)">Evening (14:00 - 22:00)</option>
                      <option value="Full Day / Rotating">Full Day / Rotating</option>
                      <option value="Night Prep (22:00 - 06:00)">Night Prep (22:00 - 06:00)</option>
                    </select>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Operational Status *</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as KitchenStaffMember["status"])}
                      className={styles.selectField}
                    >
                      <option value="Active">Active (On Duty)</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Off Duty">Off Duty</option>
                    </select>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Experience</label>
                    <input
                      type="text"
                      placeholder="e.g. 5 Years"
                      value={formExperience}
                      onChange={(e) => setFormExperience(e.target.value)}
                      className={styles.inputField}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Contact Phone</label>
                    <input
                      type="tel"
                      placeholder="e.g. +91 98765-43210"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className={styles.inputField}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Work Email</label>
                    <input
                      type="email"
                      placeholder="e.g. chef.name@lpu.in"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className={styles.inputField}
                    />
                  </div>

                  <div className={styles.fieldGroupFull}>
                    <label className={styles.fieldLabel}>Culinary Specialty / Station Notes</label>
                    <textarea
                      placeholder="e.g. Master of Tandoor & North Indian Gravies, oversees morning batch frying..."
                      value={formSpecialty}
                      onChange={(e) => setFormSpecialty(e.target.value)}
                      className={styles.textareaField}
                    />
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className={styles.btnCancel}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnSave}>
                  {editingStaffId ? "Update Staff Details" : "Save Kitchen Staff"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && staffToDelete && (
        <div className={styles.modalOverlay} onClick={() => setIsDeleteModalOpen(false)}>
          <div className={`${styles.modalCard} ${styles.deleteModalCard}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Confirm Staff Removal</h3>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className={styles.modalCloseBtn}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={styles.modalBody}>
              <p className={styles.deleteWarningText}>
                Are you sure you want to remove <span className={styles.deleteStaffHighlight}>{staffToDelete.fullName} ({staffToDelete.id})</span> from the kitchen roster of <strong>{managerHallName}</strong>?
              </p>
              <p style={{ fontSize: "0.82rem", color: "#64748b", margin: "0.5rem 0 0 0" }}>
                This staff member will be removed from active shifts and duty logs.
              </p>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className={styles.btnCancel}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className={styles.btnConfirmDelete}
              >
                Yes, Remove Staff
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {isClearAllModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsClearAllModalOpen(false)}>
          <div className={`${styles.modalCard} ${styles.deleteModalCard}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle} style={{ color: "#dc2626" }}>Delete All Kitchen Staff?</h3>
              <button
                type="button"
                onClick={() => setIsClearAllModalOpen(false)}
                className={styles.modalCloseBtn}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className={styles.modalBody}>
              <p className={styles.deleteWarningText}>
                Are you sure you want to completely clear and delete all <strong>{staffList.length}</strong> staff members from the kitchen roster?
              </p>
              <p style={{ fontSize: "0.82rem", color: "#64748b", margin: "0.5rem 0 0 0" }}>
                This will empty the kitchen staff roster in storage. They will not be automatically recreated.
              </p>
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                onClick={() => setIsClearAllModalOpen(false)}
                className={styles.btnCancel}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className={styles.btnConfirmDelete}
              >
                Yes, Delete All Staff
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
