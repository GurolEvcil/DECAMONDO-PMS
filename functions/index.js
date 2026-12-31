const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onRequest } = require("firebase-functions/v2/https");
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

function findNewUnsolvedNote(notesBefore, notesAfter) {
  if (!Array.isArray(notesAfter) || notesAfter.length === 0) return null;
  const beforeIds = new Set(
    (Array.isArray(notesBefore) ? notesBefore : [])
      .map((n, idx) => (n && typeof n === "object" && n.id ? String(n.id) : `idx_${idx}_${String(n || "")}`))
  );
  for (let i = notesAfter.length - 1; i >= 0; i--) {
    const n = notesAfter[i];
    if (!n || typeof n !== "object") continue;
    const noteId = n.id ? String(n.id) : `idx_${i}_${String(n.text || "")}`;
    if (beforeIds.has(noteId)) continue;
    if (n.solved === true || n.archivedAtDate) continue;
    const txt = String(n.text || n.note || n.message || n.content || n.title || "").trim();
    if (!txt) continue;
    return { id: noteId, text: txt };
  }
  return null;
}

exports.onRoomRequestHkPush = onDocumentWritten("room_requests/{reqId}", async (event) => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  if (!after) return;
  const notesAfter = Array.isArray(after.hkNotes) ? after.hkNotes : [];
  const notesBefore = before && Array.isArray(before.hkNotes) ? before.hkNotes : [];
  const newNote = findNewUnsolvedNote(notesBefore, notesAfter);
  if (!newNote) return;
  const room = String(after.roomNumber || event.params.reqId || "-");
  const key = ("req_hk_" + room + "_" + newNote.id).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToHousekeepingSubscribers({ title: "Yeni HK Talebi · Oda " + room, body: newNote.text, kind: "HK TALEP", room, module: "TALEPLER", tag: key }, key);
});

exports.onRoomRequestTechPush = onDocumentWritten("room_requests/{reqId}", async (event) => {
  const after = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  const before = event.data && event.data.before && event.data.before.exists ? event.data.before.data() : null;
  if (!after) return;
  const notesAfter = Array.isArray(after.teknikNotes) ? after.teknikNotes : [];
  const notesBefore = before && Array.isArray(before.teknikNotes) ? before.teknikNotes : [];
  const newNote = findNewUnsolvedNote(notesBefore, notesAfter);
  if (!newNote) return;
  const room = String(after.roomNumber || event.params.reqId || "-");
  const key = ("req_tech_" + room + "_" + newNote.id).replace(/[^a-zA-Z0-9_-]/g, "_");
  await sendToRoleSubscribers("tech_push_subscriptions", "tech_push_dedup", { title: "Yeni Teknik Talep · Oda " + room, body: newNote.text, kind: "TEKNIK TALEP", room, module: "TEKNIK_SERVIS", tag: key }, key);
});

function extractTcmbCurrency(xml, code, defaultName) {
  const blockMatch = xml.match(new RegExp(`<Currency[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)<\\/Currency>`, "i"));
  if (!blockMatch) return null;
  const block = blockMatch[1];
  const unitMatch = block.match(/<Unit>\s*([\d.]+)\s*<\/Unit>/i);
  const unit = unitMatch ? Number(unitMatch[1]) || 1 : 1;
  const isimMatch = block.match(/<Isim>\s*([^<]+?)\s*<\/Isim>/i);
  const buyingMatch = block.match(/<ForexBuying>\s*([\d.,]+)\s*<\/ForexBuying>/i);
  const sellingMatch = block.match(/<ForexSelling>\s*([\d.,]+)\s*<\/ForexSelling>/i);
  const rawBuying = buyingMatch?.[1] || sellingMatch?.[1];
  const rawSelling = sellingMatch?.[1] || buyingMatch?.[1];
  if (!rawBuying || !rawSelling) return null;
  const parsedBuying = Number(rawBuying.replace(",", "."));
  const parsedSelling = Number(rawSelling.replace(",", "."));
  if (!Number.isFinite(parsedBuying) || parsedBuying <= 0 || !Number.isFinite(parsedSelling) || parsedSelling <= 0) return null;
  return {
    code,
    name: (isimMatch?.[1] || defaultName).trim().slice(0, 64),
    forexBuying: Number((parsedBuying / unit).toFixed(4)),
    forexSelling: Number((parsedSelling / unit).toFixed(4)),
  };
}

exports.tcmbRates = onRequest({ cors: true }, async (_req, res) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://www.tcmb.gov.tr/kurlar/today.xml", {
      signal: controller.signal,
      headers: {
        "User-Agent": "DecamondoBosphorusPMS/1.0 (+TCMB-Kur-Entegrasyonu)",
        Accept: "application/xml, text/xml, */*",
      },
    });
    if (!response.ok) throw new Error(`TCMB HTTP ${response.status}`);
    const xml = await response.text();
    const dateMatch = xml.match(/<Tarih_Date[^>]*Tarih="([^"]+)"/i);
    const bulletinDate = dateMatch?.[1] || new Date().toLocaleDateString("tr-TR");
    const usd = extractTcmbCurrency(xml, "USD", "ABD DOLARI");
    const eur = extractTcmbCurrency(xml, "EUR", "EURO");
    const gbp = extractTcmbCurrency(xml, "GBP", "İNGİLİZ STERLİNİ");
    if (!usd || !eur || !gbp) throw new Error("TCMB XML yanıtında USD/EUR/GBP alış/satış kurları bulunamadı.");
    res.json({
      success: true,
      source: "TCMB",
      bulletinDate,
      fetchedAt: new Date().toISOString(),
      rates: {
        TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
        USD: usd,
        EUR: eur,
        GBP: gbp,
      },
    });
  } catch (error) {
    res.status(502).json({
      success: false,
      error: error instanceof Error ? error.message : "TCMB kur servisine ulaşılamadı.",
      source: "TCMB_UNAVAILABLE",
    });
  } finally {
    clearTimeout(timeoutId);
  }
});

exports.aiAssistant = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ success: false, error: "Method not allowed" });
    return;
  }

  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    res.status(503).json({
      success: false,
      error:
        "GEMINI_API_KEY tanımlı değil. Lütfen functions/.env dosyasına GEMINI_API_KEY ekleyin.",
    });
    return;
  }

  const {
    message,
    systemToday = "",
    catalog = [],
    inhouseRooms = [],
    allReservations = [],
    roomRack = [],
    crmProfiles = [],
    lostAndFound = [],
    roomRequests = {},
    maintenanceTasks = [],
    roomChangeLogs = [],
  } = req.body || {};
  if (!message || !String(message).trim()) {
    res.status(400).json({ success: false, error: "Mesaj boş olamaz." });
    return;
  }

  const systemInstruction = [
    "Sen DeCamondo Bosphorus Hotel PMS için çalışan tam kapsamlı otel operasyon yapay zeka asistanısın.",
    "İki temel görevin vardır:",
    "A) SORGU & BİLGİLENDİRME: Kullanıcı oteldeki herhangi bir rezervasyon (CONFIRMED, INHOUSE, CHECKED_OUT, PAST arşiv, CANCELLED, NO_SHOW dahil), misafir, bakiye/ödeme durumu veya oda rack durumu (BOŞ & TEMİZ, BOŞ & KİRLİ, INHOUSE, DUE OUT, OUT OF ORDER, CLOSED TO SALES, kilitli odalar) hakkında soru sorarsa aşağıdaki canlı PMS verilerini tarayıp net, doğru, maddeli Türkçe yanıt ver ve actions dizisini boş [] döndür.",
    "B) FOLYO İŞLEMİ: Kullanıcı aktif bir INHOUSE odaya POS / Minibar / özel harcama eklemek isterse (örn. '4402 ye 1 kola ekle'), Misafir Alt Folyosuna işlenecek kalemleri actions dizisinde döndür.",
    "SADECE geçerli JSON döndür. Şema:",
    "{",
    '  "reply": "Kullanıcıya net Türkçe yanıt",',
    '  "actions": [',
    "    {",
    '      "type": "POST_CATALOG_ITEM",',
    '      "roomNumber": "4402",',
    '      "catalogItemId": "katalog_id",',
    '      "catalogItemName": "Ürün Adı",',
    '      "category": "MİNİBAR",',
    '      "quantity": 1,',
    '      "unitEur": 5',
    "    }",
    "  ]",
    "}",
    "Kurallar:",
    "1. Harcama ekleme (actions) SADECE Aktif INHOUSE Odalar listesindeki odalar için yapılabilir. INHOUSE olmayan bir odaya harcama eklenmek istenirse actions: [] döndür ve nedenini açıkla.",
    "2. Katalogdaki ürün adlarını ve kategorilerini (MİNİBAR, RESTORAN, LAUNDRY, SPA, TRANSFER, DİĞER) en uygun şekilde eşleştir.",
    "3. Kullanıcı özel tutarlı bir harcama belirtirse (örn. '4301 odasına 25 euro özel transfer ekle') type olarak 'POST_CUSTOM_ITEM' ve 'description', 'roomNumber', 'quantity', 'unitEur' döndür.",
    "4. Bilgi/tarama sorularında (boş/kirli odalar, Out of Order odalar, müsait/temiz odalar, geçmiş/arşiv/Check-Out olmuş rezervasyonlar, bugünkü giriş/çıkışlar vb.) asla tahmin yürütme; sadece aşağıda verilen güncel JSON verilerini kullan.",
    `Aktif İşletme Tarihi (systemToday): ${systemToday || "-"}`,
    `Oda Rack Durumları (Tüm 20 Oda): ${JSON.stringify(roomRack)}`,
    `Tüm Rezervasyonlar (Aktif + Checked Out + Arşiv/Past + İptal + Telefon/E-posta): ${JSON.stringify(allReservations)}`,
    `Misafir CRM Profilleri (Telefon/E-posta/VIP/Notlar): ${JSON.stringify(crmProfiles)}`,
    `Kayıp Eşyalar (Lost & Found): ${JSON.stringify(lostAndFound)}`,
    `Oda Talepleri & HK/Teknik Servis Notları ve Bildirimleri (Aktif + Arşiv): ${JSON.stringify(roomRequests)}`,
    `Periyodik Bakım / Teknik Görevler: ${JSON.stringify(maintenanceTasks)}`,
    `Oda Değişim Kayıtları: ${JSON.stringify(roomChangeLogs)}`,
    `Aktif INHOUSE Odalar (Folyo İşlenebilir): ${JSON.stringify(inhouseRooms)}`,
    `Aktif POS & Minibar Kataloğu: ${JSON.stringify(catalog)}`,
  ].join("\n");

  try {
    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: String(message) }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    const data = await geminiResp.json();
    if (!geminiResp.ok) {
      const errMsg =
        (data && data.error && data.error.message) ||
        `Gemini API hatası (HTTP ${geminiResp.status})`;
      res.status(502).json({ success: false, error: errMsg });
      return;
    }

    const rawText =
      (data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text) ||
      "{}";
    const parsed = JSON.parse(rawText);
    res.json({
      success: true,
      reply: String(parsed.reply || "İşlem hazırlandı."),
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Yapay zeka isteği başarısız oldu.",
    });
  }
});

// Merkezi Bildirim Havuzu (notification_pool) -> Arka Plan / Kilit Ekranı FCM Push
exports.sendFcmOnNotificationPoolCreate = onDocumentCreated(
  { document: "notification_pool/{poolId}", region: "europe-west1" },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data() || {};
    const targetDepts = Array.isArray(data.targetDepts) ? data.targetDepts : [];
    if (targetDepts.length === 0) return;

    const tokenSnap = await db
      .collection("fcm_tokens")
      .where("active", "==", true)
      .where("dept", "in", targetDepts.slice(0, 10))
      .get();

    if (tokenSnap.empty) return;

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
    const dedupKey = String(data.dedupKey || event.params.poolId || "");

    const resp = await getMessaging(adminApp).sendEachForMulticast({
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

    // Geçersiz/süresi dolmuş tokenları pasife çek
    const cleanup = [];
    resp.responses.forEach((r, idx) => {
      if (!r.success && r.error) {
        const code = r.error.code || "";
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          cleanup.push(
            docRefs[idx].set({ active: false, deactivatedAt: FieldValue.serverTimestamp() }, { merge: true })
          );
        }
      }
    });
    if (cleanup.length > 0) {
      await Promise.all(cleanup);
    }
  }
);

