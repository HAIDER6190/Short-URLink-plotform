const { getRedisClient } = require("../config/redis");

const URL_CACHE_PREFIX = "shortlink:url:";
const DEFAULT_URL_CACHE_TTL_SECONDS = 300;

const cacheStats = {
    hits: 0,
    misses: 0,
    sets: 0,
    invalidations: 0,
    errors: 0,
};

function buildUrlCacheKey(shortCode) {
    return `${URL_CACHE_PREFIX}${shortCode}`;
}

/**
 * Compute cache TTL in seconds, capping at expires_at when an expiration is set.
 * Returns 0 if the link is already expired or inactive.
 */
function computeCacheTtlSeconds(urlRecord, maxTtlSeconds = DEFAULT_URL_CACHE_TTL_SECONDS) {
    if (!urlRecord || !urlRecord.is_active) {
        return 0;
    }

    if (!urlRecord.expires_at) {
        return maxTtlSeconds;
    }

    const remainingSeconds = Math.floor(
        (new Date(urlRecord.expires_at).getTime() - Date.now()) / 1000
    );

    if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) {
        return 0;
    }

    return Math.min(maxTtlSeconds, remainingSeconds);
}

/**
 * Look up a short URL in Redis. Returns null on miss, disabled Redis, or error.
 */
async function getCachedUrl(shortCode, client = getRedisClient()) {
    if (!client || !shortCode || client.status !== "ready") {
        return null;
    }

    try {
        const raw = await client.get(buildUrlCacheKey(shortCode));
        if (!raw) {
            cacheStats.misses += 1;
            return null;
        }

        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.id || !parsed.original_url) {
            cacheStats.misses += 1;
            return null;
        }

        cacheStats.hits += 1;
        return parsed;
    } catch {
        cacheStats.errors += 1;
        return null;
    }
}

/**
 * Cache an active, non-expired URL record in Redis.
 */
async function setCachedUrl(urlRecord, client = getRedisClient()) {
    if (!client || !urlRecord?.short_code || client.status !== "ready") {
        return false;
    }

    const ttl = computeCacheTtlSeconds(urlRecord);
    if (ttl <= 0) {
        return false;
    }

    const payload = {
        id: urlRecord.id,
        short_code: urlRecord.short_code,
        original_url: urlRecord.original_url,
        expires_at: urlRecord.expires_at || null,
        is_active: Boolean(urlRecord.is_active),
        user_id: urlRecord.user_id,
        is_custom_alias: Boolean(urlRecord.is_custom_alias),
        folder_id: urlRecord.folder_id || null,
    };

    try {
        await client.set(
            buildUrlCacheKey(urlRecord.short_code),
            JSON.stringify(payload),
            "EX",
            ttl
        );
        cacheStats.sets += 1;
        return true;
    } catch {
        cacheStats.errors += 1;
        return false;
    }
}

/**
 * Remove a cached URL entry immediately (e.g., on deactivation).
 */
async function invalidateCachedUrl(shortCode, client = getRedisClient()) {
    if (!client || !shortCode || client.status !== "ready") {
        return false;
    }

    try {
        await client.del(buildUrlCacheKey(shortCode));
        cacheStats.invalidations += 1;
        return true;
    } catch {
        cacheStats.errors += 1;
        return false;
    }
}

function getCacheStats() {
    return { ...cacheStats };
}

function resetCacheStats() {
    cacheStats.hits = 0;
    cacheStats.misses = 0;
    cacheStats.sets = 0;
    cacheStats.invalidations = 0;
    cacheStats.errors = 0;
}

module.exports = {
    URL_CACHE_PREFIX,
    DEFAULT_URL_CACHE_TTL_SECONDS,
    buildUrlCacheKey,
    computeCacheTtlSeconds,
    getCachedUrl,
    setCachedUrl,
    invalidateCachedUrl,
    getCacheStats,
    resetCacheStats,
};
