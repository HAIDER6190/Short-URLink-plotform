/**
 * Classify a raw User-Agent string into broad device, browser, and OS
 * categories without storing the raw value.
 *
 * Returns { deviceType, browser, os } where every field is a short,
 * non-identifying label such as "Mobile", "Chrome", or "Windows".
 *
 * Design decisions:
 * - No external dependencies — only simple substring / regex checks on
 *   well-known UA tokens.  This keeps the supply chain minimal and is
 *   perfectly adequate for broad-category analytics.
 * - Order of checks matters: tablets must be detected before generic
 *   mobile tokens, and some browsers (Edge, Opera) must be checked
 *   before Chrome because they also contain "Chrome" in their UA.
 * - Any unrecognized, missing, or malformed input safely returns
 *   "Unknown" for all fields.
 */

function parseDeviceType(ua) {
    // Tablets — check before mobile because many tablet UAs also
    // contain "Mobile" or mobile-like tokens.
    if (/iPad|tablet/i.test(ua)) return "Tablet";
    if (/Android/i.test(ua) && !/Mobile/i.test(ua)) return "Tablet";

    // Mobile
    if (/Mobile|iPhone|iPod|Android.*Mobile|webOS|BlackBerry|Opera Mini|IEMobile/i.test(ua)) {
        return "Mobile";
    }

    // Desktop — anything with a recognizable desktop OS token.
    if (/Windows NT|Macintosh|Mac OS X|Linux|CrOS/i.test(ua)) {
        return "Desktop";
    }

    // Bot / crawler patterns that look like neither mobile nor desktop.
    if (/bot|crawl|spider|slurp/i.test(ua)) return "Unknown";

    return "Unknown";
}

function parseBrowser(ua) {
    // Order matters: Edge and Opera include "Chrome" in their UA strings,
    // so they must be checked first.
    if (/Edg(e|A|iOS)?\/\d/i.test(ua)) return "Edge";
    if (/OPR\/|Opera/i.test(ua)) return "Opera";
    if (/SamsungBrowser/i.test(ua)) return "Samsung Browser";
    if (/Firefox|FxiOS/i.test(ua)) return "Firefox";
    if (/CriOS/i.test(ua)) return "Chrome";          // Chrome on iOS
    if (/Chrome\/\d/i.test(ua) && !/Chromium/i.test(ua)) return "Chrome";
    if (/Safari\/\d/i.test(ua) && /AppleWebKit/i.test(ua) && !/Chrome/i.test(ua)) {
        return "Safari";
    }
    if (/MSIE|Trident/i.test(ua)) return "IE";

    return "Unknown";
}

function parseOS(ua) {
    if (/Windows NT/i.test(ua)) return "Windows";
    if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
    if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
    if (/Android/i.test(ua)) return "Android";
    if (/CrOS/i.test(ua)) return "ChromeOS";
    if (/Linux/i.test(ua)) return "Linux";

    return "Unknown";
}

/**
 * @param {string|null|undefined} rawUserAgent
 * @returns {{ deviceType: string, browser: string, os: string }}
 */
function parseUserAgent(rawUserAgent) {
    if (!rawUserAgent || typeof rawUserAgent !== "string" || !rawUserAgent.trim()) {
        return { deviceType: "Unknown", browser: "Unknown", os: "Unknown" };
    }

    const ua = rawUserAgent.trim();

    return {
        deviceType: parseDeviceType(ua),
        browser: parseBrowser(ua),
        os: parseOS(ua),
    };
}

module.exports = parseUserAgent;
