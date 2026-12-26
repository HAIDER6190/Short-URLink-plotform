const AbuseReport = require("../models/abuseReport");
const ModerationAction = require("../models/moderationAction");
const UserNotification = require("../models/userNotification");
const Url = require("../models/url");
const User = require("../models/user");
const adminService = require("./adminService");
const pushNotifier = require("../utils/pushNotifier");
const { logActivity, ACTIONS } = require("./activityService");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// ── Send Warning ───────────────────────────────────────────────────────

/**
 * Send a warning to the owner of a reported link.
 * Creates a moderation action, in-app notification, and sends an email.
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

    // Load the report
    const report = await AbuseReport.findById(reportId);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    // Find the URL by short code
    const url = await Url.findByCode(report.short_code);
    if (!url) {
        throw createError(
            `Link /${report.short_code} no longer exists. Cannot send a warning.`,
            404
        );
    }

    // Find the owner
    const owner = await User.findById(url.user_id);
    if (!owner) {
        throw createError("Link owner not found", 404);
    }

    // Check for existing active warning on this URL
    const existingWarning = await ModerationAction.findActiveWarningForUrl(report.short_code);
    if (existingWarning) {
        throw createError(
            `An active warning already exists for /${report.short_code}. Resolve it before sending a new one.`,
            409
        );
    }

    // Calculate deadline
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + Number(deadlineDays));

    // Create moderation action
    const action = await ModerationAction.create({
        reportId,
        adminId,
        targetUserId: owner.id,
        targetUrlId: url.id,
        shortCode: report.short_code,
        actionType: "warning",
        reason: reason.trim(),
        adminNotes: adminNotes?.trim() || null,
        deadline: deadline.toISOString(),
    });

    // Create in-app notification
    const notification = await UserNotification.create({
        userId: owner.id,
        moderationActionId: action.id,
        title: `Warning: /${report.short_code} has been flagged`,
        message: `Your link /${report.short_code} has been flagged for: ${reason.trim()}. Please take action by ${deadline.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.`,
        type: "warning",
    });

    // Send browser push notification (non-blocking)
    pushNotifier.sendToUser(owner.id, {
        title: `Warning: /${report.short_code} flagged`,
        body: `Your link has been flagged for: ${reason.trim()}. Please take action.`,
        url: "/dashboard/links",
    }).catch(() => {});

    // Email skipped — in-app notification only
    const emailResult = { sent: false, skipped: true };

    await ModerationAction.updateEmailStatus(action.id, {
        emailSent: false,
        emailError: "in_app_only",
    });

    // Update abuse report status
    await AbuseReport.updateStatus(reportId, {
        status: "reviewed",
        reviewNotes: `Warning sent to ${owner.email}`,
        actionTaken: "warning_sent",
        reviewedBy: adminId,
    });

    // Log activity: warning received by the target user
    logActivity({
        actorUserId: adminId,
        actorType: "admin",
        action: ACTIONS.WARNING_RECEIVED,
        entityType: "url",
        entityId: url.id,
        entityRef: report.short_code,
        metadata: { targetUserId: String(owner.id), reason: reason.trim() },
    });

    return { action, notification, emailResult };
}

// ── Deactivate Link & Notify ───────────────────────────────────────────

/**
 * Deactivate a reported link and notify the owner.
 * Uses existing Url.deactivateById() — only deactivates ONE specific URL.
 */
async function deactivateAndNotify(reportId, adminId, { reason, adminNotes }) {
    if (!reason || !reason.trim()) {
        throw createError("Reason is required", 400);
    }

    // Load the report
    const report = await AbuseReport.findById(reportId);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    // Find the URL
    const url = await Url.findByCode(report.short_code);
    if (!url) {
        throw createError(
            `Link /${report.short_code} no longer exists.`,
            404
        );
    }

    if (!url.is_active) {
        throw createError(
            `Link /${report.short_code} is already deactivated.`,
            400
        );
    }

    // Find the owner
    const owner = await User.findById(url.user_id);

    // Deactivate the specific URL using existing logic
    await Url.deactivateById(url.id);

    // If there's an active warning for this URL, resolve it
    const existingWarning = await ModerationAction.findActiveWarningForUrl(report.short_code);
    if (existingWarning) {
        await ModerationAction.resolve(existingWarning.id, {
            resolvedBy: adminId,
            resolutionNote: "Link deactivated by admin",
        });
    }

    // Create moderation action
    const action = await ModerationAction.create({
        reportId,
        adminId,
        targetUserId: owner?.id || null,
        targetUrlId: url.id,
        shortCode: report.short_code,
        actionType: "link_deactivation",
        reason: reason.trim(),
        adminNotes: adminNotes?.trim() || null,
    });

    let notification = null;

    if (owner) {
        // Create in-app notification
        notification = await UserNotification.create({
            userId: owner.id,
            moderationActionId: action.id,
            title: `Link /${report.short_code} deactivated`,
            message: `An administrator has deactivated your link /${report.short_code}. Reason: ${reason.trim()}`,
            type: "link_deactivated",
        });

        // Send browser push notification (non-blocking)
        pushNotifier.sendToUser(owner.id, {
            title: `Link /${report.short_code} deactivated`,
            body: `Your link has been deactivated. Reason: ${reason.trim()}`,
            url: "/dashboard/links",
        }).catch(() => {});

    }

    // Email skipped — in-app notification only
    const emailResult = { sent: false, skipped: true };

    await ModerationAction.updateEmailStatus(action.id, {
        emailSent: false,
        emailError: "in_app_only",
    });

    // Update abuse report status
    await AbuseReport.updateStatus(reportId, {
        status: "reviewed",
        reviewNotes: `Link /${report.short_code} deactivated`,
        actionTaken: "link_deactivated",
        reviewedBy: adminId,
    });

    // Log activity: link deactivated by admin via moderation
    if (owner) {
        logActivity({
            actorUserId: adminId,
            actorType: "admin",
            action: ACTIONS.LINK_DEACTIVATED_BY_ADMIN,
            entityType: "url",
            entityId: url.id,
            entityRef: report.short_code,
            metadata: { targetUserId: String(owner.id), reason: reason.trim() },
        });
    }

    return { action, notification, emailResult, url };
}

// ── Ban Account (from report) ──────────────────────────────────────────

/**
 * Ban the owner of a reported link's account.
 * Reuses existing adminService.banUser().
 */
async function banAccountFromReport(reportId, adminId, { duration, reason }) {
    if (!reason || !reason.trim()) {
        throw createError("Reason is required", 400);
    }

    if (!duration) {
        throw createError("Ban duration is required", 400);
    }

    // Load the report
    const report = await AbuseReport.findById(reportId);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    // Find the URL to get owner
    const url = await Url.findByCode(report.short_code);
    if (!url) {
        throw createError(
            `Link /${report.short_code} no longer exists. Cannot determine account owner.`,
            404
        );
    }

    const owner = await User.findById(url.user_id);
    if (!owner) {
        throw createError("Link owner not found", 404);
    }

    // Ban using existing adminService (handles validation, self-ban prevention, etc.)
    const bannedUser = await adminService.banUser(url.user_id, adminId, {
        duration,
        reason: reason.trim(),
    });

    // Create moderation action
    const action = await ModerationAction.create({
        reportId,
        adminId,
        targetUserId: owner.id,
        targetUrlId: url.id,
        shortCode: report.short_code,
        actionType: "account_ban",
        reason: reason.trim(),
    });

    // Create in-app notification
    const notification = await UserNotification.create({
        userId: owner.id,
        moderationActionId: action.id,
        title: "Account suspended",
        message: `Your account has been suspended. Reason: ${reason.trim()}`,
        type: "account_banned",
    });

    // Send browser push notification (non-blocking)
    pushNotifier.sendToUser(owner.id, {
        title: "Account suspended",
        body: `Your account has been suspended. Reason: ${reason.trim()}`,
        url: "/dashboard",
    }).catch(() => {});

    // Email skipped — in-app notification only
    const emailResult = { sent: false, skipped: true };

    await ModerationAction.updateEmailStatus(action.id, {
        emailSent: false,
        emailError: "in_app_only",
    });

    // Update abuse report status
    await AbuseReport.updateStatus(reportId, {
        status: "reviewed",
        reviewNotes: `Account ${owner.email} banned (${duration})`,
        actionTaken: "account_banned",
        reviewedBy: adminId,
    });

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
