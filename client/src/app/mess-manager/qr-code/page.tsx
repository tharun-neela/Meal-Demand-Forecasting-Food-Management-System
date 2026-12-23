"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./qrCode.module.css";
import {
  DiningHall,
  fetchAndSyncDiningHallsFromServer,
  findDiningHallForManager,
} from "../../mess-admin/dining-halls/diningHallsData";
import QRCodeDisplay, {
  downloadQRCodeImage,
} from "../../mess-admin/dining-halls/QRCodeDisplay";

export default function ManagerMessQrPage() {
  const [halls, setHalls] = useState<DiningHall[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [managerHallHint, setManagerHallHint] = useState<string>("");
  const [managerId, setManagerId] = useState<string>("");
  const [managerName, setManagerName] = useState<string>("");

  const syncFromSources = useCallback(async (fetchServer = true) => {
    await Promise.resolve();

    let storedHall = "";
    let storedId = "";
    let storedName = "";
    try {
      storedHall = localStorage.getItem("lpu_user_hall_id") || "";
      storedId = localStorage.getItem("lpu_user_id") || "";
      storedName = localStorage.getItem("lpu_user_name") || "";
    } catch {
      // ignore storage errors
    }

    setManagerHallHint(storedHall);
    setManagerId(storedId);
    setManagerName(storedName);

    if (fetchServer) {
      try {
        const nextList = await fetchAndSyncDiningHallsFromServer();
        setHalls(nextList);
      } catch {
        setHalls([]);
      } finally {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (active) await syncFromSources(true);
    };
    void init();

    const onUpdated = () => {
      void syncFromSources(false);
    };
    window.addEventListener("diningHallsUpdated", onUpdated);
    window.addEventListener("storage", onUpdated);
    return () => {
      active = false;
      window.removeEventListener("diningHallsUpdated", onUpdated);
      window.removeEventListener("storage", onUpdated);
    };
  }, [syncFromSources]);

  const activeHall = useMemo(() => {
    if (halls.length === 0) return null;
    return (
      findDiningHallForManager(
        { hallId: managerHallHint, managerId, managerName },
        halls
      ) || halls[0]
    );
  }, [halls, managerHallHint, managerId, managerName]);

  if (isLoading) {
    return (
      <div className={styles.pageContainer}>
        <div className={styles.topBarCard}>
          <div className={styles.titleBlock}>
            <h2>Loading Dining Hall...</h2>
          </div>
        </div>
      </div>
    );
  }

  if (!activeHall) {
    return (
      <div className={styles.pageContainer}>
        <div className={styles.topBarCard}>
          <div className={styles.titleBlock}>
            <h2>No Dining Hall Assigned</h2>
            <p>Ask your Mess Administrator to create a Dining Hall and upload its QR code.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.pageContainer}>
      {/* Main Split View: Large Printable QR + Hall Details (Strictly Manager's Assigned Hall Only) */}
      <div className={styles.mainGrid}>
        <section className={styles.qrShowcaseCard} aria-label={`${activeHall.name} QR Code`}>
          <div className={styles.badgeRow}>
            {activeHall.qrCode ? (
              <span className={styles.badgeCustomQr}>Admin Uploaded QR</span>
            ) : (
              <span className={styles.badgeDefaultQr}>Default System QR</span>
            )}
          </div>

          <div className={styles.qrFrame}>
            <QRCodeDisplay hall={activeHall} size={244} />
          </div>

          <div>
            <h3 className={styles.qrHallTitle}>{activeHall.name}</h3>
            <p className={styles.qrCaption}>
              Display this QR code at the dining hall entrance so students can scan and log verified meal attendance.
            </p>
          </div>

          <div className={styles.downloadActions}>
            <button
              type="button"
              onClick={() => downloadQRCodeImage(activeHall, "poster")}
              className={styles.downloadPrimaryBtn}
              id="manager-download-qr-poster"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Download Printable QR Poster (PNG)</span>
            </button>

            <button
              type="button"
              onClick={() => downloadQRCodeImage(activeHall, "raw")}
              className={styles.downloadSecondaryBtn}
              id="manager-download-qr-raw"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
                <path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6" />
              </svg>
              <span>Download Clean QR Image (No Text)</span>
            </button>
          </div>
        </section>

        <section className={styles.infoCard} aria-label="Dining Hall Details">
          <h3 className={styles.infoHeading}>Dining Hall &amp; Manager Overview</h3>

          <div className={styles.statsGrid}>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Hall Status</span>
              <span className={styles.statValue}>{activeHall.status}</span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Seat Capacity</span>
              <span className={styles.statValue}>
                {activeHall.capacity.toLocaleString()} seats
              </span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Registered Students</span>
              <span className={styles.statValue}>
                {activeHall.registered.toLocaleString()} students
              </span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Kitchen Staff</span>
              <span className={styles.statValue}>{activeHall.staff} members</span>
            </div>
          </div>

          <div className={styles.managersBox}>
            <span className={styles.statLabel}>Assigned Hall Managers</span>
            {activeHall.managers && activeHall.managers.length > 0 ? (
              activeHall.managers.map((mgr) => (
                <div key={mgr.uid} className={styles.managerItemRow}>
                  <div>
                    <div className={styles.managerName}>{mgr.name}</div>
                    <div className={styles.managerMeta}>UID: {mgr.uid}</div>
                  </div>
                  <div className={styles.managerMeta}>{mgr.phone}</div>
                </div>
              ))
            ) : (
              <div className={styles.managerItemRow}>
                <span className={styles.managerMeta}>
                  Managed by assigned Mess Manager ({managerId})
                </span>
              </div>
            )}
          </div>

          <div className={styles.noticeBanner}>
            <strong>How Admin QR Upload Syncs:</strong> Whenever the Mess Administrator uploads or
            replaces the QR image for <strong>{activeHall.name}</strong> in{" "}
            <em>Admin Portal &rarr; Dining Halls</em>, this page automatically updates and lets
            you download a high-resolution PNG copy ready for entrance display.
          </div>
        </section>
      </div>
    </div>
  );
}
