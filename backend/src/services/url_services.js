
const crypto = require("crypto");
const Url = require("../models/url");
const folderService = require("./folderService");
const validateUrl = require("../utils/validateUrl");
const parseUserAgent = require("../utils/parseUserAgent");
const { validateCustomAlias } = require("../utils/validateAlias");
const {
    getCachedUrl,
    setCachedUrl,
    invalidateCachedUrl,
} = require("../utils/urlCache");
const { withDistributedLock } = require("../utils/distributedLock");
const { enqueueJob } = require("../queue/queueAdapter");

const MAX_RETRIES = 5;
const ALLOWED_STATUS_FILTERS = new Set([
    "all",
    "active",
    "expired",
    "inactive",
    "deactivated",
    "flagged",
]);
const ALLOWED_SORT_OPTIONS = new Set([
    "newest",
    "oldest",
    "most_clicks",
    "least_clicks",
    "short_code",
]);

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function generateShortCode() {
    return crypto.randomBytes(9).toString("base64url").slice(0, 8);
}

function validateExpiration(expiresAt) {
    if (expiresAt === undefined || expiresAt === null || expiresAt === "") {
        return null;
    }

    const expirationDate = new Date(expiresAt);

    if (Number.isNaN(expirationDate.getTime())) {
        throw createError("Invalid expiration date", 400);
    }

    if (expirationDate <= new Date()) {
        throw createError("Expiration date must be in the future", 400);
    }

    return expirationDate;
}

// Create a short URL owned by the authenticated user.
// If customAlias is provided it will be validated and used as the short code.
// Otherwise a random 8-character code is generated with collision retry.
async function createShortUrl({
    userId,
    originalUrl,
    expiresAt = null,
    customAlias = null,
    folderId = null,
}) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const validatedUrl = validateUrl(originalUrl);
    const validatedExpiration = validateExpiration(expiresAt);
    const folder = await folderService.resolveOwnedFolder(userId, folderId);
    const resolvedFolderId = folder ? folder.id : null;

    // ── Custom alias path ──────────────────────────────────────────────────
    if (customAlias && customAlias.trim() !== "") {
        // validateCustomAlias normalises (lowercase, trim) and throws 400 on
        // any validation failure.
        const shortCode = validateCustomAlias(customAlias);

        return withDistributedLock(
            `alias:${shortCode}`,
            5000,
            async () => {
                try {
                    const created = await Url.create({
                        userId,
                        shortCode,
                        originalUrl: validatedUrl,
                        expiresAt: validatedExpiration,
                        isCustomAlias: true,
                        folderId: resolvedFolderId,
                    });
                    return { ...created, folder_name: folder ? folder.name : null };
                } catch (error) {
                    // 23505 = unique_violation — the alias is already taken.
                    if (
                        error.code === "23505" &&
                        error.constraint === "urls_short_code_key"
                    ) {
                        throw createError(
                            "This alias is already taken. Please choose a different one.",
                            409
                        );
                    }
                    throw error;
                }
            },
            {
                conflictMessage:
                    "This alias is already being claimed. Please choose a different one.",
                conflictStatusCode: 409,
            }
        );
    }

    // ── Random alias path (existing behaviour, unchanged) ─────────────────
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const shortCode = generateShortCode();

        try {
            const created = await Url.create({
                userId,
                shortCode,
                originalUrl: validatedUrl,
                expiresAt: validatedExpiration,
                isCustomAlias: false,
                folderId: resolvedFolderId,
            });
            return { ...created, folder_name: folder ? folder.name : null };
        } catch (error) {
            // Retry only when the short code collides with an existing code.
            if (
                error.code === "23505" &&
                error.constraint === "urls_short_code_key"
            ) {
                continue;
            }

            throw error;
        }
    }

    throw createError(
        "Could not generate a unique short code. Please try again.",
        503
    );
}

// Check whether an alias is available without reserving it.
// This is an advisory UX endpoint only — the DB constraint is the final authority.
async function checkAliasAvailability(alias) {
    // Validate format/reserved first (throws 400 on failure)
    const normalised = validateCustomAlias(alias);

    // Look up in the database
    const existing = await Url.findByCode(normalised);
    return {
        alias: normalised,
        available: !existing,
    };
}

// Public lookup: used for redirects and other internal operations.
async function getUrlByCode(shortCode) {
    const url = await Url.findByCode(shortCode);

    if (!url) {
        throw createError("Short URL not found", 404);
    }

    return url;
}

// Lookup restricted to the authenticated owner.
async function getUrlByCodeForUser(shortCode, userId) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const url = await Url.findByCodeForUser(shortCode, userId);

    if (!url) {
        throw createError("Short URL not found", 404);
    }

    return url;
}

// Resolve a public short URL before redirecting (cache-aside via Redis when available).
async function resolveShortUrl(shortCode) {
    const cached = await getCachedUrl(shortCode);
    if (cached) {
        if (!cached.is_active) {
            throw createError("This short URL has been deactivated", 410);
        }

        if (cached.expires_at && new Date(cached.expires_at) <= new Date()) {
            await invalidateCachedUrl(shortCode);
            throw createError("This short URL has expired", 410);
        }

        return cached;
    }

    const url = await getUrlByCode(shortCode);

    if (!url.is_active) {
        throw createError("This short URL has been deactivated", 410);
    }

    if (url.expires_at && new Date(url.expires_at) <= new Date()) {
        throw createError("This short URL has expired", 410);
    }

    setCachedUrl(url).catch(() => {});

    return url;
}

// List URLs belonging to the authenticated user with optional folder,
// search, status filtering, and pagination.
async function listUserUrls(userId, queryOptions = {}) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const rawFolderId = queryOptions.folderId;
    let folderFilter = "all";

    if (rawFolderId === "uncategorized") {
        folderFilter = "uncategorized";
    } else if (rawFolderId !== undefined && rawFolderId !== null && rawFolderId !== "" && rawFolderId !== "all") {
        const folder = await folderService.resolveOwnedFolder(userId, rawFolderId);
        folderFilter = folder.id;
    }

    const rawStatus = typeof queryOptions.status === "string"
        ? queryOptions.status.trim().toLowerCase()
        : "all";
    const status = rawStatus === "" ? "all" : rawStatus;
    if (!ALLOWED_STATUS_FILTERS.has(status)) {
        throw createError("Invalid status filter.", 400);
    }

    const rawSort = typeof queryOptions.sort === "string"
        ? queryOptions.sort.trim().toLowerCase()
        : "newest";
    const sort = rawSort === "" ? "newest" : rawSort;
    if (!ALLOWED_SORT_OPTIONS.has(sort)) {
        throw createError("Invalid sort option.", 400);
    }

    const hasPagination =
        queryOptions.page !== undefined || queryOptions.limit !== undefined;
    const page = Math.max(parseInt(queryOptions.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(queryOptions.limit, 10) || 20, 1), 100);

    return Url.findAllByUser(userId, {
        folderId: folderFilter,
        search: typeof queryOptions.search === "string" ? queryOptions.search : "",
        status,
        sort,
        page,
        limit,
        paginate: hasPagination,
    });
}

// Assign or move an owned URL to another folder (or Uncategorized when null).
async function assignUrlFolder(shortCode, userId, rawFolderId) {
    const existing = await getUrlByCodeForUser(shortCode, userId);
    const folder = await folderService.resolveOwnedFolder(userId, rawFolderId);

    const updated = await Url.updateFolderForUser({
        shortCode: existing.short_code,
        userId,
        folderId: folder ? folder.id : null,
    });

    if (!updated) {
        throw createError("Short URL not found", 404);
    }

    return {
        ...updated,
        folder_name: folder ? folder.name : null,
    };
}

// Deactivate only a URL owned by the authenticated user.
async function deactivateShortUrlForUser(shortCode, userId) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const url = await Url.deactivateByCodeForUser(shortCode, userId);

    if (!url) {
        throw createError("Short URL not found", 404);
    }

    await invalidateCachedUrl(url.short_code);

    return url;
}

// Persist classified click directly to PostgreSQL (used by background job handler & fallback).
async function recordClickNow({
    urlId,
    referrer,
    userAgent = null,
    deviceType,
    browser,
    os,
    accessMethod = "direct",
    country = "Unknown",
}) {
    const classified =
        deviceType && browser && os ? { deviceType, browser, os } : parseUserAgent(userAgent);

    return Url.recordClick({
        urlId,
        referrer,
        deviceType: classified.deviceType,
        browser: classified.browser,
        os: classified.os,
        accessMethod,
        country,
    });
}

// Classify at boundary and enqueue durable background click recording job (retried on transient DB error).
// Raw user-agent and IP are never persisted in background_jobs or url_clicks.
async function recordClick({
    urlId,
    referrer,
    userAgent,
    accessMethod = "direct",
    country = "Unknown",
}) {
    const { deviceType, browser, os } = parseUserAgent(userAgent);
    const payload = {
        urlId,
        referrer: referrer || null,
        deviceType,
        browser,
        os,
        accessMethod,
        country,
    };

    try {
        return await enqueueJob("record_click", payload, { maxAttempts: 4 });
    } catch {
        // Fallback direct write if queue table enqueue fails transiently
        return recordClickNow(payload);
    }
}

// Private analytics: only the owner can retrieve these statistics.
async function getUrlStats(shortCode, userId) {
    const url = await getUrlByCodeForUser(shortCode, userId);
    const stats = await Url.getClickStats(url.id);

    return {
        shortCode: url.short_code,
        originalUrl: url.original_url,
        createdAt: url.created_at,
        expiresAt: url.expires_at,
        isActive: url.is_active,
        totalClicks: Number(stats.total_clicks),
        clicksLast24Hours: Number(stats.clicks_last_24_hours),
    };
}

module.exports = {
    createShortUrl,
    checkAliasAvailability,
    getUrlByCode,
    getUrlByCodeForUser,
    resolveShortUrl,
    listUserUrls,
    assignUrlFolder,
    deactivateShortUrlForUser,
    recordClickNow,
    recordClick,
    getUrlStats,
};

