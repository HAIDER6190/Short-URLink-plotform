/**
 * Validate and normalize a user-supplied URL.
 *
 * Rules:
 * - Must be a non-empty string.
 * - Must parse as a valid URL.
 * - Only HTTP and HTTPS protocols are allowed.
 * - Must include a hostname.
 * - Must NOT target localhost, private/reserved IPs, or link-local
 *   addresses (basic SSRF protection).
 *
 * Note: hostname-string checks cannot catch DNS rebinding attacks
 * (e.g., a public domain that resolves to 127.0.0.1).  For full
 * SSRF protection, outbound requests should also validate the
 * resolved IP at fetch time.
 */

// Matches IPv4 addresses inside well-known private/reserved ranges.
const PRIVATE_IPV4_RE = new RegExp(
    "^(" +
        "127\\.\\d+\\.\\d+\\.\\d+|" +          // 127.0.0.0/8  (loopback)
        "10\\.\\d+\\.\\d+\\.\\d+|" +            // 10.0.0.0/8   (private)
        "172\\.(1[6-9]|2\\d|3[01])\\.\\d+\\.\\d+|" + // 172.16.0.0/12 (private)
        "192\\.168\\.\\d+\\.\\d+|" +            // 192.168.0.0/16 (private)
        "169\\.254\\.\\d+\\.\\d+|" +            // 169.254.0.0/16 (link-local / metadata)
        "0\\.0\\.0\\.0" +                       // unspecified
    ")$"
);

const BLOCKED_HOSTNAMES = new Set([
    "localhost",
    "[::1]",
    "[0:0:0:0:0:0:0:1]",
]);

function isBlockedHost(hostname) {
    const h = hostname.toLowerCase();

    if (BLOCKED_HOSTNAMES.has(h)) return true;
    if (PRIVATE_IPV4_RE.test(h)) return true;

    // Bare IPv6 loopback (without brackets — URL constructor strips them
    // from the hostname property on some runtimes).
    if (h === "::1" || h === "0:0:0:0:0:0:0:1") return true;

    return false;
}

function validateUrl(value) {
    if (typeof value !== "string" || !value.trim()) {
        const error = new Error("A valid URL is required.");
        error.statusCode = 400;
        throw error;
    }

    let parsedUrl;

    try {
        parsedUrl = new URL(value.trim());
    } catch {
        const error = new Error("Invalid URL format.");
        error.statusCode = 400;
        throw error;
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        const error = new Error("Only HTTP and HTTPS URLs are allowed.");
        error.statusCode = 400;
        throw error;
    }

    if (!parsedUrl.hostname) {
        const error = new Error("URL must include a hostname.");
        error.statusCode = 400;
        throw error;
    }

    if (isBlockedHost(parsedUrl.hostname)) {
        const error = new Error(
            "URLs pointing to localhost or private networks are not allowed."
        );
        error.statusCode = 400;
        throw error;
    }

    return parsedUrl.toString();
}

module.exports = validateUrl;
