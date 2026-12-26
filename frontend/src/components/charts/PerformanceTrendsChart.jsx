"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card } from "../ui/Card";
import { formatNumber } from "../../lib/utils";

function formatShortDate(dateStr, includeWeekday = false) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    timeZone: "UTC",
    ...(includeWeekday ? { weekday: "short" } : {}),
    month: "short",
    day: "numeric",
  });
}

function buildNiceTicks(maxVal) {
  if (maxVal <= 4) {
    return [0, 1, 2, 3, 4];
  }
  const step = Math.ceil(maxVal / 4);
  return [0, step, step * 2, step * 3, step * 4];
}

export function PerformanceTrendsChart({
  data = null,
  comparePrevious = true,
  onToggleCompare,
  loading = false,
  error = null,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const series = data?.series || [];
  const currentTotal = Number(data?.currentTotal || 0);
  const previousTotal = Number(data?.previousTotal || 0);
  const changeType = data?.changeType || "no_change";
  const percentageChange = data?.percentageChange;
  const days = Number(data?.days || 30);

  const width = 820;
  const height = 250;
  const padding = { top: 22, right: 24, bottom: 38, left: 42 };
  const graphWidth = width - padding.left - padding.right;
  const graphHeight = height - padding.top - padding.bottom;

  const { maxY, yTicks, currentPoints, previousPoints, xLabelIndices } = useMemo(() => {
    const rawMax = Math.max(
      ...series.map((pt) =>
        comparePrevious
          ? Math.max(pt.currentClicks || 0, pt.previousClicks || 0)
          : pt.currentClicks || 0
      ),
      0
    );
    const ticks = buildNiceTicks(rawMax);
    const topTick = ticks[ticks.length - 1] || 4;

    const toCoord = (val, i) => {
      const x =
        series.length <= 1
          ? padding.left + graphWidth / 2
          : padding.left + (i / (series.length - 1)) * graphWidth;
      const y = padding.top + graphHeight - ((val || 0) / topTick) * graphHeight;
      return { x, y };
    };

    const currPts = series.map((pt, i) => ({
      ...pt,
      ...toCoord(pt.currentClicks, i),
    }));

    const prevPts = series.map((pt, i) => ({
      ...pt,
      ...toCoord(pt.previousClicks, i),
    }));

    // Choose clean X-axis tick indices
    const indices = [];
    if (series.length > 0) {
      if (series.length <= 7) {
        for (let i = 0; i < series.length; i++) indices.push(i);
      } else {
        const targetLabels = 6;
        const step = (series.length - 1) / (targetLabels - 1);
        for (let k = 0; k < targetLabels; k++) {
          const idx = Math.round(k * step);
          if (!indices.includes(idx)) indices.push(idx);
        }
      }
    }

    return {
      maxY: topTick,
      yTicks: ticks,
      currentPoints: currPts,
      previousPoints: prevPts,
      xLabelIndices: indices,
    };
  }, [series, comparePrevious, graphWidth, graphHeight, padding.left, padding.top]);

  const currentPath = currentPoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x},${pt.y}`)
    .join(" ");

  const currentArea =
    currentPoints.length > 0
      ? `${currentPath} L ${currentPoints[currentPoints.length - 1].x},${
          padding.top + graphHeight
        } L ${currentPoints[0].x},${padding.top + graphHeight} Z`
      : "";

  const previousPath =
    comparePrevious && previousPoints.length > 0
      ? previousPoints
          .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x},${pt.y}`)
          .join(" ")
      : "";

  const hoveredItem = hoveredIdx !== null ? currentPoints[hoveredIdx] : null;
  const hoveredPrev =
    hoveredIdx !== null && comparePrevious ? previousPoints[hoveredIdx] : null;

  const currentRangeLabel = data?.range?.currentStart
    ? `${formatShortDate(data.range.currentStart)} – ${formatShortDate(data.range.currentEnd)}`
    : `Last ${days} days`;
  const previousRangeLabel = data?.range?.previousStart
    ? `${formatShortDate(data.range.previousStart)} – ${formatShortDate(data.range.previousEnd)}`
    : `Preceding ${days} days`;

  const renderChangeBadge = () => {
    if (changeType === "new_activity") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#7091E6]/15 text-[#3D52A0] border border-[#7091E6]/35 dark:bg-[#3D52A0]/30 dark:text-[#ADBBDA]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>New activity</span>
        </span>
      );
    }
    if (changeType === "increase") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60">
          <TrendingUp className="w-3.5 h-3.5" />
          <span>+{percentageChange}%</span>
        </span>
      );
    }
    if (changeType === "decrease") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60">
          <TrendingDown className="w-3.5 h-3.5" />
          <span>{percentageChange}%</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-700 border border-gray-200 dark:bg-gray-800/60 dark:text-gray-300 dark:border-gray-700">
        <Minus className="w-3.5 h-3.5" />
        <span>No change</span>
      </span>
    );
  };

  // Tooltip horizontal clamping so edge points stay inside card bounds
  const tooltipAlignClass =
    hoveredIdx !== null && series.length > 2
      ? hoveredIdx / (series.length - 1) < 0.16
        ? "translate-x-0"
        : hoveredIdx / (series.length - 1) > 0.84
        ? "-translate-x-full"
        : "-translate-x-1/2"
      : "-translate-x-1/2";

  return (
    <Card className="border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
            Performance Trends
          </h2>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
            {comparePrevious
              ? `Daily clicks: ${currentRangeLabel} vs. ${previousRangeLabel}`
              : `Daily clicks recorded from ${currentRangeLabel}`}
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/70 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold text-[#1A1D2E] dark:text-gray-200 cursor-pointer select-none hover:border-[#7091E6] transition-colors self-start sm:self-auto">
          <input
            type="checkbox"
            checked={comparePrevious}
            onChange={(e) => onToggleCompare(e.target.checked)}
            className="w-4 h-4 rounded border-[#ADBBDA] text-[#3D52A0] focus:ring-[#7091E6] accent-[#3D52A0] cursor-pointer"
          />
          <span>Compare with previous period</span>
        </label>
      </div>

      {/* Totals & Percentage Change Strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3.5 mb-5">
        <div className="p-2.5 sm:p-3.5 rounded-xl bg-[#EDE8F5]/45 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block truncate">
            Current Period
          </span>
          <p className="text-lg sm:text-2xl font-extrabold text-[#1A1D2E] dark:text-white mt-0.5 tabular-nums">
            {loading ? "—" : formatNumber(currentTotal)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#8697C4] dark:text-gray-400 mt-0.5 truncate">
            {currentRangeLabel}
          </p>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-xl bg-[#EDE8F5]/45 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block truncate">
            Previous Period
          </span>
          <p className="text-lg sm:text-2xl font-extrabold text-[#1A1D2E] dark:text-white mt-0.5 tabular-nums">
            {loading ? "—" : formatNumber(previousTotal)}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#8697C4] dark:text-gray-400 mt-0.5 truncate">
            {previousRangeLabel}
          </p>
        </div>

        <div className="p-2.5 sm:p-3.5 rounded-xl bg-[#EDE8F5]/45 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] flex flex-col justify-between min-w-0">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block truncate">
            Period Change
          </span>
          <div className="mt-1.5">{loading ? "—" : renderChangeBadge()}</div>
          <p className="text-[10px] sm:text-[11px] text-[#8697C4] dark:text-gray-400 mt-1 truncate">
            {loading
              ? "Calculating comparison..."
              : changeType === "new_activity"
              ? "No clicks in preceding period"
              : changeType === "no_change" && currentTotal === 0
              ? "0 clicks in both periods"
              : `Compared with preceding ${days} days`}
          </p>
        </div>
      </div>

      {/* Chart Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-2 font-semibold text-[#1A1D2E] dark:text-gray-200">
            <span className="w-4 h-0.5 rounded-full bg-[#3D52A0] dark:bg-[#7091E6]" />
            <span>Current period</span>
          </span>

          {comparePrevious && (
            <span className="inline-flex items-center gap-2 font-medium text-[#64748B] dark:text-gray-400">
              <span className="w-4 border-t-2 border-dashed border-[#94A3B8]" />
              <span>Previous period</span>
            </span>
          )}
        </div>

        {data?.timezone && (
          <span className="text-[11px] text-[#8697C4] dark:text-gray-400">
            Timezone: {data.timezone}
          </span>
        )}
      </div>

      {/* Chart Area */}
      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
          <span className="text-xs font-medium text-[#8697C4] dark:text-gray-400">
            Loading trend comparison...
          </span>
        </div>
      ) : error ? (
        <div className="h-64 flex flex-col items-center justify-center text-center p-4 text-xs text-red-600 dark:text-rose-400">
          <AlertCircle className="w-5 h-5 mb-1.5 opacity-80" />
          <span>{error}</span>
        </div>
      ) : series.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-xs text-[#8697C4] dark:text-gray-400">
          No trend data available for the selected filters.
        </div>
      ) : (
        <div className="relative w-full">
          {/* Interactive Hover Tooltip */}
          {hoveredItem && (
            <div
              className={`absolute z-20 pointer-events-none transform ${tooltipAlignClass} -translate-y-full bg-[#1A1D2E] dark:bg-[#0f1117] text-white text-[11px] rounded-xl px-3 py-2 shadow-xl border border-[#3D52A0]/40 min-w-[168px]`}
              style={{
                left: `${(hoveredItem.x / width) * 100}%`,
                top: `${Math.max((hoveredItem.y / height) * 100 - 4, 8)}%`,
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#ADBBDA]">
                  <span className="w-2 h-2 rounded-full bg-[#7091E6]" />
                  <span>{formatShortDate(hoveredItem.currentDate, true)}</span>
                </span>
                <span className="font-bold text-white tabular-nums">
                  {formatNumber(hoveredItem.currentClicks)}
                </span>
              </div>

              {comparePrevious && hoveredPrev && (
                <div className="flex items-center justify-between gap-3 mt-1 pt-1 border-t border-white/10">
                  <span className="inline-flex items-center gap-1.5 text-gray-400">
                    <span className="w-2 h-0.5 bg-[#94A3B8]" />
                    <span>{formatShortDate(hoveredPrev.previousDate, true)}</span>
                  </span>
                  <span className="font-semibold text-gray-200 tabular-nums">
                    {formatNumber(hoveredPrev.previousClicks)}
                  </span>
                </div>
              )}
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id="trendsCurrentArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7091E6" stopOpacity="0.28" />
                <stop offset="85%" stopColor="#7091E6" stopOpacity="0.03" />
                <stop offset="100%" stopColor="#EDE8F5" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Horizontal Y gridlines */}
            {yTicks.map((tick, i) => {
              const y = padding.top + graphHeight - (tick / maxY) * graphHeight;
              return (
                <g key={i}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={width - padding.right}
                    y2={y}
                    stroke="#ADBBDA"
                    strokeOpacity="0.35"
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
                    {formatNumber(tick)}
                  </text>
                </g>
              );
            })}

            {/* Current Period Area & Line */}
            {currentArea && <path d={currentArea} fill="url(#trendsCurrentArea)" />}

            {/* Previous Period Dashed Line (only when comparison enabled) */}
            {comparePrevious && previousPath && (
              <path
                d={previousPath}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2"
                strokeDasharray="6 4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Current Period Primary Line */}
            {currentPath && (
              <path
                d={currentPath}
                fill="none"
                stroke="#3D52A0"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Active hover guide line */}
            {hoveredItem && (
              <line
                x1={hoveredItem.x}
                y1={padding.top}
                x2={hoveredItem.x}
                y2={padding.top + graphHeight}
                stroke="#7091E6"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
                strokeWidth="1.25"
              />
            )}

            {/* Dots (visible sparsely or on hover for readability on 30d/90d) */}
            {currentPoints.map((pt, i) => {
              const isHovered = hoveredIdx === i;
              const showDot = series.length <= 14 || isHovered;
              if (!showDot) return null;
              return (
                <g key={`dot-${i}`}>
                  {comparePrevious && hoveredPrev && isHovered && (
                    <circle
                      cx={hoveredPrev.x}
                      cy={hoveredPrev.y}
                      r={4.5}
                      fill="#FFFFFF"
                      stroke="#94A3B8"
                      strokeWidth={2.5}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 5.5 : 3.2}
                    fill="#FFFFFF"
                    stroke="#3D52A0"
                    strokeWidth={isHovered ? 3 : 2}
                  />
                </g>
              );
            })}

            {/* Full-column hover/tap hit targets */}
            {currentPoints.map((pt, i) => {
              const colWidth =
                series.length <= 1 ? graphWidth : graphWidth / (series.length - 1);
              return (
                <rect
                  key={`hit-${i}`}
                  x={pt.x - colWidth / 2}
                  y={padding.top}
                  width={Math.max(colWidth, 6)}
                  height={graphHeight}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onClick={() => setHoveredIdx(i)}
                />
              );
            })}

            {/* X-axis aligned labels */}
            {xLabelIndices.map((idx, pos) => {
              const pt = currentPoints[idx];
              if (!pt) return null;
              const anchor =
                pos === 0
                  ? "start"
                  : pos === xLabelIndices.length - 1
                  ? "end"
                  : "middle";
              return (
                <text
                  key={`xlabel-${idx}`}
                  x={pt.x}
                  y={height - 10}
                  textAnchor={anchor}
                  fontSize="10"
                  fill="#8697C4"
                  fontWeight="500"
                >
                  {formatShortDate(pt.currentDate, series.length <= 7)}
                </text>
              );
            })}
          </svg>

          {currentTotal === 0 && (!comparePrevious || previousTotal === 0) && (
            <p className="text-center text-[11px] text-[#8697C4] dark:text-gray-400 mt-1">
              No clicks recorded in this period for the selected filters.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
