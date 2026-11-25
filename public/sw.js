// Wardwise's service worker (Stage 10c-4): shows a parent's gate alert, and opens Wardwise when
// it is tapped. It stores nothing and changes no pages.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let alert = { title: "Wardwise", body: "You have a new alert.", url: "/home" };
  try {
    if (event.data) alert = { ...alert, ...event.data.json() };
  } catch {
    if (event.data) alert.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(alert.title, {
      body: alert.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: `wardwise-${Date.now()}`,
      data: { url: alert.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/home", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((open) => {
      const same = open.find((c) => c.url.startsWith(self.location.origin));
      if (same) return same.navigate(url).then((c) => (c || same).focus());
      return self.clients.openWindow(url);
    }),
  );
});
