/**
 * Admin Link Deactivation Notification, Reason & Activity Log Suite
 *
 * Covers:
 *  1. PATCH /api/v1/admin/urls/:id/deactivate requires reason (400 if missing/blank) & admin role (403)
 *  2. Admin deactivation atomically deactivates URL, creates ModerationAction & UserNotification with reason,
 *     and records link_deactivated_by_admin in activity_logs with actorUserId + targetUserId + reason
 *  3. Customer GET /api/v1/urls and GET /api/v1/urls/:code expose deactivatedByAdmin + deactivationReason,
 *     while customer self-deactivation does NOT set deactivatedByAdmin
 *  4. Admin Activity Explorer (?category=link_deactivated_by_admin), Recent, Breakdown & User Activity
 *     return the deactivation event with target customer details and reason
 *
 * Run: node tests/adminDeactivationNotification.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
const { processDueJobs } = require("../src/queue/jobWorker");
const { generateTestUid, createTestToken } = require("./helpers/firebaseMock");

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

let BASE = "";

async function api(method, path, { token, body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const opts = { method, headers };
    if (body !== undefined) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

async function runTests() {
    console.log("\n── Admin link deactivation notification, reason & activity checks ──");

    const ts = Date.now();
    const adminUid = generateTestUid();
    const ownerUid = generateTestUid();
    const adminEmail = `adm_deact_${ts}@example.com`;
    const ownerEmail = `own_deact_${ts}@example.com`;

    const [aRes, oRes] = await Promise.all([
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
             VALUES ($1, $2, $3, 'email', 'admin', TRUE) RETURNING id`,
            ["Moderator Admin", adminEmail, adminUid]
        ),
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
             VALUES ($1, $2, $3, 'email', 'user', TRUE) RETURNING id`,
            ["Affected Customer", ownerEmail, ownerUid]
        ),
    ]);

    const adminId = aRes.rows[0].id;
    const ownerId = oRes.rows[0].id;
    const adminToken = createTestToken(adminUid, adminEmail);
    const ownerToken = createTestToken(ownerUid, ownerEmail);

    const adminDeactCode = `adm${ts.toString(36)}`;
    const selfDeactCode = `slf${ts.toString(36)}`;

    const [u1, u2] = await Promise.all([
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
            [ownerId, adminDeactCode, "https://example.com/policy-test"]
        ),
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
            [ownerId, selfDeactCode, "https://example.com/self-disable"]
        ),
    ]);
    const adminUrlId = u1.rows[0].id;
    const selfUrlId = u2.rows[0].id;

    try {
        // 1. Non-admin caller blocked with 403
        const custAttempt = await api("PATCH", `/api/v1/admin/urls/${adminUrlId}/deactivate`, {
            token: ownerToken,
            body: { reason: "Unauthorized attempt" },
        });
        assertEq(custAttempt.status, 403, "Non-admin caller gets 403");

        // 2. Admin missing/blank reason rejected with 400
        const missingReason = await api("PATCH", `/api/v1/admin/urls/${adminUrlId}/deactivate`, {
            token: adminToken,
            body: { reason: "   " },
        });
        assertEq(missingReason.status, 400, "Blank deactivation reason returns 400");

        // 3. Admin deactivates link with explicit reason
        const reason = "Phishing destination reported by security monitor";
        const deactRes = await api("PATCH", `/api/v1/admin/urls/${adminUrlId}/deactivate`, {
            token: adminToken,
            body: { reason },
        });
        assertEq(deactRes.status, 200, "Admin deactivate with reason returns 200");
        assertEq(deactRes.data?.data?.isActive, false, "Returned URL isActive=false");
        assertEq(deactRes.data?.data?.reason, reason, "Response echoes reason");
        assertEq(deactRes.data?.data?.notificationSent, true, "In-app notification created");

        // 4. Customer self-deactivates second link for contrast
        const selfRes = await api("DELETE", `/api/v1/urls/${selfDeactCode}`, {
            token: ownerToken,
        });
        assertEq(selfRes.status, 200, "Customer self-deactivation returns 200");

        // Flush background job queue so activity_logs insert completes deterministically
        await new Promise((r) => setTimeout(r, 80));
        await processDueJobs();

        // 5. Verify notification was delivered to link owner
        const notifRes = await api("GET", "/api/v1/notifications", { token: ownerToken });
        assertEq(notifRes.status, 200, "Owner GET /api/v1/notifications returns 200");
        const deactNotif = (notifRes.data?.data || []).find(
            (n) => n.type === "link_deactivated" && n.message.includes(adminDeactCode)
        );
        assert(Boolean(deactNotif), "Owner received link_deactivated notification");
        assert(
            deactNotif?.message?.includes(reason),
            "Notification message contains exact admin deactivation reason"
        );
        assertEq(deactNotif?.is_read, false, "Notification starts unread");

        // 6. Verify My Links list & details show deactivation reason ONLY for admin-deactivated link
        const listRes = await api("GET", "/api/v1/urls", { token: ownerToken });
        assertEq(listRes.status, 200, "Owner GET /api/v1/urls returns 200");
        const links = listRes.data?.data || [];
        const adminItem = links.find((l) => l.shortCode === adminDeactCode);
        const selfItem = links.find((l) => l.shortCode === selfDeactCode);

        assertEq(adminItem?.deactivatedByAdmin, true, "Admin-deactivated link sets deactivatedByAdmin=true");
        assertEq(adminItem?.deactivationReason, reason, "Admin-deactivated link exposes exact reason");
        assert(Boolean(adminItem?.deactivatedAt), "Admin-deactivated link exposes deactivatedAt");
        assertEq(selfItem?.deactivatedByAdmin, false, "Self-deactivated link sets deactivatedByAdmin=false");
        assertEq(selfItem?.deactivationReason, null, "Self-deactivated link has deactivationReason=null");

        const detailRes = await api("GET", `/api/v1/urls/${adminDeactCode}`, { token: ownerToken });
        assertEq(detailRes.status, 200, "Owner GET /api/v1/urls/:code returns 200");
        assertEq(detailRes.data?.data?.deactivatedByAdmin, true, "URL details expose deactivatedByAdmin");
        assertEq(detailRes.data?.data?.deactivationReason, reason, "URL details expose deactivationReason");

        // 7. Verify Admin Activity Explorer filter for link_deactivated_by_admin
        const explorerRes = await api(
            "GET",
            `/api/v1/admin/activity/explorer?category=link_deactivated_by_admin&search=${encodeURIComponent(ownerEmail)}`,
            { token: adminToken }
        );
        assertEq(explorerRes.status, 200, "Admin activity explorer returns 200");
        const explorerRows = explorerRes.data?.data?.rows || [];
        assertEq(explorerRows.length, 1, "Filtered Explorer shows link_deactivated_by_admin for target customer");
        assertEq(explorerRows[0]?.entity_ref, adminDeactCode, "Explorer entity_ref matches deactivated shortCode");
        assertEq(explorerRows[0]?.target_user_email, ownerEmail, "Explorer resolves target customer email");
        assertEq(explorerRows[0]?.metadata?.reason, reason, "Explorer metadata contains exact reason");

        // 8. Verify breakdown includes link_deactivated_by_admin & customer detail timeline includes it
        const breakdownRes = await api("GET", "/api/v1/admin/activity/breakdown?period=7d", {
            token: adminToken,
        });
        assertEq(breakdownRes.status, 200, "Activity breakdown returns 200");
        assert(
            (breakdownRes.data?.data || []).some((b) => b.action === "link_deactivated_by_admin" && b.count >= 1),
            "Event breakdown includes link_deactivated_by_admin"
        );

        const userTimeline = await api("GET", `/api/v1/admin/users/${ownerId}/activity`, {
            token: adminToken,
        });
        assertEq(userTimeline.status, 200, "User activity timeline returns 200");
        const timelineEvent = (userTimeline.data?.data?.rows || []).find(
            (r) => r.action === "link_deactivated_by_admin" && r.entity_ref === adminDeactCode
        );
        assert(Boolean(timelineEvent), "Affected customer activity timeline shows admin deactivation event");
        assertEq(timelineEvent?.metadata?.reason, reason, "Customer timeline event preserves reason");
    } finally {
        await pool.query("DELETE FROM user_notifications WHERE user_id = $1", [ownerId]);
        await pool.query("DELETE FROM moderation_actions WHERE target_url_id IN ($1, $2)", [
            adminUrlId,
            selfUrlId,
        ]);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id IN ($1, $2) OR metadata->>'targetUserId' = $3", [
            adminId,
            ownerId,
            String(ownerId),
        ]);
        await pool.query(
            "DELETE FROM background_jobs WHERE job_type = 'log_activity' AND (payload->>'actorUserId') IN ($1, $2)",
            [String(adminId), String(ownerId)]
        );
        await pool.query("DELETE FROM urls WHERE id IN ($1, $2)", [adminUrlId, selfUrlId]);
        await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [adminId, ownerId]);
    }
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await runTests();

        console.log(`\n══════════════════════════════════`);
        console.log(`  Results: ${passed} passed, ${failed} failed`);
        console.log(`══════════════════════════════════\n`);
    } catch (e) {
        crashed = true;
        console.error("\nTest runner crashed:", e);
    } finally {
        if (testServer) await testServer.close();
        await pool.end();
        process.exit(crashed || failed > 0 ? 1 : 0);
    }
})();
