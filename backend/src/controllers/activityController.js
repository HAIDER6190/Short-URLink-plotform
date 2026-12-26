/**
 * activityController.js
 * ---------------------
 * Admin-only handlers for Customer Activity endpoints.
 * All routes are protected by requireAuth + requireAdmin (via adminRoutes.js).
 */

const activityLog = require("../models/activityLog");

// ── Overview KPIs ─────────────────────────────────────────────────────────

async function getOverview(req, res, next) {
  try {
    const { period } = req.query;
    const data = await activityLog.getOverviewMetrics({ period });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Trend Chart Data ──────────────────────────────────────────────────────

async function getTrend(req, res, next) {
  try {
    const { period } = req.query;
    const data = await activityLog.getActivityTrend({ period });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Category Breakdown ────────────────────────────────────────────────────

async function getBreakdown(req, res, next) {
  try {
    const { period } = req.query;
    const data = await activityLog.getCategoryBreakdown({ period });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Recent Activity Feed ──────────────────────────────────────────────────

async function getRecent(req, res, next) {
  try {
    const { limit } = req.query;
    const data = await activityLog.getRecentActivity({ limit });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Activity Explorer (paginated + filtered) ──────────────────────────────

async function getExplorer(req, res, next) {
  try {
    const { page, limit, category, search, period } = req.query;
    const data = await activityLog.getActivityExplorer({ page, limit, category, search, period });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

// ── Per-User Activity ─────────────────────────────────────────────────────

async function getUserActivity(req, res, next) {
  try {
    const { id } = req.params;
    const { page, limit } = req.query;
    const data = await activityLog.getUserActivity({ userId: id, page, limit });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  getTrend,
  getBreakdown,
  getRecent,
  getExplorer,
  getUserActivity,
};
