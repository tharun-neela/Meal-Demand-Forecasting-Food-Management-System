"use client";

import React, { useState, useEffect } from "react";
import styles from "../menuManagement.module.css";
import { DayOfWeek, HostelMenuData, MealType, MenuWeekItem } from "../../../student/menu/menuSyncHelper";
import { parseDishInputText } from "../menuApi";

interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

function ModalShell({ isOpen, onClose, title, children }: BaseModalProps) {
  if (!isOpen) return null;
  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>{title}</h3>
          <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* =========================================================
   1. CREATE HOSTEL / MESS MODAL
   ========================================================= */
export function CreateHostelModal({
  isOpen,
  hostels,
  submitting,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  hostels: HostelMenuData[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (data: {
    hostelId: string;
    hostelName: string;
    linkedHallIds: string[];
    copyFromHostelId?: string;
    initialWeekId: string;
    initialWeekLabel: string;
  }) => Promise<void>;
}) {
  const [hostelId, setHostelId] = useState("");
  const [hostelName, setHostelName] = useState("");
  const [linkedHallIdsText, setLinkedHallIdsText] = useState("");
  const [copyFromHostelId, setCopyFromHostelId] = useState("");
  const [initialWeekId, setInitialWeekId] = useState("Week-01");
  const [initialWeekLabel, setInitialWeekLabel] = useState("Week 01 — Standard Rotation");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setHostelId("");
      setHostelName("");
      setLinkedHallIdsText("");
      setCopyFromHostelId("");
      setInitialWeekId("Week-01");
      setInitialWeekLabel("Week 01 — Standard Rotation");
      setError("");
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostelId.trim() || !hostelName.trim()) {
      setError("Please enter both Hostel/Mess ID and Name.");
      return;
    }
    setError("");
    const linked = linkedHallIdsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      await onSubmit({
        hostelId: hostelId.trim().toUpperCase(),
        hostelName: hostelName.trim(),
        linkedHallIds: linked.length > 0 ? linked : [hostelId.trim().toUpperCase()],
        copyFromHostelId: copyFromHostelId || undefined,
        initialWeekId: initialWeekId.trim() || "Week-01",
        initialWeekLabel: initialWeekLabel.trim() || "Week 01",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create Hostel/Mess");
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title="Add New Hostel / Mess Schedule">
      <form onSubmit={handleSubmit}>
        <div className={styles.modalBody}>
          {error && <div className={styles.modalError}>{error}</div>}
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Hostel / Mess ID *</label>
            <input
              className={styles.modalInput}
              placeholder="e.g., BH-03-M1 or GH-01-M1"
              value={hostelId}
              onChange={(e) => setHostelId(e.target.value)}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Hostel / Mess Display Name *</label>
            <input
              className={styles.modalInput}
              placeholder="e.g., BH-03 Dining Hall 1 (East Block)"
              value={hostelName}
              onChange={(e) => setHostelName(e.target.value)}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Sync Linked Hall Codes (optional, comma-separated)</label>
            <input
              className={styles.modalInput}
              placeholder="e.g., BH-03-M-1, BH-03-M1"
              value={linkedHallIdsText}
              onChange={(e) => setLinkedHallIdsText(e.target.value)}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Template Source</label>
            <select
              className={styles.modalSelect}
              value={copyFromHostelId}
              onChange={(e) => setCopyFromHostelId(e.target.value)}
            >
              <option value="">Start with empty starter week</option>
              {hostels.map((h) => (
                <option key={h.hostelId} value={h.hostelId}>
                  Clone all weeks from {h.hostelId === h.hostelName ? h.hostelName : `${h.hostelId} (${h.hostelName})`}
                </option>
              ))}
            </select>
          </div>
          {!copyFromHostelId && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "0.75rem" }}>
              <div className={styles.modalField}>
                <label className={styles.modalLabel}>Initial Week ID</label>
                <input
                  className={styles.modalInput}
                  value={initialWeekId}
                  onChange={(e) => setInitialWeekId(e.target.value)}
                />
              </div>
              <div className={styles.modalField}>
                <label className={styles.modalLabel}>Week Label</label>
                <input
                  className={styles.modalInput}
                  value={initialWeekLabel}
                  onChange={(e) => setInitialWeekLabel(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.primaryBtn} disabled={submitting}>
            {submitting ? "Creating..." : "Create Hostel Menu"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* =========================================================
   2. CREATE / DUPLICATE WEEK MODAL
   ========================================================= */
export function CreateWeekModal({
  isOpen,
  hostel,
  allHostels,
  submitting,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  hostel: HostelMenuData | null;
  allHostels: HostelMenuData[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (data: {
    weekId: string;
    weekLabel: string;
    notes: string;
    duplicateFromHostelId?: string;
    duplicateFromWeekId?: string;
    setAsActive: boolean;
  }) => Promise<void>;
}) {
  const [weekId, setWeekId] = useState("");
  const [weekLabel, setWeekLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [duplicateKey, setDuplicateKey] = useState("");
  const [setAsActive, setSetAsActive] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen && hostel) {
      const nextNum = hostel.weeks.length + 1;
      const padded = nextNum < 10 ? `0${nextNum}` : `${nextNum}`;
      setWeekId(`Week-${padded}`);
      setWeekLabel(`Week ${padded} — Rotating Cycle`);
      setNotes("");
      setDuplicateKey(hostel.weeks[0] ? `${hostel.hostelId}::${hostel.weeks[0].weekId}` : "");
      setSetAsActive(hostel.weeks.length === 0);
      setError("");
    }
  }, [isOpen, hostel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weekId.trim()) {
      setError("Week ID is required (e.g., Week-04).");
      return;
    }
    setError("");
    let duplicateFromHostelId: string | undefined;
    let duplicateFromWeekId: string | undefined;
    if (duplicateKey) {
      const [srcH, srcW] = duplicateKey.split("::");
      duplicateFromHostelId = srcH;
      duplicateFromWeekId = srcW;
    }

    try {
      await onSubmit({
        weekId: weekId.trim(),
        weekLabel: weekLabel.trim() || weekId.trim(),
        notes: notes.trim(),
        duplicateFromHostelId,
        duplicateFromWeekId,
        setAsActive,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create week schedule");
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title={`Create New Week — ${hostel?.hostelId || ""}`}>
      <form onSubmit={handleSubmit}>
        <div className={styles.modalBody}>
          {error && <div className={styles.modalError}>{error}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "0.75rem" }}>
            <div className={styles.modalField}>
              <label className={styles.modalLabel}>Week ID *</label>
              <input
                className={styles.modalInput}
                placeholder="e.g., Week-04"
                value={weekId}
                onChange={(e) => setWeekId(e.target.value)}
              />
            </div>
            <div className={styles.modalField}>
              <label className={styles.modalLabel}>Display Label *</label>
              <input
                className={styles.modalInput}
                placeholder="e.g., Week 04 — Festive Menu"
                value={weekLabel}
                onChange={(e) => setWeekLabel(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Duplicate Dishes From Existing Week (optional)</label>
            <select
              className={styles.modalSelect}
              value={duplicateKey}
              onChange={(e) => setDuplicateKey(e.target.value)}
            >
              <option value="">Start blank (all 7 days × 4 meal slots empty)</option>
              {allHostels.map((h) =>
                h.weeks.map((w) => (
                  <option key={`${h.hostelId}::${w.weekId}`} value={`${h.hostelId}::${w.weekId}`}>
                    Duplicate {h.hostelId} → {w.weekId} ({w.weekLabel})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Rotation Notes (optional)</label>
            <input
              className={styles.modalInput}
              placeholder="e.g., Seasonal winter rotation with special Sunday lunch"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={setAsActive}
              onChange={(e) => setSetAsActive(e.target.checked)}
            />
            Set as Active Live Week (immediately sync to Student & Manager portals)
          </label>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.primaryBtn} disabled={submitting}>
            {submitting ? "Creating..." : "Create Week Schedule"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* =========================================================
   3. EDIT WEEK DETAILS MODAL
   ========================================================= */
export function EditWeekModal({
  isOpen,
  week,
  isActiveWeek,
  submitting,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  week: MenuWeekItem | null;
  isActiveWeek: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (data: {
    newWeekId: string;
    weekLabel: string;
    notes: string;
    setAsActive: boolean;
  }) => Promise<void>;
}) {
  const [newWeekId, setNewWeekId] = useState("");
  const [weekLabel, setWeekLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [setAsActive, setSetAsActive] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen && week) {
      setNewWeekId(week.weekId);
      setWeekLabel(week.weekLabel);
      setNotes(week.notes || "");
      setSetAsActive(isActiveWeek);
      setError("");
    }
  }, [isOpen, week, isActiveWeek]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWeekId.trim() || !weekLabel.trim()) {
      setError("Week ID and Display Label are required.");
      return;
    }
    setError("");
    try {
      await onSubmit({
        newWeekId: newWeekId.trim(),
        weekLabel: weekLabel.trim(),
        notes: notes.trim(),
        setAsActive,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update week details");
    }
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title={`Edit Week Details — ${week?.weekId || ""}`}>
      <form onSubmit={handleSubmit}>
        <div className={styles.modalBody}>
          {error && <div className={styles.modalError}>{error}</div>}
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Week ID</label>
            <input
              className={styles.modalInput}
              value={newWeekId}
              onChange={(e) => setNewWeekId(e.target.value)}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Week Display Label</label>
            <input
              className={styles.modalInput}
              value={weekLabel}
              onChange={(e) => setWeekLabel(e.target.value)}
            />
          </div>
          <div className={styles.modalField}>
            <label className={styles.modalLabel}>Rotation Notes</label>
            <input
              className={styles.modalInput}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={setAsActive}
              onChange={(e) => setSetAsActive(e.target.checked)}
            />
            Active Live Week for this Hostel/Mess
          </label>
        </div>
        <div className={styles.modalFooter}>
          <button type="button" className={styles.secondaryBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.primaryBtn} disabled={submitting}>
            {submitting ? "Saving..." : "Save Week Details"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* =========================================================
   4. MEAL SLOT BULK EDITOR MODAL (Add Multiple / Re-edit All)
   ========================================================= */
export function MealSlotModal({
  isOpen,
  hostelId,
  weekId,
  day,
  mealType,
  initialDishes,
  submitting,
  onClose,
  onSaveDishes,
}: {
  isOpen: boolean;
  hostelId: string;
  weekId: string;
  day: DayOfWeek;
  mealType: MealType;
  initialDishes: string[];
  submitting: boolean;
  onClose: () => void;
  onSaveDishes: (dishes: string[]) => Promise<void>;
}) {
  const [dishes, setDishes] = useState<string[]>([]);
  const [bulkInput, setBulkInput] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setDishes([...initialDishes]);
      setBulkInput("");
      setEditingIndex(null);
      setEditingValue("");
      setError("");
    }
  }, [isOpen, initialDishes]);

  const handleAppendBulk = () => {
    const parsed = parseDishInputText(bulkInput);
    if (parsed.length === 0) return;
    const seen = new Set(dishes.map((d) => d.toLowerCase()));
    const merged = [...dishes];
    for (const item of parsed) {
      if (!seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        merged.push(item);
      }
    }
    setDishes(merged);
    setBulkInput("");
  };

  const commitInlineEdit = (idx: number) => {
    const trimmed = editingValue.trim();
    if (!trimmed) {
      setDishes((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setDishes((prev) => prev.map((d, i) => (i === idx ? trimmed : d)));
    }
    setEditingIndex(null);
    setEditingValue("");
  };

  const handleSave = async () => {
    setError("");
    try {
      const pending = parseDishInputText(bulkInput);
      const finalDishes = [...dishes];
      const seen = new Set(finalDishes.map((d) => d.toLowerCase()));
      for (const item of pending) {
        if (!seen.has(item.toLowerCase())) {
          seen.add(item.toLowerCase());
          finalDishes.push(item);
        }
      }
      await onSaveDishes(finalDishes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save meal slot");
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={`${hostelId} › ${weekId} › ${day} › ${mealType}`}
    >
      <div className={styles.modalBody}>
        {error && <div className={styles.modalError}>{error}</div>}

        <div className={styles.modalField}>
          <label className={styles.modalLabel}>Add One or Multiple Dishes (comma or new-line separated)</label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <textarea
              rows={2}
              className={styles.modalTextarea}
              placeholder="e.g., Paneer Butter Masala, Tandoori Roti, Jeera Rice"
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              style={{ height: "auto", alignSelf: "stretch" }}
              onClick={handleAppendBulk}
            >
              + Add
            </button>
          </div>
        </div>

        <div className={styles.modalField}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label className={styles.modalLabel}>Current Dishes ({dishes.length})</label>
            {dishes.length > 0 && (
              <button
                type="button"
                className={styles.cardSmallDangerBtn}
                onClick={() => setDishes([])}
              >
                Clear List
              </button>
            )}
          </div>
          {dishes.length === 0 ? (
            <div className={styles.emptySlotHint}>No dishes added yet for this slot.</div>
          ) : (
            <div className={styles.dishTagList}>
              {dishes.map((dish, idx) =>
                editingIndex === idx ? (
                  <div key={`${dish}-${idx}`} className={styles.inlineEditForm}>
                    <input
                      autoFocus
                      className={styles.inlineEditInput}
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitInlineEdit(idx);
                        } else if (e.key === "Escape") {
                          setEditingIndex(null);
                        }
                      }}
                      onBlur={() => commitInlineEdit(idx)}
                    />
                  </div>
                ) : (
                  <span key={`${dish}-${idx}`} className={styles.dishTag}>
                    <span
                      className={styles.dishTagName}
                      title="Click to rename dish"
                      onClick={() => {
                        setEditingIndex(idx);
                        setEditingValue(dish);
                      }}
                    >
                      {dish}
                    </span>
                    <button
                      type="button"
                      className={`${styles.tagIconBtn} ${styles.tagDeleteBtn}`}
                      aria-label={`Remove ${dish}`}
                      onClick={() => setDishes((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>
                  </span>
                )
              )}
            </div>
          )}
        </div>
      </div>
      <div className={styles.modalFooter}>
        <button type="button" className={styles.secondaryBtn} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={styles.primaryBtn} disabled={submitting} onClick={handleSave}>
          {submitting ? "Syncing to DB..." : "Save & Sync Slot"}
        </button>
      </div>
    </ModalShell>
  );
}

/* =========================================================
   5. DESTRUCTIVE ACTION CONFIRMATION MODAL
   ========================================================= */
export function ConfirmActionModal({
  isOpen,
  title,
  message,
  confirmLabel,
  submitting,
  onClose,
  onConfirm,
}: {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  return (
    <ModalShell isOpen={isOpen} onClose={onClose} title={title}>
      <div className={styles.modalBody}>
        <p style={{ margin: 0, fontSize: "0.92rem", color: "#334155", lineHeight: 1.5 }}>{message}</p>
      </div>
      <div className={styles.modalFooter}>
        <button type="button" className={styles.secondaryBtn} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.primaryBtn}
          style={{ backgroundColor: "#e11d48" }}
          disabled={submitting}
          onClick={onConfirm}
        >
          {submitting ? "Processing..." : confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
