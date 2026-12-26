const pool = require("../config/db");

/**
 * Build parameterized URL ownership + optional folder/shortCode WHERE conditions.
 * Params start at $1 = userId (and optional extras after startIndex).
 */
function buildScopedUrlFilter(userId, { folderId = "all", shortCode = null } = {}, initialValues = []) {
    const values = [...initialValues, userId];
    const conditions = [`u.user_id = $${values.length}`];

    if (folderId === "uncategorized") {
        conditions.push("u.folder_id IS NULL");
    } else if (folderId && folderId !== "all") {
        values.push(folderId);
        conditions.push(`u.folder_id = $${values.length}`);
    }

    if (shortCode) {
        values.push(shortCode);
        conditions.push(`u.short_code = $${values.length}`);
    }

    return {
        whereClause: conditions.join(" AND "),
        values,
    };
}

/**
 * Shared parameterized SQL window builder for comparing N current local calendar days
 * against the immediately preceding N days using generate_series.
 */
async function queryDailyComparisonWindow({
    fromClause,
    whereClause,
    timestampColumn,
    values,
}) {
    const query = `
        WITH bounds AS (
            SELECT (NOW() AT TIME ZONE $2)::date AS today_local
        ),
        windows AS (
            SELECT
                (today_local - ($1::int - 1))     AS curr_start_date,
                (today_local - (2 * $1::int - 1)) AS prev_start_date,
                ((today_local - ($1::int - 1))::timestamp AT TIME ZONE $2)     AS curr_start_ts,
                ((today_local + 1)::timestamp AT TIME ZONE $2)                 AS curr_end_exclusive_ts,
                ((today_local - (2 * $1::int - 1))::timestamp AT TIME ZONE $2) AS prev_start_ts
            FROM bounds
        ),
        daily_counts AS (
            SELECT
                (${timestampColumn} AT TIME ZONE $2)::date AS event_date,
                COUNT(*)::int                              AS event_count
            ${fromClause}
            CROSS JOIN windows AS w
            WHERE ${whereClause}
              AND ${timestampColumn} >= w.prev_start_ts
              AND ${timestampColumn} <  w.curr_end_exclusive_ts
            GROUP BY (${timestampColumn} AT TIME ZONE $2)::date
        ),
        slots AS (
            SELECT
                s.idx,
                (w.curr_start_date + s.idx)::date AS current_date,
                (w.prev_start_date + s.idx)::date AS previous_date
            FROM windows AS w
            CROSS JOIN generate_series(0, $1::int - 1) AS s(idx)
        )
        SELECT
            sl.idx::int                                           AS index,
            to_char(sl.current_date,  'YYYY-MM-DD')               AS current_date,
            to_char(sl.previous_date, 'YYYY-MM-DD')               AS previous_date,
            EXTRACT(ISODOW FROM sl.current_date)::int             AS current_isodow,
            TRIM(to_char(sl.current_date, 'Day'))                 AS weekday_name,
            COALESCE(curr.event_count, 0)::int                    AS current_count,
            COALESCE(prev.event_count, 0)::int                    AS previous_count
        FROM slots sl
        LEFT JOIN daily_counts curr ON curr.event_date = sl.current_date
        LEFT JOIN daily_counts prev ON prev.event_date = sl.previous_date
        ORDER BY sl.idx ASC
    `;

    const { rows } = await pool.query(query, values);
    return rows;
}

const Analytics = {
    /**
     * Validate/canonicalize an IANA timezone name using PostgreSQL's timezone catalog.
     */
    async resolveTimezone(timezone) {
        const { rows } = await pool.query(
            "SELECT name FROM pg_timezone_names WHERE name = $1 LIMIT 1",
            [timezone]
        );
        return rows[0]?.name || null;
    },
    /**
     * Return overview metrics for a single user.
     *
     * - totalLinks:        count of URLs owned by the user.
     * - activeLinks:       count of owned URLs where is_active = TRUE.
     *                      Expired links are NOT excluded from this count.
     * - totalClicks:       all recorded clicks on the user's URLs.
     * - clicksLast24Hours: clicks in the last 24 hours.
     * - clicksLast7Days:   clicks in the last 7 days.
     *
     * All click metrics are scoped through urls.user_id so users
     * cannot see each other's analytics.
     */
    async getOverview(userId) {
        const query = `
            SELECT
                COUNT(DISTINCT u.id)::int
                    AS total_links,

                COUNT(DISTINCT u.id) FILTER (
                    WHERE u.is_active = TRUE
                )::int
                    AS active_links,

                COUNT(c.id)::int
                    AS total_clicks,

                COUNT(c.id) FILTER (
                    WHERE c.clicked_at >= NOW() - INTERVAL '24 hours'
                )::int
                    AS clicks_last_24_hours,

                COUNT(c.id) FILTER (
                    WHERE c.clicked_at >= NOW() - INTERVAL '7 days'
                )::int
                    AS clicks_last_7_days

            FROM urls AS u
            LEFT JOIN url_clicks AS c
                ON c.url_id = u.id
            WHERE u.user_id = $1
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows[0];
    },

    /**
     * Return daily click counts for a user over the last N calendar days.
     *
     * @param {string|number} userId  - The authenticated user's ID.
     * @param {number}        days    - Number of calendar days (7, 30, or 90).
     *
     * Uses generate_series to produce every date in the range so that
     * zero-click days are always present. All dates are in UTC.
     *
     * The series starts at the LATER of:
     *   - the requested period start  (CURRENT_DATE - days + 1)
     *   - the user's first link creation date
     * so no dates appear before the user had any links.
     *
     * If the user has no links, a single row for today with 0 clicks
     * is returned.
     *
     * Ownership filtering: clicks are only counted when
     * url_clicks.url_id belongs to a URL where urls.user_id = $1.
     */
    async getDailyClicks(userId, days) {
        const query = `
            SELECT
                d.day::date                   AS date,
                COUNT(c.id)::int              AS clicks
            FROM generate_series(
                GREATEST(
                    CURRENT_DATE - ($2::int - 1),
                    COALESCE(
                        (SELECT MIN(created_at)::date FROM urls WHERE user_id = $1),
                        CURRENT_DATE
                    )
                ),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
               AND c.url_id IN (
                   SELECT id FROM urls WHERE user_id = $1
               )
            GROUP BY d.day
            ORDER BY d.day ASC
        `;

        const { rows } = await pool.query(query, [userId, days]);
        return rows;
    },

    /**
     * Return the user's URLs ranked by total clicks, highest first, with optional status filtering.
     *
     * @param {string|number} userId - The authenticated user's ID.
     * @param {number}        limit  - Max rows to return (1–20).
     * @param {string}        status - Filter: "all" | "active" | "expired" | "inactive" | "deactivated"
     *
     * Uses a LEFT JOIN so URLs with zero clicks are included.
     * COUNT(c.id) counts only matched click rows, avoiding inflation.
     * Ties are broken by created_at DESC for deterministic ordering.
     * Scoped to urls.user_id = $1.
     */
    async getTopLinks(userId, limit, status = "all") {
        const conditions = ["u.user_id = $1"];
        const values = [userId, limit];

        if (status === "active") {
            conditions.push("u.is_active = TRUE AND (u.expires_at IS NULL OR u.expires_at > NOW())");
        } else if (status === "expired") {
            conditions.push("u.is_active = TRUE AND u.expires_at IS NOT NULL AND u.expires_at <= NOW()");
        } else if (status === "inactive" || status === "deactivated") {
            conditions.push("u.is_active = FALSE");
        }

        const query = `
            SELECT
                u.short_code,
                u.original_url,
                COUNT(c.id)::int    AS total_clicks,
                u.created_at,
                u.expires_at,
                u.is_active,
                u.is_custom_alias
            FROM urls AS u
            LEFT JOIN url_clicks AS c
                ON c.url_id = u.id
            WHERE ${conditions.join(" AND ")}
            GROUP BY u.id
            ORDER BY total_clicks DESC, u.created_at DESC
            LIMIT $2::int
        `;

        const { rows } = await pool.query(query, values);
        return rows;
    },

    /**
     * Return click counts grouped by raw referrer for a user's URLs
     * within the last N calendar days (with optional folder, link & timezone filters).
     */
    async getTrafficSources(
        userId,
        days,
        { folderId = "all", shortCode = null, timezone = "UTC" } = {}
    ) {
        const { whereClause, values } = buildScopedUrlFilter(
            userId,
            { folderId, shortCode },
            [days, timezone]
        );

        const query = `
            SELECT
                c.referrer,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${whereClause}
              AND c.clicked_at >= (((NOW() AT TIME ZONE $2)::date - ($1::int - 1))::timestamp AT TIME ZONE $2)
              AND c.clicked_at <  (((NOW() AT TIME ZONE $2)::date + 1)::timestamp AT TIME ZONE $2)
            GROUP BY c.referrer
            ORDER BY clicks DESC
        `;

        const { rows } = await pool.query(query, values);
        return rows;
    },

    /**
     * Return aggregated device analytics for a user's links within
     * the last N calendar days (with optional folder, link & timezone filters).
     */
    async getDeviceAnalytics(
        userId,
        days,
        { folderId = "all", shortCode = null, timezone = "UTC" } = {}
    ) {
        const { whereClause, values } = buildScopedUrlFilter(
            userId,
            { folderId, shortCode },
            [days, timezone]
        );

        const timeFilter = `
            ${whereClause}
              AND c.clicked_at >= (((NOW() AT TIME ZONE $2)::date - ($1::int - 1))::timestamp AT TIME ZONE $2)
              AND c.clicked_at <  (((NOW() AT TIME ZONE $2)::date + 1)::timestamp AT TIME ZONE $2)
        `;

        const deviceQuery = `
            SELECT
                c.device_type AS category,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${timeFilter}
            GROUP BY c.device_type
            ORDER BY clicks DESC
        `;

        const browserQuery = `
            SELECT
                c.browser AS category,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${timeFilter}
            GROUP BY c.browser
            ORDER BY clicks DESC
        `;

        const osQuery = `
            SELECT
                c.os AS category,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${timeFilter}
            GROUP BY c.os
            ORDER BY clicks DESC
        `;

        const channelQuery = `
            SELECT
                CASE
                    WHEN c.access_method = 'qr' THEN 'QR Code'
                    ELSE 'Direct Link'
                END AS category,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${timeFilter}
            GROUP BY
                CASE
                    WHEN c.access_method = 'qr' THEN 'QR Code'
                    ELSE 'Direct Link'
                END
            ORDER BY clicks DESC
        `;

        const [deviceRows, browserRows, osRows, channelRows] = await Promise.all([
            pool.query(deviceQuery, values),
            pool.query(browserQuery, values),
            pool.query(osQuery, values),
            pool.query(channelQuery, values),
        ]);

        return {
            deviceTypes: deviceRows.rows,
            browsers: browserRows.rows,
            os: osRows.rows,
            channels: channelRows.rows,
        };
    },

    /**
     * Return click counts grouped by classified country code for a user's links
     * within the last N calendar days (with optional folder, link & timezone filters).
     */
    async getCountryAnalytics(
        userId,
        days,
        { folderId = "all", shortCode = null, timezone = "UTC" } = {}
    ) {
        const { whereClause, values } = buildScopedUrlFilter(
            userId,
            { folderId, shortCode },
            [days, timezone]
        );

        const query = `
            SELECT
                COALESCE(NULLIF(TRIM(c.country), ''), 'Unknown') AS country_code,
                COUNT(c.id)::int AS clicks
            FROM url_clicks AS c
            INNER JOIN urls AS u
                ON u.id = c.url_id
            WHERE ${whereClause}
              AND c.clicked_at >= (((NOW() AT TIME ZONE $2)::date - ($1::int - 1))::timestamp AT TIME ZONE $2)
              AND c.clicked_at <  (((NOW() AT TIME ZONE $2)::date + 1)::timestamp AT TIME ZONE $2)
            GROUP BY COALESCE(NULLIF(TRIM(c.country), ''), 'Unknown')
            ORDER BY clicks DESC, country_code ASC
        `;

        const { rows } = await pool.query(query, values);
        return rows;
    },

    /**
     * Performance Trends: compare current N calendar days against the immediately
     * preceding N calendar days in the customer's reporting timezone.
     */
    async getPerformanceTrends(
        userId,
        { days = 30, folderId = "all", shortCode = null, timezone = "UTC" } = {}
    ) {
        const { whereClause, values } = buildScopedUrlFilter(
            userId,
            { folderId, shortCode },
            [days, timezone]
        );

        const rows = await queryDailyComparisonWindow({
            fromClause: "FROM url_clicks AS c INNER JOIN urls AS u ON u.id = c.url_id",
            whereClause,
            timestampColumn: "c.clicked_at",
            values,
        });

        return rows.map((row) => ({
            index: row.index,
            current_date: row.current_date,
            previous_date: row.previous_date,
            current_isodow: row.current_isodow,
            weekday_name: row.weekday_name,
            current_clicks: row.current_count,
            previous_clicks: row.previous_count,
        }));
    },

    /**
     * Link creation counts per calendar day across current N days vs preceding N days.
     */
    async getLinkCreationTrends(userId, { days = 30, timezone = "UTC" } = {}) {
        return queryDailyComparisonWindow({
            fromClause: "FROM urls AS u",
            whereClause: "u.user_id = $3",
            timestampColumn: "u.created_at",
            values: [days, timezone, userId],
        });
    },

    /**
     * Rolling 24-hour hourly click buckets ([now - 24h, now]) compared against
     * the immediately preceding 24 hours ([now - 48h, now - 24h)), strictly
     * scoped to urls.user_id = $1 without storing visitor IPs, cookies, or IDs.
     */
    async getRecent24hClickTrend(userId) {
        const query = `
            WITH bounds AS (
                SELECT
                    NOW()                       AS now_ts,
                    NOW() - INTERVAL '24 hours' AS curr_start_ts,
                    NOW() - INTERVAL '48 hours' AS prev_start_ts
            ),
            bucketed AS (
                SELECT
                    CASE
                        WHEN c.clicked_at >= b.curr_start_ts THEN 'current'
                        ELSE 'previous'
                    END AS window_kind,
                    CASE
                        WHEN c.clicked_at >= b.curr_start_ts THEN
                            LEAST(
                                23,
                                GREATEST(
                                    0,
                                    FLOOR(EXTRACT(EPOCH FROM (c.clicked_at - b.curr_start_ts)) / 3600)::int
                                )
                            )
                        ELSE
                            LEAST(
                                23,
                                GREATEST(
                                    0,
                                    FLOOR(EXTRACT(EPOCH FROM (c.clicked_at - b.prev_start_ts)) / 3600)::int
                                )
                            )
                    END AS hour_index
                FROM url_clicks AS c
                INNER JOIN urls AS u
                    ON u.id = c.url_id
                CROSS JOIN bounds AS b
                WHERE u.user_id = $1
                  AND c.clicked_at >= b.prev_start_ts
                  AND c.clicked_at <= b.now_ts
            ),
            agg AS (
                SELECT
                    hour_index,
                    COUNT(*) FILTER (WHERE window_kind = 'current')::int  AS current_count,
                    COUNT(*) FILTER (WHERE window_kind = 'previous')::int AS previous_count
                FROM bucketed
                GROUP BY hour_index
            ),
            slots AS (
                SELECT generate_series(0, 23) AS idx
            )
            SELECT
                sl.idx::int                                         AS index,
                (b.curr_start_ts + (sl.idx * INTERVAL '1 hour'))    AS slot_start,
                COALESCE(a.current_count, 0)::int                   AS current_count,
                COALESCE(a.previous_count, 0)::int                  AS previous_count
            FROM slots AS sl
            CROSS JOIN bounds AS b
            LEFT JOIN agg AS a ON a.hour_index = sl.idx
            ORDER BY sl.idx ASC
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows;
    },

    /**
     * Peak Click Activity: aggregate current-period clicks by ISO weekday (1=Mon..7=Sun)
     * and local hour of day (0..23) inside PostgreSQL using the reporting timezone.
     */
    async getPeakClickActivity(
        userId,
        { days = 30, folderId = "all", shortCode = null, timezone = "UTC" } = {}
    ) {
        const { whereClause, values } = buildScopedUrlFilter(
            userId,
            { folderId, shortCode },
            [days, timezone]
        );

        const query = `
            WITH bounds AS (
                SELECT (NOW() AT TIME ZONE $2)::date AS today_local
            ),
            windows AS (
                SELECT
                    ((today_local - ($1::int - 1))::timestamp AT TIME ZONE $2) AS curr_start_ts,
                    ((today_local + 1)::timestamp AT TIME ZONE $2)             AS curr_end_exclusive_ts
                FROM bounds
            ),
            filtered_clicks AS (
                SELECT
                    EXTRACT(ISODOW FROM (c.clicked_at AT TIME ZONE $2))::int AS isodow,
                    EXTRACT(HOUR   FROM (c.clicked_at AT TIME ZONE $2))::int AS hour_of_day
                FROM url_clicks AS c
                INNER JOIN urls AS u
                    ON u.id = c.url_id
                CROSS JOIN windows AS w
                WHERE ${whereClause}
                  AND c.clicked_at >= w.curr_start_ts
                  AND c.clicked_at <  w.curr_end_exclusive_ts
            ),
            weekday_agg AS (
                SELECT
                    wd.isodow::int        AS isodow,
                    COUNT(fc.isodow)::int AS clicks
                FROM generate_series(1, 7) AS wd(isodow)
                LEFT JOIN filtered_clicks fc ON fc.isodow = wd.isodow
                GROUP BY wd.isodow
            ),
            hour_agg AS (
                SELECT
                    hr.hour_of_day::int        AS hour,
                    COUNT(fc.hour_of_day)::int AS clicks
                FROM generate_series(0, 23) AS hr(hour_of_day)
                LEFT JOIN filtered_clicks fc ON fc.hour_of_day = hr.hour_of_day
                GROUP BY hr.hour_of_day
            )
            SELECT
                COALESCE(
                    (SELECT json_agg(row_to_json(w) ORDER BY w.isodow) FROM weekday_agg w),
                    '[]'::json
                ) AS by_weekday,
                COALESCE(
                    (SELECT json_agg(row_to_json(h) ORDER BY h.hour) FROM hour_agg h),
                    '[]'::json
                ) AS by_hour
        `;

        const { rows } = await pool.query(query, values);
        const row = rows[0] || {};
        return {
            byWeekday: Array.isArray(row.by_weekday) ? row.by_weekday : [],
            byHour: Array.isArray(row.by_hour) ? row.by_hour : [],
        };
    },

    /**
     * Return comprehensive analytics for a single link owned by the user.
     *
     * @param {string}        shortCode - The short code to look up.
     * @param {string|number} userId    - The authenticated user's ID.
     * @param {number}        days      - Period in days (7, 30, or 90).
     *
     * Returns null if the link does not exist or is not owned by userId.
     * All click queries are double-scoped to both url_id AND user_id.
     */
    async getLinkAnalytics(shortCode, userId, days) {
        // 1. Fetch the link — ownership enforced in SQL.
        const linkQuery = `
            SELECT id, short_code, original_url, created_at, expires_at, is_active
            FROM urls
            WHERE short_code = $1
              AND user_id = $2
            LIMIT 1
        `;
        const { rows: linkRows } = await pool.query(linkQuery, [shortCode, userId]);

        if (linkRows.length === 0) {
            return null;
        }

        const link = linkRows[0];
        const urlId = link.id;

        // 2. Run all analytics queries in parallel, scoped to this url_id.
        //    total_clicks is all-time (no period filter); clicks_last_24_hours
        //    is always the last 24 hours regardless of the selected period.
        const clickStatsQuery = `
            SELECT
                COUNT(*)::int AS total_clicks,
                COUNT(*) FILTER (
                    WHERE clicked_at >= NOW() - INTERVAL '24 hours'
                )::int AS clicks_last_24_hours
            FROM url_clicks
            WHERE url_id = $1
        `;

        const dailyClicksQuery = `
            SELECT
                d.day::date                   AS date,
                COUNT(c.id)::int              AS clicks
            FROM generate_series(
                GREATEST(
                    CURRENT_DATE - ($2::int - 1),
                    $3::date
                ),
                CURRENT_DATE,
                '1 day'::interval
            ) AS d(day)
            LEFT JOIN url_clicks AS c
                ON c.clicked_at::date = d.day::date
               AND c.url_id = $1
            GROUP BY d.day
            ORDER BY d.day ASC
        `;

        const deviceQuery = `
            SELECT device_type AS category, COUNT(id)::int AS clicks
            FROM url_clicks
            WHERE url_id = $1
              AND clicked_at >= CURRENT_DATE - ($2::int - 1)
            GROUP BY device_type
            ORDER BY clicks DESC
        `;

        const browserQuery = `
            SELECT browser AS category, COUNT(id)::int AS clicks
            FROM url_clicks
            WHERE url_id = $1
              AND clicked_at >= CURRENT_DATE - ($2::int - 1)
            GROUP BY browser
            ORDER BY clicks DESC
        `;

        const osQuery = `
            SELECT os AS category, COUNT(id)::int AS clicks
            FROM url_clicks
            WHERE url_id = $1
              AND clicked_at >= CURRENT_DATE - ($2::int - 1)
            GROUP BY os
            ORDER BY clicks DESC
        `;

        const referrerQuery = `
            SELECT referrer, COUNT(id)::int AS clicks
            FROM url_clicks
            WHERE url_id = $1
              AND clicked_at >= CURRENT_DATE - ($2::int - 1)
            GROUP BY referrer
            ORDER BY clicks DESC
        `;

        const channelQuery = `
            SELECT
                CASE
                    WHEN access_method = 'qr' THEN 'QR Code'
                    ELSE 'Direct Link'
                END AS category,
                COUNT(id)::int AS clicks
            FROM url_clicks
            WHERE url_id = $1
              AND clicked_at >= CURRENT_DATE - ($2::int - 1)
            GROUP BY
                CASE
                    WHEN access_method = 'qr' THEN 'QR Code'
                    ELSE 'Direct Link'
                END
            ORDER BY clicks DESC
        `;

        const createdDate = new Date(link.created_at).toISOString().slice(0, 10);

        const [
            clickStatsResult,
            dailyClicksResult,
            deviceResult,
            browserResult,
            osResult,
            referrerResult,
            channelResult,
        ] = await Promise.all([
            pool.query(clickStatsQuery, [urlId]),
            pool.query(dailyClicksQuery, [urlId, days, createdDate]),
            pool.query(deviceQuery, [urlId, days]),
            pool.query(browserQuery, [urlId, days]),
            pool.query(osQuery, [urlId, days]),
            pool.query(referrerQuery, [urlId, days]),
            pool.query(channelQuery, [urlId, days]),
        ]);

        return {
            link,
            clickStats: clickStatsResult.rows[0],
            dailyClicks: dailyClicksResult.rows,
            deviceTypes: deviceResult.rows,
            browsers: browserResult.rows,
            os: osResult.rows,
            referrers: referrerResult.rows,
            channels: channelResult.rows,
        };
    },
};

module.exports = Analytics;

