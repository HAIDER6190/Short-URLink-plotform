-- Migration 010: Sync Firebase email verification status in users table
-- Adds email_verified and email_verified_at columns.
-- Verification truth comes strictly from Firebase ID tokens verified via Firebase Admin SDK.

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ DEFAULT NULL;
