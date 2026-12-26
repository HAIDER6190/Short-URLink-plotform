/**
 * Firebase test helpers.
 *
 * Generates fake Firebase UIDs and creates test tokens that the
 * firebase.js mock (NODE_ENV=test) accepts.
 *
 * Token format: "test-token:<firebase_uid>:<email>:<name>:<verifiedFlag>"
 */

const crypto = require("crypto");

function generateTestUid() {
    return "test_" + crypto.randomBytes(8).toString("hex");
}

function createTestToken(firebaseUid, email, options = {}) {
    const name = options.name || "";
    const emailVerified =
        options.emailVerified === undefined ? true : Boolean(options.emailVerified);
    return `test-token:${firebaseUid}:${email || "test@example.com"}:${name}:${
        emailVerified ? "true" : "unverified"
    }`;
}

module.exports = { generateTestUid, createTestToken };
