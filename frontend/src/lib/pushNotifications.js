/**
 * Push notification helpers for the browser.
 * Handles service worker registration, permission prompts, and subscription management.
 */

const RAW_API_URL = (
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");
const API_BASE = RAW_API_URL.endsWith("/api/v1")
    ? RAW_API_URL
    : RAW_API_URL.endsWith("/api")
      ? `${RAW_API_URL}/v1`
      : `${RAW_API_URL}/api/v1`;

/**
 * Check if the browser supports push notifications.
 */
export function isPushSupported() {
    return (
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
    );
}

/**
 * Get the current push permission state.
 * @returns {"granted" | "denied" | "default" | "unsupported"}
 */
export function getPushPermission() {
    if (!isPushSupported()) return "unsupported";
    return Notification.permission;
}

/**
 * Fetch the VAPID public key from the backend.
 */
async function fetchVapidKey(token) {
    const res = await fetch(`${API_BASE}/notifications/push/vapid-key`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.publicKey || null;
}

/**
 * Convert a URL-safe base64 VAPID key to a Uint8Array.
 */
function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

/**
 * Register the service worker and subscribe to push notifications.
 * Returns true if successfully subscribed.
 *
 * @param {string} token - Firebase auth token for API calls
 */
export async function subscribeToPush(token) {
    if (!isPushSupported()) return false;

    // 1. Request notification permission
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return false;

    // 2. Register service worker
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    // 3. Fetch VAPID key
    const vapidKey = await fetchVapidKey(token);
    if (!vapidKey) return false;

    // 4. Subscribe to push
    const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });

    // 5. Send subscription to backend
    const res = await fetch(`${API_BASE}/notifications/push/subscribe`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(subscription.toJSON()),
    });

    return res.ok;
}

/**
 * Unsubscribe from push notifications.
 *
 * @param {string} token - Firebase auth token for API calls
 */
export async function unsubscribeFromPush(token) {
    if (!isPushSupported()) return false;

    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false;

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return false;

    // Unsubscribe locally
    await subscription.unsubscribe();

    // Remove from backend
    await fetch(`${API_BASE}/notifications/push/unsubscribe`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
    });

    return true;
}

/**
 * Check if the user currently has an active push subscription.
 */
export async function isSubscribedToPush() {
    if (!isPushSupported()) return false;

    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false;

    const subscription = await registration.pushManager.getSubscription();
    return !!subscription;
}
