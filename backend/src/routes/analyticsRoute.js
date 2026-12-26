const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const analyticsController = require("../controllers/analyticsController");

const router = express.Router();

router.get("/overview", requireAuth, analyticsController.getOverview);
router.get("/clicks", requireAuth, analyticsController.getDailyClicks);
router.get("/trends", requireAuth, analyticsController.getPerformanceTrends);
router.get("/peak-activity", requireAuth, analyticsController.getPeakClickActivity);
router.get("/top-links", requireAuth, analyticsController.getTopLinks);
router.get("/sources", requireAuth, analyticsController.getTrafficSources);
router.get("/devices", requireAuth, analyticsController.getDeviceAnalytics);
router.get("/countries", requireAuth, analyticsController.getCountryAnalytics);
router.get("/links/:shortCode", requireAuth, analyticsController.getLinkAnalytics);

module.exports = router;
