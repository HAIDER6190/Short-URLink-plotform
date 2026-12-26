-- Migration 013: Add country column to url_clicks for privacy-first geo analytics
-- Stores only normalized 2-letter ISO country codes (or 'Unknown'); visitor IPs are never persisted.

BEGIN;

ALTER TABLE url_clicks
    ADD COLUMN IF NOT EXISTS country VARCHAR(16) NOT NULL DEFAULT 'Unknown';

CREATE INDEX IF NOT EXISTS idx_url_clicks_url_id_country
    ON url_clicks (url_id, country);

COMMIT;
