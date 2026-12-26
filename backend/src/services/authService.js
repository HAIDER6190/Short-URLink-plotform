const admin = require("../config/firebase");
const User = require("../models/user.js");
const { logActivity, ACTIONS } = require("./activityService");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

async function verifyTokenOrThrow(idToken) {
    if (!idToken || typeof idToken !== "string") {
        throw createError("Firebase ID token is required", 400);
    }

    try {
        return await admin.auth().verifyIdToken(idToken);
    } catch (err) {
        throw createError("Invalid Firebase token", 401);
    }
}

function assertAccountActiveAndUnbanned(user) {
    if (user.banned_until && new Date(user.banned_until) > new Date()) {
        const isPermanent = new Date(user.banned_until).getFullYear() >= 9999;
        const formattedTime = new Date(user.banned_until).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
        const err = createError(
            isPermanent
                ? "Your account has been permanently banned."
                : `Your account is banned until ${formattedTime}.`,
            403
        );
        err.banned = true;
        err.bannedUntil = isPermanent ? null : user.banned_until;
        err.banReason = user.ban_reason || null;
        err.permanent = isPermanent;
        throw err;
    }

    if (!user.is_active) {
        throw createError("This account is inactive", 403);
    }
}

async function syncUserEmailVerification(user, decodedToken) {
    const tokenVerified = Boolean(decodedToken.email_verified);
    if (
        Boolean(user.email_verified) !== tokenVerified ||
        (tokenVerified && !user.email_verified_at)
    ) {
        return User.syncEmailVerified(user.id, tokenVerified);
    }
    return user;
}

/**
 * Register — verify Firebase ID token → create user in our database.
 *
 * The client has already signed up through Firebase (REST API, SDK, or
 * social login). Customer email verification is dispatched via Firebase Client SDK.
 *
 * Body: { idToken: string, fullName?: string }
 */
async function register({ idToken, fullName }) {
    const decoded = await verifyTokenOrThrow(idToken);

    if (!decoded.email) {
        throw createError("No email address is associated with this account", 400);
    }

    // Prevent duplicate accounts by Firebase UID or email
    const existingByUid = await User.findByFirebaseUid(decoded.uid);
    if (existingByUid) {
        throw createError("An account with this email already exists", 409);
    }

    const existingByEmail = await User.findByEmail(decoded.email);
    if (existingByEmail) {
        throw createError("An account with this email already exists", 409);
    }

    const name =
        (typeof fullName === "string" && fullName.trim()) ||
        decoded.name ||
        decoded.email?.split("@")[0] ||
        "User";

    if (name.length < 1 || name.length > 100) {
        throw createError("Full name must be between 1 and 100 characters", 400);
    }

    const emailVerified = Boolean(decoded.email_verified);

    let user;
    try {
        user = await User.create({
            fullName: name,
            email: decoded.email,
            firebaseUid: decoded.uid,
            authProvider: decoded.firebase?.sign_in_provider || "email",
            emailVerified,
        });
    } catch (error) {
        if (error.code === "23505") {
            throw createError("An account with this email already exists", 409);
        }
        throw error;
    }

    // Log account registration (fire-and-forget)
    logActivity({
        actorUserId: user.id,
        actorType: "customer",
        action: ACTIONS.ACCOUNT_REGISTERED,
        entityType: "account",
        entityId: user.id,
    });

    return { user };
}

/**
 * Login — verify Firebase ID token → synchronize verification status → return profile.
 *
 * Unverified accounts are allowed to log in here so they can access /verify-email
 * to check status or resend the Firebase verification email without duplicates.
 * Protected API routes enforce email_verified strictly via requireAuth.
 *
 * Body: { idToken: string }
 */
async function login({ idToken }) {
    const decoded = await verifyTokenOrThrow(idToken);

    const user = await User.findByFirebaseUid(decoded.uid);
    if (!user) {
        throw createError("Account not found. Please register first.", 404);
    }

    assertAccountActiveAndUnbanned(user);

    const syncedUser = await syncUserEmailVerification(user, decoded);

    return {
        user: syncedUser,
        emailVerified: Boolean(decoded.email_verified),
    };
}

/**
 * Check and synchronize Firebase email verification status with PostgreSQL.
 *
 * Always derives email_verified from the Admin-SDK-verified Firebase ID token,
 * never trusting any client-supplied status fields.
 *
 * Input: { idToken: string }
 */
async function checkVerificationStatus({ idToken }) {
    const decoded = await verifyTokenOrThrow(idToken);

    const user = await User.findByFirebaseUid(decoded.uid);
    if (!user) {
        throw createError("Account not found. Please register first.", 404);
    }

    assertAccountActiveAndUnbanned(user);

    const syncedUser = await syncUserEmailVerification(user, decoded);

    return {
        emailVerified: Boolean(decoded.email_verified),
        email: decoded.email || syncedUser.email,
        user: syncedUser,
    };
}

module.exports = { register, login, checkVerificationStatus };
