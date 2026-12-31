"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  AlertTriangle,
  Link2Off,
  ShieldBan,
  Info,
  BellRing,
  BellOff,
  ArrowRight,
  CheckCheck,
} from "lucide-react";
import { notificationApi } from "../../lib/api";
import {
  isPushSupported,
  getPushPermission,
  subscribeToPush,
  unsubscribeFromPush,
  isSubscribedToPush,
} from "../../lib/pushNotifications";
import { auth } from "../../lib/firebase";

const TYPE_CONFIG = {
  warning: {
    icon: AlertTriangle,
    iconClass: "text-amber-500 dark:text-amber-400",
    bgClass: "bg-amber-50 dark:bg-amber-950/40",
  },
  link_deactivated: {
    icon: Link2Off,
    iconClass: "text-red-500 dark:text-rose-400",
    bgClass: "bg-red-50 dark:bg-rose-950/40",
  },
  account_banned: {
    icon: ShieldBan,
    iconClass: "text-red-600 dark:text-rose-400",
    bgClass: "bg-red-50 dark:bg-rose-950/40",
  },
  info: {
    icon: Info,
    iconClass: "text-blue-500 dark:text-blue-400",
    bgClass: "bg-blue-50 dark:bg-blue-950/40",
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
  });
}

export function NotificationBell() {
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const ref = useRef(null);

  // Push notification state
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushDenied, setPushDenied] = useState(false);

  // Check push support on mount
  useEffect(() => {
    const supported = isPushSupported();
    setPushSupported(supported);
    if (supported) {
      setPushDenied(getPushPermission() === "denied");
      isSubscribedToPush().then(setPushSubscribed).catch(() => {});
    }
  }, []);

  // Fetch unread count
  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await notificationApi.getUnreadCount();
      setUnreadCount(res?.data?.count || 0);
    } catch {
      // silent — bell still renders
    }
  }, []);

  // Fetch on mount + poll every 60s + refresh on tab focus/visibility + sync when read
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60_000);

    const handleSync = () => {
      fetchUnreadCount();
    };
    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        fetchUnreadCount();
      }
    };

    window.addEventListener("shortlink:notifications-updated", handleSync);
    window.addEventListener("focus", handleSync);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener("shortlink:notifications-updated", handleSync);
      window.removeEventListener("focus", handleSync);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchUnreadCount]);

  // Click outside to close
  useEffect(() => {
    if (!open) return;
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Load ONLY unread notifications when opening the bell dropdown
  const handleToggle = async () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen) {
      setLoading(true);
      try {
        const res = await notificationApi.getAll({ unreadOnly: true, limit: 20 });
        setUnreadNotifications(res?.data || []);
      } catch {
        setUnreadNotifications([]);
      } finally {
        setLoading(false);
      }
    }
  };

  // Click an unread notification -> mark read + open full reader on /dashboard/notifications
  const handleSelectUnread = async (notif) => {
    setUnreadNotifications((prev) => prev.filter((n) => n.id !== notif.id));
    setUnreadCount((c) => Math.max(0, c - 1));
    setOpen(false);

    try {
      await notificationApi.markAsRead(notif.id);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("shortlink:notifications-updated"));
      }
    } catch {
      // silent — page still opens
    }

    router.push(`/dashboard/notifications?id=${encodeURIComponent(notif.id)}`);
  };

  // Mark all as read
  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await notificationApi.markAllAsRead();
      setUnreadNotifications([]);
      setUnreadCount(0);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("shortlink:notifications-updated"));
      }
    } catch {
      // silent
    } finally {
      setMarkingAll(false);
    }
  };

  // Toggle push notifications
  const handleTogglePush = async () => {
    if (!pushSupported || pushLoading) return;
    setPushLoading(true);

    try {
      const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
      if (!token) {
        setPushLoading(false);
        return;
      }

      if (pushSubscribed) {
        await unsubscribeFromPush(token);
        setPushSubscribed(false);
      } else {
        const success = await subscribeToPush(token);
        setPushSubscribed(success);
        if (!success && getPushPermission() === "denied") {
          setPushDenied(true);
        }
      }
    } catch {
      // silent
    } finally {
      setPushLoading(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      {/* Bell button */}
      <button
        type="button"
        onClick={handleToggle}
        className="relative p-2.5 rounded-xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E] bg-white dark:bg-[#1A1D2E] text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5]/80 dark:hover:bg-[#2A2D3E] transition-colors shadow-sm select-none"
        title="Unread notifications"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
      >
        <Bell className="w-4 h-4 stroke-[2.2]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1 leading-none shadow-sm">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown (Unread Notifications Only) */}
      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-2xl z-50 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#1A1D2E] dark:text-white uppercase tracking-wider">
                Unread Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[10px] font-bold text-[#3D52A0] dark:text-[#ADBBDA]">
                  {unreadCount}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="text-[10px] font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:underline disabled:opacity-50"
              >
                {markingAll ? "Marking..." : "Mark all as read"}
              </button>
            )}
          </div>

          {/* Push notification toggle */}
          {pushSupported && (
            <div className="px-4 py-2.5 border-b border-[#EDE8F5] dark:border-[#2A2D3E] flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px]">
                {pushSubscribed ? (
                  <BellRing className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6]" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-[#8697C4] dark:text-gray-400" />
                )}
                <span className="text-[#1A1D2E] dark:text-gray-300 font-medium">
                  {pushDenied
                    ? "Push blocked by browser"
                    : pushSubscribed
                    ? "Push notifications on"
                    : "Push notifications off"}
                </span>
              </div>
              {!pushDenied && (
                <button
                  type="button"
                  onClick={handleTogglePush}
                  disabled={pushLoading}
                  className={`text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors disabled:opacity-50 ${
                    pushSubscribed
                      ? "text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/30"
                      : "text-[#3D52A0] dark:text-[#7091E6] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
                  }`}
                >
                  {pushLoading ? "..." : pushSubscribed ? "Turn off" : "Turn on"}
                </button>
              )}
            </div>
          )}

          {/* Unread Body */}
          <div className="max-h-72 overflow-y-auto">
            {loading ? (
              <div className="py-8 text-center text-xs text-[#8697C4] dark:text-gray-400">
                Loading unread notifications...
              </div>
            ) : unreadNotifications.length === 0 ? (
              <div className="py-8 px-4 text-center flex flex-col items-center gap-1.5">
                <CheckCheck className="w-5 h-5 text-emerald-500/80 dark:text-emerald-400/80" />
                <p className="text-xs font-medium text-[#1A1D2E] dark:text-white">
                  You&apos;re all caught up
                </p>
                <p className="text-[11px] text-[#8697C4] dark:text-gray-400">
                  No unread notifications right now.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
                {unreadNotifications.map((notif) => {
                  const config = TYPE_CONFIG[notif.type] || TYPE_CONFIG.info;
                  const Icon = config.icon;

                  return (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => handleSelectUnread(notif)}
                      className="w-full text-left px-4 py-3 flex gap-3 hover:bg-[#EDE8F5]/50 dark:hover:bg-[#242738]/70 transition-colors"
                    >
                      <div
                        className={`w-8 h-8 rounded-lg ${config.bgClass} flex items-center justify-center shrink-0 mt-0.5`}
                      >
                        <Icon className={`w-4 h-4 ${config.iconClass}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold truncate text-[#1A1D2E] dark:text-white">
                            {notif.title}
                          </p>
                          <span className="w-2 h-2 rounded-full bg-[#3D52A0] dark:bg-[#7091E6] shrink-0 mt-1" />
                        </div>
                        <p className="text-[11px] text-[#8697C4] dark:text-gray-400 line-clamp-2 mt-0.5">
                          {notif.message}
                        </p>
                        <p className="text-[10px] text-[#ADBBDA] dark:text-gray-500 mt-1">
                          {timeAgo(notif.created_at)} · Click to read
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer: Always let user view full notification history */}
          <Link
            href="/dashboard/notifications"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between px-4 py-2.5 border-t border-[#EDE8F5] dark:border-[#2A2D3E] bg-[#EDE8F5]/30 dark:bg-[#141724] text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E]/70 transition-colors"
          >
            <span>View all notifications</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
