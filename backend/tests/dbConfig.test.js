/**
 * PostgreSQL Configuration & Pool Selection — Unit + Connectivity Tests
 *
 * Covers:
 *  1. Hosted DATABASE_URL (e.g., Neon) enables SSL with certificate verification
 *  2. Local DB_* fallback configuration disables SSL by default
 *  3. Local DATABASE_URL (localhost / 127.0.0.1 / [::1]) does not force SSL
 *  4. Invalid DATABASE_URL / DB_PORT validation errors (without credential leaks)
 *  5. Pool options & pg Client resolution + error message formatting
 *  6. Live local PostgreSQL connectivity via configured pool
 *
 * Run standalone:  node tests/dbConfig.test.js
 */

process.env.NODE_ENV = process.env.NODE_ENV || "test";
require("dotenv").config();

const { Client } = require("pg");
const pool = require("../src/config/db");

const { buildPoolConfig, createPool, formatDatabaseError } = pool;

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

function assertThrows(fn, matchRegex, label) {
    try {
        fn();
        failed++;
        console.error(`  ✗ ${label} (did not throw)`);
    } catch (err) {
        if (matchRegex && !matchRegex.test(err.message)) {
            failed++;
            console.error(`  ✗ ${label} (unexpected message: ${err.message})`);
            return;
        }
        passed++;
        console.log(`  ✓ ${label}`);
    }
}

(async () => {
    console.log("\n── PostgreSQL Pool Config & Connectivity Suite ──");

    // 1. Hosted DATABASE_URL (synthetic Neon-style string)
    const fakeHostedUrl =
        "postgresql://demo_user:super_secret_pw@ep-demo-12345.us-east-2.aws.neon.tech/shortlink_prod?sslmode=require";
    const hostedCfg = buildPoolConfig({
        DATABASE_URL: fakeHostedUrl,
        DB_HOST: "localhost",
        DB_PORT: "5432",
        DB_NAME: "shortlink_db",
        DB_USER: "postgres",
        DB_PASSWORD: "local_password",
    });

    assert(typeof hostedCfg.connectionString === "string", "Hosted DATABASE_URL sets connectionString");
    assert(!("host" in hostedCfg), "Hosted config does not fall back to DB_HOST");
    assert(!("database" in hostedCfg), "Hosted config does not mix DB_NAME");
    assertEq(hostedCfg.ssl?.rejectUnauthorized, true, "Hosted DATABASE_URL enables certificate verification (rejectUnauthorized: true)");
    assertEq(hostedCfg.connectionTimeoutMillis, 10000, "Hosted DATABASE_URL uses 10s connection timeout by default");
    assertEq(hostedCfg.max, 10, "Default pool max remains 10");
    assertEq(hostedCfg.idleTimeoutMillis, 30000, "Default idleTimeoutMillis remains 30000");

    // Verify pg Client resolves hosted connection parameters without dropping rejectUnauthorized
    const hostedClient = new Client(hostedCfg);
    assertEq(hostedClient.host, "ep-demo-12345.us-east-2.aws.neon.tech", "pg Client parses hosted hostname from DATABASE_URL");
    assertEq(hostedClient.database, "shortlink_prod", "pg Client parses hosted database name");
    assertEq(hostedClient.ssl?.rejectUnauthorized, true, "pg Client keeps rejectUnauthorized: true for hosted URL");

    // Even if sslmode=no-verify is passed in hosted DATABASE_URL, certificate verification stays enabled
    const hardenedCfg = buildPoolConfig({
        DATABASE_URL: "postgresql://u:p@db.example.com:5432/appdb?sslmode=no-verify",
    });
    const hardenedClient = new Client(hardenedCfg);
    assertEq(hardenedClient.ssl?.rejectUnauthorized, true, "Hosted sslmode=no-verify is upgraded to rejectUnauthorized: true");

    // Preserves non-SSL query options such as channel_binding / application_name
    const paramsCfg = buildPoolConfig({
        DATABASE_URL: "postgresql://u:p@ep-xyz.neon.tech/neondb?sslmode=require&application_name=shortlink",
    });
    assert(paramsCfg.connectionString.includes("application_name=shortlink"), "Preserves non-SSL query params in DATABASE_URL");

    // 2. Individual DB_* local configuration (when DATABASE_URL is absent or blank)
    const localCfg = buildPoolConfig({
        DATABASE_URL: "   ",
        DB_HOST: "localhost",
        DB_PORT: "5433",
        DB_NAME: "shortlink_local",
        DB_USER: "postgres",
        DB_PASSWORD: "secret",
    });

    assert(!("connectionString" in localCfg), "Local DB_* mode does not set connectionString");
    assertEq(localCfg.host, "localhost", "Local DB_* preserves DB_HOST");
    assertEq(localCfg.port, 5433, "Local DB_* preserves numeric DB_PORT");
    assertEq(localCfg.database, "shortlink_local", "Local DB_* preserves DB_NAME");
    assertEq(localCfg.user, "postgres", "Local DB_* preserves DB_USER");
    assertEq(localCfg.password, "secret", "Local DB_* preserves DB_PASSWORD");
    assertEq(localCfg.ssl, false, "Local DB_* disables SSL by default");
    assertEq(localCfg.connectionTimeoutMillis, 5000, "Local DB_* preserves 5s connection timeout");

    // 3. Local DATABASE_URL keeps SSL off unless requested
    const localUrlCfg = buildPoolConfig({
        DATABASE_URL: "postgresql://postgres:secret@127.0.0.1:5432/shortlink_db",
    });
    assertEq(localUrlCfg.ssl, false, "Localhost/127.0.0.1 DATABASE_URL does not enable SSL unnecessarily");

    const localDisableCfg = buildPoolConfig({
        DATABASE_URL: "postgresql://postgres:secret@db.internal:5432/shortlink_db?sslmode=disable",
    });
    assertEq(localDisableCfg.ssl, false, "Explicit sslmode=disable disables SSL");

    // 4. Invalid config validation (and credential redaction)
    assertThrows(
        () => buildPoolConfig({ DATABASE_URL: "not-a-valid-url" }),
        /Invalid DATABASE_URL/i,
        "Rejects malformed DATABASE_URL cleanly"
    );
    assertThrows(
        () => buildPoolConfig({ DATABASE_URL: "http://secret_user:secret_pass@bad.host/db" }),
        /Invalid DATABASE_URL protocol/i,
        "Rejects non-PostgreSQL DATABASE_URL protocol cleanly"
    );
    try {
        buildPoolConfig({ DATABASE_URL: "mysql://leak_user:leak_pass@bad.host/db" });
    } catch (err) {
        assert(!err.message.includes("leak_pass"), "DATABASE_URL error message does not leak password");
    }
    assertThrows(
        () => buildPoolConfig({ DB_HOST: "localhost", DB_PORT: "abc" }),
        /Invalid DB_PORT/i,
        "Rejects non-numeric DB_PORT cleanly"
    );

    // 5. Connection error formatting
    const aggErr = new AggregateError([Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" })], "");
    aggErr.code = "ECONNREFUSED";
    assert(
        /ECONNREFUSED/.test(formatDatabaseError(aggErr)),
        "Formats Node AggregateError ECONNREFUSED cleanly"
    );
    assert(
        /authentication failed/i.test(formatDatabaseError({ code: "28P01", message: "password authentication failed" })),
        "Formats auth failure (28P01) clearly"
    );
    assert(
        /SSL\/TLS connection error/i.test(formatDatabaseError({ code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE", message: "unable to verify leaf signature" })),
        "Formats SSL/TLS failure clearly"
    );

    // 6. Exported pool preserves standard Pool architecture + connects locally
    const testPool = createPool(process.env);
    try {
        const result = await testPool.query("SELECT 1 AS ok");
        assertEq(result.rows[0]?.ok, 1, "Live local PostgreSQL connection succeeds via createPool(process.env)");

        const defaultPoolResult = await pool.query("SELECT current_database() AS db");
        assert(Boolean(defaultPoolResult.rows[0]?.db), "Exported singleton pool executes queries cleanly");
    } finally {
        await testPool.end();
        await pool.end();
    }

    console.log(`\n══════════════════════════════════`);
    console.log(`  Results: ${passed} passed, ${failed} failed`);
    console.log(`══════════════════════════════════\n`);

    process.exit(failed > 0 ? 1 : 0);
})();
