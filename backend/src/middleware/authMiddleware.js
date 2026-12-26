const admin = require("../config/firebase");
const User = require("../models/user");

/**
 * Verify Firebase ID token and attach the local user to req.user.
 *
 * If the Firebase user doesn't have a local DB record yet, one is
 * auto-created (common pattern for token-based auth APIs).
 *
 * Also enforces email verification — unverified users get 403.
 *
 * req.user shape: { id: String, email: String }
 * — identical to the old JWT middleware so ALL downstream code is unaffected.
 */
async function requireAuth(req, res, next) {
    const authorization = req.get("authorization");
    if (!authorization || !authorization.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const token = authorization.slice(7).trim();
    if (!token) {
        return res.status(401).json({ success: false, message: "Authentication token is missing" });
    }

    let decodedToken;
    try {
        decodedToken = await admin.auth().verifyIdToken(token);
    } catch (error) {
        return res.status(401).json({ success: false, message: "Invalid or expired authentication token" });
    }

    // Enforce email verification
    if (!decodedToken.email_verified) {
        return res.status(403).json({
            success: false,
            code: "EMAIL_NOT_VERIFIED",
            message: "Please verify your email before using this API. Check your inbox for a verification link.",
        });
    }

    try {
        let user = await User.findByFirebaseUid(decodedToken.uid);

        if (!user) {
            // Auto-create user on first verified authenticated API call
            user = await User.create({
                fullName: decodedToken.name || decodedToken.email?.split("@")[0] || "User",
                email: decodedToken.email,
                firebaseUid: decodedToken.uid,
                authProvider: decodedToken.firebase?.sign_in_provider || "email",
                emailVerified: true,
            });
        } else if (!user.email_verified || !user.email_verified_at) {
            // Synchronize PostgreSQL email verification status from the verified Firebase token
            user = await User.syncEmailVerified(user.id, true);
        }

        if (!user.is_active) {
            return res.status(403).json({ success: false, message: "This account has been deactivated" });
        }

        // Check if user is banned
        if (user.banned_until && new Date(user.banned_until) > new Date()) {
            const isPermanent = new Date(user.banned_until).getFullYear() >= 9999;
            const formattedTime = new Date(user.banned_until).toLocaleString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
            });
            return res.status(403).json({
                success: false,
                message: isPermanent
                    ? "Your account has been permanently banned."
                    : `Your account is banned until ${formattedTime}.`,
                banned: true,
                bannedUntil: isPermanent ? null : user.banned_until,
                banReason: user.ban_reason || null,
                permanent: isPermanent,
            });
        }

        req.user = { id: String(user.id), email: user.email, emailVerified: true };
        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = { requireAuth };
