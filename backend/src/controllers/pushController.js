const PushSubscription = require("../models/pushSubscription");
const pushNotifier = require("../utils/pushNotifier");

// ── Get public VAPID key ───────────────────────────────────────────────

async function getVapidPublicKey(req, res) {
    const publicKey = pushNotifier.getPublicKey();

    if (!publicKey) {
        return res.status(503).json({
            error: "Push notifications are not configured on this server.",
        });
    }

    return res.status(200).json({
        success: true,
        data: { publicKey },
    });
}

// ── Subscribe ──────────────────────────────────────────────────────────

async function subscribe(req, res, next) {
    try {
        const { endpoint, keys } = req.body;

        if (!endpoint || !keys?.p256dh || !keys?.auth) {
            return res.status(400).json({
                error: "Invalid push subscription. Required: endpoint, keys.p256dh, keys.auth",
            });
        }

        const subscription = await PushSubscription.upsert({
            userId: req.user.id,
            endpoint,
            p256dh: keys.p256dh,
            auth: keys.auth,
        });

        return res.status(201).json({
            success: true,
            data: { id: subscription.id },
        });
    } catch (error) {
        next(error);
    }
}

// ── Unsubscribe ────────────────────────────────────────────────────────

async function unsubscribe(req, res, next) {
    try {
        const { endpoint } = req.body;

        if (!endpoint) {
            return res.status(400).json({ error: "Endpoint is required" });
        }

        const removed = await PushSubscription.removeByEndpoint(endpoint);

        return res.status(200).json({
            success: true,
            data: { removed },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { getVapidPublicKey, subscribe, unsubscribe };
