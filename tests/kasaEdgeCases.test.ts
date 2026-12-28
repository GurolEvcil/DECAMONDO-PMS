import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  KASA_ROLE_CAPABILITIES,
  resolveKasaRole,
  type CashierShift,
  type CashMovement,
  type KasaFolio,
  type KasaLedgerEntry,
  type LedgerTotalsSnapshot,
} from "../src/types/kasa";
import {
  assertNoPciSecrets,
  calculateFxGainLoss,
  calculateTurkishTaxBreakdown,
  computeDenominationTotal,
  computeFolioBalances,
  computeLedgerTotalsSnapshot,
  computeShiftTheoreticalCash,
  computeTrialBalance,
  convertToTryLocked,
  maskAndValidateCardNumber,
  resolveRoutedTarget,
  round2,
} from "../src/services/kasaMathEngine";

function makeEntry(
  overrides: Partial<KasaLedgerEntry> & Pick<KasaLedgerEntry, "entry_id" | "folio_id" | "folio_type" | "entry_type" | "code" | "amount">
): KasaLedgerEntry {
  const currency = overrides.currency ?? "TRY";
  const fxRate = overrides.fx_rate ?? 1;
  const baseAmount =
    overrides.base_amount ?? convertToTryLocked(overrides.amount, currency, fxRate);
  const taxBreakdown =
    overrides.tax_breakdown ?? calculateTurkishTaxBreakdown(baseAmount, 0, 0);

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
    tax_breakdown: taxBreakdown,
    payment_channel: overrides.payment_channel ?? "NONE",
    pos_terminal_id: overrides.pos_terminal_id ?? null,
    card_masked: overrides.card_masked ?? null,
    doc_no: overrides.doc_no ?? null,
    reason_code: overrides.reason_code ?? null,
    ref_entry_id: overrides.ref_entry_id ?? null,
    created_by: overrides.created_by ?? "cashier_1",
    approved_by: overrides.approved_by ?? null,
    created_at: overrides.created_at ?? "2026-12-28T10:00:00.000Z",
  };
}

function makeShift(
  overrides: Partial<CashierShift> = {}
): CashierShift {
  return {
    shift_id: overrides.shift_id ?? "SHF_20261228_001",
    cashier_id: overrides.cashier_id ?? "cashier_1",
    cashier_name: overrides.cashier_name ?? "Resepsiyonist 1",
    business_date: overrides.business_date ?? "2026-12-28",
    status: overrides.status ?? "OPEN",
    opening_float_by_currency: overrides.opening_float_by_currency ?? {
      TRY: 5000,
      EUR: 200,
      USD: 100,
      GBP: 0,
    },
    opened_at: overrides.opened_at ?? "2026-12-28T08:00:00.000Z",
    closed_at: overrides.closed_at ?? null,
    drop_envelope_no: overrides.drop_envelope_no ?? null,
    verified_by: overrides.verified_by ?? null,
    verified_at: overrides.verified_at ?? null,
  };
}

describe("KASA FAZ 4 — Uç Senaryo Otomatik Testleri", () => {
  it("1. Çift tıklama / Idempotency koruması (tahsilat ve Night Audit deterministik anahtarları)", () => {
    const store = new Map<string, KasaLedgerEntry>();
    const writeIdempotent = (entry: KasaLedgerEntry): KasaLedgerEntry => {
      if (store.has(entry.idempotency_key)) {
        return store.get(entry.idempotency_key)!;
      }
      store.set(entry.idempotency_key, entry);
      return entry;
    };

    const pay1 = makeEntry({
      entry_id: "PAY_DOUBLE_CLICK_01",
      folio_id: "FOL_RES_101",
      folio_type: "GUEST",
      entry_type: "PAYMENT",
      code: "POS_CC",
      amount: -2500,
      shift_id: "SHF_20261228_001",
      payment_channel: "POS_TERMINAL",
      pos_terminal_id: "POS-01",
      card_masked: maskAndValidateCardNumber("4532015112830366"),
    });

    // Kullanıcı çift tıkladı: aynı idempotency_key ile 3 kez gönderim
    writeIdempotent(pay1);
    writeIdempotent({ ...pay1 });
    writeIdempotent({ ...pay1 });

    // Night Audit deterministik oda ücreti anahtarı
    const naKey = "NA_2026-12-28_RES101";
    const naCharge = makeEntry({
      entry_id: naKey,
      folio_id: "FOL_RES_101",
      folio_type: "GUEST",
      entry_type: "CHARGE",
      code: "ROOM_REV",
      amount: 2500,
      tax_breakdown: calculateTurkishTaxBreakdown(2500, 0.1, 0.02),
    });
    writeIdempotent(naCharge);
    writeIdempotent({ ...naCharge });

    const all = Array.from(store.values());
    assert.equal(all.length, 2, "Mükerrer kayıt oluşturulmamalı");

    const bal = computeFolioBalances(all);
    assert.equal(bal.totalTry, 0, "Oda ücreti + tek tahsilat sonrası bakiye 0.00 olmalı");
  });

  it("2. Gece yarısı Check-In (00:15), İş Günü ayrımı, Deposit → Guest aktarımı ve Check-Out kilidi", () => {
    const activeBusinessDate = "2026-12-28";
    // Saat 00:15 (ertesi takvim günü) ama Night Audit çalışmadığı için aktif business_date kullanılır
    const depositPayment = makeEntry({
      entry_id: "DEP_001",
      business_date: activeBusinessDate,
      created_at: "2026-12-29T00:15:00.000Z",
      folio_id: "FOL_DEP_202",
      folio_type: "DEPOSIT",
      entry_type: "PAYMENT",
      code: "DEPOSIT_IN",
      amount: -4000,
      shift_id: "SHF_20261228_001",
      payment_channel: "BANK",
    });

    const trfOut = makeEntry({
      entry_id: "TRF_DEP_202_OUT",
      business_date: activeBusinessDate,
      created_at: "2026-12-29T00:15:05.000Z",
      folio_id: "FOL_DEP_202",
      folio_type: "DEPOSIT",
      entry_type: "TRANSFER",
      code: "DEPOSIT_IN",
      amount: 4000, // Deposit alacağını (-) sıfırlamak için +4000
    });

    const trfIn = makeEntry({
      entry_id: "TRF_DEP_202_IN",
      business_date: activeBusinessDate,
      created_at: "2026-12-29T00:15:05.000Z",
      folio_id: "FOL_RES_202",
      folio_type: "GUEST",
      entry_type: "TRANSFER",
      code: "DEPOSIT_IN",
      amount: -4000, // Guest folyosuna alacak (-) olarak aktarılır
    });

    const roomCharge = makeEntry({
      entry_id: "CHG_202_ROOM",
      business_date: activeBusinessDate,
      folio_id: "FOL_RES_202",
      folio_type: "GUEST",
      entry_type: "CHARGE",
      code: "ROOM_REV",
      amount: 4500,
      tax_breakdown: calculateTurkishTaxBreakdown(4500, 0.1, 0.02),
    });

    const entries = [depositPayment, trfOut, trfIn, roomCharge];
    const depBalance = computeFolioBalances(entries.filter((e) => e.folio_id === "FOL_DEP_202"));
    const guestBalanceBeforePay = computeFolioBalances(
      entries.filter((e) => e.folio_id === "FOL_RES_202")
    );

    assert.equal(depBalance.totalTry, 0, "Deposit Ledger bakiyesi Check-In sonrası 0.00 olmalı");
    assert.equal(guestBalanceBeforePay.totalTry, 500, "Guest bakiyesi 500 TL açık olmalı (Check-Out kilitli)");
    assert.equal(Math.abs(guestBalanceBeforePay.totalTry) < 0.005, false);

    // Kalan 500 TL tahsil edilince Check-Out açılır
    const finalPay = makeEntry({
      entry_id: "PAY_202_FINAL",
      business_date: activeBusinessDate,
      folio_id: "FOL_RES_202",
      folio_type: "GUEST",
      entry_type: "PAYMENT",
      code: "CASH_IN",
      amount: -500,
      shift_id: "SHF_20261228_001",
      payment_channel: "CASH",
    });

    const all = [...entries, finalPay];
    const guestBalanceAfter = computeFolioBalances(all.filter((e) => e.folio_id === "FOL_RES_202"));
    assert.equal(guestBalanceAfter.totalTry, 0, "Bakiye 0.00 olunca Check-Out serbest olmalı");

    const tb = computeTrialBalance({
      businessDate: activeBusinessDate,
      openingTotals: { guest: 0, city: 0, deposit: 0, house: 0, total: 0 },
      todayEntries: all,
      allEntriesUpToToday: all,
    });
    assert.equal(tb.isBalanced, true);
    assert.equal(tb.diff, 0);
  });

  it("3. Kasa açığı / fazlası (Blind Drop Variance) ve Sabit Avans (Float) ayrımı", () => {
    const shift = makeShift({
      opening_float_by_currency: { TRY: 5000, EUR: 200, USD: 100, GBP: 0 },
    });

    const entries: KasaLedgerEntry[] = [
      makeEntry({
        entry_id: "E_CASH_IN",
        folio_id: "F1",
        folio_type: "GUEST",
        entry_type: "PAYMENT",
        code: "CASH_IN",
        currency: "TRY",
        amount: -3000,
        shift_id: shift.shift_id,
        payment_channel: "CASH",
      }),
      makeEntry({
        entry_id: "E_PAID_OUT",
        folio_id: "F1",
        folio_type: "GUEST",
        entry_type: "PAID_OUT",
        code: "PAID_OUT",
        currency: "TRY",
        amount: 750,
        shift_id: shift.shift_id,
        payment_channel: "CASH",
      }),
      makeEntry({
        entry_id: "E_EUR_REFUND",
        folio_id: "F1",
        folio_type: "GUEST",
        entry_type: "REFUND",
        code: "REFUND_OUT",
        currency: "EUR",
        fx_rate: 37,
        amount: 50,
        shift_id: shift.shift_id,
        payment_channel: "CASH",
      }),
    ];

    const movements: CashMovement[] = [
      {
        movement_id: "M_FX_BUY",
        idempotency_key: "M_FX_BUY",
        shift_id: shift.shift_id,
        business_date: "2026-12-28",
        type: "FX_BUY",
        currency: "EUR",
        amount: 100,
        counter_currency: "TRY",
        counter_amount: 3700,
        fx_rate: 37,
        doc_no: "FX-100",
        description: "Döviz Alış",
        approved_by: null,
        created_by: "cashier_1",
        created_at: "2026-12-28T11:00:00Z",
      },
      {
        movement_id: "M_EXP",
        idempotency_key: "M_EXP",
        shift_id: shift.shift_id,
        business_date: "2026-12-28",
        type: "EXPENSE",
        currency: "TRY",
        amount: 250,
        counter_currency: null,
        counter_amount: null,
        fx_rate: null,
        doc_no: "EXP-1",
        description: "Onaylı kasa masrafı",
        approved_by: "gm_1",
        created_by: "cashier_1",
        created_at: "2026-12-28T12:00:00Z",
      },
    ];

    const res = computeShiftTheoreticalCash(shift, entries, movements);
    // TRY = 5000 (float) + 3000 (cash in) - 750 (paid-out) - 3700 (fx buy out) - 250 (expense) = 3300
    assert.equal(res.theoreticalCashByCurrency.TRY, 3300);
    // Net drop TRY = 3300 - 5000 = -1700 (float korunur)
    assert.equal(res.dropNetByCurrency.TRY, -1700);
    // EUR = 200 (float) - 50 (refund) + 100 (fx buy in) = 250
    assert.equal(res.theoreticalCashByCurrency.EUR, 250);
    assert.equal(res.dropNetByCurrency.EUR, 50);

    // Kasiyer kör sayımda 3.250 TL saydı => 50 TL KASA AÇIĞI (CASH_SHORTAGE)
    const countedTry = computeDenominationTotal({ "200": 15, "100": 2, "50": 1 });
    assert.equal(countedTry, 3250);
    assert.equal(round2(countedTry - res.theoreticalCashByCurrency.TRY), -50);

    // Kasiyer EUR için 260 EUR saydı => 10 EUR KASA FAZLASI (CASH_OVERAGE)
    const countedEur = computeDenominationTotal({ "100": 2, "50": 1, "10": 1 });
    assert.equal(countedEur, 260);
    assert.equal(round2(countedEur - res.theoreticalCashByCurrency.EUR), 10);
  });

  it("4. Kısmi fatura iptali, otomatik yönlendirme, pencere bölme ve Türkiye vergi kuruş denkliği", () => {
    // Küsuratlı brüt tutarlarda %10 KDV + %2 KV kuruş denkliği
    for (const gross of [1234.56, 999.99, 1.0, 4567.89, 1120.0]) {
      const tax = calculateTurkishTaxBreakdown(gross, 0.1, 0.02);
      const sum = round2(
        tax.net_amount + tax.vat_amount + tax.accommodation_tax_amount
      );
      assert.equal(sum, round2(gross), `${gross} TL için Net + KDV + KV === Brüt olmalı`);
    }

    // Yönlendirme kuralı (Routing Rule)
    const folio: KasaFolio = {
      folio_id: "FOL_RES_301",
      folio_type: "GUEST",
      reservation_id: "301",
      room_number: "301",
      profile_id: null,
      title: "Oda 301",
      routing_rules: [
        { dept_code: "ROOM_REV", target_window_no: 1 },
        { dept_code: "MINIBAR", target_window_no: 2 },
        { dept_code: "TRANSFER", target_window_no: 3, target_folio_id: "FOL_CITY_CORP" },
      ],
      status: "OPEN",
      created_at: "",
      updated_at: "",
    };
    assert.deepEqual(resolveRoutedTarget("ROOM_REV", 2, folio), {
      folioId: "FOL_RES_301",
      windowNo: 1,
    });
    assert.deepEqual(resolveRoutedTarget("TRANSFER", 2, folio), {
      folioId: "FOL_CITY_CORP",
      windowNo: 3,
    });

    // Çoklu pencere bölme ve kısmi fatura kilidi simülasyonu
    const entries: KasaLedgerEntry[] = [
      makeEntry({
        entry_id: "E_ROOM",
        folio_id: "FOL_RES_301",
        folio_type: "GUEST",
        window_no: 1,
        entry_type: "CHARGE",
        code: "ROOM_REV",
        amount: 2000,
      }),
      makeEntry({
        entry_id: "E_SPLIT_OUT",
        folio_id: "FOL_RES_301",
        folio_type: "GUEST",
        window_no: 1,
        entry_type: "TRANSFER",
        code: "DEPOSIT_IN",
        amount: -800,
      }),
      makeEntry({
        entry_id: "E_SPLIT_IN",
        folio_id: "FOL_RES_301",
        folio_type: "GUEST",
        window_no: 3,
        entry_type: "TRANSFER",
        code: "DEPOSIT_IN",
        amount: 800,
      }),
    ];

    const bal = computeFolioBalances(entries);
    assert.equal(bal.byWindow[1], 1200);
    assert.equal(bal.byWindow[3], 800);
    assert.equal(bal.totalTry, 2000);

    // Kısmi fatura kilidi: P1 faturalandı -> LOCKED, fatura iptal edilince -> RELEASED_BY_CANCEL
    const invoiceLocks = new Map<string, "LOCKED" | "RELEASED_BY_CANCEL">();
    invoiceLocks.set("E_ROOM", "LOCKED");
    assert.equal(invoiceLocks.get("E_ROOM"), "LOCKED");
    assert.equal(invoiceLocks.get("E_SPLIT_IN"), undefined);
    invoiceLocks.set("E_ROOM", "RELEASED_BY_CANCEL");
    assert.equal(invoiceLocks.get("E_ROOM"), "RELEASED_BY_CANCEL");
  });

  it("5. Çoklu döviz iadesi (EUR), kur kilidi ve 646/656 Kambiyo Kâr/Zarar hesabı", () => {
    const day1Rate = 36.5;
    const day2Rate = 37.8;

    // 1. Gün alınan 200 EUR tahsilat, 1. gün kurundan kalıcı olarak dondurulur
    const payDay1 = makeEntry({
      entry_id: "EUR_PAY_D1",
      business_date: "2026-12-27",
      folio_id: "FOL_RES_401",
      folio_type: "GUEST",
      entry_type: "PAYMENT",
      code: "CASH_IN",
      currency: "EUR",
      fx_rate: day1Rate,
      amount: -200,
      shift_id: "SHF_D1",
      payment_channel: "CASH",
    });
    assert.equal(payDay1.base_amount, -7300, "Ertesi gün kur değişse de TRY karşılığı 7300 kalmalı");

    // 2. Gün 50 EUR iade — 646 Kambiyo Kârı / 656 Kambiyo Zararı tespiti
    const gain = calculateFxGainLoss(50, day1Rate, day2Rate);
    assert.equal(gain.fxDiffTry, 65);
    assert.equal(gain.accountCode, "646");

    const loss = calculateFxGainLoss(50, day2Rate, day1Rate);
    assert.equal(loss.fxDiffTry, -65);
    assert.equal(loss.accountCode, "656");

    const refundDay2 = makeEntry({
      entry_id: "EUR_REFUND_D2",
      business_date: "2026-12-28",
      folio_id: "FOL_RES_401",
      folio_type: "GUEST",
      entry_type: "REFUND",
      code: "REFUND_OUT",
      currency: "EUR",
      fx_rate: day2Rate,
      amount: 50,
      fx_diff_amount: gain.fxDiffTry,
      shift_id: "SHF_D2",
      payment_channel: "CASH",
      doc_no: "REF-EUR-01",
      reason_code: "EARLY_DEPARTURE",
    });

    const shiftD2 = makeShift({
      shift_id: "SHF_D2",
      opening_float_by_currency: { TRY: 0, EUR: 500, USD: 0, GBP: 0 },
    });
    const shiftCash = computeShiftTheoreticalCash(shiftD2, [refundDay2], []);
    assert.equal(shiftCash.theoreticalCashByCurrency.EUR, 450, "50 EUR iade EUR kasasını 450'ye düşürmeli");

    const tb = computeTrialBalance({
      businessDate: "2026-12-28",
      openingTotals: computeLedgerTotalsSnapshot([payDay1]),
      todayEntries: [refundDay2],
      allEntriesUpToToday: [payDay1, refundDay2],
    });
    assert.equal(tb.isBalanced, true);
    assert.equal(tb.diff, 0);
    assert.equal(tb.todayFxDiffTotal, 65);
  });

  it("6. PCI-DSS kart maskeleme, CVV yasağı ve RBAC yetki matrisi", () => {
    assert.equal(
      maskAndValidateCardNumber("4532 0151 1283 0366"),
      "**** **** **** 0366"
    );
    assert.equal(maskAndValidateCardNumber("0366"), "**** **** **** 0366");
    assert.equal(
      maskAndValidateCardNumber("**** **** **** 9999"),
      "**** **** **** 9999"
    );
    assert.equal(maskAndValidateCardNumber(""), null);
    assert.throws(() => maskAndValidateCardNumber("123456"));

    assert.throws(() => assertNoPciSecrets({ cvv: "123" }));
    assert.throws(() => assertNoPciSecrets({ cvc2: "999" }));
    assert.throws(() => assertNoPciSecrets({ pan: "4532015112830366" }));
    assert.throws(() => assertNoPciSecrets({ cardNumber: "4532015112830366" }));
    assert.doesNotThrow(() =>
      assertNoPciSecrets({ card_masked: "**** **** **** 0366", doc_no: "SLP-1" })
    );

    assert.equal(resolveKasaRole("MANAGER"), "ADMIN_GM");
    assert.equal(resolveKasaRole("RECEPTION"), "RECEPTIONIST");
    assert.equal(resolveKasaRole("NIGHT_AUDITOR"), "NIGHT_AUDITOR");
    assert.equal(resolveKasaRole("GENERAL_CASHIER"), "GENERAL_CASHIER");
    assert.equal(resolveKasaRole("SUPERVISOR"), "SUPERVISOR");

    assert.equal(KASA_ROLE_CAPABILITIES.RECEPTIONIST.canRunNightAudit, false);
    assert.equal(KASA_ROLE_CAPABILITIES.RECEPTIONIST.canRefund, false);
    assert.equal(KASA_ROLE_CAPABILITIES.RECEPTIONIST.paidOutLimitTry, 5000);
    assert.equal(KASA_ROLE_CAPABILITIES.NIGHT_AUDITOR.canRunNightAudit, true);
    assert.equal(KASA_ROLE_CAPABILITIES.GENERAL_CASHIER.canVerifyHandover, true);
    assert.equal(KASA_ROLE_CAPABILITIES.ADMIN_GM.canApproveVariance, true);
  });

  it("7. Tam Günlük Mizan (Trial Balance) entegrasyon senaryosu", () => {
    const opening: LedgerTotalsSnapshot = {
      guest: 10000,
      city: 2500,
      deposit: -3000,
      house: 500,
      total: 10000,
    };

    const openingEntries: KasaLedgerEntry[] = [
      makeEntry({
        entry_id: "OP_G",
        business_date: "2026-12-27",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        amount: 10000,
      }),
      makeEntry({
        entry_id: "OP_C",
        business_date: "2026-12-27",
        folio_id: "F_C",
        folio_type: "CITY",
        entry_type: "CHARGE",
        code: "CITY_LEDGER_TRF",
        amount: 2500,
      }),
      makeEntry({
        entry_id: "OP_D",
        business_date: "2026-12-27",
        folio_id: "F_D",
        folio_type: "DEPOSIT",
        entry_type: "PAYMENT",
        code: "DEPOSIT_IN",
        amount: -3000,
      }),
      makeEntry({
        entry_id: "OP_H",
        business_date: "2026-12-27",
        folio_id: "F_H",
        folio_type: "HOUSE",
        entry_type: "CHARGE",
        code: "FB_FOOD",
        amount: 500,
      }),
    ];

    const todayEntries: KasaLedgerEntry[] = [
      // Oda + Vergi
      makeEntry({
        entry_id: "T_ROOM",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "ROOM_REV",
        amount: 2240,
        tax_breakdown: calculateTurkishTaxBreakdown(2240, 0.1, 0.02),
      }),
      // Minibar (hatalı girildi -> VOID edildi)
      makeEntry({
        entry_id: "T_MB_ERR",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "CHARGE",
        code: "MINIBAR",
        amount: 400,
        tax_breakdown: calculateTurkishTaxBreakdown(400, 0.1, 0),
      }),
      makeEntry({
        entry_id: "T_MB_VOID",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "VOID",
        code: "MINIBAR",
        amount: -400,
        ref_entry_id: "T_MB_ERR",
        reason_code: "DATA_ENTRY_ERR",
        tax_breakdown: calculateTurkishTaxBreakdown(-400, 0.1, 0),
      }),
      // Paid-Out
      makeEntry({
        entry_id: "T_PO",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "PAID_OUT",
        code: "PAID_OUT",
        amount: 300,
        shift_id: "SHF_1",
        payment_channel: "CASH",
      }),
      // Allowance / Rebate
      makeEntry({
        entry_id: "T_ALLOW",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "ALLOWANCE",
        code: "ALLOW_ROOM",
        amount: -240,
        reason_code: "GUEST_COMPLAINT",
        tax_breakdown: calculateTurkishTaxBreakdown(-240, 0.1, 0.02),
      }),
      // Nakit + POS Tahsilat
      makeEntry({
        entry_id: "T_PAY_CASH",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "PAYMENT",
        code: "CASH_IN",
        amount: -1500,
        shift_id: "SHF_1",
        payment_channel: "CASH",
      }),
      makeEntry({
        entry_id: "T_PAY_POS",
        folio_id: "F_H",
        folio_type: "HOUSE",
        entry_type: "PAYMENT",
        code: "POS_CC",
        amount: -500,
        shift_id: "SHF_1",
        payment_channel: "POS_TERMINAL",
        pos_terminal_id: "POS-01",
      }),
      // Guest -> City Ledger (Krediye Kaldırma)
      makeEntry({
        entry_id: "T_TRF_OUT",
        folio_id: "F_G",
        folio_type: "GUEST",
        entry_type: "TRANSFER",
        code: "CITY_LEDGER_TRF",
        amount: -3000,
      }),
      makeEntry({
        entry_id: "T_TRF_IN",
        folio_id: "F_C",
        folio_type: "CITY",
        entry_type: "TRANSFER",
        code: "CITY_LEDGER_TRF",
        amount: 3000,
      }),
    ];

    const tb = computeTrialBalance({
      businessDate: "2026-12-28",
      openingTotals: opening,
      todayEntries,
      allEntriesUpToToday: [...openingEntries, ...todayEntries],
    });

    assert.equal(tb.isBalanced, true);
    assert.equal(tb.diff, 0);
    // Net gelir & vergi = 2240 + 400 - 400 + 300 - 240 = 2300
    assert.equal(tb.todayNetRevenueAndTax, 2300);
    // Net tahsilat = 1500 + 500 = 2000
    assert.equal(tb.todayNetPayments, 2000);
    // Kapanış toplam = 10000 + 2300 - 2000 = 10300
    assert.equal(tb.actualClosingTotals.total, 10300);
    assert.equal(tb.actualClosingTotals.house, 0);
    assert.equal(tb.actualClosingTotals.city, 5500);
    assert.equal(tb.actualClosingTotals.deposit, -3000);
    assert.equal(tb.actualClosingTotals.guest, 7800);
  });
});
