"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  User,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  LogOut,
  Save,
  SlidersHorizontal,
  Lock,
  Sun,
  Moon,
  BellRing,
  BellOff,
  Cpu,
  EyeOff,
  Database,
  FileText,
  RefreshCw,
} from "lucide-react";
import { DashboardHeader } from "../../../components/layout/DashboardHeader";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Badge } from "../../../components/ui/Badge";
import { useAuth } from "../../../context/AuthContext";
import { useTheme } from "../../../context/ThemeContext";
import { userApi } from "../../../lib/api";
import { formatDate } from "../../../lib/utils";
import {
  isPushSupported,
  getPushPermission,
  subscribeToPush,
  unsubscribeFromPush,
  isSubscribedToPush,
} from "../../../lib/pushNotifications";

const SECTIONS = [
  {
    id: "account",
    label: "Account",
    description: "Profile name, email, and workspace membership",
    icon: User,
  },
  {
    id: "security",
    label: "Security",
    description: "Email verification, password reset, and sign out",
    icon: ShieldCheck,
  },
  {
    id: "preferences",
    label: "Preferences",
    description: "Appearance theme and browser push notifications",
    icon: SlidersHorizontal,
  },
  {
    id: "privacy",
    label: "Privacy & Data",
    description: "How ShortLink handles redirect analytics and account data",
    icon: Lock,
  },
];

const VALID_SECTION_IDS = new Set(SECTIONS.map((s) => s.id));

function InlineAlert({ variant = "info", message }) {
  if (!message) return null;

  const styles = {
    success:
      "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300",
    error:
      "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300",
    info:
      "bg-[#EDE8F5]/70 dark:bg-[#2A2D3E]/70 border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#ADBBDA]",
  };

  const Icon = variant === "success" ? CheckCircle2 : AlertCircle;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 ${styles[variant]}`}
    >
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-start"
        >
          <div className="space-y-2">
            <div className="h-3.5 w-28 bg-[#EDE8F5] dark:bg-[#2A2D3E] rounded animate-pulse" />
            <div className="h-3 w-44 bg-[#EDE8F5]/70 dark:bg-[#2A2D3E]/70 rounded animate-pulse" />
          </div>
          <div className="sm:col-span-2 max-w-md space-y-2">
            <div className="h-10 w-full bg-[#EDE8F5]/70 dark:bg-[#2A2D3E] rounded-xl animate-pulse" />
            <div className="h-3 w-52 bg-[#EDE8F5]/60 dark:bg-[#2A2D3E]/60 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function getSignInMethodLabel(firebaseUser) {
  const providers = firebaseUser?.providerData || [];
  if (providers.length === 0) return "Email & Password";

  const labels = providers.map((p) => {
    if (p.providerId === "google.com") return "Google";
    if (p.providerId === "password") return "Email & Password";
    return p.providerId;
  });

  return Array.from(new Set(labels)).join(", ");
}

export default function SettingsPage() {
  const {
    firebaseUser,
    backendUser,
    isEmailVerified,
    loading: authLoading,
    resendVerification,
    checkVerificationStatus,
    sendReset,
    logout,
    refreshBackendProfile,
  } = useAuth();
  const { theme, setTheme, mounted: themeMounted } = useTheme();

  const [activeSection, setActiveSection] = useState("account");

  // Account profile state
  const [fullName, setFullName] = useState("");
  const [updating, setUpdating] = useState(false);
  const [updateSuccess, setUpdateSuccess] = useState(null);
  const [updateError, setUpdateError] = useState(null);
  const successTimerRef = useRef(null);

  // Security actions state
  const [resetting, setResetting] = useState(false);
  const [resetSent, setResetSent] = useState(null);
  const [resetError, setResetError] = useState(null);
  const [resending, setResending] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState(null);
  const [verifyError, setVerifyError] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(null);

  // Preferences state (Browser Push Notifications)
  const [pushChecking, setPushChecking] = useState(true);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushDenied, setPushDenied] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushSuccess, setPushSuccess] = useState(null);
  const [pushError, setPushError] = useState(null);

  // Sync optional ?tab= query parameter on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const paramTab = new URLSearchParams(window.location.search).get("tab");
    if (paramTab && VALID_SECTION_IDS.has(paramTab)) {
      setActiveSection(paramTab);
    }
  }, []);

  // Sync profile input with backend user
  useEffect(() => {
    if (backendUser?.fullName !== undefined) {
      setFullName(backendUser.fullName || "");
    }
  }, [backendUser?.fullName]);

  // Clear pending timer on unmount
  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  // Inspect live browser push notification support & subscription state
  useEffect(() => {
    let cancelled = false;
    const supported = isPushSupported();
    setPushSupported(supported);

    if (!supported) {
      setPushChecking(false);
      return;
    }

    setPushDenied(getPushPermission() === "denied");
    isSubscribedToPush()
      .then((subscribed) => {
        if (!cancelled) setPushSubscribed(Boolean(subscribed));
      })
      .catch(() => {
        // Keep false fallback
      })
      .finally(() => {
        if (!cancelled) setPushChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSectionSelect = (sectionId) => {
    setActiveSection(sectionId);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", sectionId);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const trimmedName = fullName.trim();
  const savedName = (backendUser?.fullName || "").trim();
  const isNameDirty = Boolean(backendUser) && trimmedName !== savedName;

  const nameValidationError =
    fullName.length > 0 && !trimmedName
      ? "Display name cannot be blank."
      : trimmedName.length > 100
      ? "Display name must be 100 characters or fewer."
      : null;

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setUpdateSuccess(null);
    setUpdateError(null);

    if (!trimmedName) {
      setUpdateError("Display name cannot be empty.");
      return;
    }
    if (trimmedName.length > 100) {
      setUpdateError("Display name must be 100 characters or fewer.");
      return;
    }

    setUpdating(true);
    try {
      await userApi.updateProfile({ fullName: trimmedName });
      await refreshBackendProfile();
      setUpdateSuccess("Profile name updated successfully.");
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => setUpdateSuccess(null), 4000);
    } catch (err) {
      setUpdateError(err.message || "Failed to update profile name.");
    } finally {
      setUpdating(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!firebaseUser?.email) return;
    setResetting(true);
    setResetSent(null);
    setResetError(null);

    try {
      await sendReset(firebaseUser.email);
      setResetSent(
        `Password reset email sent to ${firebaseUser.email}. Check your inbox and spam folder.`
      );
    } catch (err) {
      setResetError(err.message || "Could not send password reset email.");
    } finally {
      setResetting(false);
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    setVerifyMessage(null);
    setVerifyError(null);

    try {
      const result = await resendVerification();
      setVerifyMessage(
        result?.alreadyVerified
          ? "Your email address is already verified."
          : "Verification email sent. Check your inbox and click the verification link."
      );
    } catch (err) {
      setVerifyError(err.message || "Could not send verification email.");
    } finally {
      setResending(false);
    }
  };

  const handleCheckVerification = async () => {
    setCheckingStatus(true);
    setVerifyMessage(null);
    setVerifyError(null);

    try {
      const status = await checkVerificationStatus();
      if (status?.emailVerified) {
        setVerifyMessage("Email address verified and synced with your account.");
      } else {
        setVerifyError(
          "Your email is not verified yet. Please open the verification link sent to your inbox."
        );
      }
    } catch (err) {
      setVerifyError(err.message || "Failed to verify current email status.");
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
    } catch (err) {
      setLogoutError(err.message || "Failed to sign out. Please try again.");
      setLoggingOut(false);
    }
  };

  const handleTogglePush = async () => {
    if (!pushSupported || pushLoading || pushChecking) return;
    setPushLoading(true);
    setPushSuccess(null);
    setPushError(null);

    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : null;
      if (!token) {
        setPushError("Please sign in again to manage push notifications.");
        return;
      }

      if (pushSubscribed) {
        const ok = await unsubscribeFromPush(token);
        setPushSubscribed(false);
        setPushSuccess(
          ok
            ? "Browser push notifications disabled for this device."
            : "Push subscription cleared from this browser."
        );
      } else {
        const ok = await subscribeToPush(token);
        if (ok) {
          setPushSubscribed(true);
          setPushDenied(false);
          setPushSuccess("Browser push notifications enabled for this device.");
        } else if (getPushPermission() === "denied") {
          setPushDenied(true);
          setPushError(
            "Notifications are blocked in your browser settings. Allow permission for this site to enable push alerts."
          );
        } else {
          setPushError(
            "Unable to enable push notifications right now. Confirm notification permission was granted or try again later."
          );
        }
      }
    } catch (err) {
      setPushError(err?.message || "Failed to update push notification settings.");
    } finally {
      setPushLoading(false);
    }
  };

  const activeMeta = SECTIONS.find((s) => s.id === activeSection) || SECTIONS[0];
  const isAccountLoading = authLoading || (!backendUser && Boolean(firebaseUser));
  const accountEmail = firebaseUser?.email || backendUser?.email || "";
  const signInMethod = getSignInMethodLabel(firebaseUser);

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-6 pb-10">
      <DashboardHeader
        title="Settings"
        subtitle="Manage your account profile, security, preferences, and privacy."
        showCreateLink={false}
      />

      <div className="flex flex-col md:flex-row gap-6 items-start">
        {/* Compact Left Navigation */}
        <nav
          aria-label="Settings sections"
          className="w-full md:w-56 shrink-0 grid grid-cols-2 sm:grid-cols-4 md:flex md:flex-col gap-1.5"
        >
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            const isActive = activeSection === section.id;

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => handleSectionSelect(section.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm transition-all text-left border select-none ${
                  isActive
                    ? "bg-[#EDE8F5]/90 dark:bg-[#24283B] text-[#3D52A0] dark:text-white border-[#ADBBDA]/70 dark:border-[#7091E6]/40 font-semibold shadow-sm"
                    : "bg-transparent text-[#64748B] dark:text-[#94A3B8] border-transparent hover:bg-white/70 dark:hover:bg-[#1A1D2E]/80 hover:text-[#1A1D2E] dark:hover:text-white font-medium"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? "text-[#3D52A0] dark:text-[#7091E6]"
                      : "text-[#8697C4] dark:text-gray-400"
                  }`}
                />
                <span className="truncate">{section.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Single Active Section Surface */}
        <section
          aria-labelledby={`settings-heading-${activeMeta.id}`}
          className="flex-1 w-full min-w-0 bg-white dark:bg-[#1A1D2E] rounded-2xl border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card dark:shadow-darkCard overflow-hidden"
        >
          {/* Active Section Header */}
          <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-[#EDE8F5] dark:border-[#2A2D3E]">
            <h2
              id={`settings-heading-${activeMeta.id}`}
              className="text-base font-bold text-[#1A1D2E] dark:text-white tracking-tight"
            >
              {activeMeta.label}
            </h2>
            <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">
              {activeMeta.description}
            </p>
          </div>

          {/* ── SECTION 1: ACCOUNT ─────────────────────────────────────── */}
          {activeSection === "account" &&
            (isAccountLoading ? (
              <SettingsSkeleton />
            ) : (
              <form
                onSubmit={handleUpdateProfile}
                className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]"
              >
                {(updateSuccess || updateError) && (
                  <div className="px-5 py-3.5 sm:px-6">
                    <InlineAlert
                      variant={updateSuccess ? "success" : "error"}
                      message={updateSuccess || updateError}
                    />
                  </div>
                )}

                {/* Display Name */}
                <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 items-start">
                  <div>
                    <label
                      htmlFor="settings-full-name"
                      className="text-xs font-semibold text-[#1A1D2E] dark:text-white block"
                    >
                      Display Name
                    </label>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">
                      Shown across your workspace sidebar and profile.
                    </p>
                  </div>
                  <div className="sm:col-span-2 max-w-md">
                    <Input
                      id="settings-full-name"
                      type="text"
                      icon={User}
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (updateError) setUpdateError(null);
                      }}
                      maxLength={100}
                      required
                      error={nameValidationError}
                      helperText={
                        !nameValidationError
                          ? "Up to 100 characters."
                          : undefined
                      }
                    />
                  </div>
                </div>

                {/* Email Address (Read-only Firebase managed) */}
                <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 items-start">
                  <div>
                    <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white block">
                      Email Address
                    </span>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">
                      Managed by Firebase Authentication.
                    </p>
                  </div>
                  <div className="sm:col-span-2 max-w-md">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="email"
                        disabled
                        aria-label="Registered email address"
                        value={accountEmail}
                        className="w-full bg-[#EDE8F5]/50 dark:bg-[#141722] border border-[#ADBBDA]/60 dark:border-[#3A3D4E] rounded-xl px-3.5 py-2.5 text-sm text-[#64748B] dark:text-gray-400 cursor-not-allowed"
                      />
                      <Badge
                        variant={isEmailVerified ? "success" : "warning"}
                        size="md"
                        className="shrink-0"
                      >
                        {isEmailVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                  </div>
                </div>

                {/* Account Metadata */}
                <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 items-start">
                  <div>
                    <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white block">
                      Account Details
                    </span>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-0.5">
                      Your identity and membership summary.
                    </p>
                  </div>
                  <dl className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-[#94A3B8]">
                        Sign-in Method
                      </dt>
                      <dd className="font-semibold text-[#1A1D2E] dark:text-white mt-1">
                        {signInMethod}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-[#94A3B8]">
                        Role
                      </dt>
                      <dd className="font-semibold text-[#1A1D2E] dark:text-white mt-1">
                        {backendUser?.role === "admin"
                          ? "Administrator"
                          : "Customer"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#8697C4] dark:text-[#94A3B8]">
                        Member Since
                      </dt>
                      <dd className="font-semibold text-[#1A1D2E] dark:text-white mt-1">
                        {formatDate(backendUser?.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Footer Save Action */}
                <div className="px-5 py-4 sm:px-6 bg-[#EDE8F5]/25 dark:bg-[#141722]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8]">
                    {isNameDirty
                      ? "You have unsaved changes to your profile."
                      : "Your profile is up to date."}
                  </p>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={updating}
                    disabled={updating || !isNameDirty || Boolean(nameValidationError)}
                    className="gap-2 self-start sm:self-auto"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </Button>
                </div>
              </form>
            ))}

          {/* ── SECTION 2: SECURITY ────────────────────────────────────── */}
          {activeSection === "security" && (
            <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {/* Email Verification */}
              <div className="p-5 sm:p-6 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white">
                        Email Verification
                      </span>
                      <Badge
                        variant={isEmailVerified ? "success" : "warning"}
                        size="sm"
                      >
                        {isEmailVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                      {isEmailVerified
                        ? `Your email (${accountEmail}) is verified${
                            backendUser?.emailVerifiedAt
                              ? ` as of ${formatDate(backendUser.emailVerifiedAt)}`
                              : ""
                          }.`
                        : "Verify your email address to ensure uninterrupted access to link creation and analytics."}
                    </p>
                  </div>

                  {!isEmailVerified && (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCheckVerification}
                        loading={checkingStatus}
                        disabled={resending}
                        className="gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Check Status</span>
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleResendVerification}
                        loading={resending}
                        disabled={checkingStatus}
                        className="gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Resend Email</span>
                      </Button>
                    </div>
                  )}
                </div>

                {(verifyMessage || verifyError) && (
                  <InlineAlert
                    variant={verifyError ? "error" : "success"}
                    message={verifyError || verifyMessage}
                  />
                )}
              </div>

              {/* Password Reset */}
              <div className="p-5 sm:p-6 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white block">
                      Password Reset
                    </span>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                      Send a Firebase password reset link to{" "}
                      <span className="font-semibold text-[#3D52A0] dark:text-[#7091E6]">
                        {accountEmail || "your email"}
                      </span>
                      .
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePasswordReset}
                    loading={resetting}
                    disabled={!firebaseUser?.email}
                    className="shrink-0 self-start sm:self-auto gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Send Reset Link</span>
                  </Button>
                </div>

                {(resetSent || resetError) && (
                  <InlineAlert
                    variant={resetError ? "error" : "success"}
                    message={resetError || resetSent}
                  />
                )}
              </div>

              {/* Current Session / Sign Out */}
              <div className="p-5 sm:p-6 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white block">
                      Current Session
                    </span>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                      Sign out of ShortLink on this browser. You can sign back in
                      anytime using {signInMethod}.
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleLogout}
                    loading={loggingOut}
                    className="shrink-0 self-start sm:self-auto gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </Button>
                </div>

                {logoutError && <InlineAlert variant="error" message={logoutError} />}
              </div>
            </div>
          )}

          {/* ── SECTION 3: PREFERENCES ─────────────────────────────────── */}
          {activeSection === "preferences" && (
            <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              {/* Appearance Theme */}
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white block">
                    Appearance
                  </span>
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    Choose between Light and Dark mode for your dashboard. Saved in
                    this browser.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Color theme"
                  className="inline-flex items-center p-1 rounded-xl bg-[#EDE8F5]/70 dark:bg-[#141722] border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shrink-0 self-start sm:self-auto"
                >
                  <button
                    type="button"
                    disabled={!themeMounted}
                    aria-pressed={themeMounted && theme === "light"}
                    onClick={() => setTheme("light")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-60 ${
                      themeMounted && theme === "light"
                        ? "bg-[#3D52A0] text-white shadow-sm"
                        : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#1A1D2E] dark:hover:text-white"
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Light</span>
                  </button>
                  <button
                    type="button"
                    disabled={!themeMounted}
                    aria-pressed={themeMounted && theme === "dark"}
                    onClick={() => setTheme("dark")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-60 ${
                      themeMounted && theme === "dark"
                        ? "bg-[#4E67C0] text-white shadow-sm"
                        : "text-[#64748B] dark:text-[#94A3B8] hover:text-[#1A1D2E] dark:hover:text-white"
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dark</span>
                  </button>
                </div>
              </div>

              {/* Browser Push Notifications */}
              <div className="p-5 sm:p-6 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-xs font-semibold text-[#1A1D2E] dark:text-white">
                        Browser Push Notifications
                      </span>
                      {pushChecking ? (
                        <span className="inline-block h-4 w-16 rounded bg-[#EDE8F5] dark:bg-[#2A2D3E] animate-pulse" />
                      ) : !pushSupported ? (
                        <Badge variant="neutral" size="sm">
                          Unsupported
                        </Badge>
                      ) : pushDenied ? (
                        <Badge variant="danger" size="sm">
                          Blocked
                        </Badge>
                      ) : pushSubscribed ? (
                        <Badge variant="success" size="sm">
                          Enabled
                        </Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">
                          Disabled
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                      Receive real-time browser notifications on this device for link
                      moderation warnings and account alerts.
                    </p>
                  </div>

                  {!pushChecking && pushSupported && !pushDenied && (
                    <Button
                      variant={pushSubscribed ? "outline" : "primary"}
                      size="sm"
                      onClick={handleTogglePush}
                      loading={pushLoading}
                      className="shrink-0 self-start sm:self-auto gap-1.5"
                    >
                      {pushSubscribed ? (
                        <>
                          <BellOff className="w-3.5 h-3.5" />
                          <span>Disable Push</span>
                        </>
                      ) : (
                        <>
                          <BellRing className="w-3.5 h-3.5" />
                          <span>Enable Push</span>
                        </>
                      )}
                    </Button>
                  )}
                </div>

                {!pushChecking && !pushSupported && (
                  <InlineAlert
                    variant="info"
                    message="This browser does not support Web Push notifications."
                  />
                )}
                {!pushChecking && pushSupported && pushDenied && (
                  <InlineAlert
                    variant="error"
                    message="Browser notifications are blocked for this site. Update your browser site permissions to enable push alerts."
                  />
                )}
                {(pushSuccess || pushError) && (
                  <InlineAlert
                    variant={pushError ? "error" : "success"}
                    message={pushError || pushSuccess}
                  />
                )}
              </div>
            </div>
          )}

          {/* ── SECTION 4: PRIVACY & DATA ──────────────────────────────── */}
          {activeSection === "privacy" && (
            <div className="divide-y divide-[#EDE8F5] dark:divide-[#2A2D3E]">
              <div className="p-5 sm:p-6 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-[#1A1D2E] dark:text-white">
                    Classified at Boundary
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    Visitor user-agent headers are classified into broad device type,
                    browser, and operating system categories on redirect, and client
                    IPs are mapped in memory to a broad country code only. Both the raw
                    user-agent and IP address are immediately discarded.
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                  <EyeOff className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-[#1A1D2E] dark:text-white">
                    Zero Visitor IP or Cookie Tracking
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    Short-link redirects never record visitor IP addresses or place
                    tracking cookies in PostgreSQL analytics tables. Only timestamp,
                    referrer header, access method (<code className="font-mono text-[11px]">direct</code> or{" "}
                    <code className="font-mono text-[11px]">qr</code>), broad
                    device categories, and country code are stored.
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-[#1A1D2E] dark:text-white">
                    Strict User Isolation
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    All link management, folder organization, notifications, and
                    analytics queries are scoped directly to your authenticated user
                    ID in PostgreSQL.
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E] text-[#3D52A0] dark:text-[#7091E6] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-[#1A1D2E] dark:text-white">
                    Stored Account Data
                  </h3>
                  <p className="text-xs text-[#8697C4] dark:text-[#94A3B8] mt-1 leading-relaxed">
                    Your ShortLink account record stores your display name, email
                    address, verification status, role, and account creation date (
                    {formatDate(backendUser?.createdAt)}).
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
