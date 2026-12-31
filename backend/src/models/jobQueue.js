const pool = require("../config/db");

const JobQueue = {
    isNumericId(id) {
        return /^\d+$/.test(String(id));
    },

    /**
     * Insert a new pending job into background_jobs.
     */
    async enqueue({
        jobType,
        payload = {},
        maxAttempts = 4,
        delayMs = 0,
        db = pool,
    }) {
        const query = `
            INSERT INTO background_jobs (
                job_type, payload, status, attempts, max_attempts, next_run_at
            )
            VALUES (
                $1,
                $2::jsonb,
                'pending',
                0,
                $3,
                NOW() + ($4::int * INTERVAL '1 millisecond')
            )
            RETURNING *
        `;

        const safeDelay = Math.max(0, Math.round(Number(delayMs) || 0));
        const safeMax = Math.max(1, Math.min(20, parseInt(maxAttempts, 10) || 4));

        const { rows } = await db.query(query, [
            jobType,
            JSON.stringify(payload),
            safeMax,
            safeDelay,
        ]);
        return rows[0];
    },

    /**
     * Atomically claim up to `limit` due pending jobs using FOR UPDATE SKIP LOCKED
     * so concurrent workers never claim the same row.
     * Also reclaims stale 'processing' locks older than 5 minutes.
     */
    async claimDueBatch(limit = 10) {
        const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));

        return pool.withTransaction(async (tx) => {
            // Reclaim stale locked jobs left by a hard-crashed process (> 5 minutes)
            await tx.query(
                `UPDATE background_jobs
                 SET status = 'pending',
                     locked_at = NULL,
                     updated_at = NOW()
                 WHERE status = 'processing'
                   AND locked_at < NOW() - INTERVAL '5 minutes'`
            );

            const { rows } = await tx.query(
                `WITH due AS (
                    SELECT id
                    FROM background_jobs
                    WHERE status = 'pending'
                      AND next_run_at <= NOW()
                    ORDER BY next_run_at ASC, id ASC
                    LIMIT $1
                    FOR UPDATE SKIP LOCKED
                )
                UPDATE background_jobs AS j
                SET status = 'processing',
                    locked_at = NOW(),
                    updated_at = NOW()
                FROM due
                WHERE j.id = due.id
                RETURNING j.*`,
                [safeLimit]
            );

            return rows;
        });
    },

    /**
     * Mark a job completed after successful execution.
     */
    async markCompleted(jobId) {
        const { rows } = await pool.query(
            `UPDATE background_jobs
             SET status = 'completed',
                 locked_at = NULL,
                 completed_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [jobId]
        );
        return rows[0] || null;
    },

    /**
     * Schedule an automatic retry with exponential backoff delay.
     */
    async scheduleRetry({ jobId, attempts, errorMessage, delayMs }) {
        const safeDelay = Math.max(0, Math.round(Number(delayMs) || 1000));
        const { rows } = await pool.query(
            `UPDATE background_jobs
             SET status = 'pending',
                 attempts = $2,
                 last_error = $3,
                 locked_at = NULL,
                 next_run_at = NOW() + ($4::int * INTERVAL '1 millisecond'),
                 updated_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [jobId, attempts, String(errorMessage || "Unknown error").slice(0, 2000), safeDelay]
        );
        return rows[0] || null;
    },

    /**
     * Atomically move an exhausted or permanently failed job into dead_letter_jobs
     * and remove it from active background_jobs.
     */
    async moveToDeadLetter({ job, attempts, errorMessage, errorStack = null }) {
        return pool.withTransaction(async (tx) => {
            const { rows } = await tx.query(
                `INSERT INTO dead_letter_jobs (
                    original_job_id,
                    job_type,
                    payload,
                    attempts,
                    max_attempts,
                    last_error,
                    error_stack
                 )
                 VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
                 RETURNING *`,
                [
                    job.id,
                    job.job_type,
                    JSON.stringify(job.payload || {}),
                    attempts,
                    job.max_attempts,
                    String(errorMessage || "Unknown error").slice(0, 2000),
                    errorStack ? String(errorStack).slice(0, 4000) : null,
                ]
            );

            await tx.query(`DELETE FROM background_jobs WHERE id = $1`, [job.id]);

            return rows[0];
        });
    },

    /**
     * List dead-letter jobs for admin inspection.
     */
    async listDeadLetterJobs({
        limit = 50,
        offset = 0,
        jobType = null,
        pendingOnly = false,
    } = {}) {
        const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
        const safeOffset = Math.max(0, parseInt(offset, 10) || 0);

        const conditions = [];
        const values = [];

        if (jobType && typeof jobType === "string" && jobType.trim()) {
            values.push(jobType.trim());
            conditions.push(`dlq.job_type = $${values.length}`);
        }

        if (pendingOnly) {
            conditions.push("dlq.replayed_at IS NULL");
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        values.push(safeLimit, safeOffset);

        const query = `
            SELECT
                dlq.*,
                u.email AS replayed_by_email
            FROM dead_letter_jobs AS dlq
            LEFT JOIN users AS u ON u.id = dlq.replayed_by
            ${whereClause}
            ORDER BY dlq.failed_at DESC, dlq.id DESC
            LIMIT $${values.length - 1}
            OFFSET $${values.length}
        `;

        const { rows } = await pool.query(query, values);
        return rows;
    },

    /**
     * Re-enqueue a dead-letter job back into background_jobs atomically.
     */
    async replayDeadLetterJob(dlqId, adminId) {
        if (!this.isNumericId(dlqId)) {
            return null;
        }

        return pool.withTransaction(async (tx) => {
            const { rows: dlqRows } = await tx.query(
                `SELECT *
                 FROM dead_letter_jobs
                 WHERE id = $1
                 LIMIT 1
                 FOR UPDATE`,
                [dlqId]
            );
            const dlqRow = dlqRows[0];
            if (!dlqRow) {
                return null;
            }

            if (dlqRow.replayed_at) {
                const err = new Error("This dead-letter job has already been replayed.");
                err.statusCode = 409;
                throw err;
            }

            const newJob = await this.enqueue({
                jobType: dlqRow.job_type,
                payload: dlqRow.payload || {},
                maxAttempts: dlqRow.max_attempts || 4,
                delayMs: 0,
                db: tx,
            });

            const { rows: updatedDlq } = await tx.query(
                `UPDATE dead_letter_jobs
                 SET replayed_at = NOW(),
                     replayed_by = $2,
                     replayed_job_id = $3
                 WHERE id = $1
                 RETURNING *`,
                [dlqRow.id, adminId || null, newJob.id]
            );

            return {
                deadLetterJob: updatedDlq[0],
                requeuedJob: newJob,
            };
        });
    },
};

module.exports = JobQueue;
