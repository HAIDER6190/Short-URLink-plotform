"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ShieldAlert,
  Link2Off,
  ShieldBan,
  Clock,
  CheckCircle2,
  X,
  ExternalLink,
  User,
  History,
  Bell,
} from "lucide-react";
import { DashboardHeader } from "../../../../components/layout/DashboardHeader";
import { Card } from "../../../../components/ui/Card";
import { Badge } from "../../../../components/ui/Badge";
import { Button } from "../../../../components/ui/Button";
import { TableSkeleton } from "../../../../components/ui/TableSkeleton";
import { adminApi } from "../../../../lib/api";
import { formatDate, formatDateTime } from "../../../../lib/utils";

const FILTERS = [
  { id: "", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "reviewed", label: "Reviewed" },
  { id: "dismissed", label: "Dismissed" },
];

const STATUS_VARIANT = {
  pending: "warning",
  reviewed: "success",
  dismissed: "neutral",
};

const ACTION_LABELS = {
  warning: "Warning Sent",
  link_deactivation: "Link Deactivated",
  account_ban: "Account Banned",
};

const DEADLINE_OPTIONS = [
  { value: 3, label: "3 days" },
  { value: 7, label: "7 days" },
  { value: 11, label: "11 days" },
  { value: 16, label: "16 days" },
];

const BAN_DURATIONS = [
  { value: "15d", label: "15 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "permanent", label: "Permanent" },
];

const selectClass =
  "mt-1.5 w-full bg-white dark:bg-[#2A2D3E] border border-[#ADBBDA]/70 dark:border-[#3A3D4E] rounded-xl px-3 py-2.5 text-sm text-[#1A1D2E] dark:text-white outline-none";
const textareaClass = selectClass;
const labelClass =
  "block text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/90 dark:text-[#ADBBDA]";

export default function AdminReportsPage() {
  // ── List state ──────────────────────────────────────────────────────
  const [statusFilter, setStatusFilter] = useState("");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // ── Detail modal state ──────────────────────────────────────────────
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);

  // ── Action panel state ──────────────────────────────────────────────
  const [activeAction, setActiveAction] = useState(null); // "warn" | "deactivate" | "ban" | "dismiss"
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);

  // ── Action form fields ──────────────────────────────────────────────
  const [reason, setReason] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [deadlineDays, setDeadlineDays] = useState(7);
  const [banDuration, setBanDuration] = useState("30d");
  const [dismissNotes, setDismissNotes] = useState("");

  // ── Confirmation state ──────────────────────────────────────────────
  const [confirmAction, setConfirmAction] = useState(null); // "deactivate" | "ban"

  // ── Load reports ────────────────────────────────────────────────────
  const loadReports = async (filter) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listReports(filter || undefined);
      setReports(res?.data || []);
    } catch (err) {
      setError(err.message || "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports(statusFilter);
  }, [statusFilter]);

  // ── Open report detail ──────────────────────────────────────────────
  const openReport = async (reportId) => {
    setSelectedId(reportId);
    setDetail(null);
    setDetailLoading(true);
    setDetailError(null);
    setActiveAction(null);
    setActionSuccess(null);
    setConfirmAction(null);

    try {
      const res = await adminApi.getReportDetail(reportId);
      setDetail(res?.data || null);
      // Pre-fill reason from category
      const report = res?.data?.report;
      if (report) {
        const catLabel = (report.report_category || "").replace(/_/g, " ");
        setReason(catLabel.charAt(0).toUpperCase() + catLabel.slice(1));
      }
    } catch (err) {
      setDetailError(err.message || "Failed to load report details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const closeModal = () => {
    setSelectedId(null);
    setDetail(null);
    setActiveAction(null);
    setActionSuccess(null);
    setReason("");
    setAdminNotes("");
    setDeadlineDays(7);
    setBanDuration("30d");
    setDismissNotes("");
    setConfirmAction(null);
  };

  // ── Refresh detail after action ─────────────────────────────────────
  const refreshDetail = async () => {
    if (!selectedId) return;
    try {
      const res = await adminApi.getReportDetail(selectedId);
      setDetail(res?.data || null);
    } catch {
      // silent
    }
  };

  // ── Action handlers ─────────────────────────────────────────────────

  const handleSendWarning = async () => {
    if (!reason.trim()) {
      setDetailError("Reason is required.");
      return;
    }
    setActionLoading(true);
    setDetailError(null);
    try {
      const res = await adminApi.sendWarning(selectedId, {
        reason: reason.trim(),
        adminNotes: adminNotes.trim() || null,
        deadlineDays,
      });
      setActionSuccess("Warning issued. In-app notification delivered to user.");
      setActiveAction(null);
      await refreshDetail();
      loadReports(statusFilter);
    } catch (err) {
      setDetailError(err.message || "Failed to send warning.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeactivateAndNotify = async () => {
    if (!reason.trim()) {
      setDetailError("Reason is required.");
      return;
    }
    setActionLoading(true);
    setDetailError(null);
    setConfirmAction(null);
    try {
      const res = await adminApi.deactivateAndNotifyReport(selectedId, {
        reason: reason.trim(),
        adminNotes: adminNotes.trim() || null,
      });
      setActionSuccess("Link deactivated. In-app notification delivered to user.");
      setActiveAction(null);
      await refreshDetail();
      loadReports(statusFilter);
    } catch (err) {
      setDetailError(err.message || "Failed to deactivate link.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBanAccount = async () => {
    if (!reason.trim()) {
      setDetailError("Reason is required.");
      return;
    }
    setActionLoading(true);
    setDetailError(null);
    setConfirmAction(null);
    try {
      const res = await adminApi.banAccountFromReport(selectedId, {
        duration: banDuration,
        reason: reason.trim(),
      });
      setActionSuccess(`Account banned (${banDuration}). In-app notification delivered to user.`);
      setActiveAction(null);
      await refreshDetail();
      loadReports(statusFilter);
    } catch (err) {
      setDetailError(err.message || "Failed to ban account.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDismiss = async () => {
    setActionLoading(true);
    setDetailError(null);
    try {
      await adminApi.reviewReport(selectedId, {
        status: "dismissed",
        reviewNotes: dismissNotes.trim() || null,
        actionTaken: "dismissed",
      });
      setActionSuccess("Report dismissed.");
      setActiveAction(null);
      await refreshDetail();
      loadReports(statusFilter);
    } catch (err) {
      setDetailError(err.message || "Failed to dismiss report.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleResolveAction = async (actionId) => {
    setActionLoading(true);
    setDetailError(null);
    try {
      await adminApi.resolveAction(actionId, { resolutionNote: "Resolved by admin" });
      setActionSuccess("Action resolved.");
      await refreshDetail();
    } catch (err) {
      setDetailError(err.message || "Failed to resolve action.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── Helpers ─────────────────────────────────────────────────────────

  const report = detail?.report;
  const url = detail?.url;
  const owner = detail?.owner;
  const history = detail?.moderationHistory || [];

  const isPending = report?.status === "pending";
  const urlIsActive = url?.isActive ?? url?.is_active;
  const ownerIsBanned =
    owner?.bannedUntil && new Date(owner.bannedUntil) > new Date();

  return (
    <div>
      <DashboardHeader
        title="Abuse reports"
        subtitle="Review reports, take moderation actions, and track resolution history."
        showCreateLink={false}
      />

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map((filter) => (
          <button
            key={filter.id || "all"}
            type="button"
            onClick={() => setStatusFilter(filter.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              statusFilter === filter.id
                ? "bg-[#3D52A0] text-white border-[#3D52A0]"
                : "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA] border-[#ADBBDA]/60 dark:border-[#2A2D3E] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {error && !selectedId && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* Reports table */}
      <Card className="p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] rounded-2xl shadow-card dark:shadow-darkCard">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#EDE8F5]/70 dark:bg-[#222638] text-[11px] uppercase tracking-wider text-[#3D52A0] dark:text-[#ADBBDA] border-b border-[#ADBBDA]/40 dark:border-[#2A2D3E]">
              <tr>
                <th className="px-5 py-3.5 font-semibold sticky left-0 z-20 bg-[#EDE8F5] dark:bg-[#222638] border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E]">
                  Short code
                </th>
                <th className="px-5 py-3.5 font-semibold">Category</th>
                <th className="px-5 py-3.5 font-semibold">Status</th>
                <th className="px-5 py-3.5 font-semibold">Filed</th>
                <th className="px-5 py-3.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {loading ? (
                <TableSkeleton
                  rows={5}
                  label="Loading reports"
                  columns={[
                    { width: "w-24", sticky: true },
                    { width: "w-28" },
                    { variant: "pill", width: "w-20" },
                    { width: "w-24" },
                    { variant: "action", width: "w-16", align: "right" },
                  ]}
                />
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#8697C4] dark:text-gray-400">
                    No reports in this view.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="group hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]/60 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-[#1A1D2E] dark:text-white sticky left-0 z-10 bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F5F3FA] dark:group-hover:bg-[#242738] border-r border-[#EDE8F5] dark:border-[#2A2D3E] transition-colors whitespace-nowrap">
                      {r.short_code}
                    </td>
                    <td className="px-5 py-3.5 text-[#3D52A0]/80 dark:text-gray-300">
                      {(r.report_category || "").replace(/_/g, " ")}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge variant={STATUS_VARIANT[r.status] || "default"} size="sm">
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                      {formatDate(r.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => openReport(r.id)}>
                        Review
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Detail / Moderation Modal ─────────────────────────────────── */}
      {selectedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D2E]/60 backdrop-blur-sm px-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#1A1D2E] rounded-3xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] p-6 shadow-2xl">
            {/* Close */}
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-base font-semibold text-[#1A1D2E] dark:text-white">
                Report Detail
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-8 text-center text-xs text-[#8697C4] dark:text-gray-400">
                Loading report details...
              </div>
            ) : detailError && !detail ? (
              <div className="p-4 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400">
                {detailError}
              </div>
            ) : detail ? (
              <>
                {/* ── Report Info ─────────────────────────────────── */}
                <div className="space-y-3 mb-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#3D52A0] dark:text-[#7091E6]">
                      /{report?.short_code}
                    </span>
                    <Badge variant={STATUS_VARIANT[report?.status] || "default"} size="sm">
                      {report?.status}
                    </Badge>
                    {report?.action_taken && (
                      <Badge variant="neutral" size="sm">
                        {report.action_taken.replace(/_/g, " ")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-[#8697C4] dark:text-gray-400">
                    <span>Category: <strong className="text-[#1A1D2E] dark:text-white">{(report?.report_category || "").replace(/_/g, " ")}</strong></span>
                    <span>Filed: <strong className="text-[#1A1D2E] dark:text-white">{formatDate(report?.created_at)}</strong></span>
                  </div>
                  {report?.explanation && (
                    <div className="p-3 rounded-xl bg-[#EDE8F5]/50 dark:bg-[#2A2D3E]/50 text-sm text-[#1A1D2E] dark:text-gray-300 whitespace-pre-wrap">
                      {report.explanation}
                    </div>
                  )}
                </div>

                {/* ── Link Info ───────────────────────────────────── */}
                <div className="p-4 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E] mb-4">
                  <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/80 dark:text-[#ADBBDA]">
                    <ExternalLink className="w-3.5 h-3.5" />
                    Link Info
                  </div>
                  {url ? (
                    <div className="space-y-1 text-xs">
                      <p className="text-[#1A1D2E] dark:text-gray-300">
                        <span className="text-[#8697C4] dark:text-gray-400">URL: </span>
                        <a href={url.originalUrl || url.original_url} target="_blank" rel="noopener noreferrer" className="font-mono hover:text-[#7091E6] hover:underline">
                          {url.originalUrl || url.original_url}
                        </a>
                      </p>
                      <p className="text-[#1A1D2E] dark:text-gray-300">
                        <span className="text-[#8697C4] dark:text-gray-400">Status: </span>
                        <Badge variant={urlIsActive ? "success" : "neutral"} size="sm">
                          {urlIsActive ? "Active" : "Deactivated"}
                        </Badge>
                      </p>
                      <p className="text-[#8697C4] dark:text-gray-400">
                        Created: {formatDate(url.createdAt || url.created_at)}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#8697C4] dark:text-gray-400 italic">
                      Link no longer exists or was deleted.
                    </p>
                  )}
                </div>

                {/* ── Owner Info ──────────────────────────────────── */}
                <div className="p-4 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E] mb-4">
                  <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/80 dark:text-[#ADBBDA]">
                    <User className="w-3.5 h-3.5" />
                    Link Owner
                  </div>
                  {owner ? (
                    <div className="space-y-1 text-xs">
                      <p className="text-[#1A1D2E] dark:text-gray-300">
                        <span className="text-[#8697C4] dark:text-gray-400">Name: </span>
                        {owner.fullName || owner.full_name}
                      </p>
                      <p className="text-[#1A1D2E] dark:text-gray-300">
                        <span className="text-[#8697C4] dark:text-gray-400">Email: </span>
                        {owner.email}
                      </p>
                      {ownerIsBanned && (
                        <Badge variant="danger" size="sm">Banned</Badge>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#8697C4] dark:text-gray-400 italic">
                      Owner not found.
                    </p>
                  )}
                </div>

                {/* ── Moderation History ──────────────────────────── */}
                {history.length > 0 && (
                  <div className="mb-5">
                    <div className="flex items-center gap-2 mb-3 text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/80 dark:text-[#ADBBDA]">
                      <History className="w-3.5 h-3.5" />
                      Moderation History
                    </div>
                    <div className="space-y-2">
                      {history.map((h) => (
                        <div
                          key={h.id}
                          className="p-3 rounded-xl bg-[#EDE8F5]/30 dark:bg-[#2A2D3E]/30 border border-[#ADBBDA]/20 dark:border-[#3A3D4E]/50 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <Badge variant={h.action_type === "warning" ? "warning" : "danger"} size="sm">
                              {ACTION_LABELS[h.action_type] || h.action_type}
                            </Badge>
                            {h.email_sent ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <Bell className="w-3 h-3" /> Email sent
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#3D52A0] dark:text-[#7091E6]">
                                <Bell className="w-3 h-3" /> In-app notification
                              </span>
                            )}
                            {h.resolved_at && (
                              <Badge variant="success" size="sm">Resolved</Badge>
                            )}
                          </div>
                          <p className="text-[#1A1D2E] dark:text-gray-300">{h.reason}</p>
                          {h.admin_notes && (
                            <p className="text-[#8697C4] dark:text-gray-400 mt-1 italic">Notes: {h.admin_notes}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-[10px] text-[#ADBBDA] dark:text-gray-500">
                            <span>By: {h.admin_name || h.admin_email}</span>
                            <span>{formatDateTime(h.created_at)}</span>
                            {h.deadline && (
                              <span>
                                Deadline: {formatDateTime(h.deadline)}
                                {!h.resolved_at && new Date(h.deadline) < new Date() && (
                                  <Badge variant="danger" size="sm" className="ml-1">OVERDUE</Badge>
                                )}
                              </span>
                            )}
                          </div>
                          {/* Resolve button for unresolved warnings */}
                          {h.action_type === "warning" && !h.resolved_at && (
                            <div className="mt-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleResolveAction(h.id)}
                                disabled={actionLoading}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Resolve
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── Error / Success ─────────────────────────────── */}
                {detailError && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400">
                    {detailError}
                  </div>
                )}

                {actionSuccess && (
                  <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    {actionSuccess}
                  </div>
                )}

                {/* ── Action Buttons ──────────────────────────────── */}
                {report?.status !== "dismissed" && (
                  <div className="flex flex-wrap gap-2 mb-4">
                    {url && urlIsActive && owner && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setActiveAction("warn"); setActionSuccess(null); setDetailError(null); }}
                        disabled={actionLoading}
                        className="gap-1.5"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Send Warning
                      </Button>
                    )}
                    {url && urlIsActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setActiveAction("deactivate"); setActionSuccess(null); setDetailError(null); }}
                        disabled={actionLoading}
                        className="gap-1.5 text-red-600 dark:text-rose-400 border-red-200 dark:border-rose-800 hover:bg-red-50 dark:hover:bg-rose-950/40"
                      >
                        <Link2Off className="w-3.5 h-3.5" />
                        Deactivate &amp; Notify
                      </Button>
                    )}
                    {owner && !ownerIsBanned && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setActiveAction("ban"); setActionSuccess(null); setDetailError(null); }}
                        disabled={actionLoading}
                        className="gap-1.5 text-red-600 dark:text-rose-400 border-red-200 dark:border-rose-800 hover:bg-red-50 dark:hover:bg-rose-950/40"
                      >
                        <ShieldBan className="w-3.5 h-3.5" />
                        Ban Account
                      </Button>
                    )}
                    {isPending && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setActiveAction("dismiss"); setActionSuccess(null); setDetailError(null); }}
                        disabled={actionLoading}
                        className="gap-1.5"
                      >
                        <X className="w-3.5 h-3.5" />
                        Dismiss
                      </Button>
                    )}
                  </div>
                )}

                {/* ── Action Forms ────────────────────────────────── */}

                {/* Send Warning Form */}
                {activeAction === "warn" && (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20 space-y-3">
                    <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300 uppercase tracking-wider flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Send Warning
                    </h4>
                    <label className={labelClass}>
                      Reason *
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className={selectClass}
                        placeholder="Reason shown to the user"
                      />
                    </label>
                    <label className={labelClass}>
                      Deadline
                      <select
                        value={deadlineDays}
                        onChange={(e) => setDeadlineDays(Number(e.target.value))}
                        className={selectClass}
                      >
                        {DEADLINE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className={labelClass}>
                      Admin notes (optional)
                      <textarea
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        rows={2}
                        className={textareaClass}
                        placeholder="Internal notes visible to the user"
                      />
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => setActiveAction(null)} disabled={actionLoading}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" onClick={handleSendWarning} loading={actionLoading}>
                        Send Warning
                      </Button>
                    </div>
                  </div>
                )}

                {/* Deactivate Form */}
                {activeAction === "deactivate" && !confirmAction && (
                  <div className="p-4 rounded-xl border border-red-200 dark:border-rose-800/50 bg-red-50/50 dark:bg-rose-950/20 space-y-3">
                    <h4 className="text-xs font-bold text-red-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-2">
                      <Link2Off className="w-3.5 h-3.5" />
                      Deactivate Link &amp; Notify Owner
                    </h4>
                    <label className={labelClass}>
                      Reason *
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className={selectClass}
                        placeholder="Reason for deactivation"
                      />
                    </label>
                    <label className={labelClass}>
                      Admin notes (optional)
                      <textarea
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        rows={2}
                        className={textareaClass}
                      />
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => setActiveAction(null)} disabled={actionLoading}>
                        Cancel
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setConfirmAction("deactivate")}
                        disabled={actionLoading}
                      >
                        Continue
                      </Button>
                    </div>
                  </div>
                )}

                {/* Deactivate Confirmation */}
                {confirmAction === "deactivate" && (
                  <div className="p-4 rounded-xl border border-red-300 dark:border-rose-700 bg-red-50 dark:bg-rose-950/40 space-y-3">
                    <div className="flex items-center gap-2 text-red-800 dark:text-rose-300">
                      <AlertTriangle className="w-4 h-4" />
                      <span className="text-xs font-bold uppercase tracking-wider">Confirm Deactivation</span>
                    </div>
                    <p className="text-xs text-red-700 dark:text-rose-400">
                      Are you sure you want to deactivate <strong className="font-mono">/{report?.short_code}</strong>? This will return 410 Gone for all visitors. This action cannot be undone.
                    </p>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)} disabled={actionLoading}>
                        Go Back
                      </Button>
                      <Button variant="danger" size="sm" onClick={handleDeactivateAndNotify} loading={actionLoading}>
                        Deactivate Link
                      </Button>
                    </div>
                  </div>
                )}

                {/* Ban Account Form */}
                {activeAction === "ban" && !confirmAction && (
                  <div className="p-4 rounded-xl border border-red-200 dark:border-rose-800/50 bg-red-50/50 dark:bg-rose-950/20 space-y-3">
                    <h4 className="text-xs font-bold text-red-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-2">
                      <ShieldBan className="w-3.5 h-3.5" />
                      Ban Account
                    </h4>
                    <p className="text-xs text-[#8697C4] dark:text-gray-400">
                      This will ban <strong className="text-[#1A1D2E] dark:text-white">{owner?.email}</strong>.
                    </p>
                    <label className={labelClass}>
                      Reason *
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className={selectClass}
                        placeholder="Reason for ban"
                      />
                    </label>
                    <label className={labelClass}>
                      Duration
                      <select
                        value={banDuration}
                        onChange={(e) => setBanDuration(e.target.value)}
                        className={selectClass}
                      >
                        {BAN_DURATIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </label>
                    <div className="flex justify-end gap-2 pt-1">
                      <Button variant="outline" size="sm" onClick={() => setActiveAction(null)} disabled={actionLoading}>
                        Cancel
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setConfirmAction("ban")}
                        disabled={actionLoading}
                      >
                        Continue
                      </Button>
                    </div>
                  </div>
                )}

                {/* Ban Confirmation */}
                {confirmAction === "ban" && (
                  <div className="p-4 rounded-xl border border-red-300 dark:border-rose-700 bg-red-50 dark:bg-rose-950/40 space-y-3">
                    <div className="flex items-center gap-2 text-red-800 dark:text-rose-300">
                      <ShieldBan className="w-4 h-4" />
                      <span className="text-xs font-bold uppercase tracking-wider">Confirm Account Ban</span>
                    </div>
                    <p className="text-xs text-red-700 dark:text-rose-400">
                      Are you sure you want to ban <strong>{owner?.email}</strong> for <strong>{BAN_DURATIONS.find((d) => d.value === banDuration)?.label}</strong>? They will lose access to their dashboard immediately.
                    </p>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setConfirmAction(null)} disabled={actionLoading}>
                        Go Back
                      </Button>
                      <Button variant="danger" size="sm" onClick={handleBanAccount} loading={actionLoading}>
                        Ban Account
                      </Button>
                    </div>
                  </div>
                )}

                {/* Dismiss Form */}
                {activeAction === "dismiss" && (
                  <div className="p-4 rounded-xl border border-[#ADBBDA]/40 dark:border-[#3A3D4E] bg-[#EDE8F5]/30 dark:bg-[#2A2D3E]/30 space-y-3">
                    <h4 className="text-xs font-bold text-[#3D52A0] dark:text-[#ADBBDA] uppercase tracking-wider">
                      Dismiss Report
                    </h4>
                    <label className={labelClass}>
                      Notes (optional)
                      <textarea
                        value={dismissNotes}
                        onChange={(e) => setDismissNotes(e.target.value)}
                        rows={2}
                        className={textareaClass}
                        placeholder="Reason for dismissal (internal)"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setActiveAction(null)} disabled={actionLoading}>
                        Cancel
                      </Button>
                      <Button variant="primary" size="sm" onClick={handleDismiss} loading={actionLoading}>
                        Dismiss Report
                      </Button>
                    </div>
                  </div>
                )}

                {/* ── Close button at bottom ──────────────────────── */}
                <div className="mt-5 flex justify-end">
                  <Button variant="outline" size="sm" onClick={closeModal}>
                    Close
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
