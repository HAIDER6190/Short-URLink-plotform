"use client";

import React, { useState } from "react";
import { Copy, Check, AlertCircle } from "lucide-react";
import { copyToClipboard } from "../../lib/utils";

export function CopyButton({ text, label = "Copy", iconOnly = false, className = "" }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  const handleCopy = async (e) => {
    e.stopPropagation();
    try {
      await copyToClipboard(text);
      setCopied(true);
      setError(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(true);
      setCopied(false);
      setTimeout(() => setError(false), 2000);
    }
  };

  // Icon-only mode: compact square button, no text
  if (iconOnly) {
    return (
      <button
        type="button"
        onClick={handleCopy}
        className={`inline-flex items-center justify-center shrink-0 w-7 h-7 rounded-lg border transition-all duration-200 select-none ${
          error
            ? "bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800"
            : copied
            ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800"
            : "bg-white border-[#ADBBDA]/60 hover:bg-[#EDE8F5]/60 hover:border-[#7091E6] dark:bg-[#2A2D3E] dark:border-[#3A3D4E] dark:hover:bg-[#35394E]"
        } ${className}`}
        title={error ? "Failed to copy" : copied ? "Copied!" : "Copy to clipboard"}
        aria-label={error ? "Failed to copy" : copied ? "Copied to clipboard" : "Copy to clipboard"}
      >
        {error ? (
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
        ) : copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Copy className="w-3.5 h-3.5 text-[#8697C4] dark:text-[#ADBBDA]" />
        )}
      </button>
    );
  }

  // Full button with text label
  const isDefaultLabel = label === "Copy";
  const buttonDimensions = isDefaultLabel
    ? "w-[80px] h-7"
    : label === "Copy Link"
    ? "w-[104px] h-7"
    : "min-w-[80px] h-7 px-2.5";

  const textWidth = isDefaultLabel
    ? "w-[42px]"
    : label === "Copy Link"
    ? "w-[62px]"
    : "";

  const displayText = error ? "Failed" : copied ? "Copied" : label;

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center shrink-0 rounded-lg border text-xs font-medium select-none whitespace-nowrap transition-all duration-200 ${buttonDimensions} ${
        error
          ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
          : copied
          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
          : "bg-white text-[#3D52A0] border-[#ADBBDA]/60 hover:bg-[#EDE8F5]/60 hover:border-[#7091E6] dark:bg-[#2A2D3E] dark:text-[#ADBBDA] dark:border-[#3A3D4E] dark:hover:bg-[#35394E]"
      } ${className}`}
      title={error ? "Failed to copy" : copied ? "Copied to clipboard" : "Copy to clipboard"}
      aria-label={error ? "Failed to copy" : copied ? "Copied to clipboard" : "Copy to clipboard"}
    >
      <span className="flex items-center justify-center gap-1.5 w-full">
        <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
          {error ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          ) : copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#8697C4] dark:text-[#ADBBDA]" />
          )}
        </span>
        <span
          className={`${textWidth} text-left text-xs font-medium leading-none whitespace-nowrap`}
        >
          {displayText}
        </span>
      </span>
    </button>
  );
}
