import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileBarChart2,
  FolderKanban,
  Moon,
  Wallet,
  X,
} from "lucide-react";
import {
  DEFAULT_KASA_DEPARTMENT_CODES,
  KASA_ROLE_CAPABILITIES,
  resolveKasaRole,
  type CashMovement,
  type CashierShift,
  type KasaAuditLog,
  type KasaBusinessDate,
  type KasaCurrency,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFxRate,
  type KasaLedgerEntry,
  type ShiftReconciliation,
} from "../../types/kasa";
import {
  ensureDailyKasaShift,
  ensureDefaultKasaSetup,
  subscribeBusinessDate,
  subscribeCashierShifts,
  subscribeCashMovementsByShift,
  subscribeDepartmentCodes,
  subscribeFolios,
  subscribeFxRates,
  subscribeKasaAuditLogs,
  subscribeLedgerEntriesByDate,
  subscribeShiftReconciliations,
  type KasaActor,
} from "../../services/kasaService";
import KasaFrontDeskTab from "./KasaFrontDeskTab";
import KasaFolioTab, { type SimplePmsReservation } from "./KasaFolioTab";
import KasaNightAuditTab, {
  type NightAuditReservationRef,
} from "./KasaNightAuditTab";
import KasaReportsTab from "./KasaReportsTab";
import { formatRate } from "./kasaReportExport";

type KasaTabId = "FRONT_DESK" | "FOLIOS" | "NIGHT_AUDIT" | "REPORTS";

export interface KasaModuleProps {
  systemToday: string;
  formatTrDate: (iso: string) => string;
  reservations: Array<SimplePmsReservation & NightAuditReservationRef>;
  exchangeRates: Partial<Record<KasaCurrency, number>>;
  currentUserUid: string;
  currentUserEmail: string;
  currentUserName: string;
  currentUserRole: string;
}

export default function KasaModule({
  systemToday,
  formatTrDate,
  reservations,
  exchangeRates,
  currentUserUid,
  currentUserEmail,
  currentUserName,
  currentUserRole,
}: KasaModuleProps) {
  const [activeTab, setActiveTab] = useState<KasaTabId>("FRONT_DESK");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [businessDateDoc, setBusinessDateDoc] = useState<KasaBusinessDate | null>(null);
  const [fxRates, setFxRates] = useState<KasaFxRate[]>([]);
  const [deptCodes, setDeptCodes] = useState<KasaDepartmentCode[]>([
    ...DEFAULT_KASA_DEPARTMENT_CODES,
  ]);
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [autoDailyShift, setAutoDailyShift] = useState<CashierShift | null>(null);
  const [folios, setFolios] = useState<KasaFolio[]>([]);
  const [todayEntries, setTodayEntries] = useState<KasaLedgerEntry[]>([]);
  const [myShiftMovements, setMyShiftMovements] = useState<CashMovement[]>([]);
  const [reconciliations, setReconciliations] = useState<ShiftReconciliation[]>([]);
  const [auditLogs, setAuditLogs] = useState<KasaAuditLog[]>([]);

  const kasaRole = useMemo(() => resolveKasaRole(currentUserRole), [currentUserRole]);
  const actor = useMemo<KasaActor>(
    () => ({
      uid: currentUserUid || "anon",
      email: currentUserEmail || "unknown",
      name: currentUserName || currentUserEmail || "Personel",
      role: kasaRole,
    }),
    [currentUserUid, currentUserEmail, currentUserName, kasaRole]
  );

  const onNotify = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
  }, []);

  // İlk açılışta varsayılan iş günü, TDHP kodları, kur tablosu ve günlük 20.000 TL kasayı otomatik hazırla
  useEffect(() => {
    if (!currentUserUid) return;
    let cancelled = false;
    void ensureDefaultKasaSetup({
      businessDate: systemToday,
      actorUid: currentUserUid,
      fxRatesFromPms: exchangeRates,
    })
      .then(() =>
        ensureDailyKasaShift({
          businessDate: systemToday,
          actor,
          defaultTryFloat: 20000,
        })
      )
      .then((shift) => {
        if (!cancelled) setAutoDailyShift(shift);
      })
      .catch((err) => {
        console.warn("KASA daily setup warning:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [systemToday, currentUserUid, exchangeRates, actor]);

  // Gerçek zamanlı abonelikler
  useEffect(() => {
    if (!currentUserUid) return;
    const onErr = (err: unknown) => {
      console.warn("KASA listener error:", err);
    };
    const u1 = subscribeBusinessDate(systemToday, setBusinessDateDoc, onErr);
    const u2 = subscribeFxRates(systemToday, setFxRates, onErr);
    const u3 = subscribeDepartmentCodes(
      (items) => {
        if (items.length > 0) setDeptCodes(items);
      },
      onErr
    );
    const u4 = subscribeCashierShifts(systemToday, setShifts, onErr);
    const u5 = subscribeFolios(setFolios, onErr);
    const u6 = subscribeLedgerEntriesByDate(systemToday, setTodayEntries, onErr);
    const u7 = subscribeShiftReconciliations(systemToday, setReconciliations, onErr);
    const u8 = subscribeKasaAuditLogs(systemToday, setAuditLogs, onErr);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
    };
  }, [systemToday, currentUserUid]);

  // Paylaşımlı günlük kasa: End of Day'e kadar açık kalır
  const activeDailyShift = useMemo(
    () => shifts.find((s) => s.status === "OPEN") || autoDailyShift || null,
    [shifts, autoDailyShift]
  );

  useEffect(() => {
    if (!activeDailyShift) {
      setMyShiftMovements([]);
      return;
    }
    return subscribeCashMovementsByShift(activeDailyShift.shift_id, setMyShiftMovements);
  }, [activeDailyShift?.shift_id]);

  const eurRate = fxRates.find((r) => r.currency_code === "EUR")?.cb_rate;
  const usdRate = fxRates.find((r) => r.currency_code === "USD")?.cb_rate;

  const tabs: Array<{ id: KasaTabId; label: string; icon: React.ReactNode }> = [
    { id: "FRONT_DESK", label: "Günlük Kasa", icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: "FOLIOS", label: "Folyolar (4 Pencere)", icon: <FolderKanban className="w-3.5 h-3.5" /> },
    { id: "NIGHT_AUDIT", label: "Night Audit", icon: <Moon className="w-3.5 h-3.5" /> },
    { id: "REPORTS", label: "Raporlar & Denetim", icon: <FileBarChart2 className="w-3.5 h-3.5" /> },
  ];

  if (!currentUserUid) {
    return (
      <div className="w-full max-w-[1440px] mx-auto p-6 rounded-xl border border-slate-300 bg-white text-center text-xs font-semibold text-slate-600">
        KASA modülü için kullanıcı oturumu doğrulanıyor...
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-3">
      {/* Üst Fütüristik KASA Durum Çubuğu */}
      <div className="pms-futuristic-header rounded-xl p-3.5 text-slate-100 border border-cyan-500/25 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold tracking-wide">
                KASA &amp; ÖN BÜRO FİNANS
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
                İş Günü: {formatTrDate(systemToday)} ({businessDateDoc?.status || "OPEN"})
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                End of Day&apos;e Kadar Açık
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-600">
                {KASA_ROLE_CAPABILITIES[kasaRole].label}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
              Kur Kilidi: EUR {eurRate ? formatRate(eurRate) : "—"} · USD {usdRate ? formatRate(usdRate) : "—"} · Açılış Kasası: 20.000 TL
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === t.id
                  ? "bg-[#F3E083] text-slate-950 border border-[#cfb444]"
                  : "bg-slate-800/80 text-slate-200 border border-slate-700 hover:bg-slate-700"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bildirim Bandı */}
      {notice && (
        <div
          role="alert"
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-rose-50 border-rose-300 text-rose-900"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Aktif Sekme */}
      {activeTab === "FRONT_DESK" && (
        <KasaFrontDeskTab
          businessDate={systemToday}
          actor={actor}
          myOpenShift={activeDailyShift}
          shifts={shifts}
          folios={folios}
          reservations={reservations}
          todayEntries={todayEntries}
          myShiftMovements={myShiftMovements}
          fxRates={fxRates}
          deptCodes={deptCodes}
          onNotify={onNotify}
        />
      )}

      {activeTab === "FOLIOS" && (
        <KasaFolioTab
          businessDate={systemToday}
          actor={actor}
          myOpenShift={activeDailyShift}
          folios={folios}
          reservations={reservations}
          fxRates={fxRates}
          deptCodes={deptCodes}
          onNotify={onNotify}
        />
      )}

      {activeTab === "NIGHT_AUDIT" && (
        <KasaNightAuditTab
          businessDate={systemToday}
          businessDateDoc={businessDateDoc}
          actor={actor}
          reservations={reservations}
          folios={folios}
          todayEntries={todayEntries}
          fxRates={fxRates}
          deptCodes={deptCodes}
          onNotify={onNotify}
          shift={activeDailyShift}
        />
      )}

      {activeTab === "REPORTS" && (
        <KasaReportsTab
          businessDate={systemToday}
          businessDateDoc={businessDateDoc}
          role={kasaRole}
          shifts={shifts}
          reconciliations={reconciliations}
          todayEntries={todayEntries}
          fxMovements={myShiftMovements}
          auditLogs={auditLogs}
          pendingInvoiceFolios={folios.filter((f) => Boolean(f.pendingInvoice))}
        />
      )}
    </div>
  );
}
