"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import styles from "./adminNotifications.module.css";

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

const DINING_HALL_OPTIONS = [
  "BH-01-M-1",
  "BH-01-M-2",
  "BH-02-M-1",
  "BH-02-M-2",
  "BH-03-M-1",
  "BH-03-M-2",
  "BH-04-M-1",
  "BH-04-M-2",
  "BH-10-M-1",
  "BH-10-M-2",
];

type AdminTab = "all" | "from_managers" | "to_students" | "to_managers" | "urgent";

export default function MessAdminNotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin identity
  const [adminId, setAdminId] = useState("MA-201");
  const [adminName, setAdminName] = useState("Dr. Rajesh Banerjee");

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formTarget, setFormTarget] = useState<NotificationItem["targetAudience"]>("All Students");
  const [formHallId, setFormHallId] = useState("BH-01-M-1");
  const [formCategory, setFormCategory] = useState<NotificationItem["category"]>("announcement");
  const [formPriority, setFormPriority] = useState<NotificationItem["priority"]>("normal");
  const [formBody, setFormBody] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const storedId = localStorage.getItem("lpu_user_id");
      const storedName = localStorage.getItem("lpu_user_name");
      if (storedId) setAdminId(storedId);
      if (storedName) setAdminName(storedName);
    } catch {
      // ignore
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("http://localhost:5000/api/notifications?role=Mess Administrator");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setNotifications(json.data);
      }
    } catch (err) {
      console.warn("Could not fetch notifications from API, using fallback data:", err);
      setNotifications([
        {
          notificationId: "ntf-admin-01",
          title: "Upcoming End-Term Examinations Mess Timings",
          body: "All dining halls across BH-01 to BH-10 will serve early breakfast starting at 6:45 AM during the exam period from next Monday.",
          category: "timing",
          priority: "high",
          senderRole: "Mess Administrator",
          senderId: "MA-201",
          senderName: "Dr. Rajesh Banerjee (Mess Admin)",
          targetAudience: "All Students",
          time: "Today, 09:30 AM",
          isRead: false,
        },
        {
          notificationId: "ntf-admin-02",
          title: "Monthly Food Hygiene & Single-Drum Waste Auditing Guidelines",
          body: "All Mess Managers must record single-drum bulk waste daily by 3:00 PM and 10:00 PM. Any extra food prepared must be recorded in the extra food field.",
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
          body: "BH-01 Dining Hall 1 will be serving Shahi Paneer, Dal Makhani, Gulab Jamun, and Garlic Naan this Friday. Kindly confirm your attendance poll.",
          category: "menu",
          priority: "normal",
          senderRole: "Mess Manager",
          senderId: "MM-101",
          senderName: "Mr. Ramesh Verma (Mess Manager)",
          senderHallId: "BH-01-M-1",
          targetAudience: "Specific Dining Hall",
          targetHallId: "BH-01-M-1",
          time: "Today, 11:15 AM",
          isRead: false,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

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
        const matchesBody = item.body.toLowerCase().includes(query);
        const matchesSender = item.senderName.toLowerCase().includes(query);
        return matchesTitle || matchesBody || matchesSender;
      }

      return true;
    });
  }, [notifications, activeTab, searchQuery]);

  // Create Announcement
  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formBody.trim()) {
      setFormError("Please fill out both the title and body fields.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    const payload = {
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
      const res = await fetch("http://localhost:5000/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Failed to create circular.");
      }

      setNotifications((prev) => [json.data, ...prev]);
      setIsModalOpen(false);
      setFormTitle("");
      setFormBody("");
      setFormTarget("All Students");
      setFormPriority("normal");
      setFormCategory("announcement");
    } catch (err: any) {
      setFormError(err.message || "Failed to broadcast notification.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Revoke Announcement
  const handleDeleteNotification = async (notificationId: string) => {
    if (!window.confirm("Are you sure you want to revoke/delete this circular?")) return;

    try {
      await fetch(`http://localhost:5000/api/notifications/${notificationId}`, {
        method: "DELETE",
      });
      setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
    } catch (err) {
      console.error("Delete failed:", err);
      setNotifications((prev) => prev.filter((n) => n.notificationId !== notificationId));
    }
  };

  return (
    <div className={styles.pageContainer}>
      {/* Top Header */}
      <div className={styles.topHeaderSection}>
        <div className={styles.headerTitleBlock}>
          <h1>Campus Mess Communications &amp; Directives</h1>
          <p>
            Broadcast official circulars to all students, all mess managers, or specific dining halls,
            and review real-time announcements issued by Mess Managers.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError(null);
            setIsModalOpen(true);
          }}
          className={styles.broadcastActionBtn}
          id="btn-admin-broadcast"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          + Issue Official Circular
        </button>
      </div>

      {/* KPI Cards */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconWrapper} ${styles.iconOrange}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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

      {/* Controls Bar */}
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

      {/* Feed List */}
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
                <p className={styles.cardBody}>{item.body}</p>

                <div className={styles.cardFooter}>
                  <span className={styles.senderCredit}>
                    Issued by: <strong>{item.senderName}</strong>
                  </span>

                  <button
                    onClick={() => handleDeleteNotification(item.notificationId)}
                    className={styles.deleteBtn}
                    title="Revoke / Delete Circular"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                    Revoke
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <h2>+ Issue Official Mess Directive</h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className={styles.closeModalBtn}
                aria-label="Close modal"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateAnnouncement}>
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
                  <label htmlFor="admin-form-title">Circular / Directive Title *</label>
                  <input
                    id="admin-form-title"
                    type="text"
                    required
                    placeholder="e.g. End-Term Exam Mess Timings or Hygiene Circular"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className={styles.formInput}
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label htmlFor="admin-form-target">Target Audience *</label>
                    <select
                      id="admin-form-target"
                      value={formTarget}
                      onChange={(e) => setFormTarget(e.target.value as any)}
                      className={styles.formSelect}
                    >
                      <option value="All Students">All Students (Campus-wide)</option>
                      <option value="All Mess Managers">All Mess Managers</option>
                      <option value="Everyone">Everyone (Students &amp; Managers)</option>
                      <option value="Specific Dining Hall">Specific Dining Hall</option>
                    </select>
                  </div>

                  {formTarget === "Specific Dining Hall" ? (
                    <div className={styles.formGroup}>
                      <label htmlFor="admin-form-hall">Select Dining Hall</label>
                      <select
                        id="admin-form-hall"
                        value={formHallId}
                        onChange={(e) => setFormHallId(e.target.value)}
                        className={styles.formSelect}
                      >
                        {DINING_HALL_OPTIONS.map((dh) => (
                          <option key={dh} value={dh}>
                            {dh}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className={styles.formGroup}>
                      <label htmlFor="admin-form-category">Category</label>
                      <select
                        id="admin-form-category"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as any)}
                        className={styles.formSelect}
                      >
                        <option value="announcement">Announcement</option>
                        <option value="timing">Meal Timings</option>
                        <option value="waste">Waste Management &amp; Hygiene</option>
                        <option value="menu">Menu &amp; Special Meals</option>
                        <option value="attendance">Attendance &amp; Polls</option>
                        <option value="general">General Directive</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className={styles.formRow}>
                  {formTarget === "Specific Dining Hall" && (
                    <div className={styles.formGroup}>
                      <label htmlFor="admin-form-category-alt">Category</label>
                      <select
                        id="admin-form-category-alt"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as any)}
                        className={styles.formSelect}
                      >
                        <option value="announcement">Announcement</option>
                        <option value="timing">Meal Timings</option>
                        <option value="waste">Waste Management &amp; Hygiene</option>
                        <option value="menu">Menu &amp; Special Meals</option>
                        <option value="general">General Directive</option>
                      </select>
                    </div>
                  )}

                  <div className={styles.formGroup}>
                    <label htmlFor="admin-form-priority">Priority Level</label>
                    <select
                      id="admin-form-priority"
                      value={formPriority}
                      onChange={(e) => setFormPriority(e.target.value as any)}
                      className={styles.formSelect}
                    >
                      <option value="normal">Normal Circular</option>
                      <option value="high">High Priority</option>
                      <option value="urgent">Urgent Directive</option>
                    </select>
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="admin-form-body">Directive Message / Details *</label>
                  <textarea
                    id="admin-form-body"
                    required
                    rows={4}
                    placeholder="Enter the official circular text and directives..."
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
                  {isSubmitting ? "Publishing..." : "Issue Circular"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
