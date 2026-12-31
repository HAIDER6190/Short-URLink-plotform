/**
 * Phase 3 Reliability Suite — Background Job Retry Mechanism & Dead-Letter Queue (DLQ)
 *
 * Covers:
 *  1. computeBackoffMs exponential backoff + upper-bound clamping
 *  2. Automatic transient retry recovery (2 failures -> 3rd attempt succeeds, 0 DLQ rows)
 *  3. Max attempts exhausted -> atomic transition to dead_letter_jobs + Admin DLQ inspect & replay
 *  4. NonRetryableJobError moves straight to DLQ on attempt 1 without wasting retries
 *  5. Authorization: customer gets 403 on /api/admin/jobs/dlq and replay
 *  6. Non-blocking redirect enqueues record_click and persists url_clicks via jobWorker without raw UA/IP
 *
 * Run: node tests/retryDlqPhase3.test.js
 */

const { startTestServer } = require("./helpers/testServer");
const pool = require("../src/config/db");
const {
    computeBackoffMs,
    enqueueJob,
    NonRetryableJobError,
} = require("../src/queue/queueAdapter");
const {
    registerHandler,
    unregisterHandler,
} = require("../src/queue/jobHandlers");
const {
    processDueJobs,
    setRetryTimingForTest,
    resetRetryTiming,
} = require("../src/queue/jobWorker");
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

async function testBackoffUnit() {
    console.log("\n── Exponential backoff calculation checks ──");

    const d1 = computeBackoffMs(1, { baseDelayMs: 1000, maxDelayMs: 60000, jitterRatio: 0 });
    const d2 = computeBackoffMs(2, { baseDelayMs: 1000, maxDelayMs: 60000, jitterRatio: 0 });
    const d3 = computeBackoffMs(3, { baseDelayMs: 1000, maxDelayMs: 60000, jitterRatio: 0 });
    const dCap = computeBackoffMs(10, { baseDelayMs: 1000, maxDelayMs: 60000, jitterRatio: 0 });

    assertEq(d1, 1000, "Attempt 1 base delay is 1000ms");
    assertEq(d2, 2000, "Attempt 2 exponential delay doubles to 2000ms");
    assertEq(d3, 4000, "Attempt 3 exponential delay doubles to 4000ms");
    assertEq(dCap, 60000, "High attempt delay clamps at maxDelayMs (60000ms)");
}

async function testRetryRecovery() {
    console.log("\n── Automatic transient retry recovery checks ──");

    const jobType = `test_transient_${Date.now()}`;
    let callCount = 0;

    registerHandler(jobType, async (payload) => {
        callCount += 1;
        if (callCount < 3) {
            throw new Error(`Transient failure #${callCount} for ${payload.tag}`);
        }
        return { recoveredOn: callCount };
    });

    setRetryTimingForTest({ baseDelayMs: 10, maxDelayMs: 50 });

    try {
        const job = await enqueueJob(
            jobType,
            { tag: "retry-ok" },
            { maxAttempts: 4, wakeWorker: false }
        );

        await processDueJobs();
        let row = (await pool.query("SELECT * FROM background_jobs WHERE id = $1", [job.id])).rows[0];
        assertEq(row.status, "pending", "After failure #1, job stays pending for retry");
        assertEq(row.attempts, 1, "Attempt count incremented to 1");
        assert(/Transient failure #1/.test(row.last_error), "Records last_error after attempt 1");

        await new Promise((r) => setTimeout(r, 40));
        await processDueJobs();
        row = (await pool.query("SELECT * FROM background_jobs WHERE id = $1", [job.id])).rows[0];
        assertEq(row.status, "pending", "After failure #2, job stays pending for retry #2");
        assertEq(row.attempts, 2, "Attempt count incremented to 2");

        await new Promise((r) => setTimeout(r, 60));
        await processDueJobs();
        row = (await pool.query("SELECT * FROM background_jobs WHERE id = $1", [job.id])).rows[0];
        assertEq(row.status, "completed", "3rd attempt succeeds and marks job completed");
        assert(Boolean(row.completed_at), "completed_at timestamp populated");

        const dlqRows = await pool.query("SELECT * FROM dead_letter_jobs WHERE job_type = $1", [jobType]);
        assertEq(dlqRows.rows.length, 0, "Recovered job creates 0 dead-letter entries");
    } finally {
        resetRetryTiming();
        unregisterHandler(jobType);
        await pool.query("DELETE FROM background_jobs WHERE job_type = $1", [jobType]);
    }
}

async function testExhaustedRetriesToDlqAndReplay() {
    console.log("\n── Dead-Letter Queue transition, Admin inspection & replay checks ──");

    const ts = Date.now();
    const adminUid = generateTestUid();
    const custUid = generateTestUid();
    const adminEmail = `dlq_admin_${ts}@example.com`;
    const custEmail = `dlq_cust_${ts}@example.com`;

    const [aRes, cRes] = await Promise.all([
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
             VALUES ($1, $2, $3, 'email', 'admin', TRUE) RETURNING id`,
            ["DLQ Admin", adminEmail, adminUid]
        ),
        pool.query(
            `INSERT INTO users (full_name, email, firebase_uid, auth_provider, role, email_verified)
             VALUES ($1, $2, $3, 'email', 'user', TRUE) RETURNING id`,
            ["DLQ Customer", custEmail, custUid]
        ),
    ]);
    const adminId = aRes.rows[0].id;
    const custId = cRes.rows[0].id;
    const adminToken = createTestToken(adminUid, adminEmail);
    const custToken = createTestToken(custUid, custEmail);

    const jobType = `test_dlq_${ts}`;
    const permJobType = `test_nonretry_${ts}`;
    let shouldFail = true;
    let replayedDelivered = false;

    registerHandler(jobType, async () => {
        if (shouldFail) {
            throw new Error("Downstream outage");
        }
        replayedDelivered = true;
    });

    let permCalls = 0;
    registerHandler(permJobType, async () => {
        permCalls += 1;
        throw new NonRetryableJobError("Malformed unrecoverable payload");
    });

    setRetryTimingForTest({ baseDelayMs: 5, maxDelayMs: 20 });

    try {
        // 1. Exhaust retries -> moves to dead_letter_jobs
        const job = await enqueueJob(jobType, { item: "dlq-1" }, { maxAttempts: 2, wakeWorker: false });
        await processDueJobs(); // attempt 1 fails -> retry scheduled
        await new Promise((r) => setTimeout(r, 25));
        await processDueJobs(); // attempt 2 fails -> moved to DLQ

        const activeCheck = await pool.query("SELECT * FROM background_jobs WHERE id = $1", [job.id]);
        assertEq(activeCheck.rows.length, 0, "Exhausted job removed from active background_jobs");

        const dlqCheck = await pool.query("SELECT * FROM dead_letter_jobs WHERE original_job_id = $1", [
            job.id,
        ]);
        assertEq(dlqCheck.rows.length, 1, "Exhausted job persisted in dead_letter_jobs");
        const dlqId = dlqCheck.rows[0].id;
        assertEq(dlqCheck.rows[0].attempts, 2, "DLQ records final attempt count (2)");
        assertEq(dlqCheck.rows[0].last_error, "Downstream outage", "DLQ preserves last error");

        // 2. NonRetryableJobError jumps directly to DLQ on attempt 1
        const permJob = await enqueueJob(
            permJobType,
            { bad: true },
            { maxAttempts: 4, wakeWorker: false }
        );
        await processDueJobs();
        assertEq(permCalls, 1, "NonRetryableJobError stops after single attempt without retrying");
        const permDlq = await pool.query(
            "SELECT * FROM dead_letter_jobs WHERE original_job_id = $1",
            [permJob.id]
        );
        assertEq(permDlq.rows.length, 1, "Permanent error moved directly to DLQ");

        // 3. Non-admin customer blocked on DLQ endpoints (403)
        const custList = await api("GET", "/api/admin/jobs/dlq", { token: custToken });
        assertEq(custList.status, 403, "Non-admin gets 403 on GET /api/admin/jobs/dlq");
        const custReplay = await api("POST", `/api/admin/jobs/dlq/${dlqId}/replay`, {
            token: custToken,
        });
        assertEq(custReplay.status, 403, "Non-admin gets 403 on DLQ replay");

        // 4. Admin lists DLQ filtered by jobType
        const adminList = await api(
            "GET",
            `/api/admin/jobs/dlq?pendingOnly=true&jobType=${encodeURIComponent(jobType)}`,
            { token: adminToken }
        );
        assertEq(adminList.status, 200, "Admin GET /api/admin/jobs/dlq returns 200");
        assertEq(adminList.data?.data?.length, 1, "Admin DLQ filter returns the failed job");
        assertEq(adminList.data?.data?.[0]?.id, dlqId, "Listed DLQ ID matches");

        // 5. Fix underlying issue and replay via Admin API
        shouldFail = false;
        const replayRes = await api("POST", `/api/admin/jobs/dlq/${dlqId}/replay`, {
            token: adminToken,
        });
        assertEq(replayRes.status, 200, "Admin replay returns 200");
        const requeuedJobId = replayRes.data?.data?.requeuedJob?.id;
        assert(Boolean(requeuedJobId), "Replay creates new active background job ID");

        // Allow in-process worker / processDueJobs to complete the replayed job
        await new Promise((r) => setTimeout(r, 80));
        await processDueJobs();
        assertEq(replayedDelivered, true, "Replayed job executed handler successfully");

        const replayedJobRow = (
            await pool.query("SELECT status FROM background_jobs WHERE id = $1", [requeuedJobId])
        ).rows[0];
        assertEq(replayedJobRow?.status, "completed", "Replayed background job marked completed");

        const updatedDlqRow = (
            await pool.query("SELECT * FROM dead_letter_jobs WHERE id = $1", [dlqId])
        ).rows[0];
        assert(Boolean(updatedDlqRow.replayed_at), "DLQ row stamps replayed_at");
        assertEq(String(updatedDlqRow.replayed_by), String(adminId), "DLQ row stamps replayed_by");

        // 6. Replaying same DLQ entry twice returns 409 Conflict
        const duplicateReplay = await api("POST", `/api/admin/jobs/dlq/${dlqId}/replay`, {
            token: adminToken,
        });
        assertEq(duplicateReplay.status, 409, "Replaying an already replayed DLQ job returns 409");

        // 7. Missing DLQ ID -> 404
        const missingReplay = await api("POST", "/api/admin/jobs/dlq/99999999/replay", {
            token: adminToken,
        });
        assertEq(missingReplay.status, 404, "Missing DLQ ID returns 404");
    } finally {
        resetRetryTiming();
        unregisterHandler(jobType);
        unregisterHandler(permJobType);
        await pool.query("DELETE FROM dead_letter_jobs WHERE job_type IN ($1, $2)", [
            jobType,
            permJobType,
        ]);
        await pool.query("DELETE FROM background_jobs WHERE job_type IN ($1, $2)", [
            jobType,
            permJobType,
        ]);
        await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [adminId, custId]);
    }
}

async function testRedirectClickEnqueuedAndProcessed() {
    console.log("\n── Redirect enqueues record_click cleanly via background worker ──");

    const uid = generateTestUid();
    const email = `queue_click_${Date.now()}@example.com`;
    const uRes = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified)
         VALUES ($1, $2, $3, 'email', TRUE) RETURNING id`,
        ["Queue Click Tester", email, uid]
    );
    const userId = uRes.rows[0].id;
    const code = `qclk${Date.now().toString(36)}`;
    const linkRes = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id`,
        [userId, code, "https://example.com/queued-click"]
    );
    const urlId = linkRes.rows[0].id;

    try {
        const res = await fetch(`${BASE}/${code}?via=qr`, {
            method: "GET",
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1",
            },
            redirect: "manual",
        });
        assertEq(res.status, 302, "Redirect returns 302 immediately");

        await new Promise((r) => setTimeout(r, 150));

        const clickRes = await pool.query(
            "SELECT * FROM url_clicks WHERE url_id = $1 ORDER BY id DESC LIMIT 1",
            [urlId]
        );
        assertEq(clickRes.rows.length, 1, "Queued record_click job persisted click in url_clicks");
        assertEq(clickRes.rows[0].access_method, "qr", "Preserved QR access method");
        assertEq(clickRes.rows[0].device_type, "Mobile", "Classified device_type cleanly");

        const jobCheck = await pool.query(
            `SELECT * FROM background_jobs
             WHERE job_type = 'record_click' AND (payload->>'urlId')::bigint = $1`,
            [urlId]
        );
        assertEq(jobCheck.rows.length, 1, "Durable background_jobs row tracked redirect click");
        assertEq(jobCheck.rows[0].status, "completed", "record_click job marked completed");
        assertEq(
            "userAgent" in (jobCheck.rows[0].payload || {}),
            false,
            "Raw User-Agent is never persisted inside background_jobs payload"
        );
    } finally {
        await pool.query(
            `DELETE FROM background_jobs WHERE job_type = 'record_click' AND (payload->>'urlId')::bigint = $1`,
            [urlId]
        );
        await pool.query("DELETE FROM url_clicks WHERE url_id = $1", [urlId]);
        await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
        await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        // Run unit + deterministic step-by-step retry test before starting background poll timer
        await testBackoffUnit();
        await testRetryRecovery();

        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testExhaustedRetriesToDlqAndReplay();
        await testRedirectClickEnqueuedAndProcessed();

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
