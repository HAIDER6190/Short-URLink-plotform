"use client";

import React from "react";
import { cn } from "../../lib/utils";
import { computeRelativeComparison } from "../../lib/trendUtils";

const PILL_TONES = {
  increase:
    "bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/60 font-semibold tabular-nums",
  decrease:
    "bg-rose-50 text-rose-700 border-rose-200/90 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/60 font-semibold tabular-nums",
  neutral:
    "bg-slate-100/90 text-slate-600 border-slate-200/90 dark:bg-[#24283B] dark:text-slate-300 dark:border-[#363B54] font-medium",
  unavailable:
    "bg-[#EDE8F5]/75 text-[#8697C4] border-[#ADBBDA]/40 dark:bg-[#222638] dark:text-gray-400 dark:border-[#3A3D4E] font-medium",
};

const INLINE_TONES = {
  increase: "text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums",
  decrease: "text-rose-600 dark:text-rose-400 font-semibold tabular-nums",
  neutral: "text-[#64748B] dark:text-slate-400 font-medium",
  unavailable: "text-[#8697C4] dark:text-slate-500 font-medium",
};

function resolveComparisonValues({
  currentTotal = 0,
  previousTotal = 0,
  percentageChange = null,
  changeType = "no_change",
  unavailable = false,
  scale = "standard",
}) {
  if (unavailable) {
    return { tone: "unavailable", percentageChange: null, changeType: "no_change" };
  }

  if (scale === "relative") {
    return computeRelativeComparison(currentTotal, previousTotal);
  }

  const prev = Number(previousTotal || 0);
  if (prev <= 0 || percentageChange === null || percentageChange === undefined) {
    return { tone: "neutral", percentageChange: null, changeType };
  }

  const pct = Number(percentageChange);
  if (changeType === "increase" || pct > 0) {
    return { tone: "increase", percentageChange: pct, changeType: "increase" };
  }
  if (changeType === "decrease" || pct < 0) {
    return { tone: "decrease", percentageChange: pct, changeType: "decrease" };
  }
  return { tone: "neutral", percentageChange: 0, changeType: "no_change" };
}

/**
 * Resolve deterministic visual tone ("increase" | "decrease" | "neutral" | "unavailable")
 * shared across comparison readouts and directional trend sparklines.
 */
export function getComparisonTone(options = {}) {
  return resolveComparisonValues(options).tone;
}

/**
 * Shared period-over-period comparison readout.
 *
 * Supports:
 * - scale="standard": standard percentage change ((curr - prev) / prev * 100)
 * - scale="relative": bounded [-100%, +100%] relative comparison
 * - Zero previous-period data -> "No previous data" (never divides by zero)
 */
export function ComparisonBadge({
  currentTotal = 0,
  previousTotal = 0,
  percentageChange = null,
  changeType = "no_change",
  periodDays = 30,
  periodLabel,
  unavailable = false,
  unavailableLabel = "Unavailable",
  showSuffix = false,
  variant = "pill",
  scale = "standard",
  className = "",
}) {
  const windowLabel = periodLabel || `${periodDays}d`;
  const prev = Number(previousTotal || 0);
  const curr = Number(currentTotal || 0);
  const suffix = showSuffix ? ` vs prev ${windowLabel}` : "";
  const isInline = variant === "inline";

  const resolved = resolveComparisonValues({
    currentTotal: curr,
    previousTotal: prev,
    percentageChange,
    changeType,
    unavailable,
    scale,
  });
  const tone = resolved.tone;
  const pct = resolved.percentageChange;

  let text;
  if (unavailable) {
    text = unavailableLabel;
  } else if (prev <= 0 || pct === null || pct === undefined) {
    text = "No previous data";
  } else if (tone === "increase") {
    text = isInline ? `↑ ${pct}%${suffix}` : `+${pct}%${suffix}`;
  } else if (tone === "decrease") {
    text = isInline ? `↓ ${Math.abs(pct)}%${suffix}` : `${pct}%${suffix}`;
  } else {
    text = isInline
      ? `0% (No change)${suffix}`
      : `No change${showSuffix ? ` (0% vs prev ${windowLabel})` : ""}`;
  }

  const tooltip = unavailable
    ? undefined
    : `Current ${windowLabel}: ${curr}${
        prev > 0
          ? ` vs Previous ${windowLabel}: ${prev}`
          : `, Previous ${windowLabel}: ${prev}`
      }`;

  if (isInline) {
    return (
      <span
        title={tooltip}
        className={cn("inline-flex items-center", INLINE_TONES[tone], className)}
      >
        {text}
      </span>
    );
  }

  return (
    <span
      title={tooltip}
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] border",
        PILL_TONES[tone],
        className
      )}
    >
      {text}
    </span>
  );
}
