const express = require("express");
const urlRoutes = require("../url_routes");
const authRoutes = require("../authRoute");
const userRoutes = require("../userRoute");
const analyticsRoutes = require("../analyticsRoute");
const abuseReportRoutes = require("../abuseReportRoute");
const adminRoutes = require("../adminRoutes");
const notificationRoutes = require("../notificationRoutes");
const folderRoutes = require("../folderRoutes");

/**
 * Create the canonical v1 API router.
 * Mounted at both /api/v1 (primary) and /api (backward-compatible alias).
 */
function createV1Router({ analyticsLimiter } = {}) {
    const router = express.Router();

    router.use((req, res, next) => {
        res.set("X-API-Version", "1");
        next();
    });

    router.use("/urls", urlRoutes);
    router.use("/folders", folderRoutes);
    router.use("/auth", authRoutes);
    router.use("/users", userRoutes);
    router.use("/abuse/reports", abuseReportRoutes);
    router.use("/admin", adminRoutes);
    router.use("/notifications", notificationRoutes);

    if (analyticsLimiter) {
        router.use("/analytics", analyticsLimiter, analyticsRoutes);
    } else {
        router.use("/analytics", analyticsRoutes);
    }

    return router;
}

module.exports = { createV1Router };
