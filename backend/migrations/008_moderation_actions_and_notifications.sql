-- Migration 008: Moderation actions audit trail and in-app user notifications.
--
-- moderation_actions: records every admin action (warning, link deactivation,
-- account ban) with full context for audit and user-facing display.
--
-- user_notifications: persistent in-app notifications shown in the
-- dashboard notification bell.

BEGIN;

-- ── 1. Moderation actions (audit trail for admin actions) ──────────────

CREATE TABLE IF NOT EXISTS moderation_actions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id       BIGINT REFERENCES abuse_reports(id),
    admin_id        BIGINT NOT NULL REFERENCES users(id),
    target_user_id  BIGINT REFERENCES users(id),
    target_url_id   BIGINT REFERENCES urls(id),
    short_code      VARCHAR(20),
    action_type     VARCHAR(30) NOT NULL,
    reason          TEXT NOT NULL,
    admin_notes     TEXT,
    deadline        TIMESTAMPTZ,
    email_sent      BOOLEAN NOT NULL DEFAULT FALSE,
    email_error     TEXT,
    resolved_at     TIMESTAMPTZ,
    resolved_by     BIGINT REFERENCES users(id),
    resolution_note TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 2. User notifications (in-app messages) ───────────────────────────

CREATE TABLE IF NOT EXISTS user_notifications (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id              BIGINT NOT NULL REFERENCES users(id),
    moderation_action_id BIGINT REFERENCES moderation_actions(id),
    title                VARCHAR(200) NOT NULL,
    message              TEXT NOT NULL,
    type                 VARCHAR(30) NOT NULL DEFAULT 'info',
    is_read              BOOLEAN NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── 3. Indexes ─────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_mod_actions_report_id
    ON moderation_actions (report_id);
CREATE INDEX IF NOT EXISTS idx_mod_actions_target_user_id
    ON moderation_actions (target_user_id);
CREATE INDEX IF NOT EXISTS idx_mod_actions_target_url_id
    ON moderation_actions (target_url_id);
CREATE INDEX IF NOT EXISTS idx_mod_actions_short_code
    ON moderation_actions (short_code);
CREATE INDEX IF NOT EXISTS idx_mod_actions_action_type
    ON moderation_actions (action_type);

CREATE INDEX IF NOT EXISTS idx_user_notifs_user_id
    ON user_notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_user_notifs_mod_action_id
    ON user_notifications (moderation_action_id);

COMMIT;
