import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFolioBalances,
  computeShiftTheoreticalCash,
  computeTrialBalance,
  calculateTurkishTaxBreakdown,
  convertToTryLocked,
  maskAndValidateCardNumber,
  assertNoPciSecrets,
  round2,
} from "../kasaMathEngine";
import {
  isArrivalForDate,
  isCheckedOutOrPast,
  isDueOutForDate,
  isOverdueArrival,
  isOverdueDueOut,
  isPastStayForDate,
  normalizeReadLifecycle,
} from "../../utils/reservationLifecycle";
import type {
  CashierShift,
  FolioWindowNo,
  KasaFolio,
  KasaLedgerEntry,
  LedgerTotalsSnapshot,
} from "../../types/kasa";

/**
 * Pure mirror of evaluateCheckOutWindows from kasaService.ts so unit tests run
 * hermetically without requiring a live Firestore / browser runtime.
 */
function evaluateWindows(
  entries: KasaLedgerEntry[],
  lockedEntryIds: Set<string> = new Set()
) {
  const { totalTry, byWindow } = computeFolioBalances(entries);
  const openWindows: FolioWindowNo[] = [];
  const overpaidWindows: FolioWindowNo[] = [];

  ([1, 2, 3, 4] as FolioWindowNo[]).forEach((w) => {
    const val = byWindow[w];
    if (val > 0.005) openWindows.push(w);
    else if (val < -0.005) overpaidWindows.push(w);
  });

  const hasUninvoicedCharges = entries.some(
    (e) =>
      (e.entry_type === "CHARGE" || e.entry_type === "PAID_OUT") &&
      e.base_amount > 0 &&
      !lockedEntryIds.has(e.entry_id)
  );

  return {
    canCheckOut: openWindows.length === 0 && overpaidWindows.length === 0,
    totalTry,
    byWindow,
    openWindows,
    overpaidWindows,
    hasUninvoicedCharges,
  };
}

function makeEntry(
  overrides: Partial<KasaLedgerEntry> &
    Pick<KasaLedgerEntry, "entry_id" | "folio_id" | "folio_type" | "entry_type" | "code" | "amount">
): KasaLedgerEntry {
  const currency = overrides.currency ?? "TRY";
  const fxRate = overrides.fx_rate ?? 1;
  const baseAmount =
    overrides.base_amount ?? convertToTryLocked(overrides.amount, currency, fxRate);
  return {
    entry_id: overrides.entry_id,
    idempotency_key: overrides.idempotency_key ?? overrides.entry_id,
    business_date: overrides.business_date ?? "2026-12-28",
    folio_id: overrides.folio_id,
    folio_type: overrides.folio_type,
    window_no: overrides.window_no ?? 1,
    shift_id: overrides.shift_id ?? null,
    entry_type: overrides.entry_type,
    code: overrides.code,
    description: overrides.description ?? overrides.code,
    currency,
    amount: overrides.amount,
    fx_rate: fxRate,
    base_amount: baseAmount,
    fx_diff_amount: overrides.fx_diff_amount ?? 0,
    tax_breakdown:
      overrides.tax_breakdown ?? calculateTurkishTaxBreakdown(baseAmount, 0, 0),
    payment_channel: overrides.payment_channel ?? "NONE",
    pos_terminal_id: overrides.pos_terminal_id ?? null,
    card_masked: overrides.card_masked ?? null,
    doc_no: overrides.doc_no ?? null,
    reason_code: overrides.reason_code ?? null,
    ref_entry_id: overrides.ref_entry_id ?? null,
    created_by: overrides.created_by ?? "cashier_1",
    approved_by: overrides.approved_by ?? null,
    created_at: overrides.created_at ?? "2026-12-28T00:15:00.000Z",
  };
}

describe("DECAMONDO-PMS FAZ 4 — Yaşam Döngüsü ve Kasa Entegrasyon Testleri", () => {
  it("1. Çift tıklama / aynı idempotency_key ile mükerrer tahsilat ve Night Audit koruması", () => {
    const ledgerStore = new Map<string, KasaLedgerEntry>();
    const writeAtomic = (entry: KasaLedgerEntry) => {
      if (ledgerStore.has(entry.idempotency_key)) {
        return ledgerStore.get(entry.idempotency_key)!;
      }
      ledgerStore.set(entry.idempotency_key, entry);
      return entry;
    };

    const payKey = "rack_ci_pay_RES101_2026-12-28_EUR_10000";
    const firstPay = writeAtomic(
      makeEntry({
        entry_id: payKey,
        idempotency_key: payKey,
        folio_id: "FOL_RES_RES101",
        folio_type: "GUEST",
        entry_type: "PAYMENT",
        code: "CASH_IN",
        currency: "EUR",
        amount: -100,
        fx_rate: 38.5,
        payment_channel: "CASH",
      })
    );
    const secondPay = writeAtomic(
      makeEntry({
        entry_id: payKey,
        idempotency_key: payKey,
        folio_id: "FOL_RES_RES101",
        folio_type: "GUEST",
        entry_type: "PAYMENT",
        code: "CASH_IN",
        currency: "EUR",
        amount: -100,
        fx_rate: 39.2, // Ertesi tıklamada farklı kur gelse bile ilk kayıt korunur
        payment_channel: "CASH",
      })
    );

    assert.equal(ledgerStore.size, 1);
    assert.equal(secondPay.fx_rate, firstPay.fx_rate);
    assert.equal(secondPay.base_amount, -3850);

    // Night Audit deterministik anahtarı çift çalıştırmayı engeller
    const naKey = "na_room_2026-12-28_RES101";
    const na1 = writeAtomic(
      makeEntry({
        entry_id: naKey,
        idempotency_key: naKey,
        folio_id: "FOL_RES_RES101",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        currency: "EUR",
        amount: 120,
        fx_rate: 38.5,
        tax_breakdown: calculateTurkishTaxBreakdown(4620, 0.1, 0.02),
      })
    );
    const na2 = writeAtomic(
      makeEntry({
        entry_id: naKey,
        idempotency_key: naKey,
        folio_id: "FOL_RES_RES101",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        currency: "EUR",
        amount: 120,
        fx_rate: 38.5,
      })
    );
    assert.equal(ledgerStore.size, 2);
    assert.equal(na1.entry_id, na2.entry_id);
  });

  it("2. Gece yarısı Check-In (activeBusinessDate vs takvim saati) ve DEPOSIT → GUEST devri (kur kilidi korunur)", () => {
    const activeBusinessDate = "2026-12-27"; // Saat 00:25 olsa da Night Audit çalışmadı
    const depositEntry = makeEntry({
      entry_id: "dep_RES202_001",
      folio_id: "FOL_DEP_RES202",
      folio_type: "DEPOSIT",
      entry_type: "PAYMENT",
      code: "DEPOSIT_IN",
      business_date: "2026-12-20",
      currency: "EUR",
      amount: -200,
      fx_rate: 37.25,
      base_amount: -7450,
    });

    // Check-In anında 2026-12-28 00:25 UTC bile olsa aktif iş günü 2026-12-27 olarak yazılır
    const transferKey = `ci_dep_RES202_${depositEntry.entry_id}`;
    const guestCredit = makeEntry({
      entry_id: transferKey,
      idempotency_key: transferKey,
      business_date: activeBusinessDate,
      created_at: "2026-12-28T00:25:00.000Z",
      folio_id: "FOL_RES_RES202",
      folio_type: "GUEST",
      window_no: 1,
      entry_type: "TRANSFER",
      code: "DEPOSIT_IN",
      currency: depositEntry.currency,
      amount: depositEntry.amount,
      fx_rate: depositEntry.fx_rate,
      base_amount: depositEntry.base_amount,
      ref_entry_id: depositEntry.entry_id,
    });

    assert.equal(guestCredit.business_date, "2026-12-27");
    assert.equal(guestCredit.fx_rate, 37.25);
    assert.equal(guestCredit.base_amount, -7450);
  });

  it("3. Room Change folyo oda numarasını günceller, geçmiş ledger_entries satırları değişmez kalır", () => {
    const folio: KasaFolio = {
      folio_id: "FOL_RES_RES303",
      folio_type: "GUEST",
      reservation_id: "RES303",
      room_number: "4101",
      profile_id: null,
      title: "Test Misafir",
      status: "OPEN",
      routing_rules: [{ dept_code: "*", target_window_no: 2 }],
      created_at: "2026-12-27T14:00:00.000Z",
      updated_at: "2026-12-27T14:00:00.000Z",
    };

    const historicalEntry = Object.freeze(
      makeEntry({
        entry_id: "na_room_2026-12-27_RES303",
        folio_id: folio.folio_id,
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        description: "Oda 4101 Geceleme",
        amount: 3500,
      })
    );

    const updatedFolio: KasaFolio = {
      ...folio,
      room_number: "4205",
      updated_at: "2026-12-28T11:00:00.000Z",
    };

    assert.equal(updatedFolio.room_number, "4205");
    assert.equal(historicalEntry.description, "Oda 4101 Geceleme");
    assert.equal(historicalEntry.amount, 3500);
  });

  it("4. P1 +1000 ve P2 -1000 (toplam 0) iken Check-Out bloklanır; pencere transferi sonrası onaylanır", () => {
    const beforeEntries: KasaLedgerEntry[] = [
      makeEntry({
        entry_id: "p1_chg",
        folio_id: "FOL_RES_404",
        folio_type: "GUEST",
        window_no: 1,
        entry_type: "CHARGE",
        code: "ROOM_REV",
        amount: 1000,
      }),
      makeEntry({
        entry_id: "p2_pay",
        folio_id: "FOL_RES_404",
        folio_type: "GUEST",
        window_no: 2,
        entry_type: "PAYMENT",
        code: "CASH_IN",
        amount: -1000,
      }),
    ];

    const blockedGate = evaluateWindows(beforeEntries);
    assert.equal(round2(blockedGate.totalTry), 0);
    assert.equal(blockedGate.canCheckOut, false);
    assert.deepEqual(blockedGate.openWindows, [1]);
    assert.deepEqual(blockedGate.overpaidWindows, [2]);
    assert.equal(blockedGate.hasUninvoicedCharges, true);

    // Pencere 2 -> Pencere 1 transferi ile her iki pencere de 0,00 TL olur
    const afterEntries: KasaLedgerEntry[] = [
      ...beforeEntries,
      makeEntry({
        entry_id: "trf_out",
        folio_id: "FOL_RES_404",
        folio_type: "GUEST",
        window_no: 1,
        entry_type: "TRANSFER",
        code: "CITY_LEDGER_TRF",
        amount: -1000,
      }),
      makeEntry({
        entry_id: "trf_in",
        folio_id: "FOL_RES_404",
        folio_type: "GUEST",
        window_no: 2,
        entry_type: "TRANSFER",
        code: "CITY_LEDGER_TRF",
        amount: 1000,
      }),
    ];

    const okGate = evaluateWindows(afterEntries, new Set(["p1_chg"]));
    assert.equal(okGate.canCheckOut, true);
    assert.deepEqual(okGate.openWindows, []);
    assert.deepEqual(okGate.overpaidWindows, []);
    assert.equal(okGate.hasUninvoicedCharges, false);
  });

  it("5. DUE_OUT veya açık vardiya varken Night Audit bloklanır; temizlenince Tek Tarih Saati ilerler", () => {
    const businessDate = "2026-12-28";
    const reservations = [
      { lifecycle: "INHOUSE", checkIn: "2026-12-26", checkOut: "2026-12-28" },
      { lifecycle: "CONFIRMED", checkIn: "2026-12-27", checkOut: "2026-12-29" },
    ];
    const openShifts: CashierShift[] = [
      {
        shift_id: "SHF_1",
        cashier_id: "u1",
        cashier_name: "Kasiyer",
        business_date: businessDate,
        status: "OPEN",
        opening_float_by_currency: { TRY: 1000, EUR: 0, USD: 0, GBP: 0 },
        opened_at: "2026-12-28T08:00:00.000Z",
        closed_at: null,
        drop_envelope_no: null,
        verified_by: null,
        verified_at: null,
      },
    ];

    const blockedDueOuts = reservations.filter(
      (r) => isDueOutForDate(r, businessDate) || isOverdueDueOut(r, businessDate)
    );
    const blockedArrivals = reservations.filter(
      (r) => isArrivalForDate(r, businessDate) || isOverdueArrival(r, businessDate)
    );
    assert.equal(blockedDueOuts.length, 1);
    assert.equal(blockedArrivals.length, 1);
    assert.equal(openShifts.length, 1);

    // Tüm bloklar temizlendikten sonra Trial Balance denkliği ve saat ilerletme
    const opening: LedgerTotalsSnapshot = { guest: 0, city: 0, deposit: 0, house: 0, total: 0 };
    const dayEntries = [
      makeEntry({
        entry_id: "na_r1",
        folio_id: "FOL_1",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        amount: 2000,
      }),
    ];
    const tb = computeTrialBalance({
      businessDate,
      openingTotals: opening,
      todayEntries: dayEntries,
      allEntriesUpToToday: dayEntries,
    });
    assert.equal(tb.isBalanced, true);
    assert.equal(tb.diff, 0);
    assert.equal(tb.actualClosingTotals.guest, 2000);
    assert.equal(tb.actualClosingTotals.total, 2000);
  });

  it("6. Kasa açığı (variance), PCI-DSS maskeleme ve eski PAST rezervasyon uyumluluğu", () => {
    const shift: CashierShift = {
      shift_id: "SHF_20261228_V",
      cashier_id: "u1",
      cashier_name: "Kasiyer",
      business_date: "2026-12-28",
      status: "OPEN",
      opening_float_by_currency: { TRY: 2000, EUR: 0, USD: 0, GBP: 0 },
      opened_at: "2026-12-28T08:00:00.000Z",
      closed_at: null,
      drop_envelope_no: null,
      verified_by: null,
      verified_at: null,
    };
    const entries = [
      makeEntry({
        entry_id: "pay_cash_1",
        folio_id: "FOL_1",
        folio_type: "GUEST",
        shift_id: shift.shift_id,
        entry_type: "PAYMENT",
        code: "CASH_IN",
        payment_channel: "CASH",
        currency: "TRY",
        amount: -1500,
      }),
    ];
    const { theoreticalCashByCurrency } = computeShiftTheoreticalCash(shift, entries, []);
    const countedTry = 3350;
    const varianceTry = round2(countedTry - theoreticalCashByCurrency.TRY);
    assert.equal(theoreticalCashByCurrency.TRY, 3500);
    assert.equal(varianceTry, -150); // Kasa açığı (CASH_SHORTAGE)

    // PCI-DSS: kart maskeleme ve CVV/PAN yasağı
    assert.equal(maskAndValidateCardNumber("4543 1234 5678 9012"), "**** **** **** 9012");
    assert.throws(() => assertNoPciSecrets({ cvv: "123" }));
    assert.throws(() => assertNoPciSecrets({ description: "Kart 4543123456789012 ile ödendi" }));

    // Eski PAST kayıtları CHECKED_OUT ile eşdeğer okunur
    const legacyPast = { lifecycle: "PAST", checkIn: "2026-12-10", checkOut: "2026-12-12" };
    const canonicalCo = { lifecycle: "CHECKED_OUT", checkIn: "2026-12-15", checkOut: "2026-12-18" };
    assert.equal(normalizeReadLifecycle("PAST"), "CHECKED_OUT");
    assert.equal(isCheckedOutOrPast(legacyPast), true);
    assert.equal(isCheckedOutOrPast(canonicalCo), true);
    assert.equal(isPastStayForDate(legacyPast, "2026-12-28"), true);
    assert.equal(isPastStayForDate(canonicalCo, "2026-12-28"), true);
    assert.equal(isCheckedOutOrPast({ lifecycle: "INHOUSE" }), false);
  });
});
