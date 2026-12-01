const CACHE_NAME = "decamondo-pwa-v5";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "DeCamondo HK Uyarisi",
    body: "Yeni Check-In / Check-Out veya HK talebi olustu.",
    tag: "decamondo-hk-alert",
    module: "HOUSEKEEPING"
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      const nested = parsed && parsed.notification ? parsed.notification : {};
      const dataObj = parsed && parsed.data ? parsed.data : {};
      payload = {
        title: parsed.title || nested.title || dataObj.title || payload.title,
        body: parsed.body || nested.body || dataObj.body || payload.body,
        tag: parsed.tag || dataObj.tag || ("hk-" + Date.now()),
        module: parsed.module || dataObj.module || (String(parsed.body || nested.body || "").toLowerCase().includes("talep") ? "TALEPLER" : "HOUSEKEEPING")
      };
    } catch {
      const txt = event.data.text();
      if (txt) payload.body = txt;
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: payload.tag,
      renotify: true,
      vibrate: [220, 90, 220, 90, 340],
      data: { module: payload.module }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetModule = (event.notification && event.notification.data && event.notification.data.module) || "HOUSEKEEPING";
  const targetUrl = "/?module=" + encodeURIComponent(targetModule);
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.postMessage({ type: "HK_OPEN_MODULE", module: targetModule });
          if ("navigate" in client && !client.url.includes("module=" + encodeURIComponent(targetModule))) {
            return client.navigate(targetUrl).then((c) => (c || client).focus());
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
