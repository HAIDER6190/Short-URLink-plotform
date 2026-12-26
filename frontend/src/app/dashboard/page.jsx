"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, ChevronRight, TrendingUp } from "lucide-react";
import { DashboardHeader } from "../../components/layout/DashboardHeader";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { ClickChart } from "../../components/charts/ClickChart";
import { MiniSparkline } from "../../components/charts/MiniSparkline";
import { ComparisonBadge, getComparisonTone } from "../../components/charts/ComparisonBadge";
import { CopyButton } from "../../components/common/CopyButton";
import { EmptyState } from "../../components/common/EmptyState";
import { TableSkeleton } from "../../components/ui/TableSkeleton";
import { analyticsApi } from "../../lib/api";
import { formatNumber, linkStatus } from "../../lib/utils";
import { useAuth } from "../../context/AuthContext";

function getReportingTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// ── Card Sizing Config (adjust left card or each right card independently) ──
const KPI_GRID_GAP_PX = 14; // Horizontal gap (px) between left & right columns on md+

const MOBILE_KPI_SPLIT = {
  left: "46%", // Left Total Links width on <768px screens
  right: "54%", // Right stack width on <768px screens
  gapPx: 8, // Gap (px) between columns on <768px screens
};

const LEFT_CARD_SIZE = {
  width: "57%", // Left Total Links width ("57%", "520px", etc.)
  height: "245px", // Left Total Links height ("245px", "180px", "auto", etc.)
};

const RIGHT_CARDS_SIZE = {
  columnWidth: "42%", // Right stack width ("42%", "340px", etc.)
  totalClicks: { width: "100%", height: "76px" }, // 1st right card ("Total Clicks")
  recentClicks: { width: "100%", height: "76px" }, // 2nd right card ("Recent Clicks (24h)")
  weeklyClicks: { width: "100%", height: "76px" }, // 3rd right card ("Weekly Clicks (7d)")
};

function buildKpiGridColumns(leftWidth, rightWidth, gapPx = KPI_GRID_GAP_PX) {
  const left = String(leftWidth || "58%").trim();
  const right = String(rightWidth || "42%").trim();

  if (left.endsWith("%") && right.endsWith("%")) {
    const lPct = parseFloat(left);
    const rPct = parseFloat(right);
    if (Number.isFinite(lPct) && Number.isFinite(rPct)) {
      if (lPct + rPct > 100) {
        return `minmax(0, ${lPct}fr) minmax(0, ${rPct}fr)`;
      }
      const halfGap = gapPx / 2;
      return `minmax(0, calc(${lPct}% - ${halfGap}px)) minmax(0, calc(${rPct}% - ${halfGap}px))`;
    }
  }

  const resolveTrack = (val) =>
    val.endsWith("%") ? `calc(${val} - ${gapPx / 2}px)` : val;

  return `minmax(0, ${resolveTrack(left)}) minmax(0, ${resolveTrack(right)})`;
}

export default function DashboardOverviewPage() {
  const router = useRouter();
  const { backendUser } = useAuth();
  const isAdmin = backendUser?.role === "admin";

  const [period, setPeriod] = useState("30d");
  const [loadedPeriod, setLoadedPeriod] = useState(null);
  const [overview, setOverview] = useState(null);
  const [clickTrend, setClickTrend] = useState([]);
  const [clickTrends, setClickTrends] = useState(null);
  const [topLinks, setTopLinks] = useState([]);
  const [topLinksStatus, setTopLinksStatus] = useState("all");
  const [topLinksLoaded, setTopLinksLoaded] = useState(false);
  const [topLinksLoading, setTopLinksLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState(null);

  const reqCounterRef = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isAdmin) {
      router.replace("/dashboard/admin");
      return;
    }

    let cancelled = false;
    const reqId = ++reqCounterRef.current;
    const tz = getReportingTimezone();

    (async () => {
      try {
        const [ovRes, clicksRes, trendsRes] = await Promise.allSettled([
          analyticsApi.getOverview({ period, tz }),
          analyticsApi.getDailyClicks(period),
          analyticsApi.getTrends({ period, tz }),
        ]);

        if (cancelled || reqId !== reqCounterRef.current) return;

        const results = [ovRes, clicksRes, trendsRes];
        if (results.every((result) => result.status === "rejected")) {
          const reason = results.find((result) => result.status === "rejected")?.reason;
          setError(reason?.message || "Failed to load dashboard metrics.");
        } else {
          setError(null);
        }

        if (ovRes.status === "fulfilled" && ovRes.value?.data) {
          setOverview(ovRes.value.data);
        }
        if (clicksRes.status === "fulfilled" && clicksRes.value?.data?.clicks) {
          setClickTrend(clicksRes.value.data.clicks);
        }
        if (trendsRes.status === "fulfilled" && trendsRes.value?.data) {
          setClickTrends(trendsRes.value.data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Failed to load dashboard metrics.");
        }
      } finally {
        if (!cancelled && reqId === reqCounterRef.current) {
          setLoadedPeriod(period);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [period, isAdmin, router]);

  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await analyticsApi.getTopLinks(5, "all");
        if (!cancelled && res?.data?.links) {
          setTopLinks(res.data.links);
        }
      } catch (err) {
        console.error("Failed to load top links:", err);
      } finally {
        if (!cancelled) {
          setTopLinksLoaded(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const handleStatusChange = async (newStatus) => {
    setTopLinksStatus(newStatus);
    setTopLinksLoading(true);
    try {
      const res = await analyticsApi.getTopLinks(5, newStatus);
      if (res?.data?.links) {
        setTopLinks(res.data.links);
      }
    } catch (err) {
      console.error("Failed to load top links:", err);
    } finally {
      setTopLinksLoading(false);
    }
  };

  const linkCreationTrend = overview?.linkCreationTrend || null;
  const recentClickTrend = overview?.recentClickTrend || null;
  const weeklyClickTrend = overview?.weeklyClickTrend || null;
  const monthlyClickTrend = overview?.monthlyClickTrend || null;
  const periodDays = Number(
    clickTrends?.days ||
    linkCreationTrend?.days ||
    (period === "7d" ? 7 : period === "90d" ? 90 : 30)
  );

  const linkCurrent = Number(linkCreationTrend?.currentTotal ?? 0);
  const linkPrevious = Number(linkCreationTrend?.previousTotal ?? 0);
  const linkTrendTone = getComparisonTone({
    currentTotal: linkCurrent,
    previousTotal: linkPrevious,
    scale: "relative",
  });

  if (isAdmin) {
    return null;
  }

  const loading = loadedPeriod !== period;
  const tableLoading = !topLinksLoaded || topLinksLoading;
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

  return (
    <div>
      <DashboardHeader
        title="Workspace Overview"
        subtitle="Real-time traffic signals, aggregated clicks, and link status."
      />

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* Asymmetric Two-Column KPI Grid across all viewports (MOBILE_KPI_SPLIT on <md, LEFT_CARD_SIZE / RIGHT_CARDS_SIZE on md+) */}
      <div
        style={{
          "--kpi-mobile-cols": buildKpiGridColumns(
            MOBILE_KPI_SPLIT.left,
            MOBILE_KPI_SPLIT.right,
            MOBILE_KPI_SPLIT.gapPx
          ),
          "--kpi-cols": buildKpiGridColumns(
            LEFT_CARD_SIZE.width,
            RIGHT_CARDS_SIZE.columnWidth
          ),
          "--kpi-left-h": LEFT_CARD_SIZE.height,
        }}
        className="grid [grid-template-columns:var(--kpi-mobile-cols)] md:[grid-template-columns:var(--kpi-cols)] items-stretch md:items-start gap-2 md:gap-[14px] mb-6"
      >
        {/* Left Column: Total Links Hero Card with Daily Creation Trend Chart */}
        <Card className="relative overflow-hidden min-h-0 md:h-[var(--kpi-left-h)] p-3 sm:p-5 md:px-6 md:py-4 border border-[#ADBBDA]/45 dark:border-[#2A2D3E] flex flex-col justify-between min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-3">
            <span className="text-sm sm:text-lg font-semibold text-[#3D52A0] dark:text-[#ADBBDA] tracking-tight">
              Total Links
            </span>

            {loading ? (
              <span className="inline-block w-14 sm:w-16 h-4 sm:h-5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-full animate-pulse shrink-0" />
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-medium border bg-emerald-50/90 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50 tabular-nums shrink-0">
                {formatNumber(overview?.activeLinks || 0)} active
              </span>
            )}
          </div>

          <div className="my-auto py-1.5">
            <p className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-white tabular-nums leading-none">
              {loading ? (
                <span className="inline-block w-16 sm:w-24 h-8 sm:h-11 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-xl animate-pulse" />
              ) : (
                formatNumber(overview?.totalLinks || 0)
              )}
            </p>

            <div className="mt-2 sm:mt-2.5 flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5 text-[11px] sm:text-sm leading-tight">
              {loading ? (
                <span className="inline-block w-24 sm:w-40 h-4 sm:h-5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
              ) : (
                <>
                  <ComparisonBadge
                    variant="inline"
                    scale="relative"
                    currentTotal={linkCurrent}
                    previousTotal={linkPrevious}
                    periodDays={periodDays}
                  />
                  <span className="font-medium text-[#64748B] dark:text-slate-400">
                    vs prev {periodDays}d
                  </span>
                  {(linkCurrent > 0 || linkPrevious > 0) && (
                    <span className="hidden sm:inline text-[11px] font-medium text-[#8697C4] dark:text-slate-400 tabular-nums">
                      ({formatNumber(linkCurrent)} created vs {formatNumber(linkPrevious)} prev)
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="pt-1">
            <MiniSparkline
              variant="large"
              previousValue={linkPrevious}
              currentValue={linkCurrent}
              tone={linkTrendTone}
              loading={loading}
              ariaLabel={`Single-direction link creation trend over the last ${periodDays} days (${linkCurrent} created vs ${linkPrevious} previous)`}
            />
          </div>
        </Card>

        {/* Right Column: Three Independently Sized Horizontal Click Cards with Directional Sparklines */}
        <div className="flex flex-col gap-1.5 md:gap-2 min-w-0">
          {[
            {
              key: "total-clicks",
              title: "Total Clicks",
              size: RIGHT_CARDS_SIZE.totalClicks,
              badgeNote:
                monthlyClickTrend !== null
                  ? `${formatNumber(monthlyClickTrend?.currentTotal || 0)} in 30d`
                  : null,
              value: overview?.totalClicks ?? 0,
              trend: monthlyClickTrend,
              periodDays: 30,
              periodLabel: "30d",
              compareLabel: "vs prev 30d",
              ariaLabel: "30-day directional click comparison trend",
            },
            {
              key: "recent-clicks",
              title: "Recent Clicks (24h)",
              size: RIGHT_CARDS_SIZE.recentClicks,
              value: recentClickTrend?.currentTotal ?? overview?.clicksLast24Hours ?? 0,
              trend: recentClickTrend,
              periodDays: 1,
              periodLabel: "24h",
              compareLabel: "vs prev 24h",
              ariaLabel: "24-hour directional click comparison trend",
            },
            {
              key: "weekly-clicks",
              title: "Weekly Clicks (7d)",
              size: RIGHT_CARDS_SIZE.weeklyClicks,
              value: weeklyClickTrend?.currentTotal ?? overview?.clicksLast7Days ?? 0,
              trend: weeklyClickTrend,
              periodDays: 7,
              periodLabel: "7d",
              compareLabel: "vs prev 7d",
              ariaLabel: "7-day directional click comparison trend",
            },
          ].map((metric) => {
            const currVal = Number(metric.trend?.currentTotal ?? 0);
            const prevVal = Number(metric.trend?.previousTotal ?? 0);
            const metricTone = getComparisonTone({
              currentTotal: currVal,
              previousTotal: prevVal,
              scale: "relative",
            });

            return (
              <Card
                key={metric.key}
                style={{
                  "--card-w": metric.size.width,
                  "--card-h": metric.size.height,
                }}
                className="w-full min-h-[64px] md:min-h-0 md:h-[var(--card-h)] md:w-[var(--card-w)] max-w-full px-2.5 py-1.5 sm:px-4 sm:py-1.5 border border-[#ADBBDA]/45 dark:border-[#2A2D3E] flex flex-col justify-between gap-1 min-w-0"
              >
                <div className="flex items-baseline justify-between gap-1.5 min-w-0">
                  <p className="text-[11px] sm:text-xs font-bold text-[#1E293B] dark:text-slate-200 truncate">
                    {metric.title}
                  </p>
                  {metric.badgeNote && !loading && (
                    <span className="text-[10px] font-medium text-[#8697C4] dark:text-slate-400 tabular-nums shrink-0">
                      {metric.badgeNote}
                    </span>
                  )}
                </div>

                <div className="flex items-end justify-between gap-1.5 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-lg sm:text-[22px] font-extrabold tracking-tight text-[#0F172A] dark:text-white tabular-nums leading-none">
                      {loading ? (
                        <span className="inline-block w-10 sm:w-14 h-5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-md animate-pulse" />
                      ) : (
                        formatNumber(metric.value)
                      )}
                    </p>

                    <div className="mt-0.5 sm:mt-1 flex items-center gap-x-1 gap-y-0 flex-wrap text-[10px] sm:text-[11px] leading-tight">
                      {loading ? (
                        <span className="inline-block w-20 sm:w-28 h-3.5 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
                      ) : (
                        <>
                          <ComparisonBadge
                            variant="inline"
                            scale="relative"
                            currentTotal={currVal}
                            previousTotal={prevVal}
                            periodDays={metric.periodDays}
                            periodLabel={metric.periodLabel}
                          />
                          <span className="font-medium text-[#64748B] dark:text-slate-400 whitespace-nowrap">
                            {metric.compareLabel}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    <MiniSparkline
                      variant="compact"
                      previousValue={prevVal}
                      currentValue={currVal}
                      tone={metricTone}
                      loading={loading}
                      ariaLabel={metric.ariaLabel}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Main Chart Section */}
      <Card className="mb-8 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
                Click Volume Dynamics
              </h3>
              {!loading && clickTrends && (
                <ComparisonBadge
                  currentTotal={clickTrends.currentTotal ?? 0}
                  previousTotal={clickTrends.previousTotal ?? 0}
                  percentageChange={clickTrends.percentageChange ?? null}
                  changeType={clickTrends.changeType ?? "no_change"}
                  periodDays={periodDays}
                  showSuffix
                />
              )}
            </div>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5 font-medium">
              Daily click aggregation across all active links.
            </p>
          </div>

          {/* Period selector */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold">
            {["7d", "30d", "90d"].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg transition-all ${period === p
                  ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                  : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <ClickChart data={clickTrend} period={period} className="mt-4" />
      </Card>

      {/* Top Performing Links Table */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
          <div>
            <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white tracking-tight">
              Top Performing Links
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-0.5">
              Your highest traffic links ordered by all-time click volume.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter Tabs */}
            <div className="inline-flex items-center p-1 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded-xl border border-[#ADBBDA]/30 dark:border-[#3A3D4E] text-xs font-semibold">
              {[
                { id: "all", label: "All" },
                { id: "active", label: "Active" },
                { id: "expired", label: "Expired" },
                { id: "inactive", label: "Deactivated" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleStatusChange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all text-xs ${topLinksStatus === tab.id
                    ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                    : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Link href="/dashboard/links">
              <Button variant="ghost" size="sm" className="gap-1">
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        {!tableLoading && topLinks.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={
                topLinksStatus === "active"
                  ? "No active links found"
                  : topLinksStatus === "expired"
                    ? "No expired links found"
                    : topLinksStatus === "inactive"
                      ? "No deactivated links found"
                      : "No links created yet"
              }
              description={
                topLinksStatus !== "all"
                  ? `You have no ${topLinksStatus === "inactive" ? "deactivated" : topLinksStatus} links in your account.`
                  : "Create your first link to start capturing click and device analytics."
              }
              actionText={topLinksStatus !== "all" ? "Show All Links" : "Create Link"}
              onAction={topLinksStatus !== "all" ? () => handleStatusChange("all") : undefined}
              actionHref={topLinksStatus === "all" ? "/dashboard/links/create" : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EDE8F5]/70 dark:bg-[#222638] border-b border-[#ADBBDA]/40 dark:border-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] uppercase tracking-wider font-semibold text-[11px]">
                  <th className="py-3.5 px-6 sticky left-0 z-20 bg-[#EDE8F5] dark:bg-[#222638] border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E] min-w-[210px]">
                    Short Link
                  </th>
                  <th className="py-3.5 px-6">Original Destination</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6 text-right">Total Clicks</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
                {tableLoading ? (
                  <TableSkeleton
                    rows={5}
                    label="Loading top links"
                    columns={[
                      {
                        variant: "code",
                        width: "w-24",
                        sticky: true,
                        cellClassName: "py-4 px-6 min-w-[210px]",
                      },
                      { width: "w-48", cellClassName: "py-4 px-6" },
                      { variant: "pill", width: "w-16", cellClassName: "py-4 px-6" },
                      { width: "w-12", align: "right", cellClassName: "py-4 px-6" },
                      { variant: "action", width: "w-20", align: "right", cellClassName: "py-4 px-6" },
                    ]}
                  />
                ) : (
                  topLinks.map((link) => {
                    const fullShortUrl = `${baseUrl}/${link.shortCode}`;
                    const status = linkStatus(link, now);
                    return (
                      <tr
                        key={link.shortCode}
                        className="group hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]/60 transition-colors"
                      >
                        <td className="py-4 px-6 font-mono font-bold text-[#3D52A0] dark:text-[#7091E6] sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F5F3FA] dark:group-hover:bg-[#242738] border-r border-[#EDE8F5] dark:border-[#2A2D3E] transition-colors whitespace-nowrap min-w-[210px]">
                          <div className="flex items-center justify-between gap-3">
                            <span className="truncate">{link.shortCode}</span>
                            <CopyButton text={fullShortUrl} iconOnly />
                          </div>
                        </td>
                        <td className="py-4 px-6 text-[#1A1D2E] dark:text-gray-300 max-w-xs truncate font-mono text-[11px]">
                          <a
                            href={link.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-[#7091E6] hover:underline flex items-center gap-1"
                          >
                            <span className="truncate">{link.originalUrl}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 text-[#8697C4] dark:text-gray-400" />
                          </a>
                        </td>
                        <td className="py-4 px-6 whitespace-nowrap">
                          <Badge variant={status.variant} size="sm">
                            {status.label}
                          </Badge>
                        </td>
                        <td className="py-4 px-6 text-right font-bold text-[#1A1D2E] dark:text-white">
                          {formatNumber(link.totalClicks)}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <Link href={`/dashboard/analytics?code=${link.shortCode}`}>
                            <Button variant="ghost" size="sm" className="gap-1 text-xs">
                              <TrendingUp className="w-3.5 h-3.5" />
                              <span>Analytics</span>
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
