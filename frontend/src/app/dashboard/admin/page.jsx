"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Link2,
  MousePointerClick,
  UserPlus,
  ArrowRight,
  Calendar,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Card } from "../../../components/ui/Card";
import { AnalyticsTrendChart } from "../../../components/charts/AnalyticsTrendChart";
import { adminApi } from "../../../lib/api";
import { formatNumber } from "../../../lib/utils";

const PERIOD_OPTIONS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "all", label: "All time" },
];

export default function AdminOverviewPage() {
  const [period, setPeriod] = useState("30d");
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const selectedPeriodLabel =
    PERIOD_OPTIONS.find((p) => p.value === period)?.label || "Selected period";

  useEffect(() => {
    let cancelled = false;

    async function loadAnalytics() {
      setLoading(true);
      setError(null);

      try {
        const res = await adminApi.getPlatformAnalytics(period);
        if (cancelled) return;
        if (res?.data) {
          setAnalyticsData(res.data);
        } else {
          throw new Error("Invalid analytics response format");
        }
      } catch (err) {
        if (cancelled) return;
        setError(err.message || "Failed to load platform analytics.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [period]);

  const totals = analyticsData?.totals || {
    totalUsers: 0,
    activeUsers: 0,
    totalLinks: 0,
    activeLinks: 0,
    totalClicks: 0,
  };

  const periodMetrics = analyticsData?.periodMetrics || {
    newUsers: 0,
  };

  const charts = analyticsData?.charts || {
    userRegistrations: [],
    clickPerformance: [],
  };

  // 4 Balanced KPI Cards
  const kpiCards = [
    {
      title: "Total Users",
      value: totals.totalUsers,
      scope: "Overall",
      detail: `${formatNumber(totals.activeUsers)} active accounts`,
      icon: Users,
      iconColor: "text-[#3D52A0] dark:text-[#ADBBDA]",
      iconBg: "bg-[#EDE8F5] dark:bg-[#2A2D3E]",
    },
    {
      title: "Total Links",
      value: totals.totalLinks,
      scope: "Overall",
      detail: `${formatNumber(totals.activeLinks)} active short links`,
      icon: Link2,
      iconColor: "text-[#3D52A0] dark:text-[#ADBBDA]",
      iconBg: "bg-[#EDE8F5] dark:bg-[#2A2D3E]",
    },
    {
      title: "Total Clicks",
      value: totals.totalClicks,
      scope: "Overall",
      detail: "All-time clicks",
      icon: MousePointerClick,
      iconColor: "text-emerald-600 dark:text-emerald-400",
      iconBg: "bg-emerald-50 dark:bg-emerald-950/40",
    },
    {
      title: "New Users",
      value: periodMetrics.newUsers,
      scope: selectedPeriodLabel,
      detail: `Registered in ${selectedPeriodLabel.toLowerCase()}`,
      icon: UserPlus,
      iconColor: "text-indigo-600 dark:text-indigo-400",
      iconBg: "bg-indigo-50 dark:bg-indigo-950/40",
    },
  ];

  return (
    <div className="w-full pb-10">
      {/* Header with Title, Subtitle, and Period Selector */}
      <DashboardHeader
        title="Overview"
        subtitle="Monitor your ShortLink platform."
        showCreateLink={false}
        actions={
          <div className="flex flex-wrap items-center gap-1 bg-white/90 dark:bg-[#1A1D2E]/90 p-1 rounded-xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] shadow-sm">
            <div className="flex items-center px-1.5 sm:px-2 text-[#8697C4] dark:text-gray-400">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            {PERIOD_OPTIONS.map((option) => {
              const isActive = period === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPeriod(option.value)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs whitespace-nowrap transition-all duration-150 select-none ${isActive
                    ? "bg-[#3D52A0] text-white font-semibold shadow-sm shadow-[#3D52A0]/20"
                    : "text-[#8697C4] dark:text-gray-300 hover:text-[#1A1D2E] dark:hover:text-white hover:bg-[#EDE8F5]/60 dark:hover:bg-[#2A2D3E]/80 font-medium"
                    }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        }
      />

      {/* Global Error Banner */}
      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 flex items-center gap-3 text-xs text-red-600 dark:text-rose-400 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Balanced KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5 mb-6 sm:mb-8">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.title}
              hover
              className="h-full border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex flex-col justify-between p-3 sm:p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
                  <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] truncate">
                    {kpi.title}
                  </span>
                  <div
                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg ${kpi.iconBg} ${kpi.iconColor} flex items-center justify-center shrink-0 shadow-sm`}
                  >
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                </div>

                <div className="flex items-baseline gap-2">
                  <p className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white">
                    {loading ? (
                      <span className="inline-block w-10 h-6 sm:w-16 sm:h-8 bg-[#EDE8F5] dark:bg-[#2A2D3E] animate-pulse rounded-md" />
                    ) : (
                      formatNumber(kpi.value)
                    )}
                  </p>
                </div>
              </div>

              <div className="mt-2.5 pt-2 sm:mt-4 sm:pt-3 border-t border-[#EDE8F5]/80 dark:border-[#2A2D3E]/80 flex items-center justify-between gap-1 text-[10px] sm:text-xs">
                <span className="text-[#8697C4] dark:text-gray-400 font-medium truncate">
                  {kpi.detail}
                </span>
                <span className="hidden sm:inline-block ml-2 shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] border border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
                  {kpi.scope}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Analytics Charts: Platform Growth & Traffic */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#1A1D2E] dark:text-white tracking-tight">
              Platform Growth & Traffic
            </h2>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5 font-medium">
              Daily time-series metrics filtered by {selectedPeriodLabel.toLowerCase()}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Chart A: User Registrations */}
          <AnalyticsTrendChart
            title="User Registrations"
            description="Number of newly registered users over time."
            data={charts.userRegistrations}
            valueKey="count"
            valueLabel="users"
            color="#3D52A0"
            gradientStopColor="#7091E6"
            gradientId="userRegistrationsGradient"
            loading={loading}
            error={error}
            emptyMessage="No new user registrations recorded in this period."
          />

          {/* Chart B: Click Performance */}
          <AnalyticsTrendChart
            title="Click Performance"
            description="Total recorded clicks across all platform links over time."
            data={charts.clickPerformance}
            valueKey="clicks"
            valueLabel="clicks"
            color="#0D9488"
            gradientStopColor="#2DD4BF"
            gradientId="clickPerformanceGradient"
            loading={loading}
            error={error}
            emptyMessage="No click activity recorded across platform links in this period."
          />
        </div>
      </div>

      {/* Quick Access Shortcuts */}
      <div>
        <div className="mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#8697C4] dark:text-[#ADBBDA]">
            Quick Access
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Manage Users shortcut */}
          <Link href="/dashboard/admin/users" className="group">
            <Card
              hover
              className="p-4 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex items-center justify-between transition-all duration-200 group-hover:border-[#7091E6] dark:group-hover:border-[#3D52A0]"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white group-hover:text-[#3D52A0] dark:group-hover:text-[#7091E6] transition-colors">
                    Manage Users
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
                    Inspect user profiles, manage statuses, and apply bans.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-[#8697C4] dark:text-gray-400 group-hover:text-[#3D52A0] dark:group-hover:text-[#ADBBDA]">
                  {formatNumber(totals.totalUsers)}
                </span>
                <ArrowRight className="w-4 h-4 text-[#8697C4] dark:text-gray-400 group-hover:translate-x-1 group-hover:text-[#3D52A0] dark:group-hover:text-[#7091E6] transition-all" />
              </div>
            </Card>
          </Link>

          {/* Manage All Links shortcut */}
          <Link href="/dashboard/admin/links" className="group">
            <Card
              hover
              className="p-4 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] flex items-center justify-between transition-all duration-200 group-hover:border-[#7091E6] dark:group-hover:border-[#3D52A0]"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white group-hover:text-[#3D52A0] dark:group-hover:text-[#7091E6] transition-colors">
                    Manage All Links
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
                    Review short URLs, inspect owners, and deactivate links.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-semibold text-[#8697C4] dark:text-gray-400 group-hover:text-[#3D52A0] dark:group-hover:text-[#ADBBDA]">
                  {formatNumber(totals.totalLinks)}
                </span>
                <ArrowRight className="w-4 h-4 text-[#8697C4] dark:text-gray-400 group-hover:translate-x-1 group-hover:text-[#3D52A0] dark:group-hover:text-[#7091E6] transition-all" />
              </div>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
