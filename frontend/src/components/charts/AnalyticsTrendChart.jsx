"use client";

import React, { useState } from "react";
import { formatNumber } from "../../lib/utils";
import { Card } from "../ui/Card";
import { AlertCircle } from "lucide-react";

function formatChartDate(val) {
  if (!val) return "";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [year, month, day] = val.split("-").map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return String(val);
  }
}

/**
 * Clean SaaS Analytics Trend Chart (SVG-based)
 * Supports user registrations, clicks, and generic time-series data.
 */
export function AnalyticsTrendChart({
  title,
  description,
  data = [],
  valueKey = "count",
  valueLabel = "items",
  color = "#3D52A0",
  gradientStopColor = "#7091E6",
  gradientId = "chartGradient",
  loading = false,
  error = null,
  emptyMessage = "No activity recorded in this period.",
  className = "",
}) {
  const [hoveredPoint, setHoveredPoint] = useState(null);

  // Compute total for badge
  const totalValue = data.reduce((acc, d) => acc + (Number(d[valueKey]) || 0), 0);

  const width = 800;
  const height = 240;
  const padding = { top: 25, right: 30, bottom: 40, left: 45 };

  const graphWidth = width - padding.left - padding.right;
  const graphHeight = height - padding.top - padding.bottom;

  const values = data.map((d) => Number(d[valueKey]) || 0);
  const maxValue = Math.max(...values, 5);

  const points = data.map((d, i) => {
    const val = Number(d[valueKey]) || 0;
    const x = padding.left + (i / Math.max(data.length - 1, 1)) * graphWidth;
    const y = padding.top + graphHeight - (val / maxValue) * graphHeight;
    return { x, y, date: d.date, value: val };
  });

  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
  }, "");

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x},${padding.top + graphHeight} L ${points[0].x},${padding.top + graphHeight} Z`
    : "";

  // 4 Y-axis ticks
  const yTicks = [
    0,
    Math.round(maxValue * 0.33),
    Math.round(maxValue * 0.66),
    maxValue,
  ];

  return (
    <Card className={`border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-5 flex flex-col justify-between ${className}`}>
      {/* Chart Header */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white">
            {title}
          </h3>
          {description && (
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              {description}
            </p>
          )}
        </div>
        {!loading && !error && (
          <div className="shrink-0 px-2.5 py-1 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA] border border-[#ADBBDA]/40 dark:border-[#3A3D4E]">
            {formatNumber(totalValue)} {valueLabel}
          </div>
        )}
      </div>

      {/* Chart Body */}
      <div className="relative w-full h-64 flex items-center justify-center">
        {loading ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
            <span className="text-xs font-medium text-[#8697C4] dark:text-gray-400">
              Loading chart data...
            </span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center text-center p-4 text-xs text-red-600 dark:text-rose-400">
            <AlertCircle className="w-5 h-5 mb-1.5 opacity-80" />
            <span>{error}</span>
          </div>
        ) : data.length === 0 ? (
          <div className="text-xs text-[#8697C4] dark:text-gray-400 text-center">
            {emptyMessage}
          </div>
        ) : (
          <div className="relative w-full h-full">
            {/* Tooltip */}
            {hoveredPoint && (
              <div
                className="absolute z-20 pointer-events-none transform -translate-x-1/2 -translate-y-full bg-[#1A1D2E] dark:bg-[#0f1117] text-white text-[11px] rounded-lg px-2.5 py-1.5 shadow-xl border border-[#3D52A0]/40 flex flex-col items-center transition-all duration-75"
                style={{
                  left: `${(hoveredPoint.x / width) * 100}%`,
                  top: `${(hoveredPoint.y / height) * 100 - 8}%`,
                }}
              >
                <span className="font-bold text-[#ADBBDA] text-[10px]">
                  {formatChartDate(hoveredPoint.date)}
                </span>
                <span className="font-semibold text-white">
                  {formatNumber(hoveredPoint.value)} {valueLabel}
                </span>
              </div>
            )}

            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full overflow-visible select-none"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={gradientStopColor} stopOpacity="0.32" />
                  <stop offset="85%" stopColor={gradientStopColor} stopOpacity="0.04" />
                  <stop offset="100%" stopColor={gradientStopColor} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {yTicks.map((tick, i) => {
                const y = padding.top + graphHeight - (tick / maxValue) * graphHeight;
                return (
                  <g key={i}>
                    <line
                      x1={padding.left}
                      y1={y}
                      x2={width - padding.right}
                      y2={y}
                      stroke="#ADBBDA"
                      strokeOpacity="0.25"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                    <text
                      x={padding.left - 8}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="#8697C4"
                      fontWeight="500"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Shaded Area */}
              <path d={areaD} fill={`url(#${gradientId})`} />

              {/* Trend Line */}
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Interactive Dots */}
              {points.map((pt, i) => {
                const isHovered = hoveredPoint?.date === pt.date;
                return (
                  <g
                    key={i}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPoint(pt)}
                    onMouseLeave={() => setHoveredPoint(null)}
                    onTouchStart={() => setHoveredPoint(pt)}
                  >
                    {/* Invisible larger hit area for easier interaction */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={12}
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 5.5 : 3}
                      fill="#FFFFFF"
                      stroke={color}
                      strokeWidth={isHovered ? 2.5 : 1.5}
                      className="transition-all duration-150"
                    />
                  </g>
                );
              })}

              {/* X-axis date labels */}
              {points.length > 0 && (
                <>
                  <text
                    x={points[0].x}
                    y={height - 10}
                    textAnchor="start"
                    fontSize="10"
                    fill="#8697C4"
                    fontWeight="500"
                  >
                    {formatChartDate(points[0].date)}
                  </text>
                  {points.length > 6 && (
                    <text
                      x={points[Math.floor(points.length / 2)].x}
                      y={height - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#8697C4"
                      fontWeight="500"
                    >
                      {formatChartDate(points[Math.floor(points.length / 2)].date)}
                    </text>
                  )}
                  {points.length > 1 && (
                    <text
                      x={points[points.length - 1].x}
                      y={height - 10}
                      textAnchor="end"
                      fontSize="10"
                      fill="#8697C4"
                      fontWeight="500"
                    >
                      {formatChartDate(points[points.length - 1].date)}
                    </text>
                  )}
                </>
              )}
            </svg>
          </div>
        )}
      </div>
    </Card>
  );
}
