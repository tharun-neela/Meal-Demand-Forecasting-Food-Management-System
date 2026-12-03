"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import styles from "./managerNotifications.module.css";
import adminStyles from "../../mess-admin/notifications/adminNotifications.module.css";
import MarkdownEditor from "../../../components/MarkdownEditor";
import MarkdownNotificationBody from "../../../components/MarkdownNotificationBody";
import { stripMarkdownAndTags } from "../../../lib/markdownFormatting";
import {
  CampusNotificationItem,
  CreateCampusNotificationPayload,
  createCampusNotification,
  deleteCampusNotification,
  fetchNotificationsForRole,
} from "../../../lib/notificationApi";

type NotificationItem = CampusNotificationItem;

type TabType = "all" | "sent" | "admin" | "urgent";

function getScopedAudienceLabel(rawHall: string): string {
  const match = rawHall.trim().match(/(BH|GH)-?0*(\d+)/i);
  if (match) {
    return `${match[1].toUpperCase()}-${String(Number(match[2])).padStart(2, "0")} Students Only`;
  }
  return `${rawHall || "Assigned"} Students Only`;
}

export default function MessManagerNotificationsPage() {
  const composerRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Manager identity from localStorage
  const [managerId, setManagerId] = useState("MM-101");
  const [managerName, setManagerName] = useState("Mr. Ramesh Verma");
  const [hallId, setHallId] = useState("BH-01-M-1");

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState<NotificationItem["category"]>("announcement");
  const [formPriority, setFormPriority] = useState<NotificationItem["priority"]>("normal");
  const [formBody, setFormBody] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const fetchNotifications = useCallback(
    async (overrideHallId?: string, overrideManagerId?: string) => {
      await Promise.resolve();
      const targetHall = overrideHallId ?? hallId;
      const targetUser = overrideManagerId ?? managerId;
      const list = await fetchNotificationsForRole({
        role: "Mess Manager",
        hallId: targetHall,
        userId: targetUser,
      });
      setNotifications(list);
      setIsLoading(false);
    },
    [hallId, managerId]
  );

  useEffect(() => {
    let active = true;

    const init = async () => {
      await Promise.resolve();
      if (!active) return;

      let resolvedId = "MM-101";
      let resolvedHall = "BH-01-M-1";
      try {
        const storedId = localStorage.getItem("lpu_user_id");
        const storedName = localStorage.getItem("lpu_user_name");
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        if (storedId) {
          resolvedId = storedId;
          setManagerId(storedId);
        }
        if (storedName) setManagerName(storedName);
        if (storedHall) {
          resolvedHall = storedHall;
          setHallId(storedHall);
        }
      } catch {
        // ignore storage errors
      }

      const list = await fetchNotificationsForRole({
        role: "Mess Manager",
        hallId: resolvedHall,
        userId: resolvedId,
      });
      if (active) {
        setNotifications(list);
        setIsLoading(false);
      }
    };

    void init();

    const handleSync = () => {
      void fetchNotifications();
    };
    window.addEventListener("notificationsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
      window.removeEventListener("notificationsUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, [fetchNotifications]);

  // Compute KPI Counts
  const sentByMeCount = useMemo(
    () => notifications.filter((n) => n.senderId === managerId).length,
    [notifications, managerId]
  );

  const adminDirectivesCount = useMemo(
    () => notifications.filter((n) => n.senderRole === "Mess Administrator").length,
    [notifications]
  );

  const urgentAlertsCount = useMemo(
    () => notifications.filter((n) => n.priority === "urgent" || n.priority === "high").length,
    [notifications]
  );

  // Filtered Notifications Feed
  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      // Tab matching
      if (activeTab === "sent" && item.senderId !== managerId) return false;
      if (activeTab === "admin" && item.senderRole !== "Mess Administrator") return false;
      if (activeTab === "urgent" && item.priority !== "urgent" && item.priority !== "high") return false;

      // Search query matching
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(query);
        const matchesBody = stripMarkdownAndTags(item.body, true).toLowerCase().includes(query);
        const matchesCat = item.category.toLowerCase().includes(query);
        return matchesTitle || matchesBody || matchesCat;
      }

      return true;
    });
  }, [notifications, activeTab, searchQuery, managerId]);

  // Submit New Hostel-Scoped Broadcast Announcement
  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formBody.trim()) {
      setFormError("Please enter both a title and notification body.");
      setFormSuccess(null);
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setFormSuccess(null);

    const payload: CreateCampusNotificationPayload = {
      title: formTitle.trim(),
      body: formBody.trim(),
      category: formCategory,
      priority: formPriority,
      senderRole: "Mess Manager",
      senderId: managerId,
      senderName: `${managerName} (Mess Manager - ${hallId})`,
      senderHallId: hallId,
      targetAudience: "Specific Dining Hall",
      targetHallId: hallId,
    };

    try {
      const { data, source } = await createCampusNotification(payload);

      // Add to local state immediately
      setNotifications((prev) => [
        data,
        ...prev.filter((n) => n.notificationId !== data.notificationId),
      ]);
      setFormTitle("");
      setFormBody("");
      setFormCategory("announcement");
      setFormPriority("normal");
      setFormSuccess(
        source === "server"
          ? `Announcement broadcast to ${getScopedAudienceLabel(hallId)}.`
          : `Announcement published to ${getScopedAudienceLabel(hallId)}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to broadcast announcement.";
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
    setFormError(null);
    setFormSuccess(null);
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Delete Announcement
  const handleDeleteNotification = async (notificationId: string) => {
    if (!window.confirm("Are you sure you want to revoke/delete this announcement?")) return;

    await deleteCampusNotification(notificationId);
    setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
  };

  const scopedAudienceLabel = getScopedAudienceLabel(hallId);

  return (
    <div className={styles.pageContainer}>
      {/* Inline Markdown Composer Workspace (matching Admin composer, scoped to assigned hostel students) */}
      <div
        ref={composerRef}
        className={adminStyles.composerCard}
        style={{ marginBottom: "1.75rem" }}
      >
        <form onSubmit={handleCreateBroadcast} className={adminStyles.composerForm}>
          {/* Subject / Title */}
          <div className={adminStyles.titleInputRow}>
            <label htmlFor="manager-form-title" className={adminStyles.fieldLabel}>
              Notification Title *
            </label>
            <input
              id="manager-form-title"
              type="text"
              placeholder="e.g. Special Dinner Feast or Updated Serving Timings"
              value={formTitle}
              onChange={(e) => {
                setFormTitle(e.target.value);
                if (formError) setFormError(null);
                if (formSuccess) setFormSuccess(null);
              }}
              className={adminStyles.titleInput}
            />
          </div>

          {/* Target Audience (locked to manager's dining hall students), Category, Priority */}
          <div className={adminStyles.metaGrid}>
            <div className={adminStyles.metaField}>
              <label htmlFor="manager-form-target" className={adminStyles.fieldLabel}>
                Target Audience
              </label>
              <select
                id="manager-form-target"
                value={hallId}
                disabled
                aria-readonly="true"
                className={adminStyles.formSelect}
                style={{ backgroundColor: "#f8fafc", color: "#334155", cursor: "not-allowed" }}
              >
                <option value={hallId}>{scopedAudienceLabel}</option>
              </select>
            </div>

            <div className={adminStyles.metaField}>
              <label htmlFor="manager-form-category" className={adminStyles.fieldLabel}>
                Category
              </label>
              <select
                id="manager-form-category"
                value={formCategory}
                onChange={(e) =>
                  setFormCategory(e.target.value as NotificationItem["category"])
                }
                className={adminStyles.formSelect}
              >
                <option value="announcement">Announcement</option>
                <option value="timing">Meal Timings</option>
                <option value="menu">Menu &amp; Special Meals</option>
                <option value="waste">Waste Management &amp; Hygiene</option>
                <option value="attendance">Attendance &amp; Polls</option>
                <option value="general">General Notice</option>
              </select>
            </div>

            <div className={adminStyles.metaField}>
              <label htmlFor="manager-form-priority" className={adminStyles.fieldLabel}>
                Priority Level
              </label>
              <select
                id="manager-form-priority"
                value={formPriority}
                onChange={(e) =>
                  setFormPriority(e.target.value as NotificationItem["priority"])
                }
                className={adminStyles.formSelect}
              >
                <option value="normal">Normal Notice</option>
                <option value="high">High Priority</option>
                <option value="urgent">Urgent Announcement</option>
              </select>
            </div>
          </div>

          {/* Rich Markdown Editor Toolbar & Split Preview */}
          <div className={adminStyles.editorSection}>
            <label htmlFor="manager-form-body" className={adminStyles.fieldLabel}>
              Notification Body *
            </label>
            <MarkdownEditor
              id="manager-form-body"
              value={formBody}
              onChange={(next) => {
                setFormBody(next);
                if (formError) setFormError(null);
                if (formSuccess) setFormSuccess(null);
              }}
              defaultViewMode="split"
              minHeight={220}
            />
          </div>

          {/* Status Feedback + Publish Actions */}
          <div className={adminStyles.composerFooter}>
            <div className={adminStyles.statusFeedbackWrap}>
              {formError && <div className={adminStyles.errorBanner}>{formError}</div>}
              {!formError && formSuccess && (
                <div className={adminStyles.successBanner}>{formSuccess}</div>
              )}
            </div>

            <div className={adminStyles.composerActions}>
              {(formTitle || formBody) && (
                <button
                  type="button"
                  onClick={handleClearComposer}
                  disabled={isSubmitting}
                  className={adminStyles.clearDraftBtn}
                >
                  Clear
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={adminStyles.broadcastActionBtn}
                id="btn-broadcast-announcement"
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

      {/* KPI Stats Grid */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconOrange}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m22 2-7 20-4-9-9-4Z" />
              <path d="M22 2 11 13" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{sentByMeCount}</span>
            <span className={styles.kpiLabel}>Broadcasts Sent by Me</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconBlue}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{adminDirectivesCount}</span>
            <span className={styles.kpiLabel}>Admin Directives</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconEmerald}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{urgentAlertsCount}</span>
            <span className={styles.kpiLabel}>Active Priority Alerts</span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className={styles.controlsBar}>
        <div className={styles.filterTabs}>
          <button
            onClick={() => setActiveTab("all")}
            className={`${styles.filterTabBtn} ${activeTab === "all" ? styles.activeTabBtn : ""}`}
          >
            All Announcements
            <span className={`${styles.tabBadgeCount} ${activeTab === "all" ? styles.activeTabBadge : ""}`}>
              {notifications.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("sent")}
            className={`${styles.filterTabBtn} ${activeTab === "sent" ? styles.activeTabBtn : ""}`}
          >
            Sent by Me
            <span className={`${styles.tabBadgeCount} ${activeTab === "sent" ? styles.activeTabBadge : ""}`}>
              {sentByMeCount}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("admin")}
            className={`${styles.filterTabBtn} ${activeTab === "admin" ? styles.activeTabBtn : ""}`}
          >
            From Mess Administrator
            <span className={`${styles.tabBadgeCount} ${activeTab === "admin" ? styles.activeTabBadge : ""}`}>
              {adminDirectivesCount}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("urgent")}
            className={`${styles.filterTabBtn} ${activeTab === "urgent" ? styles.activeTabBtn : ""}`}
          >
            Urgent / High
            <span className={`${styles.tabBadgeCount} ${activeTab === "urgent" ? styles.activeTabBadge : ""}`}>
              {urgentAlertsCount}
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
            placeholder="Search notifications..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Feed List */}
      <div className={styles.feedList}>
        {isLoading ? (
          <div className={styles.emptyState}>
            <p>Loading announcements...</p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className={styles.emptyState}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <div className={styles.emptyStateTitle}>No notifications found</div>
            <p>There are no announcements matching your current filter.</p>
          </div>
        ) : (
          filteredNotifications.map((item) => {
            const isSentByMe = item.senderId === managerId;
            return (
              <div key={item.notificationId} className={styles.notificationCard}>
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
                      Audience: {item.targetAudience === "Specific Dining Hall" ? (item.targetHallId || hallId) : item.targetAudience}
                    </span>

                    <span className={styles.senderBadge}>
                      {item.senderRole === "Mess Administrator" ? "Admin Directive" : isSentByMe ? "You" : item.senderRole}
                    </span>
                  </div>

                  <span className={styles.cardTimestamp}>{item.time}</span>
                </div>

                <h3 className={styles.cardTitle}>{item.title}</h3>
                <MarkdownNotificationBody content={item.body} />

                <div className={styles.cardFooter}>
                  <span className={styles.senderCredit}>
                    Issued by: <strong>{item.senderName}</strong>
                  </span>

                  <div className={adminStyles.cardFooterActions}>
                    <button
                      type="button"
                      onClick={() => handleReuseInEditor(item)}
                      className={adminStyles.reuseBtn}
                      title="Load into composer"
                    >
                      Reuse
                    </button>

                    {isSentByMe && (
                      <button
                        onClick={() => handleDeleteNotification(item.notificationId)}
                        className={styles.deleteBtn}
                        title="Revoke / Delete Announcement"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                        Delete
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
  );
}
