"use client";

import React, { memo, useRef, useState, useCallback } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import styles from "./analytics.module.css";

export interface MonthlyMealRecord {
  month: string;
  fullName: string;
  breakfast: number;
  lunch: number;
  snacks: number;
  dinner: number;
}

interface MealAnalyticsChartProps {
  data: MonthlyMealRecord[];
  selectedFilter: string;
}

const MealAnalyticsChart = memo(function MealAnalyticsChart({
  data,
  selectedFilter,
}: MealAnalyticsChartProps) {
  const chartWrapperRef = useRef<HTMLDivElement>(null);
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);
  const [hoveredSingleBar, setHoveredSingleBar] = useState<{
    meal: string;
    value: number;
    month: string;
    x: number;
    y: number;
  } | null>(null);

  const handleBarHover = useCallback(
    (
      meal: string,
      value: number,
      month: string,
      monthIndex: number,
      e: React.MouseEvent<SVGElement>
    ) => {
      setHoveredMonthIndex(monthIndex);
      if (!chartWrapperRef.current) return;
      const containerRect = chartWrapperRef.current.getBoundingClientRect();
      const barRect = e.currentTarget.getBoundingClientRect();

      const x = barRect.left - containerRect.left + barRect.width / 2;
      const y = barRect.top - containerRect.top;

      setHoveredSingleBar({
        meal,
        value,
        month,
        x,
        y,
      });
    },
    []
  );

  const handleBarLeave = useCallback(() => {
    setHoveredSingleBar(null);
  }, []);

  return (
    <div
      className={styles.chartWrapper}
      ref={chartWrapperRef}
      onMouseLeave={() => {
        setHoveredMonthIndex(null);
        setHoveredSingleBar(null);
      }}
    >
      <ResponsiveContainer width="100%" height={295}>
        <BarChart
          data={data}
          margin={{ top: 20, right: 8, left: -20, bottom: 0 }}
          barGap={2}
          barCategoryGap="26%"
          onMouseMove={(state: any) => {
            if (state && typeof state.activeTooltipIndex === "number") {
              setHoveredMonthIndex(state.activeTooltipIndex);
            }
          }}
          onMouseLeave={() => {
            setHoveredMonthIndex(null);
            setHoveredSingleBar(null);
          }}
        >
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#64748b", fontSize: 12, fontWeight: 500 }}
            dy={6}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#94a3b8", fontSize: 12, fontWeight: 500 }}
            domain={[0, 40]}
            ticks={[0, 10, 20, 30, 40]}
            dx={-4}
          />
          <Tooltip cursor={false} content={() => null} />
          {(selectedFilter === "all" || selectedFilter === "Breakfast") && (
            <Bar
              dataKey="breakfast"
              name="Breakfast"
              fill="#2563eb"
              radius={[3.5, 3.5, 0, 0]}
              maxBarSize={9.5}
            >
              {data.map((entry, index) => {
                const isGroupActive = hoveredMonthIndex === index;
                const opacity = isGroupActive ? 1 : 0.22;
                return (
                  <Cell
                    key={`cell-breakfast-${index}`}
                    fill="#2563eb"
                    opacity={opacity}
                    cursor="pointer"
                    style={{
                      transition: "opacity 0.2s ease, filter 0.15s ease",
                      filter:
                        hoveredSingleBar?.meal === "Breakfast" && isGroupActive
                          ? "brightness(1.15)"
                          : "none",
                    }}
                    onMouseEnter={(e: any) =>
                      handleBarHover("Breakfast", entry.breakfast, entry.month, index, e)
                    }
                    onMouseMove={(e: any) =>
                      handleBarHover("Breakfast", entry.breakfast, entry.month, index, e)
                    }
                    onMouseLeave={handleBarLeave}
                  />
                );
              })}
            </Bar>
          )}
          {(selectedFilter === "all" || selectedFilter === "Lunch") && (
            <Bar
              dataKey="lunch"
              name="Lunch"
              fill="#0f172a"
              radius={[3.5, 3.5, 0, 0]}
              maxBarSize={9.5}
            >
              {data.map((entry, index) => {
                const isGroupActive = hoveredMonthIndex === index;
                const opacity = isGroupActive ? 1 : 0.22;
                return (
                  <Cell
                    key={`cell-lunch-${index}`}
                    fill="#0f172a"
                    opacity={opacity}
                    cursor="pointer"
                    style={{
                      transition: "opacity 0.2s ease, filter 0.15s ease",
                      filter:
                        hoveredSingleBar?.meal === "Lunch" && isGroupActive
                          ? "brightness(1.2)"
                          : "none",
                    }}
                    onMouseEnter={(e: any) =>
                      handleBarHover("Lunch", entry.lunch, entry.month, index, e)
                    }
                    onMouseMove={(e: any) =>
                      handleBarHover("Lunch", entry.lunch, entry.month, index, e)
                    }
                    onMouseLeave={handleBarLeave}
                  />
                );
              })}
            </Bar>
          )}
          {(selectedFilter === "all" || selectedFilter === "Snacks") && (
            <Bar
              dataKey="snacks"
              name="Snacks"
              fill="#10b981"
              radius={[3.5, 3.5, 0, 0]}
              maxBarSize={9.5}
            >
              {data.map((entry, index) => {
                const isGroupActive = hoveredMonthIndex === index;
                const opacity = isGroupActive ? 1 : 0.22;
                return (
                  <Cell
                    key={`cell-snacks-${index}`}
                    fill="#10b981"
                    opacity={opacity}
                    cursor="pointer"
                    style={{
                      transition: "opacity 0.2s ease, filter 0.15s ease",
                      filter:
                        hoveredSingleBar?.meal === "Snacks" && isGroupActive
                          ? "brightness(1.15)"
                          : "none",
                    }}
                    onMouseEnter={(e: any) =>
                      handleBarHover("Snacks", entry.snacks, entry.month, index, e)
                    }
                    onMouseMove={(e: any) =>
                      handleBarHover("Snacks", entry.snacks, entry.month, index, e)
                    }
                    onMouseLeave={handleBarLeave}
                  />
                );
              })}
            </Bar>
          )}
          {(selectedFilter === "all" || selectedFilter === "Dinner") && (
            <Bar
              dataKey="dinner"
              name="Dinner"
              fill="#f36f21"
              radius={[3.5, 3.5, 0, 0]}
              maxBarSize={9.5}
            >
              {data.map((entry, index) => {
                const isGroupActive = hoveredMonthIndex === index;
                const opacity = isGroupActive ? 1 : 0.22;
                return (
                  <Cell
                    key={`cell-dinner-${index}`}
                    fill="#f36f21"
                    opacity={opacity}
                    cursor="pointer"
                    style={{
                      transition: "opacity 0.2s ease, filter 0.15s ease",
                      filter:
                        hoveredSingleBar?.meal === "Dinner" && isGroupActive
                          ? "brightness(1.15)"
                          : "none",
                    }}
                    onMouseEnter={(e: any) =>
                      handleBarHover("Dinner", entry.dinner, entry.month, index, e)
                    }
                    onMouseMove={(e: any) =>
                      handleBarHover("Dinner", entry.dinner, entry.month, index, e)
                    }
                    onMouseLeave={handleBarLeave}
                  />
                );
              })}
            </Bar>
          )}
        </BarChart>
      </ResponsiveContainer>

      {/* Minimalist Floating Single Bar Number Badge */}
      {hoveredSingleBar && (
        <div
          className={styles.singleBarTooltip}
          style={{
            left: `${hoveredSingleBar.x}px`,
            top: `${hoveredSingleBar.y - 7}px`,
          }}
        >
          <div className={styles.singleBarPill}>
            <span>{hoveredSingleBar.value}</span>
          </div>
          <div className={styles.singleBarCaret} />
        </div>
      )}
    </div>
  );
});

export default MealAnalyticsChart;
