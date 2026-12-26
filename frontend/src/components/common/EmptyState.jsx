import React from "react";
import { Link2 } from "lucide-react";
import { Button } from "../ui/Button";

export function EmptyState({
  icon: Icon = Link2,
  title = "No links yet",
  description = "Get started by shortening your first long URL to unlock real-time analytics and QR sharing.",
  actionText,
  onAction,
  actionHref,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 bg-white/60 dark:bg-[#1A1D2E]/60 border border-dashed border-[#ADBBDA] dark:border-[#2A2D3E] rounded-2xl">
      <div className="w-14 h-14 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/50 dark:border-[#3A3D4E] flex items-center justify-center text-[#3D52A0] dark:text-[#ADBBDA] mb-4 shadow-sm">
        <Icon className="w-6 h-6 stroke-[1.75]" />
      </div>

      <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white tracking-tight mb-1">
        {title}
      </h3>
      <p className="text-sm text-[#8697C4] dark:text-[#94A3B8] max-w-sm mb-6 leading-relaxed">
        {description}
      </p>

      {actionText && (
        onAction ? (
          <Button variant="primary" size="md" onClick={onAction}>
            {actionText}
          </Button>
        ) : actionHref ? (
          <a href={actionHref}>
            <Button variant="primary" size="md">
              {actionText}
            </Button>
          </a>
        ) : null
      )}
    </div>
  );
}
