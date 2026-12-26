require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");

const urlRoutes = require("./routes/url_routes");
const { redirectUrl, previewUrl } = require("./controllers/url_controller");

const errorMiddleware = require("./middleware/error_middle");
const notFoundMiddleware = require("./middleware/notfound");

const authRoutes = require("./routes/authRoute");
const userRoutes = require("./routes/userRoute");
const analyticsRoutes = require("./routes/analyticsRoute");
const abuseReportRoutes = require("./routes/abuseReportRoute");
const adminRoutes = require("./routes/adminRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const folderRoutes = require("./routes/folderRoutes");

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
    })
);

app.use(express.json({ limit: "10kb" }));

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        service: "ShortLink API",
    });
});

app.use("/api/urls", urlRoutes);
app.use("/api/folders", folderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/abuse/reports", abuseReportRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/notifications", notificationRoutes);

// Rate limit analytics — expensive aggregate queries.
const analyticsLimit = parseInt(
    process.env.RATE_LIMIT_ANALYTICS || (process.env.NODE_ENV === "test" ? "1000" : "120"),
    10
);
const analyticsLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    limit: analyticsLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: "Too many analytics requests. Please try again shortly.",
    },
});
app.use("/api/analytics", analyticsLimiter, analyticsRoutes);

// Rate limit public redirects — prevents click-bombing.
const redirectLimit = parseInt(
    process.env.RATE_LIMIT_REDIRECT || (process.env.NODE_ENV === "test" ? "1000" : "300"),
    10
);
const redirectLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    limit: redirectLimit,
    standardHeaders: true,
    legacyHeaders: false,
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
