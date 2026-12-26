/**
 * Firebase Admin SDK initialization.
 *
 * In test mode, exports a lightweight mock so tests never call real Firebase.
 * In production/development, initializes with a service-account credential
 * loaded from either:
 *   1. The FIREBASE_SERVICE_ACCOUNT_JSON environment variable (Docker / CI)
 *   2. A firebase-service-account.json file in the backend/ directory (local dev)
 */

if (process.env.NODE_ENV === "test") {
    // ── Mock for tests ──────────────────────────────────────────────────
    // Token format accepted: "test-token:<firebase_uid>:<email>"
    const mockAuth = {
        verifyIdToken(token) {
            if (typeof token !== "string" || !token.startsWith("test-token:")) {
                return Promise.reject(new Error("Invalid test token"));
            }
            const parts = token.split(":");
            const isUnverified = parts[4] === "unverified" || parts[4] === "false";
            return Promise.resolve({
                uid: parts[1],
                email: parts[2] || "test@example.com",
                email_verified: isUnverified ? false : true,
                name: parts[3] || null,
                firebase: { sign_in_provider: "password" },
            });
        },
        generateEmailVerificationLink(email, actionCodeSettings) {
            const continueUrl =
                actionCodeSettings?.url || "http://localhost:3000/verify-email";
            return Promise.resolve(
                `https://example.test/verify?email=${encodeURIComponent(email)}&continueUrl=${encodeURIComponent(continueUrl)}`
            );
        },
    };

    module.exports = { auth: () => mockAuth };
} else {
    // ── Real Firebase Admin ─────────────────────────────────────────────
    const admin = require("firebase-admin");
    const { getAuth } = require("firebase-admin/auth");

    let serviceAccount;

    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
        serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    } else {
        const path = require("path");
        const fs = require("fs");
        const saPath = path.join(__dirname, "../../firebase-service-account.json");
        if (fs.existsSync(saPath)) {
            serviceAccount = require(saPath);
        }
    }

    if (!serviceAccount) {
        throw new Error(
            "Firebase service account not found. " +
            "Set FIREBASE_SERVICE_ACCOUNT_JSON env var or place firebase-service-account.json in backend/"
        );
    }

    if (admin.getApps().length === 0) {
        admin.initializeApp({
            credential: admin.cert(serviceAccount),
        });
    }

    const auth = getAuth();

    module.exports = { auth: () => auth };
}
