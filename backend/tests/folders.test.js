/**
 * Folder Management V1 & URL Pagination — Integration Tests
 *
 * Covers:
 *  1. Auth & email verification protection (401 / 403)
 *  2. Folder CRUD, trimming, A-Z ordering, validation (400), duplicates (409)
 *  3. Link assignment at creation + moving links between folders & Uncategorized
 *  4. URL immutability preserved + redirects & deactivation stay intact
 *  5. Cross-user ownership isolation (API 404 + DB fk_urls_folder_owner check)
 *  6. Workspace vs folder-scoped summary KPIs + server-side pagination (20/page)
 *  7. Folder + search + status filters + backward-compatible unpaginated GET /api/urls
 *  8. Folder deletion unlinks links safely to Uncategorized without deleting URLs
 *
 * Run standalone:  NODE_ENV=test node tests/folders.test.js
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

        console.log("\n── Folder Management V1 & Pagination Suite ──");

        const uidA = generateTestUid();
        const emailA = `folder_a_${Date.now()}@example.com`;
        const unverifiedTokenA = createTestToken(uidA, emailA, {
            name: "Folder User A",
            emailVerified: false,
        });
        const tokenA = createTestToken(uidA, emailA, {
            name: "Folder User A",
            emailVerified: true,
        });

        const uidB = generateTestUid();
        const emailB = `folder_b_${Date.now()}@example.com`;
        const tokenB = createTestToken(uidB, emailB, {
            name: "Folder User B",
            emailVerified: true,
        });

        // 1. Auth & verification checks
        assertEq((await api("GET", "/api/folders")).status, 401, "Unauthenticated GET /api/folders -> 401");
        assertEq((await api("POST", "/api/folders", { body: { name: "Test" } })).status, 401, "Unauthenticated POST /api/folders -> 401");
        assertEq((await api("PATCH", "/api/urls/abc/folder", { body: { folderId: null } })).status, 401, "Unauthenticated PATCH /api/urls/:code/folder -> 401");
        assertEq(
            (await api("GET", "/api/folders", { token: unverifiedTokenA })).status,
            403,
            "Unverified user GET /api/folders -> 403"
        );
        assertEq(
            (await api("POST", "/api/folders", { token: unverifiedTokenA, body: { name: "Test" } })).status,
            403,
            "Unverified user POST /api/folders -> 403"
        );

        // Provision users
        const meA = await api("GET", "/api/users/me", { token: tokenA });
        const meB = await api("GET", "/api/users/me", { token: tokenB });
        const userAId = meA.data?.data?.id;
        const userBId = meB.data?.data?.id;
        if (userAId) createdUserIds.push(userAId);
        if (userBId) createdUserIds.push(userBId);
        assert(Boolean(userAId) && Boolean(userBId), "Test users provisioned");

        // 2. Empty state & Folder CRUD + Validation
        const initialFolders = await api("GET", "/api/folders", { token: tokenA });
        assertEq(initialFolders.status, 200, "GET /api/folders -> 200");
        assertEq((initialFolders.data?.data?.folders || []).length, 0, "Initially zero custom folders");
        assertEq(initialFolders.data?.data?.allCount, 0, "Initially allCount = 0");
        assertEq(initialFolders.data?.data?.uncategorizedCount, 0, "Initially uncategorizedCount = 0");

        // Validation errors
        assertEq((await api("POST", "/api/folders", { token: tokenA, body: { name: "   " } })).status, 400, "Blank name rejected (400)");
        assertEq((await api("POST", "/api/folders", { token: tokenA, body: { name: "x".repeat(31) } })).status, 400, ">30 char folder name rejected (400)");
        const max30Res = await api("POST", "/api/folders", { token: tokenA, body: { name: "b".repeat(30) } });
        assertEq(max30Res.status, 201, "Exactly 30-char folder name succeeds (201)");
        await api("DELETE", `/api/folders/${max30Res.data?.data?.id}`, { token: tokenA });
        assertEq((await api("POST", "/api/folders", { token: tokenA, body: { name: "Uncategorized" } })).status, 400, "Reserved name 'Uncategorized' rejected (400)");
        assertEq((await api("POST", "/api/folders", { token: tokenA, body: { name: "all links" } })).status, 400, "Reserved name 'all links' rejected (400)");

        // Create folders and check normalization + A-Z sorting
        const createSoc = await api("POST", "/api/folders", { token: tokenA, body: { name: "Social Media" } });
        assertEq(createSoc.status, 201, "Create 'Social Media' folder -> 201");
        const socId = createSoc.data?.data?.id;

        const createMkt = await api("POST", "/api/folders", { token: tokenA, body: { name: "  Marketing   Campaigns  " } });
        assertEq(createMkt.status, 201, "Create '  Marketing   Campaigns  ' -> 201");
        assertEq(createMkt.data?.data?.name, "Marketing Campaigns", "Whitespace normalized cleanly");
        const mktId = createMkt.data?.data?.id;

        // Duplicate check (case-insensitive)
        const dupRes = await api("POST", "/api/folders", { token: tokenA, body: { name: "marketing campaigns" } });
        assertEq(dupRes.status, 409, "Case-insensitive duplicate folder rejected (409)");

        // Verify A-Z ordering
        const listAZ = await api("GET", "/api/folders", { token: tokenA });
        assertEq(listAZ.data?.data?.folders?.[0]?.name, "Marketing Campaigns", "Folders sorted A-Z (#1 Marketing Campaigns)");
        assertEq(listAZ.data?.data?.folders?.[1]?.name, "Social Media", "Folders sorted A-Z (#2 Social Media)");

        // Rename folder (including case-only rename on self, and conflict check on another)
        const caseRename = await api("PATCH", `/api/folders/${socId}`, {
            token: tokenA,
            body: { name: "social media" },
        });
        assertEq(caseRename.status, 200, "Case-only rename on same folder succeeds (200)");
        assertEq(caseRename.data?.data?.name, "social media", "Folder name updated to 'social media'");

        const dupRename = await api("PATCH", `/api/folders/${socId}`, {
            token: tokenA,
            body: { name: "MARKETING CAMPAIGNS" },
        });
        assertEq(dupRename.status, 409, "Rename colliding with another folder rejected (409)");

        assertEq((await api("PATCH", "/api/folders/notanid", { token: tokenA, body: { name: "Valid" } })).status, 404, "Non-numeric folder ID on PATCH -> 404");
        assertEq((await api("DELETE", "/api/folders/notanid", { token: tokenA })).status, 404, "Non-numeric folder ID on DELETE -> 404");

        // Rename back cleanly
        await api("PATCH", `/api/folders/${socId}`, { token: tokenA, body: { name: "Social Media" } });

        // User B CAN create a folder with the same name ("Marketing Campaigns")
        const createUserB = await api("POST", "/api/folders", {
            token: tokenB,
            body: { name: "Marketing Campaigns" },
        });
        assertEq(createUserB.status, 201, "Different customer can create folder with same name (201)");
        const userBFolderId = createUserB.data?.data?.id;

        // 3. Link creation & folder move + immutability + deactivation check
        const uncatUrl = await api("POST", "/api/urls", {
            token: tokenA,
            body: { originalUrl: "https://example.com/uncat" },
        });
        assertEq(uncatUrl.status, 201, "Create URL without folder -> 201");
        assertEq(uncatUrl.data?.data?.folderId, null, "Created uncategorized URL has folderId=null");
        const uncatCode = uncatUrl.data?.data?.shortCode;

        const mktUrl = await api("POST", "/api/urls", {
            token: tokenA,
            body: { originalUrl: "https://example.com/mkt-hero", folderId: mktId },
        });
        assertEq(mktUrl.status, 201, "Create URL inside Marketing folder -> 201");
        assertEq(mktUrl.data?.data?.folderId, mktId, "Created URL has expected folderId");
        assertEq(mktUrl.data?.data?.folderName, "Marketing Campaigns", "Created URL includes folderName");
        const mktCode = mktUrl.data?.data?.shortCode;

        assertEq(
            (await api("POST", "/api/urls", { token: tokenA, body: { originalUrl: "https://example.com", folderId: "abc" } })).status,
            400,
            "Invalid folderId on create -> 400"
        );
        assertEq(
            (await api("POST", "/api/urls", { token: tokenA, body: { originalUrl: "https://example.com", folderId: "9999999" } })).status,
            404,
            "Nonexistent folderId on create -> 404"
        );

        // Move uncategorized link into Social Media, then back to Uncategorized
        const moveRes = await api("PATCH", `/api/urls/${uncatCode}/folder`, {
            token: tokenA,
            body: { folderId: socId },
        });
        assertEq(moveRes.status, 200, "Move link into Social Media -> 200");
        assertEq(moveRes.data?.data?.folderId, socId, "Moved link has updated folderId");
        assertEq(moveRes.data?.data?.originalUrl, "https://example.com/uncat", "Move preserves originalUrl");
        assertEq(moveRes.data?.data?.shortCode, uncatCode, "Move preserves shortCode");

        // Verify redirect still returns 302
        const redirRes = await fetch(`${BASE}/${uncatCode}`, { redirect: "manual" });
        assertEq(redirRes.status, 302, "Moved link still redirects cleanly (302)");

        // Deactivate mktCode then move it -> allowed & stays deactivated
        await api("DELETE", `/api/urls/${mktCode}`, { token: tokenA });
        const moveDeactivated = await api("PATCH", `/api/urls/${mktCode}/folder`, {
            token: tokenA,
            body: { folderId: socId },
        });
        assertEq(moveDeactivated.status, 200, "Deactivated link can be moved between folders (200)");
        assertEq(moveDeactivated.data?.data?.isActive, false, "Moving link does not reactivate deactivated link");

        // Move deactivated link back to Marketing Campaigns
        await api("PATCH", `/api/urls/${mktCode}/folder`, {
            token: tokenA,
            body: { folderId: mktId },
        });

        // Move uncatCode back to Uncategorized
        const moveBackNull = await api("PATCH", `/api/urls/${uncatCode}/folder`, {
            token: tokenA,
            body: { folderId: null },
        });
        assertEq(moveBackNull.status, 200, "Move link to Uncategorized (folderId: null) -> 200");
        assertEq(moveBackNull.data?.data?.folderId, null, "Link folderId reset to null");

        // 4. Cross-user isolation & DB constraint verification
        assertEq((await api("PATCH", `/api/folders/${mktId}`, { token: tokenB, body: { name: "Hijack" } })).status, 404, "User B cannot rename User A's folder (404)");
        assertEq((await api("DELETE", `/api/folders/${mktId}`, { token: tokenB })).status, 404, "User B cannot delete User A's folder (404)");
        assertEq((await api("GET", `/api/urls?folderId=${mktId}`, { token: tokenB })).status, 404, "User B cannot filter by User A's folder (404)");
        assertEq(
            (await api("POST", "/api/urls", { token: tokenB, body: { originalUrl: "https://example.com/b", folderId: mktId } })).status,
            404,
            "User B cannot create link inside User A's folder (404)"
        );
        assertEq(
            (await api("PATCH", `/api/urls/${mktCode}/folder`, { token: tokenB, body: { folderId: userBFolderId } })).status,
            404,
            "User B cannot move User A's link (404)"
        );

        const userBUrl = await api("POST", "/api/urls", {
            token: tokenB,
            body: { originalUrl: "https://example.com/user-b-own" },
        });
        const userBCode = userBUrl.data?.data?.shortCode;
        assertEq(
            (await api("PATCH", `/api/urls/${userBCode}/folder`, { token: tokenB, body: { folderId: mktId } })).status,
            404,
            "User B cannot move User B's link into User A's folder (404)"
        );

        // Verify PostgreSQL fk_urls_folder_owner blocks cross-user folder assignment directly
        let fkBlocked = false;
        try {
            await pool.query("UPDATE urls SET folder_id = $1 WHERE short_code = $2", [mktId, userBCode]);
        } catch (err) {
            fkBlocked = err.code === "23503" && err.constraint === "fk_urls_folder_owner";
        }
        assert(fkBlocked, "PostgreSQL fk_urls_folder_owner rejects cross-user folder assignment");

        // 5. Server-side pagination (20/page) + folder/search/status filtering + contextual KPIs
        const createPagFolder = await api("POST", "/api/folders", {
            token: tokenA,
            body: { name: "Large Campaign" },
        });
        const pagFolderId = createPagFolder.data?.data?.id;

        // Seed 23 links inside Large Campaign (21 active + 2 deactivated) cleanly in DB for speed
        const nowTs = Date.now();
        for (let i = 1; i <= 23; i++) {
            const isActive = i <= 21;
            const code = `pag${String(i).padStart(2, "0")}${String(nowTs).slice(-4)}`;
            const dest = i % 5 === 0 ? `https://example.com/special-target-${i}` : `https://example.com/item-${i}`;
            await pool.query(
                `INSERT INTO urls (user_id, short_code, original_url, is_active, folder_id, created_at)
                 VALUES ($1, $2, $3, $4, $5, NOW() - ($6 || ' seconds')::interval)`,
                [userAId, code, dest, isActive, pagFolderId, 30 - i]
            );
        }

        // Page 1 (limit 20) inside Large Campaign
        const pagPage1 = await api("GET", `/api/urls?folderId=${pagFolderId}&page=1&limit=20`, { token: tokenA });
        assertEq(pagPage1.status, 200, "Paginated GET /api/urls page 1 -> 200");
        assertEq((pagPage1.data?.data || []).length, 20, "Page 1 returns 20 links");
        assertEq(pagPage1.data?.meta?.pagination?.totalItems, 23, "totalItems is 23");
        assertEq(pagPage1.data?.meta?.pagination?.totalPages, 2, "totalPages is 2");
        assertEq(pagPage1.data?.meta?.summary?.activeLinks, 21, "Folder summary activeLinks = 21");
        assertEq(pagPage1.data?.meta?.summary?.deactivatedLinks, 2, "Folder summary deactivatedLinks = 2");

        // Page 2 inside Large Campaign
        const pagPage2 = await api("GET", `/api/urls?folderId=${pagFolderId}&page=2&limit=20`, { token: tokenA });
        assertEq((pagPage2.data?.data || []).length, 3, "Page 2 returns remaining 3 links");
        const p1Ids = new Set((pagPage1.data?.data || []).map((u) => u.id));
        const hasOverlap = (pagPage2.data?.data || []).some((u) => p1Ids.has(u.id));
        assert(!hasOverlap, "Page 1 and Page 2 have no duplicate links");

        // Search inside Large Campaign preserves folder summary while filtering pagination
        const searchInFolder = await api("GET", `/api/urls?folderId=${pagFolderId}&search=special-target&page=1&limit=20`, { token: tokenA });
        assertEq((searchInFolder.data?.data || []).length, 4, "Search 'special-target' in folder returns 4 matches (5,10,15,20)");
        assertEq(searchInFolder.data?.meta?.summary?.activeLinks, 21, "Search keeps folder activeLinks KPI = 21");
        assertEq(searchInFolder.data?.meta?.summary?.deactivatedLinks, 2, "Search keeps folder deactivatedLinks KPI = 2");

        // Search with underscore wildcard literal escaping check
        const underscoreSearch = await api("GET", `/api/urls?folderId=${pagFolderId}&search=_test_none_&page=1&limit=20`, { token: tokenA });
        assertEq((underscoreSearch.data?.data || []).length, 0, "Underscore in search is treated literally, not wildcard");

        // Status filter inside folder (deactivated -> 2, active -> 21, flagged -> 0/1)
        const deactivatedInFolder = await api("GET", `/api/urls?folderId=${pagFolderId}&status=deactivated&page=1&limit=20`, { token: tokenA });
        assertEq((deactivatedInFolder.data?.data || []).length, 2, "Status filter 'deactivated' inside folder returns 2 links");

        const activeInFolder = await api("GET", `/api/urls?folderId=${pagFolderId}&status=active&page=1&limit=20`, { token: tokenA });
        assertEq(activeInFolder.data?.meta?.pagination?.totalItems, 21, "Status filter 'active' inside folder returns 21 totalItems");

        const invalidStatusRes = await api("GET", `/api/urls?folderId=${pagFolderId}&status=bogus&page=1&limit=20`, { token: tokenA });
        assertEq(invalidStatusRes.status, 400, "Invalid status filter returns 400");

        // Flagged filter SQL integration check (insert and verify warning on one URL)
        const flaggedTargetCode = pagPage1.data?.data?.[0]?.shortCode;
        await pool.query(
            `INSERT INTO moderation_actions (admin_id, target_user_id, short_code, action_type, reason)
             VALUES ($1, $1, $2, 'warning', 'Test flag filter')`,
            [userAId, flaggedTargetCode]
        );
        const flaggedInFolder = await api("GET", `/api/urls?folderId=${pagFolderId}&status=flagged&page=1&limit=20`, { token: tokenA });
        assertEq(flaggedInFolder.status, 200, "Status filter 'flagged' returns 200");
        assertEq((flaggedInFolder.data?.data || []).length, 1, "Status filter 'flagged' returns the 1 flagged URL");
        assertEq(flaggedInFolder.data?.data?.[0]?.shortCode, flaggedTargetCode, "Flagged filter matches exact shortCode");

        // Sorting integration tests (newest, oldest, short_code, most_clicks, invalid)
        const sortOldest = await api("GET", `/api/urls?folderId=${pagFolderId}&sort=oldest&page=1&limit=20`, { token: tokenA });
        assertEq(sortOldest.status, 200, "Sort 'oldest' returns 200");
        assert(
            sortOldest.data?.data?.[0]?.shortCode !== pagPage1.data?.data?.[0]?.shortCode,
            "Sort 'oldest' reverses first page item order compared to 'newest'"
        );

        const sortAlpha = await api("GET", `/api/urls?folderId=${pagFolderId}&sort=short_code&page=1&limit=20`, { token: tokenA });
        assertEq(sortAlpha.status, 200, "Sort 'short_code' returns 200");
        const alphaCodes = (sortAlpha.data?.data || []).map((u) => u.shortCode.toLowerCase());
        const alphaSorted = [...alphaCodes].sort((a, b) => a.localeCompare(b));
        assert(
            JSON.stringify(alphaCodes) === JSON.stringify(alphaSorted),
            "Sort 'short_code' orders links A-Z"
        );

        // Seed clicks on 2 links inside pagFolder so most_clicks and least_clicks order deterministically
        const clickCodeTop = pagPage1.data?.data?.[5]?.shortCode;
        const clickCodeMid = pagPage1.data?.data?.[8]?.shortCode;
        const clickUrlsRes = await pool.query(
            "SELECT id, short_code FROM urls WHERE short_code = ANY($1::varchar[])",
            [[clickCodeTop, clickCodeMid]]
        );
        const idMap = new Map(clickUrlsRes.rows.map((r) => [r.short_code, r.id]));
        for (let c = 0; c < 5; c++) {
            await pool.query("INSERT INTO url_clicks (url_id) VALUES ($1)", [idMap.get(clickCodeTop)]);
        }
        for (let c = 0; c < 2; c++) {
            await pool.query("INSERT INTO url_clicks (url_id) VALUES ($1)", [idMap.get(clickCodeMid)]);
        }

        const sortMostClicks = await api("GET", `/api/urls?folderId=${pagFolderId}&sort=most_clicks&page=1&limit=20`, { token: tokenA });
        assertEq(sortMostClicks.status, 200, "Sort 'most_clicks' returns 200");
        assertEq(sortMostClicks.data?.data?.[0]?.shortCode, clickCodeTop, "Sort 'most_clicks' puts 5-click link first");
        assertEq(sortMostClicks.data?.data?.[1]?.shortCode, clickCodeMid, "Sort 'most_clicks' puts 2-click link second");

        const sortLeastClicks = await api("GET", `/api/urls?folderId=${pagFolderId}&sort=least_clicks&page=1&limit=20`, { token: tokenA });
        assertEq(sortLeastClicks.status, 200, "Sort 'least_clicks' returns 200");
        assertEq(sortLeastClicks.data?.data?.[0]?.totalClicks, 0, "Sort 'least_clicks' puts 0-click links first");

        assertEq(
            (await api("GET", `/api/urls?folderId=${pagFolderId}&sort=bad_sort&page=1&limit=20`, { token: tokenA })).status,
            400,
            "Invalid sort option returns 400"
        );

        // Uncategorized filter check
        const uncatList = await api("GET", "/api/urls?folderId=uncategorized&page=1&limit=20", { token: tokenA });
        assertEq(uncatList.data?.meta?.summary?.totalLinks, 1, "Uncategorized has 1 link (uncatCode)");
        assertEq(uncatList.data?.data?.[0]?.shortCode, uncatCode, "Uncategorized returns uncatCode");

        // All Links summary check:
        // Total for User A = 1 uncat (active) + 1 mktCode (deactivated) + 23 pagFolder (21 active, 2 deactivated) = 25 total (22 active, 3 deactivated, 0 expired)
        const allPaginated = await api("GET", "/api/urls?folderId=all&page=1&limit=20", { token: tokenA });
        assertEq(allPaginated.data?.meta?.summary?.totalLinks, 25, "All Links workspace totalLinks = 25");
        assertEq(allPaginated.data?.meta?.summary?.activeLinks, 22, "All Links workspace activeLinks = 22");
        assertEq(allPaginated.data?.meta?.summary?.deactivatedLinks, 3, "All Links workspace deactivatedLinks = 3");
        assertEq(allPaginated.data?.meta?.summary?.expiredLinks, 0, "All Links workspace expiredLinks = 0");
        assertEq(allPaginated.data?.meta?.pagination?.totalPages, 2, "All Links pagination totalPages = 2");

        // Backward-compatible unpaginated GET /api/urls (used by QR studio & Analytics)
        const legacyAll = await api("GET", "/api/urls", { token: tokenA });
        assertEq((legacyAll.data?.data || []).length, 25, "Unpaginated GET /api/urls still returns all 25 links");
        assertEq(legacyAll.data?.meta?.pagination?.paginated, false, "Unpaginated flag is false when page/limit omitted");

        // 6. Deleting folder unlinks links to Uncategorized without deleting URLs
        const delRes = await api("DELETE", `/api/folders/${pagFolderId}`, { token: tokenA });
        assertEq(delRes.status, 200, "DELETE /api/folders/:id -> 200");
        assertEq(delRes.data?.data?.unlinkedCount, 23, "DELETE reports 23 unlinked links");

        const foldersAfterDelete = await api("GET", "/api/folders", { token: tokenA });
        assertEq(foldersAfterDelete.data?.data?.uncategorizedCount, 24, "Uncategorized count rises from 1 to 24");
        assertEq(foldersAfterDelete.data?.data?.allCount, 25, "Total allCount remains 25 (no URLs deleted)");

        const uncatAfterDelete = await api("GET", "/api/urls?folderId=uncategorized&page=1&limit=20", { token: tokenA });
        assertEq(uncatAfterDelete.data?.meta?.pagination?.totalItems, 24, "All 24 uncategorized links are intact and filterable");
    } finally {
        try {
            if (createdUserIds.length > 0) {
                await pool.query("DELETE FROM moderation_actions WHERE target_user_id = ANY($1::bigint[]) OR admin_id = ANY($1::bigint[])", [createdUserIds]);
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
