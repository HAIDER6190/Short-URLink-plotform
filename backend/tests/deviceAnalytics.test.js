/**
 * Device Analytics — Integration Tests
 *
 * Covers:
 *  1. parseUserAgent classification (mobile, desktop, tablet, unknown, malformed)
 *  2. All supported time periods + invalid periods
 *  3. User isolation (user A cannot see user B's analytics)
 *  4. Raw user-agent strings are NOT persisted in url_clicks
 *  5. Existing click tracking and redirects continue working
 *
 * Run:  node tests/deviceAnalytics.test.js
 */

const { startTestServer } = require("./helpers/testServer");

const pool = require("../src/config/db");
const parseUserAgent = require("../src/utils/parseUserAgent");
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

function createToken(firebaseUid, email) {
    return createTestToken(firebaseUid, email);
}

// ─── Test Suite ─────────────────────────────────────────────────────────

async function testParseUserAgent() {
    console.log("\n── parseUserAgent classification ──");

    // Desktop browsers
    const chrome = parseUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    assertEq(chrome.deviceType, "Desktop", "Chrome on Windows → Desktop");
    assertEq(chrome.browser, "Chrome", "Chrome on Windows → Chrome");
    assertEq(chrome.os, "Windows", "Chrome on Windows → Windows");

    const safari = parseUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
    );
    assertEq(safari.deviceType, "Desktop", "Safari on macOS → Desktop");
    assertEq(safari.browser, "Safari", "Safari on macOS → Safari");
    assertEq(safari.os, "macOS", "Safari on macOS → macOS");

    const firefox = parseUserAgent(
        "Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0"
    );
    assertEq(firefox.deviceType, "Desktop", "Firefox on Linux → Desktop");
    assertEq(firefox.browser, "Firefox", "Firefox on Linux → Firefox");
    assertEq(firefox.os, "Linux", "Firefox on Linux → Linux");

    const edge = parseUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0"
    );
    assertEq(edge.browser, "Edge", "Edge detected before Chrome");

    // Mobile
    const iphone = parseUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    );
    assertEq(iphone.deviceType, "Mobile", "iPhone → Mobile");
    assertEq(iphone.os, "iOS", "iPhone → iOS");

    const android = parseUserAgent(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
    );
    assertEq(android.deviceType, "Mobile", "Android phone → Mobile");
    assertEq(android.os, "Android", "Android phone → Android");

    // Tablet
    const ipad = parseUserAgent(
        "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
    );
    assertEq(ipad.deviceType, "Tablet", "iPad → Tablet");

    const androidTablet = parseUserAgent(
        "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    );
    assertEq(androidTablet.deviceType, "Tablet", "Android tablet (no Mobile token) → Tablet");

    // Unknown / malformed
    const empty = parseUserAgent("");
    assertEq(empty.deviceType, "Unknown", "Empty string → Unknown");

    const nullUA = parseUserAgent(null);
    assertEq(nullUA.deviceType, "Unknown", "null → Unknown");

    const undefinedUA = parseUserAgent(undefined);
    assertEq(undefinedUA.deviceType, "Unknown", "undefined → Unknown");

    const numberUA = parseUserAgent(12345);
    assertEq(numberUA.deviceType, "Unknown", "Number → Unknown");

    const garbage = parseUserAgent("kjashdkjashd random gibberish 12345 !@#");
    assertEq(garbage.deviceType, "Unknown", "Garbage string → Unknown");
    assertEq(garbage.browser, "Unknown", "Garbage string → Unknown browser");
    assertEq(garbage.os, "Unknown", "Garbage string → Unknown OS");

    const postman = parseUserAgent("PostmanRuntime/7.53.0");
    assertEq(postman.deviceType, "Unknown", "PostmanRuntime → Unknown device");
}

async function testPeriodsAndEndpoint() {
    console.log("\n── Device analytics endpoint & periods ──");

    // Create a test user directly in the database.
    const email = `test_device_${Date.now()}@example.com`;
    const firebaseUid = generateTestUid();
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["Device Test User", email, firebaseUid, "email"]
    );
    const userId = userRes.rows[0].id;
    const token = createToken(firebaseUid, email);

    // Create a URL for the user.
    const urlRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id, short_code`,
        [userId, `dt${Date.now().toString(36)}`, "https://example.com"]
    );
    const urlId = urlRes.rows[0].id;

    // Insert some clicks with known device categories.
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os) VALUES
         ($1, 'Desktop', 'Chrome', 'Windows'),
         ($1, 'Desktop', 'Chrome', 'Windows'),
         ($1, 'Mobile', 'Safari', 'iOS'),
         ($1, 'Tablet', 'Safari', 'iOS'),
         ($1, 'Unknown', 'Unknown', 'Unknown')`,
        [urlId]
    );

    // Test valid periods.
    for (const period of ["7d", "30d", "90d"]) {
        const { status, data } = await api("GET", `/api/analytics/devices?period=${period}`, { token });
        assertEq(status, 200, `GET /api/analytics/devices?period=${period} → 200`);
        assert(data.success === true, `period=${period} returns success=true`);
        assertEq(data.data.period, period, `period=${period} echoed in response`);
        assert(Array.isArray(data.data.deviceTypes), `period=${period} has deviceTypes array`);
        assert(Array.isArray(data.data.browsers), `period=${period} has browsers array`);
        assert(Array.isArray(data.data.os), `period=${period} has os array`);
    }

    // Test default period (should be 30d).
    const { status: defStatus, data: defData } = await api("GET", "/api/analytics/devices", { token });
    assertEq(defStatus, 200, "Default period → 200");
    assertEq(defData.data.period, "30d", "Default period is 30d");

    // Verify percentages add up and are present.
    const totalPct = defData.data.deviceTypes.reduce((sum, r) => sum + r.percentage, 0);
    assert(Math.abs(totalPct - 100) < 0.1, `Device percentages sum to ~100 (got ${totalPct})`);

    // Verify correct device distribution.
    const desktop = defData.data.deviceTypes.find((d) => d.category === "Desktop");
    const mobile = defData.data.deviceTypes.find((d) => d.category === "Mobile");
    assertEq(desktop?.clicks, 2, "Desktop has 2 clicks");
    assertEq(mobile?.clicks, 1, "Mobile has 1 click");

    // Test invalid period.
    const { status: badStatus, data: badData } = await api("GET", "/api/analytics/devices?period=999d", { token });
    assertEq(badStatus, 400, "Invalid period → 400");
    assert(badData.error && badData.error.includes("Invalid period"), "Error message mentions invalid period");

    // Test unauthenticated.
    const { status: noAuthStatus } = await api("GET", "/api/analytics/devices?period=30d");
    assertEq(noAuthStatus, 401, "No auth token → 401");

    // Cleanup.
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

async function testUserIsolation() {
    console.log("\n── User isolation ──");

    // Create two users.
    const email1 = `iso_user1_${Date.now()}@example.com`;
    const email2 = `iso_user2_${Date.now()}@example.com`;
    const uid1 = generateTestUid();
    const uid2 = generateTestUid();

    const u1 = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["User One", email1, uid1, "email"]
    );
    const u2 = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["User Two", email2, uid2, "email"]
    );
    const userId1 = u1.rows[0].id;
    const userId2 = u2.rows[0].id;
    const token1 = createToken(uid1, email1);
    const token2 = createToken(uid2, email2);

    // Create a URL and clicks for user1 only.
    const urlRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
        [userId1, `is${Date.now().toString(36)}`, "https://example.com/iso"]
    );
    const urlId = urlRes.rows[0].id;

    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os)
         VALUES ($1, 'Desktop', 'Chrome', 'Windows'), ($1, 'Mobile', 'Safari', 'iOS')`,
        [urlId]
    );

    // User1 should see 2 clicks.
    const { data: d1 } = await api("GET", "/api/analytics/devices?period=30d", { token: token1 });
    const totalClicksU1 = d1.data.deviceTypes.reduce((sum, r) => sum + r.clicks, 0);
    assertEq(totalClicksU1, 2, "User1 sees 2 clicks");

    // User2 should see 0 clicks (no URLs, no data).
    const { data: d2 } = await api("GET", "/api/analytics/devices?period=30d", { token: token2 });
    const totalClicksU2 = d2.data.deviceTypes.reduce((sum, r) => sum + r.clicks, 0);
    assertEq(totalClicksU2, 0, "User2 sees 0 clicks (isolation)");

    // Cleanup.
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [userId1, userId2]);
}

async function testNoRawUAStored() {
    console.log("\n── Raw user-agent NOT persisted ──");

    // Verify the user_agent column no longer exists.
    const { rows } = await pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_name = 'url_clicks' AND column_name = 'user_agent'`
    );
    assertEq(rows.length, 0, "user_agent column does not exist in url_clicks");

    // Verify that a click recorded through the service does not store raw UA.
    const email = `noua_${Date.now()}@example.com`;
    const noUaUid = generateTestUid();
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["NoUA User", email, noUaUid, "email"]
    );
    const userId = userRes.rows[0].id;

    const urlRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id, short_code`,
        [userId, `nu${Date.now().toString(36)}`, "https://example.com/noua"]
    );
    const urlId = urlRes.rows[0].id;
    const shortCode = urlRes.rows[0].short_code;

    // Hit the redirect endpoint with a known user-agent.
    const chromeUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    const redirectRes = await fetch(`${BASE}/${shortCode}`, {
        method: "GET",
        headers: { "User-Agent": chromeUA },
        redirect: "manual",
    });
    assert(
        redirectRes.status === 302 || redirectRes.status === 301,
        `Redirect works (status ${redirectRes.status})`
    );

    // Click recording is fire-and-forget — give it a moment to flush.
    await new Promise((r) => setTimeout(r, 250));

    // Check what was stored.
    const clickRes = await pool.query(
        `SELECT * FROM url_clicks WHERE url_id = $1 ORDER BY id DESC LIMIT 1`,
        [urlId]
    );
    const click = clickRes.rows[0];
    assert(click !== undefined, "Click was recorded");
    assertEq(click.device_type, "Desktop", "Classified as Desktop");
    assertEq(click.browser, "Chrome", "Classified as Chrome");
    assertEq(click.os, "Windows", "Classified as Windows");
    assert(!("user_agent" in click), "No user_agent field in stored row");

    // Cleanup.
    await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

async function testExistingEndpointsNotBroken() {
    console.log("\n── Existing analytics endpoints still work ──");

    const email = `existing_${Date.now()}@example.com`;
    const existUid = generateTestUid();
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["Existing User", email, existUid, "email"]
    );
    const userId = userRes.rows[0].id;
    const token = createToken(existUid, email);

    const { status: s1 } = await api("GET", "/api/analytics/overview", { token });
    assertEq(s1, 200, "GET /api/analytics/overview → 200");

    const { status: s2 } = await api("GET", "/api/analytics/clicks?period=7d", { token });
    assertEq(s2, 200, "GET /api/analytics/clicks?period=7d → 200");

    const { status: s3 } = await api("GET", "/api/analytics/top-links", { token });
    assertEq(s3, 200, "GET /api/analytics/top-links → 200");

    const { status: s4 } = await api("GET", "/api/analytics/sources?period=30d", { token });
    assertEq(s4, 200, "GET /api/analytics/sources?period=30d → 200");

    // Cleanup.
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Runner ─────────────────────────────────────────────────────────────

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testParseUserAgent();
        await testPeriodsAndEndpoint();
        await testUserIsolation();
        await testNoRawUAStored();
        await testExistingEndpointsNotBroken();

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
