/**
 * activityLog.js — Model
 * ----------------------
 * Query helpers for the activity_logs table, used by admin activity routes.
 * All queries are parameterized. No data mutation here (see activityService).
 */

const pool = require("../config/db");

// ── Period helper ─────────────────────────────────────────────────────────

function periodToDays(period) {
  switch (period) {
    case "7d":  return 7;
    case "30d": return 30;
    case "90d": return 90;
    default:    return null; // null = all time
  }
}

function whereClause(days, alias = "al") {
  if (!days) return "";
  return `AND ${alias}.created_at >= NOW() - INTERVAL '${parseInt(days)} days'`;
}

// ── Overview Metrics ─────────────────────────────────────────────────────

/**
 * Returns overview KPIs for the Customer Activity admin page.
 * active_customers  — distinct actors with activity in the period
 * total_activities  — total event count in period
 * links_created     — link_created events in period
 * new_customers     — users who registered in period (from activity_logs)
 */
async function getOverviewMetrics({ period } = {}) {
  const days = periodToDays(period);
  const intervalClause = days
    ? `AND al.created_at >= NOW() - INTERVAL '${parseInt(days)} days'`
    : "";

  const { rows } = await pool.query(`
    SELECT
      COUNT(DISTINCT al.actor_user_id) FILTER (WHERE al.actor_type = 'customer' ${intervalClause}) AS active_customers,
      COUNT(*) FILTER (WHERE TRUE ${intervalClause}) AS total_activities,
      COUNT(*) FILTER (WHERE al.action = 'link_created' ${intervalClause}) AS links_created,
      COUNT(*) FILTER (WHERE al.action = 'account_registered' ${intervalClause}) AS new_customers
    FROM activity_logs al
  `);

  const r = rows[0];
  return {
    activeCustomers: parseInt(r.active_customers) || 0,
    totalActivities: parseInt(r.total_activities) || 0,
    linksCreated: parseInt(r.links_created) || 0,
    newCustomers: parseInt(r.new_customers) || 0,
  };
}

// ── Activity Trend ─────────────────────────────────────────────────────────

/**
 * Daily activity counts for the given period, grouped by date.
 * Returns continuous [{ date: 'YYYY-MM-DD', count: N }] sorted ascending.
 */
async function getActivityTrend({ period } = {}) {
  const days = periodToDays(period);

  const query = days !== null
    ? `
      SELECT
        to_char(d.day, 'YYYY-MM-DD') AS date,
        COUNT(al.id)::int AS count
      FROM generate_series(
        CURRENT_DATE - ($1::int - 1),
        CURRENT_DATE,
        '1 day'::interval
      ) AS d(day)
      LEFT JOIN activity_logs al
        ON al.created_at::date = d.day::date
      GROUP BY d.day
      ORDER BY d.day ASC
    `
    : `
      SELECT
        to_char(d.day, 'YYYY-MM-DD') AS date,
        COUNT(al.id)::int AS count
      FROM generate_series(
        COALESCE(
          (SELECT MIN(created_at)::date FROM activity_logs),
          CURRENT_DATE - 29
        ),
        CURRENT_DATE,
        '1 day'::interval
      ) AS d(day)
      LEFT JOIN activity_logs al
        ON al.created_at::date = d.day::date
      GROUP BY d.day
      ORDER BY d.day ASC
    `;

  const params = days !== null ? [days] : [];
  const { rows } = await pool.query(query, params);

  return rows.map(r => ({ date: r.date, count: parseInt(r.count, 10) || 0 }));
}

// ── Category Breakdown ────────────────────────────────────────────────────

/**
 * Count of events by action type, in the given period.
 * Returns [{ action, count }] sorted by count desc.
 */
async function getCategoryBreakdown({ period } = {}) {
  const days = periodToDays(period);
  const intervalClause = days
    ? `WHERE created_at >= NOW() - INTERVAL '${parseInt(days)} days'`
    : "";

  const { rows } = await pool.query(`
    SELECT action, COUNT(*) AS count
    FROM activity_logs
    ${intervalClause}
    GROUP BY action
    ORDER BY count DESC
  `);

  return rows.map(r => ({ action: r.action, count: parseInt(r.count) }));
}

// ── Recent Activity ───────────────────────────────────────────────────────

/**
 * Most recent N activity records, joined with users table for display name/email.
 */
async function getRecentActivity({ limit = 10 } = {}) {
  const safeLimit = Math.min(Math.max(parseInt(limit) || 10, 1), 100);

  const { rows } = await pool.query(`
    SELECT
      al.id,
      al.actor_user_id,
      al.actor_type,
      al.action,
      al.entity_type,
      al.entity_id,
      al.entity_ref,
      al.metadata,
      al.created_at,
      u.full_name   AS actor_name,
      u.email       AS actor_email,
      tu.full_name  AS target_user_name,
      tu.email      AS target_user_email
    FROM activity_logs al
    LEFT JOIN users u ON u.id = al.actor_user_id
    LEFT JOIN users tu ON tu.id = CASE
      WHEN (al.metadata->>'targetUserId') ~ '^[0-9]+$' THEN (al.metadata->>'targetUserId')::bigint
      ELSE NULL
    END
    ORDER BY al.created_at DESC
    LIMIT $1
  `, [safeLimit]);

  return rows;
}

// ── Activity Explorer ─────────────────────────────────────────────────────

/**
 * Paginated, filterable activity log for the Explorer section.
 * @param {object} opts
 * @param {number} opts.page     - 1-based page number
 * @param {number} opts.limit    - rows per page (max 100)
 * @param {string} opts.category - filter by action name (optional)
 * @param {string} opts.search   - search by actor/target name or email (optional)
 * @param {string} opts.period   - '7d' | '30d' | '90d' | null
 */
async function getActivityExplorer({ page = 1, limit = 20, category, search, period } = {}) {
  const days = periodToDays(period);
  const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
  const offset = (Math.max(parseInt(page) || 1, 1) - 1) * safeLimit;

  const params = [];
  const conditions = [];

  if (days) {
    conditions.push(`al.created_at >= NOW() - INTERVAL '${parseInt(days, 10)} days'`);
  }

  if (category) {
    params.push(category);
    conditions.push(`al.action = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR tu.full_name ILIKE $${params.length} OR tu.email ILIKE $${params.length} OR al.entity_ref ILIKE $${params.length})`
    );
  }

  const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const targetJoin = `
    LEFT JOIN users tu ON tu.id = CASE
      WHEN (al.metadata->>'targetUserId') ~ '^[0-9]+$' THEN (al.metadata->>'targetUserId')::bigint
      ELSE NULL
    END
  `;

  // Count total matching rows
  const countRes = await pool.query(`
    SELECT COUNT(*) AS total
    FROM activity_logs al
    LEFT JOIN users u ON u.id = al.actor_user_id
    ${targetJoin}
    ${whereStr}
  `, params);

  const total = parseInt(countRes.rows[0].total) || 0;

  // Fetch page with separate queryParams array
  const queryParams = [...params, safeLimit, offset];
  const limitPlaceholder = `$${params.length + 1}`;
  const offsetPlaceholder = `$${params.length + 2}`;

  const { rows } = await pool.query(`
    SELECT
      al.id,
      al.actor_user_id,
      al.actor_type,
      al.action,
      al.entity_type,
      al.entity_id,
      al.entity_ref,
      al.metadata,
      al.created_at,
      u.full_name   AS actor_name,
      u.email       AS actor_email,
      tu.full_name  AS target_user_name,
      tu.email      AS target_user_email
    FROM activity_logs al
    LEFT JOIN users u ON u.id = al.actor_user_id
    ${targetJoin}
    ${whereStr}
    ORDER BY al.created_at DESC
    LIMIT ${limitPlaceholder}
    OFFSET ${offsetPlaceholder}
  `, queryParams);

  return {
    rows,
    total,
    page: Math.max(parseInt(page) || 1, 1),
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
  };
}

// ── User Activity ─────────────────────────────────────────────────────────

/**
 * Activity log for a specific user (including admin actions targeting them), paginated.
 */
async function getUserActivity({ userId, page = 1, limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(parseInt(limit) || 20, 1), 100);
  const offset = (Math.max(parseInt(page) || 1, 1) - 1) * safeLimit;
  const userIdStr = String(userId);

  const scopeWhere = `WHERE actor_user_id = $1 OR (actor_type = 'admin' AND metadata->>'targetUserId' = $2)`;

  const countRes = await pool.query(
    `SELECT COUNT(*) AS total FROM activity_logs ${scopeWhere}`,
    [userId, userIdStr]
  );
  const total = parseInt(countRes.rows[0].total) || 0;

  const { rows } = await pool.query(`
    SELECT
      id,
      actor_user_id,
      actor_type,
      action,
      entity_type,
      entity_id,
      entity_ref,
      metadata,
      created_at
    FROM activity_logs
    ${scopeWhere}
    ORDER BY created_at DESC
    LIMIT $3
    OFFSET $4
  `, [userId, userIdStr, safeLimit, offset]);

  return {
    rows,
    total,
    page: Math.max(parseInt(page) || 1, 1),
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
  };
}

module.exports = {
  getOverviewMetrics,
  getActivityTrend,
  getCategoryBreakdown,
  getRecentActivity,
  getActivityExplorer,
  getUserActivity,
};
