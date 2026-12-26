"use client";

import React, { useState } from "react";
import { AlertCircle, CalendarDays, Clock, BarChart2 } from "lucide-react";
import { Card } from "../ui/Card";
import { formatNumber } from "../../lib/utils";

export function PeakClickActivityCard({
  data = null,
  loading = false,
  error = null,
}) {
  const [viewMode, setViewMode] = useState("weekday"); // "weekday" | "hour"
  const [activeIndex, setActiveIndex] = useState(null);

  const byWeekday = data?.byWeekday || [];
  const byHour = data?.byHour || [];
  const totalClicks = Number(data?.totalClicks || 0);
  const busiestWeekday = data?.busiestWeekday || null;
  const busiestHour = data?.busiestHour || null;

  const items = viewMode === "weekday" ? byWeekday : byHour;
  const maxClicks = Math.max(...items.map((item) => item.clicks || 0), 1);

  const activeItem = activeIndex !== null ? items[activeIndex] || null : null;

  return (
    <Card className="border border-[#ADBBDA]/50 dark:border-[#2A2D3E] p-5 sm:p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
            Peak Click Activity
          </h2>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
            Recorded click distribution by day of week and hour
            {data?.timezone ? ` (${data.timezone})` : ""}.
          </p>
        </div>

        {/* By weekday / By time toggle */}
        <div className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setViewMode("weekday");
              setActiveIndex(null);
            }}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              viewMode === "weekday"
                ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
            }`}
          >
            By weekday
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode("hour");
              setActiveIndex(null);
            }}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              viewMode === "hour"
                ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
            }`}
          >
            By time
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
          <span className="text-xs font-medium text-[#8697C4] dark:text-gray-400">
            Aggregating click schedule...
          </span>
        </div>
      ) : error ? (
        <div className="h-64 flex flex-col items-center justify-center text-center p-4 text-xs text-red-600 dark:text-rose-400">
          <AlertCircle className="w-5 h-5 mb-1.5 opacity-80" />
          <span>{error}</span>
        </div>
      ) : totalClicks === 0 ? (
        <div className="py-12 px-4 rounded-2xl border border-dashed border-[#ADBBDA]/60 dark:border-[#3A3D4E] bg-[#EDE8F5]/25 dark:bg-[#141722]/60 text-center flex flex-col items-center justify-center">
          <div className="w-11 h-11 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center mb-3">
            <BarChart2 className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
            Insufficient click history
          </p>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 max-w-sm mt-1">
            No clicks were recorded in this period for the selected filters. Busiest weekday and hourly insights appear once visitors click your links.
          </p>
        </div>
      ) : (
        <>
          {/* Busiest Weekday & Busiest Hour Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 mb-5">
            <div className="p-3 sm:p-3.5 rounded-xl bg-[#EDE8F5]/45 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block truncate">
                  Busiest Weekday
                </span>
                <p className="text-sm font-bold text-[#1A1D2E] dark:text-white truncate">
                  {busiestWeekday?.label || "—"}
                </p>
                <p className="text-[11px] text-[#3D52A0] dark:text-[#ADBBDA] font-semibold truncate">
                  {formatNumber(busiestWeekday?.clicks || 0)} clicks
                  {busiestWeekday?.tied ? " (tied)" : ""}
                </p>
              </div>
            </div>

            <div className="p-3 sm:p-3.5 rounded-xl bg-[#EDE8F5]/45 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block truncate">
                  Busiest Hour
                </span>
                <p className="text-sm font-bold text-[#1A1D2E] dark:text-white truncate">
                  {busiestHour?.label || "—"}
                </p>
                <p className="text-[11px] text-[#3D52A0] dark:text-[#ADBBDA] font-semibold truncate">
                  {formatNumber(busiestHour?.clicks || 0)} clicks
                  {busiestHour?.tied ? " (tied)" : ""}
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Detail Readout */}
          <div className="flex items-center justify-between text-xs mb-3 min-h-[20px]">
            <span className="text-[#8697C4] dark:text-gray-400 font-medium">
              {viewMode === "weekday"
                ? "Monday through Sunday click totals"
                : "24-hour distribution (hover or tap an hour)"}
            </span>
            {activeItem && (
              <span className="px-2.5 py-0.5 rounded-lg bg-[#1A1D2E] dark:bg-[#0f1117] text-white font-semibold tabular-nums">
                {viewMode === "weekday"
                  ? `${activeItem.label}: ${formatNumber(activeItem.clicks)} clicks`
                  : `${activeItem.rangeLabel}: ${formatNumber(activeItem.clicks)} clicks`}
              </span>
            )}
          </div>

          {/* Weekday Bar View vs 24-Hour Bar View */}
          {viewMode === "weekday" ? (
            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-52 pt-6 pb-2 px-1">
              {byWeekday.map((day, idx) => {
                const heightPct =
                  day.clicks === 0 ? 4 : Math.max(Math.round((day.clicks / maxClicks) * 100), 8);
                const isPeak = busiestWeekday?.isodows?.includes(day.isodow);
                const isHovered = activeIndex === idx;

                return (
                  <button
                    key={day.isodow}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onClick={() => setActiveIndex(idx)}
                    className="h-full flex flex-col items-center justify-end gap-1.5 group focus:outline-none"
                    title={`${day.label}: ${day.clicks} clicks`}
                  >
                    <span
                      className={`text-[11px] font-bold tabular-nums transition-colors ${
                        isPeak || isHovered
                          ? "text-[#3D52A0] dark:text-[#7091E6]"
                          : "text-[#8697C4] dark:text-gray-400"
                      }`}
                    >
                      {formatNumber(day.clicks)}
                    </span>

                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[46px] rounded-t-xl transition-all duration-300 ${
                          day.clicks === 0
                            ? "bg-[#EDE8F5] dark:bg-[#2A2D3E]"
                            : isPeak
                            ? "bg-[#3D52A0] dark:bg-[#4E67C0] shadow-sm"
                            : "bg-[#7091E6]/55 dark:bg-[#7091E6]/40 group-hover:bg-[#7091E6]"
                        } ${isHovered ? "ring-2 ring-[#7091E6] ring-offset-1 dark:ring-offset-[#1A1D2E]" : ""}`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>

                    <span
                      className={`text-[11px] font-semibold ${
                        isPeak
                          ? "text-[#3D52A0] dark:text-white font-bold"
                          : "text-[#64748B] dark:text-gray-400"
                      }`}
                    >
                      {day.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div>
              <div
                className="grid gap-1 items-end h-52 pt-6 pb-2"
                style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
              >
                {byHour.map((slot, idx) => {
                  const heightPct =
                    slot.clicks === 0
                      ? 4
                      : Math.max(Math.round((slot.clicks / maxClicks) * 100), 8);
                  const isPeak = busiestHour?.hours?.includes(slot.hour);
                  const isHovered = activeIndex === idx;

                  return (
                    <button
                      key={slot.hour}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onClick={() => setActiveIndex(idx)}
                      className="h-full flex flex-col items-center justify-end gap-1 group focus:outline-none"
                      title={`${slot.rangeLabel}: ${slot.clicks} clicks`}
                      aria-label={`${slot.rangeLabel}: ${slot.clicks} clicks`}
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className={`w-full rounded-t-md transition-all duration-200 ${
                            slot.clicks === 0
                              ? "bg-[#EDE8F5] dark:bg-[#2A2D3E]"
                              : isPeak
                              ? "bg-[#3D52A0] dark:bg-[#4E67C0]"
                              : "bg-[#7091E6]/60 dark:bg-[#7091E6]/45 group-hover:bg-[#3D52A0] dark:group-hover:bg-[#7091E6]"
                          } ${isHovered ? "ring-2 ring-[#7091E6]" : ""}`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Clean 24h axis landmarks */}
              <div className="flex items-center justify-between text-[10px] font-medium text-[#8697C4] dark:text-gray-400 pt-1 border-t border-[#EDE8F5] dark:border-[#2A2D3E]">
                <span>12 AM</span>
                <span>6 AM</span>
                <span>12 PM</span>
                <span>6 PM</span>
                <span>11 PM</span>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
