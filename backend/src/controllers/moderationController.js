const moderationService = require("../services/moderationService");

// ── Send Warning ───────────────────────────────────────────────────────

async function sendWarning(req, res, next) {
    try {
        const { reason, adminNotes, deadlineDays } = req.body;

        const result = await moderationService.sendWarning(req.params.id, req.user.id, {
            reason,
            adminNotes,
            deadlineDays,
        });

        return res.status(200).json({
            success: true,
            message: "Warning sent successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

// ── Deactivate Link & Notify ───────────────────────────────────────────

async function deactivateAndNotify(req, res, next) {
    try {
        const { reason, adminNotes } = req.body;

        const result = await moderationService.deactivateAndNotify(req.params.id, req.user.id, {
            reason,
            adminNotes,
        });

        return res.status(200).json({
            success: true,
            message: "Link deactivated and owner notified",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

// ── Ban Account (from report) ──────────────────────────────────────────

async function banAccountFromReport(req, res, next) {
    try {
        const { duration, reason } = req.body;

        const result = await moderationService.banAccountFromReport(req.params.id, req.user.id, {
            duration,
            reason,
        });

        return res.status(200).json({
            success: true,
            message: "Account banned and owner notified",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

// ── Report Detail (enriched) ───────────────────────────────────────────

async function getReportDetail(req, res, next) {
    try {
        const detail = await moderationService.getReportDetail(req.params.id);

        return res.status(200).json({
            success: true,
            data: detail,
        });
    } catch (error) {
        next(error);
    }
}

// ── Report History ─────────────────────────────────────────────────────

async function getReportHistory(req, res, next) {
    try {
        const history = await moderationService.getReportModerationHistory(req.params.id);

        return res.status(200).json({
            success: true,
            data: history,
        });
    } catch (error) {
        next(error);
    }
}

// ── Resolve Action ─────────────────────────────────────────────────────

async function resolveAction(req, res, next) {
    try {
        const { resolutionNote } = req.body;

        const action = await moderationService.resolveAction(
            req.params.actionId,
            req.user.id,
            { resolutionNote }
        );

        return res.status(200).json({
            success: true,
            message: "Action resolved",
            data: action,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    sendWarning,
    deactivateAndNotify,
    banAccountFromReport,
    getReportDetail,
    getReportHistory,
    resolveAction,
};
