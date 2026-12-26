"use client";

import React from "react";

/**
 * Reusable table body skeleton rows that keep real <thead> columns visible
 * while rows are loading on slow networks.
 */
export function TableSkeleton({
  columns = [],
  rows = 6,
  label = "Loading table data",
}) {
  return (
    <>
      <tr className="sr-only" aria-live="polite" aria-busy="true">
        <td colSpan={Math.max(columns.length, 1)}>{label}</td>
      </tr>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={`skeleton-row-${rowIdx}`} aria-hidden="true">
          {columns.map((col, colIdx) => {
            const alignClass =
              col.align === "right"
                ? "text-right"
                : col.align === "center"
                ? "text-center"
                : "text-left";
            const stickyClass = col.sticky
              ? "sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] border-r border-[#EDE8F5] dark:border-[#2A2D3E]"
              : "";
            const cellClass = col.cellClassName || "px-5 py-3.5";
            const pulseClass =
              "bg-[#EDE8F5] dark:bg-[#2A2D3E] animate-pulse rounded";

            let content;
            if (col.variant === "pill") {
              content = (
                <span
                  className={`inline-block h-5 ${col.width || "w-20"} rounded-full ${pulseClass}`}
                />
              );
            } else if (col.variant === "action") {
              content = (
                <span
                  className={`inline-block h-7 ${col.width || "w-8"} rounded-lg ${pulseClass}`}
                />
              );
            } else if (col.variant === "stacked") {
              content = (
                <div className="space-y-1.5">
                  <div className={`h-3.5 ${col.width || "w-28"} ${pulseClass}`} />
                  <div className={`h-2.5 w-20 ${pulseClass} opacity-75`} />
                </div>
              );
            } else if (col.variant === "code") {
              content = (
                <div className="flex items-center justify-between gap-2">
                  <div className={`h-3.5 ${col.width || "w-24"} ${pulseClass}`} />
                  <div className={`h-6 w-6 rounded-lg shrink-0 ${pulseClass}`} />
                </div>
              );
            } else {
              const fallbackWidth =
                rowIdx % 3 === 0 ? "w-28" : rowIdx % 3 === 1 ? "w-36" : "w-24";
              const barAlign =
                col.align === "right"
                  ? "ml-auto"
                  : col.align === "center"
                  ? "mx-auto"
                  : "";
              content = (
                <div
                  className={`h-3.5 ${col.width || fallbackWidth} ${barAlign} ${pulseClass}`}
                />
              );
            }

            return (
              <td
                key={`skeleton-cell-${rowIdx}-${colIdx}`}
                className={`${cellClass} ${alignClass} ${stickyClass} whitespace-nowrap`}
              >
                {content}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
