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
    Promise.all([
      self.registration.getNotifications({ tag }).catch(() => []),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).catch(() => []),
    ]).then(([existing, windows]) => {
      // the app is open in front (it rings by itself) or already showed this alarm:
      // show it quietly instead of ringing a second time
      const appInFront = windows.some((w) => w.focused && w.visibilityState === "visible");
      const quiet = existing.length > 0 || appInFront;
      // silent notifications must not have a vibration pattern (showNotification would throw)
      const { vibrate: _vibrate, ...quietBase } = options;
      return self.registration.showNotification(
        title,
        quiet ? { ...quietBase, renotify: false, silent: true, requireInteraction: false } : options,
      );
    }),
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
