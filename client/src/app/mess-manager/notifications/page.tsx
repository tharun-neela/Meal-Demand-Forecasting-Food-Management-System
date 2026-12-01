"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./managerNotifications.module.css";
import MarkdownNotificationBody from "../../../components/MarkdownNotificationBody";
import { stripMarkdownAndTags } from "../../../lib/markdownFormatting";

interface NotificationItem {
  notificationId: string;
  title: string;
  body: string;
  category: "announcement" | "menu" | "timing" | "attendance" | "waste" | "general";
  priority: "normal" | "high" | "urgent";
  senderRole: "Mess Administrator" | "Mess Manager" | "System";
  senderId: string;
  senderName: string;
  senderHallId?: string;
  targetAudience: "All Students" | "All Mess Managers" | "Everyone" | "Specific Dining Hall";
  targetHallId?: string;
  time: string;
  isRead: boolean;
  createdAt?: string;
}

type TabType = "all" | "sent" | "admin" | "urgent";

export default function MessManagerNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Manager identity from localStorage
  const [managerId, setManagerId] = useState("MM-101");
  const [managerName, setManagerName] = useState("Mr. Ramesh Verma");
  const [hallId, setHallId] = useState("BH-01-M-1");

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formCategory, setFormCategory] = useState<NotificationItem["category"]>("announcement");
  const [formPriority, setFormPriority] = useState<NotificationItem["priority"]>("normal");
  const [formTarget, setFormTarget] = useState<"All Students" | "Specific Dining Hall">("Specific Dining Hall");
  const [formBody, setFormBody] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const storedId = localStorage.getItem("lpu_user_id");
      const storedName = localStorage.getItem("lpu_user_name");
      const storedHall = localStorage.getItem("lpu_user_hall_id");
      if (storedId) setManagerId(storedId);
      if (storedName) setManagerName(storedName);
      if (storedHall) setHallId(storedHall);
    } catch {
      // ignore
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const url = `http://localhost:5000/api/notifications?role=Mess Manager&hallId=${encodeURIComponent(
        hallId
      )}&userId=${encodeURIComponent(managerId)}`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setNotifications(json.data);
      }
    } catch (err) {
      console.warn("Could not fetch notifications from API, using fallback data:", err);
      // Fallback sample data if server unreachable
      setNotifications([
        {
          notificationId: "ntf-admin-02",
          title: "Monthly Food Hygiene & Single-Drum Waste Auditing Guidelines",
          body: "All Mess Managers must record single-drum bulk waste daily by 3:00 PM and 10:00 PM. Any extra food prepared must be entered into the extra food field.",
          category: "waste",
          priority: "urgent",
          senderRole: "Mess Administrator",
          senderId: "MA-201",
          senderName: "Dr. Rajesh Banerjee (Mess Admin)",
          targetAudience: "All Mess Managers",
          time: "Today, 10:00 AM",
          isRead: false,
        },
        {
          notificationId: "ntf-mgr-01",
          title: "Special North-Indian Feast on Friday Dinner",
          body: `Dining Hall ${hallId} will be serving Shahi Paneer, Dal Makhani, Gulab Jamun, and Garlic Naan this Friday. Kindly confirm your attendance poll.`,
          category: "menu",
          priority: "normal",
          senderRole: "Mess Manager",
          senderId: managerId,
          senderName: `${managerName} (Mess Manager)`,
          senderHallId: hallId,
          targetAudience: "Specific Dining Hall",
          targetHallId: hallId,
          time: "Today, 11:15 AM",
          isRead: false,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [hallId, managerId, managerName]);

  useEffect(() => {
    fetchNotifications();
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

  // Submit New Broadcast Announcement
  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formBody.trim()) {
      setFormError("Please enter both a title and the announcement message.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const payload = {
      title: formTitle.trim(),
      body: formBody.trim(),
      category: formCategory,
      priority: formPriority,
      senderRole: "Mess Manager",
      senderId: managerId,
      senderName: `${managerName} (Mess Manager - ${hallId})`,
      senderHallId: hallId,
      targetAudience: formTarget,
      targetHallId: formTarget === "Specific Dining Hall" ? hallId : undefined,
    };

    try {
      const res = await fetch("http://localhost:5000/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Failed to broadcast announcement.");
      }

      // Add to local state immediately
      setNotifications((prev) => [json.data, ...prev]);
      setIsModalOpen(false);
      setFormTitle("");
      setFormBody("");
      setFormCategory("announcement");
      setFormPriority("normal");
      setFormTarget("Specific Dining Hall");
    } catch (err: any) {
      setFormError(err.message || "Failed to broadcast announcement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Announcement
  const handleDeleteNotification = async (notificationId: string) => {
    if (!window.confirm("Are you sure you want to revoke/delete this announcement?")) return;

    try {
      await fetch(`http://localhost:5000/api/notifications/${notificationId}`, {
        method: "DELETE",
      });
      setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
    } catch (err) {
      console.error("Delete failed:", err);
      // Remove optimistically
      setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
    }
  };

  return (
    <div className={styles.pageContainer}>
      {/* Top Header & Broadcast Action */}
      <div className={styles.topHeaderSection}>
        <div className={styles.headerTitleBlock}>
          <h1>Dining Hall Announcements</h1>
          <p>
            Broadcast notices directly to students of {hallId} or campus-wide, and review
            directives from the Mess Administrator.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError(null);
            setIsModalOpen(true);
          }}
          className={styles.broadcastActionBtn}
          id="btn-broadcast-announcement"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          + Broadcast Announcement
        </button>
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
          <div className={`${styles.kpiIconWrapper} ${styles.iconPurple}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 21h18M3 10h18M5 10v11M19 10v11M9 10v11M15 10v11M12 3l9 7H3l9-7z" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{hallId}</span>
            <span className={styles.kpiLabel}>Assigned Dining Hall</span>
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
            );
          })
        )}
      </div>

      {/* Compose Announcement Modal */}
      {isModalOpen && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <h2>+ Broadcast New Announcement</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className={styles.closeModalBtn}
                aria-label="Close modal"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateBroadcast}>
              <div className={styles.modalBody}>
                {formError && (
                  <div
                    style={{
                      padding: "10px 14px",
                      backgroundColor: "#fee2e2",
                      border: "1px solid #fca5a5",
                      borderRadius: "8px",
                      color: "#b91c1c",
                      fontSize: "0.85rem",
                    }}
                  >
                    {formError}
                  </div>
                )}

                <div className={styles.formGroup}>
                  <label htmlFor="form-title">Announcement Title *</label>
                  <input
                    id="form-title"
                    type="text"
                    required
                    placeholder="e.g. Special Feast on Friday or Clean Tray Notice"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className={styles.formInput}
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label htmlFor="form-target">Target Audience *</label>
                    <select
                      id="form-target"
                      value={formTarget}
                      onChange={(e) => setFormTarget(e.target.value as any)}
                      className={styles.formSelect}
                    >
                      <option value="Specific Dining Hall">
                        My Dining Hall ({hallId} Students)
                      </option>
                      <option value="All Students">All Students (Campus-wide)</option>
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="form-category">Category</label>
                    <select
                      id="form-category"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as any)}
                      className={styles.formSelect}
                    >
                      <option value="announcement">Announcement</option>
                      <option value="menu">Menu &amp; Dishes</option>
                      <option value="timing">Meal Timings</option>
                      <option value="waste">Food Waste &amp; Cleanliness</option>
                      <option value="general">General Notice</option>
                    </select>
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="form-priority">Priority Level</label>
                  <select
                    id="form-priority"
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as any)}
                    className={styles.formSelect}
                  >
                    <option value="normal">Normal Priority</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent Announcement</option>
                  </select>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="form-body">Announcement Message / Description *</label>
                  <textarea
                    id="form-body"
                    required
                    rows={4}
                    placeholder="Type the message that will be broadcast to the selected students..."
                    value={formBody}
                    onChange={(e) => setFormBody(e.target.value)}
                    className={styles.formTextarea}
                  />
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={styles.cancelBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={styles.submitBtn}
                >
                  {isSubmitting ? "Broadcasting..." : "Broadcast Announcement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
