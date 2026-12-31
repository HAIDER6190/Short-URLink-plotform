const urlService = require("../services/url_services");
const QRCode = require("qrcode");
const { logActivity, ACTIONS } = require("../services/activityService");
const { resolveCountryFromRequest } = require("../utils/resolveCountry");

// ── In-memory QR code cache (max 500 entries, LRU eviction) ────────────
const QR_CACHE_MAX = 500;
const qrCache = new Map();

// In-memory debounce for QR generation activity logging (15 min window per user:shortCode)
const qrGenerationDebounce = new Map();
const QR_DEBOUNCE_WINDOW_MS = 15 * 60 * 1000;

function shouldLogQrGeneration(userId, shortCode) {
    const key = `${userId}:${shortCode}`;
    const now = Date.now();
    const last = qrGenerationDebounce.get(key);
    if (last && now - last < QR_DEBOUNCE_WINDOW_MS) {
        return false;
    }
    if (qrGenerationDebounce.size > 2000) {
        for (const [k, ts] of qrGenerationDebounce.entries()) {
            if (now - ts >= QR_DEBOUNCE_WINDOW_MS) qrGenerationDebounce.delete(k);
        }
    }
    qrGenerationDebounce.set(key, now);
    return true;
}

function getCachedQr(key) {
    if (!qrCache.has(key)) return null;
    // Move to end (most recently used)
    const value = qrCache.get(key);
    qrCache.delete(key);
    qrCache.set(key, value);
    return value;
}

function setCachedQr(key, value) {
    if (qrCache.size >= QR_CACHE_MAX) {
        // Delete the oldest entry (first key in Map)
        const oldest = qrCache.keys().next().value;
        qrCache.delete(oldest);
    }
    qrCache.set(key, value);
}


function getBaseUrl(req) {
    return (
        process.env.APP_BASE_URL ||
        `${req.protocol}://${req.get("host")}`
    ).replace(/\/+$/, "");
}

function formatUrlItem(u, baseUrl) {
    const deactivationReason = !u.is_active ? u.deactivation_reason || null : null;
    return {
        id: u.id,
        shortCode: u.short_code,
        originalUrl: u.original_url,
        shortUrl: `${baseUrl}/${u.short_code}`,
        createdAt: u.created_at,
        expiresAt: u.expires_at,
        isActive: u.is_active,
        isCustomAlias: Boolean(u.is_custom_alias),
        folderId: u.folder_id ? String(u.folder_id) : null,
        folderName: u.folder_name || null,
        totalClicks: Number(u.total_clicks || 0),
        deactivatedByAdmin: Boolean(!u.is_active && deactivationReason),
        deactivationReason,
        deactivatedAt: deactivationReason ? u.deactivated_at || null : null,
    };
}

async function createUrl(req, res, next) {
    try {
        const { originalUrl, expiresAt, customAlias, folderId } = req.body;

        const url = await urlService.createShortUrl({
            userId: req.user.id,
            originalUrl,
            expiresAt,
            customAlias: customAlias || null,
            folderId: folderId ?? null,
        });

        const baseUrl = getBaseUrl(req);

        // Log customer activity (fire-and-forget)
        logActivity({
            actorUserId: req.user.id,
            actorType: "customer",
            action: ACTIONS.LINK_CREATED,
            entityType: "url",
            entityId: url.id,
            entityRef: url.short_code,
        });

        return res.status(201).json({
            success: true,
            message: "Short URL created successfully.",
            data: formatUrlItem(url, baseUrl),
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Advisory alias availability check.
 * GET /api/urls/check-alias?alias=xxx
 *
 * Returns 200 with { available: true/false } or 400 if the alias format is invalid.
 * This is NOT the final authority — the DB UNIQUE constraint is.
 */
async function checkAlias(req, res, next) {
    try {
        const result = await urlService.checkAliasAvailability(req.query.alias || "");
        return res.status(200).json({ success: true, data: result });
    } catch (error) {
        next(error);
    }
}

async function listUrls(req, res, next) {
    try {
        const { folderId, search, status, sort, page, limit } = req.query;
        const result = await urlService.listUserUrls(req.user.id, {
            folderId,
            search,
            status,
            sort,
            page,
            limit,
        });
        const baseUrl = getBaseUrl(req);

        return res.status(200).json({
            success: true,
            data: result.rows.map((u) => formatUrlItem(u, baseUrl)),
            meta: {
                summary: result.summary,
                pagination: result.pagination,
            },
        });
    } catch (error) {
        next(error);
    }
}

async function moveUrlToFolder(req, res, next) {
    try {
        const updated = await urlService.assignUrlFolder(
            req.params.code,
            req.user.id,
            req.body?.folderId ?? null
        );
        const baseUrl = getBaseUrl(req);

        return res.status(200).json({
            success: true,
            message: updated.folder_name
                ? `Moved link to ${updated.folder_name}.`
                : "Moved link to Uncategorized.",
            data: formatUrlItem(updated, baseUrl),
        });
    } catch (error) {
        next(error);
    }
}

async function getUrlDetails(req, res, next) {
    try {
        const url = await urlService.getUrlByCodeForUser(req.params.code, req.user.id);
        const deactivationReason = !url.is_active ? url.deactivation_reason || null : null;

        return res.status(200).json({
            success: true,
            data: {
                id: url.id,
                shortCode: url.short_code,
                originalUrl: url.original_url,
                createdAt: url.created_at,
                expiresAt: url.expires_at,
                isActive: url.is_active,
                folderId: url.folder_id ? String(url.folder_id) : null,
                folderName: url.folder_name || null,
                isExpired:
                    url.expires_at !== null &&
                    new Date(url.expires_at) <= new Date(),
                deactivatedByAdmin: Boolean(!url.is_active && deactivationReason),
                deactivationReason,
                deactivatedAt: deactivationReason ? url.deactivated_at || null : null,
            },
        });
    } catch (error) {
        next(error);
    }
}

async function deactivateUrl(req, res, next) {
    try {
        const url = await urlService.deactivateShortUrlForUser(req.params.code, req.user.id);

        // Log customer activity (fire-and-forget)
        logActivity({
            actorUserId: req.user.id,
            actorType: "customer",
            action: ACTIONS.LINK_DEACTIVATED,
            entityType: "url",
            entityId: url.id,
            entityRef: url.short_code,
        });

        return res.status(200).json({
            success: true,
            message: "Short URL deactivated successfully.",
            data: {
                shortCode: url.short_code,
                isActive: url.is_active,
            },
        });
    } catch (error) {
        next(error);
    }
}

async function redirectUrl(req, res, next) {
    try {
        const url = await urlService.resolveShortUrl(req.params.code);

        // Detect access channel: QR scan (?via=qr) vs direct link click
        const accessMethod = req.query.via === "qr" ? "qr" : "direct";

        // Classify visitor country in memory at the Express boundary; IP is never persisted.
        const country = resolveCountryFromRequest(req);

        // Fire-and-forget: record the click without blocking the redirect.
        // A slow or failing INSERT must not delay the visitor.
        urlService.recordClick({
            urlId: url.id,
            referrer: req.get("referer"),
            userAgent: req.get("user-agent"),
            accessMethod,
            country,
        }).catch((err) => {
            console.error("Click recording failed:", err.message);
        });

        return res.redirect(302, url.original_url);
    } catch (error) {
        next(error);
    }
}

async function getUrlStats(req, res, next) {
    try {
        const stats = await urlService.getUrlStats(req.params.code, req.user.id);

        return res.status(200).json({
            success: true,
            data: stats,
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Preview a short URL without redirecting.
 * Accessed via /:code+ (short code ending with "+").
 * Shows the destination URL so the user can decide before clicking.
 */
async function previewUrl(req, res, next) {
    try {
        // Strip the trailing "+" to get the real short code
        const code = req.params.code.slice(0, -1);
        const url = await urlService.getUrlByCode(code);

        const isExpired =
            url.expires_at !== null &&
            new Date(url.expires_at) <= new Date();

        return res.status(200).json({
            success: true,
            data: {
                shortCode: url.short_code,
                originalUrl: url.original_url,
                createdAt: url.created_at,
                isActive: url.is_active,
                isExpired,
                message: isExpired
                    ? "This link has expired."
                    : !url.is_active
                      ? "This link has been deactivated."
                      : "This link will redirect you to the URL shown above.",
            },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * Generate a QR code image for a short URL.
 *
 * GET /api/urls/:code/qr
 * Query params:
 *   format = "png" (default) | "svg"
 *   size   = 200–1000 (default 300, PNG only)
 *
 * Results are cached in-memory (LRU, max 500 entries).
 */
async function getQrCode(req, res, next) {
    try {
        // Verify ownership — only the link owner can generate a QR
        const url = await urlService.getUrlByCodeForUser(req.params.code, req.user.id);
        const baseUrl = getBaseUrl(req);
        // Include ?via=qr so visits originating from QR scans are tracked accurately
        const shortUrl = `${baseUrl}/${url.short_code}?via=qr`;

        const format = req.query.format === "svg" ? "svg" : "png";
        const size = Math.min(Math.max(parseInt(req.query.size) || 300, 200), 1000);
        const cacheKey = `${url.short_code}:qr-v2:${format}:${size}`;

        // Check cache first
        const cached = getCachedQr(cacheKey);
        if (cached) {
            res.type(cached.contentType);
            return res.send(cached.data);
        }

        // Log QR generation on first render (debounced per user:link to avoid duplicate events on resize/re-render)
        if (shouldLogQrGeneration(req.user.id, url.short_code)) {
            logActivity({
                actorUserId: req.user.id,
                actorType: "customer",
                action: ACTIONS.QR_GENERATED,
                entityType: "qr",
                entityId: url.id,
                entityRef: url.short_code,
                metadata: { format },
            });
        }

        if (format === "svg") {
            const svg = await QRCode.toString(shortUrl, { type: "svg" });
            setCachedQr(cacheKey, { data: svg, contentType: "image/svg+xml" });
            res.type("image/svg+xml");
            return res.send(svg);
        }

        const buffer = await QRCode.toBuffer(shortUrl, {
            type: "png",
            width: size,
            margin: 2,
            color: { dark: "#000000", light: "#ffffff" },
        });

        setCachedQr(cacheKey, { data: buffer, contentType: "image/png" });
        res.type("image/png");
        return res.send(buffer);
    } catch (error) {
        next(error);
    }
}

/**
 * Record an explicit QR code download activity.
 * POST /api/urls/:code/qr/download
 */
async function recordQrDownload(req, res, next) {
    try {
        const url = await urlService.getUrlByCodeForUser(req.params.code, req.user.id);
        const format = req.body?.format === "svg" ? "svg" : "png";

        logActivity({
            actorUserId: req.user.id,
            actorType: "customer",
            action: ACTIONS.QR_DOWNLOADED,
            entityType: "qr",
            entityId: url.id,
            entityRef: url.short_code,
            metadata: { format },
        });

        return res.status(200).json({
            success: true,
            message: "QR code download recorded successfully.",
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createUrl,
    checkAlias,
    listUrls,
    moveUrlToFolder,
    getUrlDetails,
    redirectUrl,
    previewUrl,
    deactivateUrl,
    getUrlStats,
    getQrCode,
    recordQrDownload,
};
