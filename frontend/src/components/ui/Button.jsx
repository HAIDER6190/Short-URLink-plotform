"use client";

import React from "react";
import { cn } from "../../lib/utils";
import { Loader2 } from "lucide-react";

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  type = "button",
  onClick,
  ...props
}) {
  const baseStyles =
    "inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed select-none active:scale-[0.99]";

  const variants = {
    primary:
      "bg-[#3D52A0] text-white hover:bg-[#324382] focus:ring-[#7091E6] shadow-sm hover:shadow-md dark:bg-[#4E67C0] dark:hover:bg-[#3D52A0]",
    secondary:
      "bg-[#EDE8F5] text-[#3D52A0] hover:bg-[#E2DBEE] border border-[#ADBBDA]/60 focus:ring-[#7091E6] dark:bg-[#2A2D3E] dark:text-[#ADBBDA] dark:border-[#3A3D4E] dark:hover:bg-[#35394E]",
    outline:
      "bg-white/80 backdrop-blur-sm text-[#3D52A0] border border-[#ADBBDA] hover:bg-[#EDE8F5]/60 focus:ring-[#7091E6] dark:bg-[#1A1D2E]/80 dark:text-[#ADBBDA] dark:border-[#3A3D4E] dark:hover:bg-[#2A2D3E]",
    ghost:
      "bg-transparent text-[#3D52A0] hover:bg-[#EDE8F5]/70 focus:ring-[#7091E6] dark:text-[#ADBBDA] dark:hover:bg-[#2A2D3E]/70",
    danger:
      "bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 focus:ring-red-400 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-900/50 dark:hover:bg-rose-900/40",
    gradient:
      "bg-gradient-to-r from-[#3D52A0] via-[#7091E6] to-[#3D52A0] bg-[length:200%_auto] text-white hover:bg-right transition-all duration-500 shadow-md",
  };

  const sizes = {
    sm: "text-xs px-3 py-1.5 rounded-lg gap-1.5",
    md: "text-sm px-4 py-2.5 rounded-xl gap-2",
    lg: "text-base px-6 py-3 rounded-xl gap-2.5",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(baseStyles, variants[variant], sizes[size], className)}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin text-current" />}
      {children}
    </button>
  );
}
