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

async function sendToRoleSubscribers(subCol, dedupCol, payload, dedupKey) {
  if (!ensureVapid()) return;
  const dedupRef = db.collection(dedupCol).doc(dedupKey);
  const already = await dedupRef.get();
  if (already.exists) return;
  await dedupRef.set({ createdAt: FieldValue.serverTimestamp(), kind: payload.kind || "ALERT" });
  const snap = await db.collection(subCol).where("active", "==", true).get();
  if (snap.empty) { console.log("PUSH_NO_SUBS", subCol, dedupKey); return; }
  const bodyStr = JSON.stringify(payload);
  const tasks = [];
  snap.forEach((docSnap) => {
    const sub = (docSnap.data() || {}).subscription;
    if (!sub || !sub.endpoint) return;
    tasks.push(webpush.sendNotification(sub, bodyStr).catch(async (err) => {
      const code = Number(err && err.statusCode);
      if (code === 410 || code === 404) await docSnap.ref.set({ active: false, deactivatedAt: FieldValue.serverTimestamp() }, { merge: true });
    }));
  });
  await Promise.all(tasks);
  console.log("PUSH_DONE", subCol, dedupKey);
}
async function sendToHousekeepingSubscribers(payload, dedupKey) { return sendToRoleSubscribers("hk_push_subscriptions", "hk_push_dedup", payload, dedupKey); }
async function _unusedOldHk(payload, dedupKey) {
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
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  if (!after) return;
  const hkAfter = String(after.hk || "").trim();
  const hkBefore = String((before && before.hk) || "").trim();
  const notesAfter = Array.isArray(after.hkNotes) ? after.hkNotes : [];
  const notesBefore = before && Array.isArray(before.hkNotes) ? before.hkNotes : [];
  console.log("REQ_EVENT", event.params.reqId, { hkBefore, hkAfter, lenBefore: notesBefore.length, lenAfter: notesAfter.length });
  if (!hkAfter && notesAfter.length === 0) return;
  if (hkAfter === hkBefore && JSON.stringify(notesAfter) === JSON.stringify(notesBefore)) return;
  const last = notesAfter.length ? notesAfter[notesAfter.length - 1] : null;
  const lastTxt = last && typeof last === "object" ? String(last.text || last.note || last.message || last.content || last.title || "").trim() : String(last || "").trim();
  const bodyText = lastTxt || hkAfter || "Yeni HK talebi eklendi.";
  const room = String(after.roomNumber || event.params.reqId || "-");
  const stamp = after.updatedAt && after.updatedAt._seconds ? after.updatedAt._seconds : Date.now();
  const key = ("req_" + room + "_" + stamp).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToHousekeepingSubscribers({ title: "Yeni HK Talebi · Oda " + room, body: bodyText, kind: "HK TALEP", room, module: "TALEPLER", tag: key }, key);
});

exports.onRoomRequestTechPush = onDocumentWritten("room_requests/{reqId}", async (event) => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  if (!after) return;
  const techAfter = String(after.teknik || "").trim();
  const techBefore = String((before && before.teknik) || "").trim();
  const notesAfter = Array.isArray(after.teknikNotes) ? after.teknikNotes : [];
  const notesBefore = before && Array.isArray(before.teknikNotes) ? before.teknikNotes : [];
  if (!techAfter && notesAfter.length === 0) return;
  if (techAfter === techBefore && JSON.stringify(notesAfter) === JSON.stringify(notesBefore)) return;
  const last = notesAfter.length ? notesAfter[notesAfter.length - 1] : null;
  const lastTxt = last && typeof last === "object" ? String(last.text || last.note || last.message || last.content || last.title || "").trim() : String(last || "").trim();
  const bodyText = lastTxt || techAfter || "Yeni teknik servis talebi eklendi.";
  const room = String(after.roomNumber || event.params.reqId || "-");
  const stamp = after.updatedAt && after.updatedAt._seconds ? after.updatedAt._seconds : Date.now();
  const key = ("tech_" + room + "_" + stamp).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToRoleSubscribers("tech_push_subscriptions", "tech_push_dedup", { title: "Yeni Teknik Talep · Oda " + room, body: bodyText, kind: "TEKNIK TALEP", room, module: "TEKNIK_SERVIS", tag: key }, key);
});
