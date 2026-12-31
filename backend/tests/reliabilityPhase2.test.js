/**
 * Phase 2 Reliability Suite — Idempotency, Concurrency Control & Transactions
 *
 * Covers:
 *  1. Idempotency-Key deduplication on POST /api/urls (sequential & parallel retries, payload conflict, error release, TTL expiry)
 *  2. Distributed alias locking (acquireLock/releaseLock Lua script, busy conflict, Redis fallback, 10x concurrent customAlias race)
 *  3. PostgreSQL transactions (pool.withTransaction commit/rollback, atomic moderation rollback across abuse_reports/urls/moderation_actions/user_notifications)
 *
 * Run: node tests/reliabilityPhase2.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
const { getRedisClient, setRedisClient } = require("../src/config/redis");
const {
    acquireLock,
    releaseLock,
    withDistributedLock,
    buildLockKey,
} = require("../src/utils/distributedLock");
const moderationService = require("../src/services/moderationService");
const UserNotification = require("../src/models/userNotification");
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

    const opts = { method, headers: reqHeaders };
    if (body !== undefined) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, headers: res.headers, data };
}

function createLockMockRedis() {
    const store = new Map();
    return {
        status: "ready",
        store,
        async get(key) {
            return store.has(key) ? store.get(key) : null;
        },
        async set(key, value, ...args) {
            const hasNx = args.includes("NX");
            if (hasNx && store.has(key)) {
                return null;
            }
            store.set(key, value);
            return "OK";
        },
        async del(key) {
            const existed = store.delete(key);
            return existed ? 1 : 0;
        },
        async eval(_script, _numKeys, key, token) {
            if (store.get(key) === token) {
                store.delete(key);
                return 1;
            }
            return 0;
        },
    };
}

async function testDistributedLockUnit() {
    console.log("\n── Distributed lock unit & fallback checks ──");

    const mock = createLockMockRedis();
    const lock1 = await acquireLock("alias:unit", 5000, mock);
    assert(lock1.acquired && !lock1.bypassed, "First lock acquisition succeeds");
    assert(mock.store.has(buildLockKey("alias:unit")), "Redis lock key is set");

    const lock2 = await acquireLock("alias:unit", 5000, mock);
    assertEq(lock2.acquired, false, "Concurrent acquisition on same key fails fast");
    assertEq(lock2.reason, "busy", "Busy reason reported cleanly");

    // Wrong token cannot release another caller's lock
    const wrongRelease = await releaseLock({
        bypassed: false,
        client: mock,
        redisKey: lock1.redisKey,
        token: "wrong-token",
    });
    assertEq(wrongRelease, false, "Token mismatch prevents stealing another caller lock");
    assert(mock.store.has(lock1.redisKey), "Original lock remains held after mismatched release");

    const released = await releaseLock(lock1);
    assertEq(released, true, "Matching token releases lock cleanly");
    assert(!mock.store.has(lock1.redisKey), "Redis key deleted on release");

    let conflictThrown = false;
    await withDistributedLock("alias:busy", 5000, async () => {
        try {
            await withDistributedLock(
                "alias:busy",
                5000,
                async () => {},
                { client: mock, conflictMessage: "Busy lock" }
            );
        } catch (err) {
            conflictThrown = err.statusCode === 409 && err.message === "Busy lock";
        }
    }, { client: mock });
    assert(conflictThrown, "withDistributedLock throws 409 on inner racing attempt");

    // Graceful degradation when Redis is unavailable
    const fallbackResult = await withDistributedLock(
        "alias:fallback",
        5000,
        async () => "ok",
        { client: null }
    );
    assertEq(fallbackResult, "ok", "withDistributedLock falls through cleanly without Redis");
}

async function testIdempotencyEndToEnd() {
    console.log("\n── Idempotency-Key deduplication & conflict checks ──");

    const uid = generateTestUid();
    const email = `idem_${Date.now()}@example.com`;
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
         VALUES ($1, $2, $3, 'email', TRUE) RETURNING id`,
        ["Idempotency Tester", email, uid]
    );
    const userId = userRes.rows[0].id;
    const token = createTestToken(uid, email);

    const prevRedis = getRedisClient();
    const lockRedis = createLockMockRedis();
    setRedisClient(lockRedis);

    try {
        // 1. Empty Idempotency-Key rejected with 400
        const emptyHeader = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": "   " },
            body: { originalUrl: "https://example.com/empty" },
        });
        assertEq(emptyHeader.status, 400, "Blank Idempotency-Key returns 400");

        // 2. First create stores response and returns Idempotency-Replayed: false
        const key1 = `idem-key-${Date.now()}-a`;
        const payload = { originalUrl: "https://example.com/idempotent-target" };
        const first = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": key1 },
            body: payload,
        });
        assertEq(first.status, 201, "First POST with Idempotency-Key returns 201");
        assertEq(first.headers.get("idempotency-replayed"), "false", "First response sets Idempotency-Replayed: false");

        // 3. Exact retry replays same shortCode and does not insert a second link
        const retry = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": key1 },
            body: payload,
        });
        assertEq(retry.status, 201, "Retry with same Idempotency-Key returns 201");
        assertEq(retry.headers.get("idempotency-replayed"), "true", "Retry sets Idempotency-Replayed: true");
        assertEq(retry.data?.data?.shortCode, first.data?.data?.shortCode, "Retry returns exact same shortCode");
        assertEq(retry.data?.data?.id, first.data?.data?.id, "Retry returns exact same link ID");

        const countRes = await pool.query("SELECT COUNT(*)::int AS cnt FROM urls WHERE user_id = $1", [
            userId,
        ]);
        assertEq(countRes.rows[0].cnt, 1, "Database contains only 1 link after retry");

        // 4. Reusing same key with modified body -> 409 Conflict
        const mismatch = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": key1 },
            body: { originalUrl: "https://example.com/different-target" },
        });
        assertEq(mismatch.status, 409, "Same Idempotency-Key with different payload returns 409");

        // 5. Parallel simultaneous retries with fresh Idempotency-Key create only 1 link
        lockRedis.store.clear();
        const parallelKey = `idem-parallel-${Date.now()}`;
        const parallelPayloads = Array.from({ length: 5 }, () =>
            api("POST", "/api/urls", {
                token,
                headers: { "Idempotency-Key": parallelKey },
                body: { originalUrl: "https://example.com/parallel-idem" },
            })
        );
        const parallelResults = await Promise.all(parallelPayloads);
        const createdCount = parallelResults.filter((r) => r.status === 201 && r.headers.get("idempotency-replayed") === "false").length;
        const allOkOrConflict = parallelResults.every((r) => r.status === 201 || r.status === 409);
        assert(allOkOrConflict, "Parallel idempotent burst only yields 201 or 409");
        assertEq(createdCount, 1, "Parallel idempotent burst creates exactly 1 link");

        const totalAfterParallel = await pool.query(
            "SELECT COUNT(*)::int AS cnt FROM urls WHERE user_id = $1 AND original_url = $2",
            [userId, "https://example.com/parallel-idem"]
        );
        assertEq(totalAfterParallel.rows[0].cnt, 1, "Database has strictly 1 row after parallel retries");

        // 6. Failed request releases lock so same key can be retried after fixing payload
        const retryAfterErrKey = `idem-err-${Date.now()}`;
        const badReq = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": retryAfterErrKey },
            body: { originalUrl: "javascript:alert(1)" },
        });
        assertEq(badReq.status, 400, "Invalid payload returns 400");

        const fixedReq = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": retryAfterErrKey },
            body: { originalUrl: "https://example.com/fixed-after-400" },
        });
        assertEq(fixedReq.status, 201, "Retry with fixed payload succeeds after 400 failure released lock");

        // 7. Expired idempotency key (>24h) permits fresh link creation
        await pool.query(
            `UPDATE idempotency_keys SET expires_at = NOW() - INTERVAL '1 minute'
             WHERE user_id = $1 AND idempotency_key = $2`,
            [userId, key1]
        );
        lockRedis.store.clear();
        const afterExpiry = await api("POST", "/api/urls", {
            token,
            headers: { "Idempotency-Key": key1 },
            body: { originalUrl: "https://example.com/after-expiry" },
        });
        assertEq(afterExpiry.status, 201, "Expired Idempotency-Key is replaced cleanly");
        assert(
            afterExpiry.data?.data?.shortCode !== first.data?.data?.shortCode,
            "Expired key creates a fresh shortCode"
        );
    } finally {
        setRedisClient(prevRedis);
        await pool.query("DELETE FROM idempotency_keys WHERE user_id = $1", [userId]);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id = $1", [userId]);
        await pool.query("DELETE FROM urls WHERE user_id = $1", [userId]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
}

async function testCustomAliasConcurrencyRace() {
    console.log("\n── Concurrent customAlias race test (10 parallel requests) ──");

    const uid = generateTestUid();
    const email = `alias_race_${Date.now()}@example.com`;
    const userRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
         VALUES ($1, $2, $3, 'email', TRUE) RETURNING id`,
        ["Race Tester", email, uid]
    );
    const userId = userRes.rows[0].id;
    const token = createTestToken(uid, email);
    const alias = `race-${Date.now().toString(36)}`;

    const prevRedis = getRedisClient();
    const mock = createLockMockRedis();
    setRedisClient(mock);

    try {
        const requests = Array.from({ length: 10 }, () =>
            api("POST", "/api/urls", {
                token,
                body: {
                    originalUrl: "https://example.com/race-destination",
                    customAlias: alias,
                },
            })
        );
        const results = await Promise.all(requests);
        const created = results.filter((r) => r.status === 201);
        const conflicts = results.filter((r) => r.status === 409);

        assertEq(created.length, 1, "Exactly 1 request wins concurrent customAlias race");
        assertEq(conflicts.length, 9, "Remaining 9 concurrent requests receive 409 Conflict");
        assertEq(mock.store.has(buildLockKey(`alias:${alias}`)), false, "Redis alias lock is cleaned up");

        const dbRows = await pool.query("SELECT COUNT(*)::int AS cnt FROM urls WHERE short_code = $1", [
            alias,
        ]);
        assertEq(dbRows.rows[0].cnt, 1, "Exactly 1 row exists in PostgreSQL for raced alias");
    } finally {
        setRedisClient(prevRedis);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id = $1", [userId]);
        await pool.query("DELETE FROM urls WHERE user_id = $1", [userId]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
}

async function testDatabaseTransactionAtomicity() {
    console.log("\n── Database transactions & moderation rollback checks ──");

    // 1. pool.withTransaction rolls back on thrown error
    const txUid = generateTestUid();
    const txEmail = `tx_unit_${Date.now()}@example.com`;
    let rolledBack = false;
    try {
        await pool.withTransaction(async (tx) => {
            await tx.query(
                `INSERT INTO users (full_name, email, firebase_uid, auth_provider)
                 VALUES ($1, $2, $3, 'email')`,
                ["Rollback User", txEmail, txUid]
            );
            throw new Error("Simulated failure mid-transaction");
        });
    } catch {
        rolledBack = true;
    }
    assert(rolledBack, "pool.withTransaction rethrows error after ROLLBACK");
    const checkUser = await pool.query("SELECT id FROM users WHERE firebase_uid = $1", [txUid]);
    assertEq(checkUser.rows.length, 0, "Inserted row was completely rolled back");

    // 2. Moderation workflow rolls back ALL writes if notification step throws
    const ts = Date.now();
    const adminUid = generateTestUid();
    const ownerUid = generateTestUid();
    const [adminRes, ownerRes] = await Promise.all([
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
             VALUES ($1, $2, $3, 'email', 'admin', TRUE) RETURNING id`,
            ["Tx Admin", `tx_admin_${ts}@example.com`, adminUid]
        ),
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
             VALUES ($1, $2, $3, 'email', TRUE) RETURNING id`,
            ["Tx Owner", `tx_owner_${ts}@example.com`, ownerUid]
        ),
    ]);
    const adminId = adminRes.rows[0].id;
    const ownerId = ownerRes.rows[0].id;
    const code = `txmod${ts.toString(36)}`;
    const urlRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
        [ownerId, code, "https://example.com/tx-mod"]
    );
    const urlId = urlRes.rows[0].id;

    const reportRes = await pool.query(
        `INSERT INTO abuse_reports (short_code, report_category, explanation)
         VALUES ($1, 'spam', 'Transaction atomicity test') RETURNING id`,
        [code]
    );
    const reportId = reportRes.rows[0].id;

    const origNotifCreate = UserNotification.create;
    try {
        UserNotification.create = async () => {
            throw new Error("Simulated notification insert outage");
        };

        // Failure during sendWarning must leave zero moderation_actions & report status='pending'
        let warnFailed = false;
        try {
            await moderationService.sendWarning(reportId, adminId, {
                reason: "Test rollback",
                deadlineDays: 7,
            });
        } catch {
            warnFailed = true;
        }
        assert(warnFailed, "sendWarning surfaces error on notification failure");

        const warnActions = await pool.query(
            "SELECT COUNT(*)::int AS cnt FROM moderation_actions WHERE report_id = $1",
            [reportId]
        );
        const reportAfterWarn = await pool.query("SELECT status FROM abuse_reports WHERE id = $1", [
            reportId,
        ]);
        assertEq(warnActions.rows[0].cnt, 0, "Zero partial moderation_actions left after sendWarning failure");
        assertEq(reportAfterWarn.rows[0].status, "pending", "Abuse report status stays pending after rollback");

        // Failure during deactivateAndNotify must keep urls.is_active = TRUE
        let deactFailed = false;
        try {
            await moderationService.deactivateAndNotify(reportId, adminId, {
                reason: "Test rollback deactivate",
            });
        } catch {
            deactFailed = true;
        }
        assert(deactFailed, "deactivateAndNotify surfaces error on notification failure");

        const urlAfterFail = await pool.query("SELECT is_active FROM urls WHERE id = $1", [urlId]);
        const deactActions = await pool.query(
            "SELECT COUNT(*)::int AS cnt FROM moderation_actions WHERE report_id = $1",
            [reportId]
        );
        assertEq(urlAfterFail.rows[0].is_active, true, "URL stays active after deactivateAndNotify rollback");
        assertEq(deactActions.rows[0].cnt, 0, "Zero partial moderation_actions left after deactivate rollback");
    } finally {
        UserNotification.create = origNotifCreate;
        await pool.query("DELETE FROM user_notifications WHERE user_id = $1", [ownerId]);
        await pool.query("DELETE FROM moderation_actions WHERE report_id = $1", [reportId]);
        await pool.query("DELETE FROM abuse_reports WHERE id = $1", [reportId]);
        await pool.query("DELETE FROM activity_logs WHERE actor_user_id IN ($1, $2)", [adminId, ownerId]);
        await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
        await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [adminId, ownerId]);
    }
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testDistributedLockUnit();
        await testIdempotencyEndToEnd();
        await testCustomAliasConcurrencyRace();
        await testDatabaseTransactionAtomicity();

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
