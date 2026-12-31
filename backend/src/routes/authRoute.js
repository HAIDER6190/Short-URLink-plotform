const express = require("express");
const { createRateLimiter } = require("../middleware/rateLimiter");
const authController = require("../controllers/authController");

const router = express.Router();

const authLimiter = createRateLimiter({
    name: "auth",
    windowMs: 15 * 60 * 1000,
    limit: parseInt(
        process.env.NODE_ENV === "test" ? "1000" : "10",
        10
    ),
    standardHeaders: "draft-7",
    message: {
        success: false,
        message: "Too many authentication attempts. Try again later.",
    },
});

router.post("/register", authLimiter, authController.register);
router.post("/login", authLimiter, authController.login);
router.post("/verification-status", authLimiter, authController.checkVerificationStatus);

module.exports = router;
