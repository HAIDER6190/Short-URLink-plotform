const pool = require("../config/db");

const PushSubscription = {
    /**
     * Save or update a push subscription for a user.
     * Uses ON CONFLICT to upsert by endpoint.
     */
    async upsert({ userId, endpoint, p256dh, auth }) {
        const query = `
            INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (endpoint) DO UPDATE
            SET user_id = EXCLUDED.user_id,
                p256dh  = EXCLUDED.p256dh,
                auth    = EXCLUDED.auth,
                created_at = NOW()
            RETURNING *
        `;

        const { rows } = await pool.query(query, [userId, endpoint, p256dh, auth]);
        return rows[0];
    },

    /**
     * Remove a subscription by endpoint.
     */
    async removeByEndpoint(endpoint) {
        const query = `DELETE FROM push_subscriptions WHERE endpoint = $1 RETURNING id`;
        const { rows } = await pool.query(query, [endpoint]);
        return rows.length > 0;
    },

    /**
     * Get all subscriptions for a user.
     */
    async findByUserId(userId) {
        const query = `SELECT * FROM push_subscriptions WHERE user_id = $1`;
        const { rows } = await pool.query(query, [userId]);
        return rows;
    },

    /**
     * Remove a subscription by id (cleanup expired ones).
     */
    async removeById(id) {
        await pool.query(`DELETE FROM push_subscriptions WHERE id = $1`, [id]);
    },
};

module.exports = PushSubscription;
