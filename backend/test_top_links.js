/**
 * Test Top Performing Links Status Filtering and Expired Status Handling
 */

require("dotenv").config();
const pool = require("./src/config/db");
const Analytics = require("./src/models/analytics");
const { createTestToken } = require("./tests/helpers/firebaseMock");

async function run() {
  console.log("\n=== Testing Top Links Status Filtering & Expired Link Logic ===\n");

  const client = await pool.connect();
  try {
    // 1. Get or create a test user
    let userRes = await client.query("SELECT id FROM users LIMIT 1");
    let userId;
    if (userRes.rows.length === 0) {
      const newUser = await client.query(
        "INSERT INTO users (full_name, email, firebase_uid) VALUES ('Test Top', 'testtop@example.com', 'test_top_uid') RETURNING id"
      );
      userId = newUser.rows[0].id;
    } else {
      userId = userRes.rows[0].id;
    }

    // 2. Insert test links:
    // a) Active link (future expiration)
    // b) Expired link (past expiration)
    // c) Deactivated link (is_active = false)
    const codeActive = "test-act-" + Date.now().toString(36).slice(-4);
    const codeExpired = "test-exp-" + Date.now().toString(36).slice(-4);
    const codeDeact = "test-dea-" + Date.now().toString(36).slice(-4);

    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const insActive = await client.query(
      `INSERT INTO urls (user_id, short_code, original_url, expires_at, is_active)
       VALUES ($1, $2, 'https://example.com/active', $3, true) RETURNING id`,
      [userId, codeActive, futureDate]
    );

    const insExpired = await client.query(
      `INSERT INTO urls (user_id, short_code, original_url, created_at, expires_at, is_active)
       VALUES ($1, $2, 'https://example.com/expired', $3, $4, true) RETURNING id`,
      [userId, codeExpired, twoDaysAgo, pastDate]
    );

    const insDeact = await client.query(
      `INSERT INTO urls (user_id, short_code, original_url, expires_at, is_active)
       VALUES ($1, $2, 'https://example.com/deact', null, false) RETURNING id`,
      [userId, codeDeact]
    );

    console.log(`Created test links for user ${userId}:`);
    console.log(` - Active: ${codeActive} (expires ${futureDate.toISOString()})`);
    console.log(` - Expired: ${codeExpired} (expired ${pastDate.toISOString()})`);
    console.log(` - Deactivated: ${codeDeact} (is_active=false)`);

    // 3. Test Analytics.getTopLinks with each filter
    const allLinks = await Analytics.getTopLinks(userId, 20, "all");
    const activeLinks = await Analytics.getTopLinks(userId, 20, "active");
    const expiredLinks = await Analytics.getTopLinks(userId, 20, "expired");
    const deactLinks = await Analytics.getTopLinks(userId, 20, "inactive");

    console.log(`\nResults:`);
    console.log(` - 'all' count: ${allLinks.length}`);
    console.log(` - 'active' count: ${activeLinks.length}`);
    console.log(` - 'expired' count: ${expiredLinks.length}`);
    console.log(` - 'inactive' count: ${deactLinks.length}`);

    const hasInActive = activeLinks.some(l => l.short_code === codeActive);
    const notInActive = !activeLinks.some(l => l.short_code === codeExpired || l.short_code === codeDeact);
    console.log(`\nActive filter verification: hasActive=${hasInActive}, noExpiredOrDeact=${notInActive}`);

    const hasInExpired = expiredLinks.some(l => l.short_code === codeExpired);
    const notInExpired = !expiredLinks.some(l => l.short_code === codeActive || l.short_code === codeDeact);
    console.log(`Expired filter verification: hasExpired=${hasInExpired}, noActiveOrDeact=${notInExpired}`);

    const hasInDeact = deactLinks.some(l => l.short_code === codeDeact);
    const notInDeact = !deactLinks.some(l => l.short_code === codeActive || l.short_code === codeExpired);
    console.log(`Deactivated filter verification: hasDeact=${hasInDeact}, noActiveOrExpired=${notInDeact}`);

    // Verify fields returned:
    const sample = allLinks.find(l => l.short_code === codeExpired);
    console.log(`\nSample expired link fields returned:`);
    console.log(` - short_code: ${sample.short_code}`);
    console.log(` - expires_at: ${sample.expires_at}`);
    console.log(` - is_active: ${sample.is_active}`);

    const isPast = new Date(sample.expires_at) <= new Date();
    console.log(` - Verified past expiration date: ${isPast} (frontend will render 'Expired' badge)`);

    // Cleanup test links
    await client.query("DELETE FROM urls WHERE short_code IN ($1, $2, $3)", [
      codeActive,
      codeExpired,
      codeDeact,
    ]);
    console.log("\nCleaned up test data.");

    if (hasInActive && notInActive && hasInExpired && notInExpired && hasInDeact && notInDeact && isPast) {
      console.log("\nALL CHECKS PASSED SUCCESSFULLY!");
      process.exit(0);
    } else {
      console.error("\nSOME CHECKS FAILED!");
      process.exit(1);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
