const geoipCountry = require("geoip-country");

const UNKNOWN_COUNTRY = "Unknown";
const INVALID_COUNTRY_CODES = new Set(["XX", "T1", "ZZ", "A1", "A2", "AP", "EU"]);

const PROXY_COUNTRY_HEADERS = [
    "cf-ipcountry",
    "x-vercel-ip-country",
    "cloudfront-viewer-country",
    "fly-client-country",
];

/**
 * Normalize a 2-letter ISO 3166-1 alpha-2 country code.
 * Rejects sentinel/anonymous codes like Cloudflare's "XX" or "T1".
 */
function normalizeCountryCode(rawCode) {
    if (typeof rawCode !== "string") return null;
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return null;
    if (INVALID_COUNTRY_CODES.has(code)) return null;
    return code;
}

/**
 * Normalize an IP address string (strip IPv4-mapped IPv6 prefix or IPv4 :port).
 */
function normalizeIp(rawIp) {
    if (typeof rawIp !== "string") return "";
    let ip = rawIp.split(",")[0].trim();
    if (!ip) return "";

    if (ip.toLowerCase().startsWith("::ffff:")) {
        ip = ip.slice(7);
    }

    // Handle bracketed IPv6 like "[::1]:1234"
    if (ip.startsWith("[") && ip.includes("]")) {
        ip = ip.slice(1, ip.indexOf("]"));
    } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(ip)) {
        // Strip IPv4 :port suffix
        ip = ip.slice(0, ip.lastIndexOf(":"));
    }

    return ip;
}

/**
 * Classify a visitor IP address into a 2-letter ISO country code using the
 * local in-memory geoip-country dataset. The IP is never persisted or returned.
 *
 * @param {string|null|undefined} rawIp
 * @returns {string} 2-letter ISO country code (e.g. "US") or "Unknown"
 */
function resolveCountryFromIp(rawIp) {
    const ip = normalizeIp(rawIp);
    if (!ip) return UNKNOWN_COUNTRY;

    try {
        const result = geoipCountry.lookup(ip);
        const code = normalizeCountryCode(result?.country);
        return code || UNKNOWN_COUNTRY;
    } catch {
        return UNKNOWN_COUNTRY;
    }
}

/**
 * Extract trusted CDN/reverse-proxy country headers when TRUST_PROXY is active.
 */
function resolveProxyCountryHeader(req) {
    if (!req || !process.env.TRUST_PROXY) return null;

    for (const headerName of PROXY_COUNTRY_HEADERS) {
        const headerVal =
            typeof req.get === "function"
                ? req.get(headerName)
                : req.headers?.[headerName];
        const code = normalizeCountryCode(
            Array.isArray(headerVal) ? headerVal[0] : headerVal
        );
        if (code) return code;
    }

    return null;
}

/**
 * Classify the request origin country at the Express boundary without storing IPs.
 *
 * Order:
 * 1. If TRUST_PROXY is enabled, prefer edge CDN country headers (cf-ipcountry, etc.).
 * 2. Fallback to offline in-memory GeoIP lookup from req.ip / socket address.
 * 3. Default to "Unknown" for localhost, private networks, or unmapped IPs.
 *
 * @param {import("express").Request|null|undefined} req
 * @returns {string}
 */
function resolveCountryFromRequest(req) {
    if (!req) return UNKNOWN_COUNTRY;

    const headerCountry = resolveProxyCountryHeader(req);
    if (headerCountry) return headerCountry;

    const rawIp = req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress;
    return resolveCountryFromIp(rawIp);
}

module.exports = {
    UNKNOWN_COUNTRY,
    normalizeCountryCode,
    normalizeIp,
    resolveCountryFromIp,
    resolveCountryFromRequest,
};
