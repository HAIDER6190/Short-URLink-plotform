/**
 * QR Code Endpoint — Integration Tests
 *
 * Covers:
 *  1. PNG QR code generation (default format)
 *  2. SVG QR code generation (?format=svg)
 *  3. Size parameter (?size=500)
 *  4. In-memory caching (subsequent requests hit cache)
 *  5. Ownership isolation (non-owner gets 404)
 *  6. Non-existent short code gets 404
 *  7. Unauthenticated request gets 401
 *
 * Run:  node tests/qrCode.test.js
 */

const { startTestServer } = require("./helpers/testServer");

const crypto = require("crypto");
const pool = require("../src/config/db");
const { generateTestUid, createTestToken } = require("./helpers/firebaseMock");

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

async function fetchQr(path, token) {
    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${BASE}${path}`, { headers });
    const contentType = res.headers.get("content-type") || "";
    let body;

    if (contentType.includes("image/png")) {
        const arrayBuf = await res.arrayBuffer();
        body = Buffer.from(arrayBuf);
    } else if (contentType.includes("image/svg+xml")) {
        body = await res.text();
    } else {
        body = await res.json().catch(() => null);
    }

    return { status: res.status, contentType, body };
}

async function createTestUser(label) {
    const email = `qrtest_${label}_${Date.now()}@example.com`;
    const firebaseUid = generateTestUid();
    const { rows } = await pool.query(
        `INSERT INTO users (full_name, email, firebase_uid, auth_provider)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [`Test ${label}`, email, firebaseUid, "email"]
    );
    return { userId: rows[0].id, email, token: createTestToken(firebaseUid, email) };
}

async function createTestUrl(userId, suffix) {
    const code = crypto.randomBytes(4).toString("hex");
    const { rows } = await pool.query(
        `INSERT INTO urls (user_id, short_code, original_url)
         VALUES ($1, $2, $3) RETURNING id, short_code`,
        [userId, code, `https://example.com/${suffix}`]
    );
    return { urlId: rows[0].id, shortCode: rows[0].short_code };
}

async function runTests() {
    console.log("\n── QR Code Endpoint Tests ──");

    const user1 = await createTestUser("owner");
    const user2 = await createTestUser("other");
    const { urlId, shortCode } = await createTestUrl(user1.userId, "qr-link");

    // 1. Default PNG format
    const resPng = await fetchQr(`/api/urls/${shortCode}/qr`, user1.token);
    assertEq(resPng.status, 200, "GET /api/urls/:code/qr → 200");
    assert(resPng.contentType.includes("image/png"), "Content-Type is image/png");
    // Check PNG signature: 89 50 4E 47 0D 0A 1A 0A
    const isPng =
        Buffer.isBuffer(resPng.body) &&
        resPng.body.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    assert(isPng, "Body is valid PNG image buffer");

    // 2. SVG format
    const resSvg = await fetchQr(`/api/urls/${shortCode}/qr?format=svg`, user1.token);
    assertEq(resSvg.status, 200, "GET /api/urls/:code/qr?format=svg → 200");
    assert(resSvg.contentType.includes("image/svg+xml"), "Content-Type is image/svg+xml");
    assert(typeof resSvg.body === "string" && resSvg.body.includes("<svg"), "Body contains SVG markup");

    // 3. Custom size PNG
    const resSize = await fetchQr(`/api/urls/${shortCode}/qr?size=500`, user1.token);
    assertEq(resSize.status, 200, "GET /api/urls/:code/qr?size=500 → 200");
    assert(resSize.contentType.includes("image/png"), "Content-Type is image/png for custom size");
    assert(Buffer.isBuffer(resSize.body) && resSize.body.length > 0, "Custom size returns PNG buffer");

    // 4. Cache hit (call same PNG endpoint again)
    const resCached = await fetchQr(`/api/urls/${shortCode}/qr`, user1.token);
    assertEq(resCached.status, 200, "Cached request returns 200");
    assert(resCached.contentType.includes("image/png"), "Cached response has correct content-type");
    assert(
        Buffer.isBuffer(resCached.body) && resCached.body.equals(resPng.body),
        "Cached response body matches first generation"
    );

    // 5. Ownership isolation: user2 cannot access user1's QR code
    const resForbidden = await fetchQr(`/api/urls/${shortCode}/qr`, user2.token);
    assertEq(resForbidden.status, 404, "Non-owner gets 404 for QR code");

    // 6. Non-existent short code
    const resNotFound = await fetchQr(`/api/urls/nonexistent99/qr`, user1.token);
    assertEq(resNotFound.status, 404, "Non-existent short code gets 404");

    // 7. Unauthenticated request
    const resUnauth = await fetchQr(`/api/urls/${shortCode}/qr`, null);
    assertEq(resUnauth.status, 401, "Unauthenticated request gets 401");

    // Cleanup
    await pool.query("DELETE FROM urls WHERE id = $1", [urlId]);
    await pool.query("DELETE FROM users WHERE id IN ($1, $2)", [user1.userId, user2.userId]);
}

(async () => {
    let testServer = null;
    let crashed = false;
    try {
        testServer = await startTestServer();
        BASE = testServer.baseUrl;

        await runTests();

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

