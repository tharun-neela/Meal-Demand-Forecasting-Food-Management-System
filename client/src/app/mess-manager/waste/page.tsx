"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./managerWaste.module.css";
import {
  FoodWasteLog,
  AiBoardSummary,
  getStoredWaste,
  saveStoredWaste,
  getStoredAiBoardSummary,
  saveStoredAiBoardSummary,
} from "./wasteData";

interface ModalAiPreview {
  signature: string;
  peopleFed: number;
  avgGramsPerPerson?: number;
  calculationBreakdown: string;
  boardNotice: string;
  model: string;
}

export default function MessManagerFoodWastePage() {
  const [wasteLogs, setWasteLogs] = useState<FoodWasteLog[]>([]);
  const [managerHallId, setManagerHallId] = useState("BH-01-M-1");
  const [managerHallName, setManagerHallName] = useState("BH-01 Dining Hall 1");
  const [managerName, setManagerName] = useState("Mr. Ramesh Verma");

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [sessionFilter, setSessionFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  // Modal State for logging waste
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [todayStr, setTodayStr] = useState("");
  const [todayDisplayLabel, setTodayDisplayLabel] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formSession, setFormSession] = useState<FoodWasteLog["mealSession"]>("Lunch");
  const [formDishName, setFormDishName] = useState("");
  const [formWastedKg, setFormWastedKg] = useState<number | "">(50);
  const [formExtraKg, setFormExtraKg] = useState<number | "">(15);
  const [formCategory, setFormCategory] = useState<FoodWasteLog["category"]>("Plate Waste");
  const [formNotes, setFormNotes] = useState("");
  const [formRepurposedDish, setFormRepurposedDish] = useState("");
  const [formRepurposeStatus, setFormRepurposeStatus] =
    useState<FoodWasteLog["repurposeStatus"]>("Pending");

  // Modal AI Preview & Save Loading States
  const [modalAiPreview, setModalAiPreview] = useState<ModalAiPreview | null>(null);
  const [isModalAiLoading, setIsModalAiLoading] = useState(false);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [modalAiError, setModalAiError] = useState<string | null>(null);

  // Row recalculation state
  const [recalculatingRowId, setRecalculatingRowId] = useState<string | null>(null);

  // Delete confirmation
  const [logToDelete, setLogToDelete] = useState<FoodWasteLog | null>(null);

  // NVIDIA AI Chef Repurposing State
  const [aiDishInput, setAiDishInput] = useState("Steamed Basmati Rice & Dal Makhani");
  const [aiExtraKg, setAiExtraKg] = useState<number>(25);
  const [aiMealSession, setAiMealSession] = useState("Lunch");
  const [isAiChefLoading, setIsAiChefLoading] = useState(false);
  const [aiChefResponseText, setAiChefResponseText] = useState<string | null>(null);
  const [aiChefSource, setAiChefSource] = useState<string>("");

  // Menu Awareness Board (AI-Calculated)
  const [aiBoardSummary, setAiBoardSummary] = useState<AiBoardSummary | null>(null);
  const [isBoardAiLoading, setIsBoardAiLoading] = useState(false);
  const [boardAiError, setBoardAiError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // Load Manager details, waste logs, and saved AI board on mount
  useEffect(() => {
    const now = new Date();
    const currentToday = now.toISOString().split("T")[0];
    setTodayStr(currentToday);
    setFormDate((prev) => prev || currentToday);
    setTodayDisplayLabel(
      now.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    );

    try {
      const storedHall = localStorage.getItem("lpu_user_hall_id");
      const storedName = localStorage.getItem("lpu_user_name");
      if (storedHall) {
        setManagerHallId(storedHall);
        if (storedHall.includes("BH-01")) setManagerHallName("BH-01 Dining Hall 1");
        else if (storedHall.includes("BH-02")) setManagerHallName("BH-02 Dining Hall 1");
        else if (storedHall.includes("BH-03")) setManagerHallName("BH-03 Dining Hall 1");
        else if (storedHall.includes("BH-04")) setManagerHallName("BH-04 Dining Hall 1");
        else if (storedHall.includes("BH-10")) setManagerHallName("BH-10 Dining Hall 1");
      }
      if (storedName) setManagerName(storedName);
    } catch {
      // ignore
    }

    setWasteLogs(getStoredWaste());
    setAiBoardSummary(getStoredAiBoardSummary());

    const handleUpdate = () => {
      setWasteLogs(getStoredWaste());
    };
    window.addEventListener("foodWasteUpdated", handleUpdate);
    return () => window.removeEventListener("foodWasteUpdated", handleUpdate);
  }, []);

  // Filter logs for this hall
  const hallLogs = useMemo(() => {
    return wasteLogs.filter(
      (log) =>
        log.hallId.toLowerCase() === managerHallId.toLowerCase() ||
        log.hallId.toLowerCase().includes(managerHallId.toLowerCase().split("-")[0])
    );
  }, [wasteLogs, managerHallId]);

  // Filtered by Search & Controls
  const filteredLogs = useMemo(() => {
    return hallLogs.filter((log) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        log.dishName.toLowerCase().includes(q) ||
        log.notes.toLowerCase().includes(q) ||
        log.id.toLowerCase().includes(q);

      const matchesSession = sessionFilter === "All" || log.mealSession === sessionFilter;
      const matchesCategory = categoryFilter === "All" || log.category === categoryFilter;

      return matchesSearch && matchesSession && matchesCategory;
    });
  }, [hallLogs, searchQuery, sessionFilter, categoryFilter]);

  // Today's logs and stats
  const todayLogs = useMemo(() => {
    if (!todayStr) return [];
    return hallLogs.filter((l) => l.date === todayStr);
  }, [hallLogs, todayStr]);

  const stats = useMemo(() => {
    const totalWastedToday = Number(
      todayLogs.reduce((acc, curr) => acc + curr.wastedKg, 0).toFixed(1)
    );
    const totalExtraToday = Number(
      todayLogs.reduce((acc, curr) => acc + curr.extraKg, 0).toFixed(1)
    );
    const totalRepurposedToday = Number(
      todayLogs
        .filter((l) => l.repurposeStatus === "Repurposed")
        .reduce((acc, curr) => acc + curr.extraKg, 0)
        .toFixed(1)
    );

    // Strictly AI-computed People Fed (never doubled!)
    let totalPeopleFedToday: number | null = null;
    let peopleFedSourceLabel = "Calculated by NVIDIA AI";

    if (
      aiBoardSummary &&
      aiBoardSummary.date === todayStr &&
      Math.abs(aiBoardSummary.totalWasteKg - totalWastedToday) < 0.05
    ) {
      totalPeopleFedToday = aiBoardSummary.peopleFed;
      peopleFedSourceLabel = `NVIDIA AI (${
        aiBoardSummary.avgGramsPerPerson ? `~${aiBoardSummary.avgGramsPerPerson}g/meal` : aiBoardSummary.model
      })`;
    } else if (todayLogs.length > 0 && todayLogs.every((l) => typeof l.peopleFed === "number")) {
      totalPeopleFedToday = todayLogs.reduce((acc, curr) => acc + (curr.peopleFed || 0), 0);
      peopleFedSourceLabel = "Sum of AI Dish Estimates";
    } else if (todayLogs.length === 0) {
      totalPeopleFedToday = 0;
      peopleFedSourceLabel = "No wastage logged today";
    }

    return {
      totalWastedToday,
      totalExtraToday,
      totalPeopleFedToday,
      peopleFedSourceLabel,
      totalRepurposedToday,
    };
  }, [todayLogs, aiBoardSummary, todayStr]);

  // Call NVIDIA AI to calculate people fed for a single dish/entry
  const requestAiImpactForEntry = useCallback(
    async (params: {
      dishName: string;
      wastedQuantityKg: number;
      extraQuantityKg?: number;
      category: string;
      mealSession: string;
      notes?: string;
    }) => {
      const res = await fetch("/api/waste-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "calculate_impact",
          dishName: params.dishName,
          wastedQuantityKg: params.wastedQuantityKg,
          extraQuantityKg: params.extraQuantityKg || 0,
          category: params.category,
          mealSession: params.mealSession,
          hallId: managerHallId,
          additionalNotes: params.notes || "",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "NVIDIA AI calculation failed.");
      }
      return {
        peopleFed: Number(data.peopleFed),
        avgGramsPerPerson: data.avgGramsPerPerson ? Number(data.avgGramsPerPerson) : undefined,
        calculationBreakdown: String(data.calculationBreakdown || ""),
        boardNotice: String(data.boardNotice || ""),
        model: String(data.model || "NVIDIA NIM AI"),
      };
    },
    [managerHallId]
  );

  // Call NVIDIA AI to generate holistic Menu Awareness Board for today's logs
  const refreshTodayBoardWithAi = useCallback(
    async (logsForToday: FoodWasteLog[]) => {
      const totalKg = Number(
        logsForToday.reduce((acc, l) => acc + l.wastedKg, 0).toFixed(1)
      );
      if (logsForToday.length === 0 || totalKg <= 0) {
        saveStoredAiBoardSummary(null);
        setAiBoardSummary(null);
        return;
      }

      setIsBoardAiLoading(true);
      setBoardAiError(null);
      try {
        const res = await fetch("/api/waste-ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate_awareness",
            hallId: managerHallId,
            entries: logsForToday.map((l) => ({
              dishName: l.dishName,
              wastedKg: l.wastedKg,
              extraKg: l.extraKg,
              mealSession: l.mealSession,
              category: l.category,
              notes: l.notes,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Failed to generate AI awareness notice.");
        }

        const summary: AiBoardSummary = {
          date: todayStr,
          hallId: managerHallId,
          totalWasteKg: totalKg,
          peopleFed: Number(data.peopleFed),
          avgGramsPerPerson: data.avgGramsPerPerson ? Number(data.avgGramsPerPerson) : undefined,
          calculationBreakdown: String(data.calculationBreakdown || ""),
          boardDisplayText: String(data.boardDisplayText || ""),
          studentAppeal: String(data.studentAppeal || ""),
          dailySlogan: String(data.dailySlogan || ""),
          model: String(data.model || "NVIDIA NIM AI"),
          generatedAt: new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };
        saveStoredAiBoardSummary(summary);
        setAiBoardSummary(summary);
      } catch (err: unknown) {
        setBoardAiError(err instanceof Error ? err.message : "AI Board generation failed.");
      } finally {
        setIsBoardAiLoading(false);
      }
    },
    [managerHallId, todayStr]
  );

  // Signature for modal inputs so we know when preview is up to date
  const currentModalSignature = useMemo(() => {
    return `${formDishName.trim()}|${Number(formWastedKg) || 0}|${formSession}|${formCategory}`;
  }, [formDishName, formWastedKg, formSession, formCategory]);

  // Open Form to Add
  const handleOpenAdd = () => {
    setEditingId(null);
    setFormDate(todayStr);
    setFormSession("Lunch");
    setFormDishName("");
    setFormWastedKg(50);
    setFormExtraKg(15);
    setFormCategory("Plate Waste");
    setFormNotes("");
    setFormRepurposedDish("");
    setFormRepurposeStatus("Pending");
    setModalAiPreview(null);
    setModalAiError(null);
    setIsModalOpen(true);
  };

  // Open Form to Edit
  const handleOpenEdit = (log: FoodWasteLog) => {
    setEditingId(log.id);
    setFormDate(log.date);
    setFormSession(log.mealSession);
    setFormDishName(log.dishName);
    setFormWastedKg(log.wastedKg);
    setFormExtraKg(log.extraKg);
    setFormCategory(log.category);
    setFormNotes(log.notes);
    setFormRepurposedDish(log.repurposedDish || "");
    setFormRepurposeStatus(log.repurposeStatus);
    if (typeof log.peopleFed === "number") {
      setModalAiPreview({
        signature: `${log.dishName.trim()}|${log.wastedKg}|${log.mealSession}|${log.category}`,
        peopleFed: log.peopleFed,
        avgGramsPerPerson: log.avgGramsPerPerson,
        calculationBreakdown: log.aiCalculationReason || "",
        boardNotice: log.aiBoardNotice || "",
        model: log.aiModel || "NVIDIA NIM AI",
      });
    } else {
      setModalAiPreview(null);
    }
    setModalAiError(null);
    setIsModalOpen(true);
  };

  // Preview AI calculation inside modal before saving
  const handlePreviewModalAi = async () => {
    if (!formDishName.trim()) {
      setModalAiError("Please enter the dish name first so AI can estimate serving portions.");
      return;
    }
    const wastedKgNum = Math.max(0, Number(formWastedKg) || 0);
    setIsModalAiLoading(true);
    setModalAiError(null);
    try {
      const result = await requestAiImpactForEntry({
        dishName: formDishName.trim(),
        wastedQuantityKg: wastedKgNum,
        extraQuantityKg: Number(formExtraKg) || 0,
        category: formCategory,
        mealSession: formSession,
        notes: formNotes,
      });
      setModalAiPreview({
        signature: currentModalSignature,
        ...result,
      });
    } catch (err: unknown) {
      setModalAiError(err instanceof Error ? err.message : "Could not reach NVIDIA AI.");
    } finally {
      setIsModalAiLoading(false);
    }
  };

  // Save Record (Always uses NVIDIA AI to compute peopleFed if inputs changed or uncalculated)
  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDishName.trim()) return;

    const wastedKgNum = Math.max(0, Number(formWastedKg) || 0);
    const extraKgNum = Math.max(0, Number(formExtraKg) || 0);

    setIsSavingRecord(true);
    setModalAiError(null);

    let aiResult: Omit<ModalAiPreview, "signature"> | null = null;

    if (modalAiPreview && modalAiPreview.signature === currentModalSignature) {
      aiResult = modalAiPreview;
    } else if (wastedKgNum > 0) {
      try {
        aiResult = await requestAiImpactForEntry({
          dishName: formDishName.trim(),
          wastedQuantityKg: wastedKgNum,
          extraQuantityKg: extraKgNum,
          category: formCategory,
          mealSession: formSession,
          notes: formNotes,
        });
      } catch (err: unknown) {
        // Record can still be saved with null peopleFed and clear message so manager isn't stuck offline
        setModalAiError(
          `AI calculation failed (${
            err instanceof Error ? err.message : "network error"
          }). Saved with Pending AI status.`
        );
      }
    } else {
      aiResult = {
        peopleFed: 0,
        avgGramsPerPerson: 0,
        calculationBreakdown: "0 kg food wasted corresponds to 0 meals lost.",
        boardNotice: "",
        model: "NVIDIA NIM AI",
      };
    }

    let updated: FoodWasteLog[];

    if (editingId) {
      updated = wasteLogs.map((l) => {
        if (l.id === editingId) {
          return {
            ...l,
            date: formDate,
            mealSession: formSession,
            dishName: formDishName.trim(),
            wastedKg: wastedKgNum,
            extraKg: extraKgNum,
            category: formCategory,
            peopleFed: aiResult ? aiResult.peopleFed : null,
            avgGramsPerPerson: aiResult?.avgGramsPerPerson,
            aiCalculationReason: aiResult?.calculationBreakdown,
            aiBoardNotice: aiResult?.boardNotice,
            aiModel: aiResult?.model,
            notes: formNotes.trim(),
            repurposedDish: formRepurposedDish.trim() || undefined,
            repurposeStatus: formRepurposeStatus,
          };
        }
        return l;
      });
    } else {
      const newLog: FoodWasteLog = {
        id: `FW-${Date.now().toString().slice(-4)}`,
        date: formDate,
        mealSession: formSession,
        dishName: formDishName.trim(),
        wastedKg: wastedKgNum,
        extraKg: extraKgNum,
        category: formCategory,
        peopleFed: aiResult ? aiResult.peopleFed : null,
        avgGramsPerPerson: aiResult?.avgGramsPerPerson,
        aiCalculationReason: aiResult?.calculationBreakdown,
        aiBoardNotice: aiResult?.boardNotice,
        aiModel: aiResult?.model,
        recordedBy: `${managerName} (Mess Manager)`,
        hallId: managerHallId,
        notes: formNotes.trim(),
        repurposedDish: formRepurposedDish.trim() || undefined,
        repurposeStatus: formRepurposeStatus,
        createdAt: new Date().toISOString(),
      };
      updated = [newLog, ...wasteLogs];
    }

    setWasteLogs(updated);
    saveStoredWaste(updated);
    setIsSavingRecord(false);
    setIsModalOpen(false);

    // Refresh today's AI board summary if this record belongs to today
    if (formDate === todayStr) {
      const updatedToday = updated.filter(
        (l) =>
          l.date === todayStr &&
          (l.hallId.toLowerCase() === managerHallId.toLowerCase() ||
            l.hallId.toLowerCase().includes(managerHallId.toLowerCase().split("-")[0]))
      );
      void refreshTodayBoardWithAi(updatedToday);
    }
  };

  // Recalculate a specific row using NVIDIA AI
  const handleRecalculateRowAi = async (log: FoodWasteLog) => {
    setRecalculatingRowId(log.id);
    try {
      const result = await requestAiImpactForEntry({
        dishName: log.dishName,
        wastedQuantityKg: log.wastedKg,
        extraQuantityKg: log.extraKg,
        category: log.category,
        mealSession: log.mealSession,
        notes: log.notes,
      });

      const updated = wasteLogs.map((l) =>
        l.id === log.id
          ? {
              ...l,
              peopleFed: result.peopleFed,
              avgGramsPerPerson: result.avgGramsPerPerson,
              aiCalculationReason: result.calculationBreakdown,
              aiBoardNotice: result.boardNotice,
              aiModel: result.model,
            }
          : l
      );
      setWasteLogs(updated);
      saveStoredWaste(updated);
    } catch (err: unknown) {
      setBoardAiError(err instanceof Error ? err.message : "Failed to recalculate row with AI.");
    } finally {
      setRecalculatingRowId(null);
    }
  };

  // Delete Record
  const handleConfirmDelete = () => {
    if (!logToDelete) return;
    const wasToday = logToDelete.date === todayStr;
    const updated = wasteLogs.filter((l) => l.id !== logToDelete.id);
    setWasteLogs(updated);
    saveStoredWaste(updated);
    setLogToDelete(null);

    if (wasToday) {
      const updatedToday = updated.filter(
        (l) =>
          l.date === todayStr &&
          (l.hallId.toLowerCase() === managerHallId.toLowerCase() ||
            l.hallId.toLowerCase().includes(managerHallId.toLowerCase().split("-")[0]))
      );
      void refreshTodayBoardWithAi(updatedToday);
    }
  };

  // NVIDIA AI Chef Repurposing Request
  const handleAskAiRepurpose = async (dishToQuery?: string, kgToQuery?: number) => {
    const dish = dishToQuery || aiDishInput;
    const kg = kgToQuery !== undefined ? kgToQuery : aiExtraKg;

    if (!dish.trim()) return;

    setIsAiChefLoading(true);
    setAiChefResponseText(null);

    try {
      const res = await fetch("/api/waste-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "repurpose_dish",
          dishName: dish,
          extraQuantityKg: kg,
          hallId: managerHallId,
          mealSession: aiMealSession,
        }),
      });

      const data = await res.json();
      if (data.success && data.resultText) {
        setAiChefResponseText(data.resultText);
        setAiChefSource(data.model || "NVIDIA NIM AI");
      } else {
        setAiChefResponseText(
          `Unable to get AI Chef recommendation: ${data.error || "Please verify connectivity."}`
        );
      }
    } catch (err: unknown) {
      setAiChefResponseText(
        "Error requesting NVIDIA AI Chef: " +
          (err instanceof Error ? err.message : "Network error")
      );
    } finally {
      setIsAiChefLoading(false);
    }
  };

  // Dining Hall Menu Board text built from AI results (never doubled!)
  const menuBoardText = useMemo(() => {
    if (
      aiBoardSummary &&
      aiBoardSummary.date === todayStr &&
      Math.abs(aiBoardSummary.totalWasteKg - stats.totalWastedToday) < 0.05 &&
      aiBoardSummary.boardDisplayText
    ) {
      return `${aiBoardSummary.boardDisplayText}${
        aiBoardSummary.dailySlogan ? `\n\n🌟 "${aiBoardSummary.dailySlogan}"` : ""
      }`;
    }

    const primaryDish =
      todayLogs.map((l) => `${l.dishName} (${l.wastedKg}kg)`).join(", ") ||
      "No dishes logged today";
    const peopleText =
      stats.totalPeopleFedToday !== null
        ? `${stats.totalPeopleFedToday} PEOPLE (AI Estimated)`
        : 'Click "Generate AI Notice Board" to calculate with NVIDIA AI';

    return `===========================================================
📋 LPU ${managerHallName.toUpperCase()} — FOOD CONSERVATION BOARD
Date: ${todayDisplayLabel || todayStr}
===========================================================

⚠️ TODAY'S FOOD WASTED: ${stats.totalWastedToday} KG
👥 PEOPLE WHO COULD HAVE EATEN: ${peopleText}
🍛 Dishes Logged Today: ${primaryDish}

"Food is a blessing. Please take only what you can eat and
 finish everything on your plate."
===========================================================`;
  }, [aiBoardSummary, todayStr, todayDisplayLabel, stats, todayLogs, managerHallName]);

  const handleCopyNotice = () => {
    navigator.clipboard.writeText(menuBoardText);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className={styles.wasteContainer}>
      {/* Page Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerTextGroup}>
          <h1 className={styles.pageTitle}>Food Wastage &amp; AI Repurposing Tracker</h1>
          <p className={styles.pageSubtitle}>
            Record daily dining hall wastage &amp; surplus prepared food for{" "}
            <strong>
              {managerHallName} ({managerHallId})
            </strong>
            . NVIDIA AI analyzes exact dishes and weights to calculate how many people could eat and
            suggests commercial repurposing recipes.
          </p>
        </div>

        <div className={styles.headerActionGroup}>
          <button
            type="button"
            onClick={() => void refreshTodayBoardWithAi(todayLogs)}
            disabled={isBoardAiLoading || todayLogs.length === 0}
            className={styles.btnSecondaryAction}
            title="Let NVIDIA AI calculate total people fed and generate notice board text"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
            <span>
              {isBoardAiLoading ? "AI Calculating..." : "Calculate Today's Board with AI"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className={styles.btnPrimaryAction}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>+ Log Wastage / Leftover</span>
          </button>
        </div>
      </div>

      {boardAiError && (
        <div className={styles.aiErrorBanner} style={{ marginBottom: "1rem" }}>
          <strong>AI Notice Error:</strong> {boardAiError}
        </div>
      )}

      {/* KPI Impact Grid */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconRed}`}>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h18" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <line x1="10" y1="11" x2="10" y2="17" />
              <line x1="14" y1="11" x2="14" y2="17" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.totalWastedToday} kg</span>
            <span className={styles.kpiLabel}>Food Wasted Today</span>
            <span className={styles.kpiSubText}>Plate &amp; Kitchen Bin Waste</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconAmber}`}>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue} style={{ color: "#d97706" }}>
              {stats.totalPeopleFedToday !== null ? `${stats.totalPeopleFedToday} People` : "Pending AI"}
            </span>
            <span className={styles.kpiLabel}>Could Have Eaten (AI)</span>
            <span className={styles.kpiSubText}>{stats.peopleFedSourceLabel}</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconPurple}`}>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
              <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.totalExtraToday} kg</span>
            <span className={styles.kpiLabel}>Surplus Prepared Extra</span>
            <span className={styles.kpiSubText}>Safe for culinary repurposing</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconGreen}`}>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue} style={{ color: "#16a34a" }}>
              {stats.totalRepurposedToday} kg
            </span>
            <span className={styles.kpiLabel}>Surplus Repurposed</span>
            <span className={styles.kpiSubText}>Turned into fresh meals</span>
          </div>
        </div>
      </div>

      {/* Two Interactive Panels: Menu Notice Board & NVIDIA AI Chef */}
      <div className={styles.panelsGrid}>
        {/* Chalkboard / Dining Hall Menu Board Preview */}
        <div className={styles.menuBoardCard}>
          <div>
            <div className={styles.menuBoardHeader}>
              <div className={styles.boardTitleBlock}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f8fafc" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
                <h3 className={styles.boardTitle}>Dining Hall Menu Awareness Board</h3>
              </div>
              <span className={styles.boardLiveBadge}>
                {aiBoardSummary ? "AI Generated" : "Ready for Board"}
              </span>
            </div>

            {aiBoardSummary && aiBoardSummary.calculationBreakdown && (
              <div
                style={{
                  backgroundColor: "rgba(16, 185, 129, 0.14)",
                  border: "1px solid rgba(16, 185, 129, 0.35)",
                  borderRadius: "8px",
                  padding: "0.7rem 0.9rem",
                  marginBottom: "0.9rem",
                  fontSize: "0.8rem",
                  color: "#a7f3d0",
                  lineHeight: 1.45,
                }}
              >
                <strong>AI Portion Calculation ({aiBoardSummary.model}):</strong>{" "}
                {aiBoardSummary.calculationBreakdown}
              </div>
            )}

            <div className={styles.boardContentBody}>{menuBoardText}</div>
          </div>

          <div className={styles.boardFooterActions}>
            <div style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
              {aiBoardSummary
                ? `Updated at ${aiBoardSummary.generatedAt} via NVIDIA AI`
                : "Click Calculate Board with AI for LLM-computed meal count"}
            </div>

            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                type="button"
                onClick={() => void refreshTodayBoardWithAi(todayLogs)}
                disabled={isBoardAiLoading || todayLogs.length === 0}
                className={styles.btnBroadcastAlert}
              >
                {isBoardAiLoading ? "Calculating..." : "🤖 Ask AI Notice"}
              </button>

              <button type="button" onClick={handleCopyNotice} className={styles.btnCopyNotice}>
                {isCopied ? "✓ Copied" : "📋 Copy Text"}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className={styles.btnCopyNotice}
              >
                🖨️ Print
              </button>
            </div>
          </div>
        </div>

        {/* NVIDIA AI Kitchen Repurposing Assistant */}
        <div className={styles.aiAdvisorCard}>
          <div>
            <div className={styles.aiHeader}>
              <div className={styles.boardTitleBlock}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                <h3 className={styles.pageTitle} style={{ fontSize: "1.15rem" }}>
                  NVIDIA AI Chef Advisor
                </h3>
              </div>
              <div className={styles.aiBadgeRow}>
                <span className={styles.nvidiaBadge}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                    <circle cx="12" cy="12" r="10" />
                  </svg>
                  NVIDIA NIM Live
                </span>
              </div>
            </div>

            <div className={styles.aiFormGrid}>
              <div className={styles.aiInputGroup}>
                <label className={styles.aiLabel}>Leftover / Surplus Dish Name</label>
                <input
                  type="text"
                  value={aiDishInput}
                  onChange={(e) => setAiDishInput(e.target.value)}
                  placeholder="e.g. Dal Makhani or Cooked Rice"
                  className={styles.aiInput}
                />
              </div>

              <div className={styles.aiInputGroup}>
                <label className={styles.aiLabel}>Surplus Quantity (kg)</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={aiExtraKg}
                  onChange={(e) => setAiExtraKg(Number(e.target.value) || 0)}
                  className={styles.aiInput}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleAskAiRepurpose()}
              disabled={isAiChefLoading || !aiDishInput.trim()}
              className={styles.aiActionBtn}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
              <span>
                {isAiChefLoading
                  ? "Consulting NVIDIA AI Kitchen Chef..."
                  : "Ask AI Chef: Which Ingredients to Add & Prepare?"}
              </span>
            </button>
          </div>

          <div className={styles.aiResultContainer}>
            {aiChefResponseText ? (
              <div style={{ whiteSpace: "pre-wrap" }}>
                {aiChefResponseText}
                <div
                  style={{
                    fontSize: "0.75rem",
                    color: "#64748b",
                    marginTop: "0.75rem",
                    borderTop: "1px solid #e2e8f0",
                    paddingTop: "0.4rem",
                  }}
                >
                  Powered by {aiChefSource || "NVIDIA NIM LLM"}
                </div>
              </div>
            ) : (
              <div style={{ color: "#64748b", textAlign: "center", padding: "1.25rem 0" }}>
                Enter the name and kg quantity of extra prepared food above to get live NVIDIA AI culinary advice:
                <ul
                  style={{
                    textAlign: "left",
                    display: "inline-block",
                    margin: "0.5rem 0 0 0",
                    paddingLeft: "1.25rem",
                    fontSize: "0.82rem",
                  }}
                >
                  <li>Recommended new dish using your surplus item</li>
                  <li>Exact commercial ingredients &amp; spice ratios to add</li>
                  <li>Kitchen batch cooking steps &amp; food safety temperatures</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Controls Bar for Recorded Logs */}
      <div className={styles.controlsBar}>
        <div className={styles.searchBox}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search logged food dishes, notes, ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filtersGroup}>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Meal Session"
          >
            <option value="All">All Meal Sessions</option>
            <option value="Breakfast">Breakfast</option>
            <option value="Lunch">Lunch</option>
            <option value="Snacks">Snacks</option>
            <option value="Dinner">Dinner</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter by Category"
          >
            <option value="All">All Categories</option>
            <option value="Plate Waste">Plate Waste</option>
            <option value="Kitchen Surplus / Extra Cooked">Kitchen Surplus</option>
            <option value="Prep Trimming">Prep Trimming</option>
          </select>
        </div>
      </div>

      {/* Waste Records Table */}
      <div className={styles.tableCard}>
        <div className={styles.tableResponsive}>
          <table className={styles.wasteTable}>
            <thead>
              <tr>
                <th>Date &amp; Session</th>
                <th>Dish Name</th>
                <th>Category</th>
                <th>Wasted (kg)</th>
                <th>People Can Eat (AI Calculated)</th>
                <th>Extra Prepared (kg)</th>
                <th>Repurpose Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className={styles.emptyState}>
                    No food waste records matching criteria.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{log.date}</div>
                      <span
                        className={`${styles.sessionBadge} ${
                          log.mealSession === "Breakfast"
                            ? styles.sessionBreakfast
                            : log.mealSession === "Lunch"
                            ? styles.sessionLunch
                            : log.mealSession === "Snacks"
                            ? styles.sessionSnacks
                            : styles.sessionDinner
                        }`}
                      >
                        {log.mealSession}
                      </span>
                    </td>

                    <td>
                      <div className={styles.dishCell}>{log.dishName}</div>
                      {log.notes && (
                        <div style={{ fontSize: "0.78rem", color: "#64748b", marginTop: "0.15rem" }}>
                          {log.notes}
                        </div>
                      )}
                    </td>

                    <td>
                      <span style={{ fontSize: "0.82rem", color: "#475569" }}>{log.category}</span>
                    </td>

                    <td>
                      <span className={styles.wasteKgBadge}>{log.wastedKg} kg</span>
                    </td>

                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                        <span className={styles.peopleFedCell} title={log.aiCalculationReason}>
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                          </svg>
                          {typeof log.peopleFed === "number"
                            ? `${log.peopleFed} People`
                            : "Pending AI"}
                        </span>
                        {log.avgGramsPerPerson && (
                          <span style={{ fontSize: "0.73rem", color: "#059669", fontWeight: 600 }}>
                            AI avg: {log.avgGramsPerPerson}g / serving
                          </span>
                        )}
                        {log.aiCalculationReason && (
                          <span className={styles.aiReasonSub}>{log.aiCalculationReason}</span>
                        )}
                      </div>
                    </td>

                    <td>
                      <span className={styles.extraKgBadge}>
                        {log.extraKg > 0 ? `${log.extraKg} kg` : "-"}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`${styles.repurposeStatusBadge} ${
                          log.repurposeStatus === "Repurposed"
                            ? styles.statusRepurposed
                            : styles.statusPending
                        }`}
                      >
                        {log.repurposeStatus}
                        {log.repurposedDish ? ` (${log.repurposedDish})` : ""}
                      </span>
                    </td>

                    <td>
                      <div className={styles.actionBtnGroup}>
                        <button
                          type="button"
                          onClick={() => void handleRecalculateRowAi(log)}
                          disabled={recalculatingRowId === log.id}
                          className={styles.btnTableAction}
                          title="Recalculate people fed with NVIDIA AI"
                        >
                          {recalculatingRowId === log.id ? "AI..." : "AI Calc"}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAiDishInput(log.dishName);
                            setAiExtraKg(log.extraKg || 15);
                            setAiMealSession(log.mealSession);
                            void handleAskAiRepurpose(log.dishName, log.extraKg || 15);
                          }}
                          className={styles.btnTableAction}
                          title="Get AI Chef Recipe to Repurpose"
                        >
                          AI Chef
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(log)}
                          className={styles.btnTableAction}
                          title="Edit Record"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setLogToDelete(log)}
                          className={styles.btnTableDelete}
                          title="Delete Record"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Wastage Modal */}
      {isModalOpen && (
        <div className={styles.modalOverlay} onClick={() => setIsModalOpen(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>
                {editingId ? "Edit Food Waste / Surplus Log" : "+ Log Food Wastage & Leftovers"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className={styles.modalCloseBtn}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveRecord}>
              <div className={styles.modalBody}>
                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Date *</label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className={styles.formInput}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Meal Session *</label>
                    <select
                      value={formSession}
                      onChange={(e) => setFormSession(e.target.value as FoodWasteLog["mealSession"])}
                      className={styles.formSelect}
                    >
                      <option value="Breakfast">Breakfast (07:30 - 09:30)</option>
                      <option value="Lunch">Lunch (12:00 - 14:30)</option>
                      <option value="Snacks">Snacks (16:30 - 18:00)</option>
                      <option value="Dinner">Dinner (19:30 - 22:00)</option>
                    </select>
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Dish Name / Prepared Item *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dal Makhani & Steamed Rice, Paneer Butter Masala"
                    value={formDishName}
                    onChange={(e) => setFormDishName(e.target.value)}
                    className={styles.formInput}
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Wasted Food Today (kg) *</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      required
                      placeholder="e.g. 50"
                      value={formWastedKg}
                      onChange={(e) =>
                        setFormWastedKg(e.target.value === "" ? "" : Number(e.target.value))
                      }
                      className={styles.formInput}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Leftover / Prepared Extra (kg)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="e.g. 15"
                      value={formExtraKg}
                      onChange={(e) =>
                        setFormExtraKg(e.target.value === "" ? "" : Number(e.target.value))
                      }
                      className={styles.formInput}
                    />
                  </div>
                </div>

                {/* Live NVIDIA AI Calculation Preview Box (No fixed doubling!) */}
                <div className={styles.peopleFedPreviewBox}>
                  <div className={styles.aiPreviewHeaderRow}>
                    <span style={{ fontWeight: 700 }}>
                      🤖 NVIDIA AI Meal-Capacity Analysis
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePreviewModalAi()}
                      disabled={isModalAiLoading || !formDishName.trim()}
                      className={styles.btnAiPreview}
                    >
                      {isModalAiLoading ? "Asking NVIDIA AI..." : "Calculate People Fed with AI"}
                    </button>
                  </div>

                  {modalAiError && <div className={styles.aiErrorBanner}>{modalAiError}</div>}

                  {modalAiPreview && modalAiPreview.signature === currentModalSignature ? (
                    <div style={{ lineHeight: 1.5 }}>
                      <div>
                        <strong>AI Calculated People Who Can Eat:</strong>{" "}
                        <span
                          style={{
                            color: "#b91c1c",
                            fontWeight: 800,
                            fontSize: "0.98rem",
                            textDecoration: "underline",
                          }}
                        >
                          {modalAiPreview.peopleFed} People
                        </span>{" "}
                        {modalAiPreview.avgGramsPerPerson && (
                          <span>(~{modalAiPreview.avgGramsPerPerson}g per student serving)</span>
                        )}
                      </div>
                      <div style={{ marginTop: "0.3rem", fontSize: "0.82rem", color: "#065f46" }}>
                        {modalAiPreview.calculationBreakdown}
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: "0.82rem", color: "#047857" }}>
                      NVIDIA AI will analyze <strong>{formDishName || "this dish"}</strong> (
                      {formWastedKg || 0} kg) based on realistic Indian meal portion weights when you
                      click <strong>Calculate People Fed with AI</strong> or when saving.
                    </span>
                  )}
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Waste Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as FoodWasteLog["category"])}
                    className={styles.formSelect}
                  >
                    <option value="Plate Waste">
                      Plate Waste (Left behind by students on plates/trays)
                    </option>
                    <option value="Kitchen Surplus / Extra Cooked">
                      Kitchen Surplus (Cooked extra in large pots)
                    </option>
                    <option value="Prep Trimming">
                      Prep Trimming (Kitchen peeling &amp; trimming)
                    </option>
                  </select>
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Repurposing Status</label>
                    <select
                      value={formRepurposeStatus}
                      onChange={(e) =>
                        setFormRepurposeStatus(e.target.value as FoodWasteLog["repurposeStatus"])
                      }
                      className={styles.formSelect}
                    >
                      <option value="Pending">Pending Evaluation</option>
                      <option value="Repurposed">Repurposed into Next Meal</option>
                      <option value="Donated">Donated to Local Charity</option>
                      <option value="Composted / Disposed">Composted / Bio-Gas Feed</option>
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Repurposed Dish Name (if applicable)</label>
                    <input
                      type="text"
                      placeholder="e.g. Masala Dal Paratha / Fried Rice"
                      value={formRepurposedDish}
                      onChange={(e) => setFormRepurposedDish(e.target.value)}
                      className={styles.formInput}
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Chef Notes &amp; Observations</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Student attendance lower due to placement drives; adjust tomorrow's batch quantity."
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className={styles.formTextarea}
                  />
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={styles.btnCancel}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSavingRecord} className={styles.btnSave}>
                  {isSavingRecord
                    ? "Calculating with AI & Saving..."
                    : editingId
                    ? "Update Record with AI"
                    : "Save & Calculate with AI"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {logToDelete && (
        <div className={styles.modalOverlay} onClick={() => setLogToDelete(null)}>
          <div
            className={styles.modalCard}
            style={{ maxWidth: "460px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle} style={{ color: "#dc2626" }}>
                Delete Waste Record?
              </h2>
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className={styles.modalCloseBtn}
              >
                &times;
              </button>
            </div>
            <div className={styles.modalBody}>
              <p style={{ margin: 0, color: "#334155", fontSize: "0.92rem", lineHeight: 1.5 }}>
                Are you sure you want to delete the record for{" "}
                <strong>
                  {logToDelete.dishName} ({logToDelete.wastedKg} kg)
                </strong>{" "}
                recorded on {logToDelete.date}?
              </p>
            </div>
            <div className={styles.modalFooter}>
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className={styles.btnCancel}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className={styles.btnTableDelete}
                style={{ padding: "0.6rem 1.25rem", fontSize: "0.86rem" }}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
