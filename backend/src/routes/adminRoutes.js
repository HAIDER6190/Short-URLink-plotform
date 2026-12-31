const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const { requireAdmin } = require("../middleware/adminMiddleware");
const adminController = require("../controllers/adminController");
const moderationController = require("../controllers/moderationController");
const activityController = require("../controllers/activityController");

const router = express.Router();

// All admin routes require authentication + admin role
router.use(requireAuth, requireAdmin);

// ── Platform Overview Analytics ───────────────────────────────────────
router.get("/analytics", adminController.getPlatformAnalytics);

// ── Abuse Reports ──────────────────────────────────────────────────────
router.get("/reports", adminController.listReports);
router.get("/reports/:id", adminController.getReport);
router.get("/reports/:id/detail", moderationController.getReportDetail);
router.get("/reports/:id/history", moderationController.getReportHistory);
router.post("/reports/:id/warn", moderationController.sendWarning);
router.post("/reports/:id/deactivate", moderationController.deactivateAndNotify);
router.post("/reports/:id/ban", moderationController.banAccountFromReport);
router.patch("/reports/:id", adminController.reviewReport);

// ── Moderation Actions ─────────────────────────────────────────────────
router.patch("/moderation/:actionId/resolve", moderationController.resolveAction);

// ── URLs ───────────────────────────────────────────────────────────────
router.get("/urls", adminController.listAllUrls);
router.patch("/urls/:id/deactivate", adminController.deactivateUrl);

// ── Users ──────────────────────────────────────────────────────────────
router.get("/users", adminController.listAllUsers);
router.get("/users/:id", adminController.getUserDetail);
router.patch("/users/:id/deactivate", adminController.deactivateUser);
router.patch("/users/:id/ban", adminController.banUser);
router.patch("/users/:id/unban", adminController.unbanUser);

// ── Customer Activity ──────────────────────────────────────────────────────
router.get("/activity/overview", activityController.getOverview);
router.get("/activity/trend", activityController.getTrend);
router.get("/activity/breakdown", activityController.getBreakdown);
router.get("/activity/recent", activityController.getRecent);
router.get("/activity/explorer", activityController.getExplorer);
router.get("/users/:id/activity", activityController.getUserActivity);

// ── Background Job Dead-Letter Queue (DLQ) ────────────────────────────
router.get("/jobs/dlq", adminController.listDeadLetterJobs);
router.post("/jobs/dlq/:id/replay", adminController.replayDeadLetterJob);

module.exports = router;

