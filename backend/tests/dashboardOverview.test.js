/**
 * Dashboard Overview & Link Creation Trends — Integration Tests
 *
 * Covers:
 *  1. Auth & verification protection (401 / 403)
 *  2. Period & timezone query validation (400)
 *  3. Empty history / zero links created
 *  4. Zero previous period + positive current links ("new_activity", percentageChange: null)
 *  5. Exact percentage increase, decrease, and no_change math across 7d, 30d, 90d
 *  6. Preserves existing overview fields alongside linkCreationTrend
 *  7. Cross-user isolation
 */

const { startTestServer } = require("./helpers/testServer");

const crypto = require("crypto");
const pool = require("../src/config/db");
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

async function api(method, path, { token } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${BASE}${path}`, { method, headers });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

async function insertUrlAtOffsetDays(userId, daysAgo, { active = true } = {}) {
    const code = `do${crypto.randomBytes(3).toString("hex")}`;
    const { rows } = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url, is_active, created_at)
         VALUES ($1, $2, $3, $4, DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' - ($5::int * INTERVAL '1 day') + INTERVAL '12 hours')
         RETURNING id`,
        [userId, code, "https://example.com", active, daysAgo]
    );
    return { id: rows[0].id, code };
}

async function insertClickMinutesAgo(urlId, minutesAgo) {
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os, access_method, clicked_at)
         VALUES ($1, 'Desktop', 'Chrome', 'Windows', 'direct', NOW() - ($2::numeric * INTERVAL '1 minute'))`,
        [urlId, minutesAgo]
    );
}

async function insertClickOffsetDays(urlId, daysAgo) {
    await pool.query(
        `INSERT INTO url_clicks (url_id, device_type, browser, os, access_method, clicked_at)
         VALUES ($1, 'Desktop', 'Chrome', 'Windows', 'direct', DATE_TRUNC('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' - ($2::int * INTERVAL '1 day') + INTERVAL '12 hours')`,
        [urlId, daysAgo]
    );
}

(async () => {
    let testServer = null;
    let crashed = false;
    const createdUserIds = [];

    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        console.log("\n── Dashboard Overview & Link Creation Trends Suite ──");

        // 1. Auth checks
        const unauth = await api("GET", "/api/analytics/overview");
        assertEq(unauth.status, 401, "Unauthenticated /overview → 401");

        const unverifiedUid = generateTestUid();
        const unverifiedEmail = `overview_unv_${Date.now()}@example.com`;
        const unvToken = createTestToken(unverifiedUid, unverifiedEmail, {
            name: "Unverified",
            emailVerified: false,
        });
        const unvRes = await pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
             VALUES ($1, $2, $3, $4, FALSE) RETURNING id`,
            ["Unverified", unverifiedEmail, unverifiedUid, "email"]
        );
        createdUserIds.push(unvRes.rows[0].id);

        const unvOverview = await api("GET", "/api/analytics/overview", { token: unvToken });
        assertEq(unvOverview.status, 403, "Unverified user /overview → 403");

        // Provision User A & User B
        const uidA = generateTestUid();
        const emailA = `overview_a_${Date.now()}@example.com`;
        const tokenA = createTestToken(uidA, emailA, { name: "User A", emailVerified: true });
        const resA = await pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
             VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
            ["User A", emailA, uidA, "email"]
        );
        const userA = resA.rows[0].id;
        createdUserIds.push(userA);

        const uidB = generateTestUid();
        const emailB = `overview_b_${Date.now()}@example.com`;
        const tokenB = createTestToken(uidB, emailB, { name: "User B", emailVerified: true });
        const resB = await pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
             VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
            ["User B", emailB, uidB, "email"]
        );
        const userB = resB.rows[0].id;
        createdUserIds.push(userB);

        // 2. Invalid period / timezone checks
        const badPeriod = await api("GET", "/api/analytics/overview?period=1d", { token: tokenA });
        assertEq(badPeriod.status, 400, "Invalid period → 400");

        const badTz = await api("GET", "/api/analytics/overview?period=30d&tz=Invalid/Zone", { token: tokenA });
        assertEq(badTz.status, 400, "Invalid timezone → 400");

        // 3. Empty account check
        const emptyRes = await api("GET", "/api/analytics/overview?period=30d&tz=UTC", { token: tokenA });
        assertEq(emptyRes.status, 200, "Empty account /overview → 200");
        assertEq(emptyRes.data.data.totalLinks, 0, "Empty totalLinks = 0");
        assertEq(emptyRes.data.data.activeLinks, 0, "Empty activeLinks = 0");
        assertEq(emptyRes.data.data.linkCreationTrend.currentTotal, 0, "Empty currentTotal = 0");
        assertEq(emptyRes.data.data.linkCreationTrend.previousTotal, 0, "Empty previousTotal = 0");
        assertEq(emptyRes.data.data.linkCreationTrend.percentageChange, 0, "Empty percentageChange = 0");
        assertEq(emptyRes.data.data.linkCreationTrend.changeType, "no_change", "Empty changeType = no_change");
        assertEq(emptyRes.data.data.linkCreationTrend.series.length, 30, "30d series has 30 points");
        assertEq(emptyRes.data.data.recentClickTrend.currentTotal, 0, "Empty recentClickTrend currentTotal = 0");
        assertEq(emptyRes.data.data.recentClickTrend.previousTotal, 0, "Empty recentClickTrend previousTotal = 0");
        assertEq(emptyRes.data.data.recentClickTrend.percentageChange, 0, "Empty recentClickTrend pct = 0");
        assertEq(emptyRes.data.data.recentClickTrend.changeType, "no_change", "Empty recentClickTrend changeType = no_change");
        assertEq(emptyRes.data.data.recentClickTrend.series.length, 24, "24h recentClickTrend series has 24 hourly points");
        assertEq(emptyRes.data.data.weeklyClickTrend.currentTotal, 0, "Empty weeklyClickTrend currentTotal = 0");
        assertEq(emptyRes.data.data.weeklyClickTrend.previousTotal, 0, "Empty weeklyClickTrend previousTotal = 0");
        assertEq(emptyRes.data.data.weeklyClickTrend.series.length, 7, "7d weeklyClickTrend series has 7 points");
        assertEq(emptyRes.data.data.monthlyClickTrend.currentTotal, 0, "Empty monthlyClickTrend currentTotal = 0");
        assertEq(emptyRes.data.data.monthlyClickTrend.previousTotal, 0, "Empty monthlyClickTrend previousTotal = 0");
        assertEq(emptyRes.data.data.monthlyClickTrend.series.length, 30, "30d monthlyClickTrend series has 30 points");

        // 4. Zero previous period + positive current links
        const urlA1 = await insertUrlAtOffsetDays(userA, 0, { active: true });
        await insertUrlAtOffsetDays(userA, 2, { active: false });
        // User B creates 4 links so isolation is tested simultaneously
        let urlB1 = null;
        for (const offset of [0, 1, 8, 9]) {
            const created = await insertUrlAtOffsetDays(userB, offset, { active: true });
            if (!urlB1) urlB1 = created;
        }

        const newActRes = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenA });
        assertEq(newActRes.status, 200, "7d overview with new activity → 200");
        assertEq(newActRes.data.data.totalLinks, 2, "User A totalLinks = 2 (excludes User B)");
        assertEq(newActRes.data.data.activeLinks, 1, "User A activeLinks = 1");
        assertEq(newActRes.data.data.linkCreationTrend.currentTotal, 2, "7d currentCreated = 2");
        assertEq(newActRes.data.data.linkCreationTrend.previousTotal, 0, "7d previousCreated = 0");
        assertEq(newActRes.data.data.linkCreationTrend.percentageChange, null, "Zero previous + positive current → percentageChange null");
        assertEq(newActRes.data.data.linkCreationTrend.changeType, "new_activity", "Zero previous + positive current → new_activity");
        assertEq(newActRes.data.data.linkCreationTrend.series.length, 7, "7d series has 7 points");

        // 5. Decrease: User B has 2 in current 7d (days 0, 1) and 2 in previous 7d (days 8, 9) → no_change (0%)
        const eqRes = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenB });
        assertEq(eqRes.data.data.linkCreationTrend.currentTotal, 2, "User B 7d current = 2");
        assertEq(eqRes.data.data.linkCreationTrend.previousTotal, 2, "User B 7d previous = 2");
        assertEq(eqRes.data.data.linkCreationTrend.percentageChange, 0, "Equal counts → 0%");
        assertEq(eqRes.data.data.linkCreationTrend.changeType, "no_change", "Equal counts → no_change");

        // Increase for User A: add 1 in current 7d (total 3) and 2 in previous 7d (days 8, 10) → +50%
        await insertUrlAtOffsetDays(userA, 4, { active: true });
        await insertUrlAtOffsetDays(userA, 8, { active: true });
        await insertUrlAtOffsetDays(userA, 10, { active: true });

        const incRes = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenA });
        assertEq(incRes.data.data.linkCreationTrend.currentTotal, 3, "7d current = 3");
        assertEq(incRes.data.data.linkCreationTrend.previousTotal, 2, "7d previous = 2");
        assertEq(incRes.data.data.linkCreationTrend.percentageChange, 50, "3 vs 2 → +50%");
        assertEq(incRes.data.data.linkCreationTrend.changeType, "increase", "3 vs 2 → increase");

        // Decrease for User B: add 2 more in previous 7d (total prev = 4 vs curr = 2) → -50%
        await insertUrlAtOffsetDays(userB, 11, { active: true });
        await insertUrlAtOffsetDays(userB, 12, { active: true });

        const decRes = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenB });
        assertEq(decRes.data.data.linkCreationTrend.currentTotal, 2, "User B 7d current = 2");
        assertEq(decRes.data.data.linkCreationTrend.previousTotal, 4, "User B 7d previous = 4");
        assertEq(decRes.data.data.linkCreationTrend.percentageChange, -50, "2 vs 4 → -50%");
        assertEq(decRes.data.data.linkCreationTrend.changeType, "decrease", "2 vs 4 → decrease");

        // 6. 90d check (series length + existing overview keys preserved)
        const d90Res = await api("GET", "/api/analytics/overview?period=90d&tz=UTC", { token: tokenA });
        assertEq(d90Res.status, 200, "90d overview → 200");
        assertEq(d90Res.data.data.linkCreationTrend.series.length, 90, "90d series has 90 points");
        assertEq(d90Res.data.data.linkCreationTrend.currentTotal, 5, "90d total includes all 5 links");
        assert("totalClicks" in d90Res.data.data, "Existing totalClicks field preserved");
        assert("clicksLast24Hours" in d90Res.data.data, "Existing clicksLast24Hours field preserved");
        assert("clicksLast7Days" in d90Res.data.data, "Existing clicksLast7Days field preserved");

        // 7. 24h hourly click trend (Option B) & 7d weekly click trend
        // User A: 2 clicks inside last 24h (30m ago -> bucket 23, 600m ago -> ~10h ago), 0 in prev 24h
        await insertClickMinutesAgo(urlA1.id, 30);
        await insertClickMinutesAgo(urlA1.id, 600);
        // User B: 2 clicks in current 24h and 2 in prev 24h
        await insertClickMinutesAgo(urlB1.id, 90);
        await insertClickMinutesAgo(urlB1.id, 180);
        await insertClickMinutesAgo(urlB1.id, 26 * 60);
        await insertClickMinutesAgo(urlB1.id, 36 * 60);

        const click24NewA = await api("GET", "/api/analytics/overview?period=90d&tz=UTC", { token: tokenA });
        assertEq(click24NewA.data.data.recentClickTrend.currentTotal, 2, "24h recentClickTrend currentTotal = 2 (excludes User B)");
        assertEq(click24NewA.data.data.recentClickTrend.previousTotal, 0, "24h recentClickTrend previousTotal = 0");
        assertEq(click24NewA.data.data.recentClickTrend.percentageChange, null, "24h zero previous + positive -> percentageChange null");
        assertEq(click24NewA.data.data.recentClickTrend.changeType, "new_activity", "24h zero previous + positive -> new_activity");
        assertEq(click24NewA.data.data.recentClickTrend.series.length, 24, "24h series always has 24 points");
        assertEq(click24NewA.data.data.recentClickTrend.series[23].currentClicks, 1, "Most recent 1h bucket contains the 30m-ago click");
        assertEq(
            click24NewA.data.data.recentClickTrend.series.reduce((sum, pt) => sum + pt.currentClicks, 0),
            2,
            "Sum of 24 hourly buckets equals currentTotal"
        );
        assertEq(click24NewA.data.data.clicksLast24Hours, 2, "clicksLast24Hours matches 24h total");
        assertEq(click24NewA.data.data.weeklyClickTrend.series.length, 7, "weeklyClickTrend stays 7d even when period=90d");

        // User B equal 24h -> 0% no_change, then increase/decrease tests
        const click24EqB = await api("GET", "/api/analytics/overview?period=30d&tz=UTC", { token: tokenB });
        assertEq(click24EqB.data.data.recentClickTrend.currentTotal, 2, "User B 24h current = 2");
        assertEq(click24EqB.data.data.recentClickTrend.previousTotal, 2, "User B 24h previous = 2");
        assertEq(click24EqB.data.data.recentClickTrend.percentageChange, 0, "User B 24h equal -> 0%");
        assertEq(click24EqB.data.data.recentClickTrend.changeType, "no_change", "User B 24h equal -> no_change");

        // User A: add 1 more click inside 24h (3 current) + 2 clicks in prev 24h (28h & 40h ago) -> +50%
        await insertClickMinutesAgo(urlA1.id, 1200);
        await insertClickMinutesAgo(urlA1.id, 28 * 60);
        await insertClickMinutesAgo(urlA1.id, 40 * 60);
        // Also add 1 click 9 days ago (in previous 7d calendar window) so weeklyClickTrend has 3 curr vs 1 prev -> +200% or wait: 28h/40h ago might span 1-2 calendar days ago (inside current 7d!)
        // Check UTC calendar offset explicitly: 3 current-24h clicks + 2 prev-24h clicks are within 0-2 days ago (all inside current 7d!). Add 2 clicks at daysAgo=9 (prev 7d) -> weeklyClickTrend = 5 curr vs 2 prev (+150%)
        await insertClickOffsetDays(urlA1.id, 9);
        await insertClickOffsetDays(urlA1.id, 10);

        const clickIncA = await api("GET", "/api/analytics/overview?period=30d&tz=UTC", { token: tokenA });
        assertEq(clickIncA.data.data.recentClickTrend.currentTotal, 3, "User A 24h current = 3");
        assertEq(clickIncA.data.data.recentClickTrend.previousTotal, 2, "User A 24h previous = 2");
        assertEq(clickIncA.data.data.recentClickTrend.percentageChange, 50, "User A 24h 3 vs 2 -> +50%");
        assertEq(clickIncA.data.data.recentClickTrend.changeType, "increase", "User A 24h 3 vs 2 -> increase");
        assertEq(clickIncA.data.data.weeklyClickTrend.currentTotal, 5, "User A 7d current clicks = 5");
        assertEq(clickIncA.data.data.weeklyClickTrend.previousTotal, 2, "User A 7d previous clicks = 2");
        assertEq(clickIncA.data.data.weeklyClickTrend.percentageChange, 150, "User A 7d 5 vs 2 -> +150%");
        assertEq(clickIncA.data.data.weeklyClickTrend.changeType, "increase", "User A 7d 5 vs 2 -> increase");

        // User B decrease: add 2 more clicks in prev 24h (4 prev vs 2 curr -> -50%)
        await insertClickMinutesAgo(urlB1.id, 30 * 60);
        await insertClickMinutesAgo(urlB1.id, 44 * 60);
        const clickDecB = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenB });
        assertEq(clickDecB.data.data.recentClickTrend.currentTotal, 2, "User B 24h current = 2");
        assertEq(clickDecB.data.data.recentClickTrend.previousTotal, 4, "User B 24h previous = 4");
        assertEq(clickDecB.data.data.recentClickTrend.percentageChange, -50, "User B 24h 2 vs 4 -> -50%");
        assertEq(clickDecB.data.data.recentClickTrend.changeType, "decrease", "User B 24h 2 vs 4 -> decrease");

        // 8. Fixed 30d monthlyClickTrend (always 30 points + accurate 30d comparison regardless of period query)
        await insertClickOffsetDays(urlA1.id, 35); // previous 30d window
        await insertClickOffsetDays(urlA1.id, 36); // previous 30d window
        await insertClickOffsetDays(urlA1.id, 40); // previous 30d window
        await insertClickOffsetDays(urlA1.id, 45); // previous 30d window
        // User A currently has 7 clicks in last 30d (3 within 24h + 2 at daysAgo 9,10 -> 5, plus 2 more at day 15 -> 7? Wait: let's count exact clicks on urlA1: 3 within 24h + 2 at 28h/40h ago + 2 at daysAgo 9,10 = 7 clicks in last 30d! And 4 clicks at daysAgo 35..45 = 4 in prev 30d -> +75%)
        const click30Res = await api("GET", "/api/analytics/overview?period=7d&tz=UTC", { token: tokenA });
        assertEq(click30Res.data.data.monthlyClickTrend.series.length, 30, "monthlyClickTrend stays 30d even when period=7d");
        assertEq(click30Res.data.data.monthlyClickTrend.currentTotal, 7, "monthlyClickTrend currentTotal = 7");
        assertEq(click30Res.data.data.monthlyClickTrend.previousTotal, 4, "monthlyClickTrend previousTotal = 4");
        assertEq(click30Res.data.data.monthlyClickTrend.percentageChange, 75, "monthlyClickTrend 7 vs 4 -> +75%");
        assertEq(click30Res.data.data.monthlyClickTrend.changeType, "increase", "monthlyClickTrend 7 vs 4 -> increase");
        assertEq(click30Res.data.data.totalClicks, 11, "totalClicks = 11 (all-time across all periods)");

        console.log(`\n══════════════════════════════════`);
        console.log(`  Results: ${passed} passed, ${failed} failed`);
        console.log(`══════════════════════════════════\n`);
    } catch (e) {
        crashed = true;
        console.error("\nTest runner crashed:", e);
    } finally {
        if (testServer) await testServer.close();
        if (createdUserIds.length > 0) {
            await pool.query("DELETE FROM url_clicks WHERE url_id IN (SELECT id FROM urls WHERE user_id = ANY($1::bigint[]))", [createdUserIds]);
            await pool.query("DELETE FROM urls WHERE user_id = ANY($1::bigint[])", [createdUserIds]);
            await pool.query("DELETE FROM users WHERE id = ANY($1::bigint[])", [createdUserIds]);
        }
        await pool.end();
        process.exit(crashed || failed > 0 ? 1 : 0);
    }
})();
