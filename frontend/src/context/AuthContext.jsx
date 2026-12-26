"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  applyActionCode,
  onAuthStateChanged,
  googleProvider,
  signInWithPopup,
} from "../lib/firebase";
import { setAuthTokenGetter, authApi, userApi } from "../lib/api";

const AuthContext = createContext(null);

function normalizeUser(user) {
  if (!user) return null;
  return {
    ...user,
    fullName: user.fullName || user.full_name || "",
    emailVerified: Boolean(user.emailVerified ?? user.email_verified),
  };
}

function toAuthError(err) {
  const code = err?.code || "";
  if (
    code.includes("api-key-not-valid") ||
    code === "auth/invalid-api-key"
  ) {
    return new Error(
      "Firebase web API key is missing or invalid. Set NEXT_PUBLIC_FIREBASE_API_KEY in frontend/.env.local and restart the dev server."
    );
  }
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-login-credentials"
  ) {
    return new Error("Invalid email or password.");
  }
  if (code === "auth/email-already-in-use") {
    return new Error("An account with this email already exists.");
  }
  if (code === "auth/invalid-email") {
    return new Error("Please enter a valid email address.");
  }
  if (code === "auth/weak-password") {
    return new Error("Password is too weak. Please use at least 8 characters.");
  }
  if (code === "auth/too-many-requests") {
    return new Error(
      "Too many verification or authentication requests. Please wait a couple of minutes before trying again."
    );
  }
  if (code === "auth/expired-action-code") {
    return new Error(
      "This verification link has expired. Please request a new verification email."
    );
  }
  if (code === "auth/invalid-action-code") {
    return new Error(
      "This verification link is invalid or has already been used."
    );
  }
  if (code === "auth/user-disabled") {
    return new Error("This account has been disabled.");
  }
  if (code === "auth/network-request-failed") {
    return new Error(
      "Network error while contacting Firebase Authentication. Please check your connection and try again."
    );
  }
  return err;
}

function backendAuthError(err) {
  if (err?.status === 403) {
    return new Error(
      err.message || "Please verify your email before accessing the platform."
    );
  }
  return err;
}

async function sendFirebaseVerificationEmail(user) {
  if (!user) {
    throw new Error("No signed-in user found. Please sign in first.");
  }

  const continueUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/verify-email`
      : undefined;

  try {
    if (continueUrl) {
      await sendEmailVerification(user, { url: continueUrl });
    } else {
      await sendEmailVerification(user);
    }
  } catch (err) {
    // Fallback to default Firebase verification URL if current origin isn't in Authorized Domains yet
    if (
      err?.code === "auth/unauthorized-continue-uri" ||
      err?.code === "auth/invalid-continue-uri"
    ) {
      try {
        await sendEmailVerification(user);
        return;
      } catch (fallbackErr) {
        throw toAuthError(fallbackErr);
      }
    }
    throw toAuthError(err);
  }
}

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [backendUser, setBackendUser] = useState(null);
  const [banInfo, setBanInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Hook token getter to API client
  useEffect(() => {
    setAuthTokenGetter(async () => {
      if (auth.currentUser) {
        try {
          return await auth.currentUser.getIdToken();
        } catch {
          return null;
        }
      }
      return null;
    });
  }, []);

  // Listen for global 403 banned API event from api.js
  useEffect(() => {
    function handleBannedEvent(e) {
      if (e.detail?.banned) {
        setBanInfo({
          isBanned: true,
          message: e.detail.message,
          bannedUntil: e.detail.bannedUntil,
          banReason: e.detail.banReason,
          permanent: e.detail.permanent,
        });
      }
    }
    window.addEventListener("shortlink:banned", handleBannedEvent);
    return () => window.removeEventListener("shortlink:banned", handleBannedEvent);
  }, []);

  const syncBackendUser = useCallback(async (fUser) => {
    if (!fUser) {
      setBackendUser(null);
      setBanInfo(null);
      setEmailVerified(false);
      return;
    }

    setEmailVerified(Boolean(fUser.emailVerified));

    if (!fUser.emailVerified) {
      // Unverified users cannot call requireAuth endpoints; check status & ban state via auth endpoint
      try {
        const idToken = await fUser.getIdToken();
        const statusRes = await authApi.checkVerificationStatus(idToken);
        if (statusRes?.data?.user) {
          setBackendUser(normalizeUser(statusRes.data.user));
          setEmailVerified(Boolean(statusRes.data.emailVerified));
          setBanInfo(null);
        }
      } catch (err) {
        if (err.data?.banned) {
          setBanInfo({
            isBanned: true,
            message: err.data.message,
            bannedUntil: err.data.bannedUntil,
            banReason: err.data.banReason,
            permanent: err.data.permanent,
          });
        }
      }
      return;
    }

    try {
      const res = await userApi.getProfile();
      if (res?.data) {
        setBackendUser(normalizeUser(res.data));
        if (res.data.banned_until && new Date(res.data.banned_until) > new Date()) {
          const isPerm = new Date(res.data.banned_until).getFullYear() >= 9999;
          setBanInfo({
            isBanned: true,
            bannedUntil: isPerm ? null : res.data.banned_until,
            banReason: res.data.ban_reason,
            permanent: isPerm,
          });
        } else {
          setBanInfo(null);
        }
      }
    } catch (err) {
      if (err.data?.banned) {
        setBanInfo({
          isBanned: true,
          message: err.data.message,
          bannedUntil: err.data.bannedUntil,
          banReason: err.data.banReason,
          permanent: err.data.permanent,
        });
        return;
      }
      if (err.status !== 403) {
        try {
          const idToken = await fUser.getIdToken();
          const loginRes = await authApi.login({ idToken });
          if (loginRes?.data?.user) {
            setBackendUser(normalizeUser(loginRes.data.user));
          }
        } catch (loginErr) {
          if (loginErr.data?.banned) {
            setBanInfo({
              isBanned: true,
              message: loginErr.data.message,
              bannedUntil: loginErr.data.bannedUntil,
              banReason: loginErr.data.banReason,
              permanent: loginErr.data.permanent,
            });
          }
        }
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncBackendUser(user);
      } else {
        setBackendUser(null);
        setBanInfo(null);
        setEmailVerified(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncBackendUser]);

  const login = async (email, password) => {
    setError(null);
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw toAuthError(err);
    }

    setFirebaseUser(cred.user);
    setEmailVerified(Boolean(cred.user.emailVerified));

    const idToken = await cred.user.getIdToken();
    try {
      const res = await authApi.login({ idToken });
      setBackendUser(normalizeUser(res.data?.user));
      setEmailVerified(Boolean(res.data?.emailVerified ?? cred.user.emailVerified));
      setBanInfo(null);
    } catch (err) {
      if (err.data?.banned) {
        setBanInfo({
          isBanned: true,
          message: err.data.message,
          bannedUntil: err.data.bannedUntil,
          banReason: err.data.banReason,
          permanent: err.data.permanent,
        });
      }
      throw backendAuthError(err);
    }
    return cred.user;
  };

  const signup = async (fullName, email, password) => {
    setError(null);
    const trimmedName = typeof fullName === "string" ? fullName.trim() : "";
    if (!trimmedName || trimmedName.length > 100) {
      throw new Error("Full name must be between 1 and 100 characters.");
    }

    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw toAuthError(err);
    }

    const idToken = await cred.user.getIdToken();
    try {
      const res = await authApi.register({
        idToken,
        fullName: trimmedName,
      });
      setFirebaseUser(cred.user);
      setEmailVerified(Boolean(cred.user.emailVerified));
      setBackendUser(normalizeUser(res.data?.user));
      setBanInfo(null);
    } catch (err) {
      // Clean up the newly created Firebase user so partial/duplicate states don't linger
      await cred.user.delete().catch(() => {});
      await signOut(auth).catch(() => {});
      throw backendAuthError(err);
    }

    let verificationSent = false;
    let verificationError = null;
    try {
      await sendFirebaseVerificationEmail(cred.user);
      verificationSent = true;
    } catch (verifErr) {
      verificationError =
        verifErr?.message ||
        "Account created, but we could not send the verification email automatically. Please click Resend below.";
    }

    return {
      user: cred.user,
      verificationSent,
      verificationError,
    };
  };

  const loginWithGoogle = async () => {
    setError(null);
    let result;
    try {
      result = await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw toAuthError(err);
    }

    setFirebaseUser(result.user);
    setEmailVerified(Boolean(result.user.emailVerified));

    const idToken = await result.user.getIdToken();
    try {
      const res = await authApi.login({ idToken });
      setBackendUser(normalizeUser(res.data?.user));
      setEmailVerified(Boolean(res.data?.emailVerified ?? result.user.emailVerified));
      setBanInfo(null);
    } catch (err) {
      if (err.data?.banned) {
        setBanInfo({
          isBanned: true,
          message: err.data.message,
          bannedUntil: err.data.bannedUntil,
          banReason: err.data.banReason,
          permanent: err.data.permanent,
        });
      }
      if (err.status !== 404) {
        throw backendAuthError(err);
      }
      const reg = await authApi.register({
        idToken,
        fullName: result.user.displayName || "Google User",
      });
      setBackendUser(normalizeUser(reg.data?.user));
      setEmailVerified(Boolean(result.user.emailVerified));
      setBanInfo(null);
    }
    return result.user;
  };

  /**
   * Reload Firebase user, force-refresh ID token, and confirm/sync status with backend.
   */
  const checkVerificationStatus = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error("Please sign in to check your verification status.");
    }

    try {
      await currentUser.reload();
    } catch (err) {
      throw toAuthError(err);
    }

    const refreshedUser = auth.currentUser;
    setFirebaseUser(refreshedUser);
    setEmailVerified(Boolean(refreshedUser?.emailVerified));

    let freshToken;
    try {
      freshToken = await refreshedUser.getIdToken(true);
    } catch (err) {
      throw toAuthError(err);
    }

    try {
      const res = await authApi.checkVerificationStatus(freshToken);
      const verified = Boolean(res?.data?.emailVerified);
      setEmailVerified(verified);
      if (res?.data?.user) {
        setBackendUser(normalizeUser(res.data.user));
      }
      return {
        emailVerified: verified,
        email: res?.data?.email || refreshedUser.email,
        user: res?.data?.user || null,
      };
    } catch (err) {
      if (err.data?.banned) {
        setBanInfo({
          isBanned: true,
          message: err.data.message,
          bannedUntil: err.data.bannedUntil,
          banReason: err.data.banReason,
          permanent: err.data.permanent,
        });
      }
      throw backendAuthError(err);
    }
  }, []);

  /**
   * Resend Firebase verification email for an existing signed-in unverified account
   * without creating duplicate Firebase or PostgreSQL records.
   */
  const resendVerification = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error("No user currently signed in. Please sign in to resend verification.");
    }

    try {
      await currentUser.reload();
    } catch (err) {
      throw toAuthError(err);
    }

    if (auth.currentUser?.emailVerified) {
      const status = await checkVerificationStatus();
      if (status.emailVerified) {
        return { alreadyVerified: true, sent: false };
      }
    }

    await sendFirebaseVerificationEmail(auth.currentUser);
    return { alreadyVerified: false, sent: true };
  };

  /**
   * Apply a Firebase out-of-band verification code (?mode=verifyEmail&oobCode=...)
   * and sync backend verification status if signed in.
   */
  const verifyEmailWithCode = useCallback(
    async (oobCode) => {
      if (!oobCode || typeof oobCode !== "string") {
        throw new Error("Verification code is missing or invalid.");
      }

      try {
        await applyActionCode(auth, oobCode);
      } catch (err) {
        throw toAuthError(err);
      }

      if (auth.currentUser) {
        const status = await checkVerificationStatus();
        return {
          verified: status.emailVerified,
          signedIn: true,
          email: status.email,
        };
      }

      return {
        verified: true,
        signedIn: false,
        email: null,
      };
    },
    [checkVerificationStatus]
  );

  const sendReset = async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw toAuthError(err);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setBackendUser(null);
    setBanInfo(null);
    setEmailVerified(false);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        backendUser,
        banInfo,
        isEmailVerified: emailVerified,
        loading,
        error,
        login,
        signup,
        loginWithGoogle,
        resendVerification,
        checkVerificationStatus,
        verifyEmailWithCode,
        sendReset,
        logout,
        refreshBackendProfile: () => syncBackendUser(auth.currentUser),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
