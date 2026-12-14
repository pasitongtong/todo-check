/* Push handler imported into the generated service worker (workbox importScripts) */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "할일 체크", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "할일 체크";
  const scope = self.registration.scope;
  const options = {
    body: data.body || "",
    icon: scope + "logo192.png",
    badge: scope + "pwa/badge.png",
    tag: data.tag || "todo",
    renotify: true,
    requireInteraction: true,
    vibrate: [300, 150, 300, 150, 600],
    data: { url: data.url || scope },
  };
  const tag = options.tag;
  const jobs = [
    self.registration
      .getNotifications({ tag })
      .catch(() => [])
      .then((existing) =>
        // the app already showed this alarm: update it quietly instead of ringing again
        self.registration.showNotification(
          title,
          existing.length ? { ...options, renotify: false, silent: true } : options,
        ),
      ),
  ];
  if (typeof data.count === "number" && "setAppBadge" in self.navigator) {
    jobs.push(
      data.count > 0
        ? self.navigator.setAppBadge(data.count).catch(() => {})
        : self.navigator.clearAppBadge().catch(() => {}),
    );
  }
  event.waitUntil(Promise.all(jobs));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.registration.scope) && "focus" in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
