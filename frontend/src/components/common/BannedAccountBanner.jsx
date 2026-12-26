"use client";

import React from "react";
import Link from "next/link";
import { ShieldBan, AlertTriangle, Home, LogOut } from "lucide-react";
import { Button } from "../ui/Button";
import { useAuth } from "../../context/AuthContext";
import { formatDateTime } from "../../lib/utils";

export function BannedAccountBanner({ banInfo }) {
  const { logout } = useAuth();

  const bannedUntilStr = banInfo?.bannedUntil
    ? formatDateTime(banInfo.bannedUntil)
    : null;

  const isPermanent = banInfo?.permanent || (!banInfo?.bannedUntil && banInfo?.isBanned);

  const displayMessage =
    banInfo?.message ||
    (isPermanent
      ? "Your account has been permanently banned."
      : bannedUntilStr
      ? `Your account is banned until ${bannedUntilStr}.`
      : "Your account is currently banned.");

  const banReason = banInfo?.banReason || banInfo?.reason;

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-md w-full bg-white dark:bg-[#1A1D2E] rounded-3xl border border-red-200 dark:border-rose-900/60 shadow-2xl p-6 sm:p-8 text-center transition-all">
        {/* Shield Icon Badge */}
        <div className="mx-auto w-16 h-16 rounded-3xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-800/60 flex items-center justify-center text-red-600 dark:text-rose-400 mb-6 shadow-inner">
          <ShieldBan className="w-8 h-8 stroke-[1.8]" />
        </div>

        {/* Header */}
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1D2E] dark:text-white mb-2">
          Account Banned
        </h2>

        {/* Primary Banner Message */}
        <div className="my-5 p-4 rounded-2xl bg-red-50/90 dark:bg-rose-950/30 border border-red-200/80 dark:border-rose-800/50">
          <div className="flex items-start gap-2.5 text-left">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm font-semibold text-red-800 dark:text-rose-300 leading-snug">
              {displayMessage}
            </div>
          </div>
        </div>

        {/* Reason Callout if provided */}
        {banReason && (
          <div className="mb-5 p-3.5 rounded-xl bg-[#EDE8F5]/50 dark:bg-[#222638] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-left">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400 block mb-1">
              Reason for Suspension
            </span>
            <p className="text-xs text-[#1A1D2E] dark:text-gray-200 font-medium">
              {banReason}
            </p>
          </div>
        )}

        <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-6">
          Access to link management, analytics, creation, and shortlink APIs is restricted while your account is banned. If you believe this is an error, please contact platform support.
        </p>

        {/* Actions in the bottom */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <Link href="/" className="w-full sm:w-auto">
            <Button variant="primary" size="md" className="w-full gap-2">
              <Home className="w-4 h-4" />
              <span>Go home page</span>
            </Button>
          </Link>

          <Button
            variant="outline"
            size="md"
            onClick={logout}
            className="w-full sm:w-auto gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
