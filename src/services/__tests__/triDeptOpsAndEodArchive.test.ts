import { normalizeDepartment } from "../../utils/departmentRole";
import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyTicketForEod,
  getOtherTwoDepartments,
  isRoomBlockedForSale,
  shouldTriggerCrossDeptSound,
} from "../../utils/triDeptOps";

test("3-yönlü bildirim hedefi: işlemi yapan departman hariç diğer 2 departman", () => {
  assert.deepEqual(getOtherTwoDepartments("HOUSEKEEPING"), ["RECEPTION", "TECHNICIAN"]);
  assert.deepEqual(getOtherTwoDepartments("TECHNICIAN"), ["RECEPTION", "HOUSEKEEPING"]);
  assert.deepEqual(getOtherTwoDepartments("RECEPTION"), ["HOUSEKEEPING", "TECHNICIAN"]);
});

test("4 atama kapısı blokajı: OOO, OOS ve CLOSED_TO_SALES engellenir, AVAILABLE serbest", () => {
  assert.equal(isRoomBlockedForSale("OUT_OF_ORDER"), true);
  assert.equal(isRoomBlockedForSale("OUT_OF_SERVICE"), true);
  assert.equal(isRoomBlockedForSale("CLOSED_TO_SALES"), true);
  assert.equal(isRoomBlockedForSale("AVAILABLE"), false);
});

test("Ses fırtınası koruması: yalnızca oturum sonrası + hedef departman + dedupKey başına 1 kez", () => {
  const played = new Set<string>();
  const ok = shouldTriggerCrossDeptSound({
    viewerDept: "RECEPTION",
    targetDepts: ["RECEPTION", "TECHNICIAN"],
    createdAtMs: 2000,
    sessionStartedAtMs: 1000,
    dedupKey: "evt_1",
    playedKeys: played,
  });
  assert.equal(ok, true);
  played.add("evt_1");
  const dup = shouldTriggerCrossDeptSound({
    viewerDept: "RECEPTION",
    targetDepts: ["RECEPTION", "TECHNICIAN"],
    createdAtMs: 2000,
    sessionStartedAtMs: 1000,
    dedupKey: "evt_1",
    playedKeys: played,
  });
  assert.equal(dup, false);
});

test("EOD talep devri ve arşivleme: açık talepler CARRY_OVER, çözülenler ARCHIVE", () => {
  assert.equal(classifyTicketForEod({ status: "OPEN", isArchived: false }), "CARRY_OVER");
  assert.equal(classifyTicketForEod({ status: "IN_PROGRESS", isArchived: false }), "CARRY_OVER");
  assert.equal(classifyTicketForEod({ status: "RESOLVED", isArchived: false }), "ARCHIVE");
  assert.equal(classifyTicketForEod({ status: "COMPLETED", isArchived: true }), "ALREADY_ARCHIVED");
});

test("Mobil HK abonesi (SUBSCRIBER_HK) odayı Temiz yaptığında RECEPTION (ADMIN_GM/RECEPTIONIST) ve TECHNICIAN yakalar", () => {
  assert.equal(normalizeDepartment("ADMIN_GM"), "RECEPTION");
  assert.equal(normalizeDepartment("RECEPTIONIST"), "RECEPTION");
  assert.equal(normalizeDepartment("SUBSCRIBER_HK"), "HOUSEKEEPING");
  assert.equal(normalizeDepartment("SUBSCRIBER_TECH"), "TECHNICIAN");

  const sourceDept = normalizeDepartment("SUBSCRIBER_HK");
  const targetDepts = getOtherTwoDepartments(sourceDept);
  assert.deepEqual(targetDepts, ["RECEPTION", "TECHNICIAN"]);

  const playedRec = new Set<string>();
  const playedTech = new Set<string>();
  assert.equal(
    shouldTriggerCrossDeptSound({
      viewerDept: normalizeDepartment("ADMIN_GM"),
      targetDepts,
      createdAtMs: 5000,
      sessionStartedAtMs: 1000,
      dedupKey: "cdn_4105_clean",
      playedKeys: playedRec,
    }),
    true
  );
  assert.equal(
    shouldTriggerCrossDeptSound({
      viewerDept: normalizeDepartment("SUBSCRIBER_TECH"),
      targetDepts,
      createdAtMs: 5000,
      sessionStartedAtMs: 1000,
      dedupKey: "cdn_4105_clean",
      playedKeys: playedTech,
    }),
    true
  );
});
