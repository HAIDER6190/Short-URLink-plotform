const pool = require("../config/db");

const ModerationAction = {
    /**
     * Create a new moderation action record.
     */
    async create({
        reportId,
        adminId,
        targetUserId,
        targetUrlId,
        shortCode,
        actionType,
        reason,
        adminNotes,
        deadline,
        db = pool,
    }) {
        const query = `
            INSERT INTO moderation_actions (
                report_id, admin_id, target_user_id, target_url_id,
                short_code, action_type, reason, admin_notes, deadline
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `;

        const values = [
            reportId || null,
            adminId,
            targetUserId || null,
            targetUrlId || null,
            shortCode || null,
            actionType,
            reason,
            adminNotes || null,
            deadline || null,
        ];

        const { rows } = await db.query(query, values);
        return rows[0];
    },

    /**
     * Find a moderation action by ID.
     */
    async findById(id, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT *
            FROM moderation_actions
            WHERE id = $1
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },

    /**
     * Find all moderation actions for a report, with admin info.
     */
    async findByReportId(reportId) {
        const query = `
            SELECT
                ma.*,
                u.full_name AS admin_name,
                u.email     AS admin_email
            FROM moderation_actions ma
            JOIN users u ON u.id = ma.admin_id
            WHERE ma.report_id = $1
            ORDER BY ma.created_at DESC
        `;

        const { rows } = await pool.query(query, [reportId]);
        return rows;
    },

    /**
     * Check for an existing active (unresolved) warning on a short code.
     * Used to prevent duplicate warnings.
     */
    async findActiveWarningForUrl(shortCode, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT *
            FROM moderation_actions
            WHERE short_code = $1
              AND action_type = 'warning'
              AND resolved_at IS NULL
            ORDER BY created_at DESC
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [shortCode]);
        return rows[0] || null;
    },

    /**
     * Find all active (unresolved) warnings targeting a user.
     * Used by user dashboard to show warning banners.
     */
    async findActiveWarningsForUser(userId) {
        const query = `
            SELECT *
            FROM moderation_actions
            WHERE target_user_id = $1
              AND action_type = 'warning'
              AND resolved_at IS NULL
            ORDER BY created_at DESC
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows;
    },

    /**
     * Find all moderation actions targeting a user (for history).
     */
    async findByTargetUserId(userId) {
        const query = `
            SELECT
                ma.*,
                u.full_name AS admin_name
            FROM moderation_actions ma
            JOIN users u ON u.id = ma.admin_id
            WHERE ma.target_user_id = $1
            ORDER BY ma.created_at DESC
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows;
    },

    /**
     * Update the email delivery status after attempting to send.
     */
    async updateEmailStatus(id, { emailSent, emailError, db = pool }) {
        const query = `
            UPDATE moderation_actions
            SET email_sent  = $1,
                email_error = $2
            WHERE id = $3
            RETURNING *
        `;

        const { rows } = await db.query(query, [
            emailSent,
            emailError || null,
            id,
        ]);
        return rows[0] || null;
    },

    /**
     * Resolve (close) a moderation action.
     */
    async resolve(id, { resolvedBy, resolutionNote, db = pool }) {
        const query = `
            UPDATE moderation_actions
            SET resolved_at     = NOW(),
                resolved_by     = $1,
                resolution_note = $2
            WHERE id = $3
            RETURNING *
        `;

        const { rows } = await db.query(query, [
            resolvedBy,
            resolutionNote || null,
            id,
        ]);
        return rows[0] || null;
    },

    /**
     * Find moderation actions by short code (for report detail enrichment).
     */
    async findByShortCode(shortCode) {
        const query = `
            SELECT
                ma.*,
                u.full_name AS admin_name
            FROM moderation_actions ma
            JOIN users u ON u.id = ma.admin_id
            WHERE ma.short_code = $1
            ORDER BY ma.created_at DESC
        `;

        const { rows } = await pool.query(query, [shortCode]);
        return rows;
    },
};

module.exports = ModerationAction;
