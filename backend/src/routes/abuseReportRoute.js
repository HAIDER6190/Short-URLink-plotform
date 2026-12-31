const express = require("express");
const { createRateLimiter } = require("../middleware/rateLimiter");
const abuseReportController = require("../controllers/abuseReportController");

const router = express.Router();

// Rate limit for abuse report submissions to prevent spam
const abuseReportLimiter = createRateLimiter({
    name: "abuse-report",
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: parseInt(
        process.env.ABUSE_REPORT_RATE_LIMIT ||
        (process.env.NODE_ENV === "test" ? "1000" : "10"),
        10
    ),
    standardHeaders: true,
    message: {
        error: "Too many abuse report submissions. Please try again later.",
    },
});

router.post("/", abuseReportLimiter, abuseReportController.submitReport);

module.exports = router;
