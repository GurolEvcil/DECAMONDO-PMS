export interface KasaWindowBalancesMap {
  1: number;
  2: number;
  3: number;
  4: number;
}

export interface KasaReservationBalanceLike {
  totalAmount?: number;
  paidAmount?: number;
  paymentStatus?: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" | string;
  kasaSyncActive?: boolean;
  kasaTotalChargesTry?: number;
  kasaTotalPaymentsTry?: number;
  kasaNetBalanceTry?: number;
  kasaWindowBalances?: Partial<Record<1 | 2 | 3 | 4 | "1" | "2" | "3" | "4", number>>;
}

export interface EffectiveReservationBalance {
  source: "KASA" | "LEGACY";
  totalChargesTry: number;
  totalPaymentsTry: number;
  netBalanceTry: number;
  remainingTry: number;
  paymentStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI";
  windowBalances: KasaWindowBalancesMap;
  openWindows: Array<{ windowNo: 1 | 2 | 3 | 4; balanceTry: number }>;
  hasLegacySyncMismatch: boolean;
  legacyRemainingTry: number;
  syncDiffTry: number;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function derivePaymentStatusFromKasa(
  totalChargesTry: number,
  totalPaymentsTry: number,
  netBalanceTry: number
): "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" {
  const charges = round2(totalChargesTry);
  const payments = round2(Math.abs(totalPaymentsTry));
  const net = round2(netBalanceTry);
  if (charges <= 0.005 && net <= 0.005) return "ODENDI";
  if (net <= 0.005) return "ODENDI";
  if (payments > 0.005) return "KISMI_ODENDI";
  return "ODENMEDI";
}

export function getEffectiveReservationBalance(
  res: KasaReservationBalanceLike | null | undefined,
  kasaSummaryOverride?: {
    totalChargesTry: number;
    totalPaymentsTry: number;
    netBalanceTry: number;
    windowBalances?: Partial<Record<1 | 2 | 3 | 4, number>>;
  } | null
): EffectiveReservationBalance {
  const legacyTotal = round2(Number(res?.totalAmount) || 0);
  const legacyPaid = round2(Number(res?.paidAmount) || 0);
  const legacyRemaining = round2(Math.max(0, legacyTotal - legacyPaid));

  const useKasa = Boolean(kasaSummaryOverride || res?.kasaSyncActive);
  if (useKasa) {
    const charges = round2(
      kasaSummaryOverride ? kasaSummaryOverride.totalChargesTry : Number(res?.kasaTotalChargesTry) || 0
    );
    const payments = round2(
      kasaSummaryOverride ? kasaSummaryOverride.totalPaymentsTry : Number(res?.kasaTotalPaymentsTry) || 0
    );
    const net = round2(
      kasaSummaryOverride ? kasaSummaryOverride.netBalanceTry : Number(res?.kasaNetBalanceTry) || 0
    );
    const rawWins = kasaSummaryOverride?.windowBalances || res?.kasaWindowBalances || {};
    const windowBalances: KasaWindowBalancesMap = {
      1: round2(Number((rawWins as Record<string, unknown>)[1] ?? (rawWins as Record<string, unknown>)["1"] ?? 0)),
      2: round2(Number((rawWins as Record<string, unknown>)[2] ?? (rawWins as Record<string, unknown>)["2"] ?? 0)),
      3: round2(Number((rawWins as Record<string, unknown>)[3] ?? (rawWins as Record<string, unknown>)["3"] ?? 0)),
      4: round2(Number((rawWins as Record<string, unknown>)[4] ?? (rawWins as Record<string, unknown>)["4"] ?? 0)),
    };
    const openWindows = ([1, 2, 3, 4] as const)
      .filter((w) => Math.abs(windowBalances[w]) >= 0.005)
      .map((w) => ({ windowNo: w, balanceTry: windowBalances[w] }));

    const remainingTry = round2(Math.max(0, net));
    const syncDiffTry = round2(remainingTry - legacyRemaining);
    const hasLegacySyncMismatch = Math.abs(syncDiffTry) >= 1;

    return {
      source: "KASA",
      totalChargesTry: charges,
      totalPaymentsTry: payments,
      netBalanceTry: net,
      remainingTry,
      paymentStatus: derivePaymentStatusFromKasa(charges, payments, net),
      windowBalances,
      openWindows,
      hasLegacySyncMismatch,
      legacyRemainingTry: legacyRemaining,
      syncDiffTry,
    };
  }

  const legacyStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" =
    res?.paymentStatus === "ODENDI" || (legacyTotal > 0 && legacyRemaining <= 0.005)
      ? "ODENDI"
      : res?.paymentStatus === "KISMI_ODENDI" || legacyPaid > 0.005
        ? "KISMI_ODENDI"
        : "ODENMEDI";

  return {
    source: "LEGACY",
    totalChargesTry: legacyTotal,
    totalPaymentsTry: legacyPaid,
    netBalanceTry: legacyRemaining,
    remainingTry: legacyRemaining,
    paymentStatus: legacyStatus,
    windowBalances: { 1: 0, 2: legacyRemaining, 3: 0, 4: 0 },
    openWindows: legacyRemaining >= 0.005 ? [{ windowNo: 2, balanceTry: legacyRemaining }] : [],
    hasLegacySyncMismatch: false,
    legacyRemainingTry: legacyRemaining,
    syncDiffTry: 0,
  };
}

export interface LiveRoomFolioSummary {
  upperChargesTl: number;
  upperPaidTl: number;
  upperBalanceTl: number;
  lowerChargesTl: number;
  lowerPaidTl: number;
  lowerBalanceTl: number;
  totalChargesTl: number;
  totalPaidTl: number;
  totalRemainingTl: number;
  paymentStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI";
}

export function getLowerPostTlAmount(
  entry: {
    amount?: number;
    eurAmount?: number;
    serviceNote?: string;
  },
  latestEodEurRateInput: number,
  isCheckedOut: boolean
): number {
  const latestEodEurRate =
    Number.isFinite(latestEodEurRateInput) && latestEodEurRateInput > 0
      ? latestEodEurRateInput
      : 36.5;
  let eurVal =
    typeof entry.eurAmount === "number" && entry.eurAmount > 0 ? entry.eurAmount : 0;
  if (eurVal <= 0 && typeof entry.serviceNote === "string") {
    const match = entry.serviceNote.match(/\((\d+(?:[.,]\d+)?)\s*€\)/i);
    eurVal = match ? Number(match[1].replace(",", ".")) || 0 : 0;
  }
  if (eurVal > 0 && !isCheckedOut) {
    return Math.round(eurVal * latestEodEurRate);
  }
  return Number(entry.amount) || 0;
}

/**
 * Tek gerçeklik kaynağı (SSOT): Oda Operasyon Kartı'ndaki Üst Folyo (1. Kişi + bölünmüşler)
 * ve Alt Folyo (1. Kişi + bölünmüşler) bakiyelerini birebir aynı formülle hesaplar.
 * DUE_OUTS tablosu, Oda Operasyon Kartı alt çubuğu ve Check-Out kilidi bu fonksiyonu kullanır.
 */
export function computeLiveRoomFolioSummary(
  res: {
    lifecycle?: string;
    accommodationType?: string;
    dailyRatesEUR?: Record<string, number | string>;
    postedNights?: string[];
    upperFolioSplits?: Array<{ id: string }>;
    lowerFolioSplits?: Array<{ id: string }>;
    upperNightSplits?: Record<string, string>;
    checkInRates?: { EUR?: number } | null;
    checkInPayment?: { tlAmount?: number; tlEquivalent?: number } | null;
    upperPayments?: Array<{ tlAmount?: number; tlEquivalent?: number }>;
    extraCharges?: Array<{
      amount?: number;
      eurAmount?: number;
      serviceNote?: string;
      splitOwner?: string;
      isPayment?: boolean;
      voided?: boolean;
    }>;
  },
  systemToday: string,
  latestEodEurRateInput: number
): LiveRoomFolioSummary {
  const latestEodEurRate =
    Number.isFinite(latestEodEurRateInput) && latestEodEurRateInput > 0
      ? latestEodEurRateInput
      : 36.5;
  const upperEurRate =
    Number(res.checkInRates?.EUR) > 0 ? Number(res.checkInRates!.EUR) : latestEodEurRate;
  const isDayUse = (res.accommodationType || "").toUpperCase() === "DAY_USE";
  const isCheckedOut = res.lifecycle === "CHECKED_OUT";
  const postedSet = new Set(res.postedNights || []);

  const validUpperSplitIds = new Set<string>([
    "MAIN",
    ...(res.upperFolioSplits || []).map((s) => s.id),
  ]);
  const validLowerSplitIds = new Set<string>([
    "MAIN",
    ...(res.lowerFolioSplits || []).map((s) => s.id),
  ]);

  // 1. ÜST FOLYO (Ana + tüm aktif bölünmüş sütunlar)
  const dailyEntries = Object.entries(res.dailyRatesEUR || {}).filter(([dateISO]) => {
    const owner = res.upperNightSplits?.[dateISO] || "MAIN";
    if (!validUpperSplitIds.has(owner)) return false;
    if (dateISO.includes("|")) return true;
    const d = dateISO.split("#")[0].split("|")[0];
    if (isDayUse) return d <= systemToday;
    return d < systemToday || postedSet.has(d);
  });
  const upperChargesTl = Math.round(
    dailyEntries.reduce((acc, [, eur]) => acc + (Number(eur) || 0), 0) * upperEurRate
  );
  const checkInPaidTl =
    Number(res.checkInPayment?.tlAmount ?? res.checkInPayment?.tlEquivalent) || 0;
  const upperPaymentsTl = (res.upperPayments || []).reduce(
    (acc, p) => acc + (Number(p.tlAmount ?? p.tlEquivalent) || 0),
    0
  );
  const upperPaidTl = round2(checkInPaidTl + upperPaymentsTl);
  const upperBalanceTl = Math.max(0, round2(upperChargesTl - upperPaidTl));

  // 2. ALT FOLYO (Ana + tüm aktif bölünmüş sütunlar)
  const activeExtras = (res.extraCharges || []).filter(
    (e) => !e.voided && validLowerSplitIds.has(e.splitOwner || "MAIN")
  );
  const lowerChargesTl = round2(
    activeExtras
      .filter((e) => !e.isPayment && (Number(e.amount) || 0) >= 0)
      .reduce(
        (acc, e) => acc + getLowerPostTlAmount(e, latestEodEurRate, isCheckedOut),
        0
      )
  );
  const lowerPaidTl = round2(
    activeExtras
      .filter((e) => Boolean(e.isPayment) || (Number(e.amount) || 0) < 0)
      .reduce((acc, e) => acc + Math.abs(Number(e.amount) || 0), 0)
  );
  const lowerBalanceTl = Math.max(0, round2(lowerChargesTl - lowerPaidTl));

  const totalChargesTl = round2(upperChargesTl + lowerChargesTl);
  const totalPaidTl = round2(upperPaidTl + lowerPaidTl);
  const totalRemainingTl = round2(upperBalanceTl + lowerBalanceTl);
  const paymentStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" =
    totalRemainingTl <= 0.01
      ? "ODENDI"
      : totalPaidTl > 0.01
        ? "KISMI_ODENDI"
        : "ODENMEDI";

  return {
    upperChargesTl,
    upperPaidTl,
    upperBalanceTl,
    lowerChargesTl,
    lowerPaidTl,
    lowerBalanceTl,
    totalChargesTl,
    totalPaidTl,
    totalRemainingTl,
    paymentStatus,
  };
}
