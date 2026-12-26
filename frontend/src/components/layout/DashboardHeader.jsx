"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PlusCircle, AlertCircle, Mail } from "lucide-react";
import { Button } from "../ui/Button";
import { useAuth } from "../../context/AuthContext";
import { NotificationBell } from "../common/NotificationBell";

export function DashboardHeader({ title, subtitle, showCreateLink = true, actions = null }) {
  const { isEmailVerified, resendVerification } = useAuth();
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState(null);

  const handleResend = async () => {
    setResending(true);
    setResendStatus(null);
    try {
      const result = await resendVerification();
      setResendStatus(
        result?.alreadyVerified
          ? "Your email is already verified!"
          : "Verification email sent! Please check your inbox."
      );
    } catch (err) {
      setResendStatus(err.message || "Failed to resend verification link.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="w-full flex flex-col gap-4 mb-8">
      {/* Email verification alert banner if unverified */}
      {!isEmailVerified && (
        <div className="w-full bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                Email verification required for full API operations
              </p>
              <p className="text-xs text-amber-700/90 dark:text-amber-400/90 mt-0.5">
                Our backend security policy requires verified email addresses to modify links.
                {resendStatus && (
                  <span className="block font-medium text-amber-900 dark:text-amber-200 mt-1">
                    {resendStatus}
                  </span>
                )}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResend}
            loading={resending}
            className="shrink-0 bg-white dark:bg-[#1A1D2E] border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300 hover:bg-amber-100/50"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Resend Link</span>
          </Button>
        </div>
      )}

      {/* Main header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {title && (
            <h1 className="text-2xl font-bold tracking-tight text-[#1A1D2E] dark:text-white">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 font-medium">{subtitle}</p>
          )}
        </div>

        <div
          className={`${
            actions || showCreateLink ? "flex" : "hidden lg:flex"
          } items-center gap-3 flex-wrap`}
        >
          {actions && <div className="flex items-center gap-2">{actions}</div>}

          {/* Desktop-only Notification Bell (mobile top bar renders NotificationBell below lg) */}
          <div className="hidden lg:flex items-center gap-3">
            <NotificationBell />
          </div>

          {showCreateLink && (
            <Link href="/dashboard/links/create">
              <Button variant="primary" size="md" className="gap-2 shadow-sm">
                <PlusCircle className="w-4 h-4" />
                <span>Create Link</span>
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
