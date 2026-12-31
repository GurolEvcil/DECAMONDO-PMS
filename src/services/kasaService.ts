// ============================================================================
// DECAMONDO-PMS — KASA & ÖN BÜRO FİNANS SERVİS KATMANI (FIRESTORE)
// Atomik işlemler (runTransaction), Idempotency, Append-Only, Kur Kilidi,
// Türkiye Vergi Motoru, Blind Drop Vardiya Kapanışı ve Night Audit
// ============================================================================

import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  DEFAULT_FOLIO_WINDOWS,
  DEFAULT_KASA_DEPARTMENT_CODES,
  KASA_CURRENCIES,
  KASA_ROLE_CAPABILITIES,
  type CashMovement,
  type CashierShift,
  type CurrencyAmountMap,
  type FolioPayerType,
  type FolioRoutingRule,
  type FolioType,
  type FolioWindowNo,
  type FxRateSource,
  type KasaAuditActionType,
  type KasaAuditLog,
  type KasaBusinessDate,
  type KasaCurrency,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFolioWindow,
  type KasaFxRate,
  type KasaInvoice,
  type KasaInvoiceType,
  type KasaLedgerEntry,
  type KasaRole,
  type LedgerEntryType,
  type LedgerPaymentChannel,
  type LedgerTotalsSnapshot,
  type NightAuditPreCheckItem,
  type NightAuditPreCheckResult,
  type ShiftReconciliation,
  type TrialBalanceReport,
  type VarianceType,
} from "../types/kasa";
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
  round4,
  zeroCurrencyMap,
} from "./kasaMathEngine";

// ============================================================================
// ORTAK YARDIMCILAR
// ============================================================================

export function createIdempotencyKey(prefix = "KSA"): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9_-]/gi, "").toUpperCase() || "KSA";
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${rand}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getDeviceInfo(): string {
  if (typeof navigator === "undefined") return "server";
  return (navigator.userAgent || "browser").slice(0, 180);
}

function addDaysISO(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export interface KasaActor {
  uid: string;
  email: string;
  name: string;
  role: KasaRole;
}

function buildAuditDoc(params: {
  businessDate: string;
  actionType: KasaAuditActionType;
  entityType: string;
  entityId: string;
  actor: KasaActor;
  approverUid?: string | null;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  reason?: string | null;
}): KasaAuditLog {
  const logId = createIdempotencyKey("AUD");
  return {
    log_id: logId,
    business_date: params.businessDate,
    action_type: params.actionType,
    entity_type: params.entityType,
    entity_id: params.entityId,
    actor_uid: params.actor.uid,
    actor_email: params.actor.email,
    actor_role: params.actor.role,
    approver_uid: params.approverUid || null,
    device_info: getDeviceInfo(),
    before_snapshot: params.beforeSnapshot || null,
    after_snapshot: params.afterSnapshot || null,
    reason: params.reason || null,
    created_at: nowIso(),
  };
}

function zeroTotals(): LedgerTotalsSnapshot {
  return { guest: 0, city: 0, deposit: 0, house: 0, total: 0 };
}

function resolveFxRateValue(
  fxRates: KasaFxRate[],
  businessDate: string,
  currency: KasaCurrency,
  mode: "BUY" | "SELL" | "CB" = "CB"
): number {
  if (currency === "TRY") return 1;
  const row =
    fxRates.find(
      (r) => r.business_date === businessDate && r.currency_code === currency
    ) ||
    fxRates.find((r) => r.currency_code === currency);
  if (!row) {
    const fallbackMap: Record<KasaCurrency, number> = {
      TRY: 1,
      EUR: 38.5,
      USD: 35.5,
      GBP: 45.0,
    };
    return fallbackMap[currency] || 1;
  }
  const rate =
    mode === "BUY" ? row.buy_rate : mode === "SELL" ? row.sell_rate : row.cb_rate;
  if (!Number.isFinite(rate) || rate <= 0) {
    return currency === "EUR" ? 38.5 : currency === "USD" ? 35.5 : currency === "GBP" ? 45.0 : 1;
  }
  return round4(rate);
}

// ============================================================================
// KURULUM (BOOTSTRAP) & GERÇEK ZAMANLI DİNLEYİCİLER
// ============================================================================

export async function ensureDefaultKasaSetup(params: {
  businessDate: string;
  actorUid: string;
  fxRatesFromPms?: Partial<Record<KasaCurrency, number>>;
  fxSource?: FxRateSource;
}): Promise<void> {
  const bDateRef = doc(db, "business_dates", params.businessDate);
  const bDateSnap = await getDoc(bDateRef);
  const batch = writeBatch(db);
  let hasWrites = false;

  if (!bDateSnap.exists()) {
    const newDay: KasaBusinessDate = {
      date: params.businessDate,
      status: "OPEN",
      opened_at: nowIso(),
      closed_at: null,
      audit_run_by: null,
      opening_ledger_totals: zeroTotals(),
      closing_ledger_totals: null,
      trial_balance_diff: 0,
    };
    batch.set(bDateRef, { ...newDay, _serverAt: serverTimestamp() });
    hasWrites = true;
  }

  // Varsayılan Türkiye TDHP departman kodları (eksik olanları ekle)
  const deptSnap = await getDocs(collection(db, "departments_and_codes"));
  const existingCodes = new Set(deptSnap.docs.map((d) => d.id));
  for (const codeItem of DEFAULT_KASA_DEPARTMENT_CODES) {
    if (!existingCodes.has(codeItem.code)) {
      batch.set(doc(db, "departments_and_codes", codeItem.code), codeItem);
      hasWrites = true;
    }
  }

  // Günlük kur tablosunu PMS kurlarından doldur (eksik olanları)
  const tryRateRef = doc(db, "fx_rates", `${params.businessDate}_TRY`);
  const trySnap = await getDoc(tryRateRef);
  if (!trySnap.exists()) {
    const tryRow: KasaFxRate = {
      business_date: params.businessDate,
      currency_code: "TRY",
      buy_rate: 1,
      sell_rate: 1,
      cb_rate: 1,
      source: "TCMB",
      updated_by: params.actorUid,
      updated_at: nowIso(),
    };
    batch.set(tryRateRef, tryRow);
    hasWrites = true;
  }

  if (params.fxRatesFromPms) {
    for (const cur of ["EUR", "USD", "GBP"] as const) {
      const val = Number(params.fxRatesFromPms[cur]);
      if (!Number.isFinite(val) || val <= 0) continue;
      const fxRef = doc(db, "fx_rates", `${params.businessDate}_${cur}`);
      const fxSnap = await getDoc(fxRef);
      if (!fxSnap.exists()) {
        const fxRow: KasaFxRate = {
          business_date: params.businessDate,
          currency_code: cur,
          buy_rate: round4(val * 0.999),
          sell_rate: round4(val * 1.001),
          cb_rate: round4(val),
          source: params.fxSource || "TCMB",
          updated_by: params.actorUid,
          updated_at: nowIso(),
        };
        batch.set(fxRef, fxRow);
        hasWrites = true;
      }
    }
  }

  if (hasWrites) {
    await batch.commit();
  }
}

export async function upsertFxRate(params: {
  businessDate: string;
  currency: KasaCurrency;
  buyRate: number;
  sellRate: number;
  cbRate: number;
  source: FxRateSource;
  actor: KasaActor;
}): Promise<void> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canManageConfig) {
    throw new Error("Kur tablosunu güncellemek için Genel Kasa veya Yönetici yetkisi gerekir.");
  }
  const bSnap = await getDoc(doc(db, "business_dates", params.businessDate));
  if (bSnap.exists() && bSnap.data()?.status === "CLOSED") {
    throw new Error("Kapalı iş gününün kur tablosu değiştirilemez.");
  }
  const row: KasaFxRate = {
    business_date: params.businessDate,
    currency_code: params.currency,
    buy_rate: round4(params.buyRate),
    sell_rate: round4(params.sellRate),
    cb_rate: round4(params.cbRate),
    source: params.source,
    updated_by: params.actor.uid,
    updated_at: nowIso(),
  };
  await setDoc(doc(db, "fx_rates", `${params.businessDate}_${params.currency}`), row);
}

export function subscribeBusinessDate(
  businessDate: string,
  onData: (item: KasaBusinessDate | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, "business_dates", businessDate),
    (snap) => onData(snap.exists() ? (snap.data() as KasaBusinessDate) : null),
    onError
  );
}

export function subscribeFxRates(
  businessDate: string,
  onData: (items: KasaFxRate[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "fx_rates"),
    where("business_date", "==", businessDate)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaFxRate)),
    onError
  );
}

export function subscribeDepartmentCodes(
  onData: (items: KasaDepartmentCode[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, "departments_and_codes"),
    (snap) => onData(snap.docs.map((d) => d.data() as KasaDepartmentCode)),
    onError
  );
}

export function subscribeCashierShifts(
  businessDate: string,
  onData: (items: CashierShift[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "cashier_shifts"),
    where("business_date", "==", businessDate),
    orderBy("opened_at", "desc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as CashierShift)),
    onError
  );
}

export function subscribeFolios(
  onData: (items: KasaFolio[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, "folios"), orderBy("updated_at", "desc"));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaFolio)),
    onError
  );
}

export function subscribeLedgerEntriesByDate(
  businessDate: string,
  onData: (items: KasaLedgerEntry[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "ledger_entries"),
    where("business_date", "==", businessDate),
    orderBy("created_at", "asc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaLedgerEntry)),
    onError
  );
}

export function subscribeLedgerEntriesByFolio(
  folioId: string,
  onData: (items: KasaLedgerEntry[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "ledger_entries"),
    where("folio_id", "==", folioId),
    orderBy("created_at", "asc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaLedgerEntry)),
    onError
  );
}

export function subscribeCashMovementsByShift(
  shiftId: string,
  onData: (items: CashMovement[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "cash_movements"),
    where("shift_id", "==", shiftId),
    orderBy("created_at", "asc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as CashMovement)),
    onError
  );
}

export function subscribeShiftReconciliations(
  businessDate: string,
  onData: (items: ShiftReconciliation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "kasa_shift_reconciliations"),
    where("business_date", "==", businessDate),
    orderBy("created_at", "desc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ShiftReconciliation)),
    onError
  );
}

export function subscribeInvoicesByFolio(
  folioId: string,
  onData: (items: KasaInvoice[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "invoices"),
    where("folio_id", "==", folioId),
    orderBy("issued_at", "desc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaInvoice)),
    onError
  );
}

export function subscribeKasaAuditLogs(
  businessDate: string,
  onData: (items: KasaAuditLog[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "kasa_audit_logs"),
    where("business_date", "==", businessDate),
    orderBy("created_at", "desc")
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as KasaAuditLog)),
    onError
  );
}

// ============================================================================
// VARDİYA YÖNETİMİ & KÖR SAYIM (BLIND DROP)
// ============================================================================

export async function openCashierShift(params: {
  businessDate: string;
  actor: KasaActor;
  openingFloat: Partial<CurrencyAmountMap>;
}): Promise<CashierShift> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canOpenCloseShift) {
    throw new Error("Vardiya açma yetkiniz bulunmuyor.");
  }

  const floatMap: CurrencyAmountMap = zeroCurrencyMap();
  for (const cur of KASA_CURRENCIES) {
    const val = Number(params.openingFloat[cur] || 0);
    if (!Number.isFinite(val) || val < 0) {
      throw new Error(`Geçersiz açılış avansı (${cur}).`);
    }
    floatMap[cur] = round2(val);
  }

  const shiftId = createIdempotencyKey(`SHF_${params.businessDate.replace(/-/g, "")}`);
  const activeLockRef = doc(db, "cashier_active_shifts", params.actor.uid);
  const bDateRef = doc(db, "business_dates", params.businessDate);
  const shiftRef = doc(db, "cashier_shifts", shiftId);

  const createdShift = await runTransaction(db, async (tx) => {
    const [bSnap, lockSnap] = await Promise.all([
      tx.get(bDateRef),
      tx.get(activeLockRef),
    ]);

    if (bSnap.exists() && bSnap.data()?.status !== "OPEN") {
      throw new Error("İş günü açık olmadığı için yeni vardiya açılamaz.");
    }
    if (lockSnap.exists() && lockSnap.data()?.shift_id) {
      throw new Error(
        `Açık bir vardiyanız zaten mevcut (${lockSnap.data()?.shift_id}). Yeni vardiya için önce kapatın.`
      );
    }

    const shift: CashierShift = {
      shift_id: shiftId,
      cashier_id: params.actor.uid,
      cashier_name: params.actor.name || params.actor.email,
      business_date: params.businessDate,
      status: "OPEN",
      opening_float_by_currency: floatMap,
      opened_at: nowIso(),
      closed_at: null,
      drop_envelope_no: null,
      verified_by: null,
      verified_at: null,
    };

    tx.set(shiftRef, shift);
    tx.set(activeLockRef, {
      shift_id: shiftId,
      cashier_id: params.actor.uid,
      business_date: params.businessDate,
      opened_at: shift.opened_at,
    });

    for (const cur of KASA_CURRENCIES) {
      if (floatMap[cur] > 0) {
        const movKey = `${shiftId}_FLOAT_${cur}`;
        const mov: CashMovement = {
          movement_id: movKey,
          idempotency_key: movKey,
          shift_id: shiftId,
          business_date: params.businessDate,
          type: "FLOAT_IN",
          currency: cur,
          amount: floatMap[cur],
          counter_currency: null,
          counter_amount: null,
          fx_rate: null,
          doc_no: null,
          description: `Açılış sabit avansı (${cur})`,
          approved_by: null,
          created_by: params.actor.uid,
          created_at: shift.opened_at,
        };
        tx.set(doc(db, "cash_movements", movKey), mov);
      }
    }

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "SHIFT_OPEN",
      entityType: "cashier_shifts",
      entityId: shiftId,
      actor: params.actor,
      afterSnapshot: shift as unknown as Record<string, unknown>,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return shift;
  });

  return createdShift;
}

/**
 * Günlük paylaşımlı Ön Kasa (End of Day'e kadar açık, varsayılan 20.000 TL).
 * O güne ait açık bir kasa zaten varsa onu döndürür; yoksa idempotent olarak açar.
 */
export async function ensureDailyKasaShift(params: {
  businessDate: string;
  actor: KasaActor;
  defaultTryFloat?: number;
}): Promise<CashierShift> {
  const openSnap = await getDocs(
    query(
      collection(db, "cashier_shifts"),
      where("business_date", "==", params.businessDate),
      where("status", "==", "OPEN")
    )
  );
  if (!openSnap.empty) {
    return openSnap.docs[0].data() as CashierShift;
  }

  const dailyId = `DAILY_KASA_${params.businessDate.replace(/-/g, "")}`;
  const shiftRef = doc(db, "cashier_shifts", dailyId);
  const bDateRef = doc(db, "business_dates", params.businessDate);
  const tryFloat = round2(Math.max(0, Number(params.defaultTryFloat ?? 20000)));

  return runTransaction(db, async (tx) => {
    const [bSnap, sSnap] = await Promise.all([
      tx.get(bDateRef),
      tx.get(shiftRef),
    ]);
    if (sSnap.exists()) {
      return sSnap.data() as CashierShift;
    }
    if (bSnap.exists() && bSnap.data()?.status !== "OPEN") {
      throw new Error("İş günü açık olmadığı için günlük kasa başlatılamadı.");
    }

    const openedAt = nowIso();
    const floatMap: CurrencyAmountMap = {
      TRY: tryFloat,
      EUR: 0,
      USD: 0,
      GBP: 0,
    };
    const shift: CashierShift = {
      shift_id: dailyId,
      cashier_id: params.actor.uid,
      cashier_name: `Günlük Kasa (${params.actor.name || params.actor.email})`,
      business_date: params.businessDate,
      status: "OPEN",
      opening_float_by_currency: floatMap,
      opened_at: openedAt,
      closed_at: null,
      drop_envelope_no: null,
      verified_by: null,
      verified_at: null,
    };
    tx.set(shiftRef, shift);

    if (tryFloat > 0) {
      const movKey = `${dailyId}_FLOAT_TRY`;
      const mov: CashMovement = {
        movement_id: movKey,
        idempotency_key: movKey,
        shift_id: dailyId,
        business_date: params.businessDate,
        type: "FLOAT_IN",
        currency: "TRY",
        amount: tryFloat,
        counter_currency: null,
        counter_amount: null,
        fx_rate: null,
        doc_no: null,
        description: `Günlük kasa açılış bakiyesi (${tryFloat.toLocaleString("tr-TR")} TL)`,
        approved_by: null,
        created_by: params.actor.uid,
        created_at: openedAt,
      };
      tx.set(doc(db, "cash_movements", movKey), mov);
    }

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "SHIFT_OPEN",
      entityType: "cashier_shifts",
      entityId: dailyId,
      actor: params.actor,
      afterSnapshot: shift as unknown as Record<string, unknown>,
      reason: `Günlük otomatik kasa açılışı (${tryFloat} TL)`,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return shift;
  });
}

export interface BlindDropInput {
  shiftId: string;
  actor: KasaActor;
  dropEnvelopeNo: string;
  /** Her döviz için küpür/banknot sayım adedi (Örn: { "200": 5, "100": 3 }) */
  cashDenominationsByCurrency: Partial<Record<KasaCurrency, Record<string, number>>>;
  /** Fiziksel POS terminali bazında Z-Raporu toplamları (TRY) */
  posZReportsByTerminal?: Record<string, number>;
  /** Sanal POS Z-Raporu toplamı (TRY) */
  virtualPosCountedTry?: number;
  /** Banka/EFT mutabakat toplamı (TRY) */
  bankCountedTry?: number;
  varianceReason?: string;
  approverId?: string | null;
}

export async function closeCashierShiftBlindDrop(
  params: BlindDropInput
): Promise<{
  shift: CashierShift;
  reconciliations: ShiftReconciliation[];
  hasVariance: boolean;
}> {
  const envelopeNo = params.dropEnvelopeNo.trim();
  if (!envelopeNo) {
    throw new Error("Kör sayım kapanışı için devir zarf/poşet seri numarası zorunludur.");
  }

  // Vardiya içi hareketleri transaction öncesinde oku
  const [entriesSnap, movementsSnap] = await Promise.all([
    getDocs(
      query(collection(db, "ledger_entries"), where("shift_id", "==", params.shiftId))
    ),
    getDocs(
      query(collection(db, "cash_movements"), where("shift_id", "==", params.shiftId))
    ),
  ]);
  const shiftEntries = entriesSnap.docs.map((d) => d.data() as KasaLedgerEntry);
  const shiftMovements = movementsSnap.docs.map((d) => d.data() as CashMovement);

  const shiftRef = doc(db, "cashier_shifts", params.shiftId);

  return runTransaction(db, async (tx) => {
    const shiftSnap = await tx.get(shiftRef);
    if (!shiftSnap.exists()) {
      throw new Error("Vardiya kaydı bulunamadı.");
    }
    const shift = shiftSnap.data() as CashierShift;
    if (shift.status !== "OPEN") {
      throw new Error(`Vardiya zaten kapalı (${shift.status}).`);
    }

    const canOverride =
      KASA_ROLE_CAPABILITIES[params.actor.role].canRunNightAudit ||
      KASA_ROLE_CAPABILITIES[params.actor.role].canApproveVariance;
    if (shift.cashier_id !== params.actor.uid && !canOverride) {
      throw new Error("Yalnızca kendi vardiyanızı kapatabilirsiniz.");
    }

    const expected = computeShiftTheoreticalCash(
      shift,
      shiftEntries,
      shiftMovements
    );

    const recons: ShiftReconciliation[] = [];
    let hasVariance = false;
    const closedAt = nowIso();

    const makeVariance = (
      expectedAmt: number,
      countedAmt: number
    ): { variance: number; type: VarianceType } => {
      const variance = round2(countedAmt - expectedAmt);
      if (Math.abs(variance) < 0.005) {
        return { variance: 0, type: "BALANCED" };
      }
      hasVariance = true;
      return {
        variance,
        type: variance > 0 ? "CASH_OVERAGE" : "CASH_SHORTAGE",
      };
    };

    // 1. Döviz bazlı nakit kör sayım karşılaştırması
    for (const cur of KASA_CURRENCIES) {
      const denomMap = params.cashDenominationsByCurrency[cur] || {};
      const counted = computeDenominationTotal(denomMap);
      const exp = expected.theoreticalCashByCurrency[cur];
      const { variance, type } = makeVariance(exp, counted);

      recons.push({
        recon_id: `${shift.shift_id}_CASH_${cur}`,
        shift_id: shift.shift_id,
        business_date: shift.business_date,
        channel_type: "CASH",
        channel_id: `CASH_${cur}`,
        currency: cur,
        denomination_breakdown: denomMap,
        expected_amount: exp,
        counted_amount: counted,
        variance_amount: variance,
        variance_type: type,
        variance_reason: type !== "BALANCED" ? params.varianceReason?.trim() || null : null,
        approver_id: type !== "BALANCED" ? params.approverId || null : null,
        created_by: params.actor.uid,
        created_at: closedAt,
      });
    }

    // 2. Fiziksel POS terminali bazlı Z-Raporu eşleştirme
    const allTerminals = new Set([
      ...Object.keys(expected.posTotalsByTerminal),
      ...Object.keys(params.posZReportsByTerminal || {}),
    ]);
    for (const termId of allTerminals) {
      const exp = round2(expected.posTotalsByTerminal[termId] || 0);
      const counted = round2(params.posZReportsByTerminal?.[termId] || 0);
      const { variance, type } = makeVariance(exp, counted);
      recons.push({
        recon_id: `${shift.shift_id}_POS_${termId.replace(/[^A-Za-z0-9_-]/g, "_")}`,
        shift_id: shift.shift_id,
        business_date: shift.business_date,
        channel_type: "POS_TERMINAL",
        channel_id: termId,
        currency: "TRY",
        denomination_breakdown: null,
        expected_amount: exp,
        counted_amount: counted,
        variance_amount: variance,
        variance_type: type,
        variance_reason: type !== "BALANCED" ? params.varianceReason?.trim() || null : null,
        approver_id: type !== "BALANCED" ? params.approverId || null : null,
        created_by: params.actor.uid,
        created_at: closedAt,
      });
    }

    // 3. Sanal POS ve Banka/EFT kanalları (hareket veya sayım varsa)
    if (expected.virtualPosTotalTry !== 0 || (params.virtualPosCountedTry || 0) !== 0) {
      const exp = expected.virtualPosTotalTry;
      const counted = round2(params.virtualPosCountedTry || 0);
      const { variance, type } = makeVariance(exp, counted);
      recons.push({
        recon_id: `${shift.shift_id}_VPOS`,
        shift_id: shift.shift_id,
        business_date: shift.business_date,
        channel_type: "VIRTUAL_POS",
        channel_id: "VIRTUAL_POS",
        currency: "TRY",
        denomination_breakdown: null,
        expected_amount: exp,
        counted_amount: counted,
        variance_amount: variance,
        variance_type: type,
        variance_reason: type !== "BALANCED" ? params.varianceReason?.trim() || null : null,
        approver_id: type !== "BALANCED" ? params.approverId || null : null,
        created_by: params.actor.uid,
        created_at: closedAt,
      });
    }

    if (expected.bankTotalTry !== 0 || (params.bankCountedTry || 0) !== 0) {
      const exp = expected.bankTotalTry;
      const counted = round2(params.bankCountedTry || 0);
      const { variance, type } = makeVariance(exp, counted);
      recons.push({
        recon_id: `${shift.shift_id}_BANK`,
        shift_id: shift.shift_id,
        business_date: shift.business_date,
        channel_type: "BANK",
        channel_id: "BANK_EFT",
        currency: "TRY",
        denomination_breakdown: null,
        expected_amount: exp,
        counted_amount: counted,
        variance_amount: variance,
        variance_type: type,
        variance_reason: type !== "BALANCED" ? params.varianceReason?.trim() || null : null,
        approver_id: type !== "BALANCED" ? params.approverId || null : null,
        created_by: params.actor.uid,
        created_at: closedAt,
      });
    }

    // Kasa farkı varsa açıklama ve yönetici onayı zorunludur
    if (hasVariance) {
      if (!params.varianceReason?.trim()) {
        throw new Error(
          "Kasa / POS sayım farkı tespit edildi. Kapanış için fark açıklaması (variance_reason) zorunludur."
        );
      }
      const effectiveApprover =
        params.approverId ||
        (KASA_ROLE_CAPABILITIES[params.actor.role].canApproveVariance
          ? params.actor.uid
          : null);
      if (!effectiveApprover) {
        throw new Error(
          "Kasa / POS farkı için Supervisor, Genel Kasa veya Yönetici onayı zorunludur."
        );
      }
      recons.forEach((r) => {
        if (r.variance_type !== "BALANCED" && !r.approver_id) {
          r.approver_id = effectiveApprover;
        }
      });
    }

    // Tüm mutabakat satırlarını append-only kaydet
    for (const r of recons) {
      tx.set(doc(db, "kasa_shift_reconciliations", r.recon_id), r);
    }

    // Net zarf devri (Sayım - Sabit Avans) hareketlerini yaz
    for (const cur of KASA_CURRENCIES) {
      const cashRecon = recons.find((r) => r.channel_id === `CASH_${cur}`);
      const floatAmt = round2(shift.opening_float_by_currency[cur] || 0);
      const dropAmt = round2((cashRecon?.counted_amount || 0) - floatAmt);
      if (dropAmt > 0) {
        const movKey = `${shift.shift_id}_DROP_${cur}`;
        const mov: CashMovement = {
          movement_id: movKey,
          idempotency_key: movKey,
          shift_id: shift.shift_id,
          business_date: shift.business_date,
          type: "HANDOVER_OUT",
          currency: cur,
          amount: dropAmt,
          counter_currency: null,
          counter_amount: null,
          fx_rate: null,
          doc_no: envelopeNo,
          description: `Vardiya kapanış zarf devri (#${envelopeNo})`,
          approved_by: params.approverId || null,
          created_by: params.actor.uid,
          created_at: closedAt,
        };
        tx.set(doc(db, "cash_movements", movKey), mov);
      }
    }

    const updatedShift: CashierShift = {
      ...shift,
      status: "CLOSED",
      closed_at: closedAt,
      drop_envelope_no: envelopeNo,
    };

    tx.set(shiftRef, updatedShift);
    tx.delete(doc(db, "cashier_active_shifts", shift.cashier_id));

    const audit = buildAuditDoc({
      businessDate: shift.business_date,
      actionType: hasVariance ? "VARIANCE_APPROVAL" : "SHIFT_CLOSE",
      entityType: "cashier_shifts",
      entityId: shift.shift_id,
      actor: params.actor,
      approverUid: params.approverId || null,
      beforeSnapshot: { status: shift.status },
      afterSnapshot: {
        status: "CLOSED",
        drop_envelope_no: envelopeNo,
        hasVariance,
      },
      reason: params.varianceReason || null,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return { shift: updatedShift, reconciliations: recons, hasVariance };
  });
}

export async function verifyShiftHandoverByGeneralCashier(params: {
  shiftId: string;
  actor: KasaActor;
  note?: string;
}): Promise<void> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canVerifyHandover) {
    throw new Error("Vardiya zarfı teslim alma yetkiniz yok (Genel Kasa / Yönetici).");
  }
  const shiftRef = doc(db, "cashier_shifts", params.shiftId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(shiftRef);
    if (!snap.exists()) throw new Error("Vardiya bulunamadı.");
    const shift = snap.data() as CashierShift;
    if (shift.status !== "CLOSED") {
      throw new Error(`Yalnızca CLOSED durumundaki vardiya doğrulanabilir (mevcut: ${shift.status}).`);
    }
    const verifiedAt = nowIso();
    tx.update(shiftRef, {
      status: "VERIFIED",
      verified_by: params.actor.uid,
      verified_at: verifiedAt,
    });

    const movKey = `${shift.shift_id}_GC_IN`;
    const mov: CashMovement = {
      movement_id: movKey,
      idempotency_key: movKey,
      shift_id: shift.shift_id,
      business_date: shift.business_date,
      type: "GENERAL_CASHIER_IN",
      currency: "TRY",
      amount: 0,
      counter_currency: null,
      counter_amount: null,
      fx_rate: null,
      doc_no: shift.drop_envelope_no,
      description:
        params.note?.trim() ||
        `Genel Kasa zarf teslim alındı (#${shift.drop_envelope_no || "-"})`,
      approved_by: params.actor.uid,
      created_by: params.actor.uid,
      created_at: verifiedAt,
    };
    tx.set(doc(db, "cash_movements", movKey), mov);

    const audit = buildAuditDoc({
      businessDate: shift.business_date,
      actionType: "SHIFT_VERIFY",
      entityType: "cashier_shifts",
      entityId: shift.shift_id,
      actor: params.actor,
      approverUid: params.actor.uid,
      beforeSnapshot: { status: "CLOSED" },
      afterSnapshot: { status: "VERIFIED" },
      reason: params.note || null,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);
  });
}

// ============================================================================
// FOLYO YÖNETİMİ & APPEND-ONLY LEDGER İŞLEMLERİ
// ============================================================================

export async function ensureFolioWithWindows(params: {
  folioId: string;
  folioType: FolioType;
  title: string;
  reservationId?: string | null;
  roomNumber?: string | null;
  profileId?: string | null;
  routingRules?: FolioRoutingRule[];
  windowOverrides?: Partial<
    Record<FolioWindowNo, { label?: string; payer_type?: FolioPayerType; payer_entity_id?: string | null; payer_name?: string }>
  >;
}): Promise<KasaFolio> {
  const folioRef = doc(db, "folios", params.folioId);
  const existing = await getDoc(folioRef);
  if (existing.exists()) {
    return existing.data() as KasaFolio;
  }

  const ts = nowIso();
  const folio: KasaFolio = {
    folio_id: params.folioId,
    folio_type: params.folioType,
    reservation_id: params.reservationId || null,
    room_number: params.roomNumber || null,
    profile_id: params.profileId || null,
    title: params.title,
    routing_rules: params.routingRules || [],
    status: "OPEN",
    created_at: ts,
    updated_at: ts,
  };

  const batch = writeBatch(db);
  batch.set(folioRef, folio);
  for (const def of DEFAULT_FOLIO_WINDOWS) {
    const ov = params.windowOverrides?.[def.window_no];
    const win: KasaFolioWindow = {
      window_no: def.window_no,
      label: ov?.label || def.label,
      payer_type: ov?.payer_type || def.payer_type,
      payer_entity_id: ov?.payer_entity_id || null,
      payer_name: ov?.payer_name || "",
      status: "OPEN",
    };
    batch.set(doc(db, "folios", params.folioId, "windows", String(def.window_no)), win);
  }
  await batch.commit();
  return folio;
}

export interface CheckOutGateResult {
  canCheckOut: boolean;
  /** Geriye dönük uyumluluk için totalTry ile aynı */
  balanceTry: number;
  totalTry: number;
  byWindow: Record<FolioWindowNo, number>;
  openWindows: FolioWindowNo[];
  overpaidWindows: FolioWindowNo[];
  hasUninvoicedCharges: boolean;
  blockReason: string | null;
}

/**
 * 4 folyo penceresinin HER BİRİNİ ayrı ayrı 0,00 TL olarak denetler.
 * Toplam 0 olsa bile bir pencere +1000 ve diğer pencere -1000 ise Check-Out BLOKlanır.
 */
export function evaluateCheckOutWindows(
  entries: KasaLedgerEntry[],
  lockedEntryIds: Set<string> = new Set()
): CheckOutGateResult {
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

  const canCheckOut = openWindows.length === 0 && overpaidWindows.length === 0;
  let blockReason: string | null = null;
  if (!canCheckOut) {
    const parts: string[] = [];
    if (openWindows.length > 0) {
      parts.push(
        `Açık borçlu pencere: ${openWindows.map((w) => `P${w} (${byWindow[w].toFixed(2)} TL)`).join(", ")}`
      );
    }
    if (overpaidWindows.length > 0) {
      parts.push(
        `Fazla ödemeli (alacak) pencere: ${overpaidWindows
          .map((w) => `P${w} (${byWindow[w].toFixed(2)} TL)`)
          .join(", ")} — REFUND veya DEPOSIT transferi yapın`
      );
    }
    if (Math.abs(totalTry) < 0.005) {
      parts.push("Toplam 0,00 TL olsa da pencereler arası mahsup/transfer zorunludur.");
    }
    blockReason = parts.join(" · ");
  }

  return {
    canCheckOut,
    balanceTry: totalTry,
    totalTry,
    byWindow,
    openWindows,
    overpaidWindows,
    hasUninvoicedCharges,
    blockReason,
  };
}

export async function checkGuestFolioCanCheckOut(
  folioId: string
): Promise<CheckOutGateResult> {
  const [entriesSnap, invSnap] = await Promise.all([
    getDocs(query(collection(db, "ledger_entries"), where("folio_id", "==", folioId))),
    getDocs(query(collection(db, "invoices"), where("folio_id", "==", folioId))),
  ]);
  const entries = entriesSnap.docs.map((d) => d.data() as KasaLedgerEntry);
  const lockedIds = new Set<string>();
  invSnap.docs.forEach((d) => {
    const data = d.data() as KasaInvoice;
    if (data.status === "ISSUED" && Array.isArray(data.entry_ids)) {
      data.entry_ids.forEach((id) => lockedIds.add(id));
    }
  });
  return evaluateCheckOutWindows(entries, lockedIds);
}

export interface PostLedgerEntryInput {
  idempotencyKey?: string;
  businessDate: string;
  folioId: string;
  windowNo?: FolioWindowNo;
  shiftId?: string | null;
  entryType: LedgerEntryType;
  code: string;
  description: string;
  currency: KasaCurrency;
  /** İşaretli tutar: CHARGE/PAID_OUT > 0, PAYMENT/ALLOWANCE < 0 */
  amount: number;
  fxRates: KasaFxRate[];
  fxRateOverride?: number;
  originalFxRateForDiff?: number;
  deptCodes: KasaDepartmentCode[];
  paymentChannel: LedgerPaymentChannel;
  posTerminalId?: string | null;
  cardInput?: string | null;
  docNo?: string | null;
  reasonCode?: string | null;
  refEntryId?: string | null;
  actor: KasaActor;
  approvedBy?: string | null;
  rawPayloadCheck?: Record<string, unknown>;
}

/**
 * Gün Sonu kasa sayımı (kasayı kapatmaz): fiilî nakit sayımını teorik bakiyeyle
 * karşılaştırır. Fark sistem tarafından hesaplanır (elle sıfırlanamaz) ve
 * kasa_shift_reconciliations + kasa_audit_logs içine append-only yazılır.
 */
export async function recordEodCashCount(params: {
  shiftId: string;
  countedByCurrency: Partial<Record<KasaCurrency, number>>;
  varianceReason?: string;
  actor: KasaActor;
}): Promise<{ reconciliations: ShiftReconciliation[]; hasVariance: boolean }> {
  const shiftSnap = await getDoc(doc(db, "cashier_shifts", params.shiftId));
  if (!shiftSnap.exists()) throw new Error("Günlük kasa kaydı bulunamadı.");
  const shift = shiftSnap.data() as CashierShift;
  if (shift.status !== "OPEN") {
    throw new Error(`Günlük kasa açık değil (${shift.status}).`);
  }
  const [entriesSnap, movementsSnap] = await Promise.all([
    getDocs(query(collection(db, "ledger_entries"), where("shift_id", "==", params.shiftId))),
    getDocs(query(collection(db, "cash_movements"), where("shift_id", "==", params.shiftId))),
  ]);
  const expected = computeShiftTheoreticalCash(
    shift,
    entriesSnap.docs.map((d) => d.data() as KasaLedgerEntry),
    movementsSnap.docs.map((d) => d.data() as CashMovement)
  );

  const stamp = Date.now();
  const createdAt = nowIso();
  const recons: ShiftReconciliation[] = [];
  let hasVariance = false;
  for (const cur of KASA_CURRENCIES) {
    const counted = round2(Number(params.countedByCurrency[cur] ?? 0));
    const exp = round2(expected.theoreticalCashByCurrency[cur] || 0);
    const variance = round2(counted - exp);
    const balanced = Math.abs(variance) < 0.005;
    if (!balanced) hasVariance = true;
    recons.push({
      recon_id: `${shift.shift_id}_EOD${stamp}_CASH_${cur}`,
      shift_id: shift.shift_id,
      business_date: shift.business_date,
      channel_type: "CASH",
      channel_id: `CASH_${cur}`,
      currency: cur,
      denomination_breakdown: null,
      expected_amount: exp,
      counted_amount: counted,
      variance_amount: balanced ? 0 : variance,
      variance_type: balanced ? "BALANCED" : variance > 0 ? "CASH_OVERAGE" : "CASH_SHORTAGE",
      variance_reason: balanced ? null : params.varianceReason?.trim() || null,
      approver_id: null,
      created_by: params.actor.uid,
      created_at: createdAt,
    });
  }
  if (hasVariance && !params.varianceReason?.trim()) {
    throw new Error("Kasa farkı tespit edildi. Fark açıklaması zorunludur.");
  }

  const batch = writeBatch(db);
  for (const r of recons) {
    batch.set(doc(db, "kasa_shift_reconciliations", r.recon_id), r);
  }
  const audit = buildAuditDoc({
    businessDate: shift.business_date,
    actionType: hasVariance ? "VARIANCE_APPROVAL" : "SHIFT_CLOSE",
    entityType: "cashier_shifts",
    entityId: shift.shift_id,
    actor: params.actor,
    approverUid: null,
    afterSnapshot: {
      eod_cash_count: true,
      hasVariance,
      variances: recons
        .filter((r) => r.variance_type !== "BALANCED")
        .map((r) => ({ currency: r.currency, type: r.variance_type, amount: r.variance_amount })),
    },
    reason: params.varianceReason?.trim() || "Gün sonu kasa sayımı",
  });
  batch.set(doc(db, "kasa_audit_logs", audit.log_id), audit);
  await batch.commit();
  return { reconciliations: recons, hasVariance };
}

export async function postLedgerEntryAtomic(
  params: PostLedgerEntryInput
): Promise<KasaLedgerEntry> {
  // Kart (POS / Sanal POS) tahsilatı, misafir folyo penceresindeki borcu aşamaz
  if (
    params.entryType === "PAYMENT" &&
    (params.paymentChannel === "POS_TERMINAL" || params.paymentChannel === "VIRTUAL_POS")
  ) {
    const preFolio = await getDoc(doc(db, "folios", params.folioId));
    if (preFolio.exists() && (preFolio.data() as KasaFolio).folio_type === "GUEST") {
      const winNo = params.windowNo || params.deptCodes.find((c) => c.code === params.code)?.default_window_no || 1;
      const winEntries = await getDocs(
        query(
          collection(db, "ledger_entries"),
          where("folio_id", "==", params.folioId),
          where("window_no", "==", winNo)
        )
      );
      const debtTry = round2(
        winEntries.docs.reduce((s, d) => s + Number((d.data() as KasaLedgerEntry).base_amount || 0), 0)
      );
      const payTry = Math.abs(
        convertToTryLocked(
          round2(params.amount),
          params.currency,
          params.fxRateOverride && params.fxRateOverride > 0
            ? round4(params.fxRateOverride)
            : resolveFxRateValue(params.fxRates, params.businessDate, params.currency, "CB")
        )
      );
      if (payTry > Math.max(0, debtTry) + 0.005) {
        throw new Error(
          `Kart tahsilatı (${payTry.toFixed(2)} TL), pencere borcunu (${Math.max(0, debtTry).toFixed(2)} TL) aşamaz.`
        );
      }
    }
  }
  if (params.rawPayloadCheck) {
    assertNoPciSecrets(params.rawPayloadCheck);
  }
  const maskedCard = maskAndValidateCardNumber(params.cardInput);
  const idempotencyKey =
    params.idempotencyKey?.trim() || createIdempotencyKey(params.entryType);

  const dept = params.deptCodes.find((c) => c.code === params.code);
  if (!dept) {
    throw new Error(`Departman / işlem kodu bulunamadı: ${params.code}`);
  }

  const fxMode =
    params.paymentChannel === "CASH" && params.currency !== "TRY"
      ? params.amount < 0
        ? "BUY"
        : "SELL"
      : "CB";
  const fxRate =
    params.fxRateOverride && params.fxRateOverride > 0
      ? round4(params.fxRateOverride)
      : resolveFxRateValue(params.fxRates, params.businessDate, params.currency, fxMode);

  const signedAmount = round2(params.amount);
  const baseAmount = convertToTryLocked(signedAmount, params.currency, fxRate);

  const fxDiffTry =
    params.originalFxRateForDiff && params.currency !== "TRY"
      ? calculateFxGainLoss(
          Math.abs(signedAmount),
          params.originalFxRateForDiff,
          fxRate
        ).fxDiffTry
      : 0;

  const isRevenueLike =
    params.entryType === "CHARGE" ||
    params.entryType === "ALLOWANCE" ||
    params.entryType === "CORRECTION";
  const taxBreakdown = isRevenueLike
    ? calculateTurkishTaxBreakdown(baseAmount, dept.vat_rate, dept.acc_tax_rate)
    : calculateTurkishTaxBreakdown(baseAmount, 0, 0);

  const entryRef = doc(db, "ledger_entries", idempotencyKey);
  const bDateRef = doc(db, "business_dates", params.businessDate);
  const folioRef = doc(db, "folios", params.folioId);

  const postedEntry = await runTransaction(db, async (tx) => {
    // 1. Idempotency: aynı anahtar varsa ikinci kez yazma
    const existingSnap = await tx.get(entryRef);
    if (existingSnap.exists()) {
      return existingSnap.data() as KasaLedgerEntry;
    }

    const [bSnap, folioSnap] = await Promise.all([
      tx.get(bDateRef),
      tx.get(folioRef),
    ]);

    if (bSnap.exists() && bSnap.data()?.status === "CLOSED") {
      throw new Error(`Kapalı iş gününe (${params.businessDate}) kayıt girilemez.`);
    }
    if (!folioSnap.exists()) {
      throw new Error(`Folyo bulunamadı: ${params.folioId}`);
    }
    const folio = folioSnap.data() as KasaFolio;

    // Otomatik yönlendirme (Routing Rule)
    const routed = resolveRoutedTarget(
      params.code,
      params.windowNo || dept.default_window_no,
      folio
    );

    const targetFolioSnap =
      routed.folioId === folio.folio_id
        ? folioSnap
        : await tx.get(doc(db, "folios", routed.folioId));
    if (!targetFolioSnap.exists()) {
      throw new Error(`Yönlendirilen hedef folyo bulunamadı: ${routed.folioId}`);
    }
    const targetFolio = targetFolioSnap.data() as KasaFolio;

    const winSnap = await tx.get(
      doc(db, "folios", targetFolio.folio_id, "windows", String(routed.windowNo))
    );
    if (winSnap.exists() && winSnap.data()?.status === "LOCKED") {
      throw new Error(
        `Folyo penceresi (${routed.windowNo}) faturalandığı için kilitlidir.`
      );
    }

    // Kasiyer işlemi ise vardiya açık olmalı
    if (params.shiftId) {
      const shiftSnap = await tx.get(doc(db, "cashier_shifts", params.shiftId));
      if (!shiftSnap.exists() || shiftSnap.data()?.status !== "OPEN") {
        throw new Error("Bu işlem için açık bir kasiyer vardiyası gereklidir.");
      }
    }

    const entry: KasaLedgerEntry = {
      entry_id: idempotencyKey,
      idempotency_key: idempotencyKey,
      business_date: params.businessDate,
      folio_id: targetFolio.folio_id,
      folio_type: targetFolio.folio_type,
      window_no: routed.windowNo,
      shift_id: params.shiftId || null,
      entry_type: params.entryType,
      code: params.code,
      description: params.description.trim() || dept.name,
      currency: params.currency,
      amount: signedAmount,
      fx_rate: fxRate,
      base_amount: baseAmount,
      fx_diff_amount: fxDiffTry,
      tax_breakdown: taxBreakdown,
      payment_channel: params.paymentChannel,
      pos_terminal_id: params.posTerminalId?.trim() || null,
      card_masked: maskedCard,
      doc_no: params.docNo?.trim() || null,
      reason_code: params.reasonCode || null,
      ref_entry_id: params.refEntryId || null,
      created_by: params.actor.uid,
      approved_by: params.approvedBy || null,
      created_at: nowIso(),
    };

    tx.set(entryRef, entry);

    const actionType: KasaAuditActionType =
      params.entryType === "PAYMENT"
        ? "POST_PAYMENT"
        : params.entryType === "CHARGE"
          ? "POST_CHARGE"
          : (params.entryType as KasaAuditActionType);

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType,
      entityType: "ledger_entries",
      entityId: idempotencyKey,
      actor: params.actor,
      approverUid: params.approvedBy || null,
      afterSnapshot: entry as unknown as Record<string, unknown>,
      reason: params.reasonCode || params.description,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return entry;
  });
  await syncReservationSummaryFromKasa(postedEntry.folio_id);
  return postedEntry;
}

/** VOID: Yalnızca aynı iş gününde, faturaya bağlanmamış kaydı ters işaretle sıfırlar */
export async function postVoidEntryAtomic(params: {
  refEntryId: string;
  businessDate: string;
  reasonCode: string;
  reasonDetail: string;
  shiftId?: string | null;
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<KasaLedgerEntry> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canVoidSameDay) {
    throw new Error("Void (iptal) yetkiniz bulunmuyor.");
  }
  if (!params.reasonCode.trim()) {
    throw new Error("Void işlemi için neden kodu (reason_code) zorunludur.");
  }

  const voidId = `VOID_${params.refEntryId}`;
  const refEntryDoc = doc(db, "ledger_entries", params.refEntryId);
  const voidEntryDoc = doc(db, "ledger_entries", voidId);
  const lockDoc = doc(db, "invoice_entry_links", params.refEntryId);

  return runTransaction(db, async (tx) => {
    const [existingVoid, refSnap, lockSnap] = await Promise.all([
      tx.get(voidEntryDoc),
      tx.get(refEntryDoc),
      tx.get(lockDoc),
    ]);

    if (existingVoid.exists()) {
      return existingVoid.data() as KasaLedgerEntry;
    }
    if (!refSnap.exists()) {
      throw new Error("İptal edilecek orijinal kayıt bulunamadı.");
    }
    if (lockSnap.exists() && lockSnap.data()?.status === "LOCKED") {
      throw new Error(
        "Fatura kesilmiş satır VOID edilemez. Yasal fatura iptali / iade faturası akışını kullanın."
      );
    }

    const orig = refSnap.data() as KasaLedgerEntry;
    if (orig.business_date !== params.businessDate) {
      throw new Error(
        "VOID yalnızca aynı iş günü içinde (Night Audit öncesi) yapılabilir. Geçmiş günler için ALLOWANCE/REFUND kullanın."
      );
    }
    if (orig.entry_type === "VOID") {
      throw new Error("Bir VOID kaydı tekrar VOID edilemez.");
    }

    const negated: KasaLedgerEntry = {
      ...orig,
      entry_id: voidId,
      idempotency_key: voidId,
      shift_id: params.shiftId || orig.shift_id,
      entry_type: "VOID",
      description: `VOID (${orig.code}): ${params.reasonDetail.trim() || orig.description}`,
      amount: round2(-orig.amount),
      base_amount: round2(-orig.base_amount),
      fx_diff_amount: round2(-orig.fx_diff_amount),
      tax_breakdown: {
        net_amount: round2(-orig.tax_breakdown.net_amount),
        vat_rate: orig.tax_breakdown.vat_rate,
        vat_amount: round2(-orig.tax_breakdown.vat_amount),
        accommodation_tax_rate: orig.tax_breakdown.accommodation_tax_rate,
        accommodation_tax_amount: round2(
          -orig.tax_breakdown.accommodation_tax_amount
        ),
        gross_amount: round2(-orig.tax_breakdown.gross_amount),
      },
      reason_code: params.reasonCode,
      ref_entry_id: orig.entry_id,
      created_by: params.actor.uid,
      approved_by: params.approvedBy || null,
      created_at: nowIso(),
    };

    tx.set(voidEntryDoc, negated);

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "VOID",
      entityType: "ledger_entries",
      entityId: voidId,
      actor: params.actor,
      approverUid: params.approvedBy || null,
      beforeSnapshot: orig as unknown as Record<string, unknown>,
      afterSnapshot: negated as unknown as Record<string, unknown>,
      reason: `${params.reasonCode}: ${params.reasonDetail}`,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return negated;
  });
}

/** CORRECTION: Aynı iş günü içinde orijinal kaydı koruyarak fark satırıyla düzeltme */
export async function postCorrectionEntryAtomic(params: {
  refEntryId: string;
  businessDate: string;
  deltaAmount: number;
  reasonCode: string;
  description: string;
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  shiftId?: string | null;
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<KasaLedgerEntry> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canCorrectionSameDay) {
    throw new Error("Düzeltme (Correction) yetkiniz bulunmuyor.");
  }
  const refSnap = await getDoc(doc(db, "ledger_entries", params.refEntryId));
  if (!refSnap.exists()) throw new Error("Orijinal kayıt bulunamadı.");
  const orig = refSnap.data() as KasaLedgerEntry;
  if (orig.business_date !== params.businessDate) {
    throw new Error(
      "CORRECTION yalnızca aynı iş günü içinde yapılabilir. Kapalı günler için ALLOWANCE kullanın."
    );
  }
  const lockSnap = await getDoc(doc(db, "invoice_entry_links", params.refEntryId));
  if (lockSnap.exists() && lockSnap.data()?.status === "LOCKED") {
    throw new Error("Fatura kesilmiş satır düzeltilemez.");
  }

  return postLedgerEntryAtomic({
    businessDate: params.businessDate,
    folioId: orig.folio_id,
    windowNo: orig.window_no,
    shiftId: params.shiftId || null,
    entryType: "CORRECTION",
    code: orig.code,
    description: `Düzeltme: ${params.description.trim()}`,
    currency: orig.currency,
    amount: round2(params.deltaAmount),
    fxRates: params.fxRates,
    fxRateOverride: orig.fx_rate,
    deptCodes: params.deptCodes,
    paymentChannel: orig.payment_channel,
    posTerminalId: orig.pos_terminal_id,
    reasonCode: params.reasonCode,
    refEntryId: orig.entry_id,
    actor: params.actor,
    approvedBy: params.approvedBy || null,
  });
}

/** ALLOWANCE / REBATE: İş günü kapandıktan sonra veya hizmet kusuru indirimi */
export async function postAllowanceAtomic(params: {
  businessDate: string;
  folioId: string;
  windowNo: FolioWindowNo;
  code: string;
  positiveAmount: number;
  currency: KasaCurrency;
  reasonCode: string;
  description: string;
  refEntryId?: string | null;
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<KasaLedgerEntry> {
  if (!params.reasonCode.trim() || !params.description.trim()) {
    throw new Error("Allowance/Rebate için neden kodu ve açıklama zorunludur.");
  }
  const fxRate = resolveFxRateValue(params.fxRates, params.businessDate, params.currency, "CB");
  const absTry = convertToTryLocked(Math.abs(params.positiveAmount), params.currency, fxRate);
  const limit = KASA_ROLE_CAPABILITIES[params.actor.role].allowanceLimitTry;
  if (absTry > limit && !params.approvedBy) {
    throw new Error(
      `Allowance tutarı (${absTry} TL) rol limitinizi (${limit} TL) aşıyor. Yönetici onayı zorunludur.`
    );
  }
  return postLedgerEntryAtomic({
    businessDate: params.businessDate,
    folioId: params.folioId,
    windowNo: params.windowNo,
    entryType: "ALLOWANCE",
    code: params.code,
    description: params.description,
    currency: params.currency,
    amount: -Math.abs(round2(params.positiveAmount)),
    fxRates: params.fxRates,
    deptCodes: params.deptCodes,
    paymentChannel: "NONE",
    reasonCode: params.reasonCode,
    refEntryId: params.refEntryId || null,
    actor: params.actor,
    approvedBy: params.approvedBy || params.actor.uid,
  });
}

/** REFUND: Tahsil edilmiş ödemenin misafire iadesi (belge/slip no zorunlu) */
export async function postRefundAtomic(params: {
  businessDate: string;
  folioId: string;
  windowNo: FolioWindowNo;
  shiftId: string;
  positiveAmount: number;
  currency: KasaCurrency;
  paymentChannel: Exclude<LedgerPaymentChannel, "NONE" | "CITY_LEDGER">;
  posTerminalId?: string | null;
  cardInput?: string | null;
  docNo: string;
  reasonCode: string;
  description: string;
  refEntryId?: string | null;
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<KasaLedgerEntry> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canRefund && !params.approvedBy) {
    throw new Error("Para iadesi (Refund) için Supervisor / Genel Kasa / Yönetici onayı zorunludur.");
  }
  if (!params.docNo.trim()) {
    throw new Error("Para iadesi için belge / slip numarası zorunludur.");
  }
  if (!params.reasonCode.trim()) {
    throw new Error("Para iadesi için neden kodu zorunludur.");
  }
  // İade folyo borcunu artırır (+), kasadan/POS'tan çıkış üretir
  return postLedgerEntryAtomic({
    businessDate: params.businessDate,
    folioId: params.folioId,
    windowNo: params.windowNo,
    shiftId: params.shiftId,
    entryType: "REFUND",
    code: "REFUND_OUT",
    description: params.description,
    currency: params.currency,
    amount: Math.abs(round2(params.positiveAmount)),
    fxRates: params.fxRates,
    deptCodes: params.deptCodes,
    paymentChannel: params.paymentChannel,
    posTerminalId: params.posTerminalId || null,
    cardInput: params.cardInput || null,
    docNo: params.docNo,
    reasonCode: params.reasonCode,
    refEntryId: params.refEntryId || null,
    actor: params.actor,
    approvedBy: params.approvedBy || params.actor.uid,
  });
}

/** PAID-OUT: Atomik olarak hem Ön Kasa'dan nakit düşer hem misafir folyosuna borç yazar */
export async function postPaidOutAtomic(params: {
  businessDate: string;
  folioId: string;
  windowNo: FolioWindowNo;
  shiftId: string;
  positiveAmount: number;
  currency: KasaCurrency;
  docNo?: string | null;
  description: string;
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<KasaLedgerEntry> {
  const fxRate = resolveFxRateValue(params.fxRates, params.businessDate, params.currency, "SELL");
  const absTry = convertToTryLocked(Math.abs(params.positiveAmount), params.currency, fxRate);
  const limit = KASA_ROLE_CAPABILITIES[params.actor.role].paidOutLimitTry;
  if (absTry > limit && !params.approvedBy) {
    throw new Error(
      `Paid-Out tutarı (${absTry} TL) rol limitinizi (${limit} TL) aşıyor. Yönetici onayı zorunludur.`
    );
  }
  return postLedgerEntryAtomic({
    businessDate: params.businessDate,
    folioId: params.folioId,
    windowNo: params.windowNo,
    shiftId: params.shiftId,
    entryType: "PAID_OUT",
    code: "PAID_OUT",
    description: params.description,
    currency: params.currency,
    amount: Math.abs(round2(params.positiveAmount)),
    fxRates: params.fxRates,
    fxRateOverride: fxRate,
    deptCodes: params.deptCodes,
    paymentChannel: "CASH",
    docNo: params.docNo || null,
    actor: params.actor,
    approvedBy: params.approvedBy || null,
  });
}

/** İki pencere veya iki folyo arasında atomik çift taraflı TRANSFER (DEPOSIT→GUEST, GUEST→CITY dahil) */
export async function transferFolioEntryAtomic(params: {
  businessDate: string;
  fromFolioId: string;
  fromWindowNo: FolioWindowNo;
  toFolioId: string;
  toWindowNo: FolioWindowNo;
  amount: number;
  currency: KasaCurrency;
  description: string;
  refEntryId?: string | null;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  approvedBy?: string | null;
}): Promise<{ outEntry: KasaLedgerEntry; inEntry: KasaLedgerEntry }> {
  const absAmount = round2(Math.abs(params.amount));
  if (absAmount <= 0) throw new Error("Transfer tutarı 0'dan büyük olmalıdır.");

  const pairKey = createIdempotencyKey("TRF");
  const outId = `${pairKey}_OUT`;
  const inId = `${pairKey}_IN`;

  const fxRate = resolveFxRateValue(params.fxRates, params.businessDate, params.currency, "CB");
  const baseAmt = convertToTryLocked(absAmount, params.currency, fxRate);

  return runTransaction(db, async (tx) => {
    const [fromSnap, toSnap] = await Promise.all([
      tx.get(doc(db, "folios", params.fromFolioId)),
      tx.get(doc(db, "folios", params.toFolioId)),
    ]);
    if (!fromSnap.exists() || !toSnap.exists()) {
      throw new Error("Kaynak veya hedef folyo bulunamadı.");
    }
    const fromFolio = fromSnap.data() as KasaFolio;
    const toFolio = toSnap.data() as KasaFolio;

    if (
      toFolio.folio_type === "CITY" &&
      !KASA_ROLE_CAPABILITIES[params.actor.role].canTransferToCityLedger &&
      !params.approvedBy
    ) {
      throw new Error("City Ledger'a devir (krediye kaldırma) için yetkili onayı zorunludur.");
    }

    const ts = nowIso();
    const outEntry: KasaLedgerEntry = {
      entry_id: outId,
      idempotency_key: outId,
      business_date: params.businessDate,
      folio_id: fromFolio.folio_id,
      folio_type: fromFolio.folio_type,
      window_no: params.fromWindowNo,
      shift_id: null,
      entry_type: "TRANSFER",
      code: toFolio.folio_type === "CITY" ? "CITY_LEDGER_TRF" : "DEPOSIT_IN",
      description: `Transfer Çıkış → ${toFolio.title} (P${params.toWindowNo}): ${params.description}`,
      currency: params.currency,
      amount: -absAmount,
      fx_rate: fxRate,
      base_amount: -baseAmt,
      fx_diff_amount: 0,
      tax_breakdown: calculateTurkishTaxBreakdown(-baseAmt, 0, 0),
      payment_channel: toFolio.folio_type === "CITY" ? "CITY_LEDGER" : "NONE",
      pos_terminal_id: null,
      card_masked: null,
      doc_no: pairKey,
      reason_code: null,
      ref_entry_id: params.refEntryId || null,
      created_by: params.actor.uid,
      approved_by: params.approvedBy || null,
      created_at: ts,
    };

    const inEntry: KasaLedgerEntry = {
      ...outEntry,
      entry_id: inId,
      idempotency_key: inId,
      folio_id: toFolio.folio_id,
      folio_type: toFolio.folio_type,
      window_no: params.toWindowNo,
      description: `Transfer Giriş ← ${fromFolio.title} (P${params.fromWindowNo}): ${params.description}`,
      amount: absAmount,
      base_amount: baseAmt,
      tax_breakdown: calculateTurkishTaxBreakdown(baseAmt, 0, 0),
    };

    tx.set(doc(db, "ledger_entries", outId), outEntry);
    tx.set(doc(db, "ledger_entries", inId), inEntry);

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "TRANSFER",
      entityType: "ledger_entries",
      entityId: pairKey,
      actor: params.actor,
      approverUid: params.approvedBy || null,
      afterSnapshot: {
        from: `${fromFolio.folio_id}#${params.fromWindowNo}`,
        to: `${toFolio.folio_id}#${params.toWindowNo}`,
        amount: absAmount,
        currency: params.currency,
      },
      reason: params.description,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return { outEntry, inEntry };
  });
}

/** Tek bir harcama satırını tutar veya yüzde bazında başka bir pencereye böler */
export async function splitTransactionAtomic(params: {
  businessDate: string;
  entryId: string;
  targetWindowNo: FolioWindowNo;
  splitAmount?: number;
  splitPercent?: number;
  fxRates: KasaFxRate[];
  actor: KasaActor;
}): Promise<{ outEntry: KasaLedgerEntry; inEntry: KasaLedgerEntry }> {
  const [entrySnap, lockSnap] = await Promise.all([
    getDoc(doc(db, "ledger_entries", params.entryId)),
    getDoc(doc(db, "invoice_entry_links", params.entryId)),
  ]);
  if (!entrySnap.exists()) throw new Error("Bölünecek kayıt bulunamadı.");
  if (lockSnap.exists() && lockSnap.data()?.status === "LOCKED") {
    throw new Error("Fatura kesilmiş kayıt bölünemez.");
  }
  const orig = entrySnap.data() as KasaLedgerEntry;
  const origAbs = Math.abs(orig.amount);
  const computedAmount =
    params.splitPercent != null
      ? round2(origAbs * (params.splitPercent / 100))
      : round2(Number(params.splitAmount || 0));

  if (computedAmount <= 0 || computedAmount >= origAbs) {
    throw new Error("Bölünecek tutar 0 ile orijinal tutar arasında olmalıdır.");
  }

  return transferFolioEntryAtomic({
    businessDate: params.businessDate,
    fromFolioId: orig.folio_id,
    fromWindowNo: orig.window_no,
    toFolioId: orig.folio_id,
    toWindowNo: params.targetWindowNo,
    amount: computedAmount,
    currency: orig.currency,
    description: `İşlem Bölme (${orig.code})`,
    refEntryId: orig.entry_id,
    fxRates: params.fxRates,
    actor: params.actor,
  });
}

// ============================================================================
// DÖVİZ BOZMA & ONAYLI KASA MASRAFI
// ============================================================================

export async function postFxExchangeAtomic(params: {
  businessDate: string;
  shiftId: string;
  mode: "FX_BUY" | "FX_SELL";
  foreignCurrency: Exclude<KasaCurrency, "TRY">;
  foreignAmount: number;
  appliedRate: number;
  docNo: string;
  description?: string;
  actor: KasaActor;
}): Promise<CashMovement> {
  if (params.foreignAmount <= 0 || params.appliedRate <= 0) {
    throw new Error("Döviz tutarı ve kuru 0'dan büyük olmalıdır.");
  }
  const movKey = createIdempotencyKey("FX");
  const foreignAmt = round2(params.foreignAmount);
  const rate = round4(params.appliedRate);
  const tryAmt = round2(foreignAmt * rate);

  return runTransaction(db, async (tx) => {
    const shiftSnap = await tx.get(doc(db, "cashier_shifts", params.shiftId));
    if (!shiftSnap.exists() || shiftSnap.data()?.status !== "OPEN") {
      throw new Error("Döviz bozma için açık vardiya gereklidir.");
    }
    const mov: CashMovement = {
      movement_id: movKey,
      idempotency_key: movKey,
      shift_id: params.shiftId,
      business_date: params.businessDate,
      type: params.mode,
      currency: params.foreignCurrency,
      amount: foreignAmt,
      counter_currency: "TRY",
      counter_amount: tryAmt,
      fx_rate: rate,
      doc_no: params.docNo.trim() || movKey,
      description:
        params.description?.trim() ||
        `${params.mode === "FX_BUY" ? "Döviz Alış" : "Döviz Satış"}: ${foreignAmt} ${params.foreignCurrency} @ ${rate}`,
      approved_by: null,
      created_by: params.actor.uid,
      created_at: nowIso(),
    };
    tx.set(doc(db, "cash_movements", movKey), mov);

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "FX_EXCHANGE",
      entityType: "cash_movements",
      entityId: movKey,
      actor: params.actor,
      afterSnapshot: mov as unknown as Record<string, unknown>,
      reason: mov.description,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return mov;
  });
}

export async function postCashExpenseAtomic(params: {
  businessDate: string;
  shiftId: string;
  currency: KasaCurrency;
  amount: number;
  docNo?: string;
  description: string;
  approvedBy: string;
  actor: KasaActor;
}): Promise<CashMovement> {
  if (!params.description.trim()) {
    throw new Error("Kasa masrafı için açıklama zorunludur.");
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    throw new Error("Masraf tutarı 0'dan büyük olmalıdır.");
  }
  const movKey = createIdempotencyKey("EXP");
  const resolvedDocNo = (params.docNo || "").trim() || `MSR-${Date.now().toString().slice(-6)}`;
  return runTransaction(db, async (tx) => {
    const shiftSnap = await tx.get(doc(db, "cashier_shifts", params.shiftId));
    if (!shiftSnap.exists() || shiftSnap.data()?.status !== "OPEN") {
      throw new Error("Kasa masrafı için açık günlük kasa gereklidir.");
    }
    const mov: CashMovement = {
      movement_id: movKey,
      idempotency_key: movKey,
      shift_id: params.shiftId,
      business_date: params.businessDate,
      type: "EXPENSE",
      currency: params.currency,
      amount: round2(Math.abs(params.amount)),
      counter_currency: null,
      counter_amount: null,
      fx_rate: null,
      doc_no: resolvedDocNo,
      description: params.description.trim(),
      approved_by: params.approvedBy,
      created_by: params.actor.uid,
      created_at: nowIso(),
    };
    tx.set(doc(db, "cash_movements", movKey), mov);

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "CASH_EXPENSE",
      entityType: "cash_movements",
      entityId: movKey,
      actor: params.actor,
      approverUid: params.approvedBy,
      afterSnapshot: mov as unknown as Record<string, unknown>,
      reason: mov.description,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return mov;
  });
}

// ============================================================================
// FATURALAMA (TAHSİLATTAN BAĞIMSIZ E-FATURA / E-ARŞİV / ÖKC)
// ============================================================================

export async function issueInvoiceAtomic(params: {
  businessDate: string;
  invoiceNo: string;
  invoiceType: KasaInvoiceType;
  folioId: string;
  windowNo: FolioWindowNo;
  taxIdOrTckn: string;
  title: string;
  entryIds: string[];
  actor: KasaActor;
}): Promise<KasaInvoice> {
  if (params.entryIds.length === 0) {
    throw new Error("Fatura kesmek için en az bir folyo satırı seçilmelidir.");
  }
  const invoiceId = createIdempotencyKey("INV");

  return runTransaction(db, async (tx) => {
    const entrySnaps = await Promise.all(
      params.entryIds.map((id) => tx.get(doc(db, "ledger_entries", id)))
    );
    const lockSnaps = await Promise.all(
      params.entryIds.map((id) => tx.get(doc(db, "invoice_entry_links", id)))
    );

    let subtotal = 0;
    let vatTotal = 0;
    let accTaxTotal = 0;
    let grandTotal = 0;

    entrySnaps.forEach((snap, idx) => {
      if (!snap.exists()) {
        throw new Error(`Satır bulunamadı: ${params.entryIds[idx]}`);
      }
      if (lockSnaps[idx].exists() && lockSnaps[idx].data()?.status === "LOCKED") {
        throw new Error(`Satır zaten faturalanmış: ${params.entryIds[idx]}`);
      }
      const e = snap.data() as KasaLedgerEntry;
      subtotal = round2(subtotal + e.tax_breakdown.net_amount);
      vatTotal = round2(vatTotal + e.tax_breakdown.vat_amount);
      accTaxTotal = round2(accTaxTotal + e.tax_breakdown.accommodation_tax_amount);
      grandTotal = round2(grandTotal + e.tax_breakdown.gross_amount);
    });

    const ts = nowIso();
    const invoice: KasaInvoice = {
      invoice_id: invoiceId,
      invoice_no: params.invoiceNo.trim() || invoiceId,
      invoice_type: params.invoiceType,
      folio_id: params.folioId,
      window_no: params.windowNo,
      tax_id_or_tckn: params.taxIdOrTckn.trim(),
      title: params.title.trim(),
      entry_ids: params.entryIds,
      subtotal,
      vat_total: vatTotal,
      acc_tax_total: accTaxTotal,
      grand_total: grandTotal,
      status: "ISSUED",
      ref_invoice_id: null,
      cancel_reason: null,
      issued_by: params.actor.uid,
      issued_at: ts,
    };

    tx.set(doc(db, "invoices", invoiceId), invoice);
    for (const id of params.entryIds) {
      tx.set(doc(db, "invoice_entry_links", id), {
        entry_id: id,
        invoice_id: invoiceId,
        status: "LOCKED",
        updated_at: ts,
      });
    }

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "INVOICE_ISSUE",
      entityType: "invoices",
      entityId: invoiceId,
      actor: params.actor,
      afterSnapshot: invoice as unknown as Record<string, unknown>,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

    return invoice;
  });
}

export async function cancelInvoiceAtomic(params: {
  businessDate: string;
  invoiceId: string;
  cancelReason: string;
  actor: KasaActor;
}): Promise<void> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canRefund) {
    throw new Error("Fatura iptali için Supervisor / Genel Kasa / Yönetici yetkisi gerekir.");
  }
  if (!params.cancelReason.trim()) {
    throw new Error("Fatura iptal nedeni zorunludur.");
  }

  const invRef = doc(db, "invoices", params.invoiceId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(invRef);
    if (!snap.exists()) throw new Error("Fatura bulunamadı.");
    const inv = snap.data() as KasaInvoice;
    if (inv.status === "CANCELLED") {
      throw new Error("Fatura zaten iptal edilmiş.");
    }
    const ts = nowIso();
    tx.update(invRef, {
      status: "CANCELLED",
      cancel_reason: params.cancelReason.trim(),
    });
    for (const entryId of inv.entry_ids) {
      tx.set(doc(db, "invoice_entry_links", entryId), {
        entry_id: entryId,
        invoice_id: inv.invoice_id,
        status: "RELEASED_BY_CANCEL",
        updated_at: ts,
      });
    }
    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "INVOICE_CANCEL",
      entityType: "invoices",
      entityId: inv.invoice_id,
      actor: params.actor,
      beforeSnapshot: { status: inv.status },
      afterSnapshot: { status: "CANCELLED" },
      reason: params.cancelReason.trim(),
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);
  });
}

// ============================================================================
// GECE DENETİMİ (NIGHT AUDIT) SİHİRBAZI
// ============================================================================

export async function runNightAuditPreChecks(params: {
  businessDate: string;
  pendingDueOutsCount: number;
  pendingArrivalsCount: number;
}): Promise<NightAuditPreCheckResult> {
  const [bDateSnap, openShiftsSnap, fxSnap] = await Promise.all([
    getDoc(doc(db, "business_dates", params.businessDate)),
    getDocs(
      query(
        collection(db, "cashier_shifts"),
        where("business_date", "==", params.businessDate),
        where("status", "==", "OPEN")
      )
    ),
    getDocs(
      query(
        collection(db, "fx_rates"),
        where("business_date", "==", params.businessDate)
      )
    ),
  ]);

  const bStatus = bDateSnap.exists() ? bDateSnap.data()?.status : "OPEN";
  const fxCurrencies = new Set(fxSnap.docs.map((d) => d.data()?.currency_code));
  const hasCoreFx = ["EUR", "USD", "GBP"].every((c) => fxCurrencies.has(c));

  const checks: NightAuditPreCheckItem[] = [
    {
      id: "business_date_open",
      label: "İş günü açık ve kapatılmamış",
      passed: bStatus === "OPEN" || bStatus === "AUDITING",
      detail: `Mevcut durum: ${bStatus}`,
      blocking: true,
    },
    {
      id: "no_open_shifts",
      label: "Açık kasiyer vardiyası bulunmuyor",
      passed: openShiftsSnap.empty,
      detail: openShiftsSnap.empty
        ? "Tüm vardiyalar kapatıldı."
        : `${openShiftsSnap.size} açık vardiya mevcut.`,
      blocking: true,
    },
    {
      id: "due_outs_cleared",
      label: "Beklenen çıkışlar (Due-Out) işlendi",
      passed: params.pendingDueOutsCount === 0,
      detail:
        params.pendingDueOutsCount === 0
          ? "Bekleyen çıkış yok."
          : `${params.pendingDueOutsCount} adet bekleyen Due-Out oda var.`,
      blocking: true,
    },
    {
      id: "arrivals_cleared",
      label: "Beklenen girişler (Arrival / No-Show) işlendi",
      passed: params.pendingArrivalsCount === 0,
      detail:
        params.pendingArrivalsCount === 0
          ? "Bekleyen giriş yok."
          : `${params.pendingArrivalsCount} adet bekleyen Arrival var.`,
      blocking: true,
    },
    {
      id: "fx_rates_ready",
      label: "Günlük döviz kurları (EUR / USD / GBP) tanımlı",
      passed: hasCoreFx,
      detail: hasCoreFx
        ? "Tüm temel kurlar mevcut."
        : "Eksik döviz kuru var; lütfen kur tablosunu güncelleyin.",
      blocking: true,
    },
  ];

  return {
    businessDate: params.businessDate,
    canRun: checks.every((c) => !c.blocking || c.passed),
    checks,
  };
}

export interface NightAuditRoomChargeItem {
  reservationId: string;
  roomNumber: string;
  folioId: string;
  amountEurOrTry: number;
  currency: KasaCurrency;
  description?: string;
}

export async function executeNightAuditAtomic(params: {
  businessDate: string;
  actor: KasaActor;
  nightlyRoomCharges: NightAuditRoomChargeItem[];
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  pendingDueOutsCount: number;
  pendingArrivalsCount: number;
}): Promise<{ trialBalance: TrialBalanceReport; nextBusinessDate: string; postedCount: number }> {
  if (!KASA_ROLE_CAPABILITIES[params.actor.role].canRunNightAudit) {
    throw new Error("Night Audit çalıştırma yetkiniz yok (Gece Denetçisi / Yönetici).");
  }

  const pre = await runNightAuditPreChecks({
    businessDate: params.businessDate,
    pendingDueOutsCount: params.pendingDueOutsCount,
    pendingArrivalsCount: params.pendingArrivalsCount,
  });
  if (!pre.canRun) {
    const failed = pre.checks.filter((c) => !c.passed).map((c) => c.detail).join(" | ");
    throw new Error(`Night Audit ön kontrolleri başarısız: ${failed}`);
  }

  const bDateRef = doc(db, "business_dates", params.businessDate);
  const nextDate = addDaysISO(params.businessDate, 1);

  // 1. Eksikse OPEN oluştur, ardından OPEN -> AUDITING işaretle (firestore.rules uyumlu)
  const existingBeforeAudit = await getDoc(bDateRef);
  if (!existingBeforeAudit.exists()) {
    await setDoc(bDateRef, {
      date: params.businessDate,
      status: "OPEN" as const,
      opened_at: nowIso(),
      closed_at: null,
      audit_run_by: null,
      opening_ledger_totals: zeroTotals(),
      closing_ledger_totals: null,
      trial_balance_diff: 0,
    });
  }
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(bDateRef);
    if (snap.exists() && snap.data()?.status === "CLOSED") {
      throw new Error(`${params.businessDate} iş günü zaten kapatılmış (idempotent koruma).`);
    }
    const existing = snap.data() as KasaBusinessDate;
    tx.update(bDateRef, {
      ...existing,
      status: "AUDITING",
      audit_run_by: params.actor.uid,
    });
  });

  // 2. Konaklayan odalara deterministik anahtarla Oda + Vergi post et (idempotent)
  let postedCount = 0;
  for (const item of params.nightlyRoomCharges) {
    if (item.amountEurOrTry <= 0) continue;
    await postLedgerEntryAtomic({
      idempotencyKey: `NA_${params.businessDate}_${item.reservationId}`,
      businessDate: params.businessDate,
      folioId: item.folioId,
      windowNo: 1,
      shiftId: null,
      entryType: "CHARGE",
      code: "ROOM_REV",
      description:
        item.description ||
        `Gecelik Konaklama — Oda ${item.roomNumber} (${params.businessDate})`,
      currency: item.currency,
      amount: round2(item.amountEurOrTry),
      fxRates: params.fxRates,
      deptCodes: params.deptCodes,
      paymentChannel: "NONE",
      actor: params.actor,
    });
    postedCount += 1;
  }

  // 3. Mizan (Trial Balance) denkliğini hesapla ve doğrula
  const [bDateSnapAfter, allEntriesSnap] = await Promise.all([
    getDoc(bDateRef),
    getDocs(collection(db, "ledger_entries")),
  ]);
  const bData = bDateSnapAfter.data() as KasaBusinessDate;
  const allEntries = allEntriesSnap.docs
    .map((d) => d.data() as KasaLedgerEntry)
    .filter((e) => e.business_date <= params.businessDate);
  const todayEntries = allEntries.filter(
    (e) => e.business_date === params.businessDate
  );

  const trialBalance = computeTrialBalance({
    businessDate: params.businessDate,
    openingTotals: bData.opening_ledger_totals || zeroTotals(),
    todayEntries,
    allEntriesUpToToday: allEntries,
  });

  if (!trialBalance.isBalanced) {
    throw new Error(
      `Günlük Mizan (Trial Balance) denk değil! Fark: ${trialBalance.diff.toFixed(2)} TL`
    );
  }

  // 4. Bugünü CLOSED olarak kilitle, nextBusinessDate'i OPEN aç
  const closedAt = nowIso();
  const closingTotals = computeLedgerTotalsSnapshot(allEntries);
  const batch = writeBatch(db);
  batch.set(bDateRef, {
    ...bData,
    status: "CLOSED",
    closed_at: closedAt,
    audit_run_by: params.actor.uid,
    closing_ledger_totals: closingTotals,
    trial_balance_diff: trialBalance.diff,
  });

  const nextDay: KasaBusinessDate = {
    date: nextDate,
    status: "OPEN",
    opened_at: closedAt,
    closed_at: null,
    audit_run_by: null,
    opening_ledger_totals: closingTotals,
    closing_ledger_totals: null,
    trial_balance_diff: 0,
  };
  const nextDateRef = doc(db, "business_dates", nextDate);
  const nextDateSnap = await getDoc(nextDateRef);
  if (!nextDateSnap.exists()) {
    batch.set(nextDateRef, nextDay);
  }

  const audit = buildAuditDoc({
    businessDate: params.businessDate,
    actionType: "NIGHT_AUDIT",
    entityType: "business_dates",
    entityId: params.businessDate,
    actor: params.actor,
    approverUid: params.actor.uid,
    afterSnapshot: {
      closed_date: params.businessDate,
      next_date: nextDate,
      posted_count: postedCount,
      closing_totals: closingTotals,
      trial_balance_diff: trialBalance.diff,
    },
  });
  batch.set(doc(db, "kasa_audit_logs", audit.log_id), audit);

  await batch.commit();

  return { trialBalance, nextBusinessDate: nextDate, postedCount };
}

// ============================================================================
// ADIM 3: REZERVASYON YAŞAM DÖNGÜSÜ GEÇİŞ KİLİTLERİ (CHECK-IN / ROOM CHANGE / CHECK-OUT)
// ============================================================================

export function buildDefaultRoutingRules(params: {
  accommodationType?: string;
  channelName?: string;
}): FolioRoutingRule[] {
  const acc = String(params.accommodationType || "").toUpperCase();
  const ch = String(params.channelName || "").toUpperCase();
  const isAgencyOrOta =
    acc === "AGENCY_DISCOUNTED" ||
    ch === "BOOKING_COM" ||
    ch === "EXPEDIA" ||
    ch === "AGENCY";

  if (isAgencyOrOta) {
    return [
      { dept_code: "ROOM_REV", target_window_no: 1 },
      { dept_code: "ALLOW_ROOM", target_window_no: 1 },
      { dept_code: "MINIBAR", target_window_no: 2 },
      { dept_code: "FB_FOOD", target_window_no: 2 },
      { dept_code: "FB_ALC", target_window_no: 2 },
      { dept_code: "SPA_WELLNESS", target_window_no: 2 },
      { dept_code: "PAID_OUT", target_window_no: 2 },
    ];
  }
  return [
    { dept_code: "*", target_window_no: 2 },
  ];
}

export async function ensureGuestFolioForReservation(params: {
  reservationId: string;
  resCode: string;
  roomNumber?: string | null;
  guestName: string;
  accommodationType?: string;
  channelName?: string;
}): Promise<KasaFolio> {
  const folioId = `FOL_RES_${params.reservationId}`;
  return ensureFolioWithWindows({
    folioId,
    folioType: "GUEST",
    reservationId: params.reservationId,
    roomNumber: params.roomNumber || null,
    title: `${params.roomNumber ? `Oda ${params.roomNumber} · ` : ""}${params.guestName} (${params.resCode})`,
    routingRules: buildDefaultRoutingRules({
      accommodationType: params.accommodationType,
      channelName: params.channelName,
    }),
  });
}

/**
 * CHECK-IN ATOMİK KANCASI:
 * 1. GUEST folyosu + windows/1..4 açar (idempotent)
 * 2. DEPOSIT folyosundaki bakiyeyi orijinal fx_rate & base_amount korunarak GUEST'e devreder
 * 3. DAY_USE ise günlük kullanım ücretini anında ROOM_REV olarak post eder
 */
export async function openGuestFolioAndTransferDeposits(params: {
  businessDate: string;
  reservationId: string;
  resCode: string;
  roomNumber: string;
  guestName: string;
  accommodationType?: string;
  channelName?: string;
  dayUseAmount?: number;
  dayUseCurrency?: KasaCurrency;
  fxRates?: KasaFxRate[];
  deptCodes?: KasaDepartmentCode[];
  actor: KasaActor;
}): Promise<{ folio: KasaFolio; transferredDepositsCount: number; dayUsePosted: boolean }> {
  const folio = await ensureGuestFolioForReservation({
    reservationId: params.reservationId,
    resCode: params.resCode,
    roomNumber: params.roomNumber,
    guestName: params.guestName,
    accommodationType: params.accommodationType,
    channelName: params.channelName,
  });

  const depFolioId = `FOL_DEP_${params.reservationId}`;
  const depSnap = await getDocs(
    query(collection(db, "ledger_entries"), where("folio_id", "==", depFolioId))
  );
  const depEntries = depSnap.docs
    .map((d) => d.data() as KasaLedgerEntry)
    .filter((e) => e.entry_type === "PAYMENT" && e.amount < 0);

  let transferredDepositsCount = 0;
  for (const dep of depEntries) {
    const outKey = `ci_dep_${params.reservationId}_${dep.entry_id}_OUT`;
    const inKey = `ci_dep_${params.reservationId}_${dep.entry_id}_IN`;
    const absAmt = round2(Math.abs(dep.amount));
    const absBase = round2(Math.abs(dep.base_amount));

    await runTransaction(db, async (tx) => {
      const existingIn = await tx.get(doc(db, "ledger_entries", inKey));
      if (existingIn.exists()) return;
      const ts = nowIso();

      const outEntry: KasaLedgerEntry = {
        entry_id: outKey,
        idempotency_key: outKey,
        business_date: params.businessDate,
        folio_id: depFolioId,
        folio_type: "DEPOSIT",
        window_no: dep.window_no,
        shift_id: null,
        entry_type: "TRANSFER",
        code: "DEPOSIT_IN",
        description: `Check-In Avans Devri → Oda ${params.roomNumber}`,
        currency: dep.currency,
        amount: absAmt,
        fx_rate: dep.fx_rate,
        base_amount: absBase,
        fx_diff_amount: 0,
        tax_breakdown: calculateTurkishTaxBreakdown(absBase, 0, 0),
        payment_channel: "NONE",
        pos_terminal_id: null,
        card_masked: null,
        doc_no: dep.entry_id,
        reason_code: null,
        ref_entry_id: dep.entry_id,
        created_by: params.actor.uid,
        approved_by: null,
        created_at: ts,
      };
      const inEntry: KasaLedgerEntry = {
        ...outEntry,
        entry_id: inKey,
        idempotency_key: inKey,
        folio_id: folio.folio_id,
        folio_type: "GUEST",
        window_no: 1,
        description: `Check-In Avans Devri ← DEPOSIT (${params.resCode})`,
        amount: -absAmt,
        base_amount: -absBase,
        tax_breakdown: calculateTurkishTaxBreakdown(-absBase, 0, 0),
      };
      tx.set(doc(db, "ledger_entries", outKey), outEntry);
      tx.set(doc(db, "ledger_entries", inKey), inEntry);
    });
    transferredDepositsCount += 1;
  }

  let dayUsePosted = false;
  if (
    String(params.accommodationType || "").toUpperCase() === "DAY_USE" &&
    Number(params.dayUseAmount || 0) > 0 &&
    params.fxRates &&
    params.fxRates.length > 0
  ) {
    await postLedgerEntryAtomic({
      idempotencyKey: `ci_dayuse_${params.reservationId}`,
      businessDate: params.businessDate,
      folioId: folio.folio_id,
      windowNo: 1,
      shiftId: null,
      entryType: "CHARGE",
      code: "ROOM_REV",
      description: `DAY USE Kullanım Ücreti — Oda ${params.roomNumber}`,
      currency: params.dayUseCurrency || "EUR",
      amount: round2(Number(params.dayUseAmount)),
      fxRates: params.fxRates,
      deptCodes:
        params.deptCodes && params.deptCodes.length > 0
          ? params.deptCodes
          : [...DEFAULT_KASA_DEPARTMENT_CODES],
      paymentChannel: "NONE",
      actor: params.actor,
    });
    dayUsePosted = true;
  }

  return { folio, transferredDepositsCount, dayUsePosted };
}

/**
 * UNDO CHECK-IN: Aynı iş günü, faturasız ve sonradan aktif harcama/ödeme yoksa
 * DEPOSIT devrini ters kayıtla geri alır ve GUEST folyosunu pasife (SETTLED) çeker.
 */
export async function undoCheckInAtomic(params: {
  businessDate: string;
  checkedInBusinessDate: string;
  reservationId: string;
  actor: KasaActor;
}): Promise<void> {
  if (params.businessDate !== params.checkedInBusinessDate) {
    throw new Error("Check-In geri alma yalnızca aynı iş günü içinde yapılabilir.");
  }
  const folioId = `FOL_RES_${params.reservationId}`;
  const depFolioId = `FOL_DEP_${params.reservationId}`;
  const [folioSnap, entriesSnap, invSnap] = await Promise.all([
    getDoc(doc(db, "folios", folioId)),
    getDocs(query(collection(db, "ledger_entries"), where("folio_id", "==", folioId))),
    getDocs(query(collection(db, "invoices"), where("folio_id", "==", folioId))),
  ]);
  if (!folioSnap.exists()) return;

  const hasIssuedInv = invSnap.docs.some((d) => d.data()?.status === "ISSUED");
  if (hasIssuedInv) {
    throw new Error("Fatura kesilmiş bir rezervasyonda Check-In geri alınamaz.");
  }

  const entries = entriesSnap.docs.map((d) => d.data() as KasaLedgerEntry);
  const activeManualEntries = entries.filter(
    (e) =>
      e.entry_type !== "TRANSFER" &&
      e.entry_type !== "VOID" &&
      !entries.some((v) => v.entry_type === "VOID" && v.ref_entry_id === e.entry_id)
  );
  if (activeManualEntries.length > 0) {
    throw new Error(
      "Check-In sonrası aktif harcama veya ödeme bulunuyor. Önce VOID işlemi yapın."
    );
  }

  const ciDepTransfers = entries.filter((e) => e.entry_id.startsWith(`ci_dep_${params.reservationId}_`) && e.entry_id.endsWith("_IN"));
  await runTransaction(db, async (tx) => {
    const ts = nowIso();
    for (const trf of ciDepTransfers) {
      const revOutId = `rev_${trf.entry_id}_OUT`;
      const revInId = `rev_${trf.entry_id}_IN`;
      const negTax = (t: KasaLedgerEntry["tax_breakdown"]) => ({
        net_amount: round2(-t.net_amount),
        vat_rate: t.vat_rate,
        vat_amount: round2(-t.vat_amount),
        accommodation_tax_rate: t.accommodation_tax_rate,
        accommodation_tax_amount: round2(-t.accommodation_tax_amount),
        gross_amount: round2(-t.gross_amount),
      });
      const revOut: KasaLedgerEntry = {
        ...trf,
        entry_id: revOutId,
        idempotency_key: revOutId,
        amount: round2(-trf.amount),
        base_amount: round2(-trf.base_amount),
        fx_diff_amount: round2(-(trf.fx_diff_amount || 0)),
        tax_breakdown: negTax(trf.tax_breakdown),
        description: `Undo Check-In Avans İadesi → DEPOSIT`,
        ref_entry_id: trf.entry_id,
        created_by: params.actor.uid,
        approved_by: params.actor.uid,
        created_at: ts,
      };
      const revIn: KasaLedgerEntry = {
        ...trf,
        entry_id: revInId,
        idempotency_key: revInId,
        folio_id: depFolioId,
        folio_type: "DEPOSIT",
        description: `Undo Check-In Avans İadesi ← GUEST`,
        ref_entry_id: trf.entry_id,
        created_by: params.actor.uid,
        approved_by: params.actor.uid,
        created_at: ts,
      };
      tx.set(doc(db, "ledger_entries", revOutId), revOut);
      tx.set(doc(db, "ledger_entries", revInId), revIn);
    }
    tx.update(doc(db, "folios", folioId), { status: "SETTLED", updated_at: ts });
    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "TRANSFER",
      entityType: "folios",
      entityId: folioId,
      actor: params.actor,
      reason: "UNDO_CHECK_IN",
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);
  });
}

export type RoomChangePricingMode = "SAME_RATE" | "NEW_CATEGORY_RATE" | "CUSTOM_DIFF";

/**
 * ROOM CHANGE ATOMİK KANCASI:
 * reservations.roomNumber, eski oda isDirty, folios.room_number ve dailyRatesEUR güncellenir;
 * geçmiş ledger_entries satırlarına KESİNLİKLE dokunulmaz.
 */
export async function syncFolioOnRoomChange(params: {
  businessDate: string;
  reservationId: string;
  oldRoomNumber: string;
  newRoomNumber: string;
  oldRoomUnused?: boolean;
  pricingMode?: RoomChangePricingMode;
  effectiveFrom?: "TODAY" | "TOMORROW";
  newCategoryRateEur?: number;
  customDiffEur?: number;
  reasonCode: string;
  actor: KasaActor;
}): Promise<void> {
  const folioId = `FOL_RES_${params.reservationId}`;
  const resRef = doc(db, "reservations", params.reservationId);
  const folioRef = doc(db, "folios", folioId);
  const oldRoomRef = doc(db, "rooms", params.oldRoomNumber);

  await runTransaction(db, async (tx) => {
    const [resSnap, folioSnap] = await Promise.all([
      tx.get(resRef),
      tx.get(folioRef),
    ]);
    if (!resSnap.exists()) throw new Error("Rezervasyon bulunamadı.");
    const resData = resSnap.data() || {};

    const nextDailyRates = { ...(resData.dailyRatesEUR || {}) } as Record<string, string>;
    if (params.pricingMode && params.pricingMode !== "SAME_RATE") {
      const startIso =
        params.effectiveFrom === "TOMORROW"
          ? addDaysISO(params.businessDate, 1)
          : params.businessDate;
      Object.keys(nextDailyRates).forEach((dateKey) => {
        if (dateKey >= startIso) {
          const cur = Number(nextDailyRates[dateKey] || 0);
          if (params.pricingMode === "NEW_CATEGORY_RATE" && params.newCategoryRateEur != null) {
            nextDailyRates[dateKey] = String(round2(params.newCategoryRateEur));
          } else if (params.pricingMode === "CUSTOM_DIFF" && params.customDiffEur != null) {
            nextDailyRates[dateKey] = String(round2(Math.max(0, cur + params.customDiffEur)));
          }
        }
      });
    }

    const ts = nowIso();
    tx.update(resRef, {
      roomNumber: params.newRoomNumber,
      ...(params.pricingMode && params.pricingMode !== "SAME_RATE"
        ? { dailyRatesEUR: nextDailyRates }
        : {}),
      updatedAt: serverTimestamp(),
    });

    if (!params.oldRoomUnused && params.oldRoomNumber) {
      tx.update(oldRoomRef, {
        isDirty: true,
        updatedAt: serverTimestamp(),
      });
    }

    if (folioSnap.exists()) {
      tx.update(folioRef, {
        room_number: params.newRoomNumber,
        updated_at: ts,
      });
    }

    const audit = buildAuditDoc({
      businessDate: params.businessDate,
      actionType: "ROOM_CHANGE",
      entityType: "folios",
      entityId: folioId,
      actor: params.actor,
      beforeSnapshot: { roomNumber: params.oldRoomNumber },
      afterSnapshot: {
        roomNumber: params.newRoomNumber,
        pricingMode: params.pricingMode || "SAME_RATE",
        effectiveFrom: params.effectiveFrom || "TODAY",
        oldRoomUnused: Boolean(params.oldRoomUnused),
      },
      reason: params.reasonCode,
    });
    tx.set(doc(db, "kasa_audit_logs", audit.log_id), audit);
  });
}

/**
 * Pencere bazlı CITY LEDGER (krediye kaldırma) devri.
 * P1 (sözleşmeli cari) => RECEPTIONIST+; P2 veya SKIPPER => SUPERVISOR / ADMIN_GM.
 */
export async function transferWindowToCityLedger(params: {
  businessDate: string;
  guestFolioId: string;
  windowNo: FolioWindowNo;
  cityFolioId: string;
  amount: number;
  currency: KasaCurrency;
  isSkipper?: boolean;
  reason: string;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  approvedBy?: string | null;
}) {
  const isRestricted = params.windowNo === 2 || Boolean(params.isSkipper);
  if (
    isRestricted &&
    !["SUPERVISOR", "ADMIN_GM", "GENERAL_CASHIER"].includes(params.actor.role) &&
    !params.approvedBy
  ) {
    throw new Error(
      "Pencere 2 veya Skipper cari devri yalnızca SUPERVISOR / ADMIN_GM yetkisiyle yapılabilir."
    );
  }
  if (isRestricted && !params.reason.trim()) {
    throw new Error("Pencere 2 veya Skipper devri için açıklama zorunludur.");
  }
  return transferFolioEntryAtomic({
    businessDate: params.businessDate,
    fromFolioId: params.guestFolioId,
    fromWindowNo: params.windowNo,
    toFolioId: params.cityFolioId,
    toWindowNo: 1,
    amount: params.amount,
    currency: params.currency,
    description: params.isSkipper
      ? `SKIPPER City Ledger Devri: ${params.reason}`
      : params.reason || `P${params.windowNo} City Ledger Devri`,
    fxRates: params.fxRates,
    actor: params.actor,
    approvedBy: params.approvedBy || params.actor.uid,
  });
}

/**
 * UNDO CHECK-OUT: Aynı iş günü, SUPERVISOR+, faturasız ve oda başka misafire atanmamış olmalı.
 */
export async function undoCheckOutAtomic(params: {
  businessDate: string;
  checkedOutBusinessDate: string;
  reservationId: string;
  roomOccupiedByOther: boolean;
  actor: KasaActor;
}): Promise<void> {
  if (params.businessDate !== params.checkedOutBusinessDate) {
    throw new Error("Undo Check-Out yalnızca aynı iş günü içinde yapılabilir.");
  }
  if (!["SUPERVISOR", "ADMIN_GM", "GENERAL_CASHIER"].includes(params.actor.role)) {
    throw new Error("Undo Check-Out için SUPERVISOR veya ADMIN_GM yetkisi gerekir.");
  }
  if (params.roomOccupiedByOther) {
    throw new Error("Oda başka bir aktif misafire atandığı için Check-Out geri alınamaz.");
  }
  const folioId = `FOL_RES_${params.reservationId}`;
  const [invSnap, entriesSnap] = await Promise.all([
    getDocs(query(collection(db, "invoices"), where("folio_id", "==", folioId))),
    getDocs(query(collection(db, "ledger_entries"), where("folio_id", "==", folioId))),
  ]);
  if (invSnap.docs.some((d) => d.data()?.status === "ISSUED")) {
    throw new Error("Fatura kesilmiş bir çıkış geri alınamaz.");
  }
  const cityTrfs = entriesSnap.docs
    .map((d) => d.data() as KasaLedgerEntry)
    .filter((e) => e.entry_type === "TRANSFER" && e.code === "CITY_LEDGER_TRF" && e.business_date === params.businessDate);

  await runTransaction(db, async (tx) => {
    const ts = nowIso();
    for (const trf of cityTrfs) {
      const revId = `rev_co_${trf.entry_id}`;
      const t = trf.tax_breakdown;
      tx.set(doc(db, "ledger_entries", revId), {
        ...trf,
        entry_id: revId,
        idempotency_key: revId,
        amount: round2(-trf.amount),
        base_amount: round2(-trf.base_amount),
        fx_diff_amount: round2(-(trf.fx_diff_amount || 0)),
        tax_breakdown: {
          net_amount: round2(-t.net_amount),
          vat_rate: t.vat_rate,
          vat_amount: round2(-t.vat_amount),
          accommodation_tax_rate: t.accommodation_tax_rate,
          accommodation_tax_amount: round2(-t.accommodation_tax_amount),
          gross_amount: round2(-t.gross_amount),
        },
        description: `Undo Check-Out City Ledger İadesi`,
        ref_entry_id: trf.entry_id,
        created_by: params.actor.uid,
        approved_by: params.actor.uid,
        created_at: ts,
      });
    }
    tx.update(doc(db, "folios", folioId), { status: "OPEN", updated_at: ts });
    tx.update(doc(db, "reservations", params.reservationId), {
      lifecycle: "INHOUSE",
      updatedAt: serverTimestamp(),
    });
  });
}

// ============================================================================
// ADIM 4: ESKİ FOLYO / RACK / MINIBAR → KASA ÇİFT GÜVENLİ KÖPRÜ (DUAL-SAFE)
// ============================================================================

export async function bridgeLegacyEntryToKasa(params: {
  businessDate: string;
  reservationId: string;
  idempotencyKey: string;
  entryType: "CHARGE" | "PAYMENT";
  code: string;
  windowNo: FolioWindowNo;
  amount: number;
  currency: KasaCurrency;
  description: string;
  paymentChannel?: LedgerPaymentChannel;
  fallbackFxRates?: Partial<Record<KasaCurrency, number>>;
  actor: KasaActor;
}): Promise<{ bridged: boolean; entryId?: string; shiftWarning?: string }> {
  const folioId = `FOL_RES_${params.reservationId}`;
  const folioSnap = await getDoc(doc(db, "folios", folioId));
  if (!folioSnap.exists()) {
    return { bridged: false };
  }

  let shiftId: string | null = null;
  if (params.entryType === "PAYMENT") {
    const dailyShift = await ensureDailyKasaShift({
      businessDate: params.businessDate,
      actor: params.actor,
      defaultTryFloat: 20000,
    });
    shiftId = dailyShift.shift_id;
  }

  const fxSnap = await getDocs(
    query(collection(db, "fx_rates"), where("business_date", "==", params.businessDate))
  );
  const fxRates: KasaFxRate[] = fxSnap.docs.map((d) => d.data() as KasaFxRate);
  if (!fxRates.some((r) => r.currency_code === "TRY")) {
    fxRates.push({
      business_date: params.businessDate,
      currency_code: "TRY",
      buy_rate: 1,
      sell_rate: 1,
      cb_rate: 1,
      source: "MANUAL",
      updated_by: params.actor.uid,
      updated_at: nowIso(),
    });
  }
  (["EUR", "USD", "GBP"] as KasaCurrency[]).forEach((cur) => {
    if (!fxRates.some((r) => r.currency_code === cur)) {
      const fallback = Number(params.fallbackFxRates?.[cur] || 0);
      if (fallback > 0) {
        fxRates.push({
          business_date: params.businessDate,
          currency_code: cur,
          buy_rate: fallback,
          sell_rate: fallback,
          cb_rate: fallback,
          source: "MANUAL",
          updated_by: params.actor.uid,
          updated_at: nowIso(),
        });
      }
    }
  });

  const entry = await postLedgerEntryAtomic({
    idempotencyKey: params.idempotencyKey,
    businessDate: params.businessDate,
    folioId,
    windowNo: params.windowNo,
    shiftId,
    entryType: params.entryType,
    code: params.code,
    currency: params.currency,
    amount: params.entryType === "PAYMENT" ? -Math.abs(params.amount) : Math.abs(params.amount),
    paymentChannel: params.paymentChannel || (params.entryType === "PAYMENT" ? "CASH" : "NONE"),
    description: params.description.slice(0, 200),
    deptCodes: [...DEFAULT_KASA_DEPARTMENT_CODES],
    fxRates,
    actor: params.actor,
  });

  return { bridged: true, entryId: entry.entry_id };
}

export async function bridgeLegacyVoidToKasa(params: {
  businessDate: string;
  refEntryId: string;
  reason: string;
  actor: KasaActor;
}): Promise<{ bridged: boolean }> {
  const refSnap = await getDoc(doc(db, "ledger_entries", params.refEntryId));
  if (!refSnap.exists()) {
    return { bridged: false };
  }
  await postVoidEntryAtomic({
    refEntryId: params.refEntryId,
    businessDate: params.businessDate,
    reasonCode: "LEGACY_FOLIO_VOID",
    reasonDetail: params.reason.trim() || "Operasyonel İptal",
    actor: params.actor,
  });
  return { bridged: true };
}

/**
 * Merkezi KASA → Reservation özet aynalama:
 * GUEST folyosunun ledger_entries satırlarından P1..P4 bakiyelerini ve net borcu hesaplar,
 * bağlı reservations/{reservation_id} dokümanına tek gerçeklik kaynağı özetini yazar.
 */
export async function syncReservationSummaryFromKasa(folioId: string): Promise<{
  reservationId: string;
  kasaTotalChargesTry: number;
  kasaTotalPaymentsTry: number;
  kasaNetBalanceTry: number;
  kasaWindowBalances: { 1: number; 2: number; 3: number; 4: number };
  paymentStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI";
} | null> {
  if (!folioId) return null;
  const folioSnap = await getDoc(doc(db, "folios", folioId));
  if (!folioSnap.exists()) return null;
  const folio = folioSnap.data() as KasaFolio;
  if (folio.folio_type !== "GUEST" || !folio.reservation_id) return null;

  const entriesSnap = await getDocs(
    query(collection(db, "ledger_entries"), where("folio_id", "==", folioId))
  );
  const windowBalances: { 1: number; 2: number; 3: number; 4: number } = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let totalChargesTry = 0;
  let totalPaymentsTry = 0;

  entriesSnap.docs.forEach((d) => {
    const e = d.data() as KasaLedgerEntry;
    const base = round2(Number(e.base_amount) || 0);
    const w = (e.window_no || 2) as 1 | 2 | 3 | 4;
    if (w >= 1 && w <= 4) {
      windowBalances[w] = round2(windowBalances[w] + base);
    }
    if (e.entry_type === "PAYMENT" || e.entry_type === "REFUND") {
      totalPaymentsTry = round2(totalPaymentsTry - base);
    } else {
      totalChargesTry = round2(totalChargesTry + base);
    }
  });

  const netBalanceTry = round2(
    windowBalances[1] + windowBalances[2] + windowBalances[3] + windowBalances[4]
  );
  const paymentStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" =
    totalChargesTry <= 0.005 && netBalanceTry <= 0.005
      ? "ODENDI"
      : netBalanceTry <= 0.005
        ? "ODENDI"
        : Math.abs(totalPaymentsTry) > 0.005
          ? "KISMI_ODENDI"
          : "ODENMEDI";

  try {
    await updateDoc(doc(db, "reservations", folio.reservation_id), {
      kasaSyncActive: true,
      kasaTotalChargesTry: totalChargesTry,
      kasaTotalPaymentsTry: round2(Math.max(0, totalPaymentsTry)),
      kasaNetBalanceTry: netBalanceTry,
      kasaWindowBalances: windowBalances,
      paymentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn("syncReservationSummaryFromKasa warning:", err);
  }

  return {
    reservationId: folio.reservation_id,
    kasaTotalChargesTry: totalChargesTry,
    kasaTotalPaymentsTry: round2(Math.max(0, totalPaymentsTry)),
    kasaNetBalanceTry: netBalanceTry,
    kasaWindowBalances: windowBalances,
    paymentStatus,
  };
}

/**
 * ADIM 4: Geçiş döneminde eski ekrandan tahsilatı alınmış ama KASA'ya düşmemiş
 * INHOUSE odalar için ADMIN_GM / SUPERVISOR yetkili, append-only & idempotent eşitleme.
 * Fiziksel gün içi kasa sayımını bozmamak için varsayılan olarak BANK kanalıyla işlenir.
 */
export async function syncLegacyPaymentToKasaAtomic(params: {
  businessDate: string;
  reservationId: string;
  windowNo: FolioWindowNo;
  amountTry: number;
  paymentChannel?: "BANK" | "POS_TERMINAL" | "VIRTUAL_POS";
  originalPaymentNote?: string;
  actor: KasaActor;
}): Promise<KasaLedgerEntry> {
  if (!["ADMIN_GM", "SUPERVISOR", "GENERAL_CASHIER"].includes(params.actor.role)) {
    throw new Error("Eski tahsilat eşitlemesi (LEGACY_PAYMENT_SYNC) yalnızca SUPERVISOR veya ADMIN_GM yetkisiyle yapılabilir.");
  }
  const amt = round2(Math.abs(params.amountTry));
  if (amt <= 0) {
    throw new Error("Eşitlenecek tutar 0'dan büyük olmalıdır.");
  }
  const folioId = `FOL_RES_${params.reservationId}`;
  const idempotencyKey = `legacy_sync_${params.reservationId}_w${params.windowNo}_${Math.round(amt * 100)}`;
  const channel = params.paymentChannel || "BANK";
  const code = channel === "BANK" ? "PAY_BANK" : "PAY_POS";

  const entry = await postLedgerEntryAtomic({
    idempotencyKey,
    businessDate: params.businessDate,
    folioId,
    windowNo: params.windowNo,
    shiftId: null,
    entryType: "PAYMENT",
    code,
    currency: "TRY",
    amount: -amt,
    paymentChannel: channel,
    description: `Eski PMS Tahsilat Eşitlemesi (Migration Sync)${params.originalPaymentNote ? ` · ${params.originalPaymentNote}` : ""}`,
    reasonCode: "LEGACY_PAYMENT_SYNC",
    deptCodes: [...DEFAULT_KASA_DEPARTMENT_CODES],
    fxRates: [
      {
        business_date: params.businessDate,
        currency_code: "TRY",
        buy_rate: 1,
        sell_rate: 1,
        cb_rate: 1,
        source: "MANUAL",
        updated_by: params.actor.uid,
        updated_at: nowIso(),
      },
    ],
    actor: params.actor,
    approvedBy: params.actor.uid,
  });

  const audit = buildAuditDoc({
    businessDate: params.businessDate,
    actionType: "LEGACY_PAYMENT_SYNC",
    entityType: "ledger_entries",
    entityId: entry.entry_id,
    actor: params.actor,
    approverUid: params.actor.uid,
    afterSnapshot: {
      reservation_id: params.reservationId,
      folio_id: folioId,
      window_no: params.windowNo,
      amount_try: amt,
      payment_channel: channel,
    },
    reason: params.originalPaymentNote || "Eski PMS tahsilatı KASA folyosuna eşitlendi",
  });
  await setDoc(doc(db, "kasa_audit_logs", audit.log_id), audit);
  await syncReservationSummaryFromKasa(folioId);
  return entry;
}

export function generateReceiptNo(businessDate: string): string {
  const year = (businessDate || new Date().toISOString()).slice(0, 4);
  const seq = String(Math.floor(100000 + (Date.now() % 900000)));
  return `MAK-${year}-${seq}`;
}

/**
 * Paket 1.2: KASA PAID-OUT → INHOUSE Oda Alt Folyosu atomik köprüsü.
 * %0 KDV / %0 KV kilitli; reservations/{id}.extraCharges içine idempotent işlenir.
 */
export async function postPaidOutToRoom(params: {
  businessDate: string;
  reservationId: string;
  roomNumber: string;
  shiftId: string;
  currency: KasaCurrency;
  amount: number;
  description: string;
  docNo?: string;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  idempotencyKey?: string;
}): Promise<KasaLedgerEntry> {
  const amt = round2(Math.abs(params.amount));
  if (amt <= 0) throw new Error("Paid-Out tutarı 0'dan büyük olmalıdır.");
  const folioId = `FOL_RES_${params.reservationId}`;
  await ensureFolioWithWindows({
    folioId,
    folioType: "GUEST",
    reservationId: params.reservationId,
    roomNumber: params.roomNumber,
    title: `Oda ${params.roomNumber}`,
  });

  const entry = await postLedgerEntryAtomic({
    idempotencyKey: params.idempotencyKey || createIdempotencyKey("PAIDOUT"),
    businessDate: params.businessDate,
    folioId,
    windowNo: 2,
    shiftId: params.shiftId,
    entryType: "PAID_OUT",
    code: "PAID_OUT",
    currency: params.currency,
    amount: amt,
    paymentChannel: "CASH",
    docNo: params.docNo,
    description: params.description.trim() || "Misafir Nakit Avans (Paid-Out)",
    deptCodes: [...DEFAULT_KASA_DEPARTMENT_CODES],
    fxRates: params.fxRates,
    actor: params.actor,
  });

  // reservations/{id}.extraCharges içine idempotent [PAID-OUT] satırı ekle
  const resRef = doc(db, "reservations", params.reservationId);
  const resSnap = await getDoc(resRef);
  if (resSnap.exists()) {
    const existing = Array.isArray(resSnap.data()?.extraCharges)
      ? (resSnap.data()?.extraCharges as Array<Record<string, unknown>>)
      : [];
    const kasaChargeId = `kasa_${entry.entry_id}`;
    if (!existing.some((c) => c.id === kasaChargeId || c.kasaEntryId === entry.entry_id)) {
      await updateDoc(resRef, {
        extraCharges: [
          ...existing,
          {
            id: kasaChargeId,
            kasaEntryId: entry.entry_id,
            entryType: "PAID_OUT",
            date: params.businessDate,
            serviceNote: `[PAID-OUT] ${entry.description}`,
            amount: entry.base_amount,
            currency: entry.currency,
            origAmount: entry.amount,
            fxRate: entry.fx_rate,
            docNo: entry.doc_no || "",
          },
        ],
        updatedAt: serverTimestamp(),
      });
    }
  }
  await syncReservationSummaryFromKasa(folioId);
  return entry;
}

/**
 * Paket 2.1: Check-In öncesi bireysel rezervasyon depozitosu (TDHP 340.01).
 */
export async function postReservationDepositPayment(params: {
  businessDate: string;
  reservationId: string;
  resCode: string;
  guestName: string;
  shiftId: string;
  currency: KasaCurrency;
  amount: number;
  paymentChannel: LedgerPaymentChannel;
  description?: string;
  docNo?: string;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  idempotencyKey?: string;
}): Promise<{ entry: KasaLedgerEntry; receiptNo: string }> {
  const amt = round2(Math.abs(params.amount));
  if (amt <= 0) throw new Error("Depozito tutarı 0'dan büyük olmalıdır.");
  const depositFolioId = `FOL_DEP_${params.reservationId}`;
  await ensureFolioWithWindows({
    folioId: depositFolioId,
    folioType: "DEPOSIT",
    reservationId: params.reservationId,
    roomNumber: null,
    title: `Depozito · ${params.guestName} (${params.resCode})`,
  });

  const receiptNo = generateReceiptNo(params.businessDate);
  const code = params.paymentChannel === "CASH" ? "CASH_IN" : params.paymentChannel === "BANK" ? "PAY_BANK" : "PAY_POS";
  const entry = await postLedgerEntryAtomic({
    idempotencyKey: params.idempotencyKey || createIdempotencyKey("DEP"),
    businessDate: params.businessDate,
    folioId: depositFolioId,
    windowNo: 1,
    shiftId: params.shiftId,
    entryType: "PAYMENT",
    code,
    currency: params.currency,
    amount: -amt,
    paymentChannel: params.paymentChannel,
    docNo: params.docNo || receiptNo,
    description: params.description?.trim() || `Konaklama Depozitosu (${params.resCode}) · ${receiptNo}`,
    deptCodes: [...DEFAULT_KASA_DEPARTMENT_CODES],
    fxRates: params.fxRates,
    actor: params.actor,
  });

  const resRef = doc(db, "reservations", params.reservationId);
  const resSnap = await getDoc(resRef);
  if (resSnap.exists()) {
    const curPaid = Number(resSnap.data()?.paidAmount) || 0;
    const curDep = Number(resSnap.data()?.depositBalanceTry) || 0;
    const total = Number(resSnap.data()?.totalAmount) || 0;
    const addedTry = Math.abs(entry.base_amount);
    const nextPaid = round2(curPaid + addedTry);
    const nextDep = round2(curDep + addedTry);
    await updateDoc(resRef, {
      paidAmount: nextPaid,
      depositBalanceTry: nextDep,
      paymentStatus: total > 0 && nextPaid >= total - 0.005 ? "ODENDI" : "KISMI_ODENDI",
      updatedAt: serverTimestamp(),
    });
  }
  return { entry, receiptNo };
}

/**
 * Paket 2.2: CRM Acenta Profili Ön Şartlı Avans / Depozito Tahsilatı (TDHP 340.02).
 * CRM'de ACTIVE profil yoksa ERR_CRM_AGENCY_REQUIRED ile kesin reddeder.
 */
export async function postAgencyAdvanceOrDeposit(params: {
  businessDate: string;
  crmAccountId: string;
  scope: "POOL_ADVANCE" | "LINKED_RESERVATIONS";
  shiftId: string;
  currency: KasaCurrency;
  amount: number;
  paymentChannel: LedgerPaymentChannel;
  bankRefNo?: string;
  note?: string;
  linkedAllocations?: Array<{ reservationId: string; resCode: string; amountTry: number }>;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  idempotencyKey?: string;
}): Promise<{ entry: KasaLedgerEntry; receiptNo: string; newAdvanceBalanceTry: number }> {
  if (!params.crmAccountId?.trim()) {
    throw new Error(
      "ERR_CRM_AGENCY_REQUIRED: Ön ödeme veya depozito almadan önce CRM modülünde aktif bir acenta profili oluşturulmalıdır."
    );
  }
  const crmRef = doc(db, "crm_accounts", params.crmAccountId.trim());
  const crmSnap = await getDoc(crmRef);
  if (!crmSnap.exists() || crmSnap.data()?.status !== "ACTIVE") {
    throw new Error(
      "ERR_CRM_AGENCY_REQUIRED: Seçilen acenta CRM modülünde kayıtlı veya ACTIVE değil. Önce CRM'de acenta profili oluşturun."
    );
  }
  const amt = round2(Math.abs(params.amount));
  if (amt <= 0) throw new Error("Avans tutarı 0'dan büyük olmalıdır.");

  const advanceFolioId = `city_advance_${params.crmAccountId.trim()}`;
  const crmTitle = String(crmSnap.data()?.title || params.crmAccountId);
  await ensureFolioWithWindows({
    folioId: advanceFolioId,
    folioType: "CITY_ADVANCE",
    reservationId: null,
    roomNumber: null,
    title: `Acenta Avans (340.02) · ${crmTitle}`,
  });

  const receiptNo = generateReceiptNo(params.businessDate);
  const entry = await postLedgerEntryAtomic({
    idempotencyKey: params.idempotencyKey || createIdempotencyKey("AGNADV"),
    businessDate: params.businessDate,
    folioId: advanceFolioId,
    windowNo: 1,
    shiftId: params.shiftId,
    entryType: "PAYMENT",
    code: "340.02",
    currency: params.currency,
    amount: -amt,
    paymentChannel: params.paymentChannel,
    docNo: params.bankRefNo?.trim() || receiptNo,
    description: params.note?.trim() || `Acenta Avans Tahsilatı (${crmTitle}) · ${receiptNo}`,
    deptCodes: [...DEFAULT_KASA_DEPARTMENT_CODES],
    fxRates: params.fxRates,
    actor: params.actor,
  });

  const addedTry = Math.abs(entry.base_amount);
  const prevAdvTry = Number(crmSnap.data()?.advanceBalanceTry) || 0;
  const prevByCur = (crmSnap.data()?.advanceBalancesByCurrency || {}) as Record<string, number>;
  const newAdvanceBalanceTry = round2(prevAdvTry + addedTry);
  await updateDoc(crmRef, {
    advanceBalanceTry: newAdvanceBalanceTry,
    advanceBalancesByCurrency: {
      ...prevByCur,
      [params.currency]: round2((Number(prevByCur[params.currency]) || 0) + amt),
    },
    updatedAt: nowIso(),
  });

  if (params.scope === "LINKED_RESERVATIONS" && params.linkedAllocations?.length) {
    const ts = nowIso();
    for (const al of params.linkedAllocations) {
      const allocTry = round2(Math.abs(al.amountTry));
      if (allocTry <= 0) continue;
      const allocId = `alloc_${entry.entry_id}_${al.reservationId}`;
      await setDoc(doc(db, "advance_allocations", allocId), {
        id: allocId,
        crm_account_id: params.crmAccountId.trim(),
        reservation_id: al.reservationId,
        res_code: al.resCode,
        receipt_no: receiptNo,
        ledger_entry_id: entry.entry_id,
        amount_try: allocTry,
        currency: params.currency,
        amount_orig: round2(allocTry / (entry.fx_rate || 1)),
        fx_rate: entry.fx_rate || 1,
        created_by: params.actor.uid,
        created_at: ts,
      });
      const rRef = doc(db, "reservations", al.reservationId);
      const rSnap = await getDoc(rRef);
      if (rSnap.exists()) {
        const curPaid = Number(rSnap.data()?.paidAmount) || 0;
        const total = Number(rSnap.data()?.totalAmount) || 0;
        const nextPaid = round2(curPaid + allocTry);
        await updateDoc(rRef, {
          paidAmount: nextPaid,
          depositBalanceTry: round2((Number(rSnap.data()?.depositBalanceTry) || 0) + allocTry),
          paymentStatus: total > 0 && nextPaid >= total - 0.005 ? "ODENDI" : "KISMI_ODENDI",
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  return { entry, receiptNo, newAdvanceBalanceTry };
}

/**
 * Paket 2.2: Acenta Avansından (340.02) Rezervasyon P1 Borcunu Mahsup Et (nakit kasaya dokunmaz).
 */
export async function offsetP1FromCrmAgencyAdvance(params: {
  businessDate: string;
  crmAccountId: string;
  reservationId: string;
  amountTry: number;
  fxRates: KasaFxRate[];
  actor: KasaActor;
}): Promise<void> {
  const crmRef = doc(db, "crm_accounts", params.crmAccountId.trim());
  const crmSnap = await getDoc(crmRef);
  if (!crmSnap.exists() || crmSnap.data()?.status !== "ACTIVE") {
    throw new Error("ERR_CRM_AGENCY_REQUIRED: Aktif CRM acenta profili bulunamadı.");
  }
  const avail = round2(Number(crmSnap.data()?.advanceBalanceTry) || 0);
  const offset = round2(Math.abs(params.amountTry));
  if (offset <= 0 || offset > avail + 0.005) {
    throw new Error(`Yetersiz acenta avans bakiyesi (mevcut: ${avail.toFixed(2)} TL).`);
  }
  const advanceFolioId = `city_advance_${params.crmAccountId.trim()}`;
  const guestFolioId = `FOL_RES_${params.reservationId}`;
  await transferFolioEntryAtomic({
    businessDate: params.businessDate,
    fromFolioId: advanceFolioId,
    fromWindowNo: 1,
    toFolioId: guestFolioId,
    toWindowNo: 1,
    amount: offset,
    currency: "TRY",
    description: `Acenta Avansından (340.02) P1 Mahsubu`,
    fxRates: params.fxRates,
    actor: params.actor,
    approvedBy: params.actor.uid,
  });
  await updateDoc(crmRef, {
    advanceBalanceTry: round2(Math.max(0, avail - offset)),
    updatedAt: nowIso(),
  });
  await syncReservationSummaryFromKasa(guestFolioId);
}
