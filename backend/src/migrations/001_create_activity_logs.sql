-- Migration: 001_create_activity_logs.sql
-- Creates the activity_logs table for the Customer Activity Tracking system.
-- All IDs use bigint to match existing schema conventions.

CREATE TABLE IF NOT EXISTS activity_logs (
  id            BIGSERIAL PRIMARY KEY,
  actor_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  actor_type    VARCHAR(20)  NOT NULL DEFAULT 'customer', -- 'customer' | 'admin'
  action        VARCHAR(100) NOT NULL,
  entity_type   VARCHAR(50),                              -- 'url' | 'account' | 'qr'
  entity_id     BIGINT,                                   -- db id of affected entity (nullable)
  entity_ref    VARCHAR(255),                             -- short_code or other human ref
  metadata      JSONB        NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Indexes optimised for the query patterns used in the admin activity pages
CREATE INDEX IF NOT EXISTS idx_activity_actor_user_id
  ON activity_logs (actor_user_id);

CREATE INDEX IF NOT EXISTS idx_activity_created_at
  ON activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_actor_created
  ON activity_logs (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activity_action_created
  ON activity_logs (action, created_at DESC);
