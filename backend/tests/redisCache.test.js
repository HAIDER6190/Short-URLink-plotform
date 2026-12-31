/**
 * Redis Integration & Caching Suite
 *
 * Covers:
 *  1. buildRedisConfig parsing & validation (redis://, rediss://, unset, invalid)
 *  2. pingRedis status reporting (disabled, ready, degraded)
 *  3. URL cache TTL computation, hit/miss, invalidation & error fallback
 *  4. Redirect cache-aside behavior + customer/admin deactivation invalidation + /health
 *  5. Graceful fallback when Redis is unavailable
 *
 * Run: node tests/redisCache.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
const {
    buildRedisConfig,
    setRedisClient,
    getRedisClient,
    pingRedis,
    createRedisClient,
} = require("../src/config/redis");
const { createRateLimiter } = require("../src/middleware/rateLimiter");
const {
    buildUrlCacheKey,
    computeCacheTtlSeconds,
    getCachedUrl,
    setCachedUrl,
    invalidateCachedUrl,
    getCacheStats,
    resetCacheStats,
} = require("../src/utils/urlCache");
const adminService = require("../src/services/adminService");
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

/**
 * Lightweight in-memory Redis mock matching the ioredis subset used by urlCache,
 * health ping, and rateLimiter.
 */
function createMockRedis({ status = "ready", failOps = false } = {}) {
    const store = new Map();
    const ops = [];
    return {
        status,
        ops,
        store,
        async ping() {
            ops.push("PING");
            if (failOps) throw new Error("Redis PING failed");
            return "PONG";
        },
        async get(key) {
            ops.push(["GET", key]);
            if (failOps) throw new Error("Redis GET failed");
            return store.has(key) ? store.get(key) : null;
        },
        async set(key, value, mode, ttl) {
            ops.push(["SET", key, mode, ttl]);
            if (failOps) throw new Error("Redis SET failed");
            store.set(key, value);
            return "OK";
        },
        async del(key) {
            ops.push(["DEL", key]);
            if (failOps) throw new Error("Redis DEL failed");
            const existed = store.delete(key);
            return existed ? 1 : 0;
        },
    };
}

let BASE = "";

async function testRedisConfigAndHealth() {
    console.log("\n── Redis config & pingHealth unit tests ──");

    assertEq(buildRedisConfig({}), null, "Unset REDIS_URL returns null");
    assertEq(buildRedisConfig({ REDIS_URL: "   " }), null, "Blank REDIS_URL returns null");

    const localCfg = buildRedisConfig({ REDIS_URL: "redis://localhost:6379" });
    assertEq(localCfg.url, "redis://localhost:6379", "Local redis:// URL accepted");
    assertEq(localCfg.options.tls, undefined, "Local redis:// does not enable TLS");
    assertEq(localCfg.options.enableOfflineQueue, false, "Hot-path fails fast without offline queue");

    const tlsCfg = buildRedisConfig({ REDIS_URL: "rediss://user:pass@upstash.io:6379" });
    assert(Boolean(tlsCfg.options.tls), "Hosted rediss:// enables TLS");
    assertEq(tlsCfg.options.tls.rejectUnauthorized, true, "Hosted TLS verifies certificate by default");

    let badUrlErr = false;
    try {
        buildRedisConfig({ REDIS_URL: "not a url" });
    } catch {
        badUrlErr = true;
    }
    assert(badUrlErr, "Malformed REDIS_URL throws cleanly");

    let badProtoErr = false;
    try {
        buildRedisConfig({ REDIS_URL: "http://localhost:6379" });
    } catch (e) {
        badProtoErr = /Unsupported REDIS_URL protocol/.test(e.message);
    }
    assert(badProtoErr, "Non-Redis protocol throws clear error");

    const prev = getRedisClient();
    try {
        setRedisClient(null);
        const disabled = await pingRedis();
        assertEq(disabled.status, "disabled", "pingRedis reports disabled when client is null");

        const readyClient = createMockRedis({ status: "ready" });
        setRedisClient(readyClient);
        const up = await pingRedis();
        assertEq(up.status, "up", "pingRedis reports up when client responds PONG");

        const reconnectingClient = createMockRedis({ status: "reconnecting" });
        setRedisClient(reconnectingClient);
        const degraded = await pingRedis();
        assertEq(degraded.status, "degraded", "pingRedis reports degraded when client not ready");

        const failingClient = createMockRedis({ status: "ready", failOps: true });
        setRedisClient(failingClient);
        const failedPing = await pingRedis();
        assertEq(failedPing.status, "degraded", "pingRedis reports degraded when PING throws");
    } finally {
        setRedisClient(prev);
    }
}

async function testUrlCacheHelpers() {
    console.log("\n── URL cache TTL, hit/miss & fallback helpers ──");

    resetCacheStats();

    assertEq(
        computeCacheTtlSeconds({ is_active: false, expires_at: null }),
        0,
        "Inactive link produces TTL 0"
    );
    assertEq(
        computeCacheTtlSeconds({
            is_active: true,
            expires_at: new Date(Date.now() - 10_000).toISOString(),
        }),
        0,
        "Expired link produces TTL 0"
    );
    assertEq(
        computeCacheTtlSeconds({ is_active: true, expires_at: null }),
        300,
        "Non-expiring active link uses default 300s TTL"
    );
    const shortTtl = computeCacheTtlSeconds({
        is_active: true,
        expires_at: new Date(Date.now() + 45_000).toISOString(),
    });
    assert(shortTtl > 0 && shortTtl <= 45, `TTL clamped near expiration (${shortTtl}s)`);

    const mock = createMockRedis();
    const sample = {
        id: 42,
        short_code: "fast42",
        original_url: "https://example.com/cached",
        expires_at: null,
        is_active: true,
        user_id: 7,
        is_custom_alias: false,
        folder_id: null,
    };

    assertEq(await getCachedUrl("fast42", mock), null, "Initial lookup is cache miss");
    assertEq(await setCachedUrl(sample, mock), true, "setCachedUrl caches active link");
    const cached = await getCachedUrl("fast42", mock);
    assertEq(cached?.original_url, "https://example.com/cached", "Second lookup hits cache");
    assertEq(await invalidateCachedUrl("fast42", mock), true, "invalidateCachedUrl removes key");
    assertEq(await getCachedUrl("fast42", mock), null, "Lookup after invalidation is cache miss");

    const brokenMock = createMockRedis({ status: "ready", failOps: true });
    assertEq(await getCachedUrl("fast42", brokenMock), null, "Cache GET error falls back safely");
    assertEq(await setCachedUrl(sample, brokenMock), false, "Cache SET error returns false safely");
    assertEq(
        await invalidateCachedUrl("fast42", brokenMock),
        false,
        "Cache DEL error returns false safely"
    );

    const stats = getCacheStats();
    assertEq(stats.hits, 1, "Tracks cache hit count");
    assertEq(stats.sets, 1, "Tracks cache set count");
    assertEq(stats.invalidations, 1, "Tracks invalidation count");
    assertEq(stats.errors, 3, "Tracks cache error count");
}

async function testRedirectCacheAndInvalidation() {
    console.log("\n── Redirect cache-aside, deactivation invalidation & /health ──");

    const uid = generateTestUid();
    const email = `redis_user_${Date.now()}@example.com`;
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
         VALUES ($1, $2, $3, 'email', TRUE) RETURNING id`,
        ["Redis Tester", email, uid]
    );
    const userId = userRes.rows[0].id;
    const token = createTestToken(uid, email);

    const code1 = `rd1_${Date.now().toString(36)}`;
    const code2 = `rd2_${Date.now().toString(36)}`;
    const [u1, u2] = await Promise.all([
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
            [userId, code1, "https://example.com/redis-1"]
        ),
        pool.query(
            `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
            [userId, code2, "https://example.com/redis-2"]
        ),
    ]);
    const url1Id = u1.rows[0].id;
    const url2Id = u2.rows[0].id;

    const prev = getRedisClient();
    const mock = createMockRedis({ status: "ready" });
    setRedisClient(mock);
    resetCacheStats();

    try {
        // 1. /health reflects Redis state
        const healthRes = await fetch(`${BASE}/health`);
        const healthData = await healthRes.json();
        assertEq(healthRes.status, 200, "GET /health returns 200");
        assertEq(healthData?.redis?.status, "up", "/health reports redis.status=up when ready");

        // 2. First redirect misses cache, reads PG, writes Redis cache
        const r1 = await fetch(`${BASE}/${code1}`, { redirect: "manual" });
        assertEq(r1.status, 302, "First redirect returns 302");
        assertEq(r1.headers.get("location"), "https://example.com/redis-1", "Redirects to destination");

        await new Promise((r) => setTimeout(r, 80));
        assert(mock.store.has(buildUrlCacheKey(code1)), "Redirect populated Redis cache key");

        // 3. Second redirect hits Redis cache
        const hitsBefore = getCacheStats().hits;
        const r2 = await fetch(`${BASE}/${code1}`, { redirect: "manual" });
        assertEq(r2.status, 302, "Cached redirect returns 302");
        assertEq(getCacheStats().hits, hitsBefore + 1, "Second redirect served from Redis cache");

        // 4. Customer deactivation immediately invalidates Redis cache
        const delRes = await fetch(`${BASE}/api/urls/${code1}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
        });
        assertEq(delRes.status, 200, "DELETE /api/urls/:code succeeds");
        assert(!mock.store.has(buildUrlCacheKey(code1)), "Customer deactivation evicted cache key");

        const rAfterDel = await fetch(`${BASE}/${code1}`, { redirect: "manual" });
        assertEq(rAfterDel.status, 410, "Deactivated link returns 410 immediately (no stale cache)");

        // 5. Admin deactivation also invalidates Redis cache
        await fetch(`${BASE}/${code2}`, { redirect: "manual" });
        await new Promise((r) => setTimeout(r, 80));
        assert(mock.store.has(buildUrlCacheKey(code2)), "Second URL populated cache");
        await adminService.deactivateUrl(url2Id);
        assert(!mock.store.has(buildUrlCacheKey(code2)), "Admin deactivation evicted cache key");

        // 6. When Redis fails/throws, redirect still succeeds via PostgreSQL fallback
        setRedisClient(createMockRedis({ status: "ready", failOps: true }));
        await pool.query("UPDATE urls SET is_active = TRUE WHERE id = $1", [url1Id]);
        const rFallback = await fetch(`${BASE}/${code1}`, { redirect: "manual" });
        assertEq(rFallback.status, 302, "Redirect falls back to PostgreSQL when Redis errors");
    } finally {
        setRedisClient(prev);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id = $1 OR entity_id IN ($2, $3)", [
            userId,
            url1Id,
            url2Id,
        ]);
        await pool.query("DELETE FROM url_clicks WHERE url_id IN ($1, $2)", [url1Id, url2Id]);
        await pool.query("DELETE FROM urls WHERE id IN ($1, $2)", [url1Id, url2Id]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
}

async function testOptionalLiveRedisIfConfigured() {
    if (!process.env.REDIS_URL) {
        console.log("\n── Live REDIS_URL check skipped (REDIS_URL not set in .env) ──");
        return;
    }

    console.log("\n── Live REDIS_URL connectivity check ──");
    const client = createRedisClient(process.env);
    try {
        await new Promise((resolve, reject) => {
            if (client.status === "ready") return resolve();
            let lastErr = null;
            const timer = setTimeout(() => {
                reject(
                    lastErr ||
                        new Error("Timed out waiting for Redis (check REDIS_URL credentials/host)")
                );
            }, 5000);
            client.once("ready", () => {
                clearTimeout(timer);
                resolve();
            });
            client.on("error", (err) => {
                lastErr = err;
                if (/WRONGPASS|NOAUTH|ENOTFOUND|ECONNREFUSED/i.test(err.message || "")) {
                    clearTimeout(timer);
                    reject(err);
                }
            });
        });

        const key = `shortlink:test:${Date.now()}`;
        await client.set(key, "ok", "EX", 10);
        const val = await client.get(key);
        await client.del(key);
        assertEq(val, "ok", "Live Redis SET/GET/DEL round-trip succeeded");

        // Verify Redis-backed rate limiter store shares one ready listener and works cleanly
        const prevSingleton = getRedisClient();
        try {
            setRedisClient(client);
            const limiter = createRateLimiter({
                name: `test_${Date.now()}`,
                windowMs: 60_000,
                limit: 5,
                message: { error: "Limited" },
                useRedisStore: true,
            });
            assert(typeof limiter === "function", "Live Redis-backed rate limiter initialized cleanly");
        } finally {
            setRedisClient(prevSingleton);
        }
    } finally {
        client.disconnect();
    }
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testRedisConfigAndHealth();
        await testUrlCacheHelpers();
        await testRedirectCacheAndInvalidation();
        await testOptionalLiveRedisIfConfigured();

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
