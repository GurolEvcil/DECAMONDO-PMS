import test from "node:test";
import assert from "node:assert/strict";
import {
  derivePaymentStatusFromKasa,
  getEffectiveReservationBalance,
} from "../../utils/folioBalanceDisplay";
function evaluateCheckOutWindows(byWindow: { 1: number; 2: number; 3: number; 4: number }) {
  const open = ([1, 2, 3, 4] as const).filter((w) => Math.abs(byWindow[w]) >= 0.005);
  return {
    canCheckOut: open.length === 0,
    blockReason: open.length > 0 ? `Açık borçlu pencere: ${open.map((w) => `P${w} (${byWindow[w].toFixed(2)} TL)`).join(", ")}` : null,
  };
}

test("1. 4101 Senaryosu (Fail-Closed & Kasa Senkron Farkı Tespiti): legacy 0 görünürken KASA P2 15457.40 TL borçluysa UI borcu ve farkı gösterir", () => {
  const res4101 = {
    totalAmount: 15457.4,
    paidAmount: 15457.4,
    paymentStatus: "ODENDI",
    kasaSyncActive: true,
    kasaTotalChargesTry: 15457.4,
    kasaTotalPaymentsTry: 0,
    kasaNetBalanceTry: 15457.4,
    kasaWindowBalances: { 1: 0, 2: 15457.4, 3: 0, 4: 0 },
  };

  const eff = getEffectiveReservationBalance(res4101);
  assert.equal(eff.source, "KASA");
  assert.equal(eff.remainingTry, 15457.4);
  assert.equal(eff.paymentStatus, "ODENMEDI");
  assert.equal(eff.hasLegacySyncMismatch, true);
  assert.equal(eff.syncDiffTry, 15457.4);
  assert.deepEqual(eff.openWindows, [{ windowNo: 2, balanceTry: 15457.4 }]);
});

test("2. Çift Yönlü Senkron: P2'ye 15457.40 TL CHARGE sonrası borçlu, PAYMENT sonrası 0.00 TL ve Check-Out onaylı", () => {
  const afterCharge = getEffectiveReservationBalance(
    { totalAmount: 15457.4, paidAmount: 0, paymentStatus: "ODENMEDI" },
    {
      totalChargesTry: 15457.4,
      totalPaymentsTry: 0,
      netBalanceTry: 15457.4,
      windowBalances: { 1: 0, 2: 15457.4, 3: 0, 4: 0 },
    }
  );
  assert.equal(afterCharge.remainingTry, 15457.4);
  assert.equal(afterCharge.paymentStatus, "ODENMEDI");

  const afterPayment = getEffectiveReservationBalance(
    { totalAmount: 15457.4, paidAmount: 15457.4, paymentStatus: "ODENDI" },
    {
      totalChargesTry: 15457.4,
      totalPaymentsTry: 15457.4,
      netBalanceTry: 0,
      windowBalances: { 1: 0, 2: 0, 3: 0, 4: 0 },
    }
  );
  assert.equal(afterPayment.remainingTry, 0);
  assert.equal(afterPayment.paymentStatus, "ODENDI");
  assert.equal(afterPayment.hasLegacySyncMismatch, false);

  const coGate = evaluateCheckOutWindows(afterPayment.windowBalances);
  assert.equal(coGate.canCheckOut, true);
});

test("3. Eski/KASA'sız Rezervasyon Geriye Dönük Uyumluluk: kasaSyncActive yoksa legacy bakiye korunur", () => {
  const legacyOnly = getEffectiveReservationBalance({
    totalAmount: 10000,
    paidAmount: 4000,
    paymentStatus: "KISMI_ODENDI",
  });
  assert.equal(legacyOnly.source, "LEGACY");
  assert.equal(legacyOnly.remainingTry, 6000);
  assert.equal(legacyOnly.paymentStatus, "KISMI_ODENDI");
  assert.equal(legacyOnly.hasLegacySyncMismatch, false);
});

test("4. Kısmi / Çoklu Pencere Kontrolü: P1=0, P2=15457.40 iken Check-Out engellenir; P2 kapanınca açılır", () => {
  const blocked = evaluateCheckOutWindows({ 1: 0, 2: 15457.4, 3: 0, 4: 0 });
  assert.equal(blocked.canCheckOut, false);
  assert.ok(blocked.blockReason?.includes("P2"));

  const cleared = evaluateCheckOutWindows({ 1: 0, 2: 0, 3: 0, 4: 0 });
  assert.equal(cleared.canCheckOut, true);
});

test("5. Eski Senkron Farkı Tespiti ve LEGACY_PAYMENT_SYNC sonrası 0.00 TL dengesi", () => {
  assert.equal(derivePaymentStatusFromKasa(15457.4, 0, 15457.4), "ODENMEDI");
  assert.equal(derivePaymentStatusFromKasa(15457.4, 5000, 10457.4), "KISMI_ODENDI");
  assert.equal(derivePaymentStatusFromKasa(15457.4, 15457.4, 0), "ODENDI");

  const afterMigrationSync = getEffectiveReservationBalance({
    totalAmount: 15457.4,
    paidAmount: 15457.4,
    kasaSyncActive: true,
    kasaTotalChargesTry: 15457.4,
    kasaTotalPaymentsTry: 15457.4,
    kasaNetBalanceTry: 0,
    kasaWindowBalances: { 1: 0, 2: 0, 3: 0, 4: 0 },
  });
  assert.equal(afterMigrationSync.remainingTry, 0);
  assert.equal(afterMigrationSync.hasLegacySyncMismatch, false);
  assert.equal(afterMigrationSync.syncDiffTry, 0);
});
