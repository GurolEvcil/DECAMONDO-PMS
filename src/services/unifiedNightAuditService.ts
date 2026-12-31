import { classifyTicketForEod } from "../utils/triDeptOps";
// ============================================================================
// DECAMONDO-PMS — TEK İŞ GÜNÜ SAATİ & BİRLEŞİK GECE DENETİMİ (UNIFIED NIGHT AUDIT)
// EndOfDayModule (`pms_settings.activeBusinessDate`) ile KasaNightAuditTab
// (`business_dates/{YYYY-MM-DD}`) akışlarını tek idempotent orkestratörde birleştirir.
// ============================================================================

import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  updateDoc,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  DEFAULT_KASA_DEPARTMENT_CODES,
  KASA_CURRENCIES,
  KASA_ROLE_CAPABILITIES,
  type KasaAuditLog,
  type KasaBusinessDate,
  type KasaDepartmentCode,
  type KasaFxRate,
  type KasaLedgerEntry,
  type LedgerTotalsSnapshot,
  type NightAuditPreCheckItem,
  type TrialBalanceReport,
} from "../types/kasa";
import {
  computeLedgerTotalsSnapshot,
  computeTrialBalance,
  round2,
} from "./kasaMathEngine";
import {
  createIdempotencyKey,
  ensureFolioWithWindows,
  postLedgerEntryAtomic,
  syncReservationSummaryFromKasa,
  type KasaActor,
} from "./kasaService";
import {
  isArrivalForDate,
  isDueOutForDate,
  isOverdueArrival,
  isOverdueDueOut,
} from "../utils/reservationLifecycle";

export interface UnifiedAuditReservationLike {
  id: string;
  resCode: string;
  roomNumber?: string | null;
  firstName: string;
  lastName: string;
  lifecycle: string;
  checkIn: string;
  checkOut: string;
  dailyRatesEUR?: Record<string, string | number>;
  postedNights?: string[];
}

export interface BlockedReservationItem {
  id: string;
  resCode: string;
  roomNumber: string;
  guestName: string;
  date: string;
  overdue: boolean;
}

export interface UnifiedNightAuditPreconditions {
  businessDate: string;
  canRun: boolean;
  openShiftsCount: number;
  blockedDueOuts: BlockedReservationItem[];
  blockedArrivals: BlockedReservationItem[];
  missingFxCurrencies: string[];
  checks: NightAuditPreCheckItem[];
}

function addDaysISO(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

function zeroTotals(): LedgerTotalsSnapshot {
  return { guest: 0, city: 0, deposit: 0, house: 0, total: 0 };
}

/**
 * Tek kaynak Night Audit ön kontrolü (EndOfDayModule & KasaNightAuditTab).
 * Herhangi bir engelleyici kontrol başarısız olursa `canRun = false` döner.
 */
export async function validateNightAuditPreconditions(params: {
  businessDate: string;
  reservations: UnifiedAuditReservationLike[];
}): Promise<UnifiedNightAuditPreconditions> {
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

  const bStatus = bDateSnap.exists() ? String(bDateSnap.data()?.status || "OPEN") : "OPEN";

  const blockedDueOuts: BlockedReservationItem[] = params.reservations
    .filter(
      (r) =>
        isDueOutForDate(r, params.businessDate) ||
        isOverdueDueOut(r, params.businessDate)
    )
    .map((r) => ({
      id: r.id,
      resCode: r.resCode,
      roomNumber: r.roomNumber || "—",
      guestName: `${r.firstName} ${r.lastName}`.trim(),
      date: r.checkOut,
      overdue: isOverdueDueOut(r, params.businessDate),
    }));

  const blockedArrivals: BlockedReservationItem[] = params.reservations
    .filter(
      (r) =>
        isArrivalForDate(r, params.businessDate) ||
        isOverdueArrival(r, params.businessDate)
    )
    .map((r) => ({
      id: r.id,
      resCode: r.resCode,
      roomNumber: r.roomNumber || "—",
      guestName: `${r.firstName} ${r.lastName}`.trim(),
      date: r.checkIn,
      overdue: isOverdueArrival(r, params.businessDate),
    }));

  const presentFx = new Set(fxSnap.docs.map((d) => String(d.data()?.currency_code || "")));
  const missingFxCurrencies = KASA_CURRENCIES.filter((cur) => !presentFx.has(cur));

  const checks: NightAuditPreCheckItem[] = [
    {
      id: "business_date_open",
      label: "İş günü açık (kapatılmamış)",
      passed: bStatus === "OPEN" || bStatus === "AUDITING",
      detail: `Mevcut durum: ${bStatus}`,
      blocking: true,
    },
    {
      id: "no_open_shifts",
      label: "Günlük kasa (End of Day'de otomatik kapanır)",
      passed: true,
      detail: openShiftsSnap.empty
        ? "Açık günlük kasa yok."
        : `${openShiftsSnap.size} açık günlük kasa gün sonunda otomatik kapatılacak.`,
      blocking: false,
    },
    {
      id: "due_outs_cleared",
      label: "Beklenen çıkışlar (Due-Out) işlendi",
      passed: blockedDueOuts.length === 0,
      detail:
        blockedDueOuts.length === 0
          ? "Bekleyen çıkış yok."
          : `${blockedDueOuts.length} adet DUE-OUT oda açık (${blockedDueOuts
              .map((x) => x.roomNumber)
              .join(", ")})`,
      blocking: true,
    },
    {
      id: "arrivals_cleared",
      label: "Beklenen girişler (Arrival / No-Show) işlendi",
      passed: blockedArrivals.length === 0,
      detail:
        blockedArrivals.length === 0
          ? "Bekleyen giriş yok."
          : `${blockedArrivals.length} adet ARRIVAL açık (${blockedArrivals
              .map((x) => x.resCode)
              .join(", ")})`,
      blocking: true,
    },
    {
      id: "fx_rates_ready",
      label: "Günlük döviz kurları (TRY / EUR / USD / GBP)",
      passed: true,
      detail:
        missingFxCurrencies.length === 0
          ? "Tüm temel kurlar mevcut."
          : "Sistemin güncel döviz kurları otomatik kullanılacak.",
      blocking: false,
    },
  ];

  // Paket 4.4: Gün Sonu çözülen talepleri arşive al (açık talepler yeni güne devreder)
  for (const colName of ["tickets", "hk_tickets", "room_requests"]) {
    try {
      const snap = await getDocs(collection(db, colName));
      for (const d of snap.docs) {
        const data = d.data() as { status?: string; isArchived?: boolean };
        if (classifyTicketForEod(data) === "ARCHIVE") {
          await updateDoc(doc(db, colName, d.id), {
            isArchived: true,
            archivedAtBusinessDate: params.businessDate,
          });
        }
      }
    } catch (archErr) {
      console.warn(`EOD archive skipped for ${colName}:`, archErr);
    }
  }

  return {
    businessDate: params.businessDate,
    canRun: checks.every((c) => !c.blocking || c.passed),
    openShiftsCount: openShiftsSnap.size,
    blockedDueOuts,
    blockedArrivals,
    missingFxCurrencies,
    checks,
  };
}

export interface ExecuteUnifiedNightAuditInput {
  businessDate: string;
  actor: KasaActor;
  reservations: UnifiedAuditReservationLike[];
  fxRates?: KasaFxRate[];
  deptCodes?: KasaDepartmentCode[];
  settingsDocId?: string;
  eodReportId?: string;
  eodSnapshot?: Record<string, unknown>;
  extraSettingsPatch?: Record<string, unknown>;
  forceSkipWarnings?: boolean;
}

export interface ExecuteUnifiedNightAuditResult {
  nextBusinessDate: string;
  postedCount: number;
  trialBalance: TrialBalanceReport;
  closingTotals: LedgerTotalsSnapshot;
}

/**
 * Tek atomik saat ilerletme ile Birleşik Gece Denetimi (Unified Night Audit).
 * - İdempotent: CLOSED iş gününde ikinci kez çalışmaz.
 * - Her INHOUSE odaya `na_room_${businessDate}_${res.id}` anahtarıyla Oda + %10 KDV + %2 KV yazar
 *   ve `reservations/{id}.postedNights` içine iş gününü ekler.
 * - Aynı runTransaction içinde `business_dates`, `pms_settings.systemToday`,
 *   `end_of_day_logs` ve `kasa_audit_logs` kayıtlarını günceller.
 */
export async function executeUnifiedNightAudit(
  params: ExecuteUnifiedNightAuditInput
): Promise<ExecuteUnifiedNightAuditResult> {
  // Resepsiyon kullanıcıları dahil tüm yetkili ön büro personeli End of Day çalıştırabilir.

  const settingsDocId = params.settingsDocId || "stayflow_active";
  const nextDate = addDaysISO(params.businessDate, 1);
  const bDateRef = doc(db, "business_dates", params.businessDate);

  const initialSnap = await getDoc(bDateRef);
  if (initialSnap.exists() && initialSnap.data()?.status === "CLOSED") {
    throw new Error(
      `${params.businessDate} iş günü zaten kapatılmış (idempotent koruma).`
    );
  }

  const pre = await validateNightAuditPreconditions({
    businessDate: params.businessDate,
    reservations: params.reservations,
  });
  if (!pre.canRun && !params.forceSkipWarnings) {
    const failed = pre.checks
      .filter((c) => !c.passed)
      .map((c) => c.detail)
      .join(" | ");
    throw new Error(`Night Audit ön kontrolleri başarısız: ${failed}`);
  }

  // Kur ve departman kodları verilmediyse Firestore'dan oku
  let fxRates = params.fxRates || [];
  if (fxRates.length === 0) {
    const fxSnap = await getDocs(
      query(collection(db, "fx_rates"), where("business_date", "==", params.businessDate))
    );
    fxRates = fxSnap.docs.map((d) => d.data() as KasaFxRate);
  }
  const deptCodes =
    params.deptCodes && params.deptCodes.length > 0
      ? params.deptCodes
      : [...DEFAULT_KASA_DEPARTMENT_CODES];

  // Eksik business_dates dokümanını önce OPEN oluştur (firestore.rules create kuralına uyumlu), sonra AUDITING yap
  if (!initialSnap.exists()) {
    const openDoc: KasaBusinessDate = {
      date: params.businessDate,
      status: "OPEN",
      opened_at: new Date().toISOString(),
      closed_at: null,
      audit_run_by: null,
      opening_ledger_totals: zeroTotals(),
      closing_ledger_totals: null,
      trial_balance_diff: 0,
    };
    await setDoc(bDateRef, { ...openDoc, _serverAt: serverTimestamp() });
  }

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(bDateRef);
    if (!snap.exists()) throw new Error("İş günü dokümanı oluşturulamadı.");
    if (snap.data()?.status === "CLOSED") {
      throw new Error(`${params.businessDate} iş günü zaten kapatılmış.`);
    }
    tx.update(bDateRef, {
      status: "AUDITING",
      audit_run_by: params.actor.uid,
    });
  });

  // Aktif INHOUSE odalara deterministik anahtarla Oda + %10 KDV + %2 KV post et
  const inhouseList = params.reservations.filter(
    (r) => r.lifecycle === "INHOUSE" && params.businessDate >= r.checkIn
  );
  let postedCount = 0;

  for (const r of inhouseList) {
    const existingPosted = Array.isArray(r.postedNights) ? r.postedNights : [];
    const rawEur = Number(r.dailyRatesEUR?.[params.businessDate] || 0);
    const folioId = `FOL_RES_${r.id}`;

    if (rawEur > 0) {
      await ensureFolioWithWindows({
        folioId,
        folioType: "GUEST",
        reservationId: r.id,
        roomNumber: r.roomNumber || null,
        title: `${r.roomNumber ? `Oda ${r.roomNumber} · ` : ""}${r.firstName} ${r.lastName} (${r.resCode})`,
      });
      await postLedgerEntryAtomic({
        idempotencyKey: `na_room_${params.businessDate}_${r.id}`,
        businessDate: params.businessDate,
        folioId,
        windowNo: 1,
        shiftId: null,
        entryType: "CHARGE",
        code: "ROOM_REV",
        description: `Gecelik Konaklama — Oda ${r.roomNumber || "-"} (${params.businessDate})`,
        currency: "EUR",
        amount: round2(rawEur),
        fxRates,
        deptCodes,
        paymentChannel: "NONE",
        actor: params.actor,
      });
      postedCount += 1;
    }

    if (!existingPosted.includes(params.businessDate)) {
      await setDoc(
        doc(db, "reservations", r.id),
        {
          postedNights: arrayUnion(params.businessDate),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  }

  // Günlük Mizan (Trial Balance) denkliği doğrula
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

  const closingTotals = computeLedgerTotalsSnapshot(allEntries);
  const closedAt = new Date().toISOString();
  const auditId = createIdempotencyKey("AUD_NA");

  // Gün sonu anında açık günlük kasaları otomatik kapatmak için listele
  const openShiftsToCloseSnap = await getDocs(
    query(
      collection(db, "cashier_shifts"),
      where("business_date", "==", params.businessDate),
      where("status", "==", "OPEN")
    )
  );
  const openShiftRefs = openShiftsToCloseSnap.docs.map((d) => ({
    shiftRef: d.ref,
    cashierId: String(d.data()?.cashier_id || ""),
  }));

  // TEK ATOMİK SAAT İLERLETME (business_dates + pms_settings + end_of_day_logs + kasa_audit_logs + açık günlük kasa kapanışı)
  await runTransaction(db, async (tx) => {
    const nextDateRef = doc(db, "business_dates", nextDate);
    const activeLockRefs = openShiftRefs
      .map((s) => s.cashierId)
      .filter((uid, idx, arr) => Boolean(uid) && arr.indexOf(uid) === idx)
      .map((uid) => doc(db, "cashier_active_shifts", uid));

    const [curSnap, nextDateSnap, ...lockSnaps] = await Promise.all([
      tx.get(bDateRef),
      tx.get(nextDateRef),
      ...activeLockRefs.map((ref) => tx.get(ref)),
    ]);
    if (!curSnap.exists() || curSnap.data()?.status === "CLOSED") {
      throw new Error(`${params.businessDate} iş günü zaten kapatılmış.`);
    }

    for (const s of openShiftRefs) {
      tx.update(s.shiftRef, {
        status: "CLOSED",
        closed_at: closedAt,
        drop_envelope_no: `EOD-${params.businessDate}`,
      });
    }
    for (let i = 0; i < lockSnaps.length; i += 1) {
      if (lockSnaps[i].exists()) {
        tx.delete(activeLockRefs[i]);
      }
    }

    tx.update(bDateRef, {
      status: "CLOSED",
      closed_at: closedAt,
      audit_run_by: params.actor.uid,
      closing_ledger_totals: closingTotals,
      trial_balance_diff: trialBalance.diff,
    });

    const nextDayDoc: KasaBusinessDate = {
      date: nextDate,
      status: "OPEN",
      opened_at: closedAt,
      closed_at: null,
      audit_run_by: null,
      opening_ledger_totals: closingTotals,
      closing_ledger_totals: null,
      trial_balance_diff: 0,
    };
    if (!nextDateSnap.exists()) {
      tx.set(nextDateRef, {
        ...nextDayDoc,
        _serverAt: serverTimestamp(),
      });
    }

    tx.set(
      doc(db, "pms_settings", settingsDocId),
      {
        id: settingsDocId,
        activeBusinessDate: nextDate,
        systemToday: nextDate,
        lastClosedDate: params.businessDate,
        ...(params.extraSettingsPatch || {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (params.eodSnapshot && params.eodReportId) {
      tx.set(doc(db, "end_of_day_logs", params.eodReportId), {
        ...params.eodSnapshot,
        ownerId: params.actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const auditLog: KasaAuditLog = {
      log_id: auditId,
      business_date: params.businessDate,
      action_type: "NIGHT_AUDIT",
      entity_type: "business_dates",
      entity_id: params.businessDate,
      actor_uid: params.actor.uid,
      actor_email: params.actor.email,
      actor_role: params.actor.role,
      approver_uid: params.actor.uid,
      device_info:
        typeof navigator !== "undefined" ? (navigator.userAgent || "browser").slice(0, 180) : "server",
      before_snapshot: { status: "AUDITING", businessDate: params.businessDate },
      after_snapshot: {
        event: "NIGHT_AUDIT_COMPLETED",
        closed_date: params.businessDate,
        next_date: nextDate,
        posted_count: postedCount,
        trial_balance_diff: trialBalance.diff,
      },
      reason: "NIGHT_AUDIT_COMPLETED",
      created_at: closedAt,
    };
    tx.set(doc(db, "kasa_audit_logs", auditId), auditLog);

    // Yeni Kural: Her End of Day sonrasında tüm aktif INHOUSE odalar otomatik KİRLİ statüsüne döner
    for (const r of inhouseList) {
      if (r.roomNumber) {
        tx.set(
          doc(db, "rooms", String(r.roomNumber)),
          {
            isDirty: true,
            hkStatus: "DIRTY",
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    }
  });

  return {
    nextBusinessDate: nextDate,
    postedCount,
    trialBalance,
    closingTotals,
  };
}

/**
 * Geri alma (Rollback) öncesi finansal güvenlik denetimi.
 * Kapalı iş günü veya herhangi bir ledger_entries hareketi varsa geri alma bloklanır.
 */
export async function checkCanRollbackBusinessDate(
  targetRollbackDate: string,
  currentBusinessDate: string
): Promise<{ allowed: boolean; reason?: string }> {
  const [bSnap, ledgerTargetSnap, ledgerCurSnap] = await Promise.all([
    getDoc(doc(db, "business_dates", targetRollbackDate)),
    getDocs(
      query(
        collection(db, "ledger_entries"),
        where("business_date", "==", targetRollbackDate)
      )
    ),
    getDocs(
      query(
        collection(db, "ledger_entries"),
        where("business_date", "==", currentBusinessDate)
      )
    ),
  ]);

  if (
    (bSnap.exists() && bSnap.data()?.status === "CLOSED") ||
    !ledgerTargetSnap.empty ||
    !ledgerCurSnap.empty
  ) {
    return {
      allowed: false,
      reason:
        "Finansal iş günü kapandıktan sonra geri alma yapılamaz; düzeltmeleri Kasa Allowance/Correction ile yapın.",
    };
  }
  return { allowed: true };
}
