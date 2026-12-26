"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Pencil,
  X,
} from "lucide-react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

export function FolderFormModal({
  mode = "create", // "create" | "rename"
  open,
  initialName = "",
  saving = false,
  error = null,
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState(initialName);
  const [localError, setLocalError] = useState(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setLocalError(null);
    }
  }, [open, initialName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const isRename = mode === "rename";
  const normalizedLen = name.trim().replace(/\s+/g, " ").length;

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = name.trim().replace(/\s+/g, " ");
    if (!cleaned) {
      setLocalError("Folder name is required.");
      return;
    }
    if (cleaned.length > 30) {
      setLocalError("Folder name must be 30 characters or fewer.");
      return;
    }
    setLocalError(null);
    onSubmit(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
              {isRename ? (
                <Pencil className="w-5 h-5" />
              ) : (
                <FolderPlus className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
                {isRename ? "Rename Folder" : "Create Folder"}
              </h3>
              <p className="text-xs text-[#8697C4] dark:text-gray-400">
                {isRename
                  ? "Update the folder name."
                  : "Organize links into a new folder."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Folder Name"
            type="text"
            icon={Folder}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder="e.g., Marketing, Products"
            maxLength={30}
            autoFocus
            error={localError || error}
            helperText={`${normalizedLen}/30 characters. Must be unique to your account.`}
          />

          <div className="flex items-center justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={saving}
              disabled={!name.trim()}
            >
              {isRename ? "Save Name" : "Create Folder"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DeleteFolderModal({
  folder,
  deleting = false,
  error = null,
  onClose,
  onConfirm,
}) {
  useEffect(() => {
    if (!folder) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !deleting) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [folder, deleting, onClose]);

  if (!folder) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
        <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-rose-950/40 text-red-600 dark:text-rose-400 flex items-center justify-center mb-4 border border-red-100 dark:border-rose-900/50">
          <AlertTriangle className="w-6 h-6 stroke-[1.75]" />
        </div>

        <h3 className="text-lg font-bold text-[#1A1D2E] dark:text-white mb-2 tracking-tight">
          Delete Folder &ldquo;{folder.name}&rdquo;?
        </h3>
        <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed mb-4">
          Deleting this folder will <strong className="text-[#1A1D2E] dark:text-white">not</strong>{" "}
          delete your short links, analytics, or redirects.{" "}
          {folder.linkCount > 0 ? (
            <>
              Its <strong className="text-[#3D52A0] dark:text-[#7091E6]">{folder.linkCount}</strong>{" "}
              {folder.linkCount === 1 ? "link" : "links"} will automatically move to{" "}
              <strong className="text-[#1A1D2E] dark:text-white">Uncategorized</strong>.
            </>
          ) : (
            "This folder is currently empty."
          )}
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            onClick={onConfirm}
            loading={deleting}
          >
            Delete Folder
          </Button>
        </div>
      </div>
    </div>
  );
}

export function MoveToFolderModal({
  link,
  folders = [],
  preselectFolderId = null,
  moving = false,
  error = null,
  onClose,
  onMove,
  onRequestCreateFolder,
}) {
  const currentId = link?.folderId ? String(link.folderId) : "";
  const [targetId, setTargetId] = useState(
    preselectFolderId ? String(preselectFolderId) : currentId
  );

  useEffect(() => {
    if (link) {
      setTargetId(
        preselectFolderId
          ? String(preselectFolderId)
          : link.folderId
          ? String(link.folderId)
          : ""
      );
    }
  }, [link, preselectFolderId]);

  useEffect(() => {
    if (!link) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !moving) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [link, moving, onClose]);

  if (!link) return null;

  const unchanged = targetId === currentId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D2E]/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !moving) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#1A1D2E] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#ADBBDA]/60 dark:border-[#2A2D3E]">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#EDE8F5] dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
              <FolderInput className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight">
                Move to Folder
              </h3>
              <p className="text-xs font-mono text-[#3D52A0] dark:text-[#7091E6] truncate">
                /{link.shortCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={moving}
            className="p-1 rounded-lg text-[#8697C4] dark:text-gray-400 hover:bg-[#EDE8F5] dark:hover:bg-[#2A2D3E] disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[11px] text-[#8697C4] dark:text-gray-400 mb-3 truncate">
          Destination: <span className="font-mono text-[#1A1D2E] dark:text-gray-300">{link.originalUrl}</span>
        </p>

        {/* Folder choice list */}
        <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 mb-4">
          <button
            type="button"
            onClick={() => setTargetId("")}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
              targetId === ""
                ? "bg-[#EDE8F5] dark:bg-[#2A2D3E] border-[#3D52A0] dark:border-[#7091E6] text-[#3D52A0] dark:text-white"
                : "bg-white dark:bg-[#141722] border-[#ADBBDA]/50 dark:border-[#2A2D3E] text-[#1A1D2E] dark:text-gray-300 hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]"
            }`}
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-[#8697C4] dark:text-gray-400" />
              <span>Uncategorized</span>
              {currentId === "" && (
                <span className="text-[10px] font-medium text-[#8697C4] dark:text-gray-400">
                  (Current)
                </span>
              )}
            </span>
            {targetId === "" && <Check className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />}
          </button>

          {folders.map((f) => {
            const fid = String(f.id);
            const selected = targetId === fid;
            const isCurrent = currentId === fid;

            return (
              <button
                key={fid}
                type="button"
                onClick={() => setTargetId(fid)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                  selected
                    ? "bg-[#EDE8F5] dark:bg-[#2A2D3E] border-[#3D52A0] dark:border-[#7091E6] text-[#3D52A0] dark:text-white"
                    : "bg-white dark:bg-[#141722] border-[#ADBBDA]/50 dark:border-[#2A2D3E] text-[#1A1D2E] dark:text-gray-300 hover:bg-[#EDE8F5]/40 dark:hover:bg-[#242738]"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Folder className="w-4 h-4 shrink-0 text-[#3D52A0] dark:text-[#7091E6]" />
                  <span className="truncate">{f.name}</span>
                  {isCurrent && (
                    <span className="text-[10px] font-medium text-[#8697C4] dark:text-gray-400 shrink-0">
                      (Current)
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-[#8697C4] dark:text-gray-400">
                    {f.linkCount}
                  </span>
                  {selected && (
                    <Check className="w-4 h-4 text-[#3D52A0] dark:text-[#7091E6]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {onRequestCreateFolder && (
          <div className="mb-4">
            <button
              type="button"
              onClick={onRequestCreateFolder}
              disabled={moving}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3D52A0] dark:text-[#7091E6] hover:underline disabled:opacity-50"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Create a new folder</span>
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-600 dark:text-rose-400 font-medium">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={moving}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => onMove(targetId || null)}
            loading={moving}
            disabled={unchanged}
          >
            Move Link
          </Button>
        </div>
      </div>
    </div>
  );
}
