const webpush = require("web-push");
const PushSubscription = require("../models/pushSubscription");
const { enqueueJob } = require("../queue/queueAdapter");

// Configure VAPID details once on load
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "mailto:admin@shortlink.local";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

/**
 * Check whether push notifications are configured.
 */
function isConfigured() {
    return !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
}

/**
 * Deliver a push notification to all subscriptions for a given user immediately.
 * Automatically removes expired / invalid subscriptions (404 / 410).
 * Transient delivery failures (5xx / network errors) rethrow when all fail so
 * the retry worker can re-attempt delivery safely.
 *
 * @param {number} userId
 * @param {{ title: string, body: string, url?: string }} payload
 */
async function deliverToUserNow(userId, { title, body, url }) {
    if (!isConfigured()) return { skipped: true };

    const subscriptions = await PushSubscription.findByUserId(userId);
    if (subscriptions.length === 0) return { sent: 0, failed: 0, total: 0 };

    const data = JSON.stringify({ title, body, url: url || "/dashboard" });

    let transientErrors = 0;
    let firstTransientError = null;
    let sent = 0;
    let failed = 0;

    await Promise.allSettled(
        subscriptions.map((sub) =>
            webpush
                .sendNotification(
                    {
                        endpoint: sub.endpoint,
                        keys: { p256dh: sub.p256dh, auth: sub.auth },
                    },
                    data
                )
                .then(() => {
                    sent += 1;
                })
                .catch(async (err) => {
                    failed += 1;
                    // 404 or 410 means subscription expired — clean up without retrying
                    if (err.statusCode === 404 || err.statusCode === 410) {
                        await PushSubscription.removeById(sub.id);
                        return;
                    }
                    transientErrors += 1;
                    if (!firstTransientError) firstTransientError = err;
                })
        )
    );

    if (transientErrors > 0 && sent === 0 && firstTransientError) {
        throw firstTransientError;
    }

    return { sent, failed, total: subscriptions.length };
}

/**
 * Enqueue a push notification job for reliable background delivery + retries.
 */
async function sendToUser(userId, { title, body, url }) {
    if (!isConfigured() || !userId) return null;

    return enqueueJob(
        "send_push_notification",
        { userId, title, body, url: url || "/dashboard" },
        { maxAttempts: 4 }
    );
}

module.exports = {
    isConfigured,
    sendToUser,
    deliverToUserNow,
    getPublicKey: () => VAPID_PUBLIC_KEY,
};
