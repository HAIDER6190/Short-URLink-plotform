"use client";

import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  ExternalLink,
  Trash2,
  AlertTriangle,
  X,
  CheckCircle2,
  Ban,
  Clock,
  ShieldAlert,
  Folder,
  FolderOpen,
  Layers,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  TrendingUp,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { CopyButton } from "../../../components/common/CopyButton";
import { EmptyState } from "../../../components/common/EmptyState";
import { TableSkeleton } from "../../../components/ui/TableSkeleton";
import { FolderSidebar, getFolderTone } from "../../../components/links/FolderSidebar";
import { LinkRowActionsMenu } from "../../../components/links/LinkRowActionsMenu";
import {
  FolderFormModal,
  DeleteFolderModal,
  MoveToFolderModal,
} from "../../../components/links/FolderModals";
import { urlApi, notificationApi, folderApi } from "../../../lib/api";
import { formatNumber, formatDate, formatDateTime, linkStatus } from "../../../lib/utils";

const PAGE_SIZE = 20;

const SORT_OPTIONS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "most_clicks", label: "Most clicks" },
  { id: "least_clicks", label: "Least clicks" },
  { id: "short_code", label: "Short link (A–Z)" },
];

function getPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < totalPages - 1) pages.push("...");
  pages.push(totalPages);
  return pages;
}

function SparklineAccent({ strokeClass }) {
  return (
    <svg
      viewBox="0 0 80 34"
      fill="none"
      aria-hidden="true"
      className={`w-16 h-8 shrink-0 hidden xl:block ${strokeClass}`}
    >
      <path
        d="M2 27C10 27 13 18 22 18C31 18 33 25 42 22C51 19 55 7 64 9C71 10 74 16 78 14"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function MyLinksPage() {
  // Links + server-side pagination & folder-scoped KPI summary
  const [links, setLinks] = useState([]);
  const [summary, setSummary] = useState({
    totalLinks: 0,
    activeLinks: 0,
    deactivatedLinks: 0,
    expiredLinks: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    totalItems: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Folder, search, status, sort & pagination state
  const [folderFilter, setFolderFilter] = useState("all"); // "all" | "uncategorized" | folderId
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [sortOpen, setSortOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(() => Date.now());

  // Folders sidebar state (collapsed by default for maximum table width)
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [folders, setFolders] = useState([]);
  const [folderCounts, setFolderCounts] = useState({
    allCount: 0,
    uncategorizedCount: 0,
  });
  const [foldersLoading, setFoldersLoading] = useState(true);

  // Folder CRUD modal state
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] = useState(null);
  const [folderFormSaving, setFolderFormSaving] = useState(false);
  const [folderFormError, setFolderFormError] = useState(null);

  const [deleteFolderTarget, setDeleteFolderTarget] = useState(null);
  const [deleteFolderLoading, setDeleteFolderLoading] = useState(false);
  const [deleteFolderError, setDeleteFolderError] = useState(null);

  // Move link to folder modal state
  const [movingLink, setMovingLink] = useState(null);
  const [preselectMoveFolderId, setPreselectMoveFolderId] = useState(null);
  const [moveLoading, setMoveLoading] = useState(false);
  const [moveError, setMoveError] = useState(null);
  const [pendingReturnMoveLink, setPendingReturnMoveLink] = useState(null);

  // Deactivation confirmation & admin reason modal state
  const [deactivatingLink, setDeactivatingLink] = useState(null);
  const [deactivatingLoading, setDeactivatingLoading] = useState(false);
  const [deactivatedReasonLink, setDeactivatedReasonLink] = useState(null);

  // Quick stats modal state
  const [statsModalCode, setStatsModalCode] = useState(null);
  const [statsData, setStatsData] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Active warnings from moderation system
  const [warnings, setWarnings] = useState([]);

  // Warning detail modal state
  const [warningModal, setWarningModal] = useState(null);
  const [warningDeactivating, setWarningDeactivating] = useState(false);
  const [warningError, setWarningError] = useState(null);
  const [warningConfirm, setWarningConfirm] = useState(false);

  const warningModalRef = useRef(null);
  const sortRef = useRef(null);
  const linksReqIdRef = useRef(0);
  const feedbackTimerRef = useRef(null);

  const showFeedback = useCallback((message) => {
    setFeedback(message);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Close sort dropdown on outside click or Escape
  useEffect(() => {
    if (!sortOpen) return;
    const handleOutside = (e) => {
      if (sortRef.current && !sortRef.current.contains(e.target)) {
        setSortOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setSortOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [sortOpen]);

  // Debounce search input & reset page to 1 when search changes
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === debouncedSearch) return;

    if (trimmed === "") {
      setDebouncedSearch("");
      setPage(1);
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, debouncedSearch]);

  const fetchFolders = useCallback(async () => {
    try {
      const res = await folderApi.list();
      if (res?.data) {
        setFolders(res.data.folders || []);
        setFolderCounts({
          allCount: Number(res.data.allCount || 0),
          uncategorizedCount: Number(res.data.uncategorizedCount || 0),
        });
      }
    } catch {
      // Surface API failure through fetchLinks banner if unavailable
    } finally {
      setFoldersLoading(false);
    }
  }, []);

  const fetchLinks = useCallback(async () => {
    const reqId = ++linksReqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await urlApi.listUrls({
        folderId: folderFilter,
        search: debouncedSearch,
        status: statusFilter,
        sort: sortBy,
        page,
        limit: PAGE_SIZE,
      });

      if (reqId !== linksReqIdRef.current) return;

      if (res?.data) {
        setLinks(res.data);
      }
      if (res?.meta?.summary) {
        setSummary(res.meta.summary);
      }
      if (res?.meta?.pagination) {
        setPagination(res.meta.pagination);
        if (res.meta.pagination.page && res.meta.pagination.page !== page) {
          setPage(res.meta.pagination.page);
        }
      }
    } catch (err) {
      if (reqId !== linksReqIdRef.current) return;
      if (err.status === 404 && folderFilter !== "all" && folderFilter !== "uncategorized") {
        setFolderFilter("all");
        setPage(1);
        fetchFolders();
      } else {
        setError(err.message || "Failed to load links.");
      }
    } finally {
      if (reqId === linksReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [folderFilter, debouncedSearch, statusFilter, sortBy, page, fetchFolders]);

  useEffect(() => {
    fetchFolders();
    notificationApi
      .getWarnings()
      .then((res) => {
        setWarnings(res?.data || []);
      })
      .catch(() => {
        // silent — warnings are non-critical
      });
  }, [fetchFolders]);

  useEffect(() => {
    fetchLinks();
  }, [fetchLinks]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const handleFolderChange = (nextFolder) => {
    const normalized = nextFolder ? String(nextFolder) : "all";
    setSidebarOpen(false);
    if (normalized === folderFilter) return;
    setFolderFilter(normalized);
    setPage(1);
  };

  const handleStatusChange = (nextStatus) => {
    if (nextStatus === statusFilter) return;
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleSortChange = (nextSort) => {
    setSortOpen(false);
    if (nextSort === sortBy) return;
    setSortBy(nextSort);
    setPage(1);
  };

  const activeSortLabel =
    SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label || "Newest first";

  const handleClearSearchAndStatus = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setPage(1);
  };

  // ── Folder CRUD Handlers ────────────────────────────────────────────────
  const handleCreateFolderSubmit = async (name) => {
    setFolderFormSaving(true);
    setFolderFormError(null);
    try {
      const res = await folderApi.create(name);
      const created = res?.data;
      await fetchFolders();
      setCreateFolderOpen(false);

      if (pendingReturnMoveLink) {
        setPreselectMoveFolderId(created?.id ? String(created.id) : null);
        setMovingLink(pendingReturnMoveLink);
        setPendingReturnMoveLink(null);
        showFeedback(`Created folder "${created?.name || name.trim()}".`);
      } else {
        if (created?.id) {
          setFolderFilter(String(created.id));
          setPage(1);
        }
        setSidebarOpen(false);
        showFeedback(
          `Created and selected folder "${created?.name || name.trim()}".`
        );
      }
    } catch (err) {
      setFolderFormError(err.message || "Could not create folder.");
    } finally {
      setFolderFormSaving(false);
    }
  };

  const handleRenameFolderSubmit = async (name) => {
    if (!renameFolderTarget) return;
    setFolderFormSaving(true);
    setFolderFormError(null);
    try {
      const res = await folderApi.rename(renameFolderTarget.id, name);
      setRenameFolderTarget(null);
      await Promise.all([fetchFolders(), fetchLinks()]);
      showFeedback(`Renamed folder to "${res?.data?.name || name.trim()}".`);
    } catch (err) {
      setFolderFormError(err.message || "Could not rename folder.");
    } finally {
      setFolderFormSaving(false);
    }
  };

  const handleDeleteFolderConfirm = async () => {
    if (!deleteFolderTarget) return;
    setDeleteFolderLoading(true);
    setDeleteFolderError(null);
    const deletedId = String(deleteFolderTarget.id);
    const deletedName = deleteFolderTarget.name;
    try {
      const res = await folderApi.remove(deletedId);
      const unlinked = Number(res?.data?.unlinkedCount || 0);
      setDeleteFolderTarget(null);

      if (String(folderFilter) === deletedId) {
        setFolderFilter("all");
        setPage(1);
        await fetchFolders();
      } else {
        await Promise.all([fetchFolders(), fetchLinks()]);
      }

      showFeedback(
        unlinked > 0
          ? `Deleted "${deletedName}". ${unlinked} ${unlinked === 1 ? "link" : "links"} moved to Uncategorized.`
          : `Deleted folder "${deletedName}".`
      );
    } catch (err) {
      setDeleteFolderError(err.message || "Could not delete folder.");
    } finally {
      setDeleteFolderLoading(false);
    }
  };

  const handleMoveLinkSubmit = async (targetFolderId) => {
    if (!movingLink) return;
    setMoveLoading(true);
    setMoveError(null);
    const code = movingLink.shortCode;
    try {
      const res = await urlApi.moveToFolder(code, targetFolderId);
      setMovingLink(null);
      setPreselectMoveFolderId(null);
      await Promise.all([fetchFolders(), fetchLinks()]);
      const destName = res?.data?.folderName || "Uncategorized";
      showFeedback(`Moved /${code} to ${destName}.`);
    } catch (err) {
      setMoveError(err.message || "Could not move link to that folder.");
    } finally {
      setMoveLoading(false);
    }
  };

  // ── Deactivation & Warning Modals ───────────────────────────────────────
  const handleDeactivate = async () => {
    if (!deactivatingLink) return;
    setDeactivatingLoading(true);
    try {
      await urlApi.deactivateUrl(deactivatingLink.shortCode);
      setWarnings((prev) =>
        prev.filter((w) => w.short_code !== deactivatingLink.shortCode)
      );
      setDeactivatingLink(null);
      await fetchLinks();
    } catch (err) {
      alert(err.message || "Could not deactivate link.");
    } finally {
      setDeactivatingLoading(false);
    }
  };

  const handleWarningDeactivate = async () => {
    if (!warningModal) return;
    setWarningDeactivating(true);
    setWarningError(null);
    try {
      await urlApi.deactivateUrl(warningModal.link.shortCode);
      setWarnings((prev) =>
        prev.filter((w) => w.short_code !== warningModal.link.shortCode)
      );
      closeWarningModal();
      await fetchLinks();
    } catch (err) {
      setWarningError(err.message || "Could not deactivate link.");
    } finally {
      setWarningDeactivating(false);
    }
  };

  const openWarningModal = (link, warning) => {
    setWarningModal({ link, warning });
    setWarningError(null);
    setWarningConfirm(false);
  };

  const closeWarningModal = () => {
    setWarningModal(null);
    setWarningError(null);
    setWarningConfirm(false);
  };

  useEffect(() => {
    if (!warningModal) return;
    const handleKey = (e) => {
      if (e.key === "Escape") closeWarningModal();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [warningModal]);

  const handleOpenStats = async (code) => {
    setStatsModalCode(code);
    setStatsData(null);
    setStatsLoading(true);
    try {
      const res = await urlApi.getUrlStats(code);
      setStatsData(res.data);
    } catch (err) {
      alert(err.message || "Could not load link stats.");
    } finally {
      setStatsLoading(false);
    }
  };

  // Folder index lookup so table Folder pills match sidebar icon tones
  const folderIndexMap = useMemo(() => {
    const map = new Map();
    folders.forEach((f, idx) => map.set(String(f.id), idx));
    return map;
  }, [folders]);

  const selectedFolderObj = useMemo(
    () => folders.find((f) => String(f.id) === String(folderFilter)) || null,
    [folders, folderFilter]
  );

  const selectedFolderLabel =
    folderFilter === "all"
      ? "All Links"
      : folderFilter === "uncategorized"
      ? "Uncategorized"
      : selectedFolderObj?.name || "Selected Folder";

  const showFolderColumn = folderFilter === "all";
  const flaggedCount = warnings.length;
  const hasSearchOrStatus = Boolean(debouncedSearch) || statusFilter !== "all";

  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

  const totalItems = Number(pagination.totalItems || 0);
  const totalPages = Number(pagination.totalPages || 0);
  const currentPage = Number(pagination.page || page || 1);
  const rangeStart = totalItems === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, totalItems);
  const pageNumbers = getPageNumbers(currentPage, Math.max(totalPages, 1));

  return (
    <div>
      <DashboardHeader
        title="My Links"
        subtitle="Manage, organize, inspect, share, and deactivate your shortened URLs."
      />

      {error && (
        <div className="mb-5 p-4 rounded-2xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {feedback && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Three Summary Cards (Active Links, Deactivated Links, Expired Links) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
        {/* Active Links */}
        <div className="bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-2.5 sm:p-4 md:p-5 shadow-card dark:shadow-darkCard flex items-center justify-between gap-2 sm:gap-3 transition-all hover:border-[#7091E6]/40">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3.5 min-w-0">
            <div className="w-7 h-7 sm:w-11 sm:h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white leading-none">
                {loading ? (
                  <span className="inline-block w-8 h-5 sm:w-10 sm:h-6 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
                ) : (
                  formatNumber(summary.activeLinks)
                )}
              </p>
              <p className="text-[11px] sm:text-xs font-bold text-[#1A1D2E] dark:text-gray-200 mt-1 leading-tight truncate">
                Active Links
              </p>
              <p className="hidden sm:block text-[11px] text-[#8697C4] dark:text-gray-400 truncate mt-0.5">
                {folderFilter === "all"
                  ? "Redirecting visitors"
                  : `Active in ${selectedFolderLabel}`}
              </p>
            </div>
          </div>
          <SparklineAccent strokeClass="text-emerald-500/70 dark:text-emerald-400/60" />
        </div>

        {/* Deactivated Links */}
        <div className="bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-2.5 sm:p-4 md:p-5 shadow-card dark:shadow-darkCard flex items-center justify-between gap-2 sm:gap-3 transition-all hover:border-[#7091E6]/40">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3.5 min-w-0">
            <div className="w-7 h-7 sm:w-11 sm:h-11 rounded-full bg-slate-100 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
              <Ban className="w-3.5 h-3.5 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white leading-none">
                {loading ? (
                  <span className="inline-block w-8 h-5 sm:w-10 sm:h-6 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
                ) : (
                  formatNumber(summary.deactivatedLinks)
                )}
              </p>
              <p className="text-[11px] sm:text-xs font-bold text-[#1A1D2E] dark:text-gray-200 mt-1 leading-tight truncate">
                Deactivated Links
              </p>
              <p className="hidden sm:block text-[11px] text-[#8697C4] dark:text-gray-400 truncate mt-0.5">
                {folderFilter === "all"
                  ? "Disabled links"
                  : `Disabled in ${selectedFolderLabel}`}
              </p>
            </div>
          </div>
          <SparklineAccent strokeClass="text-[#7091E6]/65 dark:text-[#7091E6]/50" />
        </div>

        {/* Expired Links */}
        <div className="bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-2.5 sm:p-4 md:p-5 shadow-card dark:shadow-darkCard flex items-center justify-between gap-2 sm:gap-3 transition-all hover:border-[#7091E6]/40">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3.5 min-w-0">
            <div className="w-7 h-7 sm:w-11 sm:h-11 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-5 sm:h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <p className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#1A1D2E] dark:text-white leading-none">
                {loading ? (
                  <span className="inline-block w-8 h-5 sm:w-10 sm:h-6 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
                ) : (
                  formatNumber(summary.expiredLinks)
                )}
              </p>
              <p className="text-[11px] sm:text-xs font-bold text-[#1A1D2E] dark:text-gray-200 mt-1 leading-tight truncate">
                Expired Links
              </p>
              <p className="hidden sm:block text-[11px] text-[#8697C4] dark:text-gray-400 truncate mt-0.5">
                {folderFilter === "all"
                  ? "Past expiration date"
                  : `Expired in ${selectedFolderLabel}`}
              </p>
            </div>
          </div>
          <SparklineAccent strokeClass="text-amber-500/70 dark:text-amber-400/60" />
        </div>
      </div>

      {/* Main Split Workspace: Collapsible Left Folder Sidebar + Full-Width Table Card */}
      <div className="flex items-start">
        <FolderSidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          folders={folders}
          allCount={folderCounts.allCount}
          uncategorizedCount={folderCounts.uncategorizedCount}
          selectedFolder={folderFilter}
          loading={foldersLoading}
          onSelectFolder={handleFolderChange}
          onOpenCreate={() => {
            setFolderFormError(null);
            setPendingReturnMoveLink(null);
            setCreateFolderOpen(true);
          }}
          onOpenRename={(folder) => {
            setFolderFormError(null);
            setRenameFolderTarget(folder);
          }}
          onOpenDelete={(folder) => {
            setDeleteFolderError(null);
            setDeleteFolderTarget(folder);
          }}
        />

        {/* Right Main Links Workspace Card */}
        <div className="flex-1 min-w-0 w-full bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard transition-all duration-300">
          {/* Table Heading Bar with Folders Toggle & Selected Folder Title */}
          <div className="px-4 py-3.5 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-expanded={sidebarOpen}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors shrink-0 ${
                  sidebarOpen
                    ? "bg-[#3D52A0] text-white border-[#3D52A0] shadow-sm dark:bg-[#4E67C0] dark:border-[#4E67C0]"
                    : "bg-[#EDE8F5]/75 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] border-[#ADBBDA]/60 dark:border-[#3A3D4E] hover:bg-[#EDE8F5] dark:hover:bg-[#32364A]"
                }`}
              >
                <Folder className="w-3.5 h-3.5 shrink-0" />
                <span>Folders</span>
                {folders.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                      sidebarOpen
                        ? "bg-white/20 text-white"
                        : "bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA]"
                    }`}
                  >
                    {folders.length}
                  </span>
                )}
              </button>

              <div className="h-5 w-px bg-[#EDE8F5] dark:bg-[#2A2D3E] shrink-0" />

              <div className="flex items-center gap-2 min-w-0">
                {folderFilter === "all" ? (
                  <Layers className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
                ) : folderFilter === "uncategorized" ? (
                  <FolderOpen className="w-4 h-4 text-[#8697C4] dark:text-gray-400 shrink-0" />
                ) : (
                  <Folder className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
                )}
                <h2 className="text-sm font-bold text-[#1A1D2E] dark:text-white tracking-tight truncate">
                  {selectedFolderLabel}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA] tabular-nums shrink-0">
                  {loading ? "—" : summary.totalLinks}
                </span>
                {folderFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => handleFolderChange("all")}
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] transition-colors shrink-0"
                    title="View all links"
                  >
                    <X className="w-3 h-3" />
                    <span>All Links</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Toolbar: Search + Status Filters + Sort */}
          <div className="p-4 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full xl:w-72">
              <Search className="w-4 h-4 text-[#8697C4] dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={
                  folderFilter === "all"
                    ? "Search in All Links..."
                    : `Search in ${selectedFolderLabel}...`
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl pl-10 pr-8 py-2 text-xs text-[#1A1D2E] dark:text-white placeholder-[#8697C4]/70 dark:placeholder-gray-500 outline-none focus:border-[#7091E6]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#8697C4] hover:text-[#3D52A0] dark:hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter tabs + Sort button */}
            <div className="flex items-center justify-between xl:justify-end gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-[#8697C4] dark:text-gray-400 hidden sm:inline">
                  Filter:
                </span>
                <div className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs font-semibold flex-wrap">
                  {[
                    { id: "all", label: "All Links" },
                    { id: "active", label: "Active" },
                    { id: "expired", label: "Expired" },
                    { id: "inactive", label: "Deactivated" },
                    ...(flaggedCount > 0
                      ? [{ id: "flagged", label: `Flagged (${flaggedCount})` }]
                      : []),
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleStatusChange(t.id)}
                      className={`px-3 py-1.5 rounded-lg transition-all ${
                        statusFilter === t.id
                          ? t.id === "flagged"
                            ? "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 shadow-sm font-bold"
                            : "bg-[#3D52A0] dark:bg-[#4E67C0] text-white shadow-sm font-bold"
                          : "text-[#3D52A0]/80 dark:text-gray-300 hover:text-[#3D52A0] dark:hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sort dropdown */}
              <div className="relative" ref={sortRef}>
                <button
                  type="button"
                  onClick={() => setSortOpen((v) => !v)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    sortOpen || sortBy !== "newest"
                      ? "bg-[#EDE8F5] dark:bg-[#2A2D3E] border-[#7091E6] text-[#3D52A0] dark:text-white"
                      : "bg-white dark:bg-[#141722] border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E]"
                  }`}
                  title={`Sort links (${activeSortLabel})`}
                  aria-label="Sort links"
                  aria-expanded={sortOpen}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">
                    {sortBy === "newest" ? "Sort" : activeSortLabel}
                  </span>
                  {sortBy !== "newest" && (
                    <span className="sm:hidden w-2 h-2 rounded-full bg-[#3D52A0] dark:bg-[#7091E6]" />
                  )}
                </button>

                {sortOpen && (
                  <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/60 dark:border-[#3A3D4E] shadow-2xl py-1.5 z-50">
                    <div className="px-3.5 py-1.5 border-b border-[#EDE8F5] dark:border-[#2A2D3E] text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400">
                      Sort By
                    </div>
                    {SORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSortChange(opt.id)}
                        className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                          sortBy === opt.id
                            ? "bg-[#EDE8F5]/70 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-white font-semibold"
                            : "text-[#1A1D2E] dark:text-gray-300 hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]"
                        }`}
                      >
                        <span>{opt.label}</span>
                        {sortBy === opt.id && (
                          <Check className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Table / States */}
          {!loading && links.length === 0 ? (
            <div className="p-6">
              {hasSearchOrStatus ? (
                <EmptyState
                  title={`No matching links${
                    folderFilter === "all" ? "" : ` in ${selectedFolderLabel}`
                  }`}
                  description="Try searching for a different keyword or resetting your status filter."
                  actionText="Clear Search & Filters"
                  onAction={handleClearSearchAndStatus}
                />
              ) : folderFilter === "uncategorized" ? (
                <EmptyState
                  icon={FolderOpen}
                  title="No uncategorized links"
                  description="All of your shortened links are currently organized inside folders."
                  actionText="View All Links"
                  onAction={() => handleFolderChange("all")}
                />
              ) : folderFilter !== "all" ? (
                <EmptyState
                  icon={Folder}
                  title={`No links in "${selectedFolderLabel}" yet`}
                  description="Create a new short link directly inside this folder, or move links here from All Links."
                  actionText={`Create Link in ${selectedFolderLabel}`}
                  actionHref={`/dashboard/links/create?folderId=${encodeURIComponent(
                    folderFilter
                  )}`}
                />
              ) : (
                <EmptyState
                  title="You have no shortened links yet"
                  description="Create your first short link to start tracking clicks, device categories, and generating QR codes."
                  actionText="Create Link"
                  actionHref="/dashboard/links/create"
                />
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F4F1FA] dark:bg-[#222638] border-b border-[#EDE8F5] dark:border-[#2A2D3E] text-[#8697C4] dark:text-[#ADBBDA] font-semibold text-[11px]">
                      <th className="py-3 px-4 whitespace-nowrap sticky left-0 z-20 bg-[#F4F1FA] dark:bg-[#222638] border-r border-[#ADBBDA]/35 dark:border-[#2A2D3E] shadow-[4px_0_8px_-4px_rgba(26,29,46,0.08)] dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.45)] min-w-[168px]">
                        <button
                          type="button"
                          onClick={() =>
                            handleSortChange(sortBy === "short_code" ? "newest" : "short_code")
                          }
                          className="inline-flex items-center gap-1 hover:text-[#3D52A0] dark:hover:text-white transition-colors"
                          title="Sort by short link A–Z"
                        >
                          <span>Short Link</span>
                          {sortBy === "short_code" ? (
                            <ArrowUp className="w-3 h-3 text-[#3D52A0] dark:text-[#7091E6]" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-60" />
                          )}
                        </button>
                      </th>
                      {showFolderColumn && (
                        <th className="py-3 px-3 whitespace-nowrap">Folder</th>
                      )}
                      <th className="py-3 px-3">Destination</th>
                      <th className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleSortChange(sortBy === "newest" ? "oldest" : "newest")
                          }
                          className="inline-flex items-center gap-1 hover:text-[#3D52A0] dark:hover:text-white transition-colors"
                          title="Sort by creation date"
                        >
                          <span>Created</span>
                          {sortBy === "newest" ? (
                            <ArrowDown className="w-3 h-3 text-[#3D52A0] dark:text-[#7091E6]" />
                          ) : sortBy === "oldest" ? (
                            <ArrowUp className="w-3 h-3 text-[#3D52A0] dark:text-[#7091E6]" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-60" />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-3 whitespace-nowrap">Expires</th>
                      <th className="py-3 px-3 whitespace-nowrap">Status</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            handleSortChange(
                              sortBy === "most_clicks" ? "least_clicks" : "most_clicks"
                            )
                          }
                          className="inline-flex items-center justify-end gap-1 hover:text-[#3D52A0] dark:hover:text-white transition-colors"
                          title="Sort by clicks"
                        >
                          <span>Clicks</span>
                          {sortBy === "most_clicks" ? (
                            <ArrowDown className="w-3 h-3 text-[#3D52A0] dark:text-[#7091E6]" />
                          ) : sortBy === "least_clicks" ? (
                            <ArrowUp className="w-3 h-3 text-[#3D52A0] dark:text-[#7091E6]" />
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-60" />
                          )}
                        </button>
                      </th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
                    {loading ? (
                      <TableSkeleton
                        rows={6}
                        label="Loading links"
                        columns={[
                          {
                            variant: "code",
                            width: "w-24",
                            sticky: true,
                            cellClassName:
                              "py-3.5 px-4 min-w-[168px] shadow-[4px_0_8px_-4px_rgba(26,29,46,0.08)] dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.45)]",
                          },
                          ...(showFolderColumn
                            ? [{ variant: "pill", width: "w-20", cellClassName: "py-3.5 px-3" }]
                            : []),
                          { width: "w-48", cellClassName: "py-3.5 px-3" },
                          { width: "w-24", cellClassName: "py-3.5 px-3" },
                          { width: "w-24", cellClassName: "py-3.5 px-3" },
                          { variant: "pill", width: "w-20", cellClassName: "py-3.5 px-3" },
                          { width: "w-10", align: "right", cellClassName: "py-3.5 px-3" },
                          { variant: "action", width: "w-7", align: "center", cellClassName: "py-3.5 px-4" },
                        ]}
                      />
                    ) : (
                    links.map((link) => {
                      const fullShortUrl = `${baseUrl}/${link.shortCode}`;
                      const status = linkStatus(link, now);
                      const warning = warnings.find(
                        (w) => w.short_code === link.shortCode
                      );
                      const folderIdx = link.folderId
                        ? folderIndexMap.get(String(link.folderId)) ?? 0
                        : 0;
                      const folderTone = getFolderTone(folderIdx);

                      const dotClass =
                        status.id === "active"
                          ? "bg-emerald-500"
                          : status.id === "expired"
                          ? "bg-amber-500"
                          : "bg-slate-400";

                      return (
                        <tr
                          key={link.shortCode}
                          className={`group hover:bg-[#EDE8F5]/35 dark:hover:bg-[#242738]/60 transition-colors ${
                            warning
                              ? "border-l-[3px] border-l-amber-400 dark:border-l-amber-500 bg-amber-50/30 dark:bg-amber-950/10"
                              : ""
                          }`}
                        >
                          {/* Fixed Sticky Short Link Column */}
                          <td
                            className={`py-3.5 px-4 whitespace-nowrap sticky left-0 z-10 border-r border-[#EDE8F5] dark:border-[#2A2D3E] shadow-[4px_0_8px_-4px_rgba(26,29,46,0.08)] dark:shadow-[4px_0_10px_-4px_rgba(0,0,0,0.45)] transition-colors min-w-[168px] ${
                              warning
                                ? "bg-[#FFFBEB] dark:bg-[#24201A] group-hover:bg-[#FEF6D8] dark:group-hover:bg-[#2D261C]"
                                : "bg-white dark:bg-[#1A1D2E] group-hover:bg-[#F7F5FC] dark:group-hover:bg-[#242738]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6] max-w-[130px] truncate"
                                  title={link.shortCode}
                                >
                                  {link.shortCode}
                                </span>
                                {warning && (
                                  <button
                                    type="button"
                                    onClick={() => openWarningModal(link, warning)}
                                    className="text-amber-500 dark:text-amber-400 hover:text-amber-600 dark:hover:text-amber-300 transition-colors shrink-0"
                                    title="View warning details"
                                    aria-label="This link has been flagged — click for details"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              <CopyButton text={fullShortUrl} iconOnly />
                            </div>
                          </td>

                          {/* Folder Column (shown ONLY in All Links view) */}
                          {showFolderColumn && (
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              {link.folderId && link.folderName ? (
                                <button
                                  type="button"
                                  onClick={() => handleFolderChange(String(link.folderId))}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-opacity hover:opacity-85 max-w-[140px] ${folderTone.pill}`}
                                  title={`Open ${link.folderName}`}
                                >
                                  <Folder className={`w-3 h-3 shrink-0 ${folderTone.icon}`} />
                                  <span className="truncate">{link.folderName}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleFolderChange("uncategorized")}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-[#222638] border border-gray-200/80 dark:border-[#3A3D4E] text-[11px] font-medium text-[#64748B] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white transition-colors"
                                  title="Filter Uncategorized links"
                                >
                                  <FolderOpen className="w-3 h-3 shrink-0" />
                                  <span>Uncategorized</span>
                                </button>
                              )}
                            </td>
                          )}

                          {/* Destination */}
                          <td className="py-3.5 px-3 max-w-[165px] xl:max-w-[230px]">
                            <a
                              href={link.originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-[#1A1D2E] dark:text-gray-300 font-mono text-[11px] hover:text-[#7091E6] hover:underline"
                              title={link.originalUrl}
                            >
                              <span className="truncate">{link.originalUrl}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 text-[#8697C4] dark:text-gray-400" />
                            </a>
                          </td>

                          {/* Created */}
                          <td className="py-3.5 px-3 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                            {formatDate(link.createdAt)}
                          </td>

                          {/* Expires */}
                          <td className="py-3.5 px-3 text-[#8697C4] dark:text-gray-400 whitespace-nowrap">
                            {link.expiresAt ? formatDateTime(link.expiresAt) : "Never"}
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Badge variant={status.variant} size="sm" className="rounded-full px-2.5 py-1 normal-case tracking-normal font-semibold text-[11px]">
                                <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                <span>{status.label}</span>
                              </Badge>
                              {link.deactivatedByAdmin && link.deactivationReason && (
                                <button
                                  type="button"
                                  onClick={() => setDeactivatedReasonLink(link)}
                                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors"
                                  title="View why an administrator deactivated this link"
                                >
                                  Admin reason
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Clicks */}
                          <td className="py-3.5 px-3 text-right font-bold text-[#1A1D2E] dark:text-white whitespace-nowrap tabular-nums">
                            <button
                              type="button"
                              onClick={() => handleOpenStats(link.shortCode)}
                              className="hover:text-[#7091E6] hover:underline"
                              title="View quick stats"
                            >
                              {formatNumber(link.totalClicks || 0)}
                            </button>
                          </td>

                          {/* Clean Three-Dot Actions Menu */}
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <LinkRowActionsMenu
                              link={link}
                              fullShortUrl={fullShortUrl}
                              statusId={status.id}
                              warning={warning}
                              onMoveToFolder={(target) => {
                                setMoveError(null);
                                setMovingLink(target);
                              }}
                              onDeactivate={(target) => setDeactivatingLink(target)}
                              onViewWarning={openWarningModal}
                              onViewDeactivationReason={(target) =>
                                setDeactivatedReasonLink(target)
                              }
                            />
                          </td>
                        </tr>
                      );
                    })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              {!loading && totalItems > 0 && (
                <div className="px-5 py-3.5 border-t border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-col sm:flex-row items-center justify-between gap-3">
                  <p className="text-xs text-[#8697C4] dark:text-gray-400 font-medium">
                    Showing{" "}
                    <span className="font-bold text-[#1A1D2E] dark:text-white">
                      {rangeStart}–{rangeEnd}
                    </span>{" "}
                    of{" "}
                    <span className="font-bold text-[#1A1D2E] dark:text-white">
                      {formatNumber(totalItems)}
                    </span>{" "}
                    {totalItems === 1 ? "link" : "links"}
                  </p>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA] bg-white dark:bg-[#141722] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {pageNumbers.map((num, idx) =>
                      num === "..." ? (
                        <span
                          key={`dots-${idx}`}
                          className="px-1.5 text-xs text-[#8697C4] dark:text-gray-500"
                        >
                          ...
                        </span>
                      ) : (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setPage(num)}
                          className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-bold transition-colors ${
                            num === currentPage
                              ? "bg-[#3D52A0] text-white shadow-sm dark:bg-[#4E67C0]"
                              : "border border-transparent text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
                          }`}
                        >
                          {num}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setPage((p) => Math.min(Math.max(totalPages, 1), p + 1))
                      }
                      disabled={currentPage >= totalPages}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center border border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA] bg-white dark:bg-[#141722] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Folder CRUD & Move Link Modals ─────────────────────────────── */}
      <FolderFormModal
        mode="create"
        open={createFolderOpen}
        saving={folderFormSaving}
        error={folderFormError}
        onClose={() => {
          setCreateFolderOpen(false);
          if (pendingReturnMoveLink) {
            setMovingLink(pendingReturnMoveLink);
            setPendingReturnMoveLink(null);
          }
        }}
        onSubmit={handleCreateFolderSubmit}
      />

      <FolderFormModal
        mode="rename"
        open={!!renameFolderTarget}
        initialName={renameFolderTarget?.name || ""}
        saving={folderFormSaving}
        error={folderFormError}
        onClose={() => setRenameFolderTarget(null)}
        onSubmit={handleRenameFolderSubmit}
      />

      <DeleteFolderModal
        folder={deleteFolderTarget}
        deleting={deleteFolderLoading}
        error={deleteFolderError}
        onClose={() => setDeleteFolderTarget(null)}
        onConfirm={handleDeleteFolderConfirm}
      />

      <MoveToFolderModal
        link={movingLink}
        folders={folders}
        preselectFolderId={preselectMoveFolderId}
        moving={moveLoading}
        error={moveError}
        onClose={() => {
          setMovingLink(null);
          setPreselectMoveFolderId(null);
        }}
        onMove={handleMoveLinkSubmit}
        onRequestCreateFolder={() => {
          setPendingReturnMoveLink(movingLink);
          setMovingLink(null);
          setFolderFormError(null);
          setCreateFolderOpen(true);
        }}
      />

      {/* ── Warning Details Modal ──────────────────────────────────────── */}
      {warningModal && (() => {
        const { link, warning } = warningModal;
        const isOverdue =
          warning.deadline &&
          new Date(warning.deadline) < new Date() &&
          !warning.resolved_at;
        const wStatus = linkStatus(link, now);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm"
            onClick={(e) => e.target === e.currentTarget && closeWarningModal()}
          >
            <div
              ref={warningModalRef}
              className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      isOverdue
                        ? "bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-800/50"
                        : "bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50"
                    }`}
                  >
                    <ShieldAlert
                      className={`w-5 h-5 ${
                        isOverdue
                          ? "text-red-500 dark:text-rose-400"
                          : "text-amber-500 dark:text-amber-400"
                      }`}
                    />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#1A1D2E] dark:text-white">
                      Link Flagged
                    </h3>
                    {isOverdue && (
                      <Badge variant="danger" size="sm" className="mt-0.5">
                        OVERDUE
                      </Badge>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeWarningModal}
                  className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#EDE8F5]/40 dark:bg-[#2A2D3E]/40 border border-[#ADBBDA]/30 dark:border-[#3A3D4E] mb-4 space-y-1.5">
                <p className="text-xs text-[#8697C4] dark:text-gray-400">
                  Short Link:{" "}
                  <span className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6]">
                    /{link.shortCode}
                  </span>
                </p>
                <p className="text-xs text-[#8697C4] dark:text-gray-400">
                  Destination:{" "}
                  <a
                    href={link.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#1A1D2E] dark:text-gray-300 hover:text-[#7091E6] hover:underline break-all"
                  >
                    {link.originalUrl}
                  </a>
                </p>
              </div>

              <div
                className={`p-3.5 rounded-xl border mb-4 space-y-2 ${
                  isOverdue
                    ? "bg-red-50/50 dark:bg-rose-950/20 border-red-200 dark:border-rose-800/50"
                    : "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/50"
                }`}
              >
                <p
                  className={`text-xs font-bold uppercase tracking-wider ${
                    isOverdue
                      ? "text-red-800 dark:text-rose-300"
                      : "text-amber-800 dark:text-amber-300"
                  }`}
                >
                  Warning Details
                </p>
                <p className="text-xs text-[#1A1D2E] dark:text-gray-300">
                  <span className="text-[#8697C4] dark:text-gray-400">Reason: </span>
                  {warning.reason}
                </p>
                {warning.deadline && (
                  <p className="text-xs text-[#1A1D2E] dark:text-gray-300">
                    <span className="text-[#8697C4] dark:text-gray-400">
                      Action required by:{" "}
                    </span>
                    <strong>{formatDateTime(warning.deadline)}</strong>
                  </p>
                )}
                {warning.admin_notes && (
                  <p className="text-xs text-[#8697C4] dark:text-gray-400 italic">
                    Admin notes: {warning.admin_notes}
                  </p>
                )}
              </div>

              {warningError && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400">
                  {warningError}
                </div>
              )}

              {!warningConfirm ? (
                <div className="flex items-center justify-end gap-3">
                  <Button variant="outline" size="md" onClick={closeWarningModal}>
                    Close
                  </Button>
                  {wStatus.id === "active" && (
                    <Button
                      variant="danger"
                      size="md"
                      onClick={() => setWarningConfirm(true)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Deactivate Link
                    </Button>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-300 dark:border-rose-700 space-y-3">
                  <div className="flex items-center gap-2 text-red-800 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Confirm Deactivation
                    </span>
                  </div>
                  <p className="text-xs text-red-700 dark:text-rose-400">
                    Deactivating{" "}
                    <strong className="font-mono">/{link.shortCode}</strong> will return 410 Gone
                    for all visitors. This cannot be undone.
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setWarningConfirm(false)}
                      disabled={warningDeactivating}
                    >
                      Go Back
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={handleWarningDeactivate}
                      loading={warningDeactivating}
                    >
                      Confirm Deactivation
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Admin Deactivation Reason Modal */}
      {deactivatedReasonLink && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm"
          onClick={(e) =>
            e.target === e.currentTarget && setDeactivatedReasonLink(null)
          }
        >
          <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5 text-rose-500 dark:text-rose-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1A1D2E] dark:text-white">
                    Deactivated by Administrator
                  </h3>
                  <p className="text-[11px] font-mono text-[#8697C4] dark:text-[#ADBBDA]">
                    /{deactivatedReasonLink.shortCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeactivatedReasonLink(null)}
                className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/50 space-y-2 mb-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Reason
              </p>
              <p className="text-xs text-[#1A1D2E] dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                {deactivatedReasonLink.deactivationReason}
              </p>
              {deactivatedReasonLink.deactivatedAt && (
                <p className="text-[11px] text-[#8697C4] dark:text-gray-400 pt-1">
                  Deactivated on {formatDateTime(deactivatedReasonLink.deactivatedAt)}
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <Button
                variant="outline"
                size="md"
                onClick={() => setDeactivatedReasonLink(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {deactivatingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-rose-950/40 text-red-600 dark:text-rose-400 flex items-center justify-center mb-4 border border-red-100 dark:border-rose-900/50">
              <AlertTriangle className="w-6 h-6 stroke-[1.75]" />
            </div>

            <h3 className="text-lg font-bold text-[#1A1D2E] dark:text-white mb-2 tracking-tight">
              Deactivate Short Link?
            </h3>
            <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-6">
              Deactivating{" "}
              <span className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6]">
                /{deactivatingLink.shortCode}
              </span>{" "}
              will cause future visits to return a 410 Gone status. Historical click analytics will
              remain preserved. The alias will remain permanently reserved and cannot be reused.
            </p>

            <div className="flex items-center justify-end gap-3">
              <Button
                variant="outline"
                size="md"
                onClick={() => setDeactivatingLink(null)}
                disabled={deactivatingLoading}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={handleDeactivate}
                loading={deactivatingLoading}
              >
                Confirm Deactivation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Stats Modal */}
      {statsModalCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
              <span className="font-mono text-sm font-bold text-[#3D52A0] dark:text-[#7091E6]">
                /{statsModalCode}
              </span>
              <button
                type="button"
                onClick={() => setStatsModalCode(null)}
                className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {statsLoading ? (
              <div className="py-8 text-center text-xs text-[#8697C4] dark:text-gray-400">
                Loading quick stats...
              </div>
            ) : statsData ? (
              <div className="flex flex-col gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 flex justify-between items-center">
                  <span className="text-[#8697C4] dark:text-gray-400">Total Clicks:</span>
                  <span className="font-bold text-[#1A1D2E] dark:text-white text-base">
                    {formatNumber(statsData.totalClicks)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 flex justify-between items-center">
                  <span className="text-[#8697C4] dark:text-gray-400">Clicks (Last 24h):</span>
                  <span className="font-bold text-[#7091E6] text-base">
                    {formatNumber(statsData.clicksLast24Hours)}
                  </span>
                </div>
                <Link
                  href={`/dashboard/analytics?code=${statsModalCode}`}
                  className="w-full mt-2"
                >
                  <Button variant="primary" size="md" className="w-full gap-2">
                    <TrendingUp className="w-4 h-4" />
                    <span>View Full Analytics</span>
                  </Button>
                </Link>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
