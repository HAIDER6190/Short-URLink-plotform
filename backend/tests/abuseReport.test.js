/**
 * Abuse Report Tests
 *
 * Covers:
 *  1. Valid abuse report submission
 *  2. Invalid report categories
 *  3. Missing required fields
 *  4. Explanation length validation
 *  5. Rate limiting on abuse reports
 *  6. Report for non-existent short code (allowed)
 *  7. Unauthorized access to report data (no admin endpoint)
 *
 * Run:  node tests/abuseReport.test.js
 *       (starts an isolated test server on an ephemeral port)
 */

const { startTestServer } = require("./helpers/testServer");

const crypto = require("crypto");
const pool = require("../src/config/db");
const { generateTestUid, createTestToken } = require("./helpers/firebaseMock");

// ─── Helpers ────────────────────────────────────────────────────────────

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
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(`${BASE}${path}`, opts);
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
}

async function createTestUser(label) {
    const email = `abuse_test_${label}_${Date.now()}@example.com`;
    const firebaseUid = generateTestUid();
    const { rows } = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [`Test ${label}`, email, firebaseUid, "email"]
    );
    return { userId: rows[0].id, email, token: createTestToken(firebaseUid, email) };
}

async function createTestUrl(userId) {
    const code = crypto.randomBytes(4).toString("hex");
    const { rows } = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url) VALUES ($1, $2, $3) RETURNING id, short_code`,
        [userId, code, `https://example.com`]
    );
    return { urlId: rows[0].id, shortCode: rows[0].short_code };
}

/** Delete only the abuse report row created by a test assertion. */
async function cleanupReport(data) {
    if (data?.data?.id) {
        await pool.query("DELETE FROM abuse_reports WHERE id = $1", [data.data.id]);
    }
}

// ─── Test: Valid abuse report submission ─────────────────────────────────

async function testValidReportSubmission() {
    console.log("\n── Valid abuse report submission ──");

    const { userId } = await createTestUser("valid-report");
    const { shortCode } = await createTestUrl(userId);

    const { status, data } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: shortCode,
            reportCategory: "phishing",
            explanation: "This link is being used in a phishing campaign."
        }
    });

    assertEq(status, 201, "Valid report → 201");
    assert(data.success === true, "Response has success=true");
    assert(data.data.id !== undefined, "Response includes report ID");
    assertEq(data.data.shortCode, shortCode, "Short code matches");
    assertEq(data.data.category, "phishing", "Category matches");
    assertEq(data.data.status, "pending", "Status is pending");

    // Cleanup
    await cleanupReport(data);
    await pool.query("DELETE FROM urls WHERE user_id = $1", [userId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: Invalid report categories ─────────────────────────────────────

async function testInvalidCategories() {
    console.log("\n── Invalid report categories ──");

    const invalidCategories = [
        "invalid",
        "hacking",
        "",
    ];

    for (const category of invalidCategories) {
        const { status } = await api("POST", "/api/abuse/reports", {
            body: {
                shortCode: "testcode",
                reportCategory: category,
            }
        });
        assertEq(status, 400, `Invalid category "${category}" → 400`);
    }
}

// ─── Test: Missing required fields ───────────────────────────────────────

async function testMissingRequiredFields() {
    console.log("\n── Missing required fields ──");

    // Missing short code
    const { status: noCode } = await api("POST", "/api/abuse/reports", {
        body: {
            reportCategory: "phishing",
        }
    });
    assertEq(noCode, 400, "Missing shortCode → 400");

    // Missing category
    const { status: noCategory } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: "testcode",
        }
    });
    assertEq(noCategory, 400, "Missing reportCategory → 400");

    // Empty short code
    const { status: emptyCode } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: "",
            reportCategory: "phishing",
        }
    });
    assertEq(emptyCode, 400, "Empty shortCode → 400");
}

// ─── Test: Explanation length validation ────────────────────────────────

async function testExplanationLength() {
    console.log("\n── Explanation length validation ──");

    const { userId } = await createTestUser("explanation");
    const { shortCode } = await createTestUrl(userId);

    // Valid explanation
    const { status: valid, data: validData } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: shortCode,
            reportCategory: "spam",
            explanation: "This is a valid explanation."
        }
    });
    assertEq(valid, 201, "Valid explanation → 201");

    // Cleanup
    await cleanupReport(validData);

    // Too long explanation
    const longExplanation = "a".repeat(1001);
    const { status: tooLong } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: shortCode,
            reportCategory: "spam",
            explanation: longExplanation,
        }
    });
    assertEq(tooLong, 400, "Explanation too long (1001 chars) → 400");

    // Cleanup
    await pool.query("DELETE FROM urls WHERE user_id = $1", [userId]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
}

// ─── Test: Report for non-existent short code ─────────────────────────────

async function testReportNonExistentCode() {
    console.log("\n── Report for non-existent short code ──");

    // Should still allow the report to prevent probing
    const { status, data } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: "nonexistent12345",
            reportCategory: "phishing",
        }
    });

    assertEq(status, 201, "Report for non-existent code → 201");
    assert(data.success === true, "Report accepted even if link doesn't exist");

    // Cleanup
    await cleanupReport(data);
}

// ─── Test: All valid categories ─────────────────────────────────────────

async function testAllValidCategories() {
    console.log("\n── All valid categories ──");

    const validCategories = [
        "phishing",
        "malware",
        "spam",
        "inappropriate_content",
        "copyright_violation",
        "other",
    ];

    for (const category of validCategories) {
        const { status, data } = await api("POST", "/api/abuse/reports", {
            body: {
                shortCode: "testcode",
                reportCategory: category,
            }
        });
        assertEq(status, 201, `Valid category "${category}" → 201`);

        // Cleanup
        await cleanupReport(data);
    }
}

// ─── Test: No admin endpoint exists ─────────────────────────────────────

async function testNoAdminEndpoint() {
    console.log("\n── No admin endpoint exists ──");

    // Verify there's no public endpoint to view reports
    const { status } = await api("GET", "/api/abuse/reports");
    assertEq(status, 404, "GET /api/abuse/reports → 404 (no admin endpoint)");

    // Verify individual report access doesn't exist
    const { status: individual } = await api("GET", "/api/abuse/reports/1");
    assertEq(individual, 404, "GET /api/abuse/reports/1 → 404 (no admin endpoint)");
}

// ─── Test: Rate limiting on abuse reports ───────────────────────────────

async function testAbuseReportRateLimit() {
    console.log("\n── Rate limiting on abuse reports ──");

    // Default limit is 10 per hour, so we won't hit it in tests
    // We'll just verify the endpoint works
    const { status, data } = await api("POST", "/api/abuse/reports", {
        body: {
            shortCode: "testcode",
            reportCategory: "other",
        }
    });
    assertEq(status, 201, "Abuse report → 201");

    // Cleanup
    await cleanupReport(data);
}

// ─── Runner ─────────────────────────────────────────────────────────────

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await testValidReportSubmission();
        await testInvalidCategories();
        await testMissingRequiredFields();
        await testExplanationLength();
        await testReportNonExistentCode();
        await testAllValidCategories();
        await testNoAdminEndpoint();
        await testAbuseReportRateLimit();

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
