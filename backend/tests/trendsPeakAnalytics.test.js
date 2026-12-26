/**
 * Performance Trends & Peak Click Activity — Integration Tests
 *
 * Covers:
 *  1. Auth & verification protection (401 / 403) + customer data isolation (404)
 *  2. Input validation (period, timezone, folderId, conflicting folder+shortCode)
 *  3. Empty history / zero clicks in both periods
 *  4. Zero previous clicks + positive current clicks ("new_activity")
 *  5. 7d, 30d, 90d date windows, aligned comparison, percentage increase & decrease
 *  6. All Links, Individual Link, Folder, and Uncategorized filtering
 *  7. Weekday (Monday-Sunday) & Hourly (0..23) counts + ties + busiest slots
 *  8. Reporting timezone boundary accuracy (America/New_York vs Asia/Tokyo vs UTC)
 *
 * Run standalone:  NODE_ENV=test node tests/trendsPeakAnalytics.test.js
 */

process.env.NODE_ENV = "test";
require("dotenv").config();

const app = require("../src/app");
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

function formatInTz(date, timeZone) {
    const dtf = new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23",
        weekday: "long",
    });
    const parts = Object.fromEntries(dtf.formatToParts(date).map((p) => [p.type, p.value]));
    return {
        date: `${parts.year}-${parts.month}-${parts.day}`,
        hour: Number(parts.hour),
        weekday: parts.weekday,
    };
}

(async () => {
    let server;
    const createdUserIds = [];

    try {
        server = await new Promise((resolve, reject) => {
            const s = app.listen(0, () => resolve(s));
            s.on("error", reject);
        });
        const { port } = server.address();
        const BASE = `http://localhost:${port}`;

        async function api(method, path, { token, body } = {}) {
            const headers = { "Content-Type": "application/json" };
            if (token) headers.Authorization = `Bearer ${token}`;

            const opts = { method, headers };
            if (body !== undefined) opts.body = JSON.stringify(body);

            const res = await fetch(`${BASE}${path}`, opts);
            const data = await res.json().catch(() => null);
            return { status: res.status, data };
        }

        console.log("\n── Performance Trends & Peak Click Activity Suite ──");

        const uidA = generateTestUid();
        const emailA = `trends_a_${Date.now()}@example.com`;
        const unverifiedA = createTestToken(uidA, emailA, { emailVerified: false });
        const tokenA = createTestToken(uidA, emailA, { name: "Trends User A", emailVerified: true });

        const uidB = generateTestUid();
        const emailB = `trends_b_${Date.now()}@example.com`;
        const tokenB = createTestToken(uidB, emailB, { name: "Trends User B", emailVerified: true });

        // 1. Auth & verification checks
        assertEq((await api("GET", "/api/analytics/trends")).status, 401, "Unauthenticated /trends -> 401");
        assertEq((await api("GET", "/api/analytics/peak-activity")).status, 401, "Unauthenticated /peak-activity -> 401");
        assertEq((await api("GET", "/api/analytics/trends", { token: unverifiedA })).status, 403, "Unverified /trends -> 403");
        assertEq((await api("GET", "/api/analytics/peak-activity", { token: unverifiedA })).status, 403, "Unverified /peak-activity -> 403");

        // Provision users
        const userAId = (await api("GET", "/api/users/me", { token: tokenA })).data?.data?.id;
        const userBId = (await api("GET", "/api/users/me", { token: tokenB })).data?.data?.id;
        if (userAId) createdUserIds.push(userAId);
        if (userBId) createdUserIds.push(userBId);
        assert(Boolean(userAId) && Boolean(userBId), "Test users provisioned");

        // 2. Empty click history checks across 7d / 30d / 90d
        for (const [p, expectedLen] of [["7d", 7], ["30d", 30], ["90d", 90]]) {
            const emptyTrends = await api("GET", `/api/analytics/trends?period=${p}&tz=UTC`, { token: tokenA });
            assertEq(emptyTrends.status, 200, `Empty /trends?period=${p} -> 200`);
            assertEq(emptyTrends.data?.data?.series?.length, expectedLen, `Empty /trends?period=${p} returns ${expectedLen} series points`);
            assertEq(emptyTrends.data?.data?.currentTotal, 0, `Empty ${p} currentTotal = 0`);
            assertEq(emptyTrends.data?.data?.previousTotal, 0, `Empty ${p} previousTotal = 0`);
            assertEq(emptyTrends.data?.data?.changeType, "no_change", `Empty ${p} changeType = no_change`);
            assertEq(emptyTrends.data?.data?.percentageChange, 0, `Empty ${p} percentageChange = 0`);

            const emptyPeak = await api("GET", `/api/analytics/peak-activity?period=${p}&tz=UTC`, { token: tokenA });
            assertEq(emptyPeak.status, 200, `Empty /peak-activity?period=${p} -> 200`);
            assertEq(emptyPeak.data?.data?.totalClicks, 0, `Empty ${p} peak totalClicks = 0`);
            assertEq(emptyPeak.data?.data?.byWeekday?.length, 7, `Empty ${p} returns all 7 weekdays`);
            assertEq(emptyPeak.data?.data?.byHour?.length, 24, `Empty ${p} returns all 24 hours`);
            assertEq(emptyPeak.data?.data?.busiestWeekday, null, `Empty ${p} busiestWeekday is null`);
            assertEq(emptyPeak.data?.data?.busiestHour, null, `Empty ${p} busiestHour is null`);
        }

        // Create folders & links for User A and User B
        const folder1 = (await api("POST", "/api/folders", { token: tokenA, body: { name: "Campaign Alpha" } })).data?.data;
        const folder2 = (await api("POST", "/api/folders", { token: tokenA, body: { name: "Social" } })).data?.data;

        const urlAlpha = (await api("POST", "/api/urls", { token: tokenA, body: { originalUrl: "https://example.com/alpha", folderId: folder1.id } })).data?.data;
        const urlSocial = (await api("POST", "/api/urls", { token: tokenA, body: { originalUrl: "https://example.com/social", folderId: folder2.id } })).data?.data;
        const urlUncat = (await api("POST", "/api/urls", { token: tokenA, body: { originalUrl: "https://example.com/uncat" } })).data?.data;
        const urlB = (await api("POST", "/api/urls", { token: tokenB, body: { originalUrl: "https://example.com/user-b" } })).data?.data;

        // 3. Validation & conflicting filter checks
        assertEq((await api("GET", "/api/analytics/trends?period=14d", { token: tokenA })).status, 400, "Invalid period -> 400");
        assertEq((await api("GET", "/api/analytics/trends?tz=Invalid/Zone", { token: tokenA })).status, 400, "Invalid timezone -> 400");
        assertEq(
            (await api("GET", `/api/analytics/trends?tz=${encodeURIComponent("UTC'; DROP TABLE users;--")}`, { token: tokenA })).status,
            400,
            "Injection-like timezone rejected -> 400"
        );
        assertEq((await api("GET", "/api/analytics/trends?folderId=abc", { token: tokenA })).status, 400, "Non-numeric folderId -> 400");
        assertEq((await api("GET", "/api/analytics/trends?folderId=9999999", { token: tokenA })).status, 404, "Missing folderId -> 404");
        assertEq(
            (await api("GET", `/api/analytics/trends?folderId=${folder1.id}&shortCode=${urlSocial.shortCode}`, { token: tokenA })).status,
            400,
            "Conflicting folderId + shortCode rejected -> 400"
        );
        assertEq(
            (await api("GET", `/api/analytics/peak-activity?folderId=uncategorized&shortCode=${urlAlpha.shortCode}`, { token: tokenA })).status,
            400,
            "Conflicting uncategorized + folder shortCode rejected -> 400"
        );

        // Cross-user isolation
        assertEq((await api("GET", `/api/analytics/trends?folderId=${folder1.id}`, { token: tokenB })).status, 404, "User B cannot filter User A folder trends -> 404");
        assertEq((await api("GET", `/api/analytics/peak-activity?shortCode=${urlAlpha.shortCode}`, { token: tokenB })).status, 404, "User B cannot filter User A link peak -> 404");

        // 4. Zero previous clicks + positive current clicks ("new_activity")
        // Seed 2 clicks today UTC for urlSocial
        await pool.query(
            `INSERT INTO url_clicks (url_id, clicked_at, device_type, browser, os, access_method)
             VALUES ($1, NOW() - INTERVAL '5 minutes', 'Desktop', 'Chrome', 'Windows', 'direct'),
                    ($1, NOW() - INTERVAL '2 minutes', 'Mobile', 'Safari', 'iOS', 'qr')`,
            [urlSocial.id]
        );
        const newActRes = await api("GET", `/api/analytics/trends?period=7d&shortCode=${urlSocial.shortCode}&tz=UTC`, { token: tokenA });
        assertEq(newActRes.data?.data?.currentTotal, 2, "New activity currentTotal = 2");
        assertEq(newActRes.data?.data?.previousTotal, 0, "New activity previousTotal = 0");
        assertEq(newActRes.data?.data?.changeType, "new_activity", "Zero previous + positive current returns changeType='new_activity'");
        assertEq(newActRes.data?.data?.percentageChange, null, "New activity percentageChange is null (not Infinity)");

        // 5. Previous-period math, weekday alignment, folder filtering & timezone boundary check
        // Construct boundary click at (todayUTC - 1 day) at 02:30 UTC:
        // In America/New_York (UTC-5), this falls on (todayUTC - 2 days) at 21:30 (9 PM)
        // In Asia/Tokyo (UTC+9), this falls on (todayUTC - 1 day) at 11:30 (11 AM)
        const nowDb = (await pool.query("SELECT (NOW() AT TIME ZONE 'UTC')::date AS today_utc")).rows[0].today_utc;
        const todayStr = new Date(nowDb).toISOString().slice(0, 10);
        const boundaryClick = new Date(`${todayStr}T02:30:00.000Z`);
        boundaryClick.setUTCDate(boundaryClick.getUTCDate() - 1);

        // Insert 3 clicks on urlAlpha in current 7d window (2 at boundaryClick, 1 at today noon UTC)
        // Insert 2 clicks on urlAlpha in previous 7d window (boundaryClick - 7 days)
        // Insert 4 clicks on urlAlpha in earlier 30d previous window (boundaryClick - 35 days)
        // Insert 6 clicks on urlAlpha in earlier 90d previous window (boundaryClick - 100 days)
        const prev7Click = new Date(boundaryClick.getTime() - 7 * 24 * 60 * 60 * 1000);
        const todayNoon = new Date(`${todayStr}T12:00:00.000Z`);
        const prev30Click = new Date(todayNoon.getTime() - 35 * 24 * 60 * 60 * 1000);
        const prev90Click = new Date(todayNoon.getTime() - 100 * 24 * 60 * 60 * 1000);

        for (const ts of [boundaryClick, boundaryClick, todayNoon]) {
            await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlAlpha.id, ts.toISOString()]);
        }
        for (let i = 0; i < 2; i++) {
            await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlAlpha.id, prev7Click.toISOString()]);
        }
        for (let i = 0; i < 4; i++) {
            await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlAlpha.id, prev30Click.toISOString()]);
        }
        for (let i = 0; i < 6; i++) {
            await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlAlpha.id, prev90Click.toISOString()]);
        }
        // Uncategorized: 1 click today, 4 clicks 8 days ago (decrease test: 1 vs 4 -> -75%)
        await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlUncat.id, todayNoon.toISOString()]);
        const uncatPrev = new Date(todayNoon.getTime() - 8 * 24 * 60 * 60 * 1000);
        for (let i = 0; i < 4; i++) {
            await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlUncat.id, uncatPrev.toISOString()]);
        }
        // User B click (must never affect User A)
        await pool.query("INSERT INTO url_clicks (url_id, clicked_at) VALUES ($1, $2)", [urlB.id, todayNoon.toISOString()]);

        // Verify 7d for folder1 (Campaign Alpha): current = 3, previous = 2 -> +50%
        const f1Trends7 = await api("GET", `/api/analytics/trends?period=7d&folderId=${folder1.id}&tz=UTC`, { token: tokenA });
        assertEq(f1Trends7.status, 200, "Folder1 7d trends -> 200");
        assertEq(f1Trends7.data?.data?.currentTotal, 3, "Folder1 7d currentTotal = 3");
        assertEq(f1Trends7.data?.data?.previousTotal, 2, "Folder1 7d previousTotal = 2");
        assertEq(f1Trends7.data?.data?.percentageChange, 50, "Folder1 7d percentageChange = 50");
        assertEq(f1Trends7.data?.data?.changeType, "increase", "Folder1 7d changeType = increase");

        // Verify 7d weekday alignment: currentDate and previousDate share the same weekday on every slot
        const allAlignedWeekdaysMatch = (f1Trends7.data?.data?.series || []).every((pt) => {
            const cWd = new Date(`${pt.currentDate}T12:00:00Z`).getUTCDay();
            const pWd = new Date(`${pt.previousDate}T12:00:00Z`).getUTCDay();
            return cWd === pWd;
        });
        assert(allAlignedWeekdaysMatch, "7d comparison aligns identical weekdays across currentDate and previousDate");

        // Verify 30d for folder1: current = 5 (3 + 2), previous = 4 -> +25%
        const f1Trends30 = await api("GET", `/api/analytics/trends?period=30d&folderId=${folder1.id}&tz=UTC`, { token: tokenA });
        assertEq(f1Trends30.data?.data?.currentTotal, 5, "Folder1 30d currentTotal = 5");
        assertEq(f1Trends30.data?.data?.previousTotal, 4, "Folder1 30d previousTotal = 4");
        assertEq(f1Trends30.data?.data?.percentageChange, 25, "Folder1 30d percentageChange = 25");

        // Verify 90d for folder1: current = 9 (5 + 4), previous = 6 -> +50%
        const f1Trends90 = await api("GET", `/api/analytics/trends?period=90d&folderId=${folder1.id}&tz=UTC`, { token: tokenA });
        assertEq(f1Trends90.data?.data?.currentTotal, 9, "Folder1 90d currentTotal = 9");
        assertEq(f1Trends90.data?.data?.previousTotal, 6, "Folder1 90d previousTotal = 6");
        assertEq(f1Trends90.data?.data?.percentageChange, 50, "Folder1 90d percentageChange = 50");

        // Verify negative decrease percentage on Uncategorized (1 vs 4 -> -75%)
        const uncatTrends7 = await api("GET", "/api/analytics/trends?period=7d&folderId=uncategorized&tz=UTC", { token: tokenA });
        assertEq(uncatTrends7.data?.data?.currentTotal, 1, "Uncategorized 7d currentTotal = 1");
        assertEq(uncatTrends7.data?.data?.previousTotal, 4, "Uncategorized 7d previousTotal = 4");
        assertEq(uncatTrends7.data?.data?.percentageChange, -75, "Uncategorized 7d percentageChange = -75");
        assertEq(uncatTrends7.data?.data?.changeType, "decrease", "Uncategorized 7d changeType = decrease");

        // Verify All Links aggregates across all folders for User A (7d: folder1 3 + social 2 + uncat 1 = 6; prev: 2 + 0 + 4 = 6)
        const allTrends7 = await api("GET", "/api/analytics/trends?period=7d&folderId=all&tz=UTC", { token: tokenA });
        assertEq(allTrends7.data?.data?.currentTotal, 6, "All Links 7d currentTotal = 6 (excludes User B)");
        assertEq(allTrends7.data?.data?.previousTotal, 6, "All Links 7d previousTotal = 6");
        assertEq(allTrends7.data?.data?.percentageChange, 0, "All Links 7d percentageChange = 0");
        assertEq(allTrends7.data?.data?.changeType, "no_change", "Equal non-zero totals produce changeType='no_change'");

        // 6. Verify Peak Click Activity weekday & hour + timezone boundaries
        const nyExpected = formatInTz(boundaryClick, "America/New_York");
        const tokyoExpected = formatInTz(boundaryClick, "Asia/Tokyo");

        const peakNY = await api(
            "GET",
            `/api/analytics/peak-activity?period=7d&shortCode=${urlAlpha.shortCode}&tz=America/New_York`,
            { token: tokenA }
        );
        const peakTokyo = await api(
            "GET",
            `/api/analytics/peak-activity?period=7d&shortCode=${urlAlpha.shortCode}&tz=Asia/Tokyo`,
            { token: tokenA }
        );

        assertEq(peakNY.status, 200, "Peak activity America/New_York -> 200");
        assertEq(peakTokyo.status, 200, "Peak activity Asia/Tokyo -> 200");
        assertEq(peakNY.data?.data?.totalClicks, 3, "Peak activity scoped to link returns exact 3 clicks");
        assertEq(peakNY.data?.data?.busiestWeekday?.label, nyExpected.weekday, `Busiest weekday in America/New_York is ${nyExpected.weekday} (2 clicks)`);
        assertEq(peakNY.data?.data?.busiestWeekday?.clicks, 2, "Busiest weekday count = 2");
        assertEq(peakNY.data?.data?.byHour?.[nyExpected.hour]?.clicks, 2, `Hour ${nyExpected.hour} in America/New_York has 2 clicks`);
        assertEq(peakTokyo.data?.data?.busiestWeekday?.label, tokyoExpected.weekday, `Busiest weekday in Asia/Tokyo shifts to ${tokyoExpected.weekday}`);
        assertEq(peakTokyo.data?.data?.byHour?.[tokyoExpected.hour]?.clicks, 2, `Hour ${tokyoExpected.hour} in Asia/Tokyo shifts to hour ${tokyoExpected.hour} with 2 clicks`);

        // Verify trends date bucketing also shifts cleanly with timezone
        const trendsNY = await api(
            "GET",
            `/api/analytics/trends?period=7d&shortCode=${urlAlpha.shortCode}&tz=America/New_York`,
            { token: tokenA }
        );
        const trendsTokyo = await api(
            "GET",
            `/api/analytics/trends?period=7d&shortCode=${urlAlpha.shortCode}&tz=Asia/Tokyo`,
            { token: tokenA }
        );
        const nySlot = trendsNY.data?.data?.series?.find((s) => s.currentDate === nyExpected.date);
        const tokyoSlot = trendsTokyo.data?.data?.series?.find((s) => s.currentDate === tokyoExpected.date);
        assertEq(nySlot?.currentClicks, 2, `Trends America/New_York puts 2 clicks on ${nyExpected.date}`);
        assertEq(tokyoSlot?.currentClicks, 2, `Trends Asia/Tokyo puts 2 clicks on ${tokyoExpected.date}`);

        // Verify device & sources endpoints honor folderId & shortCode filters cleanly
        const devFiltered = await api("GET", `/api/analytics/devices?period=7d&folderId=${folder2.id}`, { token: tokenA });
        assertEq(devFiltered.status, 200, "Filtered /devices -> 200");
        const devTotal = (devFiltered.data?.data?.deviceTypes || []).reduce((s, d) => s + d.clicks, 0);
        assertEq(devTotal, 2, "Filtered /devices for Social folder totals 2 clicks");
    } finally {
        try {
            if (createdUserIds.length > 0) {
                await pool.query(
                    "DELETE FROM url_clicks WHERE url_id IN (SELECT id FROM urls WHERE user_id = ANY($1::bigint[]))",
                    [createdUserIds]
                );
                await pool.query("DELETE FROM urls WHERE user_id = ANY($1::bigint[])", [createdUserIds]);
                await pool.query("DELETE FROM folders WHERE user_id = ANY($1::bigint[])", [createdUserIds]);
                await pool.query("DELETE FROM activity_logs WHERE actor_user_id = ANY($1::bigint[])", [createdUserIds]);
                await pool.query("DELETE FROM users WHERE id = ANY($1::bigint[])", [createdUserIds]);
            }
        } catch (cleanupErr) {
            console.error("CLEANUP ERROR:", cleanupErr);
        }
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await pool.end();
    }

    console.log(`\n══════════════════════════════════`);
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log(`══════════════════════════════════\n`);

    process.exit(failed > 0 ? 1 : 0);
})();
