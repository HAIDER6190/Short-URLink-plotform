/**
 * Country Analytics — Unit & Integration Tests
 *
 * Covers:
 *  1. resolveCountryFromIp / resolveCountryFromRequest (public IPs, IPv6-mapped, loopback, proxy headers)
 *  2. Privacy guarantee: redirects record country without storing visitor IP columns
 *  3. GET /api/analytics/countries (periods, folder/shortCode filtering, conflicts, Top 10 + Other rollup)
 *  4. User isolation & unauthenticated access
 *
 * Run: node tests/countryAnalytics.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
const {
    resolveCountryFromIp,
    resolveCountryFromRequest,
    normalizeCountryCode,
    normalizeIp,
} = require("../src/utils/resolveCountry");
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
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

async function testResolveCountryUnit() {
    console.log("\n── resolveCountry unit checks ──");

    assertEq(resolveCountryFromIp("8.8.8.8"), "US", "Public IPv4 8.8.8.8 resolves to US");
    assertEq(resolveCountryFromIp("::ffff:8.8.8.8"), "US", "IPv4-mapped IPv6 ::ffff:8.8.8.8 resolves to US");
    assertEq(resolveCountryFromIp("8.8.8.8:54321"), "US", "IPv4 with port resolves to US");
    assertEq(normalizeIp("[::1]:8080"), "::1", "Bracketed IPv6 port is stripped");

    assertEq(resolveCountryFromIp("127.0.0.1"), "Unknown", "Loopback IPv4 returns Unknown");
    assertEq(resolveCountryFromIp("::1"), "Unknown", "Loopback IPv6 returns Unknown");
    assertEq(resolveCountryFromIp("192.168.1.42"), "Unknown", "Private IP returns Unknown");
    assertEq(resolveCountryFromIp(""), "Unknown", "Empty IP returns Unknown");
    assertEq(resolveCountryFromIp(null), "Unknown", "Null IP returns Unknown");
    assertEq(resolveCountryFromIp("not-an-ip"), "Unknown", "Malformed IP returns Unknown");

    assertEq(normalizeCountryCode("et"), "ET", "Lowercase country code normalized to uppercase");
    assertEq(normalizeCountryCode("XX"), null, "Cloudflare XX sentinel rejected");
    assertEq(normalizeCountryCode("T1"), null, "Tor T1 sentinel rejected");
    assertEq(normalizeCountryCode("USA"), null, "3-letter code rejected");

    const prevTrustProxy = process.env.TRUST_PROXY;
    try {
        delete process.env.TRUST_PROXY;
        const spoofedReq = {
            ip: "127.0.0.1",
            get: (h) => (h === "cf-ipcountry" ? "DE" : undefined),
        };
        assertEq(
            resolveCountryFromRequest(spoofedReq),
            "Unknown",
            "Proxy country headers ignored when TRUST_PROXY is unset"
        );

        process.env.TRUST_PROXY = "1";
        assertEq(
            resolveCountryFromRequest(spoofedReq),
            "DE",
            "Trusted cf-ipcountry header honored when TRUST_PROXY is enabled"
        );

        const vercelReq = {
            ip: "127.0.0.1",
            get: (h) => (h === "x-vercel-ip-country" ? "ET" : undefined),
        };
        assertEq(
            resolveCountryFromRequest(vercelReq),
            "ET",
            "Trusted x-vercel-ip-country header honored when TRUST_PROXY is enabled"
        );
    } finally {
        if (prevTrustProxy === undefined) {
            delete process.env.TRUST_PROXY;
        } else {
            process.env.TRUST_PROXY = prevTrustProxy;
        }
    }
}

async function testRedirectRecordsCountryWithoutIp() {
    console.log("\n── Redirect country capture & zero-IP storage ──");

    const uid = generateTestUid();
    const email = `country_redirect_${Date.now()}@example.com`;
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
        ["Country Redirect User", email, uid, "email"]
    );
    const userId = userRes.rows[0].id;
    const code = `ctry${Date.now().toString(36)}`;
    const urlRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
        [userId, code, "https://example.com/country-test"]
    );
    const urlId = urlRes.rows[0].id;

    try {
        const redirectRes = await fetch(`${BASE}/${code}`, {
            method: "GET",
            redirect: "manual",
        });
        assert(redirectRes.status === 302, `Redirect succeeded (got ${redirectRes.status})`);

        await new Promise((r) => setTimeout(r, 250));

        const clickRes = await pool.query(
            `SELECT * FROM url_clicks WHERE url_id = $1 ORDER BY id DESC LIMIT 1`,
            [urlId]
        );
        const row = clickRes.rows[0];
        assert(Boolean(row), "Click row created on redirect");
        assertEq(row.country, "Unknown", "Local loopback redirect records Unknown country");
        assert(!("ip" in row) && !("ip_address" in row), "No IP columns exist in url_clicks row");
    } finally {
        await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
        await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
}

async function testCountryAnalyticsEndpoint() {
    console.log("\n── GET /api/analytics/countries scoping, Top 10 + Other, and isolation ──");

    const ts = Date.now();
    const uidA = generateTestUid();
    const uidB = generateTestUid();
    const emailA = `country_a_${ts}@example.com`;
    const emailB = `country_b_${ts}@example.com`;

    const [uA, uB] = await Promise.all([
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
            ["User A", emailA, uidA, "email"]
        ),
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider) VALUES ($1, $2, $3, $4) RETURNING id`,
            ["User B", emailB, uidB, "email"]
        ),
    ]);
    const userA = uA.rows[0].id;
    const userB = uB.rows[0].id;
    const tokenA = createTestToken(uidA, emailA);
    const tokenB = createTestToken(uidB, emailB);

    const folderRes = await pool.query(
        `INSERT INTO folders (user_id, name) VALUES ($1, $2) RETURNING id`,
        [userA, "Campaigns"]
    );
    const folderId = folderRes.rows[0].id;

    const codeInFolder = `cf${ts.toString(36)}`;
    const codeUncat = `cu${ts.toString(36)}`;

    const [link1, link2] = await Promise.all([
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url, folder_id) VALUES ($1, $2, $3, $4) RETURNING id`,
            [userA, codeInFolder, "https://example.com/in-folder", folderId]
        ),
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url, folder_id) VALUES ($1, $2, $3, NULL) RETURNING id`,
            [userA, codeUncat, "https://example.com/uncat"]
        ),
    ]);
    const urlFolderId = link1.rows[0].id;
    const urlUncatId = link2.rows[0].id;

    try {
        // 12 distinct countries on link 1 to test Top 10 + Other rollup
        const seeded = [
            ["US", 5],
            ["ET", 4],
            ["DE", 3],
            ["GB", 2],
            ["FR", 2],
            ["CA", 2],
            ["JP", 2],
            ["BR", 2],
            ["IN", 2],
            ["AU", 2],
            ["KE", 1], // 11th -> rolled into Other
            ["NG", 1], // 12th -> rolled into Other
        ];
        for (const [country, count] of seeded) {
            for (let i = 0; i < count; i++) {
                await pool.query(
                    `INSERT INTO url_clicks (url_id, country, clicked_at) VALUES ($1, $2, NOW())`,
                    [urlFolderId, country]
                );
            }
        }

        // Old click outside 7d window (20 days ago) in KE, and an uncategorized Unknown click today
        await pool.query(
            `INSERT INTO url_clicks (url_id, country, clicked_at) VALUES ($1, $2, NOW() - INTERVAL '20 days')`,
            [urlFolderId, "ES"]
        );
        await pool.query(
            `INSERT INTO url_clicks (url_id, country, clicked_at) VALUES ($1, $2, NOW())`,
            [urlUncatId, "Unknown"]
        );

        // 1. Unauthenticated -> 401
        const unauth = await api("GET", "/api/analytics/countries");
        assertEq(unauth.status, 401, "Unauthenticated request returns 401");

        // 2. Invalid period -> 400
        const badPeriod = await api("GET", "/api/analytics/countries?period=365d", { token: tokenA });
        assertEq(badPeriod.status, 400, "Unsupported period returns 400");

        // 3. 30d overall returns Top 10 + Other = 11 items (28 clicks on link1 + 1 Unknown on link2 + 1 ES = 30 total)
        const res30 = await api("GET", "/api/analytics/countries?period=30d&tz=UTC", { token: tokenA });
        assertEq(res30.status, 200, "GET /api/analytics/countries?period=30d returns 200");
        const countries30 = res30.data?.data?.countries || [];
        assertEq(countries30.length, 11, "Caps at Top 10 countries + Other (11 items)");
        assertEq(countries30[0].countryCode, "US", "Highest country is US");
        assertEq(countries30[0].category, "United States", "US maps to United States");
        assertEq(countries30[0].clicks, 5, "US click count is 5");
        assertEq(countries30[1].countryCode, "ET", "Second country is ET");
        assertEq(countries30[1].category, "Ethiopia", "ET maps to Ethiopia");
        const otherItem = countries30[countries30.length - 1];
        assertEq(otherItem.countryCode, "OTHER", "Tail bucket has countryCode OTHER");
        assertEq(otherItem.category, "Other", "Tail bucket label is Other");
        assertEq(otherItem.clicks, 4, "Other sums remaining 4 clicks (KE 1 + NG 1 + ES 1 + Unknown 1)");

        // 4. 7d window excludes 20-day-old ES click (total 29 clicks -> Other should have 3)
        const res7 = await api("GET", "/api/analytics/countries?period=7d&tz=UTC", { token: tokenA });
        assertEq(res7.status, 200, "GET /api/analytics/countries?period=7d returns 200");
        const other7 = res7.data.data.countries[res7.data.data.countries.length - 1];
        assertEq(other7.clicks, 3, "7d window excludes 20-day-old ES click");

        // 5. Folder filter ("uncategorized") isolates only the Unknown click
        const resUncat = await api(
            "GET",
            "/api/analytics/countries?period=30d&folderId=uncategorized&tz=UTC",
            { token: tokenA }
        );
        assertEq(resUncat.status, 200, "folderId=uncategorized returns 200");
        assertEq(resUncat.data.data.countries.length, 1, "Uncategorized has 1 country bucket");
        assertEq(resUncat.data.data.countries[0].countryCode, "UNKNOWN", "Uncategorized click has countryCode UNKNOWN");
        assertEq(resUncat.data.data.countries[0].category, "Unknown", "Uncategorized click displays Unknown");
        assertEq(resUncat.data.data.countries[0].percentage, 100, "Single category has 100%");

        // 6. Conflicting folderId + shortCode -> 400
        const conflict = await api(
            "GET",
            `/api/analytics/countries?folderId=${folderId}&shortCode=${codeUncat}`,
            { token: tokenA }
        );
        assertEq(conflict.status, 400, "Conflicting folderId and shortCode returns 400");

        // 7. Strict user isolation
        const resB = await api("GET", "/api/analytics/countries?period=30d", { token: tokenB });
        assertEq(resB.status, 200, "User B request returns 200");
        assertEq(resB.data.data.countries.length, 0, "User B sees no country analytics from User A");

        const crossUserLink = await api(
            "GET",
            `/api/analytics/countries?shortCode=${codeInFolder}`,
            { token: tokenB }
        );
        assertEq(crossUserLink.status, 404, "User B cannot filter by User A shortCode");
    } finally {
        await pool.query("DELETE FROM url_clicks WHERE url_id IN ($1, $2)", [urlFolderId, urlUncatId]);
        await pool.query("DELETE FROM urls WHERE id IN ($1, $2)", [urlFolderId, urlUncatId]);
        await pool.query("DELETE FROM folders WHERE id = $1", [folderId]);
        await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [userA, userB]);
    }
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testResolveCountryUnit();
        await testRedirectRecordsCountryWithoutIp();
        await testCountryAnalyticsEndpoint();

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
