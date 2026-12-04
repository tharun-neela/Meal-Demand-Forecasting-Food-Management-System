"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import styles from "./wasteManagement.module.css";
import { getApiBaseUrl } from "../../student/menu/menuSyncHelper";
import { useRealtimeSync } from "@/lib/realtimeSync";

interface AdminWasteDailyPoint {
  date: string;
  label: string;
  wasteKg: number;
  plateWasteKg: number;
  kitchenSurplusKg: number;
  manualWasteKg: number;
}

interface AdminHallWasteSummary {
  hallId: string;
  name: string;
  registered: number;
  dailyKg: number;
  avgDailyKg: number;
  monthlyKg: number;
  monthToDateKg: number;
  yearlyKg: number;
  plateWasteKg: number;
  kitchenSurplusKg: number;
  manualWasteKg: number;
  daysTracked: number;
}

interface AdminWasteOverviewResponse {
  latestDate: string;
  currentMonth: string;
  currentYear: string;
  totalsAcrossAllHalls: {
    dailyKg: number;
    avgDailyKg: number;
    monthlyKg: number;
    monthToDateKg: number;
    yearlyKg: number;
    plateWasteKg: number;
    kitchenSurplusKg: number;
    manualWasteKg: number;
  };
  halls: AdminHallWasteSummary[];
  dailySeriesByHall: Record<string, AdminWasteDailyPoint[]>;
  dailySeriesAll: AdminWasteDailyPoint[];
}

type DayRange = 14 | 30 | 90;

interface CustomTooltipPayloadItem {
  payload: AdminWasteDailyPoint;
}

function WasteChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div
      style={{
        backgroundColor: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "0.75rem 0.95rem",
        boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.12)",
        minWidth: "185px",
      }}
    >
      <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#64748b", marginBottom: "0.35rem" }}>
        {pt.date} ({pt.label})
      </div>
      <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#f36f21", marginBottom: "0.4rem" }}>
        {pt.wasteKg.toFixed(1)} kg wasted
      </div>
      <div style={{ fontSize: "0.76rem", color: "#475569", display: "flex", flexDirection: "column", gap: "0.15rem" }}>
        <span>Plate Waste: <strong>{pt.plateWasteKg.toFixed(1)} kg</strong></span>
        <span>Kitchen Surplus: <strong>{pt.kitchenSurplusKg.toFixed(1)} kg</strong></span>
        {pt.manualWasteKg > 0 && (
          <span>Manual Log: <strong>{pt.manualWasteKg.toFixed(1)} kg</strong></span>
        )}
      </div>
    </div>
  );
}

function formatKg(val: number): string {
  return val.toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

export default function AdminWasteManagementPage() {
  const [overview, setOverview] = useState<AdminWasteOverviewResponse | null>(null);
  const [selectedMessId, setSelectedMessId] = useState<string>("bh-01");
  const [dayRange, setDayRange] = useState<DayRange>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWasteOverview = useCallback(async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/waste/admin-overview`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.message || "Failed to fetch waste overview");
      }
      const data = json.data as AdminWasteOverviewResponse;
      setOverview(data);
      setSelectedMessId((prev) => {
        if (prev === "ALL") return "ALL";
        const exists = data.halls.some((h) => h.hallId === prev);
        return exists ? prev : data.halls[0]?.hallId || "ALL";
      });
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to backend API for waste overview."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (active) {
        await loadWasteOverview();
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWasteOverview]);

  useRealtimeSync(["waste", "forecasts"], () => {
    void loadWasteOverview();
  });

  const activeSeries = useMemo(() => {
    if (!overview) return [];
    const base =
      selectedMessId === "ALL"
        ? overview.dailySeriesAll
        : overview.dailySeriesByHall[selectedMessId] || [];
    return base.slice(-dayRange);
  }, [overview, selectedMessId, dayRange]);

  const selectedHallInfo = useMemo(() => {
    if (!overview) return null;
    if (selectedMessId === "ALL") {
      return {
        hallId: "ALL",
        name: "All Dining Halls",
        dailyKg: overview.totalsAcrossAllHalls.dailyKg,
        avgDailyKg: overview.totalsAcrossAllHalls.avgDailyKg,
        monthlyKg: overview.totalsAcrossAllHalls.monthlyKg,
        yearlyKg: overview.totalsAcrossAllHalls.yearlyKg,
      };
    }
    return overview.halls.find((h) => h.hallId === selectedMessId) || null;
  }, [overview, selectedMessId]);

  const peakPoint = useMemo(() => {
    if (activeSeries.length === 0) return null;
    return activeSeries.reduce((max, cur) => (cur.wasteKg > max.wasteKg ? cur : max), activeSeries[0]);
  }, [activeSeries]);

  const totalYearlyAll = overview?.totalsAcrossAllHalls.yearlyKg || 0;

  return (
    <div className={styles.wasteContainer}>
      {error && <div className={styles.errorBanner}>{error}</div>}

      {/* Requirement 2: Daily, Monthly & Yearly Wastage Across All Dining Halls */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <div className={`${styles.kpiIconBox} ${styles.kpiIconOrange}`}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2v4" />
                <path d="m16.2 7.8 2.9-2.9" />
                <path d="M18 12h4" />
                <path d="m16.2 16.2 2.9 2.9" />
                <path d="M12 18v4" />
                <path d="m4.9 19.1 2.9-2.9" />
                <path d="M2 12h4" />
                <path d="m4.9 4.9 2.9 2.9" />
              </svg>
            </div>
            <span className={styles.kpiPeriodBadge}>
              {overview ? `Latest: ${overview.latestDate}` : "Today"}
            </span>
          </div>
          <div>
            <div className={styles.kpiValue}>
              {overview ? formatKg(overview.totalsAcrossAllHalls.dailyKg) : "—"}
              <span className={styles.kpiUnit}>kg</span>
            </div>
            <div className={styles.kpiLabel}>Daily Food Wastage (All Halls)</div>
            <div className={styles.kpiSub}>
              {overview
                ? `Avg ${formatKg(overview.totalsAcrossAllHalls.avgDailyKg)} kg/day across ${overview.halls.length} dining halls`
                : "Loading daily food wastage..."}
            </div>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <div className={`${styles.kpiIconBox} ${styles.kpiIconBlue}`}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <span className={styles.kpiPeriodBadge}>Last 30 Days</span>
          </div>
          <div>
            <div className={styles.kpiValue}>
              {overview ? formatKg(overview.totalsAcrossAllHalls.monthlyKg) : "—"}
              <span className={styles.kpiUnit}>kg</span>
            </div>
            <div className={styles.kpiLabel}>Monthly Food Wastage (All Halls)</div>
            <div className={styles.kpiSub}>
              {overview
                ? `${overview.currentMonth} MTD: ${formatKg(overview.totalsAcrossAllHalls.monthToDateKg)} kg combined`
                : "Loading 30-day food wastage..."}
            </div>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <div className={`${styles.kpiIconBox} ${styles.kpiIconEmerald}`}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="20" x2="12" y2="10" />
                <line x1="18" y1="20" x2="18" y2="4" />
                <line x1="6" y1="20" x2="6" y2="16" />
              </svg>
            </div>
            <span className={styles.kpiPeriodBadge}>
              {overview ? `Year ${overview.currentYear}` : "Yearly"}
            </span>
          </div>
          <div>
            <div className={styles.kpiValue}>
              {overview ? formatKg(overview.totalsAcrossAllHalls.yearlyKg) : "—"}
              <span className={styles.kpiUnit}>kg</span>
            </div>
            <div className={styles.kpiLabel}>Yearly Food Wastage (All Halls)</div>
            <div className={styles.kpiSub}>
              {overview
                ? `Plate: ${formatKg(overview.totalsAcrossAllHalls.plateWasteKg)} kg • Surplus: ${formatKg(overview.totalsAcrossAllHalls.kitchenSurplusKg)} kg`
                : "Loading annual totals..."}
            </div>
          </div>
        </div>
      </div>

      {/* Requirement 1: Selectable Daily Food Wastage Trend Graph (Day vs Food in kgs) */}
      <section className={styles.panelCard} aria-label="Daily Food Wastage Trend">
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>
              Daily Food Wastage Trend — {selectedHallInfo?.name || "Dining Hall"}
            </h2>
            <p className={styles.panelSubtitle}>
              Day vs Food Wastage (kg) on a daily basis across selected mess
            </p>
          </div>

          <div className={styles.controlsRow}>
            <select
              aria-label="Select Mess Dining Hall"
              value={selectedMessId}
              onChange={(e) => setSelectedMessId(e.target.value)}
              className={styles.messSelect}
            >
              {(overview?.halls || []).map((h) => (
                <option key={h.hallId} value={h.hallId}>
                  {h.name}
                </option>
              ))}
              <option value="ALL">All Dining Halls Combined</option>
            </select>

            <div className={styles.rangeTabs}>
              {([14, 30, 90] as DayRange[]).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDayRange(days)}
                  className={`${styles.rangeBtn} ${dayRange === days ? styles.rangeBtnActive : ""}`}
                >
                  {days} Days
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Mess Switch Pills */}
        {overview && (
          <div className={styles.messPillsRow}>
            {overview.halls.map((h) => (
              <button
                key={h.hallId}
                type="button"
                onClick={() => setSelectedMessId(h.hallId)}
                className={`${styles.messPill} ${selectedMessId === h.hallId ? styles.messPillActive : ""}`}
              >
                {h.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedMessId("ALL")}
              className={`${styles.messPill} ${selectedMessId === "ALL" ? styles.messPillActive : ""}`}
            >
              All Halls
            </button>
          </div>
        )}

        {/* Selected Mess Summary Chips */}
        {selectedHallInfo && (
          <div className={styles.statsStrip}>
            <div className={styles.statChip}>
              <span className={styles.statChipLabel}>Daily Wastage (Latest)</span>
              <span className={styles.statChipValue}>{formatKg(selectedHallInfo.dailyKg)} kg</span>
            </div>
            <div className={styles.statChip}>
              <span className={styles.statChipLabel}>Daily Average</span>
              <span className={styles.statChipValue}>{formatKg(selectedHallInfo.avgDailyKg)} kg/day</span>
            </div>
            <div className={styles.statChip}>
              <span className={styles.statChipLabel}>Monthly Wastage (30D)</span>
              <span className={styles.statChipValue}>{formatKg(selectedHallInfo.monthlyKg)} kg</span>
            </div>
            <div className={styles.statChip}>
              <span className={styles.statChipLabel}>
                Peak in Last {dayRange}D
              </span>
              <span className={styles.statChipValue}>
                {peakPoint ? `${formatKg(peakPoint.wasteKg)} kg (${peakPoint.label})` : "—"}
              </span>
            </div>
          </div>
        )}

        {/* Simple & Modern Area Trend Chart */}
        {loading ? (
          <div className={styles.emptyBanner}>Loading food wastage trend data...</div>
        ) : activeSeries.length === 0 ? (
          <div className={styles.emptyBanner}>No waste logs available for this dining hall yet.</div>
        ) : (
          <div className={styles.chartBox}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activeSeries} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="wasteTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f36f21" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#f36f21" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={{ stroke: "#e2e8f0" }}
                  minTickGap={18}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${v} kg`}
                  width={68}
                />
                <Tooltip content={<WasteChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="wasteKg"
                  name="Food Wastage (kg)"
                  stroke="#f36f21"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#wasteTrendFill)"
                  activeDot={{ r: 5, fill: "#f36f21", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Requirement 2: All Dining Halls Daily, Monthly & Yearly Breakdown Table */}
      <section className={styles.panelCard} aria-label="Wastage Breakdown Across All Dining Halls">
        <div className={styles.panelHeader}>
          <div>
            <h2 className={styles.panelTitle}>Wastage Breakdown Across All Dining Halls</h2>
            <p className={styles.panelSubtitle}>
              Daily, Monthly (30-Day), and Yearly cumulative food wastage across every mess hall — click any row to inspect its daily graph
            </p>
          </div>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.hallTable}>
            <thead>
              <tr>
                <th>Dining Hall</th>
                <th>Daily Wastage</th>
                <th>Avg / Day</th>
                <th>Monthly Wastage (30D)</th>
                <th>Yearly Wastage ({overview?.currentYear || "YTD"})</th>
                <th>Yearly Share</th>
                <th>Trend</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.halls || []).map((hall) => {
                const sharePct =
                  totalYearlyAll > 0 ? Math.round((hall.yearlyKg / totalYearlyAll) * 100) : 0;
                const isSelected = selectedMessId === hall.hallId;
                return (
                  <tr
                    key={hall.hallId}
                    onClick={() => setSelectedMessId(hall.hallId)}
                    className={`${styles.hallRowClickable} ${isSelected ? styles.hallRowSelected : ""}`}
                  >
                    <td>
                      <div style={{ fontWeight: 700, color: "#0f172a" }}>{hall.name}</div>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                        {hall.hallId.toUpperCase()} • {hall.registered.toLocaleString("en-IN")} students
                      </div>
                    </td>
                    <td>
                      <strong>{formatKg(hall.dailyKg)} kg</strong>
                    </td>
                    <td>{formatKg(hall.avgDailyKg)} kg/day</td>
                    <td>
                      <strong>{formatKg(hall.monthlyKg)} kg</strong>
                      <div style={{ fontSize: "0.73rem", color: "#64748b" }}>
                        MTD: {formatKg(hall.monthToDateKg)} kg
                      </div>
                    </td>
                    <td>
                      <strong style={{ color: "#ea580c" }}>{formatKg(hall.yearlyKg)} kg</strong>
                    </td>
                    <td>
                      <div className={styles.shareTrack}>
                        <div className={styles.shareFill} style={{ width: `${sharePct}%` }} />
                      </div>
                      <span style={{ fontSize: "0.8rem", fontWeight: 650, color: "#475569" }}>
                        {sharePct}%
                      </span>
                    </td>
                    <td>
                      <span className={styles.viewTrendTag}>
                        {isSelected ? "Active Graph" : "View Graph"}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {overview && (
                <tr className={styles.totalRow}>
                  <td>All Dining Halls Total ({overview.halls.length})</td>
                  <td>{formatKg(overview.totalsAcrossAllHalls.dailyKg)} kg</td>
                  <td>{formatKg(overview.totalsAcrossAllHalls.avgDailyKg)} kg/day</td>
                  <td>{formatKg(overview.totalsAcrossAllHalls.monthlyKg)} kg</td>
                  <td>{formatKg(overview.totalsAcrossAllHalls.yearlyKg)} kg</td>
                  <td>100%</td>
                  <td>
                    <span className={styles.viewTrendTag} onClick={() => setSelectedMessId("ALL")}>
                      View All
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
