const pool = require("../config/db");

const IdempotencyKey = {
    /**
     * Atomically claim an idempotency slot for (userId, key) after clearing any
     * expired entry with the same key. Returns:
     * - `{ state: "acquired", record }` when this request holds the new slot
     * - `{ state: "existing", record }` when an active record already exists
     */
    async acquire({ userId, key, requestHash, ttlSeconds = 86400 }) {
        return pool.withTransaction(async (tx) => {
            await tx.query(
                `DELETE FROM idempotency_keys
                 WHERE user_id = $1 AND idempotency_key = $2 AND expires_at <= NOW()`,
                [userId, key]
            );

            const insertRes = await tx.query(
                `INSERT INTO idempotency_keys (
                    user_id, idempotency_key, request_hash, status, expires_at
                 )
                 VALUES ($1, $2, $3, 'in_progress', NOW() + ($4::int * INTERVAL '1 second'))
                 ON CONFLICT (user_id, idempotency_key) DO NOTHING
                 RETURNING *`,
                [userId, key, requestHash, ttlSeconds]
            );

            if (insertRes.rows.length > 0) {
                return { state: "acquired", record: insertRes.rows[0] };
            }

            const existingRes = await tx.query(
                `SELECT *
                 FROM idempotency_keys
                 WHERE user_id = $1 AND idempotency_key = $2
                 LIMIT 1`,
                [userId, key]
            );

            return {
                state: "existing",
                record: existingRes.rows[0] || null,
            };
        });
    },

    async findActive(userId, key) {
        const { rows } = await pool.query(
            `SELECT *
             FROM idempotency_keys
             WHERE user_id = $1
               AND idempotency_key = $2
               AND expires_at > NOW()
             LIMIT 1`,
            [userId, key]
        );
        return rows[0] || null;
    },

    async markCompleted({ userId, key, responseStatus, responseBody }) {
        const { rows } = await pool.query(
            `UPDATE idempotency_keys
             SET status = 'completed',
                 response_status = $3,
                 response_body = $4::jsonb
             WHERE user_id = $1
               AND idempotency_key = $2
             RETURNING *`,
            [userId, key, responseStatus, JSON.stringify(responseBody)]
        );
        return rows[0] || null;
    },

    async releaseInProgress(userId, key) {
        await pool.query(
            `DELETE FROM idempotency_keys
             WHERE user_id = $1
               AND idempotency_key = $2
               AND status = 'in_progress'`,
            [userId, key]
        );
    },
};

module.exports = IdempotencyKey;
