import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Moon,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  KASA_CURRENCIES,
  KASA_ROLE_CAPABILITIES,
  type CashierShift,
  type KasaCurrency,
  type KasaBusinessDate,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFxRate,
  type KasaLedgerEntry,
  type NightAuditPreCheckResult,
} from "../../types/kasa";
import { computeTrialBalance } from "../../services/kasaMathEngine";
import {
  ensureFolioWithWindows,
  recordEodCashCount,
  type KasaActor,
  type NightAuditRoomChargeItem,
} from "../../services/kasaService";
import {
  executeUnifiedNightAudit,
  validateNightAuditPreconditions,
  type UnifiedNightAuditPreconditions,
} from "../../services/unifiedNightAuditService";
import { formatTry } from "./kasaReportExport";

export interface NightAuditReservationRef {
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

interface KasaNightAuditTabProps {
  businessDate: string;
  businessDateDoc: KasaBusinessDate | null;
  actor: KasaActor;
  reservations: NightAuditReservationRef[];
  folios: KasaFolio[];
  todayEntries: KasaLedgerEntry[];
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  onNotify: (type: "success" | "error", text: string) => void;
  shift?: CashierShift | null;
}

export default function KasaNightAuditTab({
  businessDate,
  businessDateDoc,
  actor,
  reservations,
  folios,
  todayEntries,
  fxRates,
  deptCodes,
  onNotify,
  shift,
}: KasaNightAuditTabProps) {
  const caps = KASA_ROLE_CAPABILITIES[actor.role];
  const [preChecks, setPreChecks] = useState<UnifiedNightAuditPreconditions | null>(null);
  const [checking, setChecking] = useState(false);
  const [running, setRunning] = useState(false);
  const [eodCounts, setEodCounts] = useState<Record<string, string>>({});
  const [eodReason, setEodReason] = useState("");
  const [eodBusy, setEodBusy] = useState(false);
  const [eodResult, setEodResult] = useState("");

  const handleEodCount = async () => {
    if (!shift) return;
    setEodBusy(true);
    try {
      const counted: Partial<Record<KasaCurrency, number>> = {};
      for (const cur of KASA_CURRENCIES) counted[cur] = Number(eodCounts[cur] || 0);
      const res = await recordEodCashCount({
        shiftId: shift.shift_id,
        countedByCurrency: counted,
        varianceReason: eodReason,
        actor,
      });
      setEodResult(
        res.reconciliations
          .map(
            (r) =>
              `${r.currency}: beklenen ${r.expected_amount.toFixed(2)} · sayılan ${r.counted_amount.toFixed(2)} · fark ${r.variance_amount.toFixed(2)} (${r.variance_type})`
          )
          .join("\n")
      );
      onNotify(
        res.hasVariance ? "error" : "success",
        res.hasVariance ? "Kasa farkı kaydedildi (kasa_audit_logs)." : "Kasa sayımı dengede."
      );
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Kasa sayımı kaydedilemedi.");
    } finally {
      setEodBusy(false);
    }
  };

  const inhouseList = useMemo(
    () => reservations.filter((r) => r.lifecycle === "INHOUSE"),
    [reservations]
  );

  const loadChecks = useCallback(async () => {
    setChecking(true);
    try {
      const res = await validateNightAuditPreconditions({
        businessDate,
        reservations,
      });
      setPreChecks(res);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Ön kontroller yüklenemedi.");
    } finally {
      setChecking(false);
    }
  }, [businessDate, reservations, onNotify]);

  useEffect(() => {
    void loadChecks();
  }, [loadChecks]);

  const previewRoomCharges = useMemo<NightAuditRoomChargeItem[]>(() => {
    return inhouseList.map((r) => {
      const rawRate = r.dailyRatesEUR?.[businessDate];
      const eurVal = Number(rawRate || 0);
      return {
        reservationId: r.id,
        roomNumber: r.roomNumber || "-",
        folioId: `FOL_RES_${r.id}`,
        amountEurOrTry: eurVal > 0 ? eurVal : 0,
        currency: "EUR",
        description: `Gecelik Konaklama — Oda ${r.roomNumber || "-"} (${businessDate})`,
      };
    });
  }, [inhouseList, businessDate]);

  const liveTrialBalance = useMemo(() => {
    return computeTrialBalance({
      businessDate,
      openingTotals: businessDateDoc?.opening_ledger_totals || {
        guest: 0,
        city: 0,
        deposit: 0,
        house: 0,
        total: 0,
      },
      todayEntries,
      allEntriesUpToToday: todayEntries,
    });
  }, [businessDate, businessDateDoc, todayEntries]);

  const handleRunNightAudit = async () => {
    if (!caps.canRunNightAudit) {
      onNotify("error", "Night Audit çalıştırmak için Gece Denetçisi veya Yönetici yetkisi gerekir.");
      return;
    }
    setRunning(true);
    try {
      // Eksik Guest folyolarını oluştur
      for (const r of inhouseList) {
        const fId = `FOL_RES_${r.id}`;
        if (!folios.some((f) => f.folio_id === fId)) {
          await ensureFolioWithWindows({
            folioId: fId,
            folioType: "GUEST",
            reservationId: r.id,
            roomNumber: r.roomNumber || null,
            title: `${r.roomNumber ? `Oda ${r.roomNumber} · ` : ""}${r.firstName} ${r.lastName} (${r.resCode})`,
          });
        }
      }

      const result = await executeUnifiedNightAudit({
        businessDate,
        actor,
        reservations,
        fxRates,
        deptCodes,
      });

      onNotify(
        "success",
        `Birleşik Night Audit tamamlandı! ${result.postedCount} odaya gecelik ücret post edildi. Yeni iş günü: ${result.nextBusinessDate}`
      );
      await loadChecks();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Night Audit hatası.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-300">
            <Moon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">
              Gece Denetimi (Night Audit) Sihirbazı — {businessDate}
            </h3>
            <p className="text-[11px] text-slate-400">
              İş Günü Durumu: <strong className="text-cyan-300">{businessDateDoc?.status || "OPEN"}</strong> · Idempotent (günde 1 kez çalışır)
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={() => void loadChecks()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
          <span>Kontrolleri Yenile</span>
        </button>
      </div>

      {/* Ön Kontrol Listesi */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-cyan-700" />
          <span>1. Adım: Otomatik Ön Kontroller</span>
        </div>
        <div className="divide-y divide-slate-100">
          {preChecks?.checks.map((c) => (
            <div key={c.id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {c.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span className="font-bold text-slate-800">{c.label}</span>
              </div>
              <span
                className={`text-[11px] font-mono ${
                  c.passed ? "text-emerald-700" : "text-rose-700 font-bold"
                }`}
              >
                {c.detail}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Canlı Mizan Özeti */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Açılış Devir</div>
          <div className="text-sm font-mono font-extrabold text-slate-900 mt-1">
            {formatTry(liveTrialBalance.openingTotals.total)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Net Gelir + Vergi</div>
          <div className="text-sm font-mono font-extrabold text-slate-900 mt-1">
            {formatTry(liveTrialBalance.todayNetRevenueAndTax)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Net Tahsilat</div>
          <div className="text-sm font-mono font-extrabold text-emerald-700 mt-1">
            {formatTry(liveTrialBalance.todayNetPayments)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Mizan Farkı</div>
          <div
            className={`text-sm font-mono font-extrabold mt-1 ${
              liveTrialBalance.isBalanced ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {formatTry(liveTrialBalance.diff)} {liveTrialBalance.isBalanced ? "✓" : "✗"}
          </div>
        </div>
      </div>

      {/* Gün Sonu Kasa Sayımı */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
          Gün Sonu Kasa Sayımı (kör sayım)
        </div>
        {!shift ? (
          <div className="text-[11px] text-slate-500">Açık günlük kasa bulunamadı.</div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {KASA_CURRENCIES.map((cur) => (
                <label key={cur} className="text-[10px] font-bold uppercase text-slate-500">
                  Sayılan {cur}
                  <input
                    type="number"
                    step="0.01"
                    value={eodCounts[cur] ?? ""}
                    onChange={(e) => setEodCounts((p) => ({ ...p, [cur]: e.target.value }))}
                    className="mt-1 w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </label>
              ))}
            </div>
            <input
              type="text"
              placeholder="Fark varsa açıklama (zorunlu)"
              value={eodReason}
              onChange={(e) => setEodReason(e.target.value)}
              className="w-full px-2 py-1.5 border border-slate-300 rounded-lg text-xs"
            />
            <button
              type="button"
              disabled={eodBusy}
              onClick={() => void handleEodCount()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Sayımı Kaydet
            </button>
            {eodResult && <div className="text-[11px] font-mono text-slate-700 whitespace-pre-line">{eodResult}</div>}
          </>
        )}
      </div>

      {/* Gecelik Post Edilecek Odalar Önizleme */}
      <div className="bg-white border border-slate-300 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-extrabold text-slate-800">
          2. Adım: Gecelik Oda + Vergi (%10 KDV + %2 KV) Post Önizlemesi ({previewRoomCharges.length} Oda)
        </div>
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">Oda</th>
                <th className="px-3 py-2 text-left">Açıklama</th>
                <th className="px-3 py-2 text-right">Tutar (EUR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewRoomCharges.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-6 text-center text-slate-400">
                    Aktif konaklayan (In-House) oda bulunmuyor.
                  </td>
                </tr>
              ) : (
                previewRoomCharges.map((rc) => (
                  <tr key={rc.reservationId}>
                    <td className="px-3 py-1.5 font-mono font-bold">{rc.roomNumber}</td>
                    <td className="px-3 py-1.5">{rc.description}</td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold">
                      {rc.amountEurOrTry.toFixed(2)} €
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={running || !preChecks?.canRun || !caps.canRunNightAudit}
          onClick={() => void handleRunNightAudit()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
        >
          <Moon className="w-4 h-4" />
          <span>{running ? "Night Audit Çalışıyor..." : "NIGHT AUDIT ÇALIŞTIR VE GÜNÜ KAPAT"}</span>
        </button>
      </div>
    </div>
  );
}
