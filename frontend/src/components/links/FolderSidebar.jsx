"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Folder,
  FolderOpen,
  FolderPlus,
  Info,
  Layers,
  MoreVertical,
  PanelLeftClose,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

const FOLDER_TONES = [
  {
    icon: "text-amber-500 dark:text-amber-400",
    pill: "bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/50",
  },
  {
    icon: "text-sky-500 dark:text-sky-400",
    pill: "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
  },
  {
    icon: "text-blue-500 dark:text-blue-400",
    pill: "bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50",
  },
  {
    icon: "text-emerald-500 dark:text-emerald-400",
    pill: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50",
  },
  {
    icon: "text-orange-500 dark:text-orange-400",
    pill: "bg-orange-50 text-orange-700 border-orange-200/80 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800/50",
  },
];

export function getFolderTone(index = 0) {
  return FOLDER_TONES[Math.abs(index) % FOLDER_TONES.length];
}

export function FolderSidebar({
  open = false,
  onClose,
  folders = [],
  allCount = 0,
  uncategorizedCount = 0,
  selectedFolder = "all",
  loading = false,
  onSelectFolder,
  onOpenCreate,
  onOpenRename,
  onOpenDelete,
}) {
  const [menuState, setMenuState] = useState(null); // { folder, top, left } | null
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setMenuState(null);
    }
  }, [open]);

  useEffect(() => {
    if (!menuState) return;
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuState(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setMenuState(null);
    };
    const handleScroll = () => setMenuState(null);

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [menuState]);

  const handleToggleMenu = (e, folder) => {
    e.stopPropagation();
    if (menuState && String(menuState.folder.id) === String(folder.id)) {
      setMenuState(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 148;
    const left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top = spaceBelow < 110 ? rect.top - 88 : rect.bottom + 4;
    setMenuState({ folder, top, left });
  };

  const renderPanelContent = (isDrawer = false) => (
    <div
      className={
        isDrawer
          ? "flex flex-col gap-3 h-full"
          : "bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-4 shadow-card dark:shadow-darkCard flex flex-col gap-3"
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 min-w-0">
          <Folder className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
          <h2 className="text-sm font-bold text-[#1A1D2E] dark:text-white tracking-tight">
            Folders
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border border-[#ADBBDA]/70 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA] bg-white dark:bg-[#141722] hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] transition-colors shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>New Folder</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] transition-colors"
            title="Collapse folders panel"
            aria-label="Collapse folders panel"
          >
            {isDrawer ? (
              <X className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Folder navigation items */}
      {loading ? (
        <div className="space-y-2 py-1">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="h-9 rounded-xl bg-[#EDE8F5]/70 dark:bg-[#2A2D3E] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <nav className="flex flex-col gap-1 max-h-[380px] lg:max-h-[460px] overflow-y-auto pr-0.5">
          {/* All Links */}
          <button
            type="button"
            onClick={() => onSelectFolder("all")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs transition-all border-l-[3px] ${
              selectedFolder === "all"
                ? "bg-[#EDE8F5]/85 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-white font-semibold border-l-[#3D52A0] dark:border-l-[#7091E6] rounded-r-xl rounded-l-sm"
                : "text-[#1A1D2E] dark:text-gray-300 font-medium border-l-transparent hover:bg-[#EDE8F5]/45 dark:hover:bg-[#242738] rounded-xl"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Layers className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0" />
              <span className="truncate">All Links</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                selectedFolder === "all"
                  ? "bg-[#3D52A0]/15 dark:bg-[#7091E6]/25 text-[#3D52A0] dark:text-white"
                  : "bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]"
              }`}
            >
              {allCount}
            </span>
          </button>

          {/* Uncategorized */}
          <button
            type="button"
            onClick={() => onSelectFolder("uncategorized")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs transition-all border-l-[3px] ${
              selectedFolder === "uncategorized"
                ? "bg-[#EDE8F5]/85 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-white font-semibold border-l-[#3D52A0] dark:border-l-[#7091E6] rounded-r-xl rounded-l-sm"
                : "text-[#1A1D2E] dark:text-gray-300 font-medium border-l-transparent hover:bg-[#EDE8F5]/45 dark:hover:bg-[#242738] rounded-xl"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <FolderOpen className="w-4 h-4 text-[#8697C4] dark:text-gray-400 shrink-0" />
              <span className="truncate">Uncategorized</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                selectedFolder === "uncategorized"
                  ? "bg-[#3D52A0]/15 dark:bg-[#7091E6]/25 text-[#3D52A0] dark:text-white"
                  : "bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]"
              }`}
            >
              {uncategorizedCount}
            </span>
          </button>

          {folders.length > 0 && (
            <div className="my-1 border-t border-[#EDE8F5] dark:border-[#2A2D3E]" />
          )}

          {/* Customer-Created Folders */}
          {folders.map((folder, index) => {
            const isSelected = String(selectedFolder) === String(folder.id);
            const tone = getFolderTone(index);
            const isMenuOpen =
              menuState && String(menuState.folder.id) === String(folder.id);

            return (
              <div
                key={folder.id}
                className={`group flex items-center justify-between gap-1 pl-3 pr-1.5 py-2 text-xs transition-all border-l-[3px] ${
                  isSelected
                    ? "bg-[#EDE8F5]/85 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-white font-semibold border-l-[#3D52A0] dark:border-l-[#7091E6] rounded-r-xl rounded-l-sm"
                    : "text-[#1A1D2E] dark:text-gray-300 font-medium border-l-transparent hover:bg-[#EDE8F5]/45 dark:hover:bg-[#242738] rounded-xl"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectFolder(String(folder.id))}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left py-0.5"
                  title={folder.name}
                >
                  <Folder className={`w-4 h-4 shrink-0 ${tone.icon}`} />
                  <span className="truncate">{folder.name}</span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                      isSelected
                        ? "bg-[#3D52A0]/15 dark:bg-[#7091E6]/25 text-[#3D52A0] dark:text-white"
                        : "bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#ADBBDA]"
                    }`}
                  >
                    {folder.linkCount}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => handleToggleMenu(e, folder)}
                    className={`p-1 rounded-lg transition-colors ${
                      isMenuOpen
                        ? "bg-[#EDE8F5] dark:bg-[#35394E] text-[#3D52A0] dark:text-white"
                        : "text-[#8697C4] dark:text-gray-400 hover:text-[#3D52A0] dark:hover:text-white hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E]"
                    }`}
                    title={`Options for ${folder.name}`}
                    aria-label={`Folder options for ${folder.name}`}
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </nav>
      )}

      {/* Helpful footer tip */}
      <div className="mt-auto p-3 rounded-xl bg-[#EDE8F5]/65 dark:bg-[#222638] border border-[#ADBBDA]/35 dark:border-[#3A3D4E] flex items-start gap-2.5 text-[11px] leading-relaxed text-[#3D52A0] dark:text-[#ADBBDA]">
        <Info className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6] shrink-0 mt-0.5" />
        <span>Select a folder to filter your links and save screen space.</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Panel (pushes table smoothly when open; full width when collapsed) */}
      <aside
        aria-hidden={!open}
        className={`hidden lg:block shrink-0 overflow-hidden transition-[width,opacity,margin] duration-300 ease-in-out ${
          open
            ? "w-[260px] xl:w-[272px] opacity-100 mr-5"
            : "w-0 opacity-0 mr-0 pointer-events-none"
        }`}
      >
        <div className="w-[260px] xl:w-[272px]">{renderPanelContent(false)}</div>
      </aside>

      {/* Mobile Drawer Overlay (keeps table full-width instead of squeezing on small screens) */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#1A1D2E]/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-[#1A1D2E] shadow-2xl border-r border-[#ADBBDA]/40 dark:border-[#2A2D3E] p-4 overflow-y-auto">
            {renderPanelContent(true)}
          </div>
        </div>
      )}

      {/* Three-dot dropdown menu for custom folders */}
      {menuState && (
        <div
          ref={menuRef}
          style={{ top: menuState.top, left: menuState.left }}
          className="fixed z-[60] w-36 bg-white dark:bg-[#1A1D2E] rounded-xl border border-[#ADBBDA]/60 dark:border-[#3A3D4E] shadow-xl py-1.5"
        >
          <button
            type="button"
            onClick={() => {
              const target = menuState.folder;
              setMenuState(null);
              onOpenRename(target);
            }}
            className="w-full px-3 py-2 text-left text-xs font-medium text-[#1A1D2E] dark:text-gray-200 hover:bg-[#EDE8F5]/70 dark:hover:bg-[#2A2D3E] flex items-center gap-2 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-[#3D52A0] dark:text-[#7091E6]" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const target = menuState.folder;
              setMenuState(null);
              onOpenDelete(target);
            }}
            className="w-full px-3 py-2 text-left text-xs font-medium text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/40 flex items-center gap-2 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}
    </>
  );
}
