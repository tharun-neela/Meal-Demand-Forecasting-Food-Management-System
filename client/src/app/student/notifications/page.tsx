"use client";

import { useState, useEffect } from "react";
import styles from "./notifications.module.css";
import MarkdownNotificationBody from "../../../components/MarkdownNotificationBody";
import {
  type NotificationItem,
  getStoredNotifications,
  saveStoredNotifications,
} from "./notificationData";
import {
  clearAllStudentPortalLocalData,
  isStudentsCleared,
} from "../../mess-admin/students/studentsData";
import { getApiBaseUrl } from "../menu/menuSyncHelper";
import {
  fetchNotificationsForRole,
  markCampusNotificationRead,
  mergeStudentFeedWithLocal,
} from "../../../lib/notificationApi";

type FilterTab =
  | "all"
  | "unread"
  | "menu"
  | "timing"
  | "feedback"
  | "waste"
  | "announcement";

interface TabItem {
  id: FilterTab;
  label: string;
}

const TABS: TabItem[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "menu", label: "Menu" },
  { id: "timing", label: "Meal Timings" },
  { id: "feedback", label: "Feedbacks & Complaints" },
  { id: "waste", label: "Food Waste" },
  { id: "announcement", label: "Announcements" },
];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  // Sync notifications from shared storage and live backend API
  useEffect(() => {
    let active = true;

    const syncNotifications = async () => {
      await Promise.resolve();
      if (!active) return;

      let storedHall = "BH-01-M-1";
      let storedUserId = "";
      try {
        storedHall = localStorage.getItem("lpu_user_hall_id") || "BH-01-M-1";
        storedUserId = localStorage.getItem("lpu_user_id") || "";
      } catch {
        // ignore storage errors
      }

      if (isStudentsCleared()) {
        setNotifications([]);
        return;
      }

      try {
        const studentRes = await fetch(`${getApiBaseUrl()}/students`, { cache: "no-store" });
        const studentJson = await studentRes.json().catch(() => ({}));
        if (studentRes.ok && studentJson?.cleared) {
          clearAllStudentPortalLocalData();
          if (active) setNotifications([]);
          return;
        }
      } catch {
        // ignore network errors
      }

      const local = getStoredNotifications();
      const apiItems = await fetchNotificationsForRole({
        role: "Student",
        hallId: storedHall,
        userId: storedUserId || undefined,
      });
      if (!active) return;

      setNotifications(mergeStudentFeedWithLocal(apiItems, local));
    };

    void syncNotifications();

    const handleSync = () => {
      void syncNotifications();
    };

    window.addEventListener("notificationsUpdated", handleSync);
    window.addEventListener("studentsUpdated", handleSync);
    window.addEventListener("storage", handleSync);
    return () => {
      active = false;
      window.removeEventListener("notificationsUpdated", handleSync);
      window.removeEventListener("studentsUpdated", handleSync);
      window.removeEventListener("storage", handleSync);
    };
  }, []);

  // Reset tab to "all" when sidebar / nav Notifications link is clicked
  useEffect(() => {
    const handleResetCategory = () => {
      setActiveTab("all");
    };

    window.addEventListener("resetNotificationsCategory", handleResetCategory);
    return () => {
      window.removeEventListener("resetNotificationsCategory", handleResetCategory);
    };
  }, []);

  // Calculate notification count per tab
  const getTabCount = (tabId: FilterTab): number => {
    switch (tabId) {
      case "all":
        return notifications.length;
      case "unread":
        return notifications.filter((n) => !n.isRead).length;
      case "menu":
        return notifications.filter((n) => n.category === "menu").length;
      case "timing":
        return notifications.filter((n) => n.category === "timing").length;
      case "feedback":
        return notifications.filter((n) => n.category === "feedback").length;
      case "waste":
        return notifications.filter((n) => n.category === "waste").length;
      case "announcement":
        return notifications.filter(
          (n) => n.category === "announcement" || n.category === "attendance"
        ).length;
    }
  };

  // Mark notification as read (never mark back as unread on click)
  const handleMarkAsRead = (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.isRead) return; // Do not mark unread if already read!

    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );

    void markCampusNotificationRead(id);

    const localStored = getStoredNotifications();
    if (localStored.some((n) => n.id === id)) {
      saveStoredNotifications(
        localStored.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
    }
  };

  const displayedNotifications = notifications.filter((item) => {
    if (activeTab === "all") return true;
    if (activeTab === "unread") return !item.isRead;
    if (activeTab === "menu") return item.category === "menu";
    if (activeTab === "timing") return item.category === "timing";
    if (activeTab === "feedback") return item.category === "feedback";
    if (activeTab === "waste") return item.category === "waste";
    if (activeTab === "announcement") {
      return item.category === "announcement" || item.category === "attendance";
    }
    return true;
  });

  return (
    <div className={styles.notificationsContainer}>
      <div className={styles.notificationsCard}>
        {/* Top Tab Bar with counts: All | Unread | Menu | Meal Timings | Feedbacks & Complaints | Food Waste | Announcements */}
        <div className={styles.tabRow} role="tablist">
          {TABS.map((tab) => {
            const count = getTabCount(tab.id);
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                className={`${styles.tabButton} ${isActive ? styles.tabButtonActive : ""}`}
                onClick={() => setActiveTab(tab.id)}
                aria-selected={isActive}
                role="tab"
              >
                <span
                  className={`${styles.tabBadge} ${
                    isActive ? styles.tabBadgeActive : styles.tabBadgeMuted
                  }`}
                >
                  {count}
                </span>
                <span
                  className={`${styles.tabText} ${
                    isActive ? styles.tabTextActive : styles.tabTextMuted
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Notifications List matching reference UI */}
        <div className={styles.notificationsList}>
          {displayedNotifications.length === 0 ? (
            <div className={styles.emptyState}>
              <p className={styles.emptyStateTitle}>No notifications found</p>
              <p className={styles.emptyStateText}>
                {activeTab === "unread"
                  ? "You\u2019re all caught up! All notifications have been read."
                  : `There are no notifications in ${
                      TABS.find((t) => t.id === activeTab)?.label || "this category"
                    } right now.`}
              </p>
            </div>
          ) : (
            displayedNotifications.map((item) => (
              <div
                key={item.id}
                className={`${styles.notificationRow} ${
                  !item.isRead ? styles.rowUnread : styles.rowRead
                }`}
                onClick={() => {
                  if (!item.isRead) {
                    handleMarkAsRead(item.id);
                  }
                }}
                onKeyDown={(e) => {
                  if (!item.isRead && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleMarkAsRead(item.id);
                  }
                }}
                role={!item.isRead ? "button" : undefined}
                tabIndex={!item.isRead ? 0 : undefined}
                title={!item.isRead ? "Click to mark as read" : undefined}
              >
                <div className={styles.dotCol}>
                  <span
                    className={`${styles.statusDot} ${
                      !item.isRead ? styles.dotUnread : styles.dotRead
                    }`}
                  />
                </div>

                <div className={styles.messageCol}>
                  <div className={styles.messageText}>
                    {item.title ? (
                      <div className={styles.messageTitle} style={{ marginBottom: "2px" }}>
                        {item.title}
                      </div>
                    ) : null}
                    <MarkdownNotificationBody content={item.body} compact />
                  </div>
                </div>

                <div className={styles.timeCol}>
                  <span className={styles.timeText}>{item.time}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
