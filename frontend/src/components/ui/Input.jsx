"use client";

import React from "react";
import { cn } from "../../lib/utils";

export const Input = React.forwardRef(function Input(
  {
    label,
    error,
    helperText,
    icon: Icon,
    rightElement,
    className = "",
    containerClassName = "",
    id,
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  return (
    <div className={cn("w-full flex flex-col gap-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/90 dark:text-[#ADBBDA]"
        >
          {label}
        </label>
      )}

      <div className="relative flex items-center">
        {Icon && (
          <div className="absolute left-3.5 pointer-events-none text-[#8697C4] dark:text-[#94A3B8]">
            <Icon className="w-4 h-4" />
          </div>
        )}

        <input
          id={inputId}
          ref={ref}
          className={cn(
            "w-full bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/70 dark:border-[#3A3D4E] rounded-xl px-4 py-2.5 text-sm text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 transition-all duration-200",
            "focus:outline-none focus:border-[#7091E6] focus:ring-2 focus:ring-[#7091E6]/20 shadow-sm",
            "disabled:bg-[#EDE8F5]/50 dark:disabled:bg-[#141722] disabled:text-[#8697C4] disabled:cursor-not-allowed",
            Icon && "pl-10",
            rightElement && "pr-12",
            error && "border-red-400 dark:border-red-500 focus:border-red-500 focus:ring-red-200",
            className
          )}
          {...props}
        />

        {rightElement && (
          <div className="absolute right-3 flex items-center">
            {rightElement}
          </div>
        )}
      </div>

      {error ? (
        <p className="text-xs text-red-500 font-medium mt-0.5">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">{helperText}</p>
      ) : null}
    </div>
  );
});
