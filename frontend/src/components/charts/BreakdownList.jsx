import React from "react";
import { formatNumber } from "../../lib/utils";

export function BreakdownList({ items = [], emptyMessage = "No data recorded yet." }) {
  if (!items || items.length === 0) {
    return (
      <div className="py-5 sm:py-8 px-1 text-center text-[11px] sm:text-xs leading-relaxed text-[#8697C4] dark:text-gray-400">
        {emptyMessage}
      </div>
    );
  }

  // Calculate highest click count for relative bar widths
  const maxClicks = Math.max(...items.map((i) => i.clicks || 0), 1);

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3.5 w-full min-w-0">
      {items.map((item, idx) => {
        const label = item.category || item.source || "Unknown";
        const countryCode =
          typeof item.countryCode === "string" &&
          /^[A-Z]{2}$/.test(item.countryCode)
            ? item.countryCode
            : null;
        const clicks = item.clicks || 0;
        const percentage =
          item.percentage !== undefined
            ? item.percentage
            : Math.round((clicks / maxClicks) * 100);

        return (
          <div key={idx} className="flex flex-col gap-1 sm:gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {countryCode && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] font-mono text-[9px] sm:text-[10px] font-bold tracking-wider shrink-0">
                    {countryCode}
                  </span>
                )}
                <span
                  title={label}
                  className="font-medium text-[#1A1D2E] dark:text-white truncate min-w-0"
                >
                  {label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 tabular-nums">
                {item.percentage !== undefined && (
                  <span className="text-[#8697C4] dark:text-[#ADBBDA] text-[10px] sm:text-[11px] font-semibold">
                    {item.percentage}%
                  </span>
                )}
                <span className="font-semibold text-[#3D52A0] dark:text-[#7091E6]">
                  {formatNumber(clicks)}
                </span>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 rounded-full bg-[#EDE8F5] dark:bg-[#2A2D3E] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7091E6] to-[#3D52A0] transition-all duration-500"
                style={{ width: `${Math.min(Math.max(percentage, 2), 100)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
