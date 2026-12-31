const rateLimit = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const { getRedisClient } = require("../config/redis");

const readyPromiseByClient = new WeakMap();

/**
 * Wait once per client instance for an initial connecting/connect handshake to finish,
 * avoiding duplicate event listeners across multiple rate limiters.
 */
function waitForReady(client, timeoutMs = 6000) {
    if (!client) {
        return Promise.reject(new Error("Redis client unavailable"));
    }
    if (client.status === "ready") {
        return Promise.resolve(client);
    }
    if (client.status !== "connecting" && client.status !== "connect") {
        return Promise.reject(new Error(`Redis client is not ready (${client.status})`));
    }

    if (readyPromiseByClient.has(client)) {
        return readyPromiseByClient.get(client);
    }

    const promise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            cleanup();
            readyPromiseByClient.delete(client);
            reject(new Error("Redis client ready timeout"));
        }, timeoutMs);

        function onReady() {
            cleanup();
            readyPromiseByClient.delete(client);
            resolve(client);
        }

        function onFail() {
            cleanup();
            readyPromiseByClient.delete(client);
            reject(new Error("Redis client connection closed before ready"));
        }

        function cleanup() {
            clearTimeout(timer);
            client.off("ready", onReady);
            client.off("close", onFail);
            client.off("end", onFail);
        }

        client.once("ready", onReady);
        client.once("close", onFail);
        client.once("end", onFail);
    });

    readyPromiseByClient.set(client, promise);
    return promise;
}

/**
 * Build an express-rate-limit middleware backed by Redis when REDIS_URL is
 * configured (and enabled), or the built-in in-memory store otherwise.
 *
 * Uses passOnStoreError: true so brief Redis outages fall open cleanly rather
 * than rejecting legitimate redirects or API calls.
 */
function createRateLimiter({
    name,
    windowMs,
    limit,
    message,
    standardHeaders = true,
    useRedisStore = process.env.NODE_ENV !== "test" ||
        process.env.RATE_LIMIT_REDIS_IN_TEST === "true",
}) {
    const client = useRedisStore ? getRedisClient() : null;

    const options = {
        windowMs,
        limit,
        standardHeaders,
        legacyHeaders: false,
        passOnStoreError: true,
        message,
    };

    if (client) {
        options.store = new RedisStore({
            prefix: `shortlink:rl:${name}:`,
            sendCommand: async (...args) => {
                await waitForReady(client);
                return client.call(...args);
            },
        });
    }

    return rateLimit(options);
}

module.exports = { createRateLimiter };
