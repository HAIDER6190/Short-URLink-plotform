/**
 * validateAlias.js
 *
 * Centralised custom-alias validation for the ShortLink platform.
 * Both the service layer and (mirrored in frontend) use the same rules.
 *
 * Rules
 * ─────
 * • 3–20 characters
 * • Only lowercase letters, digits, and hyphens
 * • Hyphens between alphanumeric segments only (no leading / trailing / consecutive)
 * • Reserved aliases are rejected to prevent route conflicts
 *
 * Regex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
 */

"use strict";

/** Minimum / maximum alias length */
const ALIAS_MIN_LENGTH = 3;
const ALIAS_MAX_LENGTH = 20;

/** Core pattern — lowercase alnum segments separated by single hyphens */
const ALIAS_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Reserved aliases compiled from:
 *   • app.js  : top-level route prefixes (/:code redirect, /:code+ preview)
 *   • authRoute.js  : /api/auth/…
 *   • userRoute.js  : /api/users/…
 *   • adminRoutes.js : /api/admin/…
 *   • analyticsRoutes (assumed) : /api/analytics/…
 *   • abuseRoute : /api/abuse/…
 *   • Frontend Next.js pages: /login, /signup, /dashboard, /verify-email,
 *                              /forgot-password, /reset-password
 *   • Common sense additions from spec
 */
const RESERVED_ALIASES = new Set([
  // ── Backend route segments ────────────────────────────────────────────────
  "api",
  "auth",
  "health",
  "users",
  "urls",
  "admin",
  "analytics",
  "abuse",
  "reports",

  // ── Auth sub-paths ────────────────────────────────────────────────────────
  "login",
  "logout",
  "register",
  "signup",
  "verify",
  "send-verification",
  "forgot-password",
  "reset-password",
  "verify-email",

  // ── Frontend pages ────────────────────────────────────────────────────────
  "dashboard",
  "settings",
  "profile",

  // ── Common squatting targets ──────────────────────────────────────────────
  "shortlink",
  "short",
  "link",
  "links",
  "home",
  "about",
  "contact",
  "help",
  "support",
  "terms",
  "privacy",
  "legal",
  "status",
  "www",
  "mail",
  "email",
  "app",
  "web",
  "cdn",
  "static",
  "assets",
]);

/**
 * Validate a custom alias string.
 *
 * @param {string} alias - The raw alias to validate (before or after normalisation).
 * @throws {Error} with `.statusCode` set to 400 for validation failures.
 * @returns {string} The normalised (lowercase, trimmed) alias on success.
 */
function validateCustomAlias(alias) {
  if (typeof alias !== "string") {
    const err = new Error("Custom alias must be a string.");
    err.statusCode = 400;
    throw err;
  }

  // Normalise: trim whitespace, convert to lowercase
  const normalised = alias.trim().toLowerCase();

  if (normalised.length === 0) {
    const err = new Error("Custom alias cannot be empty.");
    err.statusCode = 400;
    throw err;
  }

  if (normalised.length < ALIAS_MIN_LENGTH) {
    const err = new Error(
      `Custom alias must be at least ${ALIAS_MIN_LENGTH} characters long.`
    );
    err.statusCode = 400;
    throw err;
  }

  if (normalised.length > ALIAS_MAX_LENGTH) {
    const err = new Error(
      `Custom alias must be ${ALIAS_MAX_LENGTH} characters or fewer.`
    );
    err.statusCode = 400;
    throw err;
  }

  if (!ALIAS_REGEX.test(normalised)) {
    const err = new Error(
      "Custom alias may only contain lowercase letters, numbers, and hyphens. " +
        "It must start and end with a letter or number, and cannot contain consecutive hyphens."
    );
    err.statusCode = 400;
    throw err;
  }

  if (RESERVED_ALIASES.has(normalised)) {
    const err = new Error(
      `"${normalised}" is a reserved alias and cannot be used.`
    );
    err.statusCode = 400;
    throw err;
  }

  return normalised;
}

module.exports = {
  ALIAS_REGEX,
  ALIAS_MIN_LENGTH,
  ALIAS_MAX_LENGTH,
  RESERVED_ALIASES,
  validateCustomAlias,
};
