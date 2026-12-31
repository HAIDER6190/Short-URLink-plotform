"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  Link2,
  MousePointerClick,
  ShieldAlert,
  Calendar,
  Mail,
  Shield,
  Activity,
  ArrowLeft,
  X,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Lock,
  Unlock,
  AlertTriangle,
  Clock,
  Link2Off,
  UserX,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { DashboardHeader } from "../../../../../components/layout/DashboardHeader";
import { Card } from "../../../../../components/ui/Card";
import { Badge } from "../../../../../components/ui/Badge";
import { Button } from "../../../../../components/ui/Button";
import { CopyButton } from "../../../../../components/common/CopyButton";
import { AnalyticsTrendChart } from "../../../../../components/charts/AnalyticsTrendChart";
import { adminApi } from "../../../../../lib/api";
import { formatDate, formatDateTime, formatNumber, linkStatus } from "../../../../../lib/utils";

const PERIOD_OPTIONS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "all", label: "All time" },
];

function getBanStatus(user) {
  if (!user.is_active) {
    return { label: "Inactive", variant: "neutral", isBanned: false };
  }
  if (user.banned_until && new Date(user.banned_until) > new Date()) {
    const isPermanent = new Date(user.banned_until).getFullYear() >= 9999;
    if (isPermanent) {
      return {
        label: "Permanently Banned",
        variant: "danger",
        isBanned: true,
        isPermanent: true,
      };
    }
    const daysLeft = Math.ceil(
      (new Date(user.banned_until) - new Date()) / (1000 * 60 * 60 * 24)
    );
    return {
      label: `Banned (${daysLeft} day${daysLeft !== 1 ? "s" : ""} left)`,
      variant: "danger",
      isBanned: true,
      isPermanent: false,
    };
  }
  return { label: "Active", variant: "success", isBanned: false };
}

export default function AdminUserDetailPage() {
  const { id } = useParams();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [period, setPeriod] = useState("30d");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Ban modal state
  const [showBanModal, setShowBanModal] = useState(false);
  const [banDuration, setBanDuration] = useState("15d");
  const [banReason, setBanReason] = useState("");
  const [saving, setSaving] = useState(false);

  // Customer Activity Timeline state
  const [activityLog, setActivityLog] = useState([]);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityTotalPages, setActivityTotalPages] = useState(0);
  const [activityPage, setActivityPage] = useState(1);
  const [activityLoading, setActivityLoading] = useState(false);
  const ACTIVITY_LIMIT = 10;

  const selectedPeriodLabel =
    PERIOD_OPTIONS.find((p) => p.value === period)?.label || "Selected period";

  const loadUser = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getUserDetail(id, period);
      setUser(res?.data || null);
    } catch (err) {
      setError(err.message || "Failed to load user details.");
    } finally {
      setLoading(false);
    }
  };

  const loadActivity = async (page) => {
    setActivityLoading(true);
    try {
      const res = await adminApi.getUserActivity(id, { page: page || 1, limit: ACTIVITY_LIMIT });
      if (res && res.data) {
        setActivityLog(res.data.rows || []);
        setActivityTotal(res.data.total || 0);
        setActivityTotalPages(res.data.totalPages || 0);
        setActivityPage(page || 1);
      }
    } catch (e) {
      // silently ignore
    } finally {
      setActivityLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, [id, period]);

  useEffect(() => {
    if (id) loadActivity(1);
  }, [id]);

  const handleBan = async () => {
    setSaving(true);
    setError(null);
    try {
      await adminApi.banUser(id, {
        duration: banDuration,
        reason: banReason.trim() || undefined,
      });
      setShowBanModal(false);
      setBanReason("");
      setBanDuration("15d");
      await loadUser();
    } catch (err) {
      setError(err.message || "Failed to ban user.");
    } finally {
      setSaving(false);
    }
  };

  const handleUnban = async () => {
    setSaving(true);
    setError(null);
    try {
      await adminApi.unbanUser(id);
      await loadUser();
    } catch (err) {
      setError(err.message || "Failed to unban user.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !user) {
    return (
      <div className="w-full pb-10">
        <DashboardHeader
          title="Customer Profile"
          subtitle="Loading customer details and analytics..."
          showCreateLink={false}
        />
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-[#8697C4] dark:text-gray-400">
            Fetching customer profile...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="w-full pb-10">
        <DashboardHeader title="Customer Profile" showCreateLink={false} />
        <Card className="p-8 text-center border border-red-200 dark:border-rose-900/50 max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-red-500 dark:text-rose-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-[#1A1D2E] dark:text-white">
            Customer Not Found
          </h2>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1 mb-5">
            {error || "The requested user account does not exist or has been removed."}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/dashboard/admin/users")}
            className="gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Users</span>
          </Button>
        </Card>
      </div>
    );
  }

  const status = getBanStatus(user);
  const initials = (user.full_name || "U")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const totalLinks = user.stats?.totalLinks ?? (user.urls?.length || 0);
  const totalClicks = user.stats?.totalClicks ?? 0;
  const reportCount = user.stats?.reportCount ?? (user.report_count || 0);
  const joinedDate = user.stats?.joinedDate ?? user.created_at;

  const activityData = user.activity || [];
  const activityClicksInPeriod = activityData.reduce(
    (acc, row) => acc + (Number(row.clicks) || 0),
    0
  );

  return (
    <div className="w-full pb-10">
      {/* Top Breadcrumb Navigation */}
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.push("/dashboard/admin/users")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:text-[#1A1D2E] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Users</span>
        </button>
      </div>

      {/* Dashboard Header */}
      <DashboardHeader
        title="Customer Profile"
        subtitle="Inspect customer analytics, links, and moderation status."
        showCreateLink={false}
      />

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 flex items-center gap-3 text-xs text-red-600 dark:text-rose-400 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Customer Profile Header Card */}
      <Card className="mb-6 p-6 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            {/* Avatar or Initials */}
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#3D52A0] to-[#7091E6] text-white flex items-center justify-center text-xl font-bold tracking-tight shadow-md shadow-[#3D52A0]/20 shrink-0">
              {initials}
            </div>

            {/* Customer Name, Email, Role, Joined */}
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1D2E] dark:text-white">
                  {user.full_name}
                </h1>
                <Badge
                  variant={user.role === "admin" ? "primary" : "default"}
                  size="sm"
                >
                  {user.role === "admin" ? "Admin" : "Customer"}
                </Badge>
                <Badge variant={status.variant} size="sm">
                  {status.label}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-[#8697C4] dark:text-gray-400 font-medium">
                <span className="flex items-center gap-1.5 text-[#3D52A0]/80 dark:text-gray-300">
                  <Mail className="w-3.5 h-3.5 text-[#8697C4]" />
                  {user.email}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#8697C4]" />
                  Member since {formatDate(user.created_at)}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Header Navigation Action */}
          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/dashboard/admin/users")}
              className="gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </Button>
          </div>
        </div>

        {/* Ban Reason Callout if Suspended */}
        {status.isBanned && (
          <div className="mt-5 p-3.5 bg-red-50/80 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/60 rounded-xl flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-bold text-red-900 dark:text-rose-300">
                Account Suspended:
              </span>{" "}
              <span className="text-red-700 dark:text-rose-400">
                {user.ban_reason || "No explicit reason specified by administrator."}
              </span>
              {user.banned_until && (
                <span className="block text-[11px] text-red-600 dark:text-rose-400/80 mt-1">
                  Expires: {formatDateTime(user.banned_until)}
                </span>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* 2. Customer Overview (4 Statistic Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5 mb-6 sm:mb-8">
        {/* Card 1: Total Links */}
        <Card hover className="p-3 sm:p-5 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] truncate">
                Total Links
              </span>
              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] flex items-center justify-center shrink-0">
                <Link2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white">
              {formatNumber(totalLinks)}
            </p>
          </div>
          <p className="text-[10px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-[#EDE8F5]/80 dark:border-[#2A2D3E]/80 font-medium truncate">
            Short links created
          </p>
        </Card>

        {/* Card 2: Total Clicks */}
        <Card hover className="p-3 sm:p-5 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                Total Clicks
              </span>
              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <MousePointerClick className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white">
              {formatNumber(totalClicks)}
            </p>
          </div>
          <p className="text-[10px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-[#EDE8F5]/80 dark:border-[#2A2D3E]/80 font-medium truncate">
            Overall redirects recorded
          </p>
        </Card>

        {/* Card 3: Abuse Reports */}
        <Card hover className="p-3 sm:p-5 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 truncate">
                Abuse Reports
              </span>
              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <p className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white">
              {formatNumber(reportCount)}
            </p>
          </div>
          <p className="text-[10px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-[#EDE8F5]/80 dark:border-[#2A2D3E]/80 font-medium truncate">
            Reports filed against links
          </p>
        </Card>

        {/* Card 4: Joined Date */}
        <Card hover className="p-3 sm:p-5 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] truncate">
                Joined Date
              </span>
              <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] flex items-center justify-center shrink-0">
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <p className="text-base sm:text-xl font-bold tracking-tight text-[#1A1D2E] dark:text-white mt-0.5 sm:mt-1 truncate">
              {formatDate(joinedDate)}
            </p>
          </div>
          <p className="text-[10px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-2 pt-2 sm:mt-3 sm:pt-3 border-t border-[#EDE8F5]/80 dark:border-[#2A2D3E]/80 font-medium truncate">
            Account registration date
          </p>
        </Card>
      </div>

      {/* 3. Customer Information & 6. Account Management (Visually Separate) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Customer Information (Left 2 cols) */}
        <Card className="lg:col-span-2 p-6 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
          <div className="mb-4 pb-3 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
            <h2 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
              Customer Information
            </h2>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              Verified identity, registration record, and platform metadata.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Full Name
              </span>
              <span className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
                {user.full_name}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Email Address
              </span>
              <span className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
                {user.email}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Account Status
              </span>
              <div className="mt-1">
                <Badge variant={status.variant} size="sm">
                  {status.label}
                </Badge>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Platform Role
              </span>
              <div className="mt-1">
                <Badge
                  variant={user.role === "admin" ? "primary" : "default"}
                  size="sm"
                >
                  {user.role}
                </Badge>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Customer ID
              </span>
              <span className="text-xs font-mono font-medium text-[#3D52A0] dark:text-[#ADBBDA]">
                #{user.id}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]/40">
              <span className="text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider block mb-1">
                Registration Timestamp
              </span>
              <span className="text-xs font-medium text-[#1A1D2E] dark:text-white">
                {formatDateTime(user.created_at)}
              </span>
            </div>
          </div>
        </Card>

        {/* 6. Account Management (Right 1 col, visually distinct) */}
        <Card className="lg:col-span-1 p-6 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between">
          <div>
            <div className="mb-4 pb-3 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
              <h2 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />
                Account Management
              </h2>
              <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
                Moderation actions and access controls.
              </p>
            </div>

            {user.role === "admin" ? (
              <div className="p-4 rounded-xl bg-[#EDE8F5]/50 dark:bg-[#2A2D3E]/50 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs text-[#8697C4] dark:text-gray-400">
                <span className="font-semibold text-[#3D52A0] dark:text-[#ADBBDA] block mb-1">
                  Protected Account
                </span>
                Admin users have full system privileges and cannot be banned or suspended.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#EDE8F5]/30 dark:bg-[#2A2D3E]/30 border border-[#ADBBDA]/30 dark:border-[#3A3D4E] text-xs">
                  <span className="text-[#8697C4] dark:text-gray-400 block mb-1">
                    Current Standing:
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant={status.variant} size="sm">
                      {status.label}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[#8697C4] dark:text-gray-400 mt-2">
                    {status.isBanned
                      ? "This customer's redirect links and login access are currently locked."
                      : "Customer account is in good standing with active platform privileges."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons: Ban Account & Close */}
          <div className="mt-6 pt-4 border-t border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-col gap-2.5">
            {user.role !== "admin" && (
              <>
                {status.isBanned ? (
                  <Button
                    variant="outline"
                    size="md"
                    loading={saving}
                    onClick={handleUnban}
                    className="w-full justify-center gap-2 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>Unban Account</span>
                  </Button>
                ) : (
                  <Button
                    variant="danger"
                    size="md"
                    onClick={() => setShowBanModal(true)}
                    className="w-full justify-center gap-2"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Ban Account</span>
                  </Button>
                )}
              </>
            )}

            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/dashboard/admin/users")}
              className="w-full justify-center gap-2"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </Button>
          </div>
        </Card>
      </div>

      {/* 4. Customer Activity Section */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />
              Customer Activity
            </h2>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              Daily click redirects recorded across this customer&apos;s shortened links.
            </p>
          </div>

          {/* Period Selector Pills */}
          <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/60 dark:border-[#2A2D3E] shadow-sm text-[11px] sm:text-xs font-semibold self-start sm:self-auto">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPeriod(opt.value)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${period === opt.value
                    ? "bg-[#3D52A0] text-white shadow-sm font-bold"
                    : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white hover:bg-[#EDE8F5]/60 dark:hover:bg-[#2A2D3E]/80"
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Activity Chart or Empty State */}
        {activityClicksInPeriod > 0 ? (
          <AnalyticsTrendChart
            title="Recorded Redirects"
            description={`Daily click activity during ${selectedPeriodLabel.toLowerCase()}.`}
            data={activityData}
            valueKey="clicks"
            valueLabel="clicks"
            color="#3D52A0"
            gradientStopColor="#7091E6"
            gradientId="customerActivityGradient"
            loading={loading}
          />
        ) : (
          <Card className="p-10 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#8697C4] dark:text-[#ADBBDA] flex items-center justify-center mb-3">
              <Activity className="w-6 h-6 stroke-[1.8]" />
            </div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
              No Activity Recorded
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1 max-w-sm">
              This customer recorded no link clicks during {selectedPeriodLabel.toLowerCase()}.
              When redirects occur, their daily performance chart will appear here.
            </p>
          </Card>
        )}
      </div>

      {/* 5. Customer Links Section */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="px-5 py-4 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />
              Customer Links
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              All shortened URLs created by {user.full_name}.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA]">
            {user.urls?.length || 0} links
          </span>
        </div>

        {!user.urls || user.urls.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#8697C4] dark:text-[#ADBBDA] flex items-center justify-center mb-3">
              <Link2Off className="w-6 h-6 stroke-[1.8]" />
            </div>
            <h4 className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
              No Links Created Yet
            </h4>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1 max-w-sm">
              This customer has not created any short links on the platform.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#EDE8F5]/70 dark:bg-[#222638] text-[11px] uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] border-b border-[#ADBBDA]/40 dark:border-[#2A2D3E]">
                <tr>
                  <th className="px-5 py-3.5 font-semibold sticky left-0 z-20 bg-[#EDE8F5] dark:bg-[#222638] border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E]">
                    Short Code
                  </th>
                  <th className="px-5 py-3.5 font-semibold">Destination</th>
                  <th className="px-5 py-3.5 font-semibold">Clicks</th>
                  <th className="px-5 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 font-semibold">Created</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
                {user.urls.map((link) => {
                  const ls = linkStatus(link);
                  const shortUrl = `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
                    }/${link.short_code}`;
                  return (
                    <tr
                      key={link.id}
                      className="group hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]/60 transition-colors"
                    >
                      <td className="px-5 py-3.5 font-semibold text-[#3D52A0] dark:text-[#7091E6] sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F5F3FA] dark:group-hover:bg-[#242738] border-r border-[#EDE8F5] dark:border-[#2A2D3E] transition-colors whitespace-nowrap">
                        <span className="font-mono text-xs">{link.short_code}</span>
                      </td>
                      <td className="px-5 py-3.5 text-[#1A1D2E] dark:text-gray-300 max-w-[280px] truncate font-mono text-[11px]">
                        <span title={link.original_url}>{link.original_url}</span>
                      </td>
                      <td className="px-5 py-3.5 text-[#1A1D2E] dark:text-white font-semibold">
                        {formatNumber(link.total_clicks || 0)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={ls.variant} size="sm">
                          {ls.label}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                        {formatDate(link.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <CopyButton text={shortUrl} iconOnly />
                          <a
                            href={link.original_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[#ADBBDA]/60 hover:bg-[#EDE8F5]/60 hover:border-[#7091E6] dark:border-[#3A3D4E] dark:hover:bg-[#35394E] text-[#8697C4] dark:text-[#ADBBDA] transition-all"
                            title="Visit original URL"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 6. Customer Activity Timeline */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="px-5 py-4 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />
              Customer Activity
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              Actions performed by {user.full_name} inside ShortLink.
            </p>
          </div>
          {activityTotal > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA]">
              {activityTotal.toLocaleString()} events
            </span>
          )}
        </div>
        <div className="p-5">
          {activityLoading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-lg animate-pulse shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-40 animate-pulse" />
                    <div className="h-3 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-24 animate-pulse" />
                  </div>
                  <div className="h-3 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-14 animate-pulse" />
                </div>
              ))}
            </div>
          ) : activityLog.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-10 h-10 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] flex items-center justify-center mb-3">
                <Activity className="w-5 h-5 text-[#8697C4]" />
              </div>
              <p className="text-sm font-medium text-[#1A1D2E] dark:text-white">No activity recorded</p>
              <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1 max-w-xs">
                Activity is tracked going forward from when this feature was enabled.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {activityLog.map((row) => {
                const actionLabels = {
                  account_registered: "Registered",
                  link_created: "Created Link",
                  link_deactivated: "Deactivated Link",
                  qr_generated: "Generated QR",
                  qr_downloaded: "Downloaded QR",
                  link_deactivated_by_admin: "Link Deactivated by Admin",
                  account_banned: "Account Banned",
                  account_unbanned: "Account Unbanned",
                  warning_received: "Warning Issued",
                };
                const label = actionLabels[row.action] || row.action.replace(/_/g, " ");
                const isAdminAction = row.actor_type === "admin";
                return (
                  <div
                    key={row.id}
                    className="flex items-center gap-3 py-2.5 px-3 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/50 border border-[#ADBBDA]/20 dark:border-[#3A3D4E]/50"
                  >
                    <div className="w-7 h-7 rounded-lg bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/30 dark:border-[#3A3D4E] flex items-center justify-center shrink-0">
                      <Activity className={`w-3.5 h-3.5 ${isAdminAction ? "text-amber-500" : row.action === "qr_downloaded" ? "text-teal-500" : "text-[#7091E6]"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-[#1A1D2E] dark:text-white truncate">
                        {label}
                        {row.entity_ref && (
                          <span className="font-mono font-normal text-[#8697C4] dark:text-[#ADBBDA] ml-1.5">
                            · {row.entity_ref}
                          </span>
                        )}
                      </p>
                      {isAdminAction && (
                        <p className="text-[10px] text-amber-500 dark:text-amber-400 font-medium truncate">
                          Admin action{row.metadata?.reason ? ` — ${row.metadata.reason}` : ""}
                        </p>
                      )}
                    </div>
                    <span
                      className="text-[11px] text-[#8697C4] dark:text-[#ADBBDA] shrink-0 ml-2 whitespace-nowrap"
                      title={new Date(row.created_at).toLocaleString()}
                    >
                      {new Date(row.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </div>
                );
              })}
              {activityTotalPages > 1 && (
                <div className="flex items-center justify-between pt-3 border-t border-[#EDE8F5] dark:border-[#2A2D3E] mt-3">
                  <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA]">
                    Page {activityPage} of {activityTotalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => loadActivity(activityPage - 1)}
                      disabled={activityPage === 1 || activityLoading}
                      className="p-1.5 rounded-lg border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#8697C4] hover:text-[#3D52A0] hover:border-[#7091E6]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => loadActivity(activityPage + 1)}
                      disabled={activityPage === activityTotalPages || activityLoading}
                      className="p-1.5 rounded-lg border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#8697C4] hover:text-[#3D52A0] hover:border-[#7091E6]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Confirmation Dialog: Ban Modal */}
      {showBanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2E]/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-md bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-500" />
                Ban Customer Account
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowBanModal(false);
                  setBanReason("");
                  setBanDuration("15d");
                }}
                className="text-[#8697C4] hover:text-[#1A1D2E] dark:hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#8697C4] dark:text-gray-400 mb-5">
              Choose the suspension duration for{" "}
              <strong className="text-[#1A1D2E] dark:text-white">{user.full_name}</strong>.
              Banned accounts cannot log in or generate new links.
            </p>

            {/* Duration Selector */}
            <div className="space-y-2 mb-4">
              <label className="block text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA] uppercase tracking-wide">
                Suspension Duration
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: "15d", label: "15 Days" },
                  { value: "30d", label: "30 Days" },
                  { value: "90d", label: "90 Days" },
                  { value: "permanent", label: "Permanent" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBanDuration(opt.value)}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${banDuration === opt.value
                        ? opt.value === "permanent"
                          ? "border-red-400 bg-red-50 dark:bg-rose-950/40 text-red-700 dark:text-rose-400"
                          : "border-[#3D52A0] bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]"
                        : "border-[#ADBBDA]/50 dark:border-[#2A2D3E] bg-white dark:bg-[#1A1D2E] text-[#8697C4] dark:text-gray-400 hover:border-[#7091E6]/50"
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Ban Reason */}
            <div className="space-y-2 mb-6">
              <label className="block text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA] uppercase tracking-wide">
                Reason for Suspension (Optional)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Explain the policy violation or cause for suspension..."
                rows={3}
                className="w-full rounded-xl border border-[#ADBBDA]/50 dark:border-[#3A3D4E] bg-white dark:bg-[#2A2D3E] px-4 py-2.5 text-xs text-[#1A1D2E] dark:text-white placeholder:text-[#8697C4]/60 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-[#7091E6]/40 resize-none"
              />
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-2.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowBanModal(false);
                  setBanReason("");
                  setBanDuration("15d");
                }}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={saving}
                onClick={handleBan}
              >
                {banDuration === "permanent" ? "Ban Permanently" : "Confirm Suspension"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
