const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const adminMod = require("firebase-admin");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const webpush = require("web-push");

const adminApp = adminMod.apps && adminMod.apps.length ? adminMod.apps[0] : adminMod.initializeApp();
const db = getFirestore(adminApp);

let vapidConfigured = false;
function ensureVapid() {
  if (vapidConfigured) return true;
  const pub = String(process.env.WEB_PUSH_VAPID_PUBLIC_KEY || "").trim();
  const priv = String(process.env.WEB_PUSH_VAPID_PRIVATE_KEY || "").trim();
  const contact = String(process.env.WEB_PUSH_CONTACT || "mailto:ops@decamondo.com").trim();
  if (!pub || !priv) { console.log("HK_PUSH_NO_VAPID"); return false; }
  webpush.setVapidDetails(contact, pub, priv);
  vapidConfigured = true;
  return true;
}

async function sendToHousekeepingSubscribers(payload, dedupKey) {
  if (!ensureVapid()) return;
  const dedupRef = db.collection("hk_push_dedup").doc(dedupKey);
  const already = await dedupRef.get();
  if (already.exists) { console.log("HK_PUSH_DEDUP_SKIP", dedupKey); return; }
  await dedupRef.set({ createdAt: FieldValue.serverTimestamp(), kind: payload.kind || "HK" });
  const snap = await db.collection("hk_push_subscriptions").where("active", "==", true).get();
  if (snap.empty) { console.log("HK_PUSH_NO_SUBS", dedupKey); return; }
  const bodyStr = JSON.stringify(payload);
  const tasks = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data() || {};
    const sub = data.subscription;
    if (!sub || !sub.endpoint) return;
    const p = webpush.sendNotification(sub, bodyStr).catch(async (err) => {
      const code = Number(err && err.statusCode); console.error("HK_PUSH_SEND_ERR", docSnap.id, code, err && err.message);
      if (code === 410 || code === 404) {
        await docSnap.ref.set({ active: false, deactivatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
    });
    tasks.push(p);
  });
  await Promise.all(tasks); console.log("HK_PUSH_DONE", dedupKey);
}

exports.onReservationHkPush = onDocumentWritten("reservations/{resId}", async (event) => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  if (!after) return;
  const stAfter = String(after.lifecycle || after.status || "").toUpperCase();
  const stBefore = String((before && (before.lifecycle || before.status)) || "").toUpperCase();
  const isCheckIn = stAfter.includes("CHECK_IN") || stAfter.includes("CHECKED_IN") || stAfter === "INHOUSE";
  const isCheckOut = stAfter.includes("CHECK_OUT") || stAfter.includes("CHECKED_OUT");
  if (!isCheckIn && !isCheckOut) { console.log("RES_SKIP", event.params.resId, { stBefore, stAfter, keys: Object.keys(after) }); return; }
  if (stAfter === stBefore) { console.log("RES_SAME", event.params.resId, stAfter); return; }
  const room = String(after.roomNumber || after.room || after.assignedRoom || "-");
  const guest = String(after.guestName || after.guestFullName || after.fullName || after.name || "Misafir");
  const kind = isCheckOut ? "CHECK-OUT" : "CHECK-IN";
  const title = isCheckOut ? ("Yeni Check-Out · Oda " + room) : ("Yeni Check-In · Oda " + room);
  const body = isCheckOut ? (guest + " cikis yapti. Oda temizlik/kontrol sirasinda.") : (guest + " giris yapti. Oda kontrolunu inceleyin.");
  const key = ("res_" + event.params.resId + "_" + stAfter).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToHousekeepingSubscribers({ title, body, kind, room, module: "HOUSEKEEPING", tag: key }, key);
});

exports.onRoomRequestHkPush = onDocumentWritten("room_requests/{reqId}", async (event) => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  if (!after) return;
  const dep = String(after.department || after.dept || after.targetDepartment || after.category || "").toLowerCase();
  const txt = String(after.note || after.title || after.description || after.request || after.text || after.message || "").trim();
  const isHk = dep.includes("hk") || dep.includes("housekeeping") || dep.includes("kat") || /\bhk\b|havlu|carsaf|çarşaf|temizlik|oda/i.test(txt);
  if (!isHk || !txt) { console.log("REQ_SKIP", event.params.reqId, { dep, txt, data: after }); return; }
  const room = String(after.roomNumber || after.room || "-");
  const key = ("req_" + event.params.reqId + "_" + txt.slice(0, 24)).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToHousekeepingSubscribers({ title: "Yeni HK Talebi · Oda " + room, body: txt, kind: "HK TALEP", room, module: "TALEPLER", tag: key }, key);
});
