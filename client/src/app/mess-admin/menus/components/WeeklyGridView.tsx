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

const MEAL_META: Record<MealType, { timing: string; badgeBg: string; badgeText: string }> = {
  Breakfast: { timing: "07:30 – 09:30 AM", badgeBg: "#fef3c7", badgeText: "#92400e" },
  Lunch: { timing: "11:30 AM – 03:00 PM", badgeBg: "#d1fae5", badgeText: "#065f46" },
  Snacks: { timing: "05:00 – 06:30 PM", badgeBg: "#ede9fe", badgeText: "#5b21b6" },
  Dinner: { timing: "07:30 – 09:30 PM", badgeBg: "#dbeafe", badgeText: "#1e40af" },
};

interface WeeklyGridViewProps {
  week: MenuWeekItem;
  todayDayKey: DayOfWeek | null;
  searchQuery?: string;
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
  onOpenDayTab: (day: DayOfWeek) => void;
  onRequestClearSlot: (day: DayOfWeek, mealType: MealType, count: number) => void;
  onRequestClearDay: (day: DayOfWeek, totalDishes: number) => void;
}

export default function WeeklyGridView({
  week,
  todayDayKey,
  searchQuery = "",
  onAddDishes,
  onEditDish,
  onDeleteDish,
  onOpenSlotModal,
  onOpenDayTab,
  onRequestClearSlot,
  onRequestClearDay,
}: WeeklyGridViewProps) {
  const [quickInputs, setQuickInputs] = useState<Record<string, string>>({});
  const [editingTag, setEditingTag] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const editHandledRef = useRef(false);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const submitQuickAdd = async (day: DayOfWeek, mealType: MealType) => {
    const slotKey = `${day}_${mealType}`;
    const parsed = parseDishInputText(quickInputs[slotKey] || "");
    if (parsed.length === 0) return;
    setQuickInputs((prev) => ({ ...prev, [slotKey]: "" }));
    await onAddDishes(day, mealType, parsed);
  };

  return (
    <div className={styles.gridTableWrapper}>
      <table className={styles.gridTable}>
        <thead>
          <tr>
            <th className={styles.gridThDay}>Day (Sun–Sat)</th>
            {MEAL_TYPES.map((meal) => (
              <th key={meal} className={styles.gridThMeal}>
                <div className={styles.mealHeaderInner}>
                  <span>{meal}</span>
                  <span
                    className={styles.mealHeaderBadge}
                    style={{
                      backgroundColor: MEAL_META[meal].badgeBg,
                      color: MEAL_META[meal].badgeText,
                    }}
                  >
                    {MEAL_META[meal].timing}
                  </span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS_OF_WEEK.map((day) => {
            const dayMeals = week.days?.[day] || {
              Breakfast: [],
              Lunch: [],
              Snacks: [],
              Dinner: [],
            };
            const totalDishes = MEAL_TYPES.reduce(
              (acc, m) => acc + (dayMeals[m]?.length || 0),
              0
            );
            const isToday = todayDayKey === day;

            return (
              <tr
                key={day}
                className={`${styles.gridRow} ${isToday ? styles.gridRowToday : ""}`}
              >
                <td className={styles.dayCell}>
                  <div className={styles.dayCellHeader}>
                    <div className={styles.dayNameBadge}>
                      <span>{day}</span>
                      {isToday && <span className={styles.todayPill}>Today</span>}
                    </div>
                    <span className={styles.dayDishCount}>{totalDishes} dishes</span>
                    <div className={styles.dayCellActions}>
                      <button
                        type="button"
                        className={styles.dayMiniBtn}
                        onClick={() => onOpenDayTab(day)}
                      >
                        Focus Day
                      </button>
                      {totalDishes > 0 && (
                        <button
                          type="button"
                          className={styles.dayMiniClearBtn}
                          onClick={() => onRequestClearDay(day, totalDishes)}
                        >
                          Clear Day
                        </button>
                      )}
                    </div>
                  </div>
                </td>

                {MEAL_TYPES.map((mealType) => {
                  const dishes = dayMeals[mealType] || [];
                  const slotKey = `${day}_${mealType}`;
                  const quickVal = quickInputs[slotKey] || "";

                  return (
                    <td key={mealType} className={styles.slotCell}>
                      <div className={styles.slotCellTopBar}>
                        <span className={styles.slotCountText}>{dishes.length} items</span>
                        <div className={styles.slotToolbar}>
                          <button
                            type="button"
                            className={styles.iconActionBtn}
                            title={`Edit ${day} ${mealType} dishes in modal`}
                            aria-label={`Edit ${day} ${mealType}`}
                            onClick={() => onOpenSlotModal(day, mealType, dishes)}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                              <path d="M12 20h9" />
                              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
                            </svg>
                          </button>
                          {dishes.length > 0 && (
                            <button
                              type="button"
                              className={`${styles.iconActionBtn} ${styles.iconDangerBtn}`}
                              title={`Clear all dishes in ${day} ${mealType}`}
                              aria-label={`Clear ${day} ${mealType}`}
                              onClick={() => onRequestClearSlot(day, mealType, dishes.length)}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>

                      {dishes.length === 0 ? (
                        <div className={styles.emptySlotHint}>Empty slot</div>
                      ) : (
                        <div className={styles.dishTagList}>
                          {dishes.map((dish, idx) => {
                            const tagKey = `${slotKey}_${idx}`;
                            const isMatch =
                              Boolean(normalizedQuery) &&
                              dish.toLowerCase().includes(normalizedQuery);
                            const isEditing = editingTag?.key === tagKey;

                            if (isEditing && editingTag) {
                              return (
                                <form
                                  key={tagKey}
                                  className={styles.inlineEditForm}
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (editHandledRef.current) return;
                                    editHandledRef.current = true;
                                    const nextName = editingTag.value.trim();
                                    setEditingTag(null);
                                    if (nextName && nextName !== dish) {
                                      await onEditDish(day, mealType, idx, dish, nextName);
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
                                        await onEditDish(day, mealType, idx, dish, nextName);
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
                              >
                                <span
                                  className={styles.dishTagName}
                                  title="Click to rename dish"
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
                                    title="Edit dish name"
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
                                    onClick={() => onDeleteDish(day, mealType, idx, dish)}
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
                        className={styles.inlineQuickAddForm}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await submitQuickAdd(day, mealType);
                        }}
                      >
                        <input
                          className={styles.inlineQuickAddInput}
                          placeholder="+ Add dish(es)..."
                          value={quickVal}
                          onChange={(e) =>
                            setQuickInputs((prev) => ({
                              ...prev,
                              [slotKey]: e.target.value,
                            }))
                          }
                        />
                        <button
                          type="submit"
                          className={styles.inlineQuickAddBtn}
                          disabled={!quickVal.trim()}
                          title="Add dish (supports comma separated list)"
                        >
                          +
                        </button>
                      </form>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
