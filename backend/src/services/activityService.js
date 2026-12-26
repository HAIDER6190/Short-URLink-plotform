/**
 * activityService.js
 * ------------------
 * Centralized activity logging for the ShortLink platform.
 *
 * Rules:
 * - logActivity() NEVER throws — it is always fire-and-forget.
 * - Public link clicks remain in url_clicks (unchanged).
 * - Admin actions use actorType='admin', customer actions use 'customer'.
 * - Only log successful, completed actions.
 * - Never log passwords, tokens, or sensitive personal data.
 */

const pool = require("../config/db");

// ── Action Constants ───────────────────────────────────────────────────────

const ACTIONS = {
  // Account
  ACCOUNT_REGISTERED: "account_registered",

  // Links
  LINK_CREATED: "link_created",
  LINK_DEACTIVATED: "link_deactivated",

  // QR
  QR_GENERATED: "qr_generated",
  QR_DOWNLOADED: "qr_downloaded",

  // Admin-initiated moderation
  LINK_DEACTIVATED_BY_ADMIN: "link_deactivated_by_admin",
  ACCOUNT_BANNED: "account_banned",
  ACCOUNT_UNBANNED: "account_unbanned",
  WARNING_RECEIVED: "warning_received",
};

// ── Core Logging Function ─────────────────────────────────────────────────

/**
 * Log a single activity event.
 *
 * @param {object} opts
 * @param {string|number} opts.actorUserId  - The DB user id who performed the action
 * @param {string}        opts.actorType    - 'customer' | 'admin'
 * @param {string}        opts.action       - One of ACTIONS.*
 * @param {string}        [opts.entityType] - 'url' | 'account' | 'qr' | null
 * @param {string|number} [opts.entityId]   - DB id of the affected entity
 * @param {string}        [opts.entityRef]  - Human-readable ref (e.g. short_code)
 * @param {object}        [opts.metadata]   - Extra safe JSONB data
 */
async function logActivity({
  actorUserId,
  actorType = "customer",
  action,
  entityType = null,
  entityId = null,
  entityRef = null,
  metadata = {},
}) {
  try {
    if (!actorUserId || !action) return;

    await pool.query(
      `INSERT INTO activity_logs
         (actor_user_id, actor_type, action, entity_type, entity_id, entity_ref, metadata, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        actorUserId,
        actorType,
        action,
        entityType,
        entityId ? String(entityId) : null,
        entityRef,
        JSON.stringify(metadata),
      ]
    );
  } catch (err) {
    // Activity logging must never break a business operation
    console.error("[activityService] Failed to log activity:", err.message, { action, actorUserId });
  }
}

module.exports = { logActivity, ACTIONS };
