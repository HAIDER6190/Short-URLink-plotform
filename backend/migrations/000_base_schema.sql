-- Base Schema Bootstrap (idempotent)
-- Creates the foundational tables, constraints, and indexes that subsequent
-- numbered migrations alter or reference when provisioning a fresh database.

BEGIN;

CREATE TABLE IF NOT EXISTS users (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name     VARCHAR(255) NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash TEXT,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_user_name_not_empty CHECK (LENGTH(TRIM(full_name)) > 0),
    CONSTRAINT chk_user_email_not_empty CHECK (LENGTH(TRIM(email)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
    ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS urls (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    short_code   VARCHAR(20) NOT NULL UNIQUE,
    original_url TEXT        NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at   TIMESTAMPTZ,
    is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
    user_id      BIGINT      NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT chk_short_code_not_empty CHECK (LENGTH(TRIM(short_code)) > 0),
    CONSTRAINT chk_original_url_not_empty CHECK (LENGTH(TRIM(original_url)) > 0),
    CONSTRAINT chk_expiration_after_creation CHECK (expires_at IS NULL OR expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_urls_created_at
    ON urls (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_urls_user_id_created_at
    ON urls (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS url_clicks (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    url_id     BIGINT      NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
    clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    referrer   TEXT
);

COMMIT;
