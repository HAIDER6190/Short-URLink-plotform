const Redis = require("ioredis");

const DEFAULT_CONNECT_TIMEOUT_MS = 5000;

/**
 * Parse and validate REDIS_URL into ioredis connection options.
 * Returns null when REDIS_URL is unset so callers can degrade gracefully.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ url: string, options: import("ioredis").RedisOptions } | null}
 */
function buildRedisConfig(env = process.env) {
    const rawUrl = typeof env.REDIS_URL === "string" ? env.REDIS_URL.trim() : "";
    if (!rawUrl) {
        return null;
    }

    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new Error(
            "Invalid REDIS_URL: must be a valid redis:// or rediss:// connection string."
        );
    }

    if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") {
        throw new Error(
            `Unsupported REDIS_URL protocol "${parsed.protocol}". Expected redis:// or rediss://.`
        );
    }

    const connectTimeout = parseInt(
        env.REDIS_CONNECT_TIMEOUT_MS || String(DEFAULT_CONNECT_TIMEOUT_MS),
        10
    );

    /** @type {import("ioredis").RedisOptions} */
    const options = {
        connectTimeout:
            Number.isInteger(connectTimeout) && connectTimeout > 0
                ? connectTimeout
                : DEFAULT_CONNECT_TIMEOUT_MS,
        // Fast failure on hot paths so redirects fall back to PostgreSQL instead of hanging
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: false,
        retryStrategy(times) {
            if (times > 10) return null;
            return Math.min(times * 250, 3000);
        },
    };

    if (parsed.protocol === "rediss:") {
        options.tls = {
            rejectUnauthorized: env.REDIS_TLS_REJECT_UNAUTHORIZED !== "false",
        };
    }

    return { url: rawUrl, options };
}

/**
 * Create a configured ioredis client (or null when REDIS_URL is unset).
 */
function createRedisClient(env = process.env) {
    const config = buildRedisConfig(env);
    if (!config) {
        return null;
    }

    const client = new Redis(config.url, config.options);

    // Prevent unhandled 'error' events from crashing Node
    client.on("error", (err) => {
        if (env.NODE_ENV !== "test") {
            console.error("[redis] Connection error:", err.message);
        }
    });

    return client;
}

let singletonClient = undefined;

/**
 * Return the shared Redis client instance (null when REDIS_URL is unset).
 */
function getRedisClient() {
    if (singletonClient === undefined) {
        singletonClient = createRedisClient(process.env);
    }
    return singletonClient;
}

/**
 * Override the shared Redis client (primarily for isolated tests).
 */
function setRedisClient(clientOrNull) {
    singletonClient = clientOrNull;
}

function isRedisConfigured(env = process.env) {
    return Boolean(typeof env.REDIS_URL === "string" && env.REDIS_URL.trim());
}

function isRedisReady() {
    const client = getRedisClient();
    return Boolean(client && client.status === "ready");
}

/**
 * Ping Redis with a short status payload suitable for /health checks.
 */
async function pingRedis() {
    const client = getRedisClient();
    if (!client) {
        return { configured: false, status: "disabled" };
    }

    if (client.status !== "ready") {
        return { configured: true, status: "degraded", connectionStatus: client.status };
    }

    const startedAt = Date.now();
    try {
        const reply = await client.ping();
        return {
            configured: true,
            status: reply === "PONG" ? "up" : "degraded",
            latencyMs: Date.now() - startedAt,
        };
    } catch {
        return { configured: true, status: "degraded" };
    }
}

async function closeRedis() {
    if (!singletonClient) {
        singletonClient = undefined;
        return;
    }

    const client = singletonClient;
    singletonClient = undefined;

    try {
        if (typeof client.quit === "function" && client.status !== "end") {
            await client.quit();
        }
    } catch {
        if (typeof client.disconnect === "function") {
            client.disconnect();
        }
    }
}

module.exports = {
    buildRedisConfig,
    createRedisClient,
    getRedisClient,
    setRedisClient,
    isRedisConfigured,
    isRedisReady,
    pingRedis,
    closeRedis,
};
