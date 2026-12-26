"use client";

import React, { Suspense, useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Link2,
  Calendar,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  QrCode,
  ShieldCheck,
  Tag,
  CheckCircle,
  XCircle,
  Loader2,
  Lock,
  Folder,
} from "lucide-react";
import { DashboardHeader } from "../../../../components/layout/DashboardHeader";
import { Card } from "../../../../components/ui/Card";
import { Button } from "../../../../components/ui/Button";
import { Input } from "../../../../components/ui/Input";
import { CopyButton } from "../../../../components/common/CopyButton";
import { urlApi, folderApi } from "../../../../lib/api";

// ── Client-side alias validation (mirrors backend validateAlias.js) ───────────
const ALIAS_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALIAS_MIN = 3;
const ALIAS_MAX = 20;

const RESERVED_ALIASES = new Set([
  "api", "auth", "health", "users", "urls", "admin", "analytics", "abuse",
  "reports", "login", "logout", "register", "signup", "verify",
  "send-verification", "forgot-password", "reset-password", "verify-email",
  "dashboard", "settings", "profile", "shortlink", "short", "link", "links",
  "home", "about", "contact", "help", "support", "terms", "privacy", "legal",
  "status", "www", "mail", "email", "app", "web", "cdn", "static", "assets",
]);

function validateAliasLocally(alias) {
  if (!alias || alias.trim() === "") return null; // empty = random alias, fine
  const v = alias.trim().toLowerCase();
  if (v.length < ALIAS_MIN) return `Must be at least ${ALIAS_MIN} characters.`;
  if (v.length > ALIAS_MAX) return `Must be ${ALIAS_MAX} characters or fewer.`;
  if (!ALIAS_REGEX.test(v))
    return "Only lowercase letters, numbers, and hyphens. No leading/trailing/consecutive hyphens.";
  if (RESERVED_ALIASES.has(v)) return `"${v}" is a reserved alias.`;
  return null; // valid
}

function CreateLinkContent() {
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") || "";
  const initialFolderId = searchParams.get("folderId") || "";

  const [originalUrl, setOriginalUrl] = useState(initialUrl);
  const [expiresAt, setExpiresAt] = useState("");
  const [customAlias, setCustomAlias] = useState("");
  const [folderId, setFolderId] = useState(
    /^\d+$/.test(initialFolderId) ? initialFolderId : ""
  );
  const [folders, setFolders] = useState([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [aliasError, setAliasError] = useState(null);
  const [aliasStatus, setAliasStatus] = useState(null); // null | "checking" | "available" | "taken"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [createdUrl, setCreatedUrl] = useState(null);

  const debounceRef = useRef(null);

  useEffect(() => {
    if (initialUrl) setOriginalUrl(initialUrl);
  }, [initialUrl]);

  useEffect(() => {
    let cancelled = false;
    folderApi
      .list()
      .then((res) => {
        if (cancelled) return;
        const list = res?.data?.folders || [];
        setFolders(list);
        if (
          initialFolderId &&
          !list.some((f) => String(f.id) === String(initialFolderId))
        ) {
          setFolderId("");
        }
      })
      .catch(() => {
        // Folder loading is non-critical — fallback cleanly to Uncategorized
      })
      .finally(() => {
        if (!cancelled) setFoldersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialFolderId]);

  // ── Alias input handler with debounced availability check ─────────────────
  const handleAliasChange = useCallback((e) => {
    // Normalise to lowercase immediately
    const raw = e.target.value.toLowerCase();
    setCustomAlias(raw);
    setAliasStatus(null);

    const localError = validateAliasLocally(raw);
    setAliasError(localError);

    // Clear any pending debounce
    if (debounceRef.current) clearTimeout(debounceRef.current);

    // If the field is empty or has a local validation error, don't check the server
    if (!raw.trim() || localError) return;

    // Debounce the availability check by 500 ms
    debounceRef.current = setTimeout(async () => {
      setAliasStatus("checking");
      try {
        const res = await urlApi.checkAlias(raw.trim());
        setAliasStatus(res?.data?.available ? "available" : "taken");
      } catch {
        // If the check fails (e.g. 400 from invalid alias), just clear status
        setAliasStatus(null);
      }
    }, 500);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Block submit if there's a known local alias error
    const localError = validateAliasLocally(customAlias);
    if (localError) {
      setAliasError(localError);
      return;
    }

    setLoading(true);
    setError(null);

    let cleanUrl = originalUrl.trim();
    if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
      cleanUrl = `https://${cleanUrl}`;
    }

    const payload = { originalUrl: cleanUrl };
    if (expiresAt) payload.expiresAt = new Date(expiresAt).toISOString();
    if (customAlias.trim()) payload.customAlias = customAlias.trim();
    if (folderId) payload.folderId = folderId;

    try {
      const res = await urlApi.createUrl(payload);
      if (res?.data) setCreatedUrl(res.data);
    } catch (err) {
      // Surface 409 (alias taken) as an inline alias error
      if (err.status === 409) {
        setAliasError(
          err.message || "This alias is already taken. Please choose a different one."
        );
        setAliasStatus("taken");
      } else {
        setError(
          err.message ||
          "Failed to create short URL. Please ensure your destination URL is valid."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setCreatedUrl(null);
    setOriginalUrl("");
    setExpiresAt("");
    setCustomAlias("");
    setFolderId(/^\d+$/.test(initialFolderId) && folders.some((f) => String(f.id) === String(initialFolderId)) ? initialFolderId : "");
    setAliasError(null);
    setAliasStatus(null);
    setError(null);
  };

  // ── Alias input right-side indicator ─────────────────────────────────────
  const AliasIndicator = () => {
    if (!customAlias.trim()) return null;
    if (aliasError) return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
    if (aliasStatus === "checking")
      return <Loader2 className="w-4 h-4 text-[#8697C4] animate-spin shrink-0" />;
    if (aliasStatus === "available")
      return <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (aliasStatus === "taken")
      return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
    return null;
  };

  const aliasHelperText =
    aliasStatus === "available" && !aliasError
      ? "✓ This alias is available."
      : aliasStatus === "taken" && !aliasError
        ? "This alias is already taken."
        : "3–20 characters. Lowercase letters, numbers, and hyphens only.";

  return (
    <div className="max-w-2xl mx-auto">
      <DashboardHeader
        title="Create Short Link"
        subtitle="Generate a privacy-safe short link with optional custom alias, expiration, and QR sharing."
        showCreateLink={false}
      />

      {createdUrl ? (
        /* ── Success State ─────────────────────────────────────────────── */
        <Card className="p-8 text-center border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#1A1D2E]">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4 border border-emerald-100 dark:border-emerald-800/60 shadow-sm">
            <CheckCircle2 className="w-8 h-8 stroke-[1.75]" />
          </div>

          <h3 className="text-xl font-bold text-[#1A1D2E] dark:text-white mb-1">
            Short Link Created Successfully!
          </h3>
          <p className="text-xs text-[#8697C4] dark:text-gray-400 mb-6">
            Your link is live and immediately ready to redirect and track aggregated visitor analytics.
          </p>

          {/* Result Box */}
          <div className="p-4 rounded-2xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/50 dark:border-[#3A3D4E] mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-left overflow-hidden">
              <div className="mb-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8697C4] dark:text-gray-400">
                  Short URL
                </span>
              </div>
              <p className="font-mono text-base font-bold text-[#3D52A0] dark:text-[#7091E6] truncate">
                {createdUrl.shortUrl}
              </p>
            </div>
            <CopyButton text={createdUrl.shortUrl} label="Copy Link" className="shrink-0" />
          </div>

          {/* Details breakdown */}
          <div className="text-left text-xs text-[#8697C4] dark:text-gray-400 bg-white dark:bg-[#141722] rounded-xl p-4 border border-[#EDE8F5] dark:border-[#2A2D3E] mb-4 flex flex-col gap-2">
            <div className="flex justify-between">
              <span>Original Destination:</span>
              <span className="font-mono text-[#1A1D2E] dark:text-white truncate max-w-xs">{createdUrl.originalUrl}</span>
            </div>
            <div className="flex justify-between">
              <span>Short Code:</span>
              <span className="font-mono font-bold text-[#3D52A0] dark:text-[#7091E6]">{createdUrl.shortCode}</span>
            </div>
            <div className="flex justify-between">
              <span>Folder:</span>
              <span className="font-medium text-[#1A1D2E] dark:text-white">
                {createdUrl.folderName || "Uncategorized"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Expires:</span>
              <span>{createdUrl.expiresAt ? new Date(createdUrl.expiresAt).toLocaleDateString() : "Never (Permanent)"}</span>
            </div>
          </div>

          {/* Permanence notice */}
          <div className="mb-6 p-3 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs text-[#3D52A0] dark:text-[#ADBBDA] flex items-start gap-2">
            <Lock className="w-4 h-4 text-[#7091E6] shrink-0 mt-0.5" />
            <span>
              Your alias <span className="font-mono font-bold">/{createdUrl.shortCode}</span> and destination URL are permanently locked. They cannot be changed or reassigned.
            </span>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href={`/dashboard/qr?code=${createdUrl.shortCode}`}>
              <Button variant="outline" size="md" className="gap-2 w-full sm:w-auto">
                <QrCode className="w-4 h-4" />
                <span>Get QR Code</span>
              </Button>
            </Link>
            <Button variant="primary" size="md" onClick={handleReset} className="w-full sm:w-auto">
              <span>Create Another Link</span>
            </Button>
          </div>
        </Card>
      ) : (
        /* ── Creation Form ─────────────────────────────────────────────── */
        <Card className="p-8 border border-[#ADBBDA]/50 dark:border-[#2A2D3E]">
          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 flex items-start gap-3 text-xs text-red-600 dark:text-rose-400 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            {/* Destination URL */}
            <div>
              <Input
                label="Destination URL"
                type="text"
                icon={Link2}
                placeholder="https://example.com/long-article-or-campaign-page"
                required
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
                helperText="Must be a valid HTTP or HTTPS destination. Localhost and private IP addresses are blocked by backend SSRF security."
              />
            </div>

            {/* Custom Alias */}
            <div>
              {/* Prefix + input layout */}
              <label className="block text-xs font-semibold text-[#1A1D2E] dark:text-white mb-1.5">
                Custom Alias{" "}
                <span className="font-normal text-[#8697C4] dark:text-gray-400">(Optional)</span>
              </label>
              <div
                className={`flex items-center rounded-xl border bg-white dark:bg-[#1A1D2E] transition-colors ${aliasError
                    ? "border-red-300 dark:border-rose-500 focus-within:border-red-400"
                    : aliasStatus === "available"
                      ? "border-emerald-300 dark:border-emerald-500 focus-within:border-emerald-400"
                      : "border-[#ADBBDA]/60 dark:border-[#3A3D4E] focus-within:border-[#7091E6]"
                  }`}
              >
                {/* Prefix label */}
                <div className="flex items-center gap-1.5 pl-3 pr-2 border-r border-[#ADBBDA]/40 dark:border-[#3A3D4E] py-2.5 shrink-0">
                  <Tag className="w-3.5 h-3.5 text-[#8697C4] dark:text-gray-400" />
                  <span className="text-xs text-[#8697C4] dark:text-gray-400 font-mono whitespace-nowrap">
                    short.link/
                  </span>
                </div>

                {/* Alias text input */}
                <input
                  type="text"
                  value={customAlias}
                  onChange={handleAliasChange}
                  placeholder="annual-report"
                  maxLength={ALIAS_MAX}
                  className="flex-1 min-w-0 px-3 py-2.5 text-xs font-mono text-[#1A1D2E] dark:text-white bg-transparent outline-none placeholder-[#8697C4]/60 dark:placeholder-gray-500"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                />

                {/* Status indicator */}
                <div className="pr-3">
                  <AliasIndicator />
                </div>
              </div>

              {/* Helper / error text */}
              <p
                className={`mt-1.5 text-[11px] leading-relaxed ${aliasError
                    ? "text-red-500 dark:text-rose-400"
                    : aliasStatus === "available"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : aliasStatus === "taken"
                        ? "text-red-500 dark:text-rose-400"
                        : "text-[#8697C4] dark:text-gray-400"
                  }`}
              >
                {aliasError || aliasHelperText}
              </p>
            </div>

            {/* Folder (Optional) */}
            <div>
              <label
                htmlFor="folder-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#3D52A0]/90 dark:text-[#ADBBDA] mb-1.5"
              >
                Folder <span className="font-normal normal-case text-[#8697C4] dark:text-gray-400">(Optional)</span>
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 pointer-events-none text-[#8697C4] dark:text-[#94A3B8]">
                  <Folder className="w-4 h-4" />
                </div>
                <select
                  id="folder-select"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  disabled={foldersLoading}
                  className="w-full bg-white dark:bg-[#1A1D2E] border border-[#ADBBDA]/70 dark:border-[#3A3D4E] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#1A1D2E] dark:text-white transition-all duration-200 focus:outline-none focus:border-[#7091E6] focus:ring-2 focus:ring-[#7091E6]/20 shadow-sm disabled:opacity-60"
                >
                  <option value="">Uncategorized (No folder)</option>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name} ({folder.linkCount})
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1.5">
                {foldersLoading
                  ? "Loading your folders..."
                  : folders.length === 0
                    ? "No custom folders yet. You can leave links Uncategorized or create folders in My Links."
                    : "Assign this short link to a folder for easier organization, or leave it Uncategorized."}
              </p>
            </div>

            {/* Expiration */}
            <div>
              <Input
                label="Expiration Date (Optional)"
                type="datetime-local"
                icon={Calendar}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                helperText="Leave empty for links that never expire. When expired, the short link returns a 410 Gone response."
              />
            </div>


            {/* Technical info */}
            <div className="p-4 rounded-xl bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 border border-[#ADBBDA]/40 dark:border-[#3A3D4E] text-xs text-[#3D52A0] dark:text-[#ADBBDA] flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#7091E6] shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#1A1D2E] dark:text-white">Collision-Resistant Codes</p>
                <p className="text-[#8697C4] dark:text-gray-400 mt-0.5 leading-relaxed">
                  Leave the alias field empty to auto-generate a cryptographically random 8-character short code. Custom aliases are validated and reserved exclusively at the database level.
                </p>
              </div>
            </div>


            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              disabled={!!aliasError}
              className="w-full gap-2 shadow-sm"
            >
              <span>Generate Short Link</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

export default function CreateLinkPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
        </div>
      }
    >
      <CreateLinkContent />
    </Suspense>
  );
}
