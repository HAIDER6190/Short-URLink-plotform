"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  Filter,
  AlertTriangle,
  Power,
  ExternalLink,
  CheckCircle2,
  Link2Off,
} from "lucide-react";
import { DashboardHeader } from "../../../../components/layout/DashboardHeader";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import { CopyButton } from "../../../../components/common/CopyButton";
import { TableSkeleton } from "../../../../components/ui/TableSkeleton";
import { adminApi } from "../../../../lib/api";
import { formatDate, formatDateTime, formatNumber, linkStatus } from "../../../../lib/utils";

export default function AdminLinksPage() {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pendingLink, setPendingLink] = useState(null);
  const [deactivateReason, setDeactivateReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [now, setNow] = useState(() => Date.now());

  const DEACTIVATION_PRESETS = [
    "Policy violation",
    "Spam or abusive behavior",
    "Phishing or malicious destination",
    "Misleading or broken destination",
  ];

  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

  const loadLinks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUrls();
      setLinks(res?.data || []);
    } catch (err) {
      setError(err.message || "Failed to load links.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const handleDeactivate = async () => {
    const trimmedReason = deactivateReason.trim();
    if (!pendingLink || !trimmedReason) return;
    setSaving(true);
    setError(null);
    try {
      await adminApi.deactivateUrl(pendingLink.id, { reason: trimmedReason });
      setLinks((current) =>
        current.map((link) =>
          link.id === pendingLink.id ? { ...link, is_active: false } : link
        )
      );
      setPendingLink(null);
      setDeactivateReason("");
    } catch (err) {
      setError(err.message || "Could not deactivate this link.");
    } finally {
      setSaving(false);
    }
  };

  // Real statistics derived from all fetched links
  const totalActiveLinks = links.filter((l) => linkStatus(l, now).id === "active").length;
  const totalDeactivatedLinks = links.filter((l) => linkStatus(l, now).id === "deactivated").length;

  // Filter links by search query and status filter
  const filteredLinks = links.filter((link) => {
    const code = (link.short_code || "").toLowerCase();
    const destination = (link.original_url || "").toLowerCase();
    const owner = (link.owner_email || "").toLowerCase();
    const query = searchQuery.toLowerCase();

    const matchesSearch =
      code.includes(query) || destination.includes(query) || owner.includes(query);

    const status = linkStatus(link, now).id;
    const matchesStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "active"
        ? status === "active"
        : statusFilter === "expired"
        ? status === "expired"
        : status === "deactivated";

    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <DashboardHeader
        title="All links"
        subtitle="Every short link on the platform, including the owner and click count."
        showCreateLink={false}
      />

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* TASK 6: Two medium statistics cards for Admin Links */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 mb-6">
        <Card hover className="p-3.5 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] block truncate">
              Global Active Links
            </span>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white mt-1">
              {loading ? (
                <span className="inline-block w-12 h-7 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
              ) : (
                formatNumber(totalActiveLinks)
              )}
            </p>
            <p className="text-[11px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-1 font-medium truncate">
              Platform-wide live links
            </p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4 sm:w-6 sm:h-6 stroke-[1.8]" />
          </div>
        </Card>

        <Card hover className="p-3.5 sm:p-5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] block truncate">
              Global Deactivated Links
            </span>
            <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white mt-1">
              {loading ? (
                <span className="inline-block w-12 h-7 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
              ) : (
                formatNumber(totalDeactivatedLinks)
              )}
            </p>
            <p className="text-[11px] sm:text-xs text-[#8697C4] dark:text-gray-400 mt-1 font-medium truncate">
              Platform-wide disabled links
            </p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gray-100 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-500 dark:text-gray-400 shrink-0">
            <Link2Off className="w-4 h-4 sm:w-6 sm:h-6 stroke-[1.8]" />
          </div>
        </Card>
      </div>

      {/* TASK 5: Filter and Search Bar for Admin All Links */}
      <Card className="mb-6 p-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#8697C4] dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search code, destination, or owner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl pl-10 pr-4 py-2 text-xs text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 outline-none focus:border-[#7091E6]"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs font-semibold text-[#8697C4] dark:text-gray-400 uppercase tracking-wider hidden sm:inline">
              Filter:
            </span>
            <div className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold w-full sm:w-auto justify-between sm:justify-start">
              {[
                { id: "all", label: "All Links" },
                { id: "active", label: "Active" },
                { id: "expired", label: "Expired" },
                { id: "inactive", label: "Deactivated" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    statusFilter === t.id
                      ? "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-white shadow-sm font-bold"
                      : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* TASK 2: Table design with outer border, rounded corners, visible row borders */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#EDE8F5]/70 dark:bg-[#222638] border-b border-[#ADBBDA]/40 dark:border-[#2A2D3E] text-[11px] uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] font-semibold">
                {/* TASK 3: Sticky Code column with consistent min-width */}
                <th className="px-5 py-3.5 sticky left-0 z-20 bg-[#EDE8F5] dark:bg-[#222638] border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E] min-w-[210px]">
                  Code
                </th>
                <th className="px-5 py-3.5">Destination</th>
                <th className="px-5 py-3.5">Owner</th>
                <th className="px-5 py-3.5">Clicks</th>
                <th className="px-5 py-3.5">Created</th>
                <th className="px-5 py-3.5">Expires</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {loading ? (
                <TableSkeleton
                  rows={6}
                  label="Loading links"
                  columns={[
                    { variant: "code", width: "w-24", sticky: true, cellClassName: "px-5 py-3.5 min-w-[210px]" },
                    { width: "w-44" },
                    { width: "w-36" },
                    { width: "w-10" },
                    { width: "w-24" },
                    { width: "w-24" },
                    { variant: "pill", width: "w-16" },
                    { variant: "action", width: "w-20", align: "right" },
                  ]}
                />
              ) : filteredLinks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-[#8697C4] dark:text-gray-400">
                    {searchQuery || statusFilter !== "all"
                      ? "No links match the search and filter criteria."
                      : "No links found."}
                  </td>
                </tr>
              ) : (
                filteredLinks.map((link) => {
                  const fullShortUrl = `${baseUrl}/${link.short_code}`;
                  const status = linkStatus(link, now);
                  return (
                    <tr
                      key={link.id}
                      className="group hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]/60 transition-colors"
                    >
                      {/* TASK 3: Sticky column with consistent Copy Button alignment */}
                      <td className="px-5 py-3.5 font-mono font-bold text-[#1A1D2E] dark:text-[#7091E6] sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F5F3FA] dark:group-hover:bg-[#242738] border-r border-[#EDE8F5] dark:border-[#2A2D3E] transition-colors whitespace-nowrap min-w-[210px]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate">{link.short_code}</span>
                          <CopyButton text={fullShortUrl} iconOnly />
                        </div>
                      </td>

                      <td className="px-5 py-3.5 max-w-[220px] truncate text-[#3D52A0]/80 dark:text-gray-300 font-mono text-[11px]">
                        <a
                          href={link.original_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#7091E6] hover:underline flex items-center gap-1"
                        >
                          <span className="truncate">{link.original_url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 text-[#8697C4] dark:text-gray-400" />
                        </a>
                      </td>

                      <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 truncate max-w-[180px]">
                        {link.owner_email || "—"}
                      </td>

                      <td className="px-5 py-3.5 text-[#1A1D2E] dark:text-white font-bold">
                        {formatNumber(link.total_clicks)}
                      </td>

                      <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                        {formatDate(link.created_at)}
                      </td>

                      <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                        {link.expires_at ? formatDateTime(link.expires_at) : "Never"}
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <Badge variant={status.variant} size="sm">
                          {status.label}
                        </Badge>
                      </td>

                      {/* TASK 4: Replace text Deactivate action with icon button */}
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {status.id === "active" && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeactivateReason("");
                              setPendingLink(link);
                            }}
                            className="p-1.5 rounded-lg text-[#8697C4] dark:text-gray-400 hover:text-red-600 dark:hover:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/40 transition-colors"
                            title="Deactivate Link"
                            aria-label="Deactivate Link"
                          >
                            <Power className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Confirmation Modal */}
      {pendingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2E]/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-md bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] p-6 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-rose-950/40 text-red-600 dark:text-rose-400 flex items-center justify-center mb-4 border border-red-100 dark:border-rose-900/50">
              <AlertTriangle className="w-6 h-6 stroke-[1.75]" />
            </div>

            <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white">
              Deactivate link /{pendingLink.short_code}?
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1.5 leading-relaxed">
              /{pendingLink.short_code} will immediately return a 410 Gone response. The owner{pendingLink.owner_email ? ` (${pendingLink.owner_email})` : ""} will receive a notification with your reason below.
            </p>

            <div className="mt-4">
              <label
                htmlFor="admin-deactivate-reason"
                className="block text-xs font-semibold text-[#1A1D2E] dark:text-white mb-1.5"
              >
                Reason for deactivation <span className="text-red-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {DEACTIVATION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDeactivateReason(preset)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      deactivateReason === preset
                        ? "bg-[#3D52A0] text-white border-[#3D52A0]"
                        : "bg-[#EDE8F5]/60 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] border-[#ADBBDA]/50 dark:border-[#3A3D4E] hover:border-[#7091E6]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="admin-deactivate-reason"
                rows={3}
                maxLength={500}
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="Explain why this link is being deactivated (visible to the link owner)..."
                className="w-full bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl px-3 py-2 text-xs text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 outline-none focus:border-[#7091E6] resize-none"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPendingLink(null);
                  setDeactivateReason("");
                }}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={saving}
                disabled={saving || !deactivateReason.trim()}
                onClick={handleDeactivate}
              >
                Confirm Deactivation
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
