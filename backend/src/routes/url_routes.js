const express = require("express");
const rateLimit = require("express-rate-limit");

const {
    createUrl,
    checkAlias,
    listUrls,
    moveUrlToFolder,
    getUrlDetails,
    deactivateUrl,
    getUrlStats,
    getQrCode,
    recordQrDownload,
} = require("../controllers/url_controller");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

const createUrlLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: process.env.NODE_ENV === "test" ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many URL creation requests. Please try again later.",
    },
});

const checkAliasLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many alias-check requests. Please slow down.",
    },
});

// Advisory alias availability check — must come BEFORE /:code routes
router.get("/check-alias", requireAuth, checkAliasLimiter, checkAlias);

router.post("/", requireAuth, createUrlLimiter, createUrl);
router.get("/", requireAuth, listUrls);
router.get("/:code", requireAuth, getUrlDetails);
router.patch("/:code/folder", requireAuth, moveUrlToFolder);
router.delete("/:code", requireAuth, deactivateUrl);
router.get("/:code/stats", requireAuth, getUrlStats);
router.get("/:code/qr", requireAuth, getQrCode);
router.post("/:code/qr/download", requireAuth, recordQrDownload);

module.exports = router;
