/**
 * Firebase Email Verification Integration Tests
 *
 * Covers:
 *  1. Registration without SMTP configuration -> 201, email_verified = false in PostgreSQL
 *  2. Duplicate registration prevention (same UID or same email) -> 409, single DB row
 *  3. Legacy SMTP endpoint POST /api/auth/send-verification removed -> 404
 *  4. Login before verification -> 200, emailVerified = false, no duplicate rows
 *  5. Verification status endpoint security (missing/invalid token, ignores client-spoofed emailVerified)
 *  6. Protected endpoints reject unverified tokens with 403
 *  7. Verification confirmation syncs PostgreSQL email_verified & email_verified_at
 *  8. Protected endpoints allow verified tokens & requireAuth syncs PostgreSQL if out of sync
 *  9. Login after verification -> 200, emailVerified = true
 * 10. Mailer SMTP helper sendEmail() preserved for admin/moderation notifications
 *
 * Run:  node tests/emailVerification.test.js
 *       (starts an isolated test server on an ephemeral port)
 */

const { startTestServer } = require("./helpers/testServer");

const pool = require("../src/config/db");
const { sendEmail } = require("../src/utils/mailer");
const { generateTestUid, createTestToken } = require("./helpers/firebaseMock");

let BASE = "";

let passed = 0;
let failed = 0;

function assert(condition, label) {
    if (condition) {
        passed++;
        console.log(`  ✓ ${label}`);
    } else {
        failed++;
        console.error(`  ✗ ${label}`);
    }
}

function assertEq(actual, expected, label) {
    const ok = actual === expected;
    if (!ok) {
        label += ` (got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`;
    }
    assert(ok, label);
}

async function api(method, path, { token, body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opts = { method, headers };
    if (body !== undefined) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

(async () => {
    const createdUserIds = [];
    let testServer = null;

    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        console.log("\n── Firebase Email Verification & Security Suite ──");

        const uid1 = generateTestUid();
        const email1 = `verify_test_${Date.now()}@example.com`;
        const unverifiedToken1 = createTestToken(uid1, email1, {
            name: "Verify Test User",
            emailVerified: false,
        });
        const verifiedToken1 = createTestToken(uid1, email1, {
            name: "Verify Test User",
            emailVerified: true,
        });

        // 1. Register unverified user without SMTP configured
        const regRes = await api("POST", "/api/auth/register", {
            body: {
                idToken: unverifiedToken1,
                fullName: "Verify Test User",
                emailVerified: true, // spoof attempt must be ignored
            },
        });
        assertEq(regRes.status, 201, "POST /api/auth/register succeeds without SMTP (201)");
        assertEq(regRes.data?.success, true, "Register response has success=true");
        assertEq(
            regRes.data?.data?.user?.email_verified,
            false,
            "Register sets email_verified=false from verified token (ignores spoofed body)"
        );

        const userId1 = regRes.data?.data?.user?.id;
        if (userId1) createdUserIds.push(userId1);

        const dbRowAfterReg = await pool.query(
            "SELECT id, email, email_verified, email_verified_at FROM users WHERE id = $1",
            [userId1]
        );
        assertEq(dbRowAfterReg.rows[0]?.email_verified, false, "PostgreSQL users.email_verified is false after signup");
        assertEq(dbRowAfterReg.rows[0]?.email_verified_at, null, "PostgreSQL users.email_verified_at is null before verification");

        // 2. Duplicate registration prevention (same UID and same email)
        const dupUidRes = await api("POST", "/api/auth/register", {
            body: { idToken: unverifiedToken1, fullName: "Duplicate UID" },
        });
        assertEq(dupUidRes.status, 409, "Duplicate Firebase UID registration rejected (409)");

        const dupEmailToken = createTestToken(generateTestUid(), email1.toUpperCase(), {
            emailVerified: false,
        });
        const dupEmailRes = await api("POST", "/api/auth/register", {
            body: { idToken: dupEmailToken, fullName: "Duplicate Email" },
        });
        assertEq(dupEmailRes.status, 409, "Duplicate email (different UID) registration rejected (409)");

        const countRes = await pool.query(
            "SELECT COUNT(*)::int AS cnt FROM users WHERE LOWER(email) = LOWER($1)",
            [email1]
        );
        assertEq(countRes.rows[0]?.cnt, 1, "Only 1 PostgreSQL record exists for registered email");

        // 3. Legacy SMTP send-verification endpoint removed
        const legacyRes = await api("POST", "/api/auth/send-verification", {
            body: { idToken: unverifiedToken1 },
        });
        assertEq(legacyRes.status, 404, "Legacy SMTP POST /api/auth/send-verification removed (404)");

        // 4. Login before verification succeeds so existing unverified user can reach /verify-email
        const loginBefore = await api("POST", "/api/auth/login", {
            body: { idToken: unverifiedToken1 },
        });
        assertEq(loginBefore.status, 200, "Unverified user login returns 200 for resend flow");
        assertEq(loginBefore.data?.data?.emailVerified, false, "Login before verification returns emailVerified=false");

        // 5. Verification status endpoint security checks
        const missingTok = await api("POST", "/api/auth/verification-status", { body: {} });
        assertEq(missingTok.status, 400, "verification-status without token returns 400");

        const invalidTok = await api("POST", "/api/auth/verification-status", {
            body: { idToken: "invalid-token" },
        });
        assertEq(invalidTok.status, 401, "verification-status with invalid token returns 401");

        const spoofRes = await api("POST", "/api/auth/verification-status", {
            body: { idToken: unverifiedToken1, emailVerified: true },
        });
        assertEq(spoofRes.status, 200, "verification-status with unverified token returns 200");
        assertEq(
            spoofRes.data?.data?.emailVerified,
            false,
            "verification-status ignores spoofed emailVerified=true in body"
        );

        const dbRowAfterSpoof = await pool.query(
            "SELECT email_verified FROM users WHERE id = $1",
            [userId1]
        );
        assertEq(dbRowAfterSpoof.rows[0]?.email_verified, false, "PostgreSQL email_verified stays false after spoof attempt");

        // 6. Protected endpoints reject unverified token with 403
        const protectedPaths = [
            { method: "GET", path: "/api/users/me" },
            { method: "GET", path: "/api/urls" },
            { method: "POST", path: "/api/urls", body: { originalUrl: "https://example.com" } },
            { method: "GET", path: "/api/analytics/overview" },
            { method: "GET", path: "/api/notifications" },
        ];
        for (const ep of protectedPaths) {
            const r = await api(ep.method, ep.path, { token: unverifiedToken1, body: ep.body });
            assertEq(r.status, 403, `Unverified user blocked on ${ep.method} ${ep.path} (403)`);
        }

        // 7. Confirmation with verified token syncs PostgreSQL
        const confirmRes = await api("POST", "/api/auth/verification-status", {
            body: { idToken: verifiedToken1 },
        });
        assertEq(confirmRes.status, 200, "verification-status with verified token returns 200");
        assertEq(confirmRes.data?.data?.emailVerified, true, "verification-status returns emailVerified=true");
        assertEq(confirmRes.data?.data?.user?.email_verified, true, "Returned user object has email_verified=true");

        const dbRowAfterVerify = await pool.query(
            "SELECT email_verified, email_verified_at FROM users WHERE id = $1",
            [userId1]
        );
        assertEq(dbRowAfterVerify.rows[0]?.email_verified, true, "PostgreSQL users.email_verified synced to true");
        assert(Boolean(dbRowAfterVerify.rows[0]?.email_verified_at), "PostgreSQL users.email_verified_at populated");

        // 8. Protected endpoints allow verified token
        const meRes = await api("GET", "/api/users/me", { token: verifiedToken1 });
        assertEq(meRes.status, 200, "Verified user accesses GET /api/users/me (200)");
        assertEq(meRes.data?.data?.emailVerified, true, "GET /api/users/me includes emailVerified=true");

        const urlsRes = await api("GET", "/api/urls", { token: verifiedToken1 });
        assertEq(urlsRes.status, 200, "Verified user accesses GET /api/urls (200)");

        const analyticsRes = await api("GET", "/api/analytics/overview", { token: verifiedToken1 });
        assertEq(analyticsRes.status, 200, "Verified user accesses GET /api/analytics/overview (200)");

        const notifRes = await api("GET", "/api/notifications", { token: verifiedToken1 });
        assertEq(notifRes.status, 200, "Verified user accesses GET /api/notifications (200)");

        // 8b. requireAuth syncs PostgreSQL automatically if DB row was still false
        const uid2 = generateTestUid();
        const email2 = `autosync_${Date.now()}@example.com`;
        const unverifiedToken2 = createTestToken(uid2, email2, { emailVerified: false });
        const verifiedToken2 = createTestToken(uid2, email2, { emailVerified: true });

        const regRes2 = await api("POST", "/api/auth/register", {
            body: { idToken: unverifiedToken2, fullName: "Auto Sync User" },
        });
        const userId2 = regRes2.data?.data?.user?.id;
        if (userId2) createdUserIds.push(userId2);

        const meAutoSync = await api("GET", "/api/users/me", { token: verifiedToken2 });
        assertEq(meAutoSync.status, 200, "First verified API call succeeds via requireAuth (200)");

        const dbRow2 = await pool.query(
            "SELECT email_verified, email_verified_at FROM users WHERE id = $1",
            [userId2]
        );
        assertEq(dbRow2.rows[0]?.email_verified, true, "requireAuth auto-synced PostgreSQL email_verified=true");

        // 9. Login after verification returns emailVerified = true
        const loginAfter = await api("POST", "/api/auth/login", {
            body: { idToken: verifiedToken1 },
        });
        assertEq(loginAfter.status, 200, "Login after verification returns 200");
        assertEq(loginAfter.data?.data?.emailVerified, true, "Login after verification returns emailVerified=true");

        // 10. Admin/moderation SMTP helper sendEmail() preserved
        const prevEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = "test";
        const mailRes = await sendEmail({
            to: "admin@example.com",
            subject: "Moderation notice",
            text: "Test notice",
        });
        process.env.NODE_ENV = prevEnv;
        assertEq(mailRes?.sent, true, "Preserved mailer.sendEmail() works for admin/moderation");
    } finally {
        if (testServer) await testServer.close();
        if (createdUserIds.length > 0) {
            await pool.query("DELETE FROM activity_logs WHERE actor_user_id = ANY($1::bigint[])", [
                createdUserIds,
            ]);
            await pool.query("DELETE FROM users WHERE id = ANY($1::bigint[])", [
                createdUserIds,
            ]);
        }
        await pool.end();
    }

    console.log(`\n══════════════════════════════════`);
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log(`══════════════════════════════════\n`);

    process.exit(failed > 0 ? 1 : 0);
})();
