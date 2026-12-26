const webpush = require("web-push");
const PushSubscription = require("../models/pushSubscription");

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
 * Send a push notification to all subscriptions for a given user.
 * Automatically removes expired / invalid subscriptions.
 *
 * @param {number} userId
 * @param {{ title: string, body: string, url?: string }} payload
 */
async function sendToUser(userId, { title, body, url }) {
    if (!isConfigured()) return;

    const subscriptions = await PushSubscription.findByUserId(userId);
    if (subscriptions.length === 0) return;

    const data = JSON.stringify({ title, body, url: url || "/dashboard" });

    const results = await Promise.allSettled(
        subscriptions.map((sub) =>
            webpush
                .sendNotification(
                    {
                        endpoint: sub.endpoint,
                        keys: { p256dh: sub.p256dh, auth: sub.auth },
                    },
                    data
                )
                .catch(async (err) => {
                    // 404 or 410 means subscription expired — clean up
                    if (err.statusCode === 404 || err.statusCode === 410) {
                        await PushSubscription.removeById(sub.id);
                    }
                    throw err;
                })
        )
    );

    const sent = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    return { sent, failed, total: subscriptions.length };
}

module.exports = { isConfigured, sendToUser, getPublicKey: () => VAPID_PUBLIC_KEY };
