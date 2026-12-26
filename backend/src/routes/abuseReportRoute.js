const express = require("express");
const rateLimit = require("express-rate-limit");
const abuseReportController = require("../controllers/abuseReportController");

const router = express.Router();

// Rate limit for abuse report submissions to prevent spam
const abuseReportLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: parseInt(
        process.env.ABUSE_REPORT_RATE_LIMIT ||
        (process.env.NODE_ENV === "test" ? "1000" : "10"),
        10
    ),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many abuse report submissions. Please try again later.",
    },
});

router.post("/", abuseReportLimiter, abuseReportController.submitReport);

module.exports = router;
