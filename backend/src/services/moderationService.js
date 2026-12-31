const pool = require("../config/db");
const AbuseReport = require("../models/abuseReport");
const ModerationAction = require("../models/moderationAction");
const UserNotification = require("../models/userNotification");
const Url = require("../models/url");
const User = require("../models/user");
const adminService = require("./adminService");
const pushNotifier = require("../utils/pushNotifier");
const { logActivity, ACTIONS } = require("./activityService");
const { invalidateCachedUrl } = require("../utils/urlCache");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// ── Send Warning ───────────────────────────────────────────────────────

/**
 * Send a warning to the owner of a reported link.
 * Creates a moderation action, in-app notification, and updates report atomically.
 */
async function sendWarning(reportId, adminId, { reason, adminNotes, deadlineDays }) {
    if (!reason || !reason.trim()) {
        throw createError("Reason is required", 400);
    }

    const validDeadlines = [3, 7, 11, 16];
    if (!validDeadlines.includes(Number(deadlineDays))) {
        throw createError(
            `Invalid deadline. Valid options: ${validDeadlines.join(", ")} days`,
            400
        );
    }

    const trimmedReason = reason.trim();
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + Number(deadlineDays));

    const { action, notification, owner, report, url } = await pool.withTransaction(
        async (tx) => {
            const reportRow = await AbuseReport.findById(reportId, {
                db: tx,
                forUpdate: true,
            });
            if (!reportRow) {
                throw createError("Abuse report not found", 404);
            }

            const urlRow = await Url.findByCode(reportRow.short_code, {
                db: tx,
                forUpdate: true,
            });
            if (!urlRow) {
                throw createError(
                    `Link /${reportRow.short_code} no longer exists. Cannot send a warning.`,
                    404
                );
            }

            const ownerRow = await User.findById(urlRow.user_id, { db: tx });
            if (!ownerRow) {
                throw createError("Link owner not found", 404);
            }

            const existingWarning = await ModerationAction.findActiveWarningForUrl(
                reportRow.short_code,
                { db: tx, forUpdate: true }
            );
            if (existingWarning) {
                throw createError(
                    `An active warning already exists for /${reportRow.short_code}. Resolve it before sending a new one.`,
                    409
                );
            }

            const createdAction = await ModerationAction.create({
                reportId,
                adminId,
                targetUserId: ownerRow.id,
                targetUrlId: urlRow.id,
                shortCode: reportRow.short_code,
                actionType: "warning",
                reason: trimmedReason,
                adminNotes: adminNotes?.trim() || null,
                deadline: deadline.toISOString(),
                db: tx,
            });

            const createdNotification = await UserNotification.create({
                userId: ownerRow.id,
                moderationActionId: createdAction.id,
                title: `Warning: /${reportRow.short_code} has been flagged`,
                message: `Your link /${reportRow.short_code} has been flagged for: ${trimmedReason}. Please take action by ${deadline.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`,
                type: "warning",
                db: tx,
            });

            await ModerationAction.updateEmailStatus(createdAction.id, {
                emailSent: false,
                emailError: "in_app_only",
                db: tx,
            });

            await AbuseReport.updateStatus(reportId, {
                status: "reviewed",
                reviewNotes: `Warning sent to ${ownerRow.email}`,
                actionTaken: "warning_sent",
                reviewedBy: adminId,
                db: tx,
            });

            return {
                action: createdAction,
                notification: createdNotification,
                owner: ownerRow,
                report: reportRow,
                url: urlRow,
            };
        }
    );

    // Side effects run strictly AFTER transaction COMMIT
    pushNotifier
        .sendToUser(owner.id, {
            title: `Warning: /${report.short_code} flagged`,
            body: `Your link has been flagged for: ${trimmedReason}. Please take action.`,
            url: "/dashboard/links",
        })
        .catch(() => {});

    logActivity({
        actorUserId: adminId,
        actorType: "admin",
        action: ACTIONS.WARNING_RECEIVED,
        entityType: "url",
        entityId: url.id,
        entityRef: report.short_code,
        metadata: { targetUserId: String(owner.id), reason: trimmedReason },
    });

    const emailResult = { sent: false, skipped: true };
    return { action, notification, emailResult };
}

// ── Deactivate Link & Notify ───────────────────────────────────────────

/**
 * Deactivate a reported link and notify the owner atomically.
 * Uses existing Url.deactivateById() — only deactivates ONE specific URL.
 */
async function deactivateAndNotify(reportId, adminId, { reason, adminNotes }) {
    if (!reason || !reason.trim()) {
        throw createError("Reason is required", 400);
    }

    const trimmedReason = reason.trim();

    const { action, notification, owner, url, report } = await pool.withTransaction(
        async (tx) => {
            const reportRow = await AbuseReport.findById(reportId, {
                db: tx,
                forUpdate: true,
            });
            if (!reportRow) {
                throw createError("Abuse report not found", 404);
            }

            const urlRow = await Url.findByCode(reportRow.short_code, {
                db: tx,
                forUpdate: true,
            });
            if (!urlRow) {
                throw createError(
                    `Link /${reportRow.short_code} no longer exists.`,
                    404
                );
            }

            if (!urlRow.is_active) {
                throw createError(
                    `Link /${reportRow.short_code} is already deactivated.`,
                    400
                );
            }

            const ownerRow = await User.findById(urlRow.user_id, { db: tx });

            await Url.deactivateById(urlRow.id, { db: tx });

            const existingWarning = await ModerationAction.findActiveWarningForUrl(
                reportRow.short_code,
                { db: tx, forUpdate: true }
            );
            if (existingWarning) {
                await ModerationAction.resolve(existingWarning.id, {
                    resolvedBy: adminId,
                    resolutionNote: "Link deactivated by admin",
                    db: tx,
                });
            }

            const createdAction = await ModerationAction.create({
                reportId,
                adminId,
                targetUserId: ownerRow?.id || null,
                targetUrlId: urlRow.id,
                shortCode: reportRow.short_code,
                actionType: "link_deactivation",
                reason: trimmedReason,
                adminNotes: adminNotes?.trim() || null,
                db: tx,
            });

            let createdNotification = null;
            if (ownerRow) {
                createdNotification = await UserNotification.create({
                    userId: ownerRow.id,
                    moderationActionId: createdAction.id,
                    title: `Link /${reportRow.short_code} deactivated`,
                    message: `An administrator has deactivated your link /${reportRow.short_code}. Reason: ${trimmedReason}`,
                    type: "link_deactivated",
                    db: tx,
                });
            }

            await ModerationAction.updateEmailStatus(createdAction.id, {
                emailSent: false,
                emailError: "in_app_only",
                db: tx,
            });

            await AbuseReport.updateStatus(reportId, {
                status: "reviewed",
                reviewNotes: `Link /${reportRow.short_code} deactivated`,
                actionTaken: "link_deactivated",
                reviewedBy: adminId,
                db: tx,
            });

            return {
                action: createdAction,
                notification: createdNotification,
                owner: ownerRow,
                url: urlRow,
                report: reportRow,
            };
        }
    );

    // Side effects run strictly AFTER transaction COMMIT
    await invalidateCachedUrl(url.short_code);

    if (owner) {
        pushNotifier
            .sendToUser(owner.id, {
                title: `Link /${report.short_code} deactivated`,
                body: `Your link has been deactivated. Reason: ${trimmedReason}`,
                url: "/dashboard/links",
            })
            .catch(() => {});

        logActivity({
            actorUserId: adminId,
            actorType: "admin",
            action: ACTIONS.LINK_DEACTIVATED_BY_ADMIN,
            entityType: "url",
            entityId: url.id,
            entityRef: report.short_code,
            metadata: { targetUserId: String(owner.id), reason: trimmedReason },
        });
    }

    const emailResult = { sent: false, skipped: true };
    return { action, notification, emailResult, url };
}

// ── Ban Account (from report) ──────────────────────────────────────────

/**
 * Ban the owner of a reported link's account atomically with moderation records.
 */
async function banAccountFromReport(reportId, adminId, { duration, reason }) {
    if (!reason || !reason.trim()) {
        throw createError("Reason is required", 400);
    }

    if (!duration) {
        throw createError("Ban duration is required", 400);
    }

    const trimmedReason = reason.trim();

    const { action, notification, bannedUser, owner, report } = await pool.withTransaction(
        async (tx) => {
            const reportRow = await AbuseReport.findById(reportId, {
                db: tx,
                forUpdate: true,
            });
            if (!reportRow) {
                throw createError("Abuse report not found", 404);
            }

            const urlRow = await Url.findByCode(reportRow.short_code, { db: tx });
            if (!urlRow) {
                throw createError(
                    `Link /${reportRow.short_code} no longer exists. Cannot determine account owner.`,
                    404
                );
            }

            const ownerRow = await User.findById(urlRow.user_id, { db: tx });
            if (!ownerRow) {
                throw createError("Link owner not found", 404);
            }

            const updatedBannedUser = await adminService.banUser(urlRow.user_id, adminId, {
                duration,
                reason: trimmedReason,
                db: tx,
            });

            const createdAction = await ModerationAction.create({
                reportId,
                adminId,
                targetUserId: ownerRow.id,
                targetUrlId: urlRow.id,
                shortCode: reportRow.short_code,
                actionType: "account_ban",
                reason: trimmedReason,
                db: tx,
            });

            const createdNotification = await UserNotification.create({
                userId: ownerRow.id,
                moderationActionId: createdAction.id,
                title: "Account suspended",
                message: `Your account has been suspended. Reason: ${trimmedReason}`,
                type: "account_banned",
                db: tx,
            });

            await ModerationAction.updateEmailStatus(createdAction.id, {
                emailSent: false,
                emailError: "in_app_only",
                db: tx,
            });

            await AbuseReport.updateStatus(reportId, {
                status: "reviewed",
                reviewNotes: `Account ${ownerRow.email} banned (${duration})`,
                actionTaken: "account_banned",
                reviewedBy: adminId,
                db: tx,
            });

            return {
                action: createdAction,
                notification: createdNotification,
                bannedUser: updatedBannedUser,
                owner: ownerRow,
                report: reportRow,
            };
        }
    );

    // Side effects run strictly AFTER transaction COMMIT
    logActivity({
        actorUserId: adminId,
        actorType: "admin",
        action: ACTIONS.ACCOUNT_BANNED,
        entityType: "account",
        entityId: owner.id,
        metadata: { targetUserId: String(owner.id), duration, reason: trimmedReason },
    });

    pushNotifier
        .sendToUser(owner.id, {
            title: "Account suspended",
            body: `Your account has been suspended. Reason: ${trimmedReason}`,
            url: "/dashboard",
        })
        .catch(() => {});

    const emailResult = { sent: false, skipped: true };
    return { action, notification, emailResult, user: bannedUser };
}

// ── Report Detail (enriched) ───────────────────────────────────────────

/**
 * Get a report with linked URL info, owner info, and moderation history.
 */
async function getReportDetail(reportId) {
    const report = await AbuseReport.findById(reportId);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    // Enrich with URL details
    const url = await Url.findByCode(report.short_code);

    // Enrich with owner details (if URL exists)
    let owner = null;
    if (url) {
        owner = await User.findById(url.user_id);
    }

    // Load moderation history for this report
    const moderationHistory = await ModerationAction.findByReportId(reportId);

    return {
        report,
        url: url
            ? {
                  id: url.id,
                  shortCode: url.short_code,
                  originalUrl: url.original_url,
                  isActive: url.is_active,
                  createdAt: url.created_at,
                  expiresAt: url.expires_at,
              }
            : null,
        owner: owner
            ? {
                  id: owner.id,
                  fullName: owner.full_name,
                  email: owner.email,
                  isActive: owner.is_active,
                  role: owner.role,
                  bannedUntil: owner.banned_until,
                  banReason: owner.ban_reason,
              }
            : null,
        moderationHistory,
    };
}

/**
 * Get moderation history for a report.
 */
async function getReportModerationHistory(reportId) {
    const report = await AbuseReport.findById(reportId);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    return ModerationAction.findByReportId(reportId);
}

// ── Resolve Action ─────────────────────────────────────────────────────

/**
 * Manually resolve/close a moderation action (e.g., warning).
 */
async function resolveAction(actionId, adminId, { resolutionNote }) {
    const action = await ModerationAction.findById(actionId);
    if (!action) {
        throw createError("Moderation action not found", 404);
    }

    if (action.resolved_at) {
        throw createError("This action is already resolved", 400);
    }

    return ModerationAction.resolve(actionId, {
        resolvedBy: adminId,
        resolutionNote: resolutionNote?.trim() || null,
    });
}

// ── User-Facing ────────────────────────────────────────────────────────

/**
 * Get active warnings for a user (used by user dashboard).
 */
async function getActiveWarningsForUser(userId) {
    return ModerationAction.findActiveWarningsForUser(userId);
}

module.exports = {
    sendWarning,
    deactivateAndNotify,
    banAccountFromReport,
    getReportDetail,
    getReportModerationHistory,
    resolveAction,
    getActiveWarningsForUser,
};
