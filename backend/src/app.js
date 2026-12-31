require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");

const { createRateLimiter } = require("./middleware/rateLimiter");
const { pingRedis } = require("./config/redis");

const { redirectUrl, previewUrl } = require("./controllers/url_controller");
const { createV1Router } = require("./routes/v1");

const errorMiddleware = require("./middleware/error_middle");
const notFoundMiddleware = require("./middleware/notfound");

const app = express();

// Trust the first proxy hop so req.ip, rate limiters, and


if (process.env.TRUST_PROXY) {
    const value = Number(process.env.TRUST_PROXY);
    app.set("trust proxy", Number.isNaN(value) ? process.env.TRUST_PROXY : value);
}

// Security headers — include strict Referrer-Policy.
app.use(
    helmet({
        referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    })
);

// CORS — restrict to configured frontend origin(s).
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
    : ["http://localhost:3000"];

app.use(
    cors({
        origin: ALLOWED_ORIGINS,
        credentials: true,
        exposedHeaders: ["Idempotency-Replayed", "X-API-Version"],
    })
);

app.use(express.json({ limit: "10kb" }));

app.get("/health", async (req, res) => {
    const redis = await pingRedis();
    res.status(200).json({
        status: "ok",
        service: "ShortLink API",
        redis,
    });
});

// Rate limit analytics — expensive aggregate queries.
const analyticsLimit = parseInt(
    process.env.RATE_LIMIT_ANALYTICS || (process.env.NODE_ENV === "test" ? "1000" : "120"),
    10
);
const analyticsLimiter = createRateLimiter({
    name: "analytics",
    windowMs: 1 * 60 * 1000,
    limit: analyticsLimit,
    standardHeaders: true,
    message: {
        error: "Too many analytics requests. Please try again shortly.",
    },
});

const v1Router = createV1Router({ analyticsLimiter });
app.use("/api/v1", v1Router);
// Backward-compatible alias so legacy /api/* callers continue working unchanged
app.use("/api", v1Router);

// Rate limit public redirects — prevents click-bombing.
const redirectLimit = parseInt(
    process.env.RATE_LIMIT_REDIRECT || (process.env.NODE_ENV === "test" ? "1000" : "300"),
    10
);
const redirectLimiter = createRateLimiter({
    name: "redirect",
    windowMs: 1 * 60 * 1000,
    limit: redirectLimit,
    standardHeaders: true,
    message: {
        error: "Too many requests. Please try again shortly.",
    },
});

// Keep this after the API routes.
// Preview route: /:code+ (short code ending with "+") shows link info without redirecting.
app.get("/:code", redirectLimiter, (req, res, next) => {
    if (req.params.code.endsWith("+")) {
        return previewUrl(req, res, next);
    }
    return redirectUrl(req, res, next);
});

app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
