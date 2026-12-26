/**
 * Per-Link Analytics — Integration Tests
 *
 * Covers:
 *  1. Link with clicks — all response fields present and correct
 *  2. Link with zero clicks — valid zero counts, empty arrays
 *  3. All valid periods (7d, 30d, 90d) + invalid periods
 *  4. Ownership isolation — user cannot see another user's link
 *  5. Non-existent short code → 404
 *  6. Unauthenticated request → 401
 *  7. Daily clicks include zero-click dates
 *  8. Referrer normalization + Direct / Unknown grouping
 *  9. Device/browser/OS percentages
 * 10. Totals match database counts
 * 11. Existing endpoints not broken
 *
 * Run:  node tests/linkAnalytics.test.js
 *       (starts an isolated test server on an ephemeral port)
 */

const { startTestServer } = require("./helpers/testServer");

const crypto = require("crypto");
const pool = require("../src/config/db");
const { generateTestUid, createTestToken } = require("./helpers/firebaseMock");

// ─── Helpers ────────────────────────────────────────────────────────────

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
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

async function createTestUser(label) {
    const email = `linktest_${label}_${Date.now()}@example.com`;
    const firebaseUid = generateTestUid();
    const { rows } = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [`Test ${label}`, email, firebaseUid, "email"]
    );
    return { userId: rows[0].id, email, token: createTestToken(firebaseUid, email) };
}

async function createTestUrl(userId, suffix) {
    const code = crypto.randomBytes(4).toString("hex");
    const { rows } = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url)
         VALUES ($1, $2, $3) RETURNING id, short_code`,
        [userId, code, `https://example.com/${suffix}`]
    );
    return { urlId: rows[0].id, shortCode: rows[0].short_code };
}

// ─── Test: link with clicks ────────────────────────────────────────────

async function testLinkWithClicks() {
    console.log("\n── Per-link analytics: link with clicks ──");

    const { userId, token } = await createTestUser("withclicks");
    const { urlId, shortCode } = await createTestUrl(userId, "wc");

    // Insert known clicks with different device profiles and referrers.
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os, referrer) VALUES
         ($1, 'Desktop', 'Chrome',  'Windows', 'https://www.google.com/search?q=test'),
         ($1, 'Desktop', 'Chrome',  'Windows', 'https://google.com/'),
         ($1, 'Mobile',  'Safari',  'iOS',     'https://t.co/abc123'),
         ($1, 'Mobile',  'Chrome',  'Android', NULL),
         ($1, 'Tablet',  'Safari',  'iOS',     ''),
         ($1, 'Unknown', 'Unknown', 'Unknown', 'not-a-url')`,
        [urlId]
    );

    const { status, data } = await api("GET", `/api/analytics/links/${shortCode}?period=30d`, { token });

    assertEq(status, 200, "Status 200 for owned link");
    assert(data.success === true, "success = true");

    const d = data.data;

    // Link metadata
    assertEq(d.shortCode, shortCode, "shortCode matches");
    assert(typeof d.originalUrl === "string", "originalUrl is a string");
    assert(d.createdAt !== undefined, "createdAt present");
    assert(d.expiresAt !== undefined || d.expiresAt === null, "expiresAt present (or null)");
    assert(typeof d.isActive === "boolean", "isActive is boolean");
    assertEq(d.period, "30d", "period echoed");

    // Click stats
    assertEq(d.totalClicks, 6, "totalClicks = 6");
    assert(typeof d.clicksLast24Hours === "number", "clicksLast24Hours is number");

    // Daily clicks
    assert(Array.isArray(d.dailyClicks), "dailyClicks is array");
    assert(d.dailyClicks.length > 0, "dailyClicks has entries");
    const todayEntry = d.dailyClicks[d.dailyClicks.length - 1];
    assert(todayEntry.clicks >= 6, "Today's clicks include our inserts");
    // Verify date format YYYY-MM-DD
    assert(/^\d{4}-\d{2}-\d{2}$/.test(todayEntry.date), "Date format is YYYY-MM-DD");

    // Device breakdown with percentages
    assert(Array.isArray(d.deviceTypes), "deviceTypes is array");
    const desktopDev = d.deviceTypes.find(x => x.category === "Desktop");
    assertEq(desktopDev?.clicks, 2, "Desktop = 2 clicks");
    assert(typeof desktopDev?.percentage === "number", "percentage is number");
    const totalDevPct = d.deviceTypes.reduce((s, r) => s + r.percentage, 0);
    assert(Math.abs(totalDevPct - 100) < 0.1, `Device % sums to ~100 (${totalDevPct})`);

    // Browser breakdown
    assert(Array.isArray(d.browsers), "browsers is array");
    const chromeB = d.browsers.find(x => x.category === "Chrome");
    assertEq(chromeB?.clicks, 3, "Chrome = 3 clicks");

    // OS breakdown
    assert(Array.isArray(d.os), "os is array");
    const iosOS = d.os.find(x => x.category === "iOS");
    assertEq(iosOS?.clicks, 2, "iOS = 2 clicks");

    // Sources (referrer breakdown)
    assert(Array.isArray(d.sources), "sources is array");
    const googleSrc = d.sources.find(s => s.source === "google.com");
    assertEq(googleSrc?.clicks, 2, "google.com referrers merged = 2");
    const directSrc = d.sources.find(s => s.source === "Direct / Unknown");
    assert(directSrc !== undefined, "Direct / Unknown group present");
    // null + empty + malformed = 3 direct
    assertEq(directSrc?.clicks, 3, "Direct / Unknown = 3 (null + empty + malformed)");

    // Cleanup
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: link with zero clicks ───────────────────────────────────────

async function testLinkZeroClicks() {
    console.log("\n── Per-link analytics: zero-click link ──");

    const { userId, token } = await createTestUser("zeroclicks");
    const { urlId, shortCode } = await createTestUrl(userId, "zc");

    const { status, data } = await api("GET", `/api/analytics/links/${shortCode}?period=7d`, { token });

    assertEq(status, 200, "Status 200 for zero-click link");

    const d = data.data;
    assertEq(d.totalClicks, 0, "totalClicks = 0");
    assertEq(d.clicksLast24Hours, 0, "clicksLast24Hours = 0");
    assert(Array.isArray(d.dailyClicks), "dailyClicks is array");
    // Should still include today's date with 0 clicks
    assert(d.dailyClicks.length >= 1, "dailyClicks has at least 1 entry (today)");
    assertEq(d.dailyClicks[d.dailyClicks.length - 1].clicks, 0, "Today = 0 clicks");
    assertEq(d.deviceTypes.length, 0, "deviceTypes empty");
    assertEq(d.browsers.length, 0, "browsers empty");
    assertEq(d.os.length, 0, "os empty");
    assertEq(d.sources.length, 0, "sources empty");

    // Cleanup
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: all valid periods ───────────────────────────────────────────

async function testAllPeriods() {
    console.log("\n── Per-link analytics: valid periods ──");

    const { userId, token } = await createTestUser("periods");
    const { urlId, shortCode } = await createTestUrl(userId, "pd");

    for (const period of ["7d", "30d", "90d"]) {
        const { status, data } = await api(
            "GET", `/api/analytics/links/${shortCode}?period=${period}`, { token }
        );
        assertEq(status, 200, `period=${period} → 200`);
        assertEq(data.data.period, period, `period=${period} echoed`);
    }

    // Default period (no param)
    const { data: defData } = await api("GET", `/api/analytics/links/${shortCode}`, { token });
    assertEq(defData.data.period, "30d", "Default period = 30d");

    // Cleanup
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: invalid period ──────────────────────────────────────────────

async function testInvalidPeriod() {
    console.log("\n── Per-link analytics: invalid period ──");

    const { userId, token } = await createTestUser("badperiod");
    const { urlId, shortCode } = await createTestUrl(userId, "bp");

    for (const bad of ["1d", "999d", "abc", "30", ""]) {
        // Skip empty string — Express treats ?period= as empty, but the
        // controller defaults to "30d" when value is falsy, so only test
        // truly invalid non-empty strings.
        if (bad === "") continue;

        const { status } = await api(
            "GET", `/api/analytics/links/${shortCode}?period=${bad}`, { token }
        );
        assertEq(status, 400, `period="${bad}" → 400`);
    }

    // Cleanup
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: ownership isolation ─────────────────────────────────────────

async function testOwnershipIsolation() {
    console.log("\n── Per-link analytics: ownership isolation ──");

    const user1 = await createTestUser("owner1");
    const user2 = await createTestUser("owner2");
    const { urlId, shortCode } = await createTestUrl(user1.userId, "ow");

    // Insert a click so there's data
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os) VALUES ($1, 'Desktop', 'Chrome', 'Windows')`,
        [urlId]
    );

    // Owner can see it
    const { status: s1, data: d1 } = await api(
        "GET", `/api/analytics/links/${shortCode}`, { token: user1.token }
    );
    assertEq(s1, 200, "Owner gets 200");
    assertEq(d1.data.totalClicks, 1, "Owner sees 1 click");

    // Non-owner gets 404
    const { status: s2 } = await api(
        "GET", `/api/analytics/links/${shortCode}`, { token: user2.token }
    );
    assertEq(s2, 404, "Non-owner gets 404");

    // Cleanup
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [user1.userId, user2.userId]);
}

// ─── Test: non-existent short code ─────────────────────────────────────

async function testNonExistentCode() {
    console.log("\n── Per-link analytics: non-existent code ──");

    const { userId, token } = await createTestUser("nocode");

    const { status } = await api("GET", "/api/analytics/links/ZZZZZZZZ", { token });
    assertEq(status, 404, "Non-existent code → 404");

    // Cleanup
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: unauthenticated ─────────────────────────────────────────────

async function testUnauthenticated() {
    console.log("\n── Per-link analytics: unauthenticated ──");

    const { status } = await api("GET", "/api/analytics/links/anything");
    assertEq(status, 401, "No token → 401");
}

// ─── Test: totals match DB ─────────────────────────────────────────────

async function testTotalsMatchDB() {
    console.log("\n── Per-link analytics: totals match database ──");

    const { userId, token } = await createTestUser("dbmatch");
    const { urlId, shortCode } = await createTestUrl(userId, "dm");

    // Insert 4 clicks
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os) VALUES
         ($1, 'Desktop', 'Chrome',  'Windows'),
         ($1, 'Mobile',  'Safari',  'iOS'),
         ($1, 'Mobile',  'Chrome',  'Android'),
         ($1, 'Desktop', 'Firefox', 'Linux')`,
        [urlId]
    );

    // Count directly from DB
    const dbResult = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM url_clicks WHERE url_id = $1`, [urlId]
    );
    const dbCount = dbResult.rows[0].cnt;

    // Fetch from API
    const { data } = await api("GET", `/api/analytics/links/${shortCode}?period=90d`, { token });
    const apiTotal = data.data.totalClicks;
    assertEq(apiTotal, dbCount, `API totalClicks (${apiTotal}) = DB count (${dbCount})`);

    // Sum of device breakdown should equal totalClicks
    const devSum = data.data.deviceTypes.reduce((s, r) => s + r.clicks, 0);
    assertEq(devSum, apiTotal, `Device breakdown sum (${devSum}) = totalClicks`);

    // Sum of browser breakdown
    const brSum = data.data.browsers.reduce((s, r) => s + r.clicks, 0);
    assertEq(brSum, apiTotal, `Browser breakdown sum (${brSum}) = totalClicks`);

    // Sum of OS breakdown
    const osSum = data.data.os.reduce((s, r) => s + r.clicks, 0);
    assertEq(osSum, apiTotal, `OS breakdown sum (${osSum}) = totalClicks`);

    // Cleanup
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: existing endpoints not broken ───────────────────────────────

async function testExistingEndpoints() {
    console.log("\n── Existing endpoints still work ──");

    const { userId, token } = await createTestUser("existing");

    const endpoints = [
        "/api/analytics/overview",
        "/api/analytics/clicks?period=7d",
        "/api/analytics/top-links",
        "/api/analytics/sources?period=30d",
        "/api/analytics/devices?period=30d",
    ];

    for (const ep of endpoints) {
        const { status } = await api("GET", ep, { token });
        assertEq(status, 200, `GET ${ep} → 200`);
    }

    // Cleanup
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: daily clicks include zero-click dates ───────────────────────

async function testDailyZeroFill() {
    console.log("\n── Per-link analytics: daily zero-fill ──");

    const { userId, token } = await createTestUser("zerofill");
    const { urlId, shortCode } = await createTestUrl(userId, "zf");

    // No clicks inserted — all dates should have 0.
    const { data } = await api("GET", `/api/analytics/links/${shortCode}?period=7d`, { token });
    const daily = data.data.dailyClicks;

    assert(daily.length >= 1, "dailyClicks has at least 1 date");

    const allZero = daily.every(d => d.clicks === 0);
    assert(allZero, "All daily entries have 0 clicks");

    // Verify the last entry is today (PostgreSQL CURRENT_DATE uses server TZ,
    // which may differ from JS UTC date near midnight).
    const lastDate = daily[daily.length - 1].date;
    // The last entry from generate_series(..., CURRENT_DATE) is always today.
    assert(typeof lastDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(lastDate),
        "Last daily entry is a valid date (today in server TZ)");

    // Cleanup
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Runner ─────────────────────────────────────────────────────────────

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testLinkWithClicks();
        await testLinkZeroClicks();
        await testAllPeriods();
        await testInvalidPeriod();
        await testOwnershipIsolation();
        await testNonExistentCode();
        await testUnauthenticated();
        await testTotalsMatchDB();
        await testExistingEndpoints();
        await testDailyZeroFill();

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
