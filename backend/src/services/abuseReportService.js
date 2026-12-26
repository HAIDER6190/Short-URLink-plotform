const AbuseReport = require("../models/abuseReport");
const Url = require("../models/url");

const VALID_CATEGORIES = [
    "phishing",
    "malware",
    "spam",
    "inappropriate_content",
    "copyright_violation",
    "other",
];

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

/**
 * Submit an abuse report for a short link
 */
async function submitReport({ shortCode, reportCategory, explanation, reporterIp }) {
    // Validate short code format
    if (!shortCode || typeof shortCode !== "string" || !shortCode.trim()) {
        throw createError("Short code is required", 400);
    }

    shortCode = shortCode.trim();

    // Validate category
    if (!reportCategory || typeof reportCategory !== "string") {
        throw createError("Report category is required", 400);
    }

    reportCategory = reportCategory.trim().toLowerCase();

    if (!VALID_CATEGORIES.includes(reportCategory)) {
        throw createError(
            `Invalid category. Valid options: ${VALID_CATEGORIES.join(", ")}`,
            400
        );
    }

    // Validate explanation length
    if (explanation !== undefined && explanation !== null) {
        if (typeof explanation !== "string") {
            throw createError("Explanation must be a string", 400);
        }

        explanation = explanation.trim();

        if (explanation.length > 1000) {
            throw createError("Explanation must be 1000 characters or less", 400);
        }
    }

    // Verify the short code exists (optional - allows reporting even if link was deleted)
    const url = await Url.findByCode(shortCode);
    if (!url) {
        // Still allow the report but note that the link may not exist
        // This prevents attackers from probing which short codes exist
    }

    // Create the report
    return await AbuseReport.create({
        shortCode,
        reportCategory,
        explanation,
        reporterIp,
    });
}

module.exports = {
    submitReport,
    VALID_CATEGORIES,
};
