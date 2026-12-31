const crypto = require("crypto");
const IdempotencyKey = require("../models/idempotencyKey");
const { getRedisClient } = require("../config/redis");

const IDEMPOTENCY_CACHE_PREFIX = "shortlink:idem:";
const IDEMPOTENCY_TTL_SECONDS = 86400; // 24 hours
const MAX_KEY_LENGTH = 128;

function buildRedisIdempotencyKey(userId, key) {
    return `${IDEMPOTENCY_CACHE_PREFIX}${userId}:${key}`;
}

function hashUrlCreationPayload(body = {}) {
    const normalized = {
        originalUrl: typeof body.originalUrl === "string" ? body.originalUrl.trim() : body.originalUrl ?? null,
        customAlias:
            typeof body.customAlias === "string" && body.customAlias.trim() !== ""
                ? body.customAlias.trim().toLowerCase()
                : null,
        expiresAt:
            body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== ""
                ? String(body.expiresAt).trim()
                : null,
        folderId:
            body.folderId !== undefined && body.folderId !== null && body.folderId !== ""
                ? String(body.folderId).trim()
                : null,
    };

    return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

async function readRedisIdempotency(userId, key) {
    const client = getRedisClient();
    if (!client || client.status !== "ready") return null;

    try {
        const raw = await client.get(buildRedisIdempotencyKey(userId, key));
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

async function writeRedisIdempotency(userId, key, entry) {
    const client = getRedisClient();
    if (!client || client.status !== "ready") return false;

    try {
        await client.set(
            buildRedisIdempotencyKey(userId, key),
            JSON.stringify(entry),
            "EX",
            IDEMPOTENCY_TTL_SECONDS
        );
        return true;
    } catch {
        return false;
    }
}

function sendConflict(res, message) {
    return res.status(409).json({
        success: false,
        error: message,
    });
}

function replayResponse(res, { responseStatus, responseBody }) {
    res.set("Idempotency-Replayed", "true");
    return res.status(responseStatus).json(responseBody);
}

/**
 * Middleware enforcing optional Idempotency-Key deduplication on URL creation.
 * - Unset header: passes straight through cleanly (zero overhead/change for legacy clients).
 * - Matching completed key + matching request hash: replays exact stored 2xx response
 *   with `Idempotency-Replayed: true`.
 * - Matching key + differing payload: returns 409 Conflict.
 * - Racing concurrent retry while original request is in progress: returns 409 Conflict.
 * - Failed execution (4xx/5xx or thrown error): deletes the in-progress lock so retries work.
 */
async function idempotentUrlCreation(req, res, next) {
    const rawKey = req.get("Idempotency-Key");
    if (rawKey === undefined || rawKey === null) {
        return next();
    }

    const key = String(rawKey).trim();
    if (!key) {
        return res.status(400).json({
            error: "Idempotency-Key header cannot be empty.",
        });
    }
    if (key.length > MAX_KEY_LENGTH) {
        return res.status(400).json({
            error: `Idempotency-Key must be at most ${MAX_KEY_LENGTH} characters.`,
        });
    }

    const userId = req.user?.id;
    if (!userId) {
        return next();
    }

    const requestHash = hashUrlCreationPayload(req.body);

    try {
        // 1. Redis hot cache fast path
        const cached = await readRedisIdempotency(userId, key);
        if (cached) {
            if (cached.requestHash !== requestHash) {
                return sendConflict(
                    res,
                    "Idempotency-Key was already used with different request parameters."
                );
            }
            return replayResponse(res, cached);
        }

        // 2. Authoritative PostgreSQL atomic claim
        const claim = await IdempotencyKey.acquire({
            userId,
            key,
            requestHash,
            ttlSeconds: IDEMPOTENCY_TTL_SECONDS,
        });

        if (claim.state === "existing") {
            const existing = claim.record;
            if (!existing) {
                return sendConflict(
                    res,
                    "Request with this Idempotency-Key is already in progress. Please retry shortly."
                );
            }

            if (existing.request_hash !== requestHash) {
                return sendConflict(
                    res,
                    "Idempotency-Key was already used with different request parameters."
                );
            }

            if (existing.status === "completed" && existing.response_body) {
                const replayEntry = {
                    requestHash: existing.request_hash,
                    responseStatus: existing.response_status || 201,
                    responseBody: existing.response_body,
                };
                writeRedisIdempotency(userId, key, replayEntry).catch(() => {});
                return replayResponse(res, replayEntry);
            }

            return sendConflict(
                res,
                "Request with this Idempotency-Key is already in progress. Please retry shortly."
            );
        }

        // 3. Slot acquired — intercept final JSON response and cleanup if aborted/errored
        let finalized = false;

        const originalJson = res.json.bind(res);
        res.json = function interceptedJson(body) {
            if (finalized) {
                return originalJson(body);
            }
            finalized = true;

            const statusCode = res.statusCode || 200;

            if (statusCode >= 200 && statusCode < 300) {
                const completedEntry = {
                    requestHash,
                    responseStatus: statusCode,
                    responseBody: body,
                };

                // Persist completion BEFORE sending 2xx response so an immediate retry
                // never races against a still-'in_progress' database row.
                IdempotencyKey.markCompleted({
                    userId,
                    key,
                    responseStatus: statusCode,
                    responseBody: body,
                })
                    .then(() => writeRedisIdempotency(userId, key, completedEntry))
                    .catch((err) => {
                        console.error(
                            "[idempotency] Failed to save completed response:",
                            err.message
                        );
                    })
                    .finally(() => {
                        res.set("Idempotency-Replayed", "false");
                        originalJson(body);
                    });

                return res;
            }

            IdempotencyKey.releaseInProgress(userId, key)
                .catch(() => {})
                .finally(() => {
                    originalJson(body);
                });

            return res;
        };

        res.on("close", () => {
            if (!finalized && !res.writableEnded) {
                finalized = true;
                IdempotencyKey.releaseInProgress(userId, key).catch(() => {});
            }
        });

        return next();
    } catch (error) {
        await IdempotencyKey.releaseInProgress(userId, key).catch(() => {});
        return next(error);
    }
}

module.exports = {
    IDEMPOTENCY_CACHE_PREFIX,
    IDEMPOTENCY_TTL_SECONDS,
    hashUrlCreationPayload,
    idempotentUrlCreation,
};
