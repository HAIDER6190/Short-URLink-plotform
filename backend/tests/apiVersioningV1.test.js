/**
 * API Versioning (/api/v1/) Suite
 *
 * Covers:
 *  1. All resource groups respond under canonical /api/v1/* with X-API-Version: 1
 *  2. Idempotency-Key works identically on POST /api/v1/urls
 *  3. Backward-compatible /api/* alias serves identical v1 responses with X-API-Version: 1
 *  4. Unimplemented /api/v2/urls returns 404 (only v1 exists)
 *  5. Public /health and /:code remain unversioned at root
 *
 * Run: node tests/apiVersioningV1.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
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

async function api(method, path, { token, headers = {}, body } = {}) {
    const reqHeaders = {
        "Content-Type": "application/json",
        ...headers,
    };
    if (token) reqHeaders["Authorization"] = `Bearer ${token}`;

    const opts = { method, headers: reqHeaders, redirect: "manual" };
    if (body !== undefined) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, headers: res.headers, data };
}

async function runTests() {
    console.log("\n── API v1 versioning checks ──");

    const ts = Date.now();
    const adminUid = generateTestUid();
    const adminEmail = `v1_admin_${ts}@example.com`;

    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
         VALUES ($1, $2, $3, 'email', 'admin', TRUE) RETURNING id`,
        ["V1 Admin", adminEmail, adminUid]
    );
    const userId = userRes.rows[0].id;
    const token = createTestToken(adminUid, adminEmail);
    const idemKey = `v1-idem-${ts}`;
    let createdCode = null;
    let reportId = null;

    try {
        // 1. Canonical /api/v1/urls create + idempotency replay + list + delete
        const createRes = await api("POST", "/api/v1/urls", {
            token,
            headers: { "Idempotency-Key": idemKey },
            body: { originalUrl: "https://example.com/v1-test" },
        });
        assertEq(createRes.status, 201, "POST /api/v1/urls returns 201");
        assertEq(createRes.headers.get("x-api-version"), "1", "POST /api/v1/urls sets X-API-Version: 1");
        createdCode = createRes.data?.data?.shortCode;
        assert(Boolean(createdCode), "POST /api/v1/urls returns shortCode");

        const replayRes = await api("POST", "/api/v1/urls", {
            token,
            headers: { "Idempotency-Key": idemKey },
            body: { originalUrl: "https://example.com/v1-test" },
        });
        assertEq(replayRes.status, 201, "Retry POST /api/v1/urls returns 201");
        assertEq(replayRes.headers.get("idempotency-replayed"), "true", "Idempotency replay works on /api/v1/urls");
        assertEq(replayRes.data?.data?.shortCode, createdCode, "Replay preserves shortCode");

        const listV1 = await api("GET", "/api/v1/urls", { token });
        assertEq(listV1.status, 200, "GET /api/v1/urls returns 200");
        assertEq(listV1.headers.get("x-api-version"), "1", "GET /api/v1/urls sets X-API-Version: 1");

        // 2. Other resource groups under /api/v1/*
        const folders = await api("GET", "/api/v1/folders", { token });
        assertEq(folders.status, 200, "GET /api/v1/folders returns 200");
        assertEq(folders.headers.get("x-api-version"), "1", "GET /api/v1/folders sets X-API-Version: 1");

        const profile = await api("GET", "/api/v1/users/me", { token });
        assertEq(profile.status, 200, "GET /api/v1/users/me returns 200");
        assertEq(profile.headers.get("x-api-version"), "1", "GET /api/v1/users/me sets X-API-Version: 1");

        const overview = await api("GET", "/api/v1/analytics/overview", { token });
        assertEq(overview.status, 200, "GET /api/v1/analytics/overview returns 200");
        assertEq(overview.headers.get("x-api-version"), "1", "GET /api/v1/analytics/overview sets X-API-Version: 1");

        const countries = await api("GET", "/api/v1/analytics/countries?period=30d", { token });
        assertEq(countries.status, 200, "GET /api/v1/analytics/countries returns 200");
        assertEq(countries.headers.get("x-api-version"), "1", "GET /api/v1/analytics/countries sets X-API-Version: 1");

        const unread = await api("GET", "/api/v1/notifications/unread-count", { token });
        assertEq(unread.status, 200, "GET /api/v1/notifications/unread-count returns 200");
        assertEq(unread.headers.get("x-api-version"), "1", "GET /api/v1/notifications/unread-count sets X-API-Version: 1");

        const dlq = await api("GET", "/api/v1/admin/jobs/dlq", { token });
        assertEq(dlq.status, 200, "GET /api/v1/admin/jobs/dlq returns 200");
        assertEq(dlq.headers.get("x-api-version"), "1", "GET /api/v1/admin/jobs/dlq sets X-API-Version: 1");

        const report = await api("POST", "/api/v1/abuse/reports", {
            body: {
                shortCode: createdCode,
                reportCategory: "spam",
                explanation: "v1 versioning test",
            },
        });
        assertEq(report.status, 201, "POST /api/v1/abuse/reports returns 201");
        assertEq(report.headers.get("x-api-version"), "1", "POST /api/v1/abuse/reports sets X-API-Version: 1");
        reportId = report.data?.data?.id || null;

        // 3. Backward-compatible /api/* alias serves same v1 router
        const listLegacy = await api("GET", "/api/urls", { token });
        assertEq(listLegacy.status, 200, "Legacy GET /api/urls alias returns 200");
        assertEq(listLegacy.headers.get("x-api-version"), "1", "Legacy GET /api/urls sets X-API-Version: 1");

        // 4. Unimplemented /api/v2/urls returns 404 (only v1 exists)
        const v2 = await api("GET", "/api/v2/urls", { token });
        assertEq(v2.status, 404, "GET /api/v2/urls returns 404 (v1 only)");

        // 5. Public root routes remain unversioned
        const health = await api("GET", "/health");
        assertEq(health.status, 200, "GET /health remains unversioned at root");
        assertEq(health.headers.get("x-api-version"), null, "GET /health does not set X-API-Version");

        const redirect = await api("GET", `/${createdCode}`);
        assertEq(redirect.status, 302, "Short-link redirect /:code remains unversioned at root");

        // 6. Delete via /api/v1/urls/:code
        const del = await api("DELETE", `/api/v1/urls/${createdCode}`, { token });
        assertEq(del.status, 200, "DELETE /api/v1/urls/:code returns 200");
    } finally {
        if (reportId) {
            await pool.query("DELETE FROM abuse_reports WHERE id = $1", [reportId]);
        }
        await pool.query("DELETE FROM idempotency_keys WHERE user_id = $1", [userId]);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id = $1", [userId]);
        await pool.query(
            "DELETE FROM background_jobs WHERE job_type = 'record_click' AND (payload->>'urlId')::bigint IN (SELECT id FROM urls WHERE user_id = $1)",
            [userId]
        );
        await pool.query("DELETE FROM url_clicks WHERE url_id IN (SELECT id FROM urls WHERE user_id = $1)", [userId]);
        await pool.query("DELETE FROM urls WHERE user_id = $1", [userId]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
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
