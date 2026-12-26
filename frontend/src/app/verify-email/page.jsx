"use client";

import React, { Suspense, useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  MailCheck,
  Inbox,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  ShieldCheck,
  Clock,
} from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { useAuth } from "../../context/AuthContext";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    firebaseUser,
    isEmailVerified,
    loading,
    resendVerification,
    checkVerificationStatus,
    verifyEmailWithCode,
    logout,
  } = useAuth();

  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [applyingCode, setApplyingCode] = useState(false);
  const [codeVerifiedSignedOut, setCodeVerifiedSignedOut] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  const handledCodeRef = useRef(false);

  const mode = searchParams.get("mode");
  const oobCode = searchParams.get("oobCode");
  const sentParam = searchParams.get("sent");
  const sendErrorParam = searchParams.get("sendError");

  // Surface any initial signup email-dispatch warning cleanly
  useEffect(() => {
    if (sendErrorParam) {
      setError(sendErrorParam);
    }
  }, [sendErrorParam]);

  // Handle Firebase email verification action links (?mode=verifyEmail&oobCode=...)
  useEffect(() => {
    if (handledCodeRef.current) return;
    if (!oobCode || (mode && mode !== "verifyEmail")) return;

    handledCodeRef.current = true;
    setApplyingCode(true);
    setError(null);
    setMessage(null);

    verifyEmailWithCode(oobCode)
      .then((res) => {
        if (res?.signedIn) {
          setMessage(
            "Your email address has been verified and synced! You can now continue to your dashboard."
          );
        } else {
          setCodeVerifiedSignedOut(true);
          setMessage(
            "Your email address has been verified! Please sign in to access your workspace."
          );
        }
      })
      .catch((err) => {
        setError(
          err.message ||
            "This verification link is invalid or has expired. Please request a new verification email."
        );
      })
      .finally(() => {
        setApplyingCode(false);
      });
  }, [mode, oobCode, verifyEmailWithCode]);

  // Refresh verification status from Firebase + confirm with backend
  const handleCheckStatus = useCallback(
    async ({ silent = false } = {}) => {
      if (!firebaseUser) {
        if (!silent) {
          setError("Please sign in first to check your verification status.");
        }
        return;
      }

      setChecking(true);
      if (!silent) {
        setError(null);
        setMessage(null);
      }

      try {
        const res = await checkVerificationStatus();
        if (res?.emailVerified) {
          setMessage("Your email address is verified! Redirecting to your dashboard...");
          setTimeout(() => {
            router.push("/dashboard");
          }, 900);
        } else if (!silent) {
          setMessage(
            "Your email is still pending verification. Please open the link in your inbox (or spam folder) and try again."
          );
        }
      } catch (err) {
        if (!silent) {
          setError(err.message || "Could not confirm verification status with the server.");
        }
      } finally {
        setChecking(false);
      }
    },
    [firebaseUser, checkVerificationStatus, router]
  );

  // When returning from Firebase's hosted handler (?sent or focus), silently check if verified
  useEffect(() => {
    if (loading || !firebaseUser || isEmailVerified || oobCode) return;

    const onFocus = () => {
      handleCheckStatus({ silent: true });
    };

    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loading, firebaseUser, isEmailVerified, oobCode, handleCheckStatus]);

  const handleResend = async () => {
    setResending(true);
    setMessage(null);
    setError(null);

    try {
      const result = await resendVerification();
      if (result?.alreadyVerified) {
        setMessage(
          "Your email address is already verified! You can continue to your dashboard."
        );
      } else {
        setMessage(
          "A new verification email has been sent to your inbox. Please check your spam or junk folder if it doesn't arrive within 2 minutes."
        );
      }
    } catch (err) {
      setError(err.message || "Failed to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    router.push("/login");
  };

  const verifiedState = isEmailVerified || codeVerifiedSignedOut;

  return (
    <div className="min-h-screen flex flex-col justify-center py-12 sm:px-6 lg:px-8 bg-[#EDE8F5] dark:bg-[#0f1117] transition-colors duration-200">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white dark:bg-[#1A1D2E] py-10 px-6 sm:px-10 rounded-3xl border border-[#ADBBDA]/50 dark:border-[#2A2D3E] shadow-card text-center">
          {/* Status Icon */}
          <div
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center mx-auto mb-5 shadow-sm ${
              verifiedState
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400"
                : "bg-[#EDE8F5] dark:bg-[#2A2D3E] border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-[#3D52A0] dark:text-[#7091E6]"
            }`}
          >
            {verifiedState ? (
              <ShieldCheck className="w-8 h-8 stroke-[1.75]" />
            ) : (
              <MailCheck className="w-8 h-8 stroke-[1.75]" />
            )}
          </div>

          {/* Status Badge */}
          <div className="mb-3 flex justify-center">
            {applyingCode ? (
              <Badge variant="neutral" size="md">
                Verifying link...
              </Badge>
            ) : verifiedState ? (
              <Badge variant="success" size="md" className="gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </Badge>
            ) : (
              <Badge variant="warning" size="md" className="gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Verification</span>
              </Badge>
            )}
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-[#1A1D2E] dark:text-white mb-2">
            {verifiedState ? "Email verified" : "Verify your email address"}
          </h2>

          {/* Inbox Callout */}
          {!verifiedState && firebaseUser && (
            <div className="my-5 p-4 rounded-2xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E]/70 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-left">
              <div className="flex items-center gap-2 mb-1.5 text-[#3D52A0] dark:text-[#ADBBDA] font-semibold text-sm">
                <Inbox className="w-4 h-4 shrink-0" />
                <span>
                  {sentParam === "1"
                    ? "Check your inbox to confirm your account"
                    : "Verification email required"}
                </span>
              </div>
              <p className="text-xs text-[#1A1D2E]/80 dark:text-gray-300 leading-relaxed">
                We sent a Firebase verification link to{" "}
                <strong className="text-[#1A1D2E] dark:text-white">
                  {firebaseUser.email}
                </strong>
                . Open your inbox, click the verification link, and then click{" "}
                <strong>I&apos;ve Verified My Email</strong> below to unlock your workspace.
              </p>
            </div>
          )}

          {/* Signed out and no oobCode */}
          {!loading && !firebaseUser && !oobCode && !verifiedState && (
            <div className="my-5 p-4 rounded-2xl bg-[#EDE8F5]/80 dark:bg-[#2A2D3E]/70 border border-[#ADBBDA]/60 dark:border-[#3A3D4E] text-left">
              <p className="text-xs text-[#1A1D2E]/80 dark:text-gray-300 leading-relaxed">
                Sign in with your email and password to view your verification status or request a new verification email.
              </p>
            </div>
          )}

          {!verifiedState && firebaseUser && (
            <p className="text-xs text-[#8697C4] dark:text-gray-400 leading-relaxed max-w-sm mx-auto mb-6">
              If you don&apos;t see the email within a minute or two, check your spam, promotions, or junk folder.
            </p>
          )}

          {message && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 font-medium flex items-start gap-2 text-left">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-rose-950/40 border border-red-200 dark:border-rose-900/50 text-xs text-red-700 dark:text-rose-300 font-medium flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-col gap-3 mt-4">
            {verifiedState ? (
              firebaseUser ? (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => router.push("/dashboard")}
                  className="w-full gap-2"
                >
                  <span>Continue to Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              ) : (
                <Link href="/login" className="w-full">
                  <Button variant="primary" size="md" className="w-full gap-2">
                    <span>Sign In to Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              )
            ) : firebaseUser ? (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleCheckStatus({ silent: false })}
                  loading={checking}
                  disabled={resending || applyingCode}
                  className="w-full gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>I&apos;ve Verified My Email</span>
                </Button>

                <Button
                  variant="outline"
                  size="md"
                  onClick={handleResend}
                  loading={resending}
                  disabled={checking || applyingCode}
                  className="w-full"
                >
                  Resend Verification Email
                </Button>
              </>
            ) : (
              <Link href="/login" className="w-full">
                <Button variant="primary" size="md" className="w-full gap-2">
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            )}
          </div>

          {/* Footer Navigation */}
          <div className="mt-8 pt-6 border-t border-[#EDE8F5] dark:border-[#2A2D3E] flex items-center justify-between text-xs text-[#8697C4] dark:text-gray-400">
            {firebaseUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 hover:text-[#3D52A0] dark:hover:text-white transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <Link href="/login" className="hover:text-[#3D52A0] dark:hover:text-white">
                Return to Login
              </Link>
            )}

            <Link
              href={firebaseUser && isEmailVerified ? "/dashboard" : "/login"}
              className="font-semibold text-[#7091E6] hover:underline flex items-center gap-1"
            >
              <span>{firebaseUser && isEmailVerified ? "Go to Dashboard" : "Sign In"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#EDE8F5] dark:bg-[#0f1117]">
          <div className="w-8 h-8 rounded-full border-2 border-[#3D52A0] border-t-transparent animate-spin" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
