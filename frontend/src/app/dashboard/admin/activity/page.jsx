"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Users,
  Link2,
  UserPlus,
  Zap,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Clock,
  Filter,
} from "lucide-react";
import { adminApi } from "../../../../lib/api";
import { DashboardHeader } from "../../../../components/layout/DashboardHeader";
import { AnalyticsTrendChart } from "../../../../components/charts/AnalyticsTrendChart";

// ── Helpers ───────────────────────────────────────────────────────────────

const PERIODS = [
  { label: "7 days", value: "7d" },
  { label: "30 days", value: "30d" },
  { label: "90 days", value: "90d" },
  { label: "All time", value: null },
];

function formatAction(action) {
  const labels = {
    account_registered: "Registered",
    link_created: "Created Link",
    link_deactivated: "Deactivated Link",
    qr_generated: "Generated QR",
    qr_downloaded: "Downloaded QR",
    link_deactivated_by_admin: "Link Deactivated (Admin)",
    account_banned: "Account Banned",
    account_unbanned: "Account Unbanned",
    warning_received: "Warning Issued",
  };
  return labels[action] || action.replace(/_/g, " ");
}

function actionColor(action) {
  if (action.includes("banned") || action.includes("deactivated_by_admin")) return "text-red-500 dark:text-red-400";
  if (action.includes("unbanned")) return "text-emerald-500 dark:text-emerald-400";
  if (action === "qr_downloaded") return "text-teal-600 dark:text-teal-400";
  if (action.includes("warning")) return "text-amber-500 dark:text-amber-400";
  if (action.includes("registered")) return "text-blue-500 dark:text-blue-400";
  if (action.includes("link_created")) return "text-indigo-500 dark:text-indigo-400";
  return "text-[#7091E6] dark:text-[#ADBBDA]";
}

function actionBg(action) {
  if (action.includes("banned") || action.includes("deactivated_by_admin")) return "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/40";
  if (action.includes("unbanned")) return "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/40";
  if (action === "qr_downloaded") return "bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800/40";
  if (action.includes("warning")) return "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/40";
  if (action.includes("registered")) return "bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/40";
  return "bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 border-[#ADBBDA]/30 dark:border-[#3A3D4E]";
}

function relativeTime(date) {
  const diff = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatAbsolute(date) {
  return new Date(date).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

// ── KPI Card ──────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, loading, iconClass }) {
  return (
    <div className="bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/30 dark:border-[#2A2D3E] rounded-2xl p-5 flex items-start gap-4 hover:border-[#7091E6]/40 dark:hover:border-[#7091E6]/30 transition-colors duration-200">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconClass || "bg-[#EDE8F5] dark:bg-[#2A2D3E]"}`}>
        <Icon className="w-5 h-5 text-[#3D52A0] dark:text-[#7091E6]" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide mb-1">{label}</p>
        {loading ? (
          <div className="h-7 w-16 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
        ) : (
          <p className="text-2xl font-bold text-[#1A1D2E] dark:text-white tabular-nums">
            {typeof value === "number" ? value.toLocaleString() : (value ?? "—")}
          </p>
        )}
        {sub && <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA] mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ── Category Bar ──────────────────────────────────────────────────────────

function CategoryBreakdown({ data, loading }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-4 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-32 animate-pulse" />
            <div className="flex-1 h-2 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
            <div className="h-4 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-10 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <p className="text-sm text-[#8697C4] dark:text-[#ADBBDA] text-center py-6">No activity in this period.</p>;
  }

  const max = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="space-y-3">
      {data.map((row) => (
        <div key={row.action} className="flex items-center gap-3 group">
          <span className="text-xs font-medium text-[#3D52A0] dark:text-[#ADBBDA] w-44 shrink-0 truncate">
            {formatAction(row.action)}
          </span>
          <div className="flex-1 h-2 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#7091E6] dark:bg-[#3D52A0] rounded-full transition-all duration-500"
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white tabular-nums w-10 text-right">
            {row.count.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Recent Activity ───────────────────────────────────────────────────────

function RecentActivity({ data, loading, router }) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-3 rounded-xl border border-[#EDE8F5] dark:border-[#2A2D3E] animate-pulse">
            <div className="w-8 h-8 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-lg" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-40" />
              <div className="h-3 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-24" />
            </div>
            <div className="h-3 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded w-16" />
          </div>
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="text-center py-10">
        <Activity className="w-8 h-8 text-[#ADBBDA] mx-auto mb-2" />
        <p className="text-sm text-[#8697C4] dark:text-[#ADBBDA]">No recent activity yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {data.map((row) => {
        const targetId = row.metadata?.targetUserId || row.actor_user_id;
        const primaryPerson =
          row.actor_type === "admin"
            ? row.target_user_name ||
              row.target_user_email ||
              row.metadata?.targetUserEmail ||
              (row.actor_name ? `Admin: ${row.actor_name}` : "Admin action")
            : row.actor_name || row.actor_email || `User #${row.actor_user_id}`;
        const reason = row.metadata?.reason;

        return (
          <div
            key={row.id}
            className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer hover:shadow-sm transition-shadow ${actionBg(row.action)}`}
            onClick={() => targetId && router.push(`/dashboard/admin/users/${targetId}`)}
            title={targetId ? "View customer" : undefined}
          >
            <div className="w-8 h-8 rounded-lg bg-white/60 dark:bg-black/20 flex items-center justify-center shrink-0">
              <Activity className={`w-4 h-4 ${actionColor(row.action)}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#1A1D2E] dark:text-white truncate">
                {primaryPerson}
                {row.actor_type === "admin" && row.actor_name && (row.target_user_name || row.target_user_email || row.metadata?.targetUserEmail) && (
                  <span className="ml-1.5 text-[11px] font-normal text-[#8697C4] dark:text-[#ADBBDA]">
                    (by {row.actor_name})
                  </span>
                )}
              </p>
              <p className={`text-xs font-medium truncate ${actionColor(row.action)}`}>
                {formatAction(row.action)}
                {row.entity_ref ? ` · ${row.entity_ref}` : ""}
                {reason ? ` — ${reason}` : ""}
              </p>
            </div>
            <span className="text-xs text-[#8697C4] dark:text-[#ADBBDA] shrink-0 ml-2" title={formatAbsolute(row.created_at)}>
              {relativeTime(row.created_at)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ── Explorer Table ────────────────────────────────────────────────────────

const ALL_CATEGORIES = [
  { label: "All Events", value: "" },
  { label: "Registered", value: "account_registered" },
  { label: "Link Created", value: "link_created" },
  { label: "Link Deactivated", value: "link_deactivated" },
  { label: "QR Generated", value: "qr_generated" },
  { label: "QR Downloaded", value: "qr_downloaded" },
  { label: "Link Deactivated (Admin)", value: "link_deactivated_by_admin" },
  { label: "Account Banned", value: "account_banned" },
  { label: "Account Unbanned", value: "account_unbanned" },
  { label: "Warning Issued", value: "warning_received" },
];

function ExplorerTable({ period, router }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");
  const limit = 15;

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getActivityExplorer({
        page,
        limit,
        category: category || undefined,
        search: debouncedSearch || undefined,
        period: period || undefined,
      });
      if (res?.data) {
        setRows(res.data.rows || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 0);
      }
    } catch (e) {
      setError("Failed to load activity log.");
    } finally {
      setLoading(false);
    }
  }, [page, category, debouncedSearch, period]);

  useEffect(() => {
    setPage(1);
  }, [category, debouncedSearch, period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="flex-1 min-w-48 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8697C4]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#EDE8F5]/50 dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] rounded-xl text-[#1A1D2E] dark:text-white placeholder-[#8697C4] focus:outline-none focus:ring-2 focus:ring-[#7091E6]/40"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8697C4]" />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="pl-9 pr-8 py-2 text-sm bg-[#EDE8F5]/50 dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] rounded-xl text-[#1A1D2E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7091E6]/40 appearance-none cursor-pointer"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="space-y-2">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-12 bg-[#EDE8F5]/50 dark:bg-[#2A2D3E] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-red-500 text-center py-6">{error}</p>
      ) : rows.length === 0 ? (
        <div className="text-center py-10">
          <Clock className="w-8 h-8 text-[#ADBBDA] mx-auto mb-2" />
          <p className="text-sm text-[#8697C4] dark:text-[#ADBBDA]">No activity matches your filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#ADBBDA]/30 dark:border-[#2A2D3E]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E] bg-[#EDE8F5]/50 dark:bg-[#2A2D3E]/60">
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide">Customer</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide">Event</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide hidden sm:table-cell">Reference</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide hidden md:table-cell">Type</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-[#8697C4] dark:text-[#ADBBDA] uppercase tracking-wide">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {rows.map((row) => {
                const targetId = row.metadata?.targetUserId || row.actor_user_id;
                const displayName =
                  row.actor_type === "admin"
                    ? row.target_user_name || row.target_user_email || row.metadata?.targetUserEmail || row.actor_name || "Admin action"
                    : row.actor_name || `User #${row.actor_user_id}`;
                const displayEmail =
                  row.actor_type === "admin"
                    ? row.target_user_email || row.metadata?.targetUserEmail || (row.actor_name ? `Admin: ${row.actor_name}` : row.actor_email)
                    : row.actor_email;

                return (
                <tr
                  key={row.id}
                  className="hover:bg-[#EDE8F5]/40 dark:hover:bg-[#2A2D3E]/60 transition-colors cursor-pointer"
                  onClick={() => targetId && router.push(`/dashboard/admin/users/${targetId}`)}
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#1A1D2E] dark:text-white truncate max-w-[160px]">
                      {displayName}
                    </div>
                    <div className="text-xs text-[#8697C4] dark:text-[#ADBBDA] truncate max-w-[160px]">
                      {displayEmail}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${actionColor(row.action)}`}>
                      {formatAction(row.action)}
                    </span>
                    {row.metadata?.reason && (
                      <p className="text-[11px] text-[#8697C4] dark:text-[#ADBBDA] truncate max-w-[220px] mt-0.5" title={row.metadata.reason}>
                        {row.metadata.reason}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className="font-mono text-xs text-[#8697C4] dark:text-[#ADBBDA]">
                      {row.entity_ref || "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <span className="text-xs capitalize text-[#8697C4] dark:text-[#ADBBDA]">
                      {row.actor_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-xs text-[#8697C4] dark:text-[#ADBBDA]" title={formatAbsolute(row.created_at)}>
                      {relativeTime(row.created_at)}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA]">
            {total.toLocaleString()} total events
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-lg border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#8697C4] hover:text-[#3D52A0] hover:border-[#7091E6]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-[#8697C4] dark:text-[#ADBBDA] tabular-nums px-2">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#8697C4] hover:text-[#3D52A0] hover:border-[#7091E6]/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────

export default function CustomerActivityPage() {
  const router = useRouter();
  const [period, setPeriod] = useState("30d");

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [trend, setTrend] = useState([]);
  const [trendLoading, setTrendLoading] = useState(true);

  const [breakdown, setBreakdown] = useState([]);
  const [breakdownLoading, setBreakdownLoading] = useState(true);

  const [recent, setRecent] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    setOverviewLoading(true);
    setTrendLoading(true);
    setBreakdownLoading(true);
    setRecentLoading(true);

    const pArg = period || undefined;

    const [ovRes, trRes, brRes, reRes] = await Promise.allSettled([
      adminApi.getActivityOverview(pArg),
      adminApi.getActivityTrend(pArg),
      adminApi.getActivityBreakdown(pArg),
      adminApi.getRecentActivity(10),
    ]);

    if (ovRes.status === "fulfilled" && ovRes.value?.data) setOverview(ovRes.value.data);
    setOverviewLoading(false);

    if (trRes.status === "fulfilled" && trRes.value?.data) setTrend(trRes.value.data);
    setTrendLoading(false);

    if (brRes.status === "fulfilled" && brRes.value?.data) setBreakdown(brRes.value.data);
    setBreakdownLoading(false);

    if (reRes.status === "fulfilled" && reRes.value?.data) setRecent(reRes.value.data);
    setRecentLoading(false);
  }, [period]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const selectedPeriodLabel = PERIODS.find((p) => p.value === period)?.label || "All time";

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full">
      {/* Header */}
      <DashboardHeader
        title="Customer Activity"
        subtitle="Track actions performed by authenticated customers."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Period selector */}
            <div className="flex items-center gap-1 bg-[#EDE8F5]/70 dark:bg-[#2A2D3E] rounded-xl p-1 border border-[#ADBBDA]/30 dark:border-[#3A3D4E]">
              {PERIODS.map((p) => (
                <button
                  key={String(p.value)}
                  onClick={() => setPeriod(p.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 ${
                    period === p.value
                      ? "bg-[#3D52A0] text-white shadow-sm"
                      : "text-[#3D52A0]/70 dark:text-gray-300 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              onClick={fetchAll}
              className="p-2 rounded-xl border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[#8697C4] hover:text-[#3D52A0] hover:border-[#7091E6]/40 dark:hover:text-white transition-colors"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={Users}
          label="Active Customers"
          value={overview?.activeCustomers}
          sub={`in ${selectedPeriodLabel}`}
          loading={overviewLoading}
        />
        <KpiCard
          icon={Activity}
          label="Total Events"
          value={overview?.totalActivities}
          sub={`in ${selectedPeriodLabel}`}
          loading={overviewLoading}
        />
        <KpiCard
          icon={UserPlus}
          label="New Customers"
          value={overview?.newCustomers}
          sub={`registered in period`}
          loading={overviewLoading}
        />
        <KpiCard
          icon={Link2}
          label="Links Created"
          value={overview?.linksCreated}
          sub={`in ${selectedPeriodLabel}`}
          loading={overviewLoading}
        />
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Trend Chart */}
        <AnalyticsTrendChart
          title="Activity Trend"
          description="Total events recorded per day"
          data={trend}
          valueKey="count"
          valueLabel="events"
          color="#3D52A0"
          gradientStopColor="#7091E6"
          gradientId="activityTrendGradient"
          loading={trendLoading}
          emptyMessage="No activity recorded in this period."
          className="h-full rounded-2xl border-[#ADBBDA]/30 dark:border-[#2A2D3E]"
        />

        {/* Category Breakdown */}
        <div className="bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/30 dark:border-[#2A2D3E] rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white mb-1">Event Breakdown</h3>
            <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA] mb-4">Events by type in {selectedPeriodLabel.toLowerCase()}</p>
          </div>
          <CategoryBreakdown data={breakdown} loading={breakdownLoading} />
        </div>
      </section>

      {/* Recent Activity */}
      <section className="bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/30 dark:border-[#2A2D3E] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white">Recent Activity</h3>
            <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA] mt-0.5">Last 10 events across all customers</p>
          </div>
          <Zap className="w-4 h-4 text-[#ADBBDA]" />
        </div>
        <RecentActivity data={recent} loading={recentLoading} router={router} />
      </section>

      {/* Activity Explorer */}
      <section className="bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/30 dark:border-[#2A2D3E] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white">Activity Explorer</h3>
            <p className="text-xs text-[#8697C4] dark:text-[#ADBBDA] mt-0.5">Search and filter the full activity log</p>
          </div>
          <Clock className="w-4 h-4 text-[#ADBBDA]" />
        </div>
        <ExplorerTable period={period} router={router} />
      </section>
    </div>
  );
}
