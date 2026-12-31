"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Bell,
  AlertTriangle,
  Link2Off,
  ShieldBan,
  Info,
  Clock,
  CheckCheck,
  ArrowLeft,
  Inbox,
  MailOpen,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Card } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { notificationApi } from "../../../lib/api";
import { formatDateTime } from "../../../lib/utils";

const TYPE_META = {
  warning: {
    label: "Warning",
    badgeVariant: "warning",
    icon: AlertTriangle,
    iconClass: "text-amber-600 dark:text-amber-400",
    bgClass: "bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50",
  },
  link_deactivated: {
    label: "Link Deactivated",
    badgeVariant: "danger",
    icon: Link2Off,
    iconClass: "text-rose-600 dark:text-rose-400",
    bgClass: "bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/50",
  },
  account_banned: {
    label: "Account Suspended",
    badgeVariant: "danger",
    icon: ShieldBan,
    iconClass: "text-rose-600 dark:text-rose-400",
    bgClass: "bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/50",
  },
  info: {
    label: "Information",
    badgeVariant: "primary",
    icon: Info,
    iconClass: "text-[#3D52A0] dark:text-[#7091E6]",
    bgClass: "bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/50 dark:border-[#3A3D4E]",
  },
};

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function NotificationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const [notifications, setNotifications] = useState([]);
  const [selectedId, setSelectedId] = useState(queryId || null);
  const [filter, setFilter] = useState("all"); // "all" | "unread"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const notifyBell = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("shortlink:notifications-updated"));
    }
  };

  const markSingleAsRead = useCallback(async (notif) => {
    if (!notif || notif.is_read) return;

    setNotifications((prev) =>
      prev.map((item) =>
        String(item.id) === String(notif.id) ? { ...item, is_read: true } : item
      )
    );

    try {
      await notificationApi.markAsRead(notif.id);
      notifyBell();
    } catch {
      // Keep UI responsive; next sync will reconcile if network failed
    }
  }, []);

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await notificationApi.getAll({ limit: 100 });
      let list = Array.isArray(res?.data) ? res.data : [];

      // If opened with a specific notification ?id=... that isn't in the newest 100, fetch it directly
      if (queryId && !list.some((n) => String(n.id) === String(queryId))) {
        try {
          const singleRes = await notificationApi.getById(queryId);
          if (singleRes?.data) {
            list = [singleRes.data, ...list];
          }
        } catch {
          // Ignore missing/unauthorized ID
        }
      }

      setNotifications(list);

      if (queryId) {
        const target = list.find((n) => String(n.id) === String(queryId));
        if (target) {
          setSelectedId(String(target.id));
          if (!target.is_read) {
            markSingleAsRead(target);
          }
        }
      }
    } catch (err) {
      setError(err.message || "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [queryId, markSingleAsRead]);

  useEffect(() => {
    loadNotifications();

    const handleRefresh = () => {
      loadNotifications({ silent: true });
    };
    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        loadNotifications({ silent: true });
      }
    };

    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadNotifications]);

  // Keep selectedId in sync if ?id= changes while already on page
  useEffect(() => {
    if (!queryId || notifications.length === 0) return;
    const match = notifications.find((n) => String(n.id) === String(queryId));
    if (match) {
      setSelectedId(String(match.id));
      if (!match.is_read) {
        markSingleAsRead(match);
      }
    }
  }, [queryId, notifications, markSingleAsRead]);

  const handleSelectNotification = (notif) => {
    setSelectedId(String(notif.id));
    if (!notif.is_read) {
      markSingleAsRead(notif);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      notifyBell();
    } catch {
      // silent
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, filter]);

  const selectedNotification = useMemo(
    () => notifications.find((n) => String(n.id) === String(selectedId)) || null,
    [notifications, selectedId]
  );

  const selectedMeta = selectedNotification
    ? TYPE_META[selectedNotification.type] || TYPE_META.info
    : null;
  const SelectedIcon = selectedMeta?.icon || Bell;

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6">
      <DashboardHeader
        title="Notifications"
        subtitle="View all alerts and messages for your ShortLink account."
        showCreateLink={false}
        actions={
          unreadCount > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllRead}
              loading={markingAll}
              className="gap-1.5"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </Button>
          ) : null
        }
      />

      {error ? (
        <Card className="p-8 text-center border border-rose-200 dark:border-rose-900/50">
          <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
        </Card>
      ) : loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-4 space-y-3 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E] animate-pulse"
              />
            ))}
          </Card>
          <Card className="lg:col-span-7 p-8 hidden lg:flex items-center justify-center border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
            <div className="h-32 w-full rounded-xl bg-[#EDE8F5]/50 dark:bg-[#2A2D3E] animate-pulse" />
          </Card>
        </div>
      ) : notifications.length === 0 ? (
        <Card className="py-16 px-6 text-center border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
          <div className="w-12 h-12 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center mx-auto mb-4">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white mb-1">
            No notifications yet
          </h3>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 max-w-sm mx-auto">
            Account alerts and platform notifications will appear here when they arrive.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Notification List (hidden on mobile when reading a selected item) */}
          <Card
            className={`lg:col-span-5 p-0 overflow-hidden border border-[#ADBBDA]/50 dark:border-[#2A2D3E] ${
              selectedNotification ? "hidden lg:block" : "block"
            }`}
          >
            {/* Filter Tabs */}
            <div className="px-4 py-3 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#EDE8F5]/70 dark:bg-[#2A2D3E] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    filter === "all"
                      ? "bg-[#3D52A0] text-white shadow-sm"
                      : "text-[#3D52A0]/80 dark:text-gray-300 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
                >
                  All ({notifications.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("unread")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    filter === "unread"
                      ? "bg-[#3D52A0] text-white shadow-sm"
                      : "text-[#3D52A0]/80 dark:text-gray-300 hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
                >
                  Unread ({unreadCount})
                </button>
              </div>
            </div>

            {/* List */}
            {visibleNotifications.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <CheckCheck className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
                <p className="text-xs font-medium text-[#1A1D2E] dark:text-white">
                  No unread notifications
                </p>
                <p className="text-[11px] text-[#8697C4] dark:text-gray-400 mt-0.5">
                  Switch to &ldquo;All&rdquo; to read earlier notifications.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E] max-h-[600px] overflow-y-auto">
                {visibleNotifications.map((notif) => {
                  const meta = TYPE_META[notif.type] || TYPE_META.info;
                  const Icon = meta.icon;
                  const isSelected = String(notif.id) === String(selectedId);

                  return (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => handleSelectNotification(notif)}
                      className={`w-full text-left px-4 py-3.5 flex gap-3 transition-colors ${
                        isSelected
                          ? "bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] border-l-4 border-l-[#3D52A0] dark:border-l-[#7091E6]"
                          : notif.is_read
                          ? "hover:bg-[#EDE8F5]/30 dark:hover:bg-[#242738]/50 opacity-75"
                          : "bg-[#EDE8F5]/25 dark:bg-[#1E2235] hover:bg-[#EDE8F5]/60 dark:hover:bg-[#242738]"
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl ${meta.bgClass} flex items-center justify-center shrink-0 mt-0.5`}
                      >
                        <Icon className={`w-4 h-4 ${meta.iconClass}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-xs font-semibold truncate ${
                              notif.is_read && !isSelected
                                ? "text-[#3D52A0]/80 dark:text-gray-300"
                                : "text-[#1A1D2E] dark:text-white"
                            }`}
                          >
                            {notif.title}
                          </p>
                          {!notif.is_read && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#3D52A0] dark:bg-[#7091E6] shrink-0 mt-1"
                              title="Unread"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-[#8697C4] dark:text-gray-400 line-clamp-2 mt-0.5">
                          {notif.message}
                        </p>
                        <p className="text-[10px] text-[#ADBBDA] dark:text-gray-500 mt-1">
                          {timeAgo(notif.created_at)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Read-Only Full Notification Reader */}
          <Card
            className={`lg:col-span-7 border border-[#ADBBDA]/50 dark:border-[#2A2D3E] min-h-[340px] flex flex-col ${
              selectedNotification ? "block" : "hidden lg:flex"
            }`}
          >
            {selectedNotification ? (
              <div className="flex flex-col gap-5">
                {/* Mobile back control */}
                <div className="lg:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      if (queryId) {
                        router.replace("/dashboard/notifications");
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to all notifications</span>
                  </button>
                </div>

                {/* Reader Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl ${selectedMeta.bgClass} flex items-center justify-center shrink-0`}
                    >
                      <SelectedIcon className={`w-5 h-5 ${selectedMeta.iconClass}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <Badge variant={selectedMeta.badgeVariant} size="sm">
                          {selectedMeta.label}
                        </Badge>
                        <Badge
                          variant={selectedNotification.is_read ? "neutral" : "primary"}
                          size="sm"
                        >
                          {selectedNotification.is_read ? "Read" : "Unread"}
                        </Badge>
                      </div>
                      <h2 className="text-lg font-bold text-[#1A1D2E] dark:text-white leading-snug">
                        {selectedNotification.title}
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Timestamp */}
                <div className="flex items-center gap-2 text-xs text-[#8697C4] dark:text-gray-400">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{formatDateTime(selectedNotification.created_at)}</span>
                  <span>({timeAgo(selectedNotification.created_at)})</span>
                </div>

                {/* Full Message Body (Strictly Read-Only) */}
                <div className="p-5 rounded-2xl bg-[#EDE8F5]/45 dark:bg-[#2A2D3E]/50 border border-[#ADBBDA]/35 dark:border-[#3A3D4E]">
                  <p className="text-sm text-[#1A1D2E] dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                    {selectedNotification.message}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-6">
                <div className="w-12 h-12 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#8697C4] dark:text-[#ADBBDA] flex items-center justify-center mb-3">
                  <MailOpen className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-semibold text-[#1A1D2E] dark:text-white">
                  Select a notification to read
                </h3>
                <p className="text-xs text-[#8697C4] dark:text-gray-400 mt-1 max-w-xs">
                  Click any item from the list to view its complete message here.
                </p>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}
