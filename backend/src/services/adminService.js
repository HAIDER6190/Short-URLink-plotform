const AbuseReport = require("../models/abuseReport");
const Url = require("../models/url");
const User = require("../models/user");
const pool = require("../config/db");
const { logActivity, ACTIONS } = require("./activityService");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// ── Abuse Reports ──────────────────────────────────────────────────────

/**
 * List abuse reports, optionally filtered by status.
 */
async function listReports({ status } = {}) {
    return AbuseReport.findAll({ status });
}

/**
 * Get a single report by ID.
 */
async function getReport(id) {
    const report = await AbuseReport.findById(id);

    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    return report;
}

/**
 * Review an abuse report — set status, notes, and action_taken.
 */
async function reviewReport(id, { status, reviewNotes, actionTaken, adminId }) {
    if (!status) {
        throw createError("Status is required", 400);
    }

    const validStatuses = ["reviewed", "dismissed", "pending"];
    if (!validStatuses.includes(status)) {
        throw createError(
            `Invalid status. Valid options: ${validStatuses.join(", ")}`,
            400
        );
    }

    const report = await AbuseReport.findById(id);
    if (!report) {
        throw createError("Abuse report not found", 404);
    }

    return AbuseReport.updateStatus(id, {
        status,
        reviewNotes: reviewNotes || null,
        actionTaken: actionTaken || null,
        reviewedBy: adminId,
    });
}

// ── URLs ───────────────────────────────────────────────────────────────

/**
 * List all URLs across all users (admin view).
 */
async function listAllUrls() {
    return Url.findAll();
}

/**
 * Deactivate any URL by its database ID, regardless of owner.
 */
async function deactivateUrl(id) {
    const url = await Url.findById(id);

    if (!url) {
        throw createError("URL not found", 404);
    }

    if (!url.is_active) {
        throw createError("URL is already deactivated", 400);
    }

    const deactivatedUrl = await Url.deactivateById(id);

    // No actorId available here — called from adminController without adminId param.
    // Log with entityRef only; actorUserId is null (admin context, no specific actor tracked at service level).
    // For full actor tracking, adminId would need to be passed through the call chain.
    logActivity({
        actorUserId: null,
        actorType: "admin",
        action: ACTIONS.LINK_DEACTIVATED_BY_ADMIN,
        entityType: "url",
        entityId: id,
        entityRef: deactivatedUrl.short_code,
    });

    return deactivatedUrl;
}

// ── Users ──────────────────────────────────────────────────────────────

/**
 * List all users (admin view).
 */
async function listAllUsers() {
    return User.findAll();
}

/**
 * Deactivate (ban) a user by ID.
 * Prevents an admin from deactivating themselves.
 */
async function deactivateUser(id, adminId) {
    if (String(id) === String(adminId)) {
        throw createError("You cannot deactivate your own account", 400);
    }

    const user = await User.findById(id);

    if (!user) {
        throw createError("User not found", 404);
    }

    if (!user.is_active) {
        throw createError("User is already deactivated", 400);
    }

    return User.deactivateById(id);
}

// ── User Detail & Ban System ───────────────────────────────────────────

/**
 * Get a single user with all their URLs, abuse-report total, and activity time series.
 * @param {string} id User ID
 * @param {object} [opts]
 * @param {string} [opts.period="30d"] "7d" | "30d" | "90d" | "all"
 */
async function getUserDetail(id, { period = "30d" } = {}) {
    const user = await User.findByIdWithDetails(id);

    if (!user) {
        throw createError("User not found", 404);
    }

    let days = null;
    if (period === "7d") days = 7;
    else if (period === "30d") days = 30;
    else if (period === "90d") days = 90;
    else if (period === "all") days = null;
    else {
        days = 30;
        period = "30d";
    }

    const activityQuery = days !== null
        ? `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(c.id)::int AS clicks
            FROM generate_series(
                CURRENT_DATE - ($2::int - 1),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
               AND c.url_id IN (SELECT id FROM urls WHERE user_id = $1)
            GROUP BY d.day
            ORDER BY d.day ASC
        `
        : `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(c.id)::int AS clicks
            FROM generate_series(
                COALESCE(
                    (SELECT MIN(c.clicked_at)::date FROM url_clicks c JOIN urls u ON u.id = c.url_id WHERE u.user_id = $1),
                    (SELECT MIN(created_at)::date FROM urls WHERE user_id = $1),
                    CURRENT_DATE - 29
                ),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
               AND c.url_id IN (SELECT id FROM urls WHERE user_id = $1)
            GROUP BY d.day
            ORDER BY d.day ASC
        `;

    const activityParams = days !== null ? [id, days] : [id];
    const { rows: activityRows } = await pool.query(activityQuery, activityParams);

    const totalClicks = (user.urls || []).reduce(
        (acc, u) => acc + (Number(u.total_clicks) || 0),
        0
    );

    return {
        ...user,
        stats: {
            totalLinks: user.urls?.length || 0,
            totalClicks,
            reportCount: user.report_count || 0,
            joinedDate: user.created_at,
        },
        activity: activityRows,
        period,
    };
}

/**
 * Ban a user for a given duration.
 * @param {string} id        Target user ID
 * @param {string} adminId   Admin performing the action
 * @param {object} opts
 * @param {string} opts.duration  "15d" | "30d" | "90d" | "permanent"
 * @param {string} [opts.reason]  Optional reason
 */
async function banUser(id, adminId, { duration, reason }) {
    if (String(id) === String(adminId)) {
        throw createError("You cannot ban your own account", 400);
    }

    const user = await User.findById(id);

    if (!user) {
        throw createError("User not found", 404);
    }

    if (user.role === "admin") {
        throw createError("Admin accounts cannot be banned", 400);
    }

    // Parse duration → bannedUntil date
    let bannedUntil;
    if (duration === "permanent") {
        bannedUntil = new Date("9999-12-31T23:59:59.000Z");
    } else {
        const match = duration?.match(/^(\d+)d$/);
        if (!match) {
            throw createError(
                'Invalid duration. Use "15d", "30d", "90d", or "permanent".',
                400
            );
        }
        const days = parseInt(match[1], 10);
        if (days < 1 || days > 3650) {
            throw createError("Ban duration must be between 1 and 3650 days", 400);
        }
        bannedUntil = new Date();
        bannedUntil.setDate(bannedUntil.getDate() + days);
    }

    const bannedUser = await User.banById(id, { bannedUntil: bannedUntil.toISOString(), banReason: reason });

    // Log admin action (fire-and-forget)
    logActivity({
        actorUserId: adminId,
        actorType: "admin",
        action: ACTIONS.ACCOUNT_BANNED,
        entityType: "account",
        entityId: id,
        metadata: { targetUserId: String(id), duration, reason: reason || null },
    });

    return bannedUser;
}

/**
 * Remove a ban from a user.
 */
async function unbanUser(id, adminId) {
    if (String(id) === String(adminId)) {
        throw createError("You cannot unban your own account", 400);
    }

    const user = await User.findById(id);

    if (!user) {
        throw createError("User not found", 404);
    }

    if (!user.banned_until || new Date(user.banned_until) <= new Date()) {
        throw createError("This user is not currently banned", 400);
    }

    const unbannedUser = await User.unbanById(id);

    // Log admin action (fire-and-forget)
    logActivity({
        actorUserId: adminId,
        actorType: "admin",
        action: ACTIONS.ACCOUNT_UNBANNED,
        entityType: "account",
        entityId: id,
        metadata: { targetUserId: String(id) },
    });

    return unbannedUser;
}

// ── Platform Overview Analytics ───────────────────────────────────────

/**
 * Get platform-wide overview analytics for admin dashboard.
 * @param {object} opts
 * @param {string} [opts.period="30d"] - "7d" | "30d" | "90d" | "all"
 */
async function getPlatformAnalytics({ period = "30d" } = {}) {
    let days = null;
    if (period === "7d") days = 7;
    else if (period === "30d") days = 30;
    else if (period === "90d") days = 90;
    else if (period === "all") days = null;
    else {
        days = 30;
        period = "30d";
    }

    const summaryQuery = `
        SELECT
            (SELECT COUNT(*)::int FROM users) AS total_users,
            (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE) AS active_users,
            (SELECT COUNT(*)::int FROM urls) AS total_links,
            (SELECT COUNT(*)::int FROM urls WHERE is_active = TRUE) AS active_links,
            (SELECT COUNT(*)::int FROM url_clicks) AS total_clicks
    `;

    const newUsersQuery = days !== null
        ? `SELECT COUNT(*)::int AS new_users FROM users WHERE created_at >= CURRENT_DATE - ($1::int - 1)`
        : `SELECT COUNT(*)::int AS new_users FROM users`;
    const newUsersParams = days !== null ? [days] : [];

    const commonStartDateQuery = `
        SELECT COALESCE(
            LEAST(
                (SELECT MIN(created_at)::date FROM users),
                (SELECT MIN(clicked_at)::date FROM url_clicks)
            ),
            CURRENT_DATE - 29
        ) AS start_date
    `;

    const userSeriesQuery = days !== null
        ? `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(u.id)::int AS count
            FROM generate_series(
                CURRENT_DATE - ($1::int - 1),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN users AS u
                ON u.created_at::date = d.day::date
            GROUP BY d.day
            ORDER BY d.day ASC
        `
        : `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(u.id)::int AS count
            FROM generate_series(
                ($1::date),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN users AS u
                ON u.created_at::date = d.day::date
            GROUP BY d.day
            ORDER BY d.day ASC
        `;

    const clickSeriesQuery = days !== null
        ? `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(c.id)::int AS clicks
            FROM generate_series(
                CURRENT_DATE - ($1::int - 1),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
            GROUP BY d.day
            ORDER BY d.day ASC
        `
        : `
            SELECT
                to_char(d.day, 'YYYY-MM-DD') AS date,
                COUNT(c.id)::int AS clicks
            FROM generate_series(
                ($1::date),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
            GROUP BY d.day
            ORDER BY d.day ASC
        `;

    let startParam = days;
    if (days === null) {
        const { rows } = await pool.query(commonStartDateQuery);
        startParam = rows[0].start_date;
    }

    const [summaryRes, newUsersRes, userSeriesRes, clickSeriesRes] = await Promise.all([
        pool.query(summaryQuery),
        pool.query(newUsersQuery, newUsersParams),
        pool.query(userSeriesQuery, [startParam]),
        pool.query(clickSeriesQuery, [startParam]),
    ]);

    const summary = summaryRes.rows[0];

    return {
        period,
        totals: {
            totalUsers: summary.total_users,
            activeUsers: summary.active_users,
            totalLinks: summary.total_links,
            activeLinks: summary.active_links,
            totalClicks: summary.total_clicks,
        },
        periodMetrics: {
            newUsers: newUsersRes.rows[0].new_users,
        },
        charts: {
            userRegistrations: userSeriesRes.rows,
            clickPerformance: clickSeriesRes.rows,
        },
    };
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

