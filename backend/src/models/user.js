const pool = require("../config/db");

const User = {
    async create({ fullName, email, firebaseUid, authProvider, emailVerified = false }) {
        const verified = Boolean(emailVerified);
        const query = `
            INSERT INTO users (full_name, email, firebase_uid, auth_provider, email_verified, email_verified_at)
            VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 = TRUE THEN NOW() ELSE NULL END)
            RETURNING id, full_name, email, is_active, role, email_verified, email_verified_at, created_at
        `;

        const values = [fullName, email, firebaseUid, authProvider || "email", verified];
        const { rows } = await pool.query(query, values);

        return rows[0];
    },

    async findByEmail(email) {
        const query = `
            SELECT id, full_name, email, is_active, role, firebase_uid, auth_provider,
                   email_verified, email_verified_at, created_at, banned_until, ban_reason
            FROM users
            WHERE LOWER(email) = LOWER($1)
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [email]);
        return rows[0] || null;
    },

    async findByFirebaseUid(uid) {
        const query = `
            SELECT id, full_name, email, is_active, role, firebase_uid, auth_provider,
                   email_verified, email_verified_at, created_at, banned_until, ban_reason
            FROM users
            WHERE firebase_uid = $1
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [uid]);
        return rows[0] || null;
    },

    async findById(id, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT id, full_name, email, is_active, role,
                   email_verified, email_verified_at, created_at, banned_until, ban_reason
            FROM users
            WHERE id = $1
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },

    async syncEmailVerified(id, emailVerified) {
        const verified = Boolean(emailVerified);
        const query = `
            UPDATE users
            SET email_verified = $1,
                email_verified_at = CASE
                    WHEN $1 = TRUE THEN COALESCE(email_verified_at, NOW())
                    ELSE NULL
                END
            WHERE id = $2
            RETURNING id, full_name, email, is_active, role, firebase_uid, auth_provider,
                      email_verified, email_verified_at, created_at, banned_until, ban_reason
        `;

        const { rows } = await pool.query(query, [verified, id]);
        return rows[0] || null;
    },

    async updateById(id, { fullName, email }) {
        const fields = [];
        const values = [];
        let paramIndex = 1;

        if (fullName !== undefined) {
            fields.push(`full_name = $${paramIndex++}`);
            values.push(fullName);
        }

        if (email !== undefined) {
            fields.push(`email = $${paramIndex++}`);
            values.push(email);
        }

        if (fields.length === 0) {
            return this.findById(id);
        }

        values.push(id);

        const query = `
            UPDATE users
            SET ${fields.join(", ")}
            WHERE id = $${paramIndex}
            RETURNING id, full_name, email, is_active, role, email_verified, email_verified_at, created_at
        `;

        const { rows } = await pool.query(query, values);
        return rows[0] || null;
    },

    /**
     * List all users (admin view). Never returns password hashes.
     */
    async findAll() {
        const query = `
            SELECT id, full_name, email, is_active, role, email_verified, email_verified_at, created_at, banned_until, ban_reason
            FROM users
            ORDER BY created_at DESC
        `;

        const { rows } = await pool.query(query);
        return rows;
    },

    /**
     * Deactivate a user account by ID.
     */
    async deactivateById(id) {
        const query = `
            UPDATE users
            SET is_active = FALSE
            WHERE id = $1
            RETURNING id, full_name, email, is_active, role, email_verified, email_verified_at, created_at, banned_until, ban_reason
        `;

        const { rows } = await pool.query(query, [id]);
        return rows[0] || null;
    },

    /**
     * Get a user with all their URLs (incl. click counts) and abuse-report total.
     */
    async findByIdWithDetails(id) {
        const userQuery = `
            SELECT id, full_name, email, is_active, role, email_verified, email_verified_at, created_at, banned_until, ban_reason
            FROM users
            WHERE id = $1
            LIMIT 1
        `;
        const { rows: userRows } = await pool.query(userQuery, [id]);
        const user = userRows[0];
        if (!user) return null;

        const urlsQuery = `
            SELECT u.id, u.short_code, u.original_url, u.is_active, u.created_at,
                   u.expires_at, u.is_custom_alias,
                   COUNT(c.id)::int AS total_clicks
            FROM urls u
            LEFT JOIN url_clicks c ON c.url_id = u.id
            WHERE u.user_id = $1
            GROUP BY u.id
            ORDER BY u.created_at DESC
        `;
        const { rows: urls } = await pool.query(urlsQuery, [id]);

        const reportsQuery = `
            SELECT COUNT(*)::int AS report_count
            FROM abuse_reports ar
            JOIN urls u ON u.short_code = ar.short_code
            WHERE u.user_id = $1
        `;
        const { rows: reportRows } = await pool.query(reportsQuery, [id]);

        return { ...user, urls, report_count: reportRows[0]?.report_count || 0 };
    },

    /**
     * Ban a user until a specific date with an optional reason.
     */
    async banById(id, { bannedUntil, banReason, db = pool }) {
        const query = `
            UPDATE users
            SET banned_until = $1, ban_reason = $2
            WHERE id = $3
            RETURNING id, full_name, email, is_active, role, created_at, banned_until, ban_reason
        `;

        const { rows } = await db.query(query, [bannedUntil, banReason || null, id]);
        return rows[0] || null;
    },

    /**
     * Remove a ban from a user.
     */
    async unbanById(id, { db = pool } = {}) {
        const query = `
            UPDATE users
            SET banned_until = NULL, ban_reason = NULL
            WHERE id = $1
            RETURNING id, full_name, email, is_active, role, created_at, banned_until, ban_reason
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },
};

module.exports = User;
