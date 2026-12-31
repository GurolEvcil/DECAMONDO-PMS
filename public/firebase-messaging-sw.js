/* eslint-disable no-undef */
importScripts("https://www.gstatic.com/firebasejs/11.0.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.0.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAPKvJmSONDaYWp1rIRZnDiGYE6VLykykg",
  authDomain: "stayflow-pms-9add4.firebaseapp.com",
  projectId: "stayflow-pms-9add4",
  storageBucket: "stayflow-pms-9add4.firebasestorage.app",
  messagingSenderId: "1066763054980",
  appId: "1:1066763054980:web:8038bfbac0484c15b637d1",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title =
    (payload && payload.notification && payload.notification.title) ||
    (payload && payload.data && payload.data.title) ||
    "DECAMONDO-PMS Bildirimi";
  const body =
    (payload && payload.notification && payload.notification.body) ||
    (payload && payload.data && payload.data.body) ||
    "Yeni departman bildirimi geldi.";
  const url = (payload && payload.data && payload.data.url) || "/";

  return self.registration.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: (payload && payload.data && payload.data.dedupKey) || `fcm-${Date.now()}`,
    renotify: true,
    silent: false,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 300],
    data: { url },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
