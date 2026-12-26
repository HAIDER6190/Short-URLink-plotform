/**
 * Custom Alias Feature — Integration Test Suite
 *
 * Covers all 28 test scenarios from the spec.
 * Run: node test_custom_alias.js
 *
 * Prerequisites:
 *   - Backend running on localhost:5000
 *   - A valid Firebase auth token in TEST_TOKEN env var, OR the script
 *     will attempt to use a dummy token and report auth failures.
 */

const BASE = process.env.BASE_URL || "http://localhost:5000";
const TOKEN = process.env.TEST_TOKEN || "";

let passed = 0;
let failed = 0;
const results = [];

function log(id, description, ok, detail = "") {
  const status = ok ? "✅ PASS" : "❌ FAIL";
  const line = `${status}  ${id}  ${description}${detail ? " — " + detail : ""}`;
  console.log(line);
  results.push({ id, description, ok, detail });
  if (ok) passed++;
  else failed++;
}

async function req(path, opts = {}) {
  const url = `${BASE}${path}`;
  const headers = {
    "Content-Type": "application/json",
    ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(url, { ...opts, headers });
  let body = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("json")) {
    body = await res.json();
  }
  return { status: res.status, body };
}

// ── Helper: unique alias generator ──────────────────────────────────────────
let counter = 0;
function uniqueAlias() {
  counter++;
  return `test-${Date.now().toString(36)}-${counter}`;
}

async function run() {
  console.log("\n═══════════════════════════════════════════════════");
  console.log("   ShortLink Custom Alias — Integration Tests");
  console.log("═══════════════════════════════════════════════════\n");

  // ─── 0. Health check ────────────────────────────────────────────────────
  {
    const r = await req("/health");
    log("T00", "Health check", r.status === 200, `HTTP ${r.status}`);
  }

  if (!TOKEN) {
    console.log("\n⚠️  No TEST_TOKEN provided. Auth-required tests will fail with 401.\n");
  }

  // ─── SECTION A — Random alias creation (existing behaviour) ─────────────
  // T01: Create URL without custom alias → random 8-char code
  {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({ originalUrl: "https://example.com/random-test" }),
    });
    const ok =
      r.status === 201 &&
      r.body?.data?.shortCode?.length === 8 &&
      r.body?.data?.isCustomAlias === false;
    log("T01", "Random alias creation (no customAlias field)", ok, `code=${r.body?.data?.shortCode}, isCustomAlias=${r.body?.data?.isCustomAlias}`);
  }

  // T02: Empty customAlias string → falls back to random
  {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({ originalUrl: "https://example.com/empty-alias", customAlias: "" }),
    });
    const ok =
      r.status === 201 &&
      r.body?.data?.shortCode?.length === 8 &&
      r.body?.data?.isCustomAlias === false;
    log("T02", "Empty customAlias string → random fallback", ok, `code=${r.body?.data?.shortCode}`);
  }

  // ─── SECTION B — Custom alias creation ──────────────────────────────────
  const alias1 = uniqueAlias();

  // T03: Valid custom alias → 201 with that alias as short code
  {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/custom-test",
        customAlias: alias1,
      }),
    });
    const ok =
      r.status === 201 &&
      r.body?.data?.shortCode === alias1 &&
      r.body?.data?.isCustomAlias === true;
    log("T03", "Valid custom alias creation", ok, `shortCode=${r.body?.data?.shortCode}, isCustomAlias=${r.body?.data?.isCustomAlias}`);
  }

  // T04: Duplicate custom alias → 409 Conflict
  {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/duplicate-test",
        customAlias: alias1,
      }),
    });
    const ok = r.status === 409;
    log("T04", "Duplicate alias → 409 Conflict", ok, `HTTP ${r.status}, msg=${r.body?.error || r.body?.message}`);
  }

  // T05: Custom alias with uppercase → normalised to lowercase
  {
    const upper = uniqueAlias().toUpperCase().replace(/-/g, "a"); // ensure valid after uppercasing
    const alias5 = `up${Date.now().toString(36)}`;
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/uppercase-test",
        customAlias: alias5.toUpperCase(),
      }),
    });
    const ok = r.status === 201 && r.body?.data?.shortCode === alias5.toLowerCase();
    log("T05", "Uppercase alias normalised to lowercase", ok, `sent=${alias5.toUpperCase()}, stored=${r.body?.data?.shortCode}`);
  }

  // ─── SECTION C — Validation rejections (all should return 400) ──────────
  const badAliases = [
    { alias: "ab", reason: "Too short (2 chars)", id: "T06" },
    { alias: "a".repeat(21), reason: "Too long (21 chars)", id: "T07" },
    { alias: "annual report", reason: "Contains space", id: "T08" },
    { alias: "annual_report", reason: "Contains underscore", id: "T09" },
    { alias: "annual--report", reason: "Consecutive hyphens", id: "T10" },
    { alias: "-annual-report", reason: "Leading hyphen", id: "T11" },
    { alias: "annual-report-", reason: "Trailing hyphen", id: "T12" },
    { alias: "annual.report", reason: "Contains period", id: "T13" },
    { alias: "ann@l-report", reason: "Contains @ symbol", id: "T14" },
  ];

  for (const { alias, reason, id } of badAliases) {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/bad-alias",
        customAlias: alias,
      }),
    });
    const ok = r.status === 400;
    log(id, `Validation: ${reason}`, ok, `HTTP ${r.status}`);
  }

  // ─── SECTION D — Reserved alias rejection ───────────────────────────────
  const reservedTests = [
    { alias: "login", id: "T15" },
    { alias: "admin", id: "T16" },
    { alias: "api", id: "T17" },
    { alias: "dashboard", id: "T18" },
  ];

  for (const { alias, id } of reservedTests) {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/reserved-test",
        customAlias: alias,
      }),
    });
    const ok = r.status === 400;
    log(id, `Reserved alias "${alias}" rejected`, ok, `HTTP ${r.status}`);
  }

  // ─── SECTION E — Redirect with custom alias ────────────────────────────
  const alias2 = uniqueAlias();

  // Create a link for redirect testing
  {
    await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/redirect-target",
        customAlias: alias2,
      }),
    });
  }

  // T19: Redirect works with custom alias
  {
    const r = await fetch(`${BASE}/${alias2}`, { redirect: "manual" });
    const location = r.headers.get("location");
    const ok = r.status === 302 && location === "https://example.com/redirect-target";
    log("T19", "Redirect works with custom alias", ok, `HTTP ${r.status}, Location=${location}`);
  }

  // T20: Preview (/:code+) works with custom alias
  {
    const r = await req(`/${alias2}+`);
    const ok = r.status === 200 && r.body?.data?.shortCode === alias2;
    log("T20", "Preview works with custom alias", ok, `shortCode=${r.body?.data?.shortCode}`);
  }

  // ─── SECTION F — Alias availability check endpoint ─────────────────────
  // T21: Check available alias
  {
    const fresh = uniqueAlias();
    const r = await req(`/api/urls/check-alias?alias=${encodeURIComponent(fresh)}`);
    const ok = r.status === 200 && r.body?.data?.available === true;
    log("T21", "Check-alias: available alias", ok, `available=${r.body?.data?.available}`);
  }

  // T22: Check taken alias
  {
    const r = await req(`/api/urls/check-alias?alias=${encodeURIComponent(alias1)}`);
    const ok = r.status === 200 && r.body?.data?.available === false;
    log("T22", "Check-alias: taken alias", ok, `available=${r.body?.data?.available}`);
  }

  // T23: Check-alias with invalid format → 400
  {
    const r = await req(`/api/urls/check-alias?alias=${encodeURIComponent("a b")}`);
    const ok = r.status === 400;
    log("T23", "Check-alias: invalid format → 400", ok, `HTTP ${r.status}`);
  }

  // T24: Check-alias with reserved alias → 400
  {
    const r = await req(`/api/urls/check-alias?alias=admin`);
    const ok = r.status === 400;
    log("T24", "Check-alias: reserved alias → 400", ok, `HTTP ${r.status}`);
  }

  // ─── SECTION G — Deactivation preserves alias ──────────────────────────
  const alias3 = uniqueAlias();

  // Create then deactivate
  {
    await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/deactivate-test",
        customAlias: alias3,
      }),
    });

    // Deactivate
    const deactRes = await req(`/api/urls/${alias3}`, { method: "DELETE" });
    log("T25", "Deactivate custom alias link", deactRes.status === 200, `HTTP ${deactRes.status}`);
  }

  // T26: Deactivated alias cannot be reused by anyone
  {
    const r = await req("/api/urls", {
      method: "POST",
      body: JSON.stringify({
        originalUrl: "https://example.com/reuse-attempt",
        customAlias: alias3,
      }),
    });
    const ok = r.status === 409;
    log("T26", "Deactivated alias cannot be reused → 409", ok, `HTTP ${r.status}`);
  }

  // T27: Deactivated link returns 410 on redirect
  {
    const r = await fetch(`${BASE}/${alias3}`, { redirect: "manual" });
    const ok = r.status === 410;
    log("T27", "Deactivated custom link → 410 Gone", ok, `HTTP ${r.status}`);
  }

  // ─── SECTION H — List URLs includes isCustomAlias ──────────────────────
  // T28: List URLs returns isCustomAlias field
  {
    const r = await req("/api/urls");
    const ok =
      r.status === 200 &&
      Array.isArray(r.body?.data) &&
      r.body.data.some((u) => u.isCustomAlias === true) &&
      r.body.data.some((u) => u.isCustomAlias === false);
    log("T28", "List URLs includes isCustomAlias field", ok, `found ${r.body?.data?.length} URLs`);
  }

  // ─── Summary ───────────────────────────────────────────────────────────
  console.log("\n═══════════════════════════════════════════════════");
  console.log(`   Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
  console.log("═══════════════════════════════════════════════════\n");

  if (failed > 0) {
    console.log("Failed tests:");
    for (const r of results) {
      if (!r.ok) console.log(`  ${r.id}: ${r.description} — ${r.detail}`);
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}

run().catch((e) => {
  console.error("Test runner error:", e);
  process.exit(2);
});
