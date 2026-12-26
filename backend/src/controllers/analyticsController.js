const Analytics = require("../models/analytics");
const analyticsService = require("../services/analyticsService");

const VALID_PERIODS = analyticsService.VALID_PERIODS;

async function getOverview(req, res, next) {
    try {
        const data = await analyticsService.getDashboardOverviewData(
            req.user.id,
            req.query
        );

        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        next(error);
    }
}

async function getDailyClicks(req, res, next) {
    try {
        const period = req.query.period || "7d";
        const days = VALID_PERIODS[period];

        if (!days) {
            const error = new Error(
                `Invalid period "${period}". Supported values: ${Object.keys(VALID_PERIODS).join(", ")}`
            );
            error.statusCode = 400;
            return next(error);
        }

        const rows = await Analytics.getDailyClicks(req.user.id, days);

        return res.status(200).json({
            success: true,
            data: {
                period,
                clicks: rows.map((row) => ({
                    date: row.date.toISOString().slice(0, 10),
                    clicks: row.clicks,
                })),
            },
        });
    } catch (error) {
        next(error);
    }
}

async function getTopLinks(req, res, next) {
    try {
        const rawLimit = req.query.limit;
        let limit = 5;

        if (rawLimit !== undefined) {
            limit = Number(rawLimit);

            if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
                const error = new Error(
                    "Limit must be an integer between 1 and 20"
                );
                error.statusCode = 400;
                return next(error);
            }
        }

        const rawStatus = req.query.status;
        const validStatuses = ["all", "active", "expired", "inactive", "deactivated"];
        let status = "all";

        if (rawStatus !== undefined) {
            const normalizedStatus = String(rawStatus).toLowerCase();
            if (!validStatuses.includes(normalizedStatus)) {
                const error = new Error(
                    "Status must be one of: all, active, expired, inactive, deactivated"
                );
                error.statusCode = 400;
                return next(error);
            }
            status = normalizedStatus;
        }

        const rows = await Analytics.getTopLinks(req.user.id, limit, status);

        return res.status(200).json({
            success: true,
            data: {
                links: rows.map((row) => ({
                    shortCode: row.short_code,
                    originalUrl: row.original_url,
                    totalClicks: row.total_clicks,
                    createdAt: row.created_at,
                    expiresAt: row.expires_at,
                    isActive: row.is_active,
                    isCustomAlias: Boolean(row.is_custom_alias),
                })),
            },
        });
    } catch (error) {
        next(error);
    }
}

const MAX_SOURCES = 10;
const MAX_COUNTRIES = 10;
const DIRECT_LABEL = "Direct / Unknown";

const countryNameFormatter =
    typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
        ? new Intl.DisplayNames(["en"], { type: "region" })
        : null;

function formatCountryName(countryCode) {
    if (!countryCode || countryCode === "Unknown") {
        return "Unknown";
    }
    if (/^[A-Z]{2}$/.test(countryCode) && countryNameFormatter) {
        try {
            const name = countryNameFormatter.of(countryCode);
            if (name && name !== countryCode) {
                return name;
            }
        } catch {
            // Fall through to returning raw code
        }
    }
    return countryCode;
}

function buildCountryBreakdown(rows) {
    const total = rows.reduce((sum, r) => sum + r.clicks, 0);
    const calcPct = (clicks) =>
        total > 0 ? Math.round((clicks / total) * 10000) / 100 : 0;

    const toItem = (code, clicks) => ({
        countryCode: code === "Unknown" ? "UNKNOWN" : code,
        category: formatCountryName(code),
        clicks,
        percentage: calcPct(clicks),
    });

    if (rows.length <= MAX_COUNTRIES) {
        return rows.map((r) => toItem(r.country_code, r.clicks));
    }

    const top = rows
        .slice(0, MAX_COUNTRIES)
        .map((r) => toItem(r.country_code, r.clicks));
    const otherClicks = rows
        .slice(MAX_COUNTRIES)
        .reduce((sum, r) => sum + r.clicks, 0);

    if (otherClicks > 0) {
        top.push({
            countryCode: "OTHER",
            category: "Other",
            clicks: otherClicks,
            percentage: calcPct(otherClicks),
        });
    }

    return top;
}

/**
 * Normalize a raw referrer string into a clean hostname.
 *
 * - "https://www.facebook.com/page" → "facebook.com"
 * - null / "" / malformed           → null  (grouped as Direct / Unknown)
 *
 * Note: an absent referrer does not always prove the click was "direct".
 * Browsers may strip the Referer header due to privacy settings,
 * HTTPS → HTTP transitions, or referrer-policy headers.
 */
function normalizeReferrer(raw) {
    if (!raw || !raw.trim()) {
        return null;
    }

    try {
        const hostname = new URL(raw.trim()).hostname.toLowerCase();

        if (!hostname) {
            return null;
        }

        // Strip leading "www." for cleaner grouping.
        return hostname.replace(/^www\./, "");
    } catch {
        return null;
    }
}

async function getTrafficSources(req, res, next) {
    try {
        const filters = await analyticsService.resolveAnalyticsFilters(
            req.user.id,
            req.query,
            "30d"
        );

        const rows = await Analytics.getTrafficSources(req.user.id, filters.days, {
            folderId: filters.folderId,
            shortCode: filters.shortCode,
            timezone: filters.timezone,
        });

        // Aggregate by normalized hostname.
        const sourceMap = new Map();

        for (const row of rows) {
            const source = normalizeReferrer(row.referrer) || DIRECT_LABEL;
            sourceMap.set(source, (sourceMap.get(source) || 0) + row.clicks);
        }

        // Sort descending by clicks.
        const sorted = [...sourceMap.entries()]
            .sort((a, b) => b[1] - a[1]);

        // Cap at MAX_SOURCES; combine the remainder into "Other".
        let sources;

        if (sorted.length <= MAX_SOURCES) {
            sources = sorted.map(([source, clicks]) => ({ source, clicks }));
        } else {
            const top = sorted.slice(0, MAX_SOURCES);
            const otherClicks = sorted
                .slice(MAX_SOURCES)
                .reduce((sum, [, clicks]) => sum + clicks, 0);

            sources = top.map(([source, clicks]) => ({ source, clicks }));

            if (otherClicks > 0) {
                sources.push({ source: "Other", clicks: otherClicks });
            }
        }

        return res.status(200).json({
            success: true,
            data: {
                period: filters.period,
                sources,
            },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Compute click-count percentages for a category group.
 *
 * @param {Array<{category: string, clicks: number}>} rows
 * @returns {Array<{category: string, clicks: number, percentage: number}>}
 */
function withPercentages(rows) {
    const total = rows.reduce((sum, r) => sum + r.clicks, 0);

    return rows.map((r) => ({
        category: r.category,
        clicks: r.clicks,
        percentage: total > 0
            ? Math.round((r.clicks / total) * 10000) / 100
            : 0,
    }));
}

async function getDeviceAnalytics(req, res, next) {
    try {
        const filters = await analyticsService.resolveAnalyticsFilters(
            req.user.id,
            req.query,
            "30d"
        );

        const data = await Analytics.getDeviceAnalytics(req.user.id, filters.days, {
            folderId: filters.folderId,
            shortCode: filters.shortCode,
            timezone: filters.timezone,
        });

        return res.status(200).json({
            success: true,
            data: {
                period: filters.period,
                deviceTypes: withPercentages(data.deviceTypes),
                browsers: withPercentages(data.browsers),
                os: withPercentages(data.os),
                channels: withPercentages(data.channels),
            },
        });
    } catch (error) {
        next(error);
    }
}

async function getCountryAnalytics(req, res, next) {
    try {
        const filters = await analyticsService.resolveAnalyticsFilters(
            req.user.id,
            req.query,
            "30d"
        );

        const rows = await Analytics.getCountryAnalytics(req.user.id, filters.days, {
            folderId: filters.folderId,
            shortCode: filters.shortCode,
            timezone: filters.timezone,
        });

        return res.status(200).json({
            success: true,
            data: {
                period: filters.period,
                countries: buildCountryBreakdown(rows),
            },
        });
    } catch (error) {
        next(error);
    }
}

async function getPerformanceTrends(req, res, next) {
    try {
        const data = await analyticsService.getPerformanceTrends(
            req.user.id,
            req.query
        );
        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        next(error);
    }
}

async function getPeakClickActivity(req, res, next) {
    try {
        const data = await analyticsService.getPeakClickActivity(
            req.user.id,
            req.query
        );
        return res.status(200).json({
            success: true,
            data,
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Normalize raw referrer rows into grouped hostname sources.
 *
 * Reuses the same normalizeReferrer helper used by getTrafficSources.
 * Missing/invalid referrers are grouped under DIRECT_LABEL.
 */
function buildSourceBreakdown(referrerRows) {
    const sourceMap = new Map();

    for (const row of referrerRows) {
        const source = normalizeReferrer(row.referrer) || DIRECT_LABEL;
        sourceMap.set(source, (sourceMap.get(source) || 0) + row.clicks);
    }

    const sorted = [...sourceMap.entries()]
        .sort((a, b) => b[1] - a[1]);

    if (sorted.length <= MAX_SOURCES) {
        return sorted.map(([source, clicks]) => ({ source, clicks }));
    }

    const top = sorted.slice(0, MAX_SOURCES);
    const otherClicks = sorted
        .slice(MAX_SOURCES)
        .reduce((sum, [, clicks]) => sum + clicks, 0);

    const sources = top.map(([source, clicks]) => ({ source, clicks }));

    if (otherClicks > 0) {
        sources.push({ source: "Other", clicks: otherClicks });
    }

    return sources;
}

async function getLinkAnalytics(req, res, next) {
    try {
        const { shortCode } = req.params;

        if (!shortCode || typeof shortCode !== "string" || !shortCode.trim()) {
            const error = new Error("Short code is required");
            error.statusCode = 400;
            return next(error);
        }

        const period = req.query.period || "30d";
        const days = VALID_PERIODS[period];

        if (!days) {
            const error = new Error(
                `Invalid period "${period}". Supported values: ${Object.keys(VALID_PERIODS).join(", ")}`
            );
            error.statusCode = 400;
            return next(error);
        }

        const data = await Analytics.getLinkAnalytics(
            shortCode.trim(),
            req.user.id,
            days
        );

        if (!data) {
            const error = new Error("Short URL not found");
            error.statusCode = 404;
            return next(error);
        }

        const { link, clickStats, dailyClicks, deviceTypes, browsers, os, referrers, channels } = data;

        return res.status(200).json({
            success: true,
            data: {
                shortCode: link.short_code,
                originalUrl: link.original_url,
                createdAt: link.created_at,
                expiresAt: link.expires_at,
                isActive: link.is_active,
                period,
                totalClicks: clickStats.total_clicks,
                clicksLast24Hours: clickStats.clicks_last_24_hours,
                dailyClicks: dailyClicks.map((row) => ({
                    date: row.date.toISOString().slice(0, 10),
                    clicks: row.clicks,
                })),
                deviceTypes: withPercentages(deviceTypes),
                browsers: withPercentages(browsers),
                os: withPercentages(os),
                channels: withPercentages(channels),
                sources: buildSourceBreakdown(referrers),
            },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getOverview,
    getDailyClicks,
    getTopLinks,
    getTrafficSources,
    getDeviceAnalytics,
    getCountryAnalytics,
    getLinkAnalytics,
    getPerformanceTrends,
    getPeakClickActivity,
};
