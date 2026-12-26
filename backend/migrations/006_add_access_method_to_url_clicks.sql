-- Migration 006: Add access_method to url_clicks for QR Code Analytics
-- Adds access_method column to distinguish direct link visits from QR code scans.

BEGIN;

-- 1. Add access_method column with 'direct' default for all existing clicks
ALTER TABLE url_clicks
    ADD COLUMN IF NOT EXISTS access_method VARCHAR(20) NOT NULL DEFAULT 'direct';

-- 2. Index on (url_id, access_method) for fast channel analytics filtering
CREATE INDEX IF NOT EXISTS idx_url_clicks_url_id_access_method
    ON url_clicks (url_id, access_method);

COMMIT;
