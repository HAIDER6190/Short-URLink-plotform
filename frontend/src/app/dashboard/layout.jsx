"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "../../components/layout/Sidebar";
import { useAuth } from "../../context/AuthContext";
import { Menu, X, Link2 } from "lucide-react";
import { NotificationBell } from "../../components/common/NotificationBell";
import { BannedAccountBanner } from "../../components/common/BannedAccountBanner";

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const { firebaseUser, backendUser, banInfo, isEmailVerified, loading } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDraggingDrawer, setIsDraggingDrawer] = useState(false);

  const touchStartRef = useRef({ x: 0, y: 0, time: 0, axis: null });

  const closeMobileSidebar = useCallback(() => {
    setIsDraggingDrawer(false);
    setDragOffsetX(0);
    touchStartRef.current.axis = null;
    setMobileSidebarOpen(false);
  }, []);

  const handleDrawerTouchStart = (e) => {
    if (!mobileSidebarOpen || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      axis: null,
    };
  };

  const handleDrawerTouchMove = (e) => {
    if (!mobileSidebarOpen || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    if (!touchStartRef.current.axis) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        touchStartRef.current.axis = "y";
        return;
      }
      if (dx < -6 && Math.abs(dx) > Math.abs(dy)) {
        touchStartRef.current.axis = "x";
        setIsDraggingDrawer(true);
      }
    }

    if (touchStartRef.current.axis === "x") {
      setDragOffsetX(Math.max(-256, Math.min(0, dx)));
    }
  };

  const handleDrawerTouchEnd = () => {
    if (touchStartRef.current.axis !== "x") {
      touchStartRef.current.axis = null;
      return;
    }

    const elapsed = Math.max(Date.now() - touchStartRef.current.time, 1);
    const velocity = dragOffsetX / elapsed; // px per ms (negative = swiping left)

    if (dragOffsetX < -64 || velocity < -0.35) {
      closeMobileSidebar();
    } else {
      setIsDraggingDrawer(false);
      setDragOffsetX(0);
      touchStartRef.current.axis = null;
    }
  };

  useEffect(() => {
    if (!mobileSidebarOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        closeMobileSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileSidebarOpen, closeMobileSidebar]);

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) {
      router.push("/login");
    } else if (!isEmailVerified) {
      router.push("/verify-email");
    }
  }, [firebaseUser, isEmailVerified, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EDE8F5] dark:bg-[#0f1117]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#3D52A0] to-[#7091E6] flex items-center justify-center text-white animate-pulse shadow-md">
            <Link2 className="w-5 h-5" />
          </div>
          <span className="text-xs font-semibold text-[#8697C4] dark:text-gray-400">
            Loading workspace...
          </span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !isEmailVerified) {
    return null;
  }

  // Intercept banned users completely — block all workspace access
  const activeBan =
    banInfo ||
    (backendUser?.bannedUntil && new Date(backendUser.bannedUntil) > new Date()
      ? {
          isBanned: true,
          bannedUntil: backendUser.bannedUntil,
          banReason: backendUser.banReason,
        }
      : null);

  if (activeBan) {
    return (
      <div className="min-h-screen bg-[#EDE8F5] dark:bg-[#0f1117] transition-colors duration-200">
        <BannedAccountBanner banInfo={activeBan} />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#EDE8F5] dark:bg-[#0f1117] transition-colors duration-200">
      {/* Desktop Persistent Sidebar */}
      <div className="hidden lg:block h-screen sticky top-0">
        <Sidebar className="h-full" />
      </div>

      {/* Mobile Drawer Sidebar — always mounted on <lg so slide-in and swipe-back run immediately */}
      <div
        aria-hidden={!mobileSidebarOpen}
        className={`lg:hidden fixed inset-0 z-50 flex transition-all duration-200 ease-out ${
          mobileSidebarOpen
            ? "visible pointer-events-auto"
            : "invisible pointer-events-none"
        }`}
      >
        <div
          onClick={closeMobileSidebar}
          className={`fixed inset-0 bg-[#1A1D2E]/60 backdrop-blur-sm transition-opacity duration-200 ease-out ${
            mobileSidebarOpen ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          onTouchStart={handleDrawerTouchStart}
          onTouchMove={handleDrawerTouchMove}
          onTouchEnd={handleDrawerTouchEnd}
          onTouchCancel={handleDrawerTouchEnd}
          style={
            isDraggingDrawer
              ? { transform: `translateX(${dragOffsetX}px)`, transition: "none" }
              : undefined
          }
          className={`relative z-10 w-64 max-w-[82vw] bg-white dark:bg-[#1A1D2E] h-full shadow-2xl flex flex-col transform transition-transform duration-200 ease-out ${
            mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex justify-end px-3 pt-3 shrink-0">
            <button
              type="button"
              onClick={closeMobileSidebar}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <Sidebar
            className="border-r-0 flex-1 min-h-0 w-full overflow-y-auto shadow-none pt-2"
            onNavigate={closeMobileSidebar}
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top toggle (only shown below lg) */}
        <div className="lg:hidden h-14 bg-white dark:bg-[#1A1D2E] border-b border-[#ADBBDA]/30 dark:border-[#2A2D3E] px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-1.5 rounded-lg text-[#3D52A0] dark:text-[#ADBBDA] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-[#1A1D2E] dark:text-white truncate">
            ShortLink Workspace
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
          </div>
        </div>

        <main className="flex-1 p-4 sm:p-8 lg:p-10 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
