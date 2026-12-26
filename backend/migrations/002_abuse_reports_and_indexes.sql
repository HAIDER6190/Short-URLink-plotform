-- Migration: Create abuse_reports table and add performance indexes.
--
-- abuse_reports: stores user-submitted reports of abusive short links.
-- short_code is intentionally NOT a foreign key — reports can reference
-- links that have been deleted, and accepting reports for non-existent
-- codes prevents attackers from probing which codes are valid.
--
-- Indexes: improves JOIN and WHERE performance for analytics queries
-- and user-scoped lookups that were previously missing.

BEGIN;

-- ── 1. Create abuse_reports table ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS abuse_reports (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    short_code    VARCHAR(20)   NOT NULL,
    report_category VARCHAR(30) NOT NULL,
    explanation   TEXT,
    reporter_ip   INET,
    status        VARCHAR(20)   NOT NULL DEFAULT 'pending',
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── 2. Add performance indexes ─────────────────────────────────────────

-- url_clicks: every analytics query joins or filters on url_id.
CREATE INDEX IF NOT EXISTS idx_url_clicks_url_id
    ON url_clicks (url_id);

-- url_clicks: time-range-filtered analytics benefit from a composite index.
CREATE INDEX IF NOT EXISTS idx_url_clicks_url_id_clicked_at
    ON url_clicks (url_id, clicked_at);

-- urls: all user-scoped queries filter on user_id.
CREATE INDEX IF NOT EXISTS idx_urls_user_id
    ON urls (user_id);

-- abuse_reports: look up reports by short code.
CREATE INDEX IF NOT EXISTS idx_abuse_reports_short_code
    ON abuse_reports (short_code);

-- abuse_reports: filter by status (e.g., pending review).
CREATE INDEX IF NOT EXISTS idx_abuse_reports_status
    ON abuse_reports (status);

COMMIT;

