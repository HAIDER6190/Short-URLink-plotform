-- Migration 011: Link Folders V1
-- Creates customer-scoped folders and adds nullable urls.folder_id.
-- Preserves all existing URL records (default NULL = Uncategorized) and
-- enforces cross-customer ownership + safe unlinking at the DB level.

BEGIN;

CREATE TABLE IF NOT EXISTS folders (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        VARCHAR(50) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_folder_name_not_empty CHECK (LENGTH(TRIM(name)) > 0),
    CONSTRAINT uq_folders_id_user_id UNIQUE (id, user_id)
);

-- Case-insensitive unique folder names per customer
CREATE UNIQUE INDEX IF NOT EXISTS idx_folders_user_id_name_lower
    ON folders (user_id, LOWER(name));

CREATE INDEX IF NOT EXISTS idx_folders_user_id
    ON folders (user_id);

-- Add nullable folder assignment to existing urls table
ALTER TABLE urls
    ADD COLUMN IF NOT EXISTS folder_id BIGINT DEFAULT NULL;

-- Composite FK: enforces same-owner integrity in PostgreSQL and resets only
-- folder_id to NULL (Uncategorized) when a folder is deleted (PG 15+ syntax).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_urls_folder_owner'
          AND conrelid = 'urls'::regclass
    ) THEN
        ALTER TABLE urls
            ADD CONSTRAINT fk_urls_folder_owner
            FOREIGN KEY (folder_id, user_id)
            REFERENCES folders (id, user_id)
            ON DELETE SET NULL (folder_id);
    END IF;
END $$;

-- Optimize folder-scoped link listings and folder-deletion unlinking
CREATE INDEX IF NOT EXISTS idx_urls_user_id_folder_id
    ON urls (user_id, folder_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_urls_folder_id
    ON urls (folder_id)
    WHERE folder_id IS NOT NULL;

COMMIT;
