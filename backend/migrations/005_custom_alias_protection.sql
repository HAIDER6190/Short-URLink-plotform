-- Migration 005: Custom Alias Protection
-- Adds immutability triggers and documents permanent alias reservation.
-- The existing UNIQUE constraint on urls.short_code already enforces alias uniqueness.
-- The existing VARCHAR(20) already accommodates custom aliases up to 20 chars.
-- This migration adds DB-level protection against mutating short_code or original_url.
-- Also adds an is_custom_alias boolean flag for distinguishing custom vs random codes.

-- ── 0. Add is_custom_alias flag ──────────────────────────────────────────────
ALTER TABLE urls ADD COLUMN IF NOT EXISTS is_custom_alias BOOLEAN NOT NULL DEFAULT FALSE;

-- ── 1. Immutability trigger function ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION enforce_url_immutability()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.short_code IS DISTINCT FROM OLD.short_code THEN
    RAISE EXCEPTION 'short_code is immutable and cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.original_url IS DISTINCT FROM OLD.original_url THEN
    RAISE EXCEPTION 'original_url is immutable and cannot be changed after creation'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 2. Attach trigger to urls table ──────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_url_immutability ON urls;

CREATE TRIGGER trg_url_immutability
  BEFORE UPDATE ON urls
  FOR EACH ROW
  EXECUTE FUNCTION enforce_url_immutability();

-- ── 3. Verify constraint name used in collision retry code ────────────────────
-- The backend service references: error.constraint === "urls_short_code_key"
-- Confirm it exists (this is a no-op query; psql will show 0 rows if missing).
-- SELECT constraint_name FROM information_schema.table_constraints
--   WHERE table_name = 'urls' AND constraint_type = 'UNIQUE';
