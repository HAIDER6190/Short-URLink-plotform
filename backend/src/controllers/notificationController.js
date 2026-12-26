const UserNotification = require("../models/userNotification");
const moderationService = require("../services/moderationService");

// ── List Notifications ─────────────────────────────────────────────────

async function getMyNotifications(req, res, next) {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
        const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
        const unreadOnly = req.query.unreadOnly === "true";

        const notifications = await UserNotification.findByUserId(req.user.id, {
            limit,
            offset,
            unreadOnly,
        });

        return res.status(200).json({
            success: true,
            data: notifications,
        });
    } catch (error) {
        next(error);
    }
}

// ── Get Single Notification ────────────────────────────────────────────

async function getNotificationById(req, res, next) {
    try {
        const notification = await UserNotification.findByIdForUser(req.params.id, req.user.id);

        if (!notification) {
            return res.status(404).json({
                error: "Notification not found or not yours",
            });
        }

        return res.status(200).json({
            success: true,
            data: notification,
        });
    } catch (error) {
        next(error);
    }
}

// ── Unread Count ───────────────────────────────────────────────────────

async function getUnreadCount(req, res, next) {
    try {
        const count = await UserNotification.countUnread(req.user.id);

        return res.status(200).json({
            success: true,
            data: { count },
        });
    } catch (error) {
        next(error);
    }
}

// ── Mark as Read ───────────────────────────────────────────────────────

async function markAsRead(req, res, next) {
    try {
        const notification = await UserNotification.markAsRead(req.params.id, req.user.id);

        if (!notification) {
            return res.status(404).json({
                error: "Notification not found or not yours",
            });
        }

        return res.status(200).json({
            success: true,
            data: notification,
        });
    } catch (error) {
        next(error);
    }
}

// ── Mark All as Read ───────────────────────────────────────────────────

async function markAllAsRead(req, res, next) {
    try {
        const count = await UserNotification.markAllAsRead(req.user.id);

        return res.status(200).json({
            success: true,
            data: { markedCount: count },
        });
    } catch (error) {
        next(error);
    }
}

// ── Active Warnings ────────────────────────────────────────────────────

async function getMyWarnings(req, res, next) {
    try {
        const warnings = await moderationService.getActiveWarningsForUser(req.user.id);

        return res.status(200).json({
            success: true,
            data: warnings,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getMyNotifications,
    getNotificationById,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    getMyWarnings,
};
