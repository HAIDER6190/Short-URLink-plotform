-- Migration: Add device analytics columns to url_clicks
-- Adds device_type, browser, and os columns for privacy-friendly analytics.
-- Backfills existing rows with 'Unknown' since raw user_agent cannot be
-- retroactively classified after this migration drops the column.

BEGIN;

-- 1. Add new category columns with safe defaults.
ALTER TABLE url_clicks
    ADD COLUMN IF NOT EXISTS device_type VARCHAR(20) NOT NULL DEFAULT 'Unknown',
    ADD COLUMN IF NOT EXISTS browser     VARCHAR(20) NOT NULL DEFAULT 'Unknown',
    ADD COLUMN IF NOT EXISTS os          VARCHAR(20) NOT NULL DEFAULT 'Unknown';

-- 2. Backfill existing rows (the DEFAULT already handles this, but being explicit).
UPDATE url_clicks
SET device_type = 'Unknown',
    browser     = 'Unknown',
    os          = 'Unknown'
WHERE device_type IS NULL
   OR browser     IS NULL
   OR os          IS NULL;

-- 3. Drop the raw user_agent column to stop storing personal data.
ALTER TABLE url_clicks
    DROP COLUMN IF EXISTS user_agent;

COMMIT;
