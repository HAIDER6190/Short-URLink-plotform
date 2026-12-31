const pool = require("../config/db");

const AbuseReport = {
    /**
     * Create a new abuse report.
     *
     * The short_code is stored as a plain string (not a foreign key)
     * so reports can be filed even if the link has already been deleted.
     */
    async create({ shortCode, reportCategory, explanation, reporterIp }) {
        const query = `
            INSERT INTO abuse_reports (
                short_code,
                report_category,
                explanation,
                reporter_ip
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `;

        const values = [
            shortCode,
            reportCategory,
            explanation || null,
            reporterIp || null,
        ];

        const { rows } = await pool.query(query, values);
        return rows[0];
    },

    /**
     * Find all reports for a given short code.
     */
    async findByShortCode(shortCode) {
        const query = `
            SELECT *
            FROM abuse_reports
            WHERE short_code = $1
            ORDER BY created_at DESC
        `;

        const { rows } = await pool.query(query, [shortCode]);
        return rows;
    },

    /**
     * Find a single report by ID.
     */
    async findById(id, { db = pool, forUpdate = false } = {}) {
        const query = `
            SELECT *
            FROM abuse_reports
            WHERE id = $1
            LIMIT 1
            ${forUpdate ? "FOR UPDATE" : ""}
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    },

    /**
     * List all reports, optionally filtered by status.
     */
    async findAll({ status } = {}) {
        let query = `SELECT * FROM abuse_reports`;
        const values = [];

        if (status) {
            query += ` WHERE status = $1`;
            values.push(status);
        }

        query += ` ORDER BY created_at DESC`;

        const { rows } = await pool.query(query, values);
        return rows;
    },

    /**
     * Update a report's review status and metadata.
     */
    async updateStatus(id, { status, reviewNotes, actionTaken, reviewedBy, db = pool }) {
        const query = `
            UPDATE abuse_reports
            SET status       = $1,
                review_notes = $2,
                action_taken = $3,
                reviewed_by  = $4,
                reviewed_at  = NOW()
            WHERE id = $5
            RETURNING *
        `;

        const values = [status, reviewNotes, actionTaken, reviewedBy, id];
        const { rows } = await db.query(query, values);
        return rows[0] || null;
    },
};

module.exports = AbuseReport;
