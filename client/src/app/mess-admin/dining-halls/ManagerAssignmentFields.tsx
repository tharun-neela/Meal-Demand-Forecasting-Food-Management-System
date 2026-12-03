"use client";

import React from "react";
import styles from "./diningHalls.module.css";

export interface ManagerDraft {
  uid: string;
  name: string;
  phone: string;
  salary: number | "";
}

export interface DiningHallFormState {
  name: string;
  status: "Active" | "Inactive";
  capacity: number | "";
  registered: number | "";
  staff: number | "";
  qrCode?: string;
  managers: ManagerDraft[];
}

export function createEmptyManagerDraft(): ManagerDraft {
  return {
    uid: "",
    name: "",
    phone: "",
    salary: "",
  };
}

interface ManagerAssignmentFieldsProps {
  managers: ManagerDraft[];
  onChange: (next: ManagerDraft[]) => void;
  error?: string | null;
}

export default function ManagerAssignmentFields({
  managers,
  onChange,
  error,
}: ManagerAssignmentFieldsProps) {
  const handleFieldChange = (
    index: number,
    field: keyof ManagerDraft,
    value: string
  ) => {
    const updated: ManagerDraft[] = managers.map((mgr, idx) => {
      if (idx !== index) return mgr;
      if (field === "salary") {
        const parsedSalary: number | "" = value === "" ? "" : Number(value);
        return { ...mgr, salary: parsedSalary };
      }
      return { ...mgr, [field]: value };
    });
    onChange(updated);
  };

  const handleAddManager = () => {
    onChange([...managers, createEmptyManagerDraft()]);
  };

  const handleRemoveManager = (index: number) => {
    if (managers.length <= 1) return;
    onChange(managers.filter((_, idx) => idx !== index));
  };

  return (
    <div className={styles.formGroup}>
      <div className={styles.managersHeaderRow}>
        <label className={styles.formLabel}>
          Assign Mess Manager(s) <span style={{ color: "#ef4444" }}>*</span>
        </label>
        <button
          type="button"
          onClick={handleAddManager}
          className={styles.btnAddManager}
        >
          + Add Another Manager
        </button>
      </div>

      <div className={styles.managersStack}>
        {managers.map((mgr, idx) => (
          <div key={idx} className={styles.managerRowCard}>
            <div className={styles.managerRowTop}>
              <span className={styles.managerRowBadge}>Manager #{idx + 1}</span>
              {managers.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveManager(idx)}
                  className={styles.btnRemoveManager}
                  aria-label={`Remove Manager #${idx + 1}`}
                >
                  Remove
                </button>
              )}
            </div>

            <div className={styles.managerInputsGrid}>
              <div className={styles.managerField}>
                <label className={styles.managerFieldLabel} htmlFor={`mgr-name-${idx}`}>
                  Manager Name *
                </label>
                <input
                  id={`mgr-name-${idx}`}
                  type="text"
                  required
                  placeholder="e.g. Mr. Rajesh Kumar"
                  value={mgr.name}
                  onChange={(e) => handleFieldChange(idx, "name", e.target.value)}
                  className={styles.managerInput}
                />
              </div>

              <div className={styles.managerField}>
                <label className={styles.managerFieldLabel} htmlFor={`mgr-uid-${idx}`}>
                  Manager UID *
                </label>
                <input
                  id={`mgr-uid-${idx}`}
                  type="text"
                  required
                  placeholder="e.g. MM-901"
                  value={mgr.uid}
                  onChange={(e) => handleFieldChange(idx, "uid", e.target.value)}
                  className={styles.managerInput}
                />
              </div>

              <div className={styles.managerField}>
                <label className={styles.managerFieldLabel} htmlFor={`mgr-phone-${idx}`}>
                  Phone Number *
                </label>
                <input
                  id={`mgr-phone-${idx}`}
                  type="tel"
                  required
                  placeholder="e.g. +91 98765 43210"
                  value={mgr.phone}
                  onChange={(e) => handleFieldChange(idx, "phone", e.target.value)}
                  className={styles.managerInput}
                />
              </div>

              <div className={styles.managerField}>
                <label className={styles.managerFieldLabel} htmlFor={`mgr-salary-${idx}`}>
                  Salary (₹ / Month) *
                </label>
                <input
                  id={`mgr-salary-${idx}`}
                  type="number"
                  min="0"
                  required
                  placeholder="e.g. 52000"
                  value={mgr.salary}
                  onChange={(e) => handleFieldChange(idx, "salary", e.target.value)}
                  className={styles.managerInput}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {error && <div className={styles.fieldError}>{error}</div>}
    </div>
  );
}
