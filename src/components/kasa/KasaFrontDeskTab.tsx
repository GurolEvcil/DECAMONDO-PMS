import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Receipt,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  KASA_CURRENCIES,
  KASA_ROLE_CAPABILITIES,
  type CashMovement,
  type CashierShift,
  type CurrencyAmountMap,
  type KasaCurrency,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFxRate,
  type KasaLedgerEntry,
} from "../../types/kasa";
import { computeShiftTheoreticalCash, zeroCurrencyMap } from "../../services/kasaMathEngine";
import {
  ensureFolioWithWindows,
  openCashierShift,
  postCashExpenseAtomic,
  postFxExchangeAtomic,
  postPaidOutAtomic,
  verifyShiftHandoverByGeneralCashier,
  type KasaActor,
} from "../../services/kasaService";
import { formatAmount, formatRate } from "./kasaReportExport";

interface KasaFrontDeskTabProps {
  businessDate: string;
  actor: KasaActor;
  myOpenShift: CashierShift | null;
  shifts: CashierShift[];
  folios: KasaFolio[];
  todayEntries: KasaLedgerEntry[];
  myShiftMovements: CashMovement[];
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  onNotify: (type: "success" | "error", text: string) => void;
  onGoToBlindDrop: () => void;
}

export default function KasaFrontDeskTab({
  businessDate,
  actor,
  myOpenShift,
  shifts,
  folios,
  todayEntries,
  myShiftMovements,
  fxRates,
  deptCodes,
  onNotify,
  onGoToBlindDrop,
}: KasaFrontDeskTabProps) {
  const caps = KASA_ROLE_CAPABILITIES[actor.role];
  const [maskBalances, setMaskBalances] = useState(true);
  const [busy, setBusy] = useState(false);

  // Vardiya açılış sabit avans formu
  const [floatDraft, setFloatDraft] = useState<CurrencyAmountMap>({
    TRY: 5000,
    EUR: 0,
    USD: 0,
    GBP: 0,
  });

  // Aktif hızlı aksiyon paneli
  const [activeAction, setActiveAction] = useState<
    null | "FX" | "PAID_OUT" | "EXPENSE" | "HOUSE_FOLIO"
  >(null);

  // Döviz Bozma formu
  const [fxMode, setFxMode] = useState<"FX_BUY" | "FX_SELL">("FX_BUY");
  const [fxCur, setFxCur] = useState<Exclude<KasaCurrency, "TRY">>("EUR");
  const [fxAmount, setFxAmount] = useState("");
  const [fxRateInput, setFxRateInput] = useState("");
  const [fxDocNo, setFxDocNo] = useState("");

  // Paid-Out formu
  const [poFolioId, setPoFolioId] = useState("");
  const [poCur, setPoCur] = useState<KasaCurrency>("TRY");
  const [poAmount, setPoAmount] = useState("");
  const [poDocNo, setPoDocNo] = useState("");
  const [poDesc, setPoDesc] = useState("");
  const [poApprover, setPoApprover] = useState("");

  // Masraf formu
  const [expCur, setExpCur] = useState<KasaCurrency>("TRY");
  const [expAmount, setExpAmount] = useState("");
  const [expDocNo, setExpDocNo] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expApprover, setExpApprover] = useState("");

  // Sanal Folyo (PM) formu
  const [pmCode, setPmCode] = useState("PM-9001");
  const [pmTitle, setPmTitle] = useState("");

  const guestFolios = useMemo(
    () => folios.filter((f) => f.folio_type === "GUEST"),
    [folios]
  );

  const closedUnverifiedShifts = useMemo(
    () => shifts.filter((s) => s.status === "CLOSED"),
    [shifts]
  );

  const theoretical = useMemo(() => {
    if (!myOpenShift) {
      return {
        theoreticalCashByCurrency: zeroCurrencyMap(),
        dropNetByCurrency: zeroCurrencyMap(),
        posTotalsByTerminal: {} as Record<string, number>,
        virtualPosTotalTry: 0,
        bankTotalTry: 0,
      };
    }
    return computeShiftTheoreticalCash(myOpenShift, todayEntries, myShiftMovements);
  }, [myOpenShift, todayEntries, myShiftMovements]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await openCashierShift({
        businessDate,
        actor,
        openingFloat: floatDraft,
      });
      onNotify("success", "Kasiyer vardiyanız sabit avans ile açıldı.");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Vardiya açılamadı.");
    } finally {
      setBusy(false);
    }
  };

  const handleSelectFxMode = (nextMode: "FX_BUY" | "FX_SELL", cur: Exclude<KasaCurrency, "TRY">) => {
    setFxMode(nextMode);
    setFxCur(cur);
    const found = fxRates.find((r) => r.currency_code === cur);
    if (found) {
      setFxRateInput(String(nextMode === "FX_BUY" ? found.buy_rate : found.sell_rate));
    }
  };

  const handleSubmitFx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOpenShift) return;
    setBusy(true);
    try {
      await postFxExchangeAtomic({
        businessDate,
        shiftId: myOpenShift.shift_id,
        mode: fxMode,
        foreignCurrency: fxCur,
        foreignAmount: Number(fxAmount),
        appliedRate: Number(fxRateInput),
        docNo: fxDocNo,
        actor,
      });
      onNotify("success", "Döviz bozma işlemi kasaya işlendi.");
      setFxAmount("");
      setFxDocNo("");
      setActiveAction(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Döviz bozma hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPaidOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOpenShift) return;
    setBusy(true);
    try {
      await postPaidOutAtomic({
        businessDate,
        folioId: poFolioId,
        windowNo: 2,
        shiftId: myOpenShift.shift_id,
        positiveAmount: Number(poAmount),
        currency: poCur,
        docNo: poDocNo,
        description: poDesc,
        fxRates,
        deptCodes,
        actor,
        approvedBy: poApprover.trim() || null,
      });
      onNotify("success", "Paid-Out işlemi hem kasadan düşüldü hem misafir folyosuna borç yazıldı.");
      setPoAmount("");
      setPoDocNo("");
      setPoDesc("");
      setPoApprover("");
      setActiveAction(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Paid-Out hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOpenShift) return;
    setBusy(true);
    try {
      await postCashExpenseAtomic({
        businessDate,
        shiftId: myOpenShift.shift_id,
        currency: expCur,
        amount: Number(expAmount),
        docNo: expDocNo,
        description: expDesc,
        approvedBy: expApprover.trim() || actor.uid,
        actor,
      });
      onNotify("success", "Onaylı kasa masrafı kaydedildi.");
      setExpAmount("");
      setExpDocNo("");
      setExpDesc("");
      setExpApprover("");
      setActiveAction(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Masraf kaydı hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHouseFolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pmTitle.trim()) return;
    setBusy(true);
    try {
      const code = pmCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || `PM${Date.now()}`;
      await ensureFolioWithWindows({
        folioId: `FOL_PM_${code}`,
        folioType: "HOUSE",
        title: `${code} · ${pmTitle.trim()}`,
      });
      onNotify("success", `Sanal folyo (${code}) oluşturuldu.`);
      setPmTitle("");
      setActiveAction(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Sanal folyo oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyShift = async (shiftId: string) => {
    setBusy(true);
    try {
      await verifyShiftHandoverByGeneralCashier({ shiftId, actor });
      onNotify("success", "Vardiya zarfı Genel Kasa tarafından teslim alındı ve kilitlendi.");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Teslim alma hatası.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Vardiya Yoksa Açılış Formu */}
      {!myOpenShift ? (
        <form
          onSubmit={handleOpenShift}
          className="bg-white border border-slate-300 rounded-xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-50 border border-cyan-200 text-cyan-700">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Aktif Vardiyanız Bulunmuyor — Kasa Vardiyası Aç
              </h3>
              <p className="text-xs text-slate-500">
                Her kasiyerin aynı anda en fazla 1 açık vardiyası olabilir. Sabit avans (Float) gün içi tahsilattan ayrı izlenir.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {KASA_CURRENCIES.map((cur) => (
              <div key={cur}>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Açılış Avansı ({cur})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={floatDraft[cur]}
                  onChange={(e) =>
                    setFloatDraft((prev) => ({
                      ...prev,
                      [cur]: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold tabular-nums focus:outline-none focus:border-cyan-600"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy || !caps.canOpenCloseShift}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-cyan-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
            >
              {busy ? "Açılıyor..." : "VARDİYA AÇ (OPEN)"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Açık Vardiya Başlığı */}
          <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold">
                    Açık Vardiya: {myOpenShift.shift_id}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    OPEN
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Kasiyer: {myOpenShift.cashier_name} · Açılış:{" "}
                  {new Date(myOpenShift.opened_at).toLocaleTimeString("tr-TR")} · İş Günü: {myOpenShift.business_date}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMaskBalances((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200 cursor-pointer"
                title="Kör Sayım modu açıkken bakiye gizli tutulur"
              >
                {maskBalances ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{maskBalances ? "Bakiyeyi Göster" : "Kör Sayım Gizle"}</span>
              </button>
              <button
                type="button"
                onClick={onGoToBlindDrop}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Kör Sayım Kapanışa Geç</span>
              </button>
            </div>
          </div>

          {/* Döviz Bazlı Dinamik Kasa Özet Kartları */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {KASA_CURRENCIES.map((cur) => {
              const theo = theoretical.theoreticalCashByCurrency[cur];
              const flt = myOpenShift.opening_float_by_currency[cur] || 0;
              return (
                <div
                  key={cur}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>{cur} ÖN KASA</span>
                    <Banknote className="w-4 h-4 text-cyan-600" />
                  </div>
                  <div className="mt-1.5 text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                    {maskBalances ? "••••••" : formatAmount(theo, cur)}
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500 font-mono">
                    Sabit Avans (Float): {formatAmount(flt, cur)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Hızlı Kasa Aksiyonları */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleSelectFxMode("FX_BUY", "EUR");
                setActiveAction(activeAction === "FX" ? null : "FX");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Döviz Bozma (FX)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!poFolioId && guestFolios[0]) setPoFolioId(guestFolios[0].folio_id);
                setActiveAction(activeAction === "PAID_OUT" ? null : "PAID_OUT");
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              <Banknote className="w-3.5 h-3.5" />
              <span>Paid-Out (Odadan Nakit Çıkışı)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAction(activeAction === "EXPENSE" ? null : "EXPENSE")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Onaylı Kasa Masrafı</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAction(activeAction === "HOUSE_FOLIO" ? null : "HOUSE_FOLIO")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Sanal Folyo (PM) Aç</span>
            </button>
          </div>

          {/* Döviz Bozma Paneli */}
          {activeAction === "FX" && (
            <form
              onSubmit={handleSubmitFx}
              className="bg-cyan-50/70 border border-cyan-300 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">İşlem</label>
                <select
                  value={fxMode}
                  onChange={(e) => handleSelectFxMode(e.target.value as "FX_BUY" | "FX_SELL", fxCur)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                >
                  <option value="FX_BUY">Döviz Alış (Kasaya +)</option>
                  <option value="FX_SELL">Döviz Satış (Kasadan -)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Döviz</label>
                <select
                  value={fxCur}
                  onChange={(e) =>
                    handleSelectFxMode(fxMode, e.target.value as Exclude<KasaCurrency, "TRY">)
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                >
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Tutar ({fxCur})</label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={fxAmount}
                  onChange={(e) => setFxAmount(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Kur (TL)</label>
                <input
                  type="number"
                  required
                  min={0.0001}
                  step="0.0001"
                  value={fxRateInput}
                  onChange={(e) => setFxRateInput(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Makbuz No</label>
                <input
                  type="text"
                  value={fxDocNo}
                  onChange={(e) => setFxDocNo(e.target.value)}
                  placeholder="FX-001"
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Kaydet ({formatAmount((Number(fxAmount) || 0) * (Number(fxRateInput) || 0), "TRY")})
              </button>
            </form>
          )}

          {/* Paid-Out Paneli */}
          {activeAction === "PAID_OUT" && (
            <form
              onSubmit={handleSubmitPaidOut}
              className="bg-rose-50/70 border border-rose-300 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Guest Folyo</label>
                <select
                  required
                  value={poFolioId}
                  onChange={(e) => setPoFolioId(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                >
                  <option value="">Folyo Seçin...</option>
                  {guestFolios.map((f) => (
                    <option key={f.folio_id} value={f.folio_id}>
                      {f.room_number ? `Oda ${f.room_number} · ` : ""}
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Döviz & Tutar</label>
                <div className="flex gap-1">
                  <select
                    value={poCur}
                    onChange={(e) => setPoCur(e.target.value as KasaCurrency)}
                    className="w-16 px-1 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={poAmount}
                    onChange={(e) => setPoAmount(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Belge No</label>
                <input
                  type="text"
                  value={poDocNo}
                  onChange={(e) => setPoDocNo(e.target.value)}
                  placeholder="PO-001"
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Açıklama *</label>
                <input
                  type="text"
                  required
                  value={poDesc}
                  onChange={(e) => setPoDesc(e.target.value)}
                  placeholder="Taksi / Kargo vb."
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Paid-Out İşle
              </button>
              <div className="sm:col-span-6 text-[10px] text-rose-800 flex items-center gap-2">
                <span>Limit üstü ise onaylayan UID:</span>
                <input
                  type="text"
                  value={poApprover}
                  onChange={(e) => setPoApprover(e.target.value)}
                  placeholder="Opsiyonel yönetici UID"
                  className="px-2 py-0.5 bg-white border border-rose-200 rounded text-[10px] font-mono"
                />
                <span>(Mevcut limit: {Number.isFinite(caps.paidOutLimitTry) ? `${caps.paidOutLimitTry.toLocaleString("tr-TR")} ₺` : "Limitsiz"})</span>
              </div>
            </form>
          )}

          {/* Onaylı Masraf Paneli */}
          {activeAction === "EXPENSE" && (
            <form
              onSubmit={handleSubmitExpense}
              className="bg-slate-100 border border-slate-300 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Döviz & Tutar</label>
                <div className="flex gap-1">
                  <select
                    value={expCur}
                    onChange={(e) => setExpCur(e.target.value as KasaCurrency)}
                    className="w-16 px-1 py-1.5 bg-white border border-slate-300 rounded text-xs font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Fiş / Belge No *</label>
                <input
                  type="text"
                  required
                  value={expDocNo}
                  onChange={(e) => setExpDocNo(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Açıklama *</label>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Onaylayan UID</label>
                <input
                  type="text"
                  value={expApprover}
                  onChange={(e) => setExpApprover(e.target.value)}
                  placeholder={actor.uid.slice(0, 8)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
              >
                Masraf Kaydet
              </button>
            </form>
          )}

          {/* Sanal Folyo (PM) Paneli */}
          {activeAction === "HOUSE_FOLIO" && (
            <form
              onSubmit={handleCreateHouseFolio}
              className="bg-indigo-50/70 border border-indigo-300 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-1">PM Kodu</label>
                <input
                  type="text"
                  required
                  value={pmCode}
                  onChange={(e) => setPmCode(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono uppercase"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-700 mb-1">Sanal Folyo Adı (Dış Misafir / Restoran / SPA) *</label>
                <input
                  type="text"
                  required
                  value={pmTitle}
                  onChange={(e) => setPmTitle(e.target.value)}
                  placeholder="Örn: Dış SPA Misafiri / Toplantı Salonu"
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold cursor-pointer"
              >
                PM Folyo Oluştur
              </button>
            </form>
          )}

          {/* Vardiya Nakit Hareketleri Tablosu */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-extrabold text-slate-800">
              Aktif Vardiya Fiziki Nakit Hareketleri ({myShiftMovements.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2 text-left">Saat</th>
                    <th className="px-3 py-2 text-left">Tür</th>
                    <th className="px-3 py-2 text-right">Tutar</th>
                    <th className="px-3 py-2 text-right">Karşı / Kur</th>
                    <th className="px-3 py-2 text-left">Belge</th>
                    <th className="px-3 py-2 text-left">Açıklama</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myShiftMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                        Henüz nakit hareketi yok.
                      </td>
                    </tr>
                  ) : (
                    myShiftMovements.map((m) => (
                      <tr key={m.movement_id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {new Date(m.created_at).toLocaleTimeString("tr-TR")}
                        </td>
                        <td className="px-3 py-2 font-bold">{m.type}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                          {formatAmount(m.amount, m.currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-[11px]">
                          {m.counter_currency && m.counter_amount != null
                            ? `${formatAmount(m.counter_amount, m.counter_currency)} (@${formatRate(m.fx_rate || 1)})`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">{m.doc_no || "—"}</td>
                        <td className="px-3 py-2">{m.description}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Genel Kasa: Teslim Bekleyen Kapatılmış Vardiyalar */}
      {caps.canVerifyHandover && closedUnverifiedShifts.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950">
            <ShieldCheck className="w-4 h-4 text-amber-700" />
            <span>Genel Kasa Teslim Onayı Bekleyen Vardiyalar ({closedUnverifiedShifts.length})</span>
          </div>
          <div className="divide-y divide-amber-200">
            {closedUnverifiedShifts.map((s) => (
              <div
                key={s.shift_id}
                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold">{s.shift_id}</span> · {s.cashier_name} · Zarf No:{" "}
                  <span className="font-mono font-bold">#{s.drop_envelope_no || "-"}</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleVerifyShift(s.shift_id)}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Zarfı Teslim Al (VERIFIED)
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
