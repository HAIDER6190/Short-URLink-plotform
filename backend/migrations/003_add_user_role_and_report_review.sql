-- Migration 003: Add admin role to users and review columns to abuse_reports.
--
-- role: 'user' (default) or 'admin'. Only admins can review reports,
-- deactivate other users' links, and ban accounts.
--
-- Review columns on abuse_reports: track who reviewed each report,
-- when, what they decided, and any notes.

BEGIN;

-- ── 1. Add role column to users ───────────────────────────────────────

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';

-- ── 2. Add review columns to abuse_reports ────────────────────────────

ALTER TABLE abuse_reports
    ADD COLUMN IF NOT EXISTS reviewed_at   TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reviewed_by   BIGINT REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS review_notes  TEXT,
    ADD COLUMN IF NOT EXISTS action_taken  VARCHAR(50);

COMMIT;

