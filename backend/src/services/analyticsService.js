const Analytics = require("../models/analytics");
const Url = require("../models/url");
const folderService = require("./folderService");

const VALID_PERIODS = {
    "7d": 7,
    "30d": 30,
    "90d": 90,
};

const WEEKDAY_META = {
    1: { label: "Monday", shortLabel: "Mon" },
    2: { label: "Tuesday", shortLabel: "Tue" },
    3: { label: "Wednesday", shortLabel: "Wed" },
    4: { label: "Thursday", shortLabel: "Thu" },
    5: { label: "Friday", shortLabel: "Fri" },
    6: { label: "Saturday", shortLabel: "Sat" },
    7: { label: "Sunday", shortLabel: "Sun" },
};

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function formatHourLabel(hour) {
    if (hour === 0) return "12 AM";
    if (hour < 12) return `${hour} AM`;
    if (hour === 12) return "12 PM";
    return `${hour - 12} PM`;
}

function formatHourRange(hour) {
    const h = String(hour).padStart(2, "0");
    return `${h}:00 – ${h}:59`;
}

/**
 * Validate IANA timezone string cleanly against both Intl and PostgreSQL pg_timezone_names.
 */
async function resolveTimezone(rawTz) {
    const tz =
        typeof rawTz === "string" && rawTz.trim() !== "" ? rawTz.trim() : "UTC";

    if (tz.length > 64) {
        throw createError(`Invalid reporting timezone "${tz}".`, 400);
    }

    try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
    } catch {
        throw createError(`Invalid reporting timezone "${tz}".`, 400);
    }

    const canonical = await Analytics.resolveTimezone(tz);
    if (!canonical) {
        throw createError(`Unsupported reporting timezone "${tz}".`, 400);
    }

    return canonical;
}

/**
 * Validate period and reporting timezone without folder/link resolution.
 */
async function resolvePeriodAndTimezone(query = {}, defaultPeriod = "30d") {
    const period = query.period || defaultPeriod;
    const days = VALID_PERIODS[period];
    if (!days) {
        throw createError(
            `Invalid period "${period}". Supported values: ${Object.keys(VALID_PERIODS).join(", ")}`,
            400
        );
    }

    const timezone = await resolveTimezone(query.tz);
    return { period, days, timezone };
}

/**
 * Validate period, timezone, folder filter, and shortCode filter consistently.
 * Rejects cross-user filters (404) and conflicting folder + link filters (400).
 */
async function resolveAnalyticsFilters(userId, query = {}, defaultPeriod = "30d") {
    const { period, days, timezone } = await resolvePeriodAndTimezone(query, defaultPeriod);

    const rawFolderId = query.folderId;
    let folderFilter = "all";
    let resolvedFolder = null;

    if (rawFolderId === "uncategorized") {
        folderFilter = "uncategorized";
    } else if (
        rawFolderId !== undefined &&
        rawFolderId !== null &&
        rawFolderId !== "" &&
        rawFolderId !== "all"
    ) {
        resolvedFolder = await folderService.resolveOwnedFolder(userId, rawFolderId);
        folderFilter = resolvedFolder.id;
    }

    const rawShortCode =
        typeof query.shortCode === "string" ? query.shortCode.trim() : "";
    let resolvedUrl = null;

    if (rawShortCode) {
        resolvedUrl = await Url.findByCodeForUser(rawShortCode, userId);
        if (!resolvedUrl) {
            throw createError("Short URL not found", 404);
        }

        // Prevent conflicting folder + link filters from returning misleading zeroes
        if (folderFilter === "uncategorized" && resolvedUrl.folder_id !== null) {
            throw createError(
                "Selected link belongs to a folder and does not match the Uncategorized filter.",
                400
            );
        }
        if (
            resolvedFolder &&
            String(resolvedUrl.folder_id || "") !== String(resolvedFolder.id)
        ) {
            throw createError(
                "Selected link does not belong to the selected folder.",
                400
            );
        }
    }

    return {
        period,
        days,
        timezone,
        folderId: folderFilter,
        folderName:
            folderFilter === "uncategorized"
                ? "Uncategorized"
                : resolvedFolder?.name || null,
        shortCode: resolvedUrl ? resolvedUrl.short_code : null,
    };
}

/**
 * Compute period-over-period percentage comparison without dividing by zero.
 * Formula: ((current - previous) / previous) * 100 rounded to 1 decimal place.
 */
function computePeriodComparison(currentTotal, previousTotal) {
    if (previousTotal === 0 && currentTotal === 0) {
        return { changeType: "no_change", percentageChange: 0 };
    }
    if (previousTotal === 0 && currentTotal > 0) {
        return { changeType: "new_activity", percentageChange: null };
    }

    const rawPct = ((currentTotal - previousTotal) / previousTotal) * 100;
    const percentageChange = Math.round(rawPct * 10) / 10;

    if (percentageChange > 0) return { changeType: "increase", percentageChange };
    if (percentageChange < 0) return { changeType: "decrease", percentageChange };
    return { changeType: "no_change", percentageChange: 0 };
}

function buildComparisonSummary(rows, mapRow) {
    let currentTotal = 0;
    let previousTotal = 0;

    const series = rows.map((row) => {
        const mapped = mapRow(row);
        currentTotal += mapped.currentCount;
        previousTotal += mapped.previousCount;
        return mapped.item;
    });

    const { changeType, percentageChange } = computePeriodComparison(
        currentTotal,
        previousTotal
    );

    return { currentTotal, previousTotal, percentageChange, changeType, series };
}

function formatPerformanceTrendsPayload(rows, meta) {
    const summary = buildComparisonSummary(rows, (row) => {
        const currentClicks = Number(row.current_clicks || 0);
        const previousClicks = Number(row.previous_clicks || 0);
        const weekdayLabel = WEEKDAY_META[row.current_isodow]?.shortLabel || row.weekday_name;

        return {
            currentCount: currentClicks,
            previousCount: previousClicks,
            item: {
                index: Number(row.index),
                currentDate: row.current_date,
                previousDate: row.previous_date,
                weekday: weekdayLabel,
                previousWeekday: weekdayLabel,
                currentClicks,
                previousClicks,
            },
        };
    });

    const first = summary.series[0];
    const last = summary.series[summary.series.length - 1];

    return {
        ...meta,
        range: {
            currentStart: first?.currentDate || null,
            currentEnd: last?.currentDate || null,
            previousStart: first?.previousDate || null,
            previousEnd: last?.previousDate || null,
        },
        ...summary,
    };
}

function formatLinkCreationPayload(rows, { period, days, timezone }) {
    const summary = buildComparisonSummary(rows, (row) => {
        const count = Number(row.current_count || 0);
        const previousCount = Number(row.previous_count || 0);

        return {
            currentCount: count,
            previousCount,
            item: {
                index: Number(row.index),
                currentDate: row.current_date,
                previousDate: row.previous_date,
                count,
                previousCount,
            },
        };
    });

    const first = summary.series[0];
    const last = summary.series[summary.series.length - 1];

    return {
        period,
        days,
        timezone,
        range: {
            currentStart: first?.currentDate || null,
            currentEnd: last?.currentDate || null,
            previousStart: first?.previousDate || null,
            previousEnd: last?.previousDate || null,
        },
        ...summary,
    };
}

function formatRecent24hPayload(rows) {
    const summary = buildComparisonSummary(rows, (row) => {
        const currentClicks = Number(row.current_count || 0);
        const previousClicks = Number(row.previous_count || 0);

        return {
            currentCount: currentClicks,
            previousCount: previousClicks,
            item: {
                index: Number(row.index),
                slotStart: row.slot_start instanceof Date
                    ? row.slot_start.toISOString()
                    : row.slot_start,
                currentClicks,
                previousClicks,
            },
        };
    });

    return {
        period: "24h",
        hours: 24,
        ...summary,
    };
}

/**
 * Compute Performance Trends (current vs immediately preceding N days).
 */
async function getPerformanceTrends(userId, query = {}) {
    const filters = await resolveAnalyticsFilters(userId, query, "30d");

    const rows = await Analytics.getPerformanceTrends(userId, {
        days: filters.days,
        folderId: filters.folderId,
        shortCode: filters.shortCode,
        timezone: filters.timezone,
    });

    return formatPerformanceTrendsPayload(rows, {
        period: filters.period,
        days: filters.days,
        timezone: filters.timezone,
        folderId: filters.folderId,
        shortCode: filters.shortCode,
    });
}

/**
 * Compute daily link creation trends (current vs immediately preceding N days).
 */
async function getLinkCreationTrends(userId, query = {}) {
    const { period, days, timezone } = await resolvePeriodAndTimezone(query, "30d");
    const rows = await Analytics.getLinkCreationTrends(userId, { days, timezone });
    return formatLinkCreationPayload(rows, { period, days, timezone });
}

/**
 * Compute rolling 24h hourly click trend ([now - 24h, now] vs previous 24h).
 */
async function getRecent24hClickTrend(userId) {
    const rows = await Analytics.getRecent24hClickTrend(userId);
    return formatRecent24hPayload(rows);
}

/**
 * Compute all Customer Workspace Overview metrics + sparkline series using
 * existing url_clicks & urls tables (zero visitor IPs, cookies, or IDs).
 */
async function getDashboardOverviewData(userId, query = {}) {
    const { period, days, timezone } = await resolvePeriodAndTimezone(query, "30d");

    const [stats, linkRows, recentRows, weeklyRows, monthlyRows] = await Promise.all([
        Analytics.getOverview(userId),
        Analytics.getLinkCreationTrends(userId, { days, timezone }),
        Analytics.getRecent24hClickTrend(userId),
        Analytics.getPerformanceTrends(userId, {
            days: 7,
            folderId: "all",
            shortCode: null,
            timezone,
        }),
        Analytics.getPerformanceTrends(userId, {
            days: 30,
            folderId: "all",
            shortCode: null,
            timezone,
        }),
    ]);

    return {
        totalLinks: stats.total_links,
        activeLinks: stats.active_links,
        totalClicks: stats.total_clicks,
        clicksLast24Hours: stats.clicks_last_24_hours,
        clicksLast7Days: stats.clicks_last_7_days,
        linkCreationTrend: formatLinkCreationPayload(linkRows, { period, days, timezone }),
        recentClickTrend: formatRecent24hPayload(recentRows),
        weeklyClickTrend: formatPerformanceTrendsPayload(weeklyRows, {
            period: "7d",
            days: 7,
            timezone,
            folderId: "all",
            shortCode: null,
        }),
        monthlyClickTrend: formatPerformanceTrendsPayload(monthlyRows, {
            period: "30d",
            days: 30,
            timezone,
            folderId: "all",
            shortCode: null,
        }),
    };
}

/**
 * Compute Peak Click Activity (weekday & hourly aggregations + busiest slots).
 */
async function getPeakClickActivity(userId, query = {}) {
    const filters = await resolveAnalyticsFilters(userId, query, "30d");

    const { byWeekday: rawWeekdays, byHour: rawHours } =
        await Analytics.getPeakClickActivity(userId, {
            days: filters.days,
            folderId: filters.folderId,
            shortCode: filters.shortCode,
            timezone: filters.timezone,
        });

    const byWeekday = rawWeekdays.map((row) => {
        const isodow = Number(row.isodow);
        const meta = WEEKDAY_META[isodow] || { label: String(isodow), shortLabel: String(isodow) };
        return {
            isodow,
            label: meta.label,
            shortLabel: meta.shortLabel,
            clicks: Number(row.clicks || 0),
        };
    });

    const byHour = rawHours.map((row) => {
        const hour = Number(row.hour);
        return {
            hour,
            label: formatHourLabel(hour),
            rangeLabel: formatHourRange(hour),
            clicks: Number(row.clicks || 0),
        };
    });

    const totalClicks = byWeekday.reduce((sum, d) => sum + d.clicks, 0);

    let busiestWeekday = null;
    let busiestHour = null;

    if (totalClicks > 0) {
        const maxWdClicks = Math.max(...byWeekday.map((d) => d.clicks));
        if (maxWdClicks > 0) {
            const topDays = byWeekday.filter((d) => d.clicks === maxWdClicks);
            busiestWeekday = {
                label: topDays.map((d) => d.label).join(", "),
                shortLabel: topDays.map((d) => d.shortLabel).join(", "),
                isodows: topDays.map((d) => d.isodow),
                clicks: maxWdClicks,
                tied: topDays.length > 1,
            };
        }

        const maxHrClicks = Math.max(...byHour.map((h) => h.clicks));
        if (maxHrClicks > 0) {
            const topHours = byHour.filter((h) => h.clicks === maxHrClicks);
            busiestHour = {
                label: topHours.map((h) => h.rangeLabel).join(", "),
                shortLabel: topHours.map((h) => h.label).join(", "),
                hours: topHours.map((h) => h.hour),
                clicks: maxHrClicks,
                tied: topHours.length > 1,
            };
        }
    }

    return {
        period: filters.period,
        days: filters.days,
        timezone: filters.timezone,
        folderId: filters.folderId,
        shortCode: filters.shortCode,
        totalClicks,
        byWeekday,
        byHour,
        busiestWeekday,
        busiestHour,
    };
}

module.exports = {
    VALID_PERIODS,
    resolveAnalyticsFilters,
    computePeriodComparison,
    getPerformanceTrends,
    getLinkCreationTrends,
    getRecent24hClickTrend,
    getDashboardOverviewData,
    getPeakClickActivity,
};
