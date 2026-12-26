import React from "react";
import { cn } from "../../lib/utils";

export function Badge({ children, variant = "default", size = "md", className = "" }) {
  const variants = {
    default:
      "bg-[#EDE8F5] text-[#3D52A0] border border-[#ADBBDA]/60 dark:bg-[#2A2D3E] dark:text-[#ADBBDA] dark:border-[#3A3D4E]",
    primary:
      "bg-[#7091E6]/15 text-[#3D52A0] border border-[#7091E6]/30 dark:bg-[#3D52A0]/25 dark:text-[#ADBBDA] dark:border-[#7091E6]/30",
    success:
      "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60",
    warning:
      "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/60",
    danger:
      "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60",
    neutral:
      "bg-gray-100 text-gray-700 border border-gray-200 dark:bg-gray-800/60 dark:text-gray-300 dark:border-gray-700",
  };

  const sizes = {
    sm: "text-[10px] px-2 py-0.5 rounded-md font-semibold tracking-wider uppercase",
    md: "text-xs px-2.5 py-1 rounded-lg font-medium",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 leading-none select-none",
        variants[variant],
        sizes[size],
        className
      )}
    >
      {children}
    </span>
  );
}
