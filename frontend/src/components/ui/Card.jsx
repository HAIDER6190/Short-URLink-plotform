import React from "react";
import { cn } from "../../lib/utils";

export function Card({ children, className = "", hover = false, ...props }) {
  return (
    <div
      className={cn(
        "bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-6 shadow-card dark:shadow-darkCard transition-all duration-300",
        hover && "hover:shadow-elevated hover:border-[#7091E6]/50 dark:hover:border-[#7091E6]/40 hover:-translate-y-0.5",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = "" }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 mb-5", className)}>
      <div>
        {title && (
          <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white tracking-tight">
            {title}
          </h3>
        )}
        {subtitle && (
          <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
