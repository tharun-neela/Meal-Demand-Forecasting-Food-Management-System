"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./StudentMealPollCard.module.css";
import { formatDateKey, getEffectiveMenuForDate } from "../menu/menuData";
import { getApiBaseUrl } from "../menu/menuSyncHelper";

const LOCAL_POLL_STORAGE_KEY = "lpu_student_meal_polls_v1";

type MealTypeUpper = "BREAKFAST" | "LUNCH" | "DINNER";
type VoteChoice = "YES" | "NOT_SURE" | "NO";

export default function StudentMealPollCard() {
  const [studentId, setStudentId] = useState("12204918");
  const [hallId, setHallId] = useState("BH-01-M-1");
  const [dayMode, setDayMode] = useState<"today" | "tomorrow">("today");
  const [targetDate, setTargetDate] = useState<Date | null>(null);
  const [myVotes, setMyVotes] = useState<Partial<Record<MealTypeUpper, VoteChoice>>>({});
  const [submittingMeal, setSubmittingMeal] = useState<MealTypeUpper | null>(null);
  const [syncStatus, setSyncStatus] = useState<string>("");

  const dateKey = useMemo(() => (targetDate ? formatDateKey(targetDate) : ""), [targetDate]);

  useEffect(() => {
    let active = true;

    const init = async () => {
      await Promise.resolve();
      if (!active) return;

      let resolvedStudent = "12204918";
      let resolvedHall = "BH-01-M-1";
      try {
        const sId = localStorage.getItem("lpu_user_id");
        const hId = localStorage.getItem("lpu_user_hall_id");
        if (sId) {
          setStudentId(sId);
          resolvedStudent = sId;
        }
        if (hId) {
          setHallId(hId);
          resolvedHall = hId;
        }
      } catch {
        // ignore
      }

      const now = new Date();
      const d = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + (dayMode === "tomorrow" ? 1 : 0)
      );
      setTargetDate(d);
      const dk = formatDateKey(d);
      const cacheKey = `${resolvedStudent}_${dk}`;

      // Load student-scoped cached locked votes immediately
      try {
        const cached = JSON.parse(localStorage.getItem(LOCAL_POLL_STORAGE_KEY) || "{}");
        if (cached[cacheKey]) setMyVotes(cached[cacheKey]);
        else setMyVotes({});
      } catch {
        setMyVotes({});
      }

      // Fetch authoritative locked votes for this student from MongoDB
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/polls/summary?hallId=${encodeURIComponent(
            resolvedHall
          )}&targetDate=${encodeURIComponent(dk)}&mealType=LUNCH&studentId=${encodeURIComponent(
            resolvedStudent
          )}`
        );
        const json = await res.json();
        if (active && res.ok && json.success && json.myVotes && typeof json.myVotes === "object") {
          const serverVotes = json.myVotes as Partial<Record<MealTypeUpper, VoteChoice>>;
          setMyVotes(serverVotes);
          try {
            const cached = JSON.parse(localStorage.getItem(LOCAL_POLL_STORAGE_KEY) || "{}");
            cached[cacheKey] = serverVotes;
            localStorage.setItem(LOCAL_POLL_STORAGE_KEY, JSON.stringify(cached));
          } catch {
            // ignore
          }
        }
      } catch {
        // Backend offline graceful degrade
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [dayMode]);

  const menuInfo = useMemo(() => {
    if (!targetDate) return null;
    return getEffectiveMenuForDate(targetDate);
  }, [targetDate]);

  const handleVote = useCallback(
    async (mealType: MealTypeUpper, choice: VoteChoice) => {
      // Once selected, poll option is locked and cannot be changed or unselected
      if (!dateKey || myVotes[mealType] || submittingMeal === mealType) return;

      const cacheKey = `${studentId}_${dateKey}`;
      setSubmittingMeal(mealType);
      setMyVotes((prev) => ({ ...prev, [mealType]: choice }));

      try {
        const cached = JSON.parse(localStorage.getItem(LOCAL_POLL_STORAGE_KEY) || "{}");
        cached[cacheKey] = { ...(cached[cacheKey] || {}), [mealType]: choice };
        localStorage.setItem(LOCAL_POLL_STORAGE_KEY, JSON.stringify(cached));
      } catch {
        // ignore
      }

      try {
        const res = await fetch(`${getApiBaseUrl()}/polls`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            hallId,
            targetDate: dateKey,
            mealType,
            choice,
          }),
        });
        const json = await res.json();
        if (res.status === 409 && json.vote?.choice) {
          const lockedChoice = json.vote.choice as VoteChoice;
          setMyVotes((prev) => ({ ...prev, [mealType]: lockedChoice }));
          try {
            const cached = JSON.parse(localStorage.getItem(LOCAL_POLL_STORAGE_KEY) || "{}");
            cached[cacheKey] = { ...(cached[cacheKey] || {}), [mealType]: lockedChoice };
            localStorage.setItem(LOCAL_POLL_STORAGE_KEY, JSON.stringify(cached));
          } catch {
            // ignore
          }
          setSyncStatus("Response already locked");
          setTimeout(() => setSyncStatus(""), 3000);
        } else if (res.ok && json.success) {
          setSyncStatus("Response recorded");
          setTimeout(() => setSyncStatus(""), 3000);
        }
      } catch {
        setSyncStatus("Saved locally");
        setTimeout(() => setSyncStatus(""), 3000);
      } finally {
        setSubmittingMeal(null);
      }
    },
    [dateKey, studentId, hallId, myVotes, submittingMeal]
  );

  const mealCards: { id: MealTypeUpper; key: "breakfast" | "lunch" | "dinner"; label: string }[] = [
    { id: "BREAKFAST", key: "breakfast", label: "Breakfast" },
    { id: "LUNCH", key: "lunch", label: "Lunch" },
    { id: "DINNER", key: "dinner", label: "Dinner" },
  ];

  return (
    <section className={styles.pollCard} aria-label="Student Meal Attendance Poll">
      <div className={styles.pollHeader}>
        <div className={styles.pollTitleBlock}>
          <h3 className={styles.pollTitle}>Are You Dining With Us?</h3>
        </div>

        <div className={styles.pollControlsRight}>
          {syncStatus && (
            <span style={{ fontSize: "0.74rem", fontWeight: 650, color: "#059669" }}>
              ✓ {syncStatus}
            </span>
          )}
          <span className={styles.hallPill}>{hallId}</span>
          <div className={styles.dateToggle}>
            <button
              type="button"
              onClick={() => setDayMode("today")}
              className={`${styles.dateToggleBtn} ${
                dayMode === "today" ? styles.dateToggleBtnActive : ""
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDayMode("tomorrow")}
              className={`${styles.dateToggleBtn} ${
                dayMode === "tomorrow" ? styles.dateToggleBtnActive : ""
              }`}
            >
              Tomorrow
            </button>
          </div>
        </div>
      </div>

      <div className={styles.mealsGrid}>
        {mealCards.map((mc) => {
          const mealData = menuInfo?.dayMenu.meals[mc.key];
          const myChoice = myVotes[mc.id];
          const isLocked = Boolean(myChoice);
          const isSaving = submittingMeal === mc.id;

          return (
            <div key={mc.id} className={styles.mealPollBox}>
              <div className={styles.mealTop}>
                <span className={styles.mealName}>{mc.label}</span>
                <span className={styles.mealTiming}>{mealData?.timing || ""}</span>
              </div>

              <div className={styles.pollActionsRow}>
                <button
                  type="button"
                  disabled={isSaving || isLocked}
                  onClick={() => void handleVote(mc.id, "YES")}
                  className={`${styles.voteBtn} ${
                    myChoice === "YES"
                      ? styles.voteBtnYesActive
                      : isLocked
                      ? styles.voteBtnLockedDim
                      : ""
                  }`}
                >
                  ✓ Coming
                </button>
                <button
                  type="button"
                  disabled={isSaving || isLocked}
                  onClick={() => void handleVote(mc.id, "NOT_SURE")}
                  className={`${styles.voteBtn} ${
                    myChoice === "NOT_SURE"
                      ? styles.voteBtnUnsureActive
                      : isLocked
                      ? styles.voteBtnLockedDim
                      : ""
                  }`}
                >
                  ? Not Sure
                </button>
                <button
                  type="button"
                  disabled={isSaving || isLocked}
                  onClick={() => void handleVote(mc.id, "NO")}
                  className={`${styles.voteBtn} ${
                    myChoice === "NO"
                      ? styles.voteBtnNoActive
                      : isLocked
                      ? styles.voteBtnLockedDim
                      : ""
                  }`}
                >
                  ✕ Not Coming
                </button>
              </div>

              {myChoice && (
                <div className={styles.pollCountFooter}>
                  <span style={{ color: "#64748b" }}>Response locked</span>
                  <strong
                    style={{
                      color:
                        myChoice === "YES"
                          ? "#047857"
                          : myChoice === "NOT_SURE"
                          ? "#b45309"
                          : "#b91c1c",
                    }}
                  >
                    {myChoice === "YES"
                      ? "Coming"
                      : myChoice === "NOT_SURE"
                      ? "Not Sure"
                      : "Not Coming"}
                  </strong>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
