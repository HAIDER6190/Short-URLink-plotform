-- Migration 015: Background jobs queue & Dead-Letter Queue (DLQ)
-- Persists async background tasks with retry attempts, scheduled backoff,
-- and permanent dead-letter inspection + replay tracking.

BEGIN;

CREATE TABLE IF NOT EXISTS background_jobs (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_type     VARCHAR(64) NOT NULL,
    payload      JSONB       NOT NULL DEFAULT '{}',
    status       VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending' | 'processing' | 'completed'
    attempts     INTEGER     NOT NULL DEFAULT 0,
    max_attempts INTEGER     NOT NULL DEFAULT 4,
    next_run_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_error   TEXT,
    locked_at    TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_background_jobs_due
    ON background_jobs (next_run_at ASC, id ASC)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_background_jobs_type_status
    ON background_jobs (job_type, status);

CREATE TABLE IF NOT EXISTS dead_letter_jobs (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    original_job_id BIGINT,
    job_type        VARCHAR(64) NOT NULL,
    payload         JSONB       NOT NULL DEFAULT '{}',
    attempts        INTEGER     NOT NULL DEFAULT 0,
    max_attempts    INTEGER     NOT NULL DEFAULT 4,
    last_error      TEXT,
    error_stack     TEXT,
    failed_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    replayed_at     TIMESTAMPTZ,
    replayed_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    replayed_job_id BIGINT
);

CREATE INDEX IF NOT EXISTS idx_dead_letter_jobs_failed_at
    ON dead_letter_jobs (failed_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_dead_letter_jobs_type
    ON dead_letter_jobs (job_type, failed_at DESC);

COMMIT;
