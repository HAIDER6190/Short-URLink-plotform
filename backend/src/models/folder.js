const pool = require("../config/db");

function isNumericId(value) {
    return /^\d+$/.test(String(value));
}

const Folder = {
    isNumericId,

    /**
     * List all folders owned by a user (A-Z) with live link counts.
     */
    async findAllWithCountsByUser(userId) {
        const query = `
            SELECT
                f.id,
                f.user_id,
                f.name,
                f.created_at,
                f.updated_at,
                COUNT(u.id)::int AS link_count
            FROM folders f
            LEFT JOIN urls u
                ON u.folder_id = f.id
               AND u.user_id = f.user_id
            WHERE f.user_id = $1
            GROUP BY f.id
            ORDER BY LOWER(f.name) ASC, f.id ASC
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows;
    },

    /**
     * Return user-wide link counts for All Links and Uncategorized.
     */
    async getLinkCountsByUser(userId) {
        const query = `
            SELECT
                COUNT(*)::int AS all_count,
                COUNT(*) FILTER (WHERE folder_id IS NULL)::int AS uncategorized_count
            FROM urls
            WHERE user_id = $1
        `;

        const { rows } = await pool.query(query, [userId]);
        return rows[0] || { all_count: 0, uncategorized_count: 0 };
    },

    /**
     * Find a single folder owned by a user (ownership enforced).
     */
    async findByIdForUser(id, userId) {
        if (!isNumericId(id)) {
            return null;
        }

        const query = `
            SELECT *
            FROM folders
            WHERE id = $1
              AND user_id = $2
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [id, userId]);
        return rows[0] || null;
    },

    /**
     * Find a single folder with its current link count (ownership enforced).
     */
    async findByIdWithCountForUser(id, userId) {
        if (!isNumericId(id)) {
            return null;
        }

        const query = `
            SELECT
                f.id,
                f.user_id,
                f.name,
                f.created_at,
                f.updated_at,
                COUNT(u.id)::int AS link_count
            FROM folders f
            LEFT JOIN urls u
                ON u.folder_id = f.id
               AND u.user_id = f.user_id
            WHERE f.id = $1
              AND f.user_id = $2
            GROUP BY f.id
            LIMIT 1
        `;

        const { rows } = await pool.query(query, [id, userId]);
        return rows[0] || null;
    },

    /**
     * Create a new folder for a user.
     */
    async create({ userId, name }) {
        const query = `
            INSERT INTO folders (user_id, name)
            VALUES ($1, $2)
            RETURNING *
        `;

        const { rows } = await pool.query(query, [userId, name]);
        return rows[0];
    },

    /**
     * Rename a folder owned by a user.
     */
    async renameForUser({ id, userId, name }) {
        if (!isNumericId(id)) {
            return null;
        }

        const query = `
            UPDATE folders
            SET name = $1,
                updated_at = NOW()
            WHERE id = $2
              AND user_id = $3
            RETURNING *
        `;

        const { rows } = await pool.query(query, [name, id, userId]);
        return rows[0] || null;
    },

    /**
     * Delete a folder owned by a user.
     * Links in the folder become Uncategorized (folder_id = NULL) via DB FK.
     * Returns { id, unlinked_count } or null if not found/not owned.
     */
    async deleteForUser(id, userId) {
        if (!isNumericId(id)) {
            return null;
        }

        const query = `
            WITH target AS (
                SELECT id
                FROM folders
                WHERE id = $1
                  AND user_id = $2
            ),
            unlinked AS (
                SELECT COUNT(*)::int AS cnt
                FROM urls
                WHERE folder_id IN (SELECT id FROM target)
                  AND user_id = $2
            ),
            deleted AS (
                DELETE FROM folders
                WHERE id IN (SELECT id FROM target)
                RETURNING id
            )
            SELECT d.id, u.cnt AS unlinked_count
            FROM deleted d
            CROSS JOIN unlinked u
        `;

        const { rows } = await pool.query(query, [id, userId]);
        return rows[0] || null;
    },
};

module.exports = Folder;
