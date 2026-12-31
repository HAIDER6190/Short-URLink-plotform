const crypto = require("crypto");
const { getRedisClient } = require("../config/redis");

const LOCK_PREFIX = "shortlink:lock:";
const DEFAULT_LOCK_TTL_MS = 5000;

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
`;

function createLockError(message, statusCode = 409) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function buildLockKey(name) {
    return `${LOCK_PREFIX}${name}`;
}

/**
 * Attempt to acquire a short-lived Redis mutex via SET NX PX.
 * Returns:
 * - `{ acquired: true, token, redisKey, client }` when lock is held
 * - `{ acquired: false, reason: "busy" }` when another request holds the lock
 * - `{ acquired: true, bypassed: true, reason: "redis_unavailable" }` when Redis is disabled/not ready
 */
async function acquireLock(name, ttlMs = DEFAULT_LOCK_TTL_MS, client = getRedisClient()) {
    if (!client || client.status !== "ready") {
        return { acquired: true, bypassed: true, reason: "redis_unavailable" };
    }

    const redisKey = buildLockKey(name);
    const token = crypto.randomUUID();

    try {
        const result = await client.set(redisKey, token, "NX", "PX", ttlMs);
        if (result !== "OK") {
            return { acquired: false, reason: "busy" };
        }
        return { acquired: true, bypassed: false, token, redisKey, client };
    } catch {
        // Degrade gracefully on Redis errors — PostgreSQL constraints remain authoritative
        return { acquired: true, bypassed: true, reason: "redis_error" };
    }
}

/**
 * Release a previously acquired Redis lock only if our unique token still matches.
 */
async function releaseLock(lockHandle) {
    if (!lockHandle || lockHandle.bypassed || !lockHandle.client) {
        return false;
    }

    try {
        if (typeof lockHandle.client.eval === "function") {
            const deleted = await lockHandle.client.eval(
                RELEASE_LOCK_LUA,
                1,
                lockHandle.redisKey,
                lockHandle.token
            );
            return Number(deleted) === 1;
        }

        // Minimal mock-client fallback without Lua eval support
        const current = await lockHandle.client.get(lockHandle.redisKey);
        if (current === lockHandle.token) {
            await lockHandle.client.del(lockHandle.redisKey);
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

/**
 * Execute `work()` while holding a short-lived Redis lock, failing fast with
 * a 409 Conflict error when another caller already holds the lock.
 */
async function withDistributedLock(
    name,
    ttlMs = DEFAULT_LOCK_TTL_MS,
    work,
    {
        conflictMessage = "Resource is currently locked by another concurrent request.",
        conflictStatusCode = 409,
        client = getRedisClient(),
    } = {}
) {
    const lock = await acquireLock(name, ttlMs, client);
    if (!lock.acquired) {
        throw createLockError(conflictMessage, conflictStatusCode);
    }

    try {
        return await work();
    } finally {
        await releaseLock(lock);
    }
}

module.exports = {
    LOCK_PREFIX,
    DEFAULT_LOCK_TTL_MS,
    RELEASE_LOCK_LUA,
    buildLockKey,
    acquireLock,
    releaseLock,
    withDistributedLock,
};
