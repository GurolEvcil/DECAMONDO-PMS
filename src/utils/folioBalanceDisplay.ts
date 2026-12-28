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
