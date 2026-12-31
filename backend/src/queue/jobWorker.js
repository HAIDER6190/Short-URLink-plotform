const JobQueue = require("../models/jobQueue");
const {
    computeBackoffMs,
    registerEnqueueListener,
    NonRetryableJobError,
} = require("./queueAdapter");
const { getHandler } = require("./jobHandlers");

const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_BATCH_SIZE = 10;

let pollTimer = null;
let workerRunning = false;
let drainPromise = null;
let rerunRequested = false;
let unsubscribeListener = null;
let retryBaseDelayMs = Number(process.env.JOB_RETRY_BASE_MS || 1000);
let retryMaxDelayMs = Number(process.env.JOB_RETRY_MAX_MS || 60000);

function setRetryTimingForTest({ baseDelayMs, maxDelayMs } = {}) {
    if (typeof baseDelayMs === "number") retryBaseDelayMs = baseDelayMs;
    if (typeof maxDelayMs === "number") retryMaxDelayMs = maxDelayMs;
}

function resetRetryTiming() {
    retryBaseDelayMs = Number(process.env.JOB_RETRY_BASE_MS || 1000);
    retryMaxDelayMs = Number(process.env.JOB_RETRY_MAX_MS || 60000);
}

/**
 * Execute one claimed job and either complete, schedule exponential retry,
 * or transition permanently failed jobs to dead_letter_jobs.
 */
async function executeJob(job) {
    const handler = getHandler(job.job_type);
    const nextAttempt = Number(job.attempts || 0) + 1;

    if (!handler) {
        const dlq = await JobQueue.moveToDeadLetter({
            job,
            attempts: nextAttempt,
            errorMessage: `No registered handler for job_type "${job.job_type}".`,
        });
        return { outcome: "dlq", deadLetterJob: dlq };
    }

    try {
        await handler(job.payload || {}, job);
        const completed = await JobQueue.markCompleted(job.id);
        return { outcome: "completed", job: completed };
    } catch (err) {
        const isPermanent = Boolean(err?.nonRetryable || err instanceof NonRetryableJobError);
        const maxAttempts = Number(job.max_attempts || 4);

        if (isPermanent || nextAttempt >= maxAttempts) {
            const dlq = await JobQueue.moveToDeadLetter({
                job,
                attempts: nextAttempt,
                errorMessage: err?.message || "Job execution failed",
                errorStack: err?.stack || null,
            });
            return { outcome: "dlq", deadLetterJob: dlq };
        }

        const delayMs = computeBackoffMs(nextAttempt, {
            baseDelayMs: retryBaseDelayMs,
            maxDelayMs: retryMaxDelayMs,
        });
        const retried = await JobQueue.scheduleRetry({
            jobId: job.id,
            attempts: nextAttempt,
            errorMessage: err?.message || "Job execution failed",
            delayMs,
        });
        return { outcome: "retried", job: retried, delayMs };
    }
}

/**
 * Claim and process due pending jobs until the queue has no more due work
 * (up to safety iteration limit per drain pass).
 */
async function processDueJobs({ batchSize = DEFAULT_BATCH_SIZE } = {}) {
    const summary = { processed: 0, completed: 0, retried: 0, dlq: 0 };

    while (true) {
        let batch;
        try {
            batch = await JobQueue.claimDueBatch(batchSize);
        } catch (err) {
            if (process.env.NODE_ENV !== "test") {
                console.error("[jobWorker] Failed to claim job batch:", err.message);
            }
            break;
        }

        if (!batch || batch.length === 0) {
            break;
        }

        for (const job of batch) {
            const result = await executeJob(job);
            summary.processed += 1;
            if (result.outcome === "completed") summary.completed += 1;
            else if (result.outcome === "retried") summary.retried += 1;
            else if (result.outcome === "dlq") summary.dlq += 1;
        }
    }

    return summary;
}

/**
 * Coalesced drain runner so concurrent wakeups never spawn overlapping loops,
 * while guaranteeing new arrivals during a pass still get picked up.
 */
function triggerDrain() {
    if (!workerRunning) {
        return Promise.resolve({ processed: 0, completed: 0, retried: 0, dlq: 0 });
    }

    if (drainPromise) {
        rerunRequested = true;
        return drainPromise;
    }

    drainPromise = (async () => {
        let latestSummary = { processed: 0, completed: 0, retried: 0, dlq: 0 };
        do {
            rerunRequested = false;
            const res = await processDueJobs();
            latestSummary.processed += res.processed;
            latestSummary.completed += res.completed;
            latestSummary.retried += res.retried;
            latestSummary.dlq += res.dlq;
        } while (workerRunning && rerunRequested);
        return latestSummary;
    })().finally(() => {
        drainPromise = null;
    });

    return drainPromise;
}

function startWorker({ pollIntervalMs = DEFAULT_POLL_INTERVAL_MS } = {}) {
    if (workerRunning) {
        return;
    }

    workerRunning = true;

    unsubscribeListener = registerEnqueueListener(() => {
        if (!workerRunning) return;
        setImmediate(() => {
            triggerDrain().catch(() => {});
        });
    });

    pollTimer = setInterval(() => {
        if (!workerRunning) return;
        triggerDrain().catch(() => {});
    }, pollIntervalMs);

    if (typeof pollTimer.unref === "function") {
        pollTimer.unref();
    }

    // Drain any jobs left pending from a previous run
    setImmediate(() => {
        if (workerRunning) {
            triggerDrain().catch(() => {});
        }
    });
}

async function stopWorker() {
    workerRunning = false;

    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }

    if (unsubscribeListener) {
        unsubscribeListener();
        unsubscribeListener = null;
    }

    if (drainPromise) {
        await drainPromise.catch(() => {});
    }
}

module.exports = {
    startWorker,
    stopWorker,
    processDueJobs,
    triggerDrain,
    executeJob,
    setRetryTimingForTest,
    resetRetryTiming,
};
