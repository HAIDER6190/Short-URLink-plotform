// Service Worker for ShortLink Push Notifications
// This file MUST live in /public so it is served from the site root.

self.addEventListener("push", (event) => {
    let data = { title: "ShortLink", body: "You have a new notification." };

    try {
        if (event.data) {
            data = event.data.json();
        }
    } catch {
        // fallback to defaults
    }

    const options = {
        body: data.body || "You have a new notification.",
        icon: "/favicon.ico",
        badge: "/favicon.ico",
        data: { url: data.url || "/dashboard" },
        vibrate: [200, 100, 200],
        tag: "shortlink-notification",
        renotify: true,
    };

    event.waitUntil(self.registration.showNotification(data.title || "ShortLink", options));
});

// When user clicks the notification, open/focus the app
self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const targetUrl = event.notification.data?.url || "/dashboard";

    event.waitUntil(
        clients
            .matchAll({ type: "window", includeUncontrolled: true })
            .then((windowClients) => {
                // If the app is already open, focus it and navigate
                for (const client of windowClients) {
                    if (client.url.includes(self.location.origin)) {
                        client.focus();
                        client.navigate(targetUrl);
                        return;
                    }
                }
                // Otherwise open a new window
                return clients.openWindow(targetUrl);
            })
    );
});
