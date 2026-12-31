const adminService = require("../services/adminService");
const JobQueue = require("../models/jobQueue");

// ── Abuse Reports ──────────────────────────────────────────────────────

async function listReports(req, res, next) {
    try {
        const { status } = req.query;
        const reports = await adminService.listReports({ status });

        return res.status(200).json({
            success: true,
            data: reports,
        });
    } catch (error) {
        next(error);
    }
}

async function getReport(req, res, next) {
    try {
        const report = await adminService.getReport(req.params.id);

        return res.status(200).json({
            success: true,
            data: report,
        });
    } catch (error) {
        next(error);
    }
}

async function reviewReport(req, res, next) {
    try {
        const { status, reviewNotes, actionTaken } = req.body;

        const report = await adminService.reviewReport(req.params.id, {
            status,
            reviewNotes,
            actionTaken,
            adminId: req.user.id,
        });

        return res.status(200).json({
            success: true,
            message: "Report reviewed successfully",
            data: report,
        });
    } catch (error) {
        next(error);
    }
}

// ── URLs ───────────────────────────────────────────────────────────────

async function listAllUrls(req, res, next) {
    try {
        const urls = await adminService.listAllUrls();

        return res.status(200).json({
            success: true,
            data: urls,
        });
    } catch (error) {
        next(error);
    }
}

async function deactivateUrl(req, res, next) {
    try {
        const rawReason = req.body?.reason;
        const reason = typeof rawReason === "string" ? rawReason.trim() : "";

        if (!reason) {
            return res.status(400).json({
                error: "Deactivation reason is required.",
            });
        }

        if (reason.length > 500) {
            return res.status(400).json({
                error: "Deactivation reason must be 500 characters or fewer.",
            });
        }

        const result = await adminService.deactivateUrl(req.params.id, {
            adminId: req.user.id,
            reason,
        });
        const url = result?.url || result;

        return res.status(200).json({
            success: true,
            message: "URL deactivated successfully and owner notified.",
            data: {
                id: url.id,
                shortCode: url.short_code,
                isActive: url.is_active,
                reason,
                notificationSent: Boolean(result?.notification),
            },
        });
    } catch (error) {
        next(error);
    }
}

// ── Users ──────────────────────────────────────────────────────────────

async function listAllUsers(req, res, next) {
    try {
        const users = await adminService.listAllUsers();

        return res.status(200).json({
            success: true,
            data: users,
        });
    } catch (error) {
        next(error);
    }
}

async function deactivateUser(req, res, next) {
    try {
        const user = await adminService.deactivateUser(
            req.params.id,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: "User deactivated successfully",
            data: {
                id: user.id,
                email: user.email,
                isActive: user.is_active,
            },
        });
    } catch (error) {
        next(error);
    }
}

// ── User Detail & Ban System ───────────────────────────────────────────

async function getUserDetail(req, res, next) {
    try {
        const { period } = req.query;
        const user = await adminService.getUserDetail(req.params.id, { period });

        return res.status(200).json({
            success: true,
            data: user,
        });
    } catch (error) {
        next(error);
    }
}

async function banUser(req, res, next) {
    try {
        const { duration, reason } = req.body;
        const user = await adminService.banUser(req.params.id, req.user.id, {
            duration,
            reason,
        });

        return res.status(200).json({
            success: true,
            message: "User banned successfully",
            data: user,
        });
    } catch (error) {
        next(error);
    }
}

async function unbanUser(req, res, next) {
    try {
        const user = await adminService.unbanUser(req.params.id, req.user.id);

        return res.status(200).json({
            success: true,
            message: "User unbanned successfully",
            data: user,
        });
    } catch (error) {
        next(error);
    }
}

// ── Platform Overview Analytics ───────────────────────────────────────

async function getPlatformAnalytics(req, res, next) {
    try {
        const { period } = req.query;
        const analytics = await adminService.getPlatformAnalytics({ period });

        return res.status(200).json({
            success: true,
            data: analytics,
        });
    } catch (error) {
        next(error);
    }
}

// ── Dead-Letter Queue (DLQ) Management ────────────────────────────────

async function listDeadLetterJobs(req, res, next) {
    try {
        const { limit, offset, jobType, pendingOnly } = req.query;
        const jobs = await JobQueue.listDeadLetterJobs({
            limit,
            offset,
            jobType: jobType || null,
            pendingOnly: pendingOnly === "true",
        });

        return res.status(200).json({
            success: true,
            data: jobs,
        });
    } catch (error) {
        next(error);
    }
}

async function replayDeadLetterJob(req, res, next) {
    try {
        const result = await JobQueue.replayDeadLetterJob(req.params.id, req.user.id);
        if (!result) {
            return res.status(404).json({
                error: "Dead-letter job not found",
            });
        }

        const { triggerDrain } = require("../queue/jobWorker");
        setImmediate(() => {
            triggerDrain().catch(() => {});
        });

        return res.status(200).json({
            success: true,
            message: "Dead-letter job re-enqueued successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listReports,
    getReport,
    reviewReport,
    listAllUrls,
    deactivateUrl,
    listAllUsers,
    deactivateUser,
    getUserDetail,
    banUser,
    unbanUser,
    getPlatformAnalytics,
    listDeadLetterJobs,
    replayDeadLetterJob,
};

