const abuseReportService = require("../services/abuseReportService");

async function submitReport(req, res, next) {
    try {
        const { shortCode, reportCategory, explanation } = req.body;

        // Get reporter IP from request (may be undefined if behind proxy).
        // req.ip respects the trust proxy setting; req.socket.remoteAddress
        // is the raw TCP peer (replaces the deprecated req.connection).
        const reporterIp = req.ip || req.socket?.remoteAddress;

        const report = await abuseReportService.submitReport({
            shortCode,
            reportCategory,
            explanation,
            reporterIp,
        });

        return res.status(201).json({
            success: true,
            message: "Abuse report submitted successfully. Thank you for helping keep our platform safe.",
            data: {
                id: report.id,
                shortCode: report.short_code,
                category: report.report_category,
                status: report.status,
                createdAt: report.created_at,
            },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    submitReport,
};
