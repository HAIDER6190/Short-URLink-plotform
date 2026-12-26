"use client";

import React, { useId, useMemo } from "react";
import { cn } from "../../lib/utils";
import { buildDirectionalSparklineGeometry } from "../../lib/trendUtils";

const SPARKLINE_TONE_META = {
  increase: {
    strokeClass: "text-emerald-500 dark:text-emerald-400",
    fillHex: "#10B981",
  },
  decrease: {
    strokeClass: "text-rose-500 dark:text-rose-400",
    fillHex: "#F43F5E",
  },
  neutral: {
    strokeClass: "text-slate-400 dark:text-slate-500",
    fillHex: "#64748B",
  },
};

/**
 * Pure single-direction axis-free SVG trend curve (previousTotal -> currentTotal)
 * with subtle area gradient fill and zero up/down zigzags.
 */
export function MiniSparkline({
  previousValue = 0,
  currentValue = 0,
  variant = "compact",
  tone = "neutral",
  loading = false,
  ariaLabel = "Trend chart",
  className = "",
}) {
  const rawId = useId();
  const gradId = `dir-spark-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const isLarge = variant === "large";
  const width = isLarge ? 480 : 120;
  const height = isLarge ? 68 : 42;
  const padX = isLarge ? 6 : 4;
  const padTop = isLarge ? 7 : 6;
  const padBottom = isLarge ? 5 : 4;

  const palette = SPARKLINE_TONE_META[tone] || SPARKLINE_TONE_META.neutral;

  const geometry = useMemo(
    () =>
      buildDirectionalSparklineGeometry({
        previousTotal: previousValue,
        currentTotal: currentValue,
        tone,
        width,
        height,
        padX,
        padTop,
        padBottom,
      }),
    [previousValue, currentValue, tone, width, height, padX, padTop, padBottom]
  );

  if (loading) {
    return (
      <div
        className={cn(
          "rounded-lg bg-[#EDE8F5]/70 dark:bg-[#222638] animate-pulse",
          isLarge ? "w-full h-10 sm:h-12 md:h-14" : "w-12 h-7 sm:w-20 sm:h-9 md:w-24 md:h-9",
          className
        )}
      />
    );
  }

  return (
    <div
      className={cn(
        "relative",
        isLarge ? "w-full h-10 sm:h-12 md:h-14" : "w-12 h-7 sm:w-20 sm:h-9 md:w-24 md:h-9",
        className
      )}
      role="img"
      aria-label={ariaLabel}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible select-none"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor={palette.fillHex}
              stopOpacity={isLarge ? "0.24" : "0.22"}
            />
            <stop offset="85%" stopColor={palette.fillHex} stopOpacity="0.03" />
            <stop offset="100%" stopColor={palette.fillHex} stopOpacity="0" />
          </linearGradient>
        </defs>

        {geometry.mode === "dashed" ? (
          <line
            x1={geometry.x0}
            y1={geometry.y0}
            x2={geometry.x1}
            y2={geometry.y1}
            stroke="currentColor"
            className="text-slate-300 dark:text-slate-600/80"
            strokeWidth={isLarge ? 1.5 : 1.35}
            strokeDasharray="4 4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <>
            <path d={geometry.areaPath} fill={`url(#${gradId})`} />
            <path
              d={geometry.linePath}
              fill="none"
              stroke="currentColor"
              className={palette.strokeClass}
              strokeWidth={isLarge ? 2.25 : 2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
      </svg>
    </div>
  );
}
