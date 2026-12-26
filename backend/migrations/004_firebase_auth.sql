-- Migration 004: Firebase Auth
-- Adds firebase_uid and auth_provider columns, makes password_hash nullable.

ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid VARCHAR(128) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(50) DEFAULT 'email';

-- Make password_hash nullable (Firebase users won't have one)
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

-- Index for fast Firebase UID lookups (primary lookup path now)
CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users (firebase_uid);

