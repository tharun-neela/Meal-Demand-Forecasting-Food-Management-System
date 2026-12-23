"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import styles from "../mess-admin/messAdmin.module.css";
import PerformanceProfiler from "../../components/PerformanceProfiler";
import { getApiBaseUrl } from "../student/menu/menuSyncHelper";
import { useRealtimeSync } from "@/lib/realtimeSync";

interface NavItem {
  label: string;
  href?: string;
  icon: React.ReactNode;
  badge?: number | string;
  isDanger?: boolean;
  action?: "logout";
}

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

const MANAGER_NAV_GROUPS: NavGroup[] = [
  {
    id: "operations",
    title: "OPERATIONS",
    items: [
      {
        label: "Dashboard",
        href: "/mess-manager/dashboard",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="3" width="7" height="7" rx="1.5" />
            <rect x="14" y="14" width="7" height="7" rx="1.5" />
            <rect x="3" y="14" width="7" height="7" rx="1.5" />
          </svg>
        ),
      },
      {
        label: "ML Demand & Prep",
        href: "/mess-manager/forecast",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="m19 9-5 5-4-4-3 3" />
          </svg>
        ),
      },
      {
        label: "Staff & Roles",
        href: "/mess-manager/staff",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        ),
      },
      {
        label: "Food Wastage & AI",
        href: "/mess-manager/waste",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <line x1="10" y1="11" x2="10" y2="17" />
            <line x1="14" y1="11" x2="14" y2="17" />
          </svg>
        ),
      },
      {
        label: "Feedbacks & Reviews",
        href: "/mess-manager/feedback",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            <path d="M8 10h.01" />
            <path d="M12 10h.01" />
            <path d="M16 10h.01" />
          </svg>
        ),
      },
      {
        label: "Notifications",
        href: "/mess-manager/notifications",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        ),
      },
      {
        label: "Mess QR Code",
        href: "/mess-manager/qr-code",
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" />
            <rect x="14" y="3" width="7" height="7" />
            <rect x="3" y="14" width="7" height="7" />
            <path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6" />
          </svg>
        ),
      },
    ],
  },
  {
    id: "account",
    title: "ACCOUNT",
    items: [
      {
        label: "Logout",
        action: "logout",
        isDanger: true,
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        ),
      },
    ],
  },
];

export default function MessManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [managerName, setManagerName] = useState("Mess Manager");
  const [, setManagerId] = useState("");
  const [hallId, setHallId] = useState("");

  const pathname = usePathname();
  const router = useRouter();

  const verifyActiveSession = useCallback(async () => {
    try {
      const token =
        sessionStorage.getItem("lpu_mess_jwt") ||
        localStorage.getItem("lpu_mess_jwt");
      if (!token) return;
      const res = await fetch(`${getApiBaseUrl()}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const meJson = await res.json().catch(() => null);
        const user = meJson?.user || meJson?.data;
        if (user) {
          if (user.name) setManagerName(String(user.name));
          if (user.userId || user.id) setManagerId(String(user.userId || user.id));
          if (user.diningHallId || user.hallId) setHallId(String(user.diningHallId || user.hallId));
        }
      } else if (res.status === 401) {
        sessionStorage.removeItem("lpu_mess_jwt");
        localStorage.removeItem("lpu_mess_jwt");
        localStorage.removeItem("lpu_mess_remember");
        document.cookie = "lpu_mess_jwt=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
        router.replace("/");
      }
    } catch {
      // Offline or server restarting — do not force logout
    }
  }, [router]);

  useRealtimeSync("*", (ev) => {
    if (ev.domain === "staff") {
      void verifyActiveSession();
      window.dispatchEvent(new Event("staffUpdated"));
    } else if (ev.domain === "notifications") {
      window.dispatchEvent(new Event("notificationsUpdated"));
    } else if (ev.domain === "menus") {
      window.dispatchEvent(new Event("messMenusUpdated"));
    } else if (ev.domain === "schedules") {
      window.dispatchEvent(new Event("mealSchedulesUpdated"));
    } else if (ev.domain === "diningHalls") {
      window.dispatchEvent(new Event("diningHallsUpdated"));
    }
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      try {
        const storedName = localStorage.getItem("lpu_user_name");
        const storedId = localStorage.getItem("lpu_user_id");
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        if (storedName) setManagerName(storedName);
        if (storedId) setManagerId(storedId);
        if (storedHall) setHallId(storedHall);
      } catch {
        // localStorage may fail in restricted mode
      }
      if (!cancelled) await verifyActiveSession();
    })();
    const timer = setTimeout(() => {
      for (const group of MANAGER_NAV_GROUPS) {
        for (const item of group.items) {
          if (item.href) router.prefetch(item.href);
        }
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router, verifyActiveSession]);

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem("lpu_mess_jwt");
    localStorage.removeItem("lpu_mess_jwt");
    localStorage.removeItem("lpu_mess_remember");
    document.cookie = "lpu_mess_jwt=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    router.push("/");
  }, [router]);

  const getPageTitle = () => {
    if (pathname.includes("/dashboard")) return "Mess Manager Dashboard";
    if (pathname.includes("/forecast")) return "ML Demand Forecast & Prep Analytics";
    if (pathname.includes("/staff")) return "Staff & Roles";
    if (pathname.includes("/waste")) return "Food Wastage & AI";
    if (pathname.includes("/feedback")) return "Student Feedbacks & Reviews";
    if (pathname.includes("/notifications")) return "Notifications & Announcements";
    if (pathname.includes("/qr-code")) return "Mess Entrance QR Code";
    return "Mess Manager Portal";
  };

  const initials = managerName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();

  return (
    <PerformanceProfiler id="MessManagerLayout">
      <div className={styles.portalContainer}>
        {/* Mobile Drawer Backdrop */}
        {isMobileDrawerOpen && (
          <div
            className={styles.mobileBackdrop}
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Left Sidebar - Executive Dark Side Panel */}
        <aside
          className={`${styles.sidebar} ${isCollapsed ? styles.sidebarCollapsed : ""} ${
            isMobileDrawerOpen ? styles.mobileDrawerOpen : ""
          }`}
          aria-label="Mess Manager Navigation"
        >
          {/* Profile Header */}
          <div className={styles.profileHeader}>
            <div className={styles.profileInfoGroup}>
              <div className={styles.profileAvatarCircle} title={managerName}>
                {initials || "MM"}
              </div>
              {(!isCollapsed || isMobileDrawerOpen) && (
                <div className={styles.profileMetaText}>
                  <span className={styles.profileAdminName}>{managerName}</span>
                  <span className={styles.profileAdminRole}>
                    Mess Manager{hallId ? ` (${hallId})` : ""}
                  </span>
                </div>
              )}
            </div>

            {/* Desktop Collapse Toggle */}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className={`${styles.toggleBtn} ${styles.desktopOnlyToggle}`}
              id="collapse-manager-sidebar"
              aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                {isCollapsed ? (
                  <polyline points="9 18 15 12 9 6" />
                ) : (
                  <polyline points="15 18 9 12 15 6" />
                )}
              </svg>
            </button>

            {/* Mobile Drawer Close */}
            <button
              onClick={() => setIsMobileDrawerOpen(false)}
              className={`${styles.toggleBtn} ${styles.mobileOnlyClose}`}
              id="close-manager-mobile-drawer"
              aria-label="Close menu drawer"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Navigation List - Only Notifications */}
          <nav className={styles.navSection}>
            {MANAGER_NAV_GROUPS.map((group, groupIdx) => (
              <div key={group.id} className={styles.navGroupContainer}>
                {groupIdx > 0 && <div className={styles.groupDivider} />}

                {(!isCollapsed || isMobileDrawerOpen) && (
                  <div className={styles.sectionTitle}>{group.title}</div>
                )}

                {group.items.map((item) => {
                  const isActive = item.href ? pathname === item.href : false;

                  if (item.action === "logout") {
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setIsMobileDrawerOpen(false);
                          handleLogout();
                        }}
                        className={`${styles.panelItem} ${styles.panelItemDanger}`}
                        title={item.label}
                      >
                        <span className={styles.panelIcon}>{item.icon}</span>
                        {(!isCollapsed || isMobileDrawerOpen) && (
                          <span className={styles.panelLabel}>{item.label}</span>
                        )}
                      </button>
                    );
                  }

                  return (
                    <Link
                      key={item.label}
                      href={item.href || "#"}
                      prefetch={true}
                      onClick={() => setIsMobileDrawerOpen(false)}
                      className={`${styles.panelItem} ${isActive ? styles.panelItemActive : ""}`}
                      title={item.label}
                    >
                      <span className={styles.panelIcon}>{item.icon}</span>
                      {(!isCollapsed || isMobileDrawerOpen) && (
                        <span className={styles.panelLabel}>{item.label}</span>
                      )}
                      {item.badge !== undefined && (
                        <span className={styles.navBlueBadge}>{item.badge}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className={styles.contentArea}>
          {/* Top Navigation Bar */}
          <header className={styles.topNavbar}>
            <div className={styles.topNavLeft}>
              <h1 className={styles.topNavPageTitle}>{getPageTitle()}</h1>
            </div>

            <div className={styles.topNavRight}>
              {/* University & Portal Name with Round LPU Logo */}
              <div className={styles.topNavInstitution}>
                <div className={styles.institutionInfoText}>
                  <span className={styles.institutionUniversityName}>Lovely Professional University</span>
                  <span className={styles.institutionPortalRole}>Mess Manager</span>
                </div>
                <Image
                  src="/lpu-round-logo.png"
                  alt="Lovely Professional University Crest"
                  width={36}
                  height={36}
                  priority
                  className={styles.topNavRoundLogo}
                />
              </div>
            </div>
          </header>

          <div className={styles.pageBodyWrapper}>{children}</div>
        </main>
      </div>
    </PerformanceProfiler>
  );
}
