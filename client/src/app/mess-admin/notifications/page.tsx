"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import styles from "./adminNotifications.module.css";
import MarkdownEditor from "../../../components/MarkdownEditor";
import MarkdownNotificationBody from "../../../components/MarkdownNotificationBody";
import { stripMarkdownAndTags } from "../../../lib/markdownFormatting";
import { DEFAULT_DINING_HALLS, loadDiningHalls } from "../dining-halls/diningHallsData";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import {
  CampusNotificationItem,
  CreateCampusNotificationPayload,
  createCampusNotification,
  deleteCampusNotification,
  fetchNotificationsForRole,
} from "../../../lib/notificationApi";

type NotificationItem = CampusNotificationItem;

const DEFAULT_DINING_HALL_OPTIONS = DEFAULT_DINING_HALLS.map((hall) => hall.name);

type AdminTab = "all" | "from_managers" | "to_students" | "to_managers" | "urgent";

export default function MessAdminNotificationsPage() {
  const composerRef = useRef<HTMLDivElement>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [diningHallOptions, setDiningHallOptions] = useState<string[]>(DEFAULT_DINING_HALL_OPTIONS);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);

  // Admin identity
  const [adminId, setAdminId] = useState("MA-201");
  const [adminName, setAdminName] = useState("Dr. Rajesh Banerjee");

  // Composer Form State
  const [formTitle, setFormTitle] = useState("");
  const [formTarget, setFormTarget] = useState<NotificationItem["targetAudience"]>("All Students");
  const [formHallId, setFormHallId] = useState(DEFAULT_DINING_HALL_OPTIONS[0] || "BH-01 Mess");
  const [formCategory, setFormCategory] = useState<NotificationItem["category"]>("announcement");
  const [formPriority, setFormPriority] = useState<NotificationItem["priority"]>("normal");
  const [formBody, setFormBody] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const refreshDiningHalls = useCallback(async () => {
    await Promise.resolve();
    const localNames = loadDiningHalls().map((hall) => hall.name);
    const merged = new Set<string>(localNames.length > 0 ? localNames : DEFAULT_DINING_HALL_OPTIONS);

    try {
      const hallsRes = await fetch(`${getApiBaseUrl()}/dining-halls`);
      const hallsJson = await hallsRes.json();
      if (hallsJson.success && Array.isArray(hallsJson.data)) {
        for (const h of hallsJson.data as Array<{ hallId?: string; name?: string }>) {
          const candidate = typeof h.name === "string" && h.name.trim()
            ? h.name.trim()
            : typeof h.hallId === "string" && h.hallId.trim()
              ? h.hallId.trim()
              : "";
          if (candidate) merged.add(candidate);
        }
      }
    } catch {
      // Fallback silently to local dining halls
    }

    const nextOptions = Array.from(merged);
    if (nextOptions.length > 0) {
      setDiningHallOptions(nextOptions);
      setFormHallId((prev) => (nextOptions.includes(prev) ? prev : nextOptions[0]));
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    await Promise.resolve();
    const list = await fetchNotificationsForRole({ role: "Mess Administrator" });
    setNotifications(list);
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      await Promise.resolve();
      if (!active) return;

      try {
        const storedId = localStorage.getItem("lpu_user_id");
        const storedName = localStorage.getItem("lpu_user_name");
        if (active && storedId) setAdminId(storedId);
        if (active && storedName) setAdminName(storedName);
      } catch {
        // ignore storage errors
      }

      await Promise.all([refreshDiningHalls(), refreshNotifications()]);
      if (active) setIsLoading(false);
    };

    void init();

    const handleSync = () => {
      void refreshNotifications();
    };
    const handleHallsSync = () => {
      void refreshDiningHalls();
    };

    window.addEventListener("notificationsUpdated", handleSync);
    window.addEventListener("diningHallsUpdated", handleHallsSync);
    window.addEventListener("storage", handleSync);
    window.addEventListener("storage", handleHallsSync);

    return () => {
      active = false;
      window.removeEventListener("notificationsUpdated", handleSync);
      window.removeEventListener("diningHallsUpdated", handleHallsSync);
      window.removeEventListener("storage", handleSync);
      window.removeEventListener("storage", handleHallsSync);
    };
  }, [refreshDiningHalls, refreshNotifications]);

  // Auto-dismiss success banner
  useEffect(() => {
    if (!formSuccess) return;
    const t = setTimeout(() => setFormSuccess(null), 4000);
    return () => clearTimeout(t);
  }, [formSuccess]);

  // KPI Calculations
  const fromManagersCount = useMemo(
    () => notifications.filter((n) => n.senderRole === "Mess Manager").length,
    [notifications]
  );

  const toStudentsCount = useMemo(
    () => notifications.filter((n) => n.targetAudience === "All Students").length,
    [notifications]
  );

  const toManagersCount = useMemo(
    () => notifications.filter((n) => n.targetAudience === "All Mess Managers").length,
    [notifications]
  );

  const urgentCount = useMemo(
    () => notifications.filter((n) => n.priority === "urgent" || n.priority === "high").length,
    [notifications]
  );

  // Filtered list
  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (activeTab === "from_managers" && item.senderRole !== "Mess Manager") return false;
      if (activeTab === "to_students" && item.targetAudience !== "All Students") return false;
      if (activeTab === "to_managers" && item.targetAudience !== "All Mess Managers") return false;
      if (activeTab === "urgent" && item.priority !== "urgent" && item.priority !== "high") return false;

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(query);
        const matchesBody = stripMarkdownAndTags(item.body, true).toLowerCase().includes(query);
        const matchesSender = item.senderName.toLowerCase().includes(query);
        return matchesTitle || matchesBody || matchesSender;
      }

      return true;
    });
  }, [notifications, activeTab, searchQuery]);

  // Create & Publish Notification
  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormSuccess(null);

    if (!formTitle.trim() || !formBody.trim()) {
      setFormError("Please enter both a circular title and notification body.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const payload: CreateCampusNotificationPayload = {
      title: formTitle.trim(),
      body: formBody.trim(),
      category: formCategory,
      priority: formPriority,
      senderRole: "Mess Administrator",
      senderId: adminId,
      senderName: `${adminName} (Mess Admin)`,
      targetAudience: formTarget,
      targetHallId: formTarget === "Specific Dining Hall" ? formHallId : undefined,
    };

    try {
      const { data, source } = await createCampusNotification(payload);

      setNotifications((prev) => [
        data,
        ...prev.filter((n) => n.notificationId !== data.notificationId),
      ]);
      setFormTitle("");
      setFormBody("");
      setFormTarget("All Students");
      setFormPriority("normal");
      setFormCategory("announcement");
      setFormSuccess(
        source === "server"
          ? "Notification broadcast successfully."
          : "Notification published to shared portal feed."
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to broadcast notification.";
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClearComposer = () => {
    setFormTitle("");
    setFormBody("");
    setFormError(null);
    setFormSuccess(null);
  };

  const handleReuseInEditor = (item: NotificationItem) => {
    setFormTitle(item.title);
    setFormBody(item.body);
    setFormCategory(item.category);
    setFormPriority(item.priority);
    setFormTarget(item.targetAudience);
    if (item.targetHallId && diningHallOptions.includes(item.targetHallId)) {
      setFormHallId(item.targetHallId);
    }
    setFormError(null);
    setFormSuccess(null);
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Revoke / Delete Notification
  const handleDeleteNotification = async (notificationId: string) => {
    setConfirmRevokeId(null);
    await deleteCampusNotification(notificationId);
    setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
  };

  return (
    <div className={styles.pageContainer}>
      {/* Inline Markdown Composer Workspace */}
      <div ref={composerRef} className={styles.composerCard}>
        <form onSubmit={handleCreateAnnouncement} className={styles.composerForm}>
          {/* Circular Subject / Title */}
          <div className={styles.titleInputRow}>
            <label htmlFor="admin-form-title" className={styles.fieldLabel}>
              Notification Title *
            </label>
            <input
              id="admin-form-title"
              type="text"
              placeholder="e.g. End-Term Exam Mess Timings or Weekly Special Feast"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className={styles.titleInput}
            />
          </div>

          {/* Target Audience, Hall, Category, Priority */}
          <div className={styles.metaGrid}>
            <div className={styles.metaField}>
              <label htmlFor="admin-form-target" className={styles.fieldLabel}>
                Target Audience
              </label>
              <select
                id="admin-form-target"
                value={formTarget}
                onChange={(e) =>
                  setFormTarget(e.target.value as NotificationItem["targetAudience"])
                }
                className={styles.formSelect}
              >
                <option value="All Students">All Students (Campus-wide)</option>
                <option value="All Mess Managers">All Mess Managers</option>
                <option value="Everyone">Everyone (Students &amp; Managers)</option>
                <option value="Specific Dining Hall">Specific Dining Hall</option>
              </select>
            </div>

            {formTarget === "Specific Dining Hall" && (
              <div className={styles.metaField}>
                <label htmlFor="admin-form-hall" className={styles.fieldLabel}>
                  Dining Hall
                </label>
                <select
                  id="admin-form-hall"
                  value={formHallId}
                  onChange={(e) => setFormHallId(e.target.value)}
                  className={styles.formSelect}
                >
                  {diningHallOptions.map((dh) => (
                    <option key={dh} value={dh}>
                      {dh}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={styles.metaField}>
              <label htmlFor="admin-form-category" className={styles.fieldLabel}>
                Category
              </label>
              <select
                id="admin-form-category"
                value={formCategory}
                onChange={(e) =>
                  setFormCategory(e.target.value as NotificationItem["category"])
                }
                className={styles.formSelect}
              >
                <option value="announcement">Announcement</option>
                <option value="timing">Meal Timings</option>
                <option value="menu">Menu &amp; Special Meals</option>
                <option value="waste">Waste Management &amp; Hygiene</option>
                <option value="attendance">Attendance &amp; Polls</option>
                <option value="general">General Directive</option>
              </select>
            </div>

            <div className={styles.metaField}>
              <label htmlFor="admin-form-priority" className={styles.fieldLabel}>
                Priority Level
              </label>
              <select
                id="admin-form-priority"
                value={formPriority}
                onChange={(e) =>
                  setFormPriority(e.target.value as NotificationItem["priority"])
                }
                className={styles.formSelect}
              >
                <option value="normal">Normal Circular</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Directive</option>
              </select>
            </div>
          </div>

          {/* Rich Markdown Editor Toolbar & Body Below */}
          <div className={styles.editorSection}>
            <label htmlFor="admin-form-body" className={styles.fieldLabel}>
              Notification Body *
            </label>
            <MarkdownEditor
              id="admin-form-body"
              value={formBody}
              onChange={(next) => {
                setFormBody(next);
                if (formError) setFormError(null);
              }}
              defaultViewMode="split"
              minHeight={220}
            />
          </div>

          {/* Status Feedback + Publish Actions */}
          <div className={styles.composerFooter}>
            <div className={styles.statusFeedbackWrap}>
              {formError && <div className={styles.errorBanner}>{formError}</div>}
              {!formError && formSuccess && (
                <div className={styles.successBanner}>{formSuccess}</div>
              )}
            </div>

            <div className={styles.composerActions}>
              {(formTitle || formBody) && (
                <button
                  type="button"
                  onClick={handleClearComposer}
                  disabled={isSubmitting}
                  className={styles.clearDraftBtn}
                >
                  Clear
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={styles.broadcastActionBtn}
                id="btn-admin-broadcast"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m22 2-7 20-4-9-9-4Z" />
                  <path d="M22 2 11 13" />
                </svg>
                {isSubmitting ? "Publishing..." : "Publish Notification"}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* KPI Summary Strip */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconOrange}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{notifications.length}</span>
            <span className={styles.kpiLabel}>Total Campus Circulars</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconPurple}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{fromManagersCount}</span>
            <span className={styles.kpiLabel}>From Mess Managers</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconBlue}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{toStudentsCount}</span>
            <span className={styles.kpiLabel}>Sent to Students</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconEmerald}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{urgentCount}</span>
            <span className={styles.kpiLabel}>Urgent Directives</span>
          </div>
        </div>
      </div>

      {/* Circulars Feed Section */}
      <div className={styles.feedContainer}>
        <div className={styles.controlsBar}>
          <div className={styles.filterTabs}>
            <button
              onClick={() => setActiveTab("all")}
              className={`${styles.filterTabBtn} ${activeTab === "all" ? styles.activeTabBtn : ""}`}
            >
              All Circulars
              <span className={`${styles.tabBadgeCount} ${activeTab === "all" ? styles.activeTabBadge : ""}`}>
                {notifications.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("from_managers")}
              className={`${styles.filterTabBtn} ${activeTab === "from_managers" ? styles.activeTabBtn : ""}`}
            >
              From Mess Managers
              <span className={`${styles.tabBadgeCount} ${activeTab === "from_managers" ? styles.activeTabBadge : ""}`}>
                {fromManagersCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("to_students")}
              className={`${styles.filterTabBtn} ${activeTab === "to_students" ? styles.activeTabBtn : ""}`}
            >
              To Students
              <span className={`${styles.tabBadgeCount} ${activeTab === "to_students" ? styles.activeTabBadge : ""}`}>
                {toStudentsCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("to_managers")}
              className={`${styles.filterTabBtn} ${activeTab === "to_managers" ? styles.activeTabBtn : ""}`}
            >
              To Mess Managers
              <span className={`${styles.tabBadgeCount} ${activeTab === "to_managers" ? styles.activeTabBadge : ""}`}>
                {toManagersCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("urgent")}
              className={`${styles.filterTabBtn} ${activeTab === "urgent" ? styles.activeTabBtn : ""}`}
            >
              Urgent Directives
              <span className={`${styles.tabBadgeCount} ${activeTab === "urgent" ? styles.activeTabBadge : ""}`}>
                {urgentCount}
              </span>
            </button>
          </div>

          <div className={styles.searchBox}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Search circulars..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.feedList}>
          {isLoading ? (
            <div className={styles.emptyState}>
              <p>Loading campus circulars...</p>
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className={styles.emptyState}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <div className={styles.emptyStateTitle}>No circulars found</div>
              <p>There are no notifications matching your current filter.</p>
            </div>
          ) : (
            filteredNotifications.map((item) => {
              const isManagerSender = item.senderRole === "Mess Manager";
              return (
                <div
                  key={item.notificationId}
                  className={`${styles.notificationCard} ${
                    isManagerSender ? styles.managerNotificationBorder : ""
                  }`}
                >
                  <div className={styles.cardHeaderRow}>
                    <div className={styles.badgeCluster}>
                      <span
                        className={`${styles.priorityBadge} ${
                          item.priority === "urgent"
                            ? styles.priorityUrgent
                            : item.priority === "high"
                            ? styles.priorityHigh
                            : styles.priorityNormal
                        }`}
                      >
                        {item.priority}
                      </span>

                      <span className={styles.audienceBadge}>
                        Target: {item.targetAudience === "Specific Dining Hall" ? (item.targetHallId || "Hall") : item.targetAudience}
                      </span>

                      <span
                        className={
                          isManagerSender ? styles.senderBadgeManager : styles.senderBadgeAdmin
                        }
                      >
                        {isManagerSender
                          ? `Mess Manager: ${item.senderHallId || ""}`
                          : "Administration"}
                      </span>
                    </div>

                    <span className={styles.cardTimestamp}>{item.time}</span>
                  </div>

                  <h3 className={styles.cardTitle}>{item.title}</h3>
                  <div className={styles.cardBodyWrap}>
                    <MarkdownNotificationBody content={item.body} />
                  </div>

                  <div className={styles.cardFooter}>
                    <span className={styles.senderCredit}>
                      Issued by: <strong>{item.senderName}</strong>
                    </span>

                    <div className={styles.cardFooterActions}>
                      <button
                        type="button"
                        onClick={() => handleReuseInEditor(item)}
                        className={styles.reuseBtn}
                        title="Load this circular into the Markdown editor"
                      >
                        Reuse in Editor
                      </button>

                      {confirmRevokeId === item.notificationId ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteNotification(item.notificationId)}
                            className={styles.confirmRevokeBtn}
                          >
                            Confirm Revoke
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeId(null)}
                            className={styles.cancelRevokeBtn}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeId(item.notificationId)}
                          className={styles.deleteBtn}
                          title="Revoke / Delete Circular"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
