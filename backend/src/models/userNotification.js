const pool = require("../config/db");

const UserNotification = {
    /**
     * Create a new in-app notification for a user.
     */
    async create({ userId, moderationActionId, title, message, type, db = pool }) {
        const query = `
            INSERT INTO user_notifications (
                user_id, moderation_action_id, title, message, type
            )
            VALUES ($1, $2, $3, $4, $5)
            RETURNING *
        `;

        const values = [
            userId,
            moderationActionId || null,
            title,
            message,
            type || "info",
        ];

        const { rows } = await db.query(query, values);
        return rows[0];
    },

    /**
     * List notifications for a user, newest first.
     */
    async findByUserId(userId, { limit = 20, offset = 0, unreadOnly = false } = {}) {
        const conditions = ["user_id = $1"];
        if (unreadOnly) {
            conditions.push("is_read = FALSE");
        }

        const query = `
            SELECT *
            FROM user_notifications
            WHERE ${conditions.join(" AND ")}
            ORDER BY created_at DESC
            LIMIT $2
            OFFSET $3
        `;

        const { rows } = await pool.query(query, [userId, limit, offset]);
        return rows;
    },

    /**
     * Get a single notification by ID (ownership enforced).
     */
    async findByIdForUser(id, userId) {
        if (!/^\d+$/.test(String(id))) {
            return null;
        }

        const query = `
            SELECT *
            FROM user_notifications
            WHERE id = $1
              AND user_id = $2
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [id, userId]);
        return rows[0] || null;
    },

    /**
     * Mark a single notification as read (ownership enforced).
     */
    async markAsRead(id, userId) {
        if (!/^\d+$/.test(String(id))) {
            return null;
        }

        const query = `
            UPDATE user_notifications
            SET is_read = TRUE
            WHERE id = $1
              AND user_id = $2
            RETURNING *
        `;

        const { rows } = await pool.query(query, [id, userId]);
        return rows[0] || null;
    },

    /**
     * Mark all unread notifications as read for a user.
     */
    async markAllAsRead(userId) {
        const query = `
            UPDATE user_notifications
            SET is_read = TRUE
            WHERE user_id = $1
              AND is_read = FALSE
            RETURNING id
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows.length;
    },

    /**
     * Count unread notifications for a user.
     */
    async countUnread(userId) {
        const query = `
            SELECT COUNT(*)::int AS count
            FROM user_notifications
            WHERE user_id = $1
              AND is_read = FALSE
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows[0]?.count || 0;
    },
};

module.exports = UserNotification;
