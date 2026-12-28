// ============================================================================
// DECAMONDO-PMS — KASA SAF MATEMATİK, VERGİ, KUR VE MİZAN MOTORU
// Yan etkisiz (pure), Firebase bağımsız, 2 ondalık kuruş hassasiyetli hesaplama
// ============================================================================

import {
  KASA_CURRENCIES,
  type CashierShift,
  type CashMovement,
  type CurrencyAmountMap,
  type FolioWindowNo,
  type KasaCurrency,
  type KasaFolio,
  type KasaLedgerEntry,
  type KasaTaxBreakdown,
  type LedgerTotalsSnapshot,
  type TrialBalanceReport,
} from "../types/kasa";

/** Kuruş hassasiyetinde yuvarlama (IEEE-754 kayan nokta sapmasını önler) */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 4 ondalık döviz kuru yuvarlaması */
export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function zeroCurrencyMap(): CurrencyAmountMap {
  return { TRY: 0, EUR: 0, USD: 0, GBP: 0 };
}

/**
 * Vergi dahil brüt TRY tutarından Türkiye vergi kırılımını hesaplar.
 * Örn: Konaklama = %10 KDV + %2 Konaklama Vergisi => bölen = 1.12
 * ±0.01 TL yuvarlama farkı matrah (net_amount) üzerinde dengelenir.
 */
export function calculateTurkishTaxBreakdown(
  grossTry: number,
  vatRate: number,
  accTaxRate: number
): KasaTaxBreakdown {
  const gross = round2(grossTry);
  const safeVatRate = Number.isFinite(vatRate) && vatRate > 0 ? vatRate : 0;
  const safeAccRate = Number.isFinite(accTaxRate) && accTaxRate > 0 ? accTaxRate : 0;

  if (gross === 0 || (safeVatRate === 0 && safeAccRate === 0)) {
    return {
      net_amount: gross,
      vat_rate: safeVatRate,
      vat_amount: 0,
      accommodation_tax_rate: safeAccRate,
      accommodation_tax_amount: 0,
      gross_amount: gross,
    };
  }

  const divisor = 1 + safeVatRate + safeAccRate;
  const rawNet = gross / divisor;
  const vatAmount = round2(rawNet * safeVatRate);
  const accTaxAmount = round2(rawNet * safeAccRate);
  // Kuruş denkliği: Net + KDV + KV === Brüt
  const netAmount = round2(gross - vatAmount - accTaxAmount);

  return {
    net_amount: netAmount,
    vat_rate: safeVatRate,
    vat_amount: vatAmount,
    accommodation_tax_rate: safeAccRate,
    accommodation_tax_amount: accTaxAmount,
    gross_amount: gross,
  };
}

/** Kur kilidiyle TRY temel para birimine çevirir */
export function convertToTryLocked(
  amount: number,
  currency: KasaCurrency,
  fxRate: number
): number {
  if (currency === "TRY") return round2(amount);
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw new Error(`Geçersiz döviz kuru (${currency}): ${fxRate}`);
  }
  return round2(amount * fxRate);
}

/**
 * Kur farkı (Kambiyo Kârı 646 / Kambiyo Zararı 656) hesaplar.
 * Pozitif fark => 646 Kambiyo Kârı, Negatif fark => 656 Kambiyo Zararı
 */
export function calculateFxGainLoss(
  foreignAmount: number,
  originalFxRate: number,
  settlementFxRate: number
): { fxDiffTry: number; accountCode: "646" | "656" | null } {
  const originalTry = round2(foreignAmount * originalFxRate);
  const settledTry = round2(foreignAmount * settlementFxRate);
  const fxDiffTry = round2(settledTry - originalTry);

  if (Math.abs(fxDiffTry) < 0.005) {
    return { fxDiffTry: 0, accountCode: null };
  }
  return {
    fxDiffTry,
    accountCode: fxDiffTry > 0 ? "646" : "656",
  };
}

const MASKED_CARD_REGEX = /^\*{4} \*{4} \*{4} \d{4}$/;
const FORBIDDEN_PCI_KEYS = new Set([
  "cvv",
  "cvc",
  "cvv2",
  "cvc2",
  "pan",
  "cardnumber",
  "card_number",
  "securitycode",
  "security_code",
  "trackdata",
  "track_data",
  "pin",
]);

/**
 * PCI-DSS kart maskeleme doğrulaması.
 * Boş ise null döner; son 4 hane veya maskeli format kabul edilir.
 * Ham kart numarası (12+ rakam) yalnızca maskelenerek saklanır.
 */
export function maskAndValidateCardNumber(
  input?: string | null
): string | null {
  if (input == null) return null;
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  if (MASKED_CARD_REGEX.test(trimmed)) return trimmed;

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 4) {
    return `**** **** **** ${digits}`;
  }
  if (digits.length >= 12 && digits.length <= 19) {
    return `**** **** **** ${digits.slice(-4)}`;
  }

  throw new Error(
    "PCI-DSS: Kart bilgisi yalnızca maskeli ('**** **** **** 1234') veya son 4 hane olarak girilebilir."
  );
}

/** PCI-DSS: Yasaklı gizli kart alanlarının payload içinde bulunmasını engeller */
const PCI_FREE_TEXT_KEYS = new Set([
  "description",
  "reason",
  "reason_detail",
  "variance_reason",
  "doc_no",
  "title",
  "cancel_reason",
  "notes",
  "note",
  "card_masked",
]);

const UNMASKED_PAN_REGEX = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/;

export function assertNoPciSecrets(payload: Record<string, unknown>): void {
  for (const [key, val] of Object.entries(payload)) {
    const lowerKey = key.trim().toLowerCase();
    if (FORBIDDEN_PCI_KEYS.has(lowerKey)) {
      throw new Error(
        `PCI-DSS ihlali: '${key}' alanı sisteme kaydedilemez veya loglanamaz.`
      );
    }
    if (
      PCI_FREE_TEXT_KEYS.has(lowerKey) &&
      typeof val === "string" &&
      !val.includes("*") &&
      UNMASKED_PAN_REGEX.test(val)
    ) {
      throw new Error(
        `PCI-DSS ihlali: '${key}' alanında maskesiz kart numarası (PAN) tespit edildi.`
      );
    }
  }
}

/** Kör sayım küpür dökümünden toplam nakit tutarını hesaplar */
export function computeDenominationTotal(
  breakdown: Record<string, number>
): number {
  let sum = 0;
  for (const [denomStr, countRaw] of Object.entries(breakdown)) {
    const denom = Number(denomStr);
    const count = Number(countRaw);
    if (!Number.isFinite(denom) || denom <= 0) continue;
    if (!Number.isFinite(count) || count <= 0) continue;
    sum += denom * Math.floor(count);
  }
  return round2(sum);
}

/** Bir folyonun hareketlerinden pencere ve döviz bazlı dinamik bakiye üretir */
export function computeFolioBalances(entries: KasaLedgerEntry[]): {
  totalTry: number;
  byWindow: Record<FolioWindowNo, number>;
  byCurrency: CurrencyAmountMap;
} {
  let totalTry = 0;
  const byWindow: Record<FolioWindowNo, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const byCurrency = zeroCurrencyMap();

  for (const e of entries) {
    totalTry = round2(totalTry + e.base_amount);
    const win = e.window_no;
    byWindow[win] = round2(byWindow[win] + e.base_amount);
    if (e.currency in byCurrency) {
      byCurrency[e.currency] = round2(byCurrency[e.currency] + e.amount);
    }
  }

  return { totalTry, byWindow, byCurrency };
}

/**
 * FAZ 1 §1.3 Dinamik Ön Kasa Teorik Bakiyesi:
 * Teorik Nakit(c) = Float(c) + Nakit Tahsilat(c) + Döviz Alış Girişi(c)
 *                   - Nakit İade(c) - Paid-Out(c) - Onaylı Masraf(c) - Döviz Satış Çıkışı(c)
 */
export function computeShiftTheoreticalCash(
  shift: CashierShift,
  entries: KasaLedgerEntry[],
  movements: CashMovement[]
): {
  theoreticalCashByCurrency: CurrencyAmountMap;
  dropNetByCurrency: CurrencyAmountMap;
  posTotalsByTerminal: Record<string, number>;
  virtualPosTotalTry: number;
  bankTotalTry: number;
} {
  const theoreticalCashByCurrency = zeroCurrencyMap();
  const posTotalsByTerminal: Record<string, number> = {};
  let virtualPosTotalTry = 0;
  let bankTotalTry = 0;

  // 1. Açılış sabit avansı (Float)
  for (const cur of KASA_CURRENCIES) {
    theoreticalCashByCurrency[cur] = round2(
      Number(shift.opening_float_by_currency?.[cur] || 0)
    );
  }

  // 2. Vardiya içi folyo/tahsilat hareketleri
  for (const e of entries) {
    if (e.shift_id !== shift.shift_id) continue;

    if (e.payment_channel === "CASH") {
      // Tahsilat: amount < 0 => kasaya giriş (+|amount|)
      // İade / Paid-Out / Tahsilat Void: amount > 0 => kasadan çıkış (-amount)
      const deltaCash = -e.amount;
      theoreticalCashByCurrency[e.currency] = round2(
        theoreticalCashByCurrency[e.currency] + deltaCash
      );
    } else if (e.payment_channel === "POS_TERMINAL") {
      const terminalId = e.pos_terminal_id || "POS-GENEL";
      // Tahsilat negatif yazıldığından terminal toplamına -base_amount (pozitif ciro) eklenir
      posTotalsByTerminal[terminalId] = round2(
        (posTotalsByTerminal[terminalId] || 0) + -e.base_amount
      );
    } else if (e.payment_channel === "VIRTUAL_POS") {
      virtualPosTotalTry = round2(virtualPosTotalTry + -e.base_amount);
    } else if (e.payment_channel === "BANK") {
      bankTotalTry = round2(bankTotalTry + -e.base_amount);
    }
  }

  // 3. Vardiya içi fiziki nakit hareketleri (Döviz alış/satış, onaylı masraf)
  // FLOAT_IN açılış avansını zaten opening_float_by_currency içerdiği için tekrar eklenmez.
  for (const m of movements) {
    if (m.shift_id !== shift.shift_id) continue;
    const amt = round2(Math.abs(m.amount));

    if (m.type === "FX_BUY") {
      // Kasaya döviz girişi (+currency, -counter_currency)
      theoreticalCashByCurrency[m.currency] = round2(
        theoreticalCashByCurrency[m.currency] + amt
      );
      if (m.counter_currency && m.counter_amount != null) {
        theoreticalCashByCurrency[m.counter_currency] = round2(
          theoreticalCashByCurrency[m.counter_currency] - Math.abs(m.counter_amount)
        );
      }
    } else if (m.type === "FX_SELL") {
      // Kasadan döviz çıkışı (-currency, +counter_currency)
      theoreticalCashByCurrency[m.currency] = round2(
        theoreticalCashByCurrency[m.currency] - amt
      );
      if (m.counter_currency && m.counter_amount != null) {
        theoreticalCashByCurrency[m.counter_currency] = round2(
          theoreticalCashByCurrency[m.counter_currency] + Math.abs(m.counter_amount)
        );
      }
    } else if (m.type === "EXPENSE") {
      theoreticalCashByCurrency[m.currency] = round2(
        theoreticalCashByCurrency[m.currency] - amt
      );
    }
  }

  // 4. Net zarf devir tutarı (Sabit avans kasada bırakılır)
  const dropNetByCurrency = zeroCurrencyMap();
  for (const cur of KASA_CURRENCIES) {
    const floatAmt = round2(Number(shift.opening_float_by_currency?.[cur] || 0));
    dropNetByCurrency[cur] = round2(theoreticalCashByCurrency[cur] - floatAmt);
  }

  return {
    theoreticalCashByCurrency,
    dropNetByCurrency,
    posTotalsByTerminal,
    virtualPosTotalTry,
    bankTotalTry,
  };
}

/** Verilen kayıt listesinden 4 alt defter (Guest, City, Deposit, House) toplamlarını hesaplar */
export function computeLedgerTotalsSnapshot(
  entries: KasaLedgerEntry[]
): LedgerTotalsSnapshot {
  let guest = 0;
  let city = 0;
  let deposit = 0;
  let house = 0;

  for (const e of entries) {
    if (e.folio_type === "GUEST") guest = round2(guest + e.base_amount);
    else if (e.folio_type === "CITY") city = round2(city + e.base_amount);
    else if (e.folio_type === "DEPOSIT") deposit = round2(deposit + e.base_amount);
    else if (e.folio_type === "HOUSE") house = round2(house + e.base_amount);
  }

  return {
    guest,
    city,
    deposit,
    house,
    total: round2(guest + city + deposit + house),
  };
}

/**
 * FAZ 1 §5.3 Günlük Mizan (Trial Balance) Matematiksel Denkliği:
 * Açılış Alacakları(t-1) + Bugünkü Net Gelir & Vergi(t) - Bugünkü Net Tahsilat(t)
 *   === Guest(t) + City(t) + Deposit(t) + House(t)
 * İç TRANSFER kayıtları çift taraflı (+X / -X) yazıldığından toplam mizanı değiştirmez.
 */
export function computeTrialBalance(params: {
  businessDate: string;
  openingTotals: LedgerTotalsSnapshot;
  todayEntries: KasaLedgerEntry[];
  allEntriesUpToToday: KasaLedgerEntry[];
}): TrialBalanceReport {
  let todayNetRevenueAndTax = 0;
  let todayNetVat = 0;
  let todayNetAccommodationTax = 0;
  let todayNetPayments = 0;
  let todayFxDiffTotal = 0;

  for (const e of params.todayEntries) {
    todayFxDiffTotal = round2(todayFxDiffTotal + (e.fx_diff_amount || 0));

    if (e.entry_type === "TRANSFER") {
      // Çift taraflı transfer net gelir veya tahsilat değildir; ancak toplam farka 0 etki eder
      continue;
    }

    const isPaymentSide =
      e.entry_type === "PAYMENT" ||
      e.entry_type === "REFUND" ||
      (e.entry_type === "VOID" && e.payment_channel !== "NONE");

    if (isPaymentSide) {
      // PAYMENT negatif base_amount => tahsilat pozitif olarak düşülür
      todayNetPayments = round2(todayNetPayments + -e.base_amount);
    } else {
      // CHARGE, PAID_OUT, ALLOWANCE, CORRECTION ve gelir/borç VOID satırları
      todayNetRevenueAndTax = round2(todayNetRevenueAndTax + e.base_amount);
      todayNetVat = round2(todayNetVat + (e.tax_breakdown?.vat_amount || 0));
      todayNetAccommodationTax = round2(
        todayNetAccommodationTax +
          (e.tax_breakdown?.accommodation_tax_amount || 0)
      );
    }
  }

  const expectedClosingTotal = round2(
    params.openingTotals.total + todayNetRevenueAndTax - todayNetPayments
  );
  const actualClosingTotals = computeLedgerTotalsSnapshot(
    params.allEntriesUpToToday
  );
  const diff = round2(actualClosingTotals.total - expectedClosingTotal);

  return {
    businessDate: params.businessDate,
    openingTotals: params.openingTotals,
    todayNetRevenueAndTax,
    todayNetVat,
    todayNetAccommodationTax,
    todayNetPayments,
    todayFxDiffTotal,
    expectedClosingTotal,
    actualClosingTotals,
    diff,
    isBalanced: Math.abs(diff) < 0.005,
  };
}

/** Departman koduna göre folyonun otomatik yönlendirme (Routing) hedefini çözer */
export function resolveRoutedTarget(
  deptCode: string,
  defaultWindow: FolioWindowNo,
  folio: KasaFolio
): { folioId: string; windowNo: FolioWindowNo } {
  const rules = Array.isArray(folio.routing_rules) ? folio.routing_rules : [];
  const exact = rules.find((r) => r.dept_code === deptCode);
  const wildcard = rules.find((r) => r.dept_code === "*");
  const matched = exact || wildcard;

  if (matched) {
    return {
      folioId: matched.target_folio_id || folio.folio_id,
      windowNo: matched.target_window_no,
    };
  }
  return {
    folioId: folio.folio_id,
    windowNo: defaultWindow,
  };
}
