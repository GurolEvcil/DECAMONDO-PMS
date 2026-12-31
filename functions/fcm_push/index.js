const functions = require("@google-cloud/functions-framework");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const messaging = admin.messaging();

functions.cloudEvent("sendFcmOnNotificationPoolCreate", async (cloudEvent) => {
  const subject = String(cloudEvent.subject || "");
  // subject format: "documents/notification_pool/{poolId}"
  const docPath = subject.startsWith("documents/") ? subject.slice("documents/".length) : "";
  if (!docPath || !docPath.startsWith("notification_pool/")) {
    console.log("[FCM] Ignored subject:", subject);
    return;
  }

  const snap = await db.doc(docPath).get();
  if (!snap.exists) return;
  const data = snap.data() || {};
  const targetDepts = Array.isArray(data.targetDepts) ? data.targetDepts : [];
  if (targetDepts.length === 0) return;

  const tokenSnap = await db
    .collection("fcm_tokens")
    .where("active", "==", true)
    .where("dept", "in", targetDepts.slice(0, 10))
    .get();

  if (tokenSnap.empty) {
    console.log("[FCM] No active tokens for targetDepts:", targetDepts);
    return;
  }

  const tokens = [];
  const docRefs = [];
  tokenSnap.forEach((d) => {
    const t = String((d.data() || {}).token || "").trim();
    if (t) {
      tokens.push(t);
      docRefs.push(d.ref);
    }
  });
  if (tokens.length === 0) return;

  const title = String(data.title || "DECAMONDO-PMS Bildirimi");
  const body = String(data.body || "Yeni departman bildirimi geldi.");
  const dedupKey = String(data.dedupKey || snap.id || "");

  const resp = await messaging.sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: {
      title,
      body,
      dedupKey,
      roomNumber: String(data.roomNumber || ""),
      eventType: String(data.eventType || ""),
      url: "/",
    },
    android: {
      priority: "high",
      notification: {
        sound: "default",
        channelId: "decamondo_alerts",
      },
    },
    webpush: {
      headers: {
        Urgency: "high",
        TTL: "300",
      },
      notification: {
        title,
        body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        renotify: true,
        silent: false,
        requireInteraction: true,
        vibrate: [250, 100, 250, 100, 300],
      },
    },
  });

  console.log("[FCM] Sent:", resp.successCount, "Failed:", resp.failureCount);

  const cleanup = [];
  resp.responses.forEach((r, idx) => {
    if (!r.success && r.error) {
      const code = r.error.code || "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-registration-token"
      ) {
        cleanup.push(
          docRefs[idx].set(
            { active: false, deactivatedAt: admin.firestore.FieldValue.serverTimestamp() },
            { merge: true }
          )
        );
      }
    }
  });
  if (cleanup.length > 0) {
    await Promise.all(cleanup);
  }
});
