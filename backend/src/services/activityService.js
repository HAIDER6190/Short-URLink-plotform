/**
 * activityService.js
 * ------------------
 * Centralized activity logging for the ShortLink platform.
 *
 * Rules:
 * - logActivity() NEVER throws — enqueues onto background_jobs for automatic retry.
 * - writeActivityLog() executes the PostgreSQL insert (used by jobWorker).
 * - Never log passwords, tokens, or sensitive personal data.
 */

const pool = require("../config/db");
const { enqueueJob } = require("../queue/queueAdapter");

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

/**
 * Persist an activity row directly in PostgreSQL (invoked by jobWorker).
 */
async function writeActivityLog({
  actorUserId,
  actorType = "customer",
  action,
  entityType = null,
  entityId = null,
  entityRef = null,
  metadata = {},
}) {
  if (!actorUserId || !action) return null;

  const { rows } = await pool.query(
    `INSERT INTO activity_logs
       (actor_user_id, actor_type, action, entity_type, entity_id, entity_ref, metadata, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     RETURNING *`,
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

  return rows[0] || null;
}

/**
 * Queue a single activity event safely without throwing.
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

    await enqueueJob(
      "log_activity",
      {
        actorUserId,
        actorType,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
        entityRef,
        metadata,
      },
      { maxAttempts: 4 }
    );
  } catch (err) {
    // Activity logging must never break a business operation
    console.error("[activityService] Failed to enqueue activity:", err.message, {
      action,
      actorUserId,
    });
  }
}

module.exports = { logActivity, writeActivityLog, ACTIONS };
