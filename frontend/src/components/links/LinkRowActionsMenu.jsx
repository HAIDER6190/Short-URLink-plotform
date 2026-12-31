"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  FolderInput,
  Info,
  MoreVertical,
  QrCode,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { copyToClipboard } from "../../lib/utils";

export function LinkRowActionsMenu({
  link,
  fullShortUrl,
  statusId,
  warning,
  onMoveToFolder,
  onDeactivate,
  onViewWarning,
  onViewDeactivationReason,
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleScroll = () => setOpen(false);

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [open]);

  const toggleMenu = (e) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }

    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 196;
    const estHeight =
      180 + (warning ? 36 : 0) + (statusId === "active" ? 44 : 0);
    const left = Math.max(12, rect.right - menuWidth);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estHeight
        ? Math.max(12, rect.top - estHeight - 6)
        : rect.bottom + 6;

    setCoords({ top, left });
    setOpen(true);
  };

  const handleCopy = async () => {
    try {
      await copyToClipboard(fullShortUrl);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setOpen(false);
      }, 900);
    } catch {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        className={`w-8 h-8 rounded-xl border inline-flex items-center justify-center transition-colors ${
          open
            ? "bg-[#EDE8F5] dark:bg-[#2A2D3E] border-[#7091E6] text-[#3D52A0] dark:text-white"
            : "bg-white dark:bg-[#1A1D2E] border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E]"
        }`}
        title="Link actions"
        aria-label={`Actions for ${link.shortCode}`}
        aria-expanded={open}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-50 w-48 bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/60 dark:border-[#3A3D4E] shadow-2xl py-1.5"
        >
          <button
            type="button"
            onClick={handleCopy}
            className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1A1D2E] dark:text-gray-200 hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] flex items-center gap-2.5 transition-colors"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
            )}
            <span>{copied ? "Copied!" : "Copy Short Link"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onMoveToFolder(link);
            }}
            className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1A1D2E] dark:text-gray-200 hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] flex items-center gap-2.5 transition-colors"
          >
            <FolderInput className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
            <span>Move to Folder</span>
          </button>

          <Link
            href={`/dashboard/qr?code=${encodeURIComponent(link.shortCode)}`}
            onClick={() => setOpen(false)}
            className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1A1D2E] dark:text-gray-200 hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] flex items-center gap-2.5 transition-colors"
          >
            <QrCode className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
            <span>QR Code</span>
          </Link>

          <Link
            href={`/dashboard/analytics?code=${encodeURIComponent(link.shortCode)}`}
            onClick={() => setOpen(false)}
            className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#1A1D2E] dark:text-gray-200 hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] flex items-center gap-2.5 transition-colors"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
            <span>Detailed Analytics</span>
          </Link>

          {warning && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onViewWarning(link, warning);
              }}
              className="w-full px-3.5 py-2 text-left text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2.5 transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>View Warning</span>
            </button>
          )}

          {link.deactivatedByAdmin && link.deactivationReason && onViewDeactivationReason && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onViewDeactivationReason(link);
              }}
              className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors"
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>View Deactivation Reason</span>
            </button>
          )}

          {statusId === "active" && (
            <>
              <div className="my-1 border-t border-[#EDE8F5] dark:border-[#2A2D3E]" />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onDeactivate(link);
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-medium text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Deactivate Link</span>
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
