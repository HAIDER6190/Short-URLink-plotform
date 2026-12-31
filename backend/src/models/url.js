
const pool = require("../config/db");

const SORT_ORDER_BY = {
    newest: "u.created_at DESC, u.id DESC",
    oldest: "u.created_at ASC, u.id ASC",
    most_clicks: "COUNT(c.id) DESC, u.created_at DESC, u.id DESC",
    least_clicks: "COUNT(c.id) ASC, u.created_at DESC, u.id DESC",
    short_code: "LOWER(u.short_code) ASC, u.id ASC",
};

const Url = {
    // Create a short URL owned by a specific user.
    async create({
        userId,
        shortCode,
        originalUrl,
        expiresAt = null,
        isCustomAlias = false,
        folderId = null,
    }) {
        const query = `
            INSERT INTO urls (
                user_id,
                short_code,
                original_url,
                expires_at,
                is_custom_alias,
                folder_id
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `;

        const values = [
            userId,
            shortCode,
            originalUrl,
            expiresAt,
            isCustomAlias,
            folderId,
        ];

        const { rows } = await pool.query(query, values);
        return rows[0];
    },

    // Find a URL by its unique short code (public/internal lookup).
    async findByCode(shortCode, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT *
            FROM urls
            WHERE short_code = $1
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [shortCode]);
        return rows[0] || null;
    },

    // Find a URL by database ID.
    async findById(id, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT *
            FROM urls
            WHERE id = $1
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },




    // Record a successful redirect with classified device categories, access method, and country.
    async recordClick({
        urlId,
        referrer,
        deviceType,
        browser,
        os,
        accessMethod = "direct",
        country = "Unknown",
    }) {
        const query = `
            INSERT INTO url_clicks (
                url_id,
                referrer,
                device_type,
                browser,
                os,
                access_method,
                country
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id, url_id, clicked_at, access_method, country
        `;

        const values = [
            urlId,
            referrer || null,
            deviceType || "Unknown",
            browser || "Unknown",
            os || "Unknown",
            accessMethod || "direct",
            country || "Unknown",
        ];

        const { rows } = await pool.query(query, values);
        return rows[0];
    },

    // Return aggregate click statistics for one URL.
    async getClickStats(urlId) {
        const query = `
            SELECT
                COUNT(*) AS total_clicks,
                COUNT(*) FILTER (
                    WHERE clicked_at >= NOW() - INTERVAL '24 hours'
                ) AS clicks_last_24_hours
            FROM url_clicks
            WHERE url_id = $1
        `;

        const { rows } = await pool.query(query, [urlId]);
        return rows[0];
    },

    // Find a URL only if it belongs to the requesting user.
    async findByCodeForUser(shortCode, userId) {
        const query = `
            SELECT
                u.*,
                f.name AS folder_name,
                ma.reason AS deactivation_reason,
                ma.created_at AS deactivated_at
            FROM urls u
            LEFT JOIN folders f
                ON f.id = u.folder_id
               AND f.user_id = u.user_id
            LEFT JOIN LATERAL (
                SELECT m.reason, m.created_at
                FROM moderation_actions m
                WHERE u.is_active = FALSE
                  AND m.target_url_id = u.id
                  AND m.action_type = 'link_deactivation'
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT 1
            ) ma ON TRUE
            WHERE u.short_code = $1
              AND u.user_id = $2
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [
            shortCode,
            userId,
        ]);

        return rows[0] || null;
    },

    // List URLs owned by a user, with optional folder, search, status filtering, sorting & pagination.
    async findAllByUser(
        userId,
        {
            folderId = "all",
            search = "",
            status = "all",
            sort = "newest",
            page = 1,
            limit = 20,
            paginate = false,
        } = {}
    ) {
        const scopeConditions = ["u.user_id = $1"];
        const scopeValues = [userId];

        if (folderId === "uncategorized") {
            scopeConditions.push("u.folder_id IS NULL");
        } else if (folderId && folderId !== "all") {
            scopeValues.push(folderId);
            scopeConditions.push(`u.folder_id = $${scopeValues.length}`);
        }

        const scopeWhere = scopeConditions.join(" AND ");

        // Folder-scoped (or workspace-scoped when folderId = 'all') KPI counts
        const summaryQuery = `
            SELECT
                COUNT(*)::int AS total_links,
                COUNT(*) FILTER (
                    WHERE u.is_active = TRUE
                      AND (u.expires_at IS NULL OR u.expires_at > NOW())
                )::int AS active_links,
                COUNT(*) FILTER (
                    WHERE u.is_active = FALSE
                )::int AS deactivated_links,
                COUNT(*) FILTER (
                    WHERE u.is_active = TRUE
                      AND u.expires_at IS NOT NULL
                      AND u.expires_at <= NOW()
                )::int AS expired_links
            FROM urls AS u
            WHERE ${scopeWhere}
        `;

        const filterConditions = [...scopeConditions];
        const filterValues = [...scopeValues];

        const trimmedSearch = typeof search === "string" ? search.trim() : "";
        if (trimmedSearch) {
            const escaped = trimmedSearch.replace(/[\\%_]/g, "\\$&");
            filterValues.push(`%${escaped}%`);
            const placeholder = `$${filterValues.length}`;
            filterConditions.push(
                `(u.short_code ILIKE ${placeholder} ESCAPE '\\' OR u.original_url ILIKE ${placeholder} ESCAPE '\\')`
            );
        }

        if (status === "active") {
            filterConditions.push(
                "u.is_active = TRUE AND (u.expires_at IS NULL OR u.expires_at > NOW())"
            );
        } else if (status === "expired") {
            filterConditions.push(
                "u.is_active = TRUE AND u.expires_at IS NOT NULL AND u.expires_at <= NOW()"
            );
        } else if (status === "inactive" || status === "deactivated") {
            filterConditions.push("u.is_active = FALSE");
        } else if (status === "flagged") {
            filterConditions.push(`
                EXISTS (
                    SELECT 1
                    FROM moderation_actions ma
                    WHERE ma.target_user_id = u.user_id
                      AND ma.short_code = u.short_code
                      AND ma.action_type = 'warning'
                      AND ma.resolved_at IS NULL
                )
            `);
        }

        const filterWhere = filterConditions.join(" AND ");

        const countQuery = `
            SELECT COUNT(*)::int AS total_items
            FROM urls AS u
            WHERE ${filterWhere}
        `;

        const [summaryResult, countResult] = await Promise.all([
            pool.query(summaryQuery, scopeValues),
            pool.query(countQuery, filterValues),
        ]);

        const summaryRow = summaryResult.rows[0] || {};
        const totalItems = Number(countResult.rows[0]?.total_items || 0);
        const safeLimit = paginate ? Math.min(Math.max(Number(limit) || 20, 1), 100) : Math.max(totalItems, 1);
        const totalPages = paginate ? (totalItems === 0 ? 0 : Math.ceil(totalItems / safeLimit)) : (totalItems > 0 ? 1 : 0);
        const safePage = paginate
            ? totalPages === 0
                ? 1
                : Math.min(Math.max(Number(page) || 1, 1), totalPages)
            : 1;
        const offset = paginate ? (safePage - 1) * safeLimit : 0;

        const rowParams = [...filterValues];
        let limitClause = "";
        if (paginate) {
            rowParams.push(safeLimit, offset);
            limitClause = `LIMIT $${rowParams.length - 1} OFFSET $${rowParams.length}`;
        }

        const orderByClause = SORT_ORDER_BY[sort] || SORT_ORDER_BY.newest;

        const rowsQuery = `
            SELECT
                u.*,
                f.name AS folder_name,
                COUNT(c.id)::int AS total_clicks,
                ma.reason AS deactivation_reason,
                ma.created_at AS deactivated_at
            FROM urls AS u
            LEFT JOIN folders AS f
                ON f.id = u.folder_id
               AND f.user_id = u.user_id
            LEFT JOIN url_clicks AS c
                ON c.url_id = u.id
            LEFT JOIN LATERAL (
                SELECT m.reason, m.created_at
                FROM moderation_actions m
                WHERE u.is_active = FALSE
                  AND m.target_url_id = u.id
                  AND m.action_type = 'link_deactivation'
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT 1
            ) ma ON TRUE
            WHERE ${filterWhere}
            GROUP BY u.id, f.name, ma.reason, ma.created_at
            ORDER BY ${orderByClause}
            ${limitClause}
        `;

        const { rows } = await pool.query(rowsQuery, rowParams);

        return {
            rows,
            summary: {
                totalLinks: Number(summaryRow.total_links || 0),
                activeLinks: Number(summaryRow.active_links || 0),
                deactivatedLinks: Number(summaryRow.deactivated_links || 0),
                expiredLinks: Number(summaryRow.expired_links || 0),
            },
            pagination: {
                page: safePage,
                limit: paginate ? safeLimit : totalItems,
                totalItems,
                totalPages,
                paginated: Boolean(paginate),
            },
        };
    },

    // Assign or move an owned URL to a folder (or NULL for Uncategorized).
    // Only touches folder_id so short_code & original_url immutability holds.
    async updateFolderForUser({ shortCode, userId, folderId = null }) {
        const query = `
            UPDATE urls
            SET folder_id = $1
            WHERE short_code = $2
              AND user_id = $3
            RETURNING *
        `;

        const { rows } = await pool.query(query, [folderId, shortCode, userId]);
        return rows[0] || null;
    },

    // Deactivate only a URL belonging to the requesting user.
    async deactivateByCodeForUser(shortCode, userId) {
        const query = `
            UPDATE urls
            SET is_active = FALSE
            WHERE short_code = $1
              AND user_id = $2
            RETURNING *
        `;

        const { rows } = await pool.query(query, [
            shortCode,
            userId,
        ]);

        return rows[0] || null;
    },

    // List all URLs across all users (admin view), with owner email and click count.
    async findAll() {
        const query = `
            SELECT
                u.*,
                usr.email AS owner_email,
                COUNT(c.id)::int AS total_clicks
            FROM urls AS u
            LEFT JOIN users AS usr ON usr.id = u.user_id
            LEFT JOIN url_clicks AS c ON c.url_id = u.id
            GROUP BY u.id, usr.email
            ORDER BY u.created_at DESC
        `;

        const { rows } = await pool.query(query);
        return rows;
    },

    // Deactivate any URL by database ID (admin action).
    async deactivateById(id, { db = pool } = {}) {
        const query = `
            UPDATE urls
            SET is_active = FALSE
            WHERE id = $1
            RETURNING *
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },
};

module.exports = Url;
