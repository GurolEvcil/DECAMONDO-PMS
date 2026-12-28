import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNotificationPoolPayload,
  isUnreadForDept,
} from "../notificationPoolService";
import { shouldTriggerCrossDeptSound } from "../../utils/triDeptOps";

test("1. HK Mobil → Temiz Yap: RECEPTION ve TECHNICIAN hedeflenir; Resepsiyon okuduğunda Teknik'te okunmamış kalır", () => {
  const item = buildNotificationPoolPayload({
    eventType: "ROOM_STATUS_CHANGED",
    roomNumber: "4105",
    actorRole: "SUBSCRIBER_HK",
    actorName: "Ayşe Y.",
    title: "Oda 4105 • Kirli → Temiz",
    body: "Ayşe Y. (Housekeeping) odayı temize aldı.",
  });

  assert.equal(item.sourceDept, "HOUSEKEEPING");
  assert.deepEqual(item.targetDepts, ["RECEPTION", "TECHNICIAN"]);
  assert.equal(isUnreadForDept(item, "RECEPTION"), true);
  assert.equal(isUnreadForDept(item, "TECHNICIAN"), true);

  // Resepsiyon okundu işaretler
  item.readByDepts.RECEPTION = { readAt: "2026-12-28T11:00:00Z", readByName: "Gürol" };
  assert.equal(isUnreadForDept(item, "RECEPTION"), false);
  assert.equal(isUnreadForDept(item, "TECHNICIAN"), true);
});

test("2. Teknik Servis → Arıza Kapat + Temizlik Talebi: RECEPTION ve HOUSEKEEPING hedeflenir", () => {
  const item = buildNotificationPoolPayload({
    eventType: "TICKET_STATUS_CHANGED",
    roomNumber: "4201",
    actorRole: "SUBSCRIBER_TECH",
    actorName: "Mehmet U.",
    title: "Oda 4201 • Arıza Giderildi & HK'ya Devredildi",
    body: "Silikon yapıldı, havalandırma gerekiyor.",
  });
  assert.equal(item.sourceDept, "TECHNICIAN");
  assert.deepEqual(item.targetDepts, ["RECEPTION", "HOUSEKEEPING"]);
});

test("3. Resepsiyon → Check-In / Oda Değişimi / OOO: HOUSEKEEPING ve TECHNICIAN hedeflenir", () => {
  const item = buildNotificationPoolPayload({
    eventType: "ROOM_OCCUPANCY_CHANGED",
    roomNumber: "4101",
    actorRole: "ADMIN_GM",
    actorName: "Gürol E.",
    title: "Oda 4101 • Check-In",
    body: "Misafir giriş yaptı.",
  });
  assert.equal(item.sourceDept, "RECEPTION");
  assert.deepEqual(item.targetDepts, ["HOUSEKEEPING", "TECHNICIAN"]);
});

test("4. Talep içi mesaj / fotoğraf: diğer 2 departmana iletilir", () => {
  const item = buildNotificationPoolPayload({
    eventType: "TICKET_MESSAGE_ADDED",
    roomNumber: "4302",
    actorRole: "HOUSEKEEPING",
    actorName: "Fatma K.",
    title: "Oda 4302 • Yeni Fotoğraf Kanıtı",
    body: "Banyo temizliği tamamlandı.",
    metadata: { photoUrl: "https://example.com/photo.jpg" },
  });
  assert.deepEqual(item.targetDepts, ["RECEPTION", "TECHNICIAN"]);
  assert.equal(item.metadata?.photoUrl, "https://example.com/photo.jpg");
});

test("5. dedupKey ve ses fırtınası koruması: oturum sonrası aynı olay yalnızca 1 kez ses çalar", () => {
  const played = new Set<string>();
  const first = shouldTriggerCrossDeptSound({
    viewerDept: "RECEPTION",
    targetDepts: ["RECEPTION", "TECHNICIAN"],
    createdAtMs: 5000,
    sessionStartedAtMs: 1000,
    dedupKey: "np_dedup_1",
    playedKeys: played,
  });
  assert.equal(first, true);
  played.add("np_dedup_1");
  const second = shouldTriggerCrossDeptSound({
    viewerDept: "RECEPTION",
    targetDepts: ["RECEPTION", "TECHNICIAN"],
    createdAtMs: 5000,
    sessionStartedAtMs: 1000,
    dedupKey: "np_dedup_1",
    playedKeys: played,
  });
  assert.equal(second, false);
});
