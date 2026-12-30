/* Web Push & Notification click handler for EduMind AI PWA.
 * Loaded by Workbox via `importScripts: ['/push-sw.js']` in vite.config.js.
 */

function normalizeSameOriginUrl(raw) {
  if (!raw || typeof raw !== "string") return "/";
  var trimmed = raw.trim();
  if (!trimmed || trimmed.charAt(0) !== "/" || trimmed.indexOf("//") === 0 || /^https?:/i.test(trimmed)) {
    return "/";
  }
  return trimmed;
}

self.addEventListener("push", function (event) {
  var data = {};
  if (event.data) {
    try {
      data = event.data.json() || {};
    } catch (_err) {
      data = { body: event.data.text() };
    }
  }

  var title = typeof data.title === "string" && data.title.trim() ? data.title.trim() : "EduMind AI";
  var body = typeof data.body === "string" ? data.body : "";
  var url = normalizeSameOriginUrl(data.url || data.link);
  var tag = typeof data.tag === "string" && data.tag.trim() ? data.tag.trim() : "edumind-notification";

  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: "/icon-192.png",
      badge: "/notification-icon-96.png",
      tag: tag,
      renotify: false,
      data: { url: url },
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var targetPath = normalizeSameOriginUrl(event.notification.data && event.notification.data.url);
  var targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        try {
          if (new URL(client.url).origin === self.location.origin && "focus" in client) {
            return client.focus().then(function (focused) {
              if (focused && "navigate" in focused) {
                return focused.navigate(targetUrl).catch(function () { return focused; });
              }
              return focused;
            });
          }
        } catch (_err) {
          /* ignore malformed client url */
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
