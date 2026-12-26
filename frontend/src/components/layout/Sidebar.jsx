"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Link2,
  PlusCircle,
  BarChart3,
  QrCode,
  Settings,
  LogOut,
  ChevronRight,
  ShieldAlert,
  Users,
  Activity,
  Bell,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { adminApi } from "../../lib/api";

export function Sidebar({ className = "", onNavigate }) {
  const pathname = usePathname();
  const { logout, backendUser } = useAuth();
  const [pendingReportsCount, setPendingReportsCount] = useState(0);

  const isAdmin = backendUser?.role === "admin";

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    adminApi
      .listReports("pending")
      .then((res) => {
        if (!cancelled && res?.data) {
          const count = Array.isArray(res.data) ? res.data.length : 0;
          setPendingReportsCount(count);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isAdmin, pathname]);

  const navigation = isAdmin
    ? [
      { name: "Overview", href: "/dashboard/admin", icon: LayoutDashboard },
      { name: "Users", href: "/dashboard/admin/users", icon: Users },
      { name: "Activity", href: "/dashboard/admin/activity", icon: Activity },
      { name: "Reports", href: "/dashboard/admin/reports", icon: ShieldAlert },
      { name: "All links", href: "/dashboard/admin/links", icon: Link2 },
      { name: "Notifications", href: "/dashboard/notifications", icon: Bell },
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
    ]
    : [
      { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { name: "My Links", href: "/dashboard/links", icon: Link2 },
      { name: "Create Link", href: "/dashboard/links/create", icon: PlusCircle },
      { name: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
      { name: "QR Codes", href: "/dashboard/qr", icon: QrCode },
      { name: "Notifications", href: "/dashboard/notifications", icon: Bell },
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
    ];

  return (
    <aside
      className={`w-64 bg-white/95 dark:bg-[#1A1D2E]/95 backdrop-blur-md border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E] flex flex-col justify-between py-6 px-4 shrink-0 shadow-sm transition-colors duration-200 ${className}`}
    >
      <div>
        {/* Brand Logo */}
        <Link
          href="/"
          onClick={() => onNavigate?.()}
          className="flex items-center gap-2.5 px-3 mb-8 group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#3D52A0] to-[#7091E6] flex items-center justify-center text-white shadow-md shadow-[#3D52A0]/20 group-hover:scale-105 transition-transform">
            <Link2 className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-bold tracking-tight text-[#1A1D2E] dark:text-white leading-none">
              ShortLink
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#8697C4] dark:text-[#ADBBDA] mt-0.5">
              {isAdmin ? "Admin" : "Workspace"}
            </span>
          </div>
        </Link>

        {/* Navigation list */}
        <nav className="flex flex-col gap-1">
          {navigation.map((item) => {
            const isActive =
              item.href === "/dashboard" || item.href === "/dashboard/admin"
                ? pathname === item.href
                : pathname.startsWith(item.href);

            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => onNavigate?.()}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 select-none ${isActive
                    ? "bg-[#3D52A0] text-white shadow-sm shadow-[#3D52A0]/25 font-semibold"
                    : "text-[#3D52A0]/80 dark:text-gray-300 hover:bg-[#EDE8F5]/80 dark:hover:bg-[#2A2D3E] hover:text-[#3D52A0] dark:hover:text-white"
                  }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-[#8697C4] dark:text-gray-400"}`} />
                  <span>{item.name}</span>
                  {item.name === "Reports" && pendingReportsCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full leading-none transition-colors ${
                        isActive
                          ? "bg-white/25 text-white"
                          : "bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60"
                      }`}
                    >
                      {pendingReportsCount}
                    </span>
                  )}
                </div>
                {isActive && <ChevronRight className="w-3.5 h-3.5 text-white/70" />}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* User profile & Logout */}
      <div className="pt-4 border-t border-[#EDE8F5] dark:border-[#2A2D3E] flex flex-col gap-2">
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="w-9 h-9 rounded-xl bg-[#EDE8F5] dark:bg-[#2A2D3E] border border-[#ADBBDA]/50 dark:border-[#3A3D4E] flex items-center justify-center text-xs font-bold text-[#3D52A0] dark:text-[#ADBBDA]">
            {(backendUser?.fullName || "U").slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col min-w-0">
            <p className="text-xs font-semibold text-[#1A1D2E] dark:text-white truncate">
              {backendUser?.fullName || "ShortLink User"}
            </p>
            <p className="text-[11px] text-[#8697C4] dark:text-gray-400 truncate">
              {backendUser?.email || ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            logout();
          }}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-red-600 dark:text-rose-400 hover:bg-red-50/80 dark:hover:bg-rose-950/40 transition-colors w-full"
        >
          <LogOut className="w-4 h-4 text-red-500 dark:text-rose-400" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
