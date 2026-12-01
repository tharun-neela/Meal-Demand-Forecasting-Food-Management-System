"use client";

import React, { useRef, useState } from "react";
import styles from "../menuManagement.module.css";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  MEAL_TYPES,
  MealType,
  MenuWeekItem,
} from "../../../student/menu/menuSyncHelper";
import { parseDishInputText } from "../menuApi";

const FULL_DAY_NAMES: Record<DayOfWeek, string> = {
  Sun: "Sunday",
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
};

const MEAL_CARD_STYLES: Record<MealType, { accent: string; timing: string }> = {
  Breakfast: { accent: "#f59e0b", timing: "07:30 AM – 09:30 AM" },
  Lunch: { accent: "#10b981", timing: "11:30 AM – 03:00 PM" },
  Snacks: { accent: "#8b5cf6", timing: "05:00 PM – 06:30 PM" },
  Dinner: { accent: "#3b82f6", timing: "07:30 PM – 09:30 PM" },
};

interface DayTabViewProps {
  week: MenuWeekItem;
  selectedDay: DayOfWeek;
  todayDayKey: DayOfWeek | null;
  searchQuery?: string;
  onSelectDay: (day: DayOfWeek) => void;
  onAddDishes: (day: DayOfWeek, mealType: MealType, dishes: string[]) => Promise<void>;
  onEditDish: (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    oldName: string,
    newName: string
  ) => Promise<void>;
  onDeleteDish: (
    day: DayOfWeek,
    mealType: MealType,
    index: number,
    dishName: string
  ) => Promise<void>;
  onOpenSlotModal: (day: DayOfWeek, mealType: MealType, dishes: string[]) => void;
  onRequestClearSlot: (day: DayOfWeek, mealType: MealType, count: number) => void;
  onRequestClearDay: (day: DayOfWeek, totalDishes: number) => void;
}

export default function DayTabView({
  week,
  selectedDay,
  todayDayKey,
  searchQuery = "",
  onSelectDay,
  onAddDishes,
  onEditDish,
  onDeleteDish,
  onOpenSlotModal,
  onRequestClearSlot,
  onRequestClearDay,
}: DayTabViewProps) {
  const [quickInputs, setQuickInputs] = useState<Record<string, string>>({});
  const [editingTag, setEditingTag] = useState<{ key: string; value: string } | null>(null);
  const editHandledRef = useRef(false);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const currentDayMeals = week.days?.[selectedDay] || {
    Breakfast: [],
    Lunch: [],
    Snacks: [],
    Dinner: [],
  };

  const selectedDayTotalDishes = MEAL_TYPES.reduce(
    (sum, meal) => sum + (currentDayMeals[meal]?.length || 0),
    0
  );

  return (
    <div className={styles.dayTabContainer}>
      <div className={styles.dayTabHeader}>
        <div className={styles.dayTabsList} role="tablist" aria-label="Days of the week">
          {DAYS_OF_WEEK.map((day) => {
            const meals = week.days?.[day];
            const count = meals
              ? MEAL_TYPES.reduce((sum, m) => sum + (meals[m]?.length || 0), 0)
              : 0;
            const isSelected = selectedDay === day;
            const isToday = todayDayKey === day;

            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`${styles.dayTabBtn} ${isSelected ? styles.dayTabBtnActive : ""}`}
                onClick={() => onSelectDay(day)}
              >
                <span>{day}</span>
                {isToday && (
                  <span
                    className={styles.todayPill}
                    style={
                      isSelected
                        ? { background: "#ffffff", color: "#f36f21" }
                        : undefined
                    }
                  >
                    Today
                  </span>
                )}
                <span className={styles.dayTabCountPill}>{count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <span style={{ fontSize: "0.84rem", fontWeight: 650, color: "#475569" }}>
            {FULL_DAY_NAMES[selectedDay]} · {selectedDayTotalDishes} dishes
          </span>
          {selectedDayTotalDishes > 0 && (
            <button
              type="button"
              className={styles.dangerOutlineBtn}
              style={{ height: "34px", fontSize: "0.8rem" }}
              onClick={() => onRequestClearDay(selectedDay, selectedDayTotalDishes)}
            >
              Clear {selectedDay} Menu
            </button>
          )}
        </div>
      </div>

      <div className={styles.dayCardsGrid}>
        {MEAL_TYPES.map((mealType) => {
          const dishes = currentDayMeals[mealType] || [];
          const inputKey = `${selectedDay}_${mealType}`;
          const quickVal = quickInputs[inputKey] || "";

          return (
            <section key={mealType} className={styles.mealCard}>
              <div className={styles.mealCardHeader}>
                <div className={styles.mealCardTitleWrap}>
                  <span
                    className={styles.mealAccentDot}
                    style={{ backgroundColor: MEAL_CARD_STYLES[mealType].accent }}
                  />
                  <div>
                    <h4 className={styles.mealCardTitle}>{mealType}</h4>
                    <p className={styles.mealCardMeta}>
                      {MEAL_CARD_STYLES[mealType].timing} · {dishes.length} dish
                      {dishes.length === 1 ? "" : "es"}
                    </p>
                  </div>
                </div>
                <div className={styles.mealCardActions}>
                  <button
                    type="button"
                    className={styles.cardSmallBtn}
                    onClick={() => onOpenSlotModal(selectedDay, mealType, dishes)}
                  >
                    Bulk Edit
                  </button>
                  {dishes.length > 0 && (
                    <button
                      type="button"
                      className={styles.cardSmallDangerBtn}
                      onClick={() => onRequestClearSlot(selectedDay, mealType, dishes.length)}
                    >
                      Clear Meal
                    </button>
                  )}
                </div>
              </div>

              {dishes.length === 0 ? (
                <div className={styles.emptySlotHint}>
                  No dishes added yet for {selectedDay} {mealType}. Add one below!
                </div>
              ) : (
                <div className={styles.dishTagList}>
                  {dishes.map((dish, idx) => {
                    const tagKey = `${inputKey}_${idx}`;
                    const isMatch =
                      Boolean(normalizedQuery) &&
                      dish.toLowerCase().includes(normalizedQuery);
                    const isEditing = editingTag?.key === tagKey;

                    if (isEditing && editingTag) {
                      return (
                        <form
                          key={tagKey}
                          className={styles.inlineEditForm}
                          style={{ width: "auto" }}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (editHandledRef.current) return;
                            editHandledRef.current = true;
                            const nextName = editingTag.value.trim();
                            setEditingTag(null);
                            if (nextName && nextName !== dish) {
                              await onEditDish(selectedDay, mealType, idx, dish, nextName);
                            }
                          }}
                        >
                          <input
                            autoFocus
                            className={styles.inlineEditInput}
                            value={editingTag.value}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              setEditingTag({ key: tagKey, value: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                editHandledRef.current = true;
                                setEditingTag(null);
                              }
                            }}
                            onBlur={async () => {
                              if (editHandledRef.current) return;
                              editHandledRef.current = true;
                              const nextName = editingTag.value.trim();
                              setEditingTag(null);
                              if (nextName && nextName !== dish) {
                                await onEditDish(selectedDay, mealType, idx, dish, nextName);
                              }
                            }}
                          />
                        </form>
                      );
                    }

                    return (
                      <span
                        key={`${tagKey}-${dish}`}
                        className={`${styles.dishTag} ${isMatch ? styles.dishTagHighlight : ""}`}
                        style={{ padding: "0.38rem 0.65rem", fontSize: "0.84rem" }}
                      >
                        <span
                          className={styles.dishTagName}
                          title="Click to edit dish name"
                          onClick={() => {
                            editHandledRef.current = false;
                            setEditingTag({ key: tagKey, value: dish });
                          }}
                        >
                          {dish}
                        </span>
                        <span className={styles.dishTagMiniBtns}>
                          <button
                            type="button"
                            className={styles.tagIconBtn}
                            title="Rename dish"
                            aria-label={`Edit ${dish}`}
                            onClick={() => {
                              editHandledRef.current = false;
                              setEditingTag({ key: tagKey, value: dish });
                            }}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            className={`${styles.tagIconBtn} ${styles.tagDeleteBtn}`}
                            title="Delete dish"
                            aria-label={`Delete ${dish}`}
                            onClick={() => onDeleteDish(selectedDay, mealType, idx, dish)}
                          >
                            ✕
                          </button>
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}

              <form
                className={styles.cardQuickAddRow}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const parsed = parseDishInputText(quickVal);
                  if (parsed.length === 0) return;
                  setQuickInputs((prev) => ({ ...prev, [inputKey]: "" }));
                  await onAddDishes(selectedDay, mealType, parsed);
                }}
              >
                <input
                  className={styles.cardQuickAddInput}
                  placeholder="Add dish(es), e.g., Poha, Masala Chai..."
                  value={quickVal}
                  onChange={(e) =>
                    setQuickInputs((prev) => ({ ...prev, [inputKey]: e.target.value }))
                  }
                />
                <button
                  type="submit"
                  className={styles.cardQuickAddBtn}
                  disabled={!quickVal.trim()}
                >
                  + Add Dish
                </button>
              </form>
            </section>
          );
        })}
      </div>
    </div>
  );
}
