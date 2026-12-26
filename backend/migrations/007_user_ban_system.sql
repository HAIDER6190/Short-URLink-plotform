-- Migration 007: Add ban system columns to users table
-- Replaces the simple is_active deactivation with a proper timed-ban system.

ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_until TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS ban_reason   TEXT        DEFAULT NULL;
