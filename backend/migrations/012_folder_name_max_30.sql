-- Migration 012: Enforce 30-character maximum length for folder names

BEGIN;

UPDATE folders
SET name = LEFT(TRIM(name), 30)
WHERE LENGTH(TRIM(name)) > 30;

ALTER TABLE folders
    ALTER COLUMN name TYPE VARCHAR(30);

COMMIT;
