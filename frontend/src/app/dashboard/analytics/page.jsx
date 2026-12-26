"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Smartphone,
  Globe2,
  MapPin,
  Cpu,
  Compass,
  Folder,
  Link2,
  X,
  QrCode,
  ExternalLink,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Card } from "../../../components/ui/Card";
import { PerformanceTrendsChart } from "../../../components/charts/PerformanceTrendsChart";
import { PeakClickActivityCard } from "../../../components/charts/PeakClickActivityCard";
import { BreakdownList } from "../../../components/charts/BreakdownList";
import { analyticsApi, folderApi, urlApi } from "../../../lib/api";

const PERIOD_OPTIONS = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
];

function getReportingTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function AnalyticsContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";

  // Shared filter state
  const [period, setPeriod] = useState("30d");
  const [folderId, setFolderId] = useState("all");
  const [selectedCode, setSelectedCode] = useState(initialCode);
  const [comparePrevious, setComparePrevious] = useState(true);

  // Selector options
  const [userLinks, setUserLinks] = useState([]);
  const [folders, setFolders] = useState([]);

  // Analytics sections state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [trendsError, setTrendsError] = useState(null);
  const [peakError, setPeakError] = useState(null);

  const [trendsData, setTrendsData] = useState(null);
  const [peakData, setPeakData] = useState(null);
  const [devicesData, setDevicesData] = useState(null);
  const [sourcesData, setSourcesData] = useState([]);
  const [countriesData, setCountriesData] = useState([]);

  const reqCounterRef = useRef(0);

  // Sync URL query ?code=... if navigated from My Links
  useEffect(() => {
    if (initialCode) {
      setSelectedCode(initialCode);
      setFolderId("all");
    }
  }, [initialCode]);

  // Load folder and link selector options once on mount
  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([urlApi.listUrls(), folderApi.list()]).then(
      ([linksRes, foldersRes]) => {
        if (cancelled) return;
        if (linksRes.status === "fulfilled" && linksRes.value?.data) {
          setUserLinks(linksRes.value.data);
        }
        if (foldersRes.status === "fulfilled" && foldersRes.value?.data) {
          setFolders(foldersRes.value.data.folders || []);
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, []);

  // Filter Link dropdown options strictly within the chosen Folder so
  // users can never combine conflicting folder + link filters in the UI
  const availableLinks = useMemo(() => {
    if (folderId === "all") return userLinks;
    if (folderId === "uncategorized") {
      return userLinks.filter((l) => !l.folderId);
    }
    return userLinks.filter((l) => String(l.folderId || "") === String(folderId));
  }, [userLinks, folderId]);

  const selectedLinkObj = useMemo(
    () => userLinks.find((l) => l.shortCode === selectedCode) || null,
    [userLinks, selectedCode]
  );

  const handleFolderChange = (nextFolderId) => {
    setFolderId(nextFolderId);

    // If a specific link is currently selected, clear it unless it lives inside the newly selected folder
    if (selectedCode) {
      if (nextFolderId === "all") return;
      const target = userLinks.find((l) => l.shortCode === selectedCode);
      if (!target) {
        setSelectedCode("");
        return;
      }
      if (nextFolderId === "uncategorized" && target.folderId !== null) {
        setSelectedCode("");
      } else if (
        nextFolderId !== "uncategorized" &&
        String(target.folderId || "") !== String(nextFolderId)
      ) {
        setSelectedCode("");
      }
    }
  };

  const loadAnalytics = useCallback(async () => {
    const reqId = ++reqCounterRef.current;
    const tz = getReportingTimezone();
    const sharedFilters = {
      period,
      folderId,
      shortCode: selectedCode || null,
      tz,
    };

    setLoading(true);
    setError(null);
    setTrendsError(null);
    setPeakError(null);

    const [trendsRes, peakRes, devRes, srcRes, countryRes] = await Promise.allSettled([
      analyticsApi.getTrends(sharedFilters),
      analyticsApi.getPeakActivity(sharedFilters),
      analyticsApi.getDeviceAnalytics(period, {
        folderId,
        shortCode: selectedCode || null,
        tz,
      }),
      analyticsApi.getTrafficSources(period, {
        folderId,
        shortCode: selectedCode || null,
        tz,
      }),
      analyticsApi.getCountryAnalytics(period, {
        folderId,
        shortCode: selectedCode || null,
        tz,
      }),
    ]);

    if (reqId !== reqCounterRef.current) return;

    const results = [trendsRes, peakRes, devRes, srcRes, countryRes];
    if (results.every((r) => r.status === "rejected")) {
      const firstErr = results.find((r) => r.status === "rejected")?.reason;
      setError(firstErr?.message || "Failed to load analytics data.");
    }

    if (trendsRes.status === "fulfilled") {
      setTrendsData(trendsRes.value?.data || null);
    } else {
      setTrendsError(trendsRes.reason?.message || "Could not load performance trends.");
    }

    if (peakRes.status === "fulfilled") {
      setPeakData(peakRes.value?.data || null);
    } else {
      setPeakError(peakRes.reason?.message || "Could not load peak click activity.");
    }

    if (devRes.status === "fulfilled") {
      setDevicesData(devRes.value?.data || null);
    }

    if (srcRes.status === "fulfilled") {
      setSourcesData(srcRes.value?.data?.sources || []);
    }

    if (countryRes.status === "fulfilled") {
      setCountriesData(countryRes.value?.data?.countries || []);
    }

    setLoading(false);
  }, [period, folderId, selectedCode]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const hasCustomFilter = folderId !== "all" || Boolean(selectedCode);

  const handleResetFilters = () => {
    setFolderId("all");
    setSelectedCode("");
  };

  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader
        title="Traffic Analytics"
        subtitle="Performance trends, peak click timing, and privacy-first visitor breakdowns."
        showCreateLink={false}
      />

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* Shared Filter Bar: Date Range, Folder Filter, Link Filter */}
      <Card className="p-3 sm:p-4 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
          {/* Folder & Individual Link Selectors (side-by-side on mobile & desktop) */}
          <div className="w-full lg:w-auto lg:flex-1 grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 min-w-0">
            {/* Folder filter */}
            <div className="relative min-w-0 sm:w-48 lg:w-52">
              <Folder className="w-3.5 h-3.5 text-[#8697C4] dark:text-gray-400 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={folderId}
                onChange={(e) => handleFolderChange(e.target.value)}
                aria-label="Filter analytics by folder"
                className="w-full bg-[#EDE8F5]/45 dark:bg-[#2A2D3E]/70 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl pl-7 sm:pl-9 pr-2 sm:pr-3 py-2 text-[11px] sm:text-xs font-medium text-[#1A1D2E] dark:text-white outline-none focus:border-[#7091E6] truncate"
              >
                <option value="all">All Folders</option>
                <option value="uncategorized">Uncategorized</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.linkCount})
                  </option>
                ))}
              </select>
            </div>

            {/* Individual Link filter */}
            <div className="relative min-w-0 sm:flex-1 sm:max-w-xs">
              <Link2 className="w-3.5 h-3.5 text-[#8697C4] dark:text-gray-400 absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedCode}
                onChange={(e) => setSelectedCode(e.target.value)}
                aria-label="Filter analytics by link"
                className="w-full bg-[#EDE8F5]/45 dark:bg-[#2A2D3E]/70 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl pl-7 sm:pl-9 pr-2 sm:pr-3 py-2 text-[11px] sm:text-xs font-medium text-[#1A1D2E] dark:text-white outline-none focus:border-[#7091E6] truncate"
              >
                <option value="">
                  {folderId === "all" ? "All Links" : "All links in folder"}
                </option>
                {availableLinks.map((l) => (
                  <option key={l.shortCode} value={l.shortCode}>
                    /{l.shortCode} — {l.originalUrl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasCustomFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="order-3 lg:order-2 inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          {/* Date Range Segmented Control */}
          <div className="order-2 lg:order-3 inline-flex items-center p-1 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-[11px] sm:text-xs font-semibold shrink-0">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                  period === opt.id
                    ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                    : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Active Individual Link Banner */}
      {selectedCode && (
        <div className="p-4 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#7091E6]/50 dark:border-[#2A2D3E] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] uppercase font-bold text-[#7091E6] tracking-wider">
                Filtered Link:
              </span>
              <span className="font-mono font-bold text-sm text-[#3D52A0] dark:text-[#ADBBDA]">
                /{selectedCode}
              </span>
              {selectedLinkObj?.folderName && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]">
                  {selectedLinkObj.folderName}
                </span>
              )}
            </div>
            {selectedLinkObj?.originalUrl && (
              <a
                href={selectedLinkObj.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#8697C4] dark:text-gray-400 hover:underline hover:text-[#7091E6] truncate max-w-xl mt-0.5"
              >
                <span className="truncate">{selectedLinkObj.originalUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedCode("")}
            className="text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:underline shrink-0 self-start sm:self-auto"
          >
            Show all links
          </button>
        </div>
      )}

      {/* Section 1: Performance Trends */}
      <PerformanceTrendsChart
        data={trendsData}
        comparePrevious={comparePrevious}
        onToggleCompare={setComparePrevious}
        loading={loading}
        error={trendsError}
      />

      {/* Section 2: Peak Click Activity */}
      <PeakClickActivityCard
        data={peakData}
        loading={loading}
        error={peakError}
      />

      {/* Existing Privacy-First Breakdowns (scoped by shared filters, 2-column grid on mobile & desktop) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:gap-6 items-stretch">
        {[
          {
            key: "channels",
            title: "Access Channels",
            subtitle: "Direct URL clicks vs QR code scans",
            icon: QrCode,
            items: devicesData?.channels,
            emptyMessage: "No channel access data captured for this period.",
          },
          {
            key: "sources",
            title: "Traffic Sources",
            subtitle: "Normalized referrer hostnames & Direct / Unknown",
            icon: Compass,
            items: sourcesData,
            emptyMessage: "No referral traffic captured for this period.",
          },
          {
            key: "devices",
            title: "Device Breakdown",
            subtitle: "Desktop, Mobile, Tablet & Unknown",
            icon: Smartphone,
            items: devicesData?.deviceTypes,
            emptyMessage: "No device data captured for this period.",
          },
          {
            key: "os",
            title: "Operating Systems",
            subtitle: "Windows, iOS, macOS, Android, Linux",
            icon: Cpu,
            items: devicesData?.os,
            emptyMessage: "No operating system data captured for this period.",
          },
          {
            key: "browsers",
            title: "Browser Distribution",
            subtitle: "Chrome, Safari, Firefox, Edge, etc.",
            icon: Globe2,
            items: devicesData?.browsers,
            emptyMessage: "No browser distribution data captured for this period.",
          },
          {
            key: "countries",
            title: "Top Countries",
            subtitle: "Country-level origin (zero IP storage)",
            icon: MapPin,
            items: countriesData,
            emptyMessage: "No country data captured for this period.",
          },
        ].map((card) => {
          const IconComponent = card.icon;
          return (
            <Card
              key={card.key}
              className={`${
                card.fullSpan ? "col-span-2" : ""
              } p-3.5 sm:p-5 md:p-6 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] min-w-0 flex flex-col`}
            >
              <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 mb-3 pb-2.5 sm:mb-5 sm:pb-3 border-b border-[#EDE8F5] dark:border-[#2A2D3E] min-w-0">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] flex items-center justify-center shrink-0">
                  <IconComponent className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-[#1A1D2E] dark:text-white leading-snug">
                    {card.title}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-[#8697C4] dark:text-gray-400 leading-snug mt-0.5">
                    {card.subtitle}
                  </p>
                </div>
              </div>
              <div className="flex-1 flex flex-col justify-center min-w-0">
                <BreakdownList items={card.items} emptyMessage={card.emptyMessage} />
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
        </div>
      }
    >
      <AnalyticsContent />
    </Suspense>
  );
}
