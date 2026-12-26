const adminService = require("../services/adminService");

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
        const url = await adminService.deactivateUrl(req.params.id);

        return res.status(200).json({
            success: true,
            message: "URL deactivated successfully",
            data: {
                id: url.id,
                shortCode: url.short_code,
                isActive: url.is_active,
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
};

