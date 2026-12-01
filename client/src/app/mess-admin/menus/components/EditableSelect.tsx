"use client";

import React, { useEffect, useRef, useState } from "react";
import styles from "../menuManagement.module.css";

export interface EditableSelectOption {
  id: string;
  label: string;
  badgeText?: string;
}

interface EditableSelectProps {
  id: string;
  options: EditableSelectOption[];
  selectedId: string;
  placeholder?: string;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onRename: (id: string, newLabel: string) => Promise<void>;
}

export default function EditableSelect({
  id,
  options,
  selectedId,
  placeholder = "Select...",
  disabled = false,
  onSelect,
  onRename,
}: EditableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const handledRef = useRef(false);

  const selectedOption =
    options.find((opt) => opt.id === selectedId) || options[0] || null;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const startEditingOption = (opt: EditableSelectOption) => {
    handledRef.current = false;
    setEditing({ id: opt.id, draft: opt.label });
  };

  const commitEdit = async () => {
    if (!editing || handledRef.current) return;
    handledRef.current = true;
    const targetId = editing.id;
    const nextLabel = editing.draft.trim();
    const original = options.find((o) => o.id === targetId)?.label || "";
    setEditing(null);
    if (nextLabel && nextLabel !== original) {
      await onRename(targetId, nextLabel);
    }
  };

  const cancelEdit = () => {
    handledRef.current = true;
    setEditing(null);
  };

  const isEditingTrigger = Boolean(
    editing && selectedOption && editing.id === selectedOption.id && !isOpen
  );

  return (
    <div ref={rootRef} className={styles.editableSelectWrap}>
      {isEditingTrigger && editing ? (
        <input
          id={id}
          autoFocus
          className={styles.editableSelectInput}
          value={editing.draft}
          onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commitEdit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancelEdit();
            }
          }}
          onBlur={() => {
            void commitEdit();
          }}
        />
      ) : (
        <button
          id={id}
          type="button"
          disabled={disabled || options.length === 0}
          className={`${styles.editableSelectTrigger} ${isOpen ? styles.editableSelectTriggerOpen : ""}`}
          title="Click to switch • Double-click to select & rename"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          onDoubleClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!selectedOption) return;
            setIsOpen(false);
            startEditingOption(selectedOption);
          }}
        >
          <span className={styles.editableSelectValueGroup}>
            <span className={styles.editableSelectText}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            {selectedOption?.badgeText && (
              <span className={styles.editableSelectBadge}>{selectedOption.badgeText}</span>
            )}
          </span>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              flexShrink: 0,
              color: "#64748b",
              transform: isOpen ? "rotate(180deg)" : "none",
              transition: "transform 0.15s ease",
            }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      )}

      {isOpen && options.length > 0 && (
        <div className={styles.editableSelectMenu} role="listbox" aria-labelledby={id}>
          {options.map((opt) => {
            const isSelected = selectedOption?.id === opt.id;
            const isRowEditing = editing?.id === opt.id;

            if (isRowEditing && editing) {
              return (
                <div key={opt.id} className={styles.editableSelectOptionEditRow}>
                  <input
                    autoFocus
                    className={styles.editableSelectRowInput}
                    value={editing.draft}
                    onChange={(e) => setEditing({ ...editing, draft: e.target.value })}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void commitEdit();
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        cancelEdit();
                      }
                    }}
                    onBlur={() => {
                      void commitEdit();
                    }}
                  />
                </div>
              );
            }

            return (
              <div
                key={opt.id}
                role="option"
                aria-selected={isSelected}
                className={`${styles.editableSelectOption} ${isSelected ? styles.editableSelectOptionActive : ""}`}
                onClick={() => {
                  onSelect(opt.id);
                  setIsOpen(false);
                }}
                onDoubleClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  startEditingOption(opt);
                }}
              >
                <span className={styles.editableSelectOptionLeft}>
                  <span>{opt.label}</span>
                  {opt.badgeText && (
                    <span className={styles.editableSelectBadge}>{opt.badgeText}</span>
                  )}
                </span>
                <button
                  type="button"
                  className={styles.editableOptionEditBtn}
                  title={`Rename "${opt.label}"`}
                  aria-label={`Rename ${opt.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    startEditingOption(opt);
                  }}
                >
                  ✎
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
