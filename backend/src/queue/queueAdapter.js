const JobQueue = require("../models/jobQueue");
const { getRedisClient } = require("../config/redis");

const REDIS_JOB_QUEUE_KEY = "shortlink:queue:jobs";
const DEFAULT_BASE_RETRY_DELAY_MS = 1000;
const DEFAULT_MAX_RETRY_DELAY_MS = 60000;

/**
 * Error subclass signaling a permanent / non-retryable failure that should
 * move straight to the Dead-Letter Queue without wasting retry attempts.
 */
class NonRetryableJobError extends Error {
    constructor(message) {
        super(message);
        this.name = "NonRetryableJobError";
        this.nonRetryable = true;
    }
}

/**
 * Bounded exponential backoff with 0–20% jitter.
 * Attempt 1 -> ~1s, Attempt 2 -> ~2s, Attempt 3 -> ~4s, etc.
 */
function computeBackoffMs(
    attempt,
    {
        baseDelayMs = DEFAULT_BASE_RETRY_DELAY_MS,
        maxDelayMs = DEFAULT_MAX_RETRY_DELAY_MS,
        jitterRatio = 0.2,
    } = {}
) {
    const safeAttempt = Math.max(1, Number(attempt) || 1);
    const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, safeAttempt - 1));
    const jitter = jitterRatio > 0 ? Math.floor(Math.random() * expDelay * jitterRatio) : 0;
    return Math.min(maxDelayMs, Math.round(expDelay + jitter));
}

const enqueueListeners = new Set();

function registerEnqueueListener(fn) {
    if (typeof fn === "function") {
        enqueueListeners.add(fn);
    }
    return () => enqueueListeners.delete(fn);
}

/**
 * Persist a background job in PostgreSQL and notify Redis + active worker.
 * This transport abstraction keeps producers decoupled from RabbitMQ/Redis/PG internals.
 */
async function enqueueJob(
    jobType,
    payload = {},
    { maxAttempts = 4, delayMs = 0, wakeWorker = true } = {}
) {
    const job = await JobQueue.enqueue({
        jobType,
        payload,
        maxAttempts,
        delayMs,
    });

    // Optional Redis list signal for external/worker coordination
    const redis = getRedisClient();
    if (redis && redis.status === "ready" && typeof redis.lpush === "function") {
        redis
            .lpush(REDIS_JOB_QUEUE_KEY, String(job.id))
            .catch(() => {});
    }

    if (wakeWorker && delayMs <= 0) {
        for (const listener of enqueueListeners) {
            try {
                listener(job);
            } catch {
                // ignore listener wakeup failures
            }
        }
    }

    return job;
}

module.exports = {
    REDIS_JOB_QUEUE_KEY,
    DEFAULT_BASE_RETRY_DELAY_MS,
    DEFAULT_MAX_RETRY_DELAY_MS,
    NonRetryableJobError,
    computeBackoffMs,
    registerEnqueueListener,
    enqueueJob,
};
