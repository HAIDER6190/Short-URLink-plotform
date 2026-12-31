const { Pool } = require("pg");

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const SSL_MODES_ENABLING_TLS = new Set([
    "prefer",
    "require",
    "verify-ca",
    "verify-full",
]);

function parseOptionalInt(rawValue, fallback, fieldName, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === "") {
        return fallback;
    }

    const trimmed = String(rawValue).trim();
    if (!/^\d+$/.test(trimmed)) {
        throw new Error(`Invalid ${fieldName}: expected an integer between ${min} and ${max}.`);
    }

    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        throw new Error(`Invalid ${fieldName}: expected an integer between ${min} and ${max}.`);
    }

    return parsed;
}

function isLocalHostname(hostname) {
    if (!hostname) return false;
    return LOCAL_HOSTS.has(hostname.toLowerCase());
}

/**
 * Resolve PostgreSQL Pool configuration from either DATABASE_URL (hosted providers
 * such as Neon) or individual DB_* variables (local development).
 *
 * Keeps SSL disabled for local development and enables strict certificate
 * verification (`rejectUnauthorized: true`) for hosted connections.
 */
function buildPoolConfig(env = process.env) {
    const rawDatabaseUrl =
        typeof env.DATABASE_URL === "string" ? env.DATABASE_URL.trim() : "";

    const max = parseOptionalInt(env.DB_POOL_MAX, 10, "DB_POOL_MAX", { min: 1, max: 100 });
    const idleTimeoutMillis = parseOptionalInt(
        env.DB_IDLE_TIMEOUT_MS,
        30000,
        "DB_IDLE_TIMEOUT_MS",
        { min: 1000 }
    );

    if (rawDatabaseUrl) {
        let parsedUrl;
        try {
            parsedUrl = new URL(rawDatabaseUrl);
        } catch {
            throw new Error(
                "Invalid DATABASE_URL: must be a valid postgres:// or postgresql:// URL."
            );
        }

        if (!["postgres:", "postgresql:"].includes(parsedUrl.protocol)) {
            throw new Error(
                "Invalid DATABASE_URL protocol: expected postgres:// or postgresql://."
            );
        }

        if (!parsedUrl.hostname) {
            throw new Error("Invalid DATABASE_URL: missing database host.");
        }

        const localHost = isLocalHostname(parsedUrl.hostname);
        const sslMode = parsedUrl.searchParams.get("sslmode")?.trim().toLowerCase() || "";
        const hasCertFiles = Boolean(
            parsedUrl.searchParams.get("sslcert") ||
            parsedUrl.searchParams.get("sslkey") ||
            parsedUrl.searchParams.get("sslrootcert")
        );

        let ssl;
        if (env.DB_SSL === "false" || sslMode === "disable") {
            ssl = false;
        } else if (localHost && env.DB_SSL !== "true" && !SSL_MODES_ENABLING_TLS.has(sslMode)) {
            ssl = false;
        } else {
            ssl = { rejectUnauthorized: true };
        }

        // Normalize sslmode params for hosted TLS so node-postgres enforces
        // { rejectUnauthorized: true } cleanly without overwriting ssl with {}
        // or downgrading via sslmode=no-verify.
        const normalizedUrl = new URL(parsedUrl.toString());
        if (ssl !== false && !hasCertFiles) {
            normalizedUrl.searchParams.delete("sslmode");
            normalizedUrl.searchParams.delete("ssl");
            normalizedUrl.searchParams.delete("uselibpqcompat");
        } else if (ssl === false) {
            normalizedUrl.searchParams.delete("ssl");
            normalizedUrl.searchParams.delete("sslmode");
        }

        const defaultConnTimeout = ssl !== false ? 10000 : 5000;
        const connectionTimeoutMillis = parseOptionalInt(
            env.DB_CONNECTION_TIMEOUT_MS,
            defaultConnTimeout,
            "DB_CONNECTION_TIMEOUT_MS",
            { min: 500 }
        );

        return {
            connectionString: normalizedUrl.toString(),
            ssl,
            max,
            idleTimeoutMillis,
            connectionTimeoutMillis,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000,
        };
    }

    const host =
        typeof env.DB_HOST === "string" && env.DB_HOST.trim() !== ""
            ? env.DB_HOST.trim()
            : undefined;
    const port = parseOptionalInt(env.DB_PORT, 5432, "DB_PORT", {
        min: 1,
        max: 65535,
    });
    const database =
        typeof env.DB_NAME === "string" && env.DB_NAME.trim() !== ""
            ? env.DB_NAME.trim()
            : undefined;
    const user =
        typeof env.DB_USER === "string" && env.DB_USER.trim() !== ""
            ? env.DB_USER.trim()
            : undefined;
    const password = env.DB_PASSWORD;

    const ssl = env.DB_SSL === "true" ? { rejectUnauthorized: true } : false;
    const connectionTimeoutMillis = parseOptionalInt(
        env.DB_CONNECTION_TIMEOUT_MS,
        5000,
        "DB_CONNECTION_TIMEOUT_MS",
        { min: 500 }
    );

    return {
        host,
        port,
        database,
        user,
        password,
        ssl,
        max,
        idleTimeoutMillis,
        connectionTimeoutMillis,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
    };
}

/**
 * Produce a clear, credential-safe error message for common PostgreSQL
 * connection, timeout, authentication, and TLS failures.
 */
function formatDatabaseError(error) {
    if (!error) return "Unknown PostgreSQL connection error.";

    const code = error.code || error.errors?.[0]?.code || "";
    const message =
        error.message ||
        error.errors?.map((e) => e?.message).filter(Boolean).join("; ") ||
        "";

    if (code === "ECONNREFUSED") {
        return "Could not connect to PostgreSQL (ECONNREFUSED). Verify the database server is running and reachable.";
    }
    if (code === "ENOTFOUND") {
        return "PostgreSQL host could not be resolved (ENOTFOUND). Check DATABASE_URL or DB_HOST.";
    }
    if (code === "ETIMEDOUT" || /timeout/i.test(message)) {
        return `PostgreSQL connection timed out${message ? `: ${message}` : "."}`;
    }
    if (code === "28P01" || code === "28000") {
        return "PostgreSQL authentication failed. Verify DATABASE_URL or DB_USER / DB_PASSWORD.";
    }
    if (code === "3D000") {
        return "Target PostgreSQL database does not exist. Verify DATABASE_URL or DB_NAME.";
    }
    if (
        code === "SELF_SIGNED_CERT_IN_CHAIN" ||
        code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
        code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
        String(code).startsWith("ERR_TLS_") ||
        /does not support ssl|certificate|tls|ssl/i.test(message)
    ) {
        return `PostgreSQL SSL/TLS connection error: ${message || code}`;
    }

    return message || `PostgreSQL error (${code || "unknown"})`;
}

function createPool(env = process.env) {
    const config = buildPoolConfig(env);
    const createdPool = new Pool(config);

    createdPool.on("error", (error) => {
        console.error("Unexpected PostgreSQL pool error:", formatDatabaseError(error));
    });

    return createdPool;
}

const pool = createPool(process.env);

/**
 * Execute an async callback inside a PostgreSQL transaction (BEGIN / COMMIT / ROLLBACK).
 * Releases the dedicated pool client in all cases.
 *
 * @template T
 * @param {(client: import("pg").PoolClient) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withTransaction(work) {
    if (typeof work !== "function") {
        throw new TypeError("withTransaction requires a callback function.");
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }
}

// Attach helper methods non-destructively so `require("../config/db")` stays a Pool instance
Object.defineProperties(pool, {
    buildPoolConfig: { value: buildPoolConfig, enumerable: false },
    createPool: { value: createPool, enumerable: false },
    formatDatabaseError: { value: formatDatabaseError, enumerable: false },
    withTransaction: { value: withTransaction, enumerable: false },
});

module.exports = pool;
