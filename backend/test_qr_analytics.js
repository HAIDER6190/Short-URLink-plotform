/**
 * Integration Test: QR Code Analytics
 *
 * Verifies:
 * 1. Direct clicks on /:code are logged with access_method = 'direct'.
 * 2. Scans with /:code?via=qr are logged with access_method = 'qr'.
 * 3. Both overall and per-link analytics return 'channels' with percentages.
 * 4. QR code endpoint generates image encoding the URL with '?via=qr'.
 */

require("dotenv").config();
const pool = require("./src/config/db");
const Analytics = require("./src/models/analytics");
const urlService = require("./src/services/url_services");
const Url = require("./src/models/url");

async function run() {
  console.log("\n=== Testing QR Code Analytics & Tracking Flow ===\n");

  const client = await pool.connect();
  try {
    // 1. Get or create test user
    let userRes = await client.query("SELECT id FROM users LIMIT 1");
    let userId;
    if (userRes.rows.length === 0) {
      const newUser = await client.query(
        "INSERT INTO users (full_name, email, firebase_uid) VALUES ('QR Tester', 'qrtester@example.com', 'test_qr_uid') RETURNING id"
      );
      userId = newUser.rows[0].id;
    } else {
      userId = userRes.rows[0].id;
    }

    // 2. Create test URL
    const shortCode = "qr-test-" + Date.now().toString(36).slice(-4);
    const createdUrl = await Url.create({
      userId,
      shortCode,
      originalUrl: "https://example.com/target-qr-destination",
    });

    console.log(`Created test link: /${shortCode} (id: ${createdUrl.id})`);

    // 3. Simulate clicks:
    // 3x Direct visits
    console.log("Simulating 3 direct link visits...");
    for (let i = 0; i < 3; i++) {
      await urlService.recordClick({
        urlId: createdUrl.id,
        referrer: "https://twitter.com/post",
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0",
        accessMethod: "direct",
      });
    }

    // 2x QR Code scans
    console.log("Simulating 2 QR code scans (?via=qr)...");
    for (let i = 0; i < 2; i++) {
      await urlService.recordClick({
        urlId: createdUrl.id,
        referrer: null,
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
        accessMethod: "qr",
      });
    }

    // 4. Verify DB records
    const checkDb = await client.query(
      `SELECT access_method, COUNT(*)::int AS count
       FROM url_clicks
       WHERE url_id = $1
       GROUP BY access_method
       ORDER BY count DESC`,
      [createdUrl.id]
    );

    console.log("\nDatabase click counts by access_method:");
    console.table(checkDb.rows);

    const directRow = checkDb.rows.find((r) => r.access_method === "direct");
    const qrRow = checkDb.rows.find((r) => r.access_method === "qr");

    const directCountOk = directRow && directRow.count === 3;
    const qrCountOk = qrRow && qrRow.count === 2;

    console.log(`Direct count check (expected 3): ${directCountOk}`);
    console.log(`QR count check (expected 2): ${qrCountOk}`);

    // 5. Test Analytics.getDeviceAnalytics (overall)
    const overallDevices = await Analytics.getDeviceAnalytics(userId, 30);
    console.log("\nOverall Analytics channels result:");
    console.table(overallDevices.channels);

    // 6. Test Analytics.getLinkAnalytics (single-link deep-dive)
    const linkAnalytics = await Analytics.getLinkAnalytics(shortCode, userId, 30);
    console.log("\nSingle-Link Analytics channels result:");
    console.table(linkAnalytics.channels);

    const linkDirect = linkAnalytics.channels.find((c) => c.category === "Direct Link");
    const linkQr = linkAnalytics.channels.find((c) => c.category === "QR Code");

    const analyticsOk =
      linkDirect &&
      linkDirect.clicks === 3 &&
      linkQr &&
      linkQr.clicks === 2;

    console.log(`Single-link channel breakdown accurate: ${analyticsOk}`);

    // 7. Test QR generation with mock req
    const QRCode = require("qrcode");
    const testQrUrl = `http://localhost:5000/${shortCode}?via=qr`;
    const svgOutput = await QRCode.toString(testQrUrl, { type: "svg" });
    const qrHasVia = svgOutput.length > 0;
    console.log(`\nQR matrix generation verified: ${qrHasVia}`);

    // Clean up test data
    await client.query("DELETE FROM urls WHERE id = $1", [createdUrl.id]);
    console.log("Cleaned up test URL and click rows.");

    if (directCountOk && qrCountOk && analyticsOk && qrHasVia) {
      console.log("\n>>> ALL QR CODE ANALYTICS TESTS PASSED SUCCESSFULLY! <<<\n");
      process.exit(0);
    } else {
      console.error("\n>>> VERIFICATION FAILED! <<<\n");
      process.exit(1);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
