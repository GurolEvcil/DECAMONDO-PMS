import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  Lock,
  Plus,
  Scissors,
  Search,
  Undo2,
} from "lucide-react";
import {
  DEFAULT_FOLIO_WINDOWS,
  KASA_CURRENCIES,
  KASA_REASON_CODES,
  type CashierShift,
  type FolioType,
  type FolioWindowNo,
  type KasaCurrency,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFxRate,
  type KasaInvoice,
  type KasaInvoiceType,
  type KasaLedgerEntry,
  type LedgerPaymentChannel,
} from "../../types/kasa";
import {
  calculateTurkishTaxBreakdown,
  computeFolioBalances,
  convertToTryLocked,
} from "../../services/kasaMathEngine";
import {
  cancelInvoiceAtomic,
  ensureFolioWithWindows,
  issueInvoiceAtomic,
  postAllowanceAtomic,
  postCorrectionEntryAtomic,
  postLedgerEntryAtomic,
  postRefundAtomic,
  postVoidEntryAtomic,
  splitTransactionAtomic,
  subscribeInvoicesByFolio,
  subscribeLedgerEntriesByFolio,
  transferFolioEntryAtomic,
  type KasaActor,
} from "../../services/kasaService";
import { formatAmount, formatRate, formatTry } from "./kasaReportExport";

export interface SimplePmsReservation {
  id: string;
  resCode: string;
  roomNumber?: string | null;
  firstName: string;
  lastName: string;
  lifecycle: string;
  companyName?: string;
}

interface KasaFolioTabProps {
  businessDate: string;
  actor: KasaActor;
  myOpenShift: CashierShift | null;
  folios: KasaFolio[];
  reservations: SimplePmsReservation[];
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  onNotify: (type: "success" | "error", text: string) => void;
}

export default function KasaFolioTab({
  businessDate,
  actor,
  myOpenShift,
  folios,
  reservations,
  fxRates,
  deptCodes,
  onNotify,
}: KasaFolioTabProps) {
  const [filterType, setFilterType] = useState<"ALL" | FolioType>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFolioId, setSelectedFolioId] = useState<string | null>(null);
  const [activeWindow, setActiveWindow] = useState<"ALL" | FolioWindowNo>("ALL");
  const [folioEntries, setFolioEntries] = useState<KasaLedgerEntry[]>([]);
  const [folioInvoices, setFolioInvoices] = useState<KasaInvoice[]>([]);
  const [busy, setBusy] = useState(false);

  // Yeni folyo açma (Rezervasyondan / Cari)
  const [showOpenFolio, setShowOpenFolio] = useState(false);
  const [newCityName, setNewCityName] = useState("");

  // Aksiyon modları
  const [panel, setPanel] = useState<
    null | "CHARGE" | "PAYMENT" | "TRANSFER_CITY" | "INVOICE" | "ROW_OP"
  >(null);

  // Charge form
  const revenueCodes = useMemo(
    () => deptCodes.filter((d) => d.category === "REVENUE" && d.is_active),
    [deptCodes]
  );
  const [chgCode, setChgCode] = useState("ROOM_REV");
  const [chgCur, setChgCur] = useState<KasaCurrency>("TRY");
  const [chgAmount, setChgAmount] = useState("");
  const [chgWin, setChgWin] = useState<FolioWindowNo>(2);
  const [chgDesc, setChgDesc] = useState("");

  // Payment form
  const [payChannel, setPayChannel] = useState<Exclude<LedgerPaymentChannel, "NONE" | "CITY_LEDGER">>("CASH");
  const [payCur, setPayCur] = useState<KasaCurrency>("TRY");
  const [payAmount, setPayAmount] = useState("");
  const [payWin, setPayWin] = useState<FolioWindowNo>(2);
  const [payTerminal, setPayTerminal] = useState("POS-01");
  const [payCardLast4, setPayCardLast4] = useState("");
  const [payDocNo, setPayDocNo] = useState("");
  const [payDesc, setPayDesc] = useState("");

  // Transfer / City Ledger
  const [targetFolioId, setTargetFolioId] = useState("");
  const [targetWin, setTargetWin] = useState<FolioWindowNo>(1);
  const [trfAmount, setTrfAmount] = useState("");
  const [trfCur, setTrfCur] = useState<KasaCurrency>("TRY");
  const [trfDesc, setTrfDesc] = useState("");

  // Invoice form
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [invType, setInvType] = useState<KasaInvoiceType>("E_ARSIV");
  const [invNo, setInvNo] = useState("");
  const [invTaxId, setInvTaxId] = useState("");
  const [invTitle, setInvTitle] = useState("");

  // Row op (VOID / CORRECTION / ALLOWANCE / REFUND / SPLIT)
  const [rowOpType, setRowOpType] = useState<"VOID" | "CORRECTION" | "ALLOWANCE" | "REFUND" | "SPLIT">("VOID");
  const [targetEntry, setTargetEntry] = useState<KasaLedgerEntry | null>(null);
  const [opAmount, setOpAmount] = useState("");
  const [opReasonCode, setOpReasonCode] = useState("DATA_ENTRY_ERR");
  const [opReasonText, setOpReasonText] = useState("");
  const [opDocNo, setOpDocNo] = useState("");
  const [opApprover, setOpApprover] = useState("");
  const [opSplitWin, setOpSplitWin] = useState<FolioWindowNo>(3);

  const filteredFolios = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return folios.filter((f) => {
      if (filterType !== "ALL" && f.folio_type !== filterType) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        (f.room_number || "").toLowerCase().includes(q) ||
        f.folio_id.toLowerCase().includes(q)
      );
    });
  }, [folios, filterType, searchTerm]);

  const selectedFolio = useMemo(
    () => folios.find((f) => f.folio_id === selectedFolioId) || null,
    [folios, selectedFolioId]
  );

  useEffect(() => {
    if (!selectedFolioId && filteredFolios.length > 0) {
      setSelectedFolioId(filteredFolios[0].folio_id);
    }
  }, [filteredFolios, selectedFolioId]);

  useEffect(() => {
    if (!selectedFolioId) {
      setFolioEntries([]);
      setFolioInvoices([]);
      return;
    }
    const unsub1 = subscribeLedgerEntriesByFolio(selectedFolioId, setFolioEntries);
    const unsub2 = subscribeInvoicesByFolio(selectedFolioId, setFolioInvoices);
    setSelectedEntryIds([]);
    return () => {
      unsub1();
      unsub2();
    };
  }, [selectedFolioId]);

  const balances = useMemo(() => computeFolioBalances(folioEntries), [folioEntries]);

  const lockedEntryIds = useMemo(() => {
    const set = new Set<string>();
    folioInvoices.forEach((inv) => {
      if (inv.status === "ISSUED") {
        inv.entry_ids.forEach((id) => set.add(id));
      }
    });
    return set;
  }, [folioInvoices]);

  const visibleEntries = useMemo(() => {
    if (activeWindow === "ALL") return folioEntries;
    return folioEntries.filter((e) => e.window_no === activeWindow);
  }, [folioEntries, activeWindow]);

  const activeReservationsForFolio = useMemo(
    () =>
      reservations.filter(
        (r) => r.lifecycle === "INHOUSE" || r.lifecycle === "CONFIRMED"
      ),
    [reservations]
  );

  const cityFolios = useMemo(
    () => folios.filter((f) => f.folio_type === "CITY"),
    [folios]
  );

  // Canlı vergi önizlemesi
  const chargeTaxPreview = useMemo(() => {
    const amt = Number(chgAmount) || 0;
    const dept = deptCodes.find((d) => d.code === chgCode);
    if (!dept || amt <= 0) return null;
    const fx =
      chgCur === "TRY"
        ? 1
        : fxRates.find((r) => r.currency_code === chgCur)?.cb_rate || 0;
    if (fx <= 0) return null;
    const tryGross = convertToTryLocked(amt, chgCur, fx);
    return calculateTurkishTaxBreakdown(tryGross, dept.vat_rate, dept.acc_tax_rate);
  }, [chgAmount, chgCode, chgCur, deptCodes, fxRates]);

  const handleOpenFromRes = async (res: SimplePmsReservation, type: "GUEST" | "DEPOSIT") => {
    setBusy(true);
    try {
      const fId = type === "GUEST" ? `FOL_RES_${res.id}` : `FOL_DEP_${res.id}`;
      await ensureFolioWithWindows({
        folioId: fId,
        folioType: type,
        reservationId: res.id,
        roomNumber: res.roomNumber || null,
        title: `${res.roomNumber ? `Oda ${res.roomNumber} · ` : ""}${res.firstName} ${res.lastName} (${res.resCode})`,
      });
      setSelectedFolioId(fId);
      setShowOpenFolio(false);
      onNotify("success", `${type} folyosu açıldı.`);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Folyo açılamadı.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCityFolio = async () => {
    if (!newCityName.trim()) return;
    setBusy(true);
    try {
      const slug = newCityName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").slice(0, 20);
      const fId = `FOL_CITY_${slug}_${Date.now().toString(36).slice(-4).toUpperCase()}`;
      await ensureFolioWithWindows({
        folioId: fId,
        folioType: "CITY",
        title: `CARİ · ${newCityName.trim()}`,
      });
      setSelectedFolioId(fId);
      setNewCityName("");
      setShowOpenFolio(false);
      onNotify("success", "City Ledger (Cari / Acente) folyosu oluşturuldu.");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Cari folyo açılamadı.");
    } finally {
      setBusy(false);
    }
  };

  const handlePostCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolio) return;
    setBusy(true);
    try {
      await postLedgerEntryAtomic({
        businessDate,
        folioId: selectedFolio.folio_id,
        windowNo: chgWin,
        shiftId: myOpenShift?.shift_id || null,
        entryType: "CHARGE",
        code: chgCode,
        description: chgDesc,
        currency: chgCur,
        amount: Math.abs(Number(chgAmount)),
        fxRates,
        deptCodes,
        paymentChannel: "NONE",
        actor,
      });
      onNotify("success", "Harcama (Charge) vergi kırılımı ve kur kilidiyle işlendi.");
      setChgAmount("");
      setChgDesc("");
      setPanel(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Harcama hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handlePostPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolio) return;
    if (!myOpenShift) {
      onNotify("error", "Tahsilat almak için önce Ön Kasa sekmesinden vardiya açmalısınız.");
      return;
    }
    setBusy(true);
    try {
      const code =
        selectedFolio.folio_type === "DEPOSIT"
          ? "DEPOSIT_IN"
          : payChannel === "CASH"
            ? "CASH_IN"
            : payChannel === "POS_TERMINAL"
              ? "POS_CC"
              : payChannel === "VIRTUAL_POS"
                ? "VIRTUAL_POS"
                : "BANK_EFT";
      await postLedgerEntryAtomic({
        businessDate,
        folioId: selectedFolio.folio_id,
        windowNo: payWin,
        shiftId: myOpenShift.shift_id,
        entryType: "PAYMENT",
        code,
        description: payDesc || `${payChannel} Tahsilatı`,
        currency: payCur,
        amount: -Math.abs(Number(payAmount)),
        fxRates,
        deptCodes,
        paymentChannel: payChannel,
        posTerminalId: payChannel === "POS_TERMINAL" ? payTerminal : null,
        cardInput:
          payChannel === "POS_TERMINAL" || payChannel === "VIRTUAL_POS"
            ? payCardLast4
            : null,
        docNo: payDocNo,
        actor,
      });
      onNotify("success", "Tahsilat kur kilidiyle folyo ve vardiyaya işlendi.");
      setPayAmount("");
      setPayCardLast4("");
      setPayDocNo("");
      setPayDesc("");
      setPanel(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Tahsilat hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolio || !targetFolioId) return;
    setBusy(true);
    try {
      await transferFolioEntryAtomic({
        businessDate,
        fromFolioId: selectedFolio.folio_id,
        fromWindowNo: activeWindow === "ALL" ? 1 : activeWindow,
        toFolioId: targetFolioId,
        toWindowNo: targetWin,
        amount: Number(trfAmount),
        currency: trfCur,
        description: trfDesc || "Folyo Transfer",
        fxRates,
        actor,
      });
      onNotify("success", "Çift taraflı atomik transfer tamamlandı.");
      setTrfAmount("");
      setTrfDesc("");
      setPanel(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Transfer hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolio) return;
    setBusy(true);
    try {
      await issueInvoiceAtomic({
        businessDate,
        invoiceNo: invNo,
        invoiceType: invType,
        folioId: selectedFolio.folio_id,
        windowNo: activeWindow === "ALL" ? 1 : activeWindow,
        taxIdOrTckn: invTaxId,
        title: invTitle,
        entryIds: selectedEntryIds,
        actor,
      });
      onNotify("success", "Fatura kesildi ve seçili satırlar kilitlendi.");
      setSelectedEntryIds([]);
      setInvNo("");
      setPanel(null);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Fatura hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancelInvoice = async (invoiceId: string) => {
    const reason = window.prompt("Fatura iptal nedenini yazın:");
    if (!reason?.trim()) return;
    setBusy(true);
    try {
      await cancelInvoiceAtomic({
        businessDate,
        invoiceId,
        cancelReason: reason,
        actor,
      });
      onNotify("success", "Fatura iptal edildi ve satır kilidi kaldırıldı.");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Fatura iptal hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleRowOpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEntry || !selectedFolio) return;
    setBusy(true);
    try {
      if (rowOpType === "VOID") {
        await postVoidEntryAtomic({
          refEntryId: targetEntry.entry_id,
          businessDate,
          reasonCode: opReasonCode,
          reasonDetail: opReasonText,
          shiftId: myOpenShift?.shift_id || null,
          actor,
          approvedBy: opApprover.trim() || null,
        });
      } else if (rowOpType === "CORRECTION") {
        await postCorrectionEntryAtomic({
          refEntryId: targetEntry.entry_id,
          businessDate,
          deltaAmount: Number(opAmount),
          reasonCode: opReasonCode,
          description: opReasonText,
          fxRates,
          deptCodes,
          shiftId: myOpenShift?.shift_id || null,
          actor,
          approvedBy: opApprover.trim() || null,
        });
      } else if (rowOpType === "ALLOWANCE") {
        await postAllowanceAtomic({
          businessDate,
          folioId: selectedFolio.folio_id,
          windowNo: targetEntry.window_no,
          code: targetEntry.code === "ROOM_REV" ? "ALLOW_ROOM" : "ALLOW_EXTRA",
          positiveAmount: Number(opAmount),
          currency: targetEntry.currency,
          reasonCode: opReasonCode,
          description: opReasonText,
          refEntryId: targetEntry.entry_id,
          fxRates,
          deptCodes,
          actor,
          approvedBy: opApprover.trim() || null,
        });
      } else if (rowOpType === "REFUND") {
        if (!myOpenShift) {
          throw new Error("Para iadesi için açık vardiya gereklidir.");
        }
        await postRefundAtomic({
          businessDate,
          folioId: selectedFolio.folio_id,
          windowNo: targetEntry.window_no,
          shiftId: myOpenShift.shift_id,
          positiveAmount: Number(opAmount),
          currency: targetEntry.currency,
          paymentChannel:
            targetEntry.payment_channel === "POS_TERMINAL"
              ? "POS_TERMINAL"
              : targetEntry.payment_channel === "VIRTUAL_POS"
                ? "VIRTUAL_POS"
                : targetEntry.payment_channel === "BANK"
                  ? "BANK"
                  : "CASH",
          posTerminalId: targetEntry.pos_terminal_id,
          docNo: opDocNo,
          reasonCode: opReasonCode,
          description: opReasonText,
          refEntryId: targetEntry.entry_id,
          fxRates,
          deptCodes,
          actor,
          approvedBy: opApprover.trim() || null,
        });
      } else if (rowOpType === "SPLIT") {
        await splitTransactionAtomic({
          businessDate,
          entryId: targetEntry.entry_id,
          targetWindowNo: opSplitWin,
          splitAmount: Number(opAmount),
          fxRates,
          actor,
        });
      }
      onNotify("success", `${rowOpType} işlemi append-only olarak kaydedildi.`);
      setPanel(null);
      setTargetEntry(null);
      setOpAmount("");
      setOpReasonText("");
      setOpDocNo("");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "İşlem hatası.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* Sol Liste: Alt Defterler */}
      <div className="lg:col-span-4 bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
        <div className="p-2.5 bg-slate-900 text-white space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wide text-cyan-300">
              Alt Defterler ({filteredFolios.length})
            </span>
            <button
              type="button"
              onClick={() => setShowOpenFolio((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-[10px] font-bold cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Folyo Aç</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(["ALL", "GUEST", "CITY", "DEPOSIT", "HOUSE"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  filterType === t
                    ? "bg-[#F3E083] text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {t === "ALL" ? "Tümü" : t}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Oda, isim veya folyo ID ara..."
              className="w-full pl-7 pr-2 py-1 rounded bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {showOpenFolio && (
          <div className="p-2.5 bg-cyan-50 border-b border-cyan-200 space-y-2 text-xs">
            <div className="font-bold text-slate-800">Yeni City Ledger (Cari / Acente)</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newCityName}
                onChange={(e) => setNewCityName(e.target.value)}
                placeholder="Şirket / Acente adı..."
                className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateCityFolio()}
                className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-bold cursor-pointer"
              >
                Ekle
              </button>
            </div>
            <div className="font-bold text-slate-800 pt-1">PMS Rezervasyonundan Aç:</div>
            <div className="max-h-36 overflow-y-auto divide-y divide-cyan-100 bg-white border border-cyan-200 rounded">
              {activeReservationsForFolio.slice(0, 12).map((r) => (
                <div key={r.id} className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px]">
                  <span className="truncate font-semibold">
                    {r.roomNumber ? `${r.roomNumber} · ` : ""}{r.firstName} {r.lastName}
                  </span>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleOpenFromRes(r, "GUEST")}
                      className="px-1.5 py-0.5 bg-emerald-600 text-white rounded text-[9px] font-bold cursor-pointer"
                    >
                      GUEST
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenFromRes(r, "DEPOSIT")}
                      className="px-1.5 py-0.5 bg-amber-500 text-slate-950 rounded text-[9px] font-bold cursor-pointer"
                    >
                      DEP
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
          {filteredFolios.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Folyo bulunamadı. Yukarıdaki <strong>Folyo Aç</strong> ile rezervasyondan veya cariden folyo ekleyin.
            </div>
          ) : (
            filteredFolios.map((f) => (
              <button
                key={f.folio_id}
                type="button"
                onClick={() => {
                  setSelectedFolioId(f.folio_id);
                  setActiveWindow("ALL");
                  setPanel(null);
                }}
                className={`w-full text-left px-3 py-2.5 transition cursor-pointer ${
                  selectedFolioId === f.folio_id
                    ? "bg-cyan-50 border-l-4 border-cyan-600"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 truncate">
                    {f.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[9px] font-extrabold shrink-0">
                    {f.folio_type}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                  {f.folio_id}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Sağ Panel: Seçili Çoklu Pencereli Folyo */}
      <div className="lg:col-span-8 space-y-3">
        {!selectedFolio ? (
          <div className="bg-white border border-slate-300 rounded-xl p-10 text-center text-xs text-slate-400">
            İşlem yapmak için soldan bir folyo seçin.
          </div>
        ) : (
          <>
            {/* Folyo Başlık & Check-Out Kilidi */}
            <div className="bg-white border border-slate-300 rounded-xl p-3.5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {selectedFolio.title}
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-cyan-300 text-[10px] font-bold">
                      {selectedFolio.folio_type}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    ID: {selectedFolio.folio_id}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] uppercase font-bold text-slate-500">
                    Dinamik Bakiye (TRY)
                  </div>
                  <div className="text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                    {formatTry(balances.totalTry)}
                  </div>
                  {selectedFolio.folio_type === "GUEST" && (
                    <div
                      className={`text-[10px] font-extrabold ${
                        Math.abs(balances.totalTry) < 0.005
                          ? "text-emerald-700"
                          : "text-rose-700"
                      }`}
                    >
                      {Math.abs(balances.totalTry) < 0.005
                        ? "✓ Bakiye 0,00 — Check-Out Hazır"
                        : "⚠ Açık Bakiye — Check-Out Kilitli"}
                    </div>
                  )}
                </div>
              </div>

              {/* 4 Pencere Sekmesi */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveWindow("ALL")}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    activeWindow === "ALL"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  Tümü ({formatTry(balances.totalTry)})
                </button>
                {DEFAULT_FOLIO_WINDOWS.map((w) => (
                  <button
                    key={w.window_no}
                    type="button"
                    onClick={() => setActiveWindow(w.window_no)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      activeWindow === w.window_no
                        ? "bg-cyan-700 text-white border-cyan-700"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    P{w.window_no} ({formatTry(balances.byWindow[w.window_no])})
                  </button>
                ))}
              </div>

              {/* Aksiyon Çubuğu */}
              <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setChgWin(activeWindow === "ALL" ? 2 : activeWindow);
                    setPanel(panel === "CHARGE" ? null : "CHARGE");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Harcama Gir</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayWin(activeWindow === "ALL" ? 2 : activeWindow);
                    setPanel(panel === "PAYMENT" ? null : "PAYMENT");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Ödeme Al</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetFolioId(cityFolios[0]?.folio_id || "");
                    setTrfAmount(Math.abs(balances.totalTry) > 0 ? String(Math.abs(balances.totalTry)) : "");
                    setPanel(panel === "TRANSFER_CITY" ? null : "TRANSFER_CITY");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Transfer / Krediye Kaldır</span>
                </button>
                <button
                  type="button"
                  disabled={selectedEntryIds.length === 0}
                  onClick={() => {
                    setInvTitle(selectedFolio.title);
                    setPanel(panel === "INVOICE" ? null : "INVOICE");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Fatura Kes ({selectedEntryIds.length})</span>
                </button>
              </div>
            </div>

            {/* Harcama Formu */}
            {panel === "CHARGE" && (
              <form
                onSubmit={handlePostCharge}
                className="bg-slate-50 border border-slate-300 rounded-xl p-3.5 space-y-2.5 text-xs"
              >
                <div className="font-extrabold text-slate-800">Harcama Gir (CHARGE)</div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <select
                    value={chgCode}
                    onChange={(e) => setChgCode(e.target.value)}
                    className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                  >
                    {revenueCodes.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name} (KDV %{Math.round(d.vat_rate * 100)}
                        {d.acc_tax_rate > 0 ? ` + KV %${Math.round(d.acc_tax_rate * 100)}` : ""})
                      </option>
                    ))}
                  </select>
                  <select
                    value={chgCur}
                    onChange={(e) => setChgCur(e.target.value as KasaCurrency)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={chgAmount}
                    onChange={(e) => setChgAmount(e.target.value)}
                    placeholder="Brüt Tutar"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono font-bold"
                  />
                  <select
                    value={chgWin}
                    onChange={(e) => setChgWin(Number(e.target.value) as FolioWindowNo)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {[1, 2, 3, 4].map((w) => <option key={w} value={w}>Pencere {w}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={chgDesc}
                    onChange={(e) => setChgDesc(e.target.value)}
                    placeholder="Açıklama..."
                    className="flex-1 min-w-[200px] px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  {chargeTaxPreview && (
                    <span className="font-mono text-[10px] text-slate-700 bg-white border border-slate-200 px-2 py-1 rounded">
                      Matrah: {formatTry(chargeTaxPreview.net_amount)} · KDV:{" "}
                      {formatTry(chargeTaxPreview.vat_amount)} · KV:{" "}
                      {formatTry(chargeTaxPreview.accommodation_tax_amount)}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded bg-slate-900 text-white font-extrabold cursor-pointer"
                  >
                    Harcamayı İşle
                  </button>
                </div>
              </form>
            )}

            {/* Tahsilat Formu */}
            {panel === "PAYMENT" && (
              <form
                onSubmit={handlePostPayment}
                className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-3.5 space-y-2.5 text-xs"
              >
                <div className="font-extrabold text-emerald-950">Ödeme Al (PAYMENT)</div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <select
                    value={payChannel}
                    onChange={(e) =>
                      setPayChannel(e.target.value as Exclude<LedgerPaymentChannel, "NONE" | "CITY_LEDGER">)
                    }
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    <option value="CASH">Nakit (CASH)</option>
                    <option value="POS_TERMINAL">Kredi Kartı (POS)</option>
                    <option value="VIRTUAL_POS">Sanal POS / OTA</option>
                    <option value="BANK">Havale / EFT</option>
                  </select>
                  <select
                    value={payCur}
                    onChange={(e) => setPayCur(e.target.value as KasaCurrency)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Tutar"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono font-bold"
                  />
                  <select
                    value={payWin}
                    onChange={(e) => setPayWin(Number(e.target.value) as FolioWindowNo)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {[1, 2, 3, 4].map((w) => <option key={w} value={w}>Pencere {w}</option>)}
                  </select>
                  <input
                    type="text"
                    value={payDocNo}
                    onChange={(e) => setPayDocNo(e.target.value)}
                    placeholder="Slip / Makbuz No"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                {(payChannel === "POS_TERMINAL" || payChannel === "VIRTUAL_POS") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={payTerminal}
                      onChange={(e) => setPayTerminal(e.target.value)}
                      placeholder="POS Terminal ID (Örn: POS-01)"
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                    <input
                      type="text"
                      value={payCardLast4}
                      onChange={(e) => setPayCardLast4(e.target.value)}
                      placeholder="Kart Son 4 Hane (PCI-DSS — CVV girmeyin!)"
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={payDesc}
                    onChange={(e) => setPayDesc(e.target.value)}
                    placeholder="Tahsilat notu..."
                    className="flex-1 px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded bg-emerald-700 text-white font-extrabold cursor-pointer"
                  >
                    Tahsilatı İşle
                  </button>
                </div>
              </form>
            )}

            {/* Transfer / Krediye Kaldır Formu */}
            {panel === "TRANSFER_CITY" && (
              <form
                onSubmit={handleTransfer}
                className="bg-indigo-50/70 border border-indigo-300 rounded-xl p-3.5 space-y-2 text-xs"
              >
                <div className="font-extrabold text-indigo-950">
                  Folyo Transfer / Krediye Kaldır (City Ledger) / Deposit→Guest
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <select
                    required
                    value={targetFolioId}
                    onChange={(e) => setTargetFolioId(e.target.value)}
                    className="sm:col-span-2 px-2 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                  >
                    <option value="">Hedef Folyo Seçin...</option>
                    {folios.map((f) => (
                      <option key={f.folio_id} value={f.folio_id}>
                        [{f.folio_type}] {f.title}
                      </option>
                    ))}
                  </select>
                  <select
                    value={targetWin}
                    onChange={(e) => setTargetWin(Number(e.target.value) as FolioWindowNo)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {[1, 2, 3, 4].map((w) => <option key={w} value={w}>Hedef P{w}</option>)}
                  </select>
                  <select
                    value={trfCur}
                    onChange={(e) => setTrfCur(e.target.value as KasaCurrency)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={trfAmount}
                    onChange={(e) => setTrfAmount(e.target.value)}
                    placeholder="Tutar"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono font-bold"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={trfDesc}
                    onChange={(e) => setTrfDesc(e.target.value)}
                    placeholder="Transfer açıklaması (örn. Krediye kaldırma / Check-In depozito aktarımı)"
                    className="flex-1 px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded bg-indigo-700 text-white font-extrabold cursor-pointer"
                  >
                    Transferi Tamamla
                  </button>
                </div>
              </form>
            )}

            {/* Fatura Kes Formu */}
            {panel === "INVOICE" && (
              <form
                onSubmit={handleIssueInvoice}
                className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 space-y-2 text-xs"
              >
                <div className="font-extrabold text-amber-950">
                  Fatura Kes ({selectedEntryIds.length} satır seçili)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={invType}
                    onChange={(e) => setInvType(e.target.value as KasaInvoiceType)}
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                  >
                    <option value="E_ARSIV">e-Arşiv Fatura</option>
                    <option value="E_FATURA">e-Fatura</option>
                    <option value="OKC">ÖKC Fişi</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={invNo}
                    onChange={(e) => setInvNo(e.target.value)}
                    placeholder="Fatura No (Örn: DCM202600001)"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={invTaxId}
                    onChange={(e) => setInvTaxId(e.target.value)}
                    placeholder="VKN / TCKN"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={invTitle}
                    onChange={(e) => setInvTitle(e.target.value)}
                    placeholder="Fatura Ünvanı"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-extrabold cursor-pointer"
                  >
                    Kes ve Satırları Kilitle
                  </button>
                </div>
              </form>
            )}

            {/* Satır Bazlı Düzeltme Paneli */}
            {panel === "ROW_OP" && targetEntry && (
              <form
                onSubmit={handleRowOpSubmit}
                className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-rose-950">
                    {rowOpType} — {targetEntry.code} ({formatAmount(targetEntry.amount, targetEntry.currency)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPanel(null)}
                    className="text-rose-700 font-bold cursor-pointer"
                  >
                    Vazgeç
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  {rowOpType !== "VOID" && (
                    <input
                      type="number"
                      required
                      step="0.01"
                      value={opAmount}
                      onChange={(e) => setOpAmount(e.target.value)}
                      placeholder={rowOpType === "CORRECTION" ? "Fark (+/-)" : "Tutar"}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                  )}
                  {rowOpType === "SPLIT" && (
                    <select
                      value={opSplitWin}
                      onChange={(e) => setOpSplitWin(Number(e.target.value) as FolioWindowNo)}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded font-bold"
                    >
                      {[1, 2, 3, 4].map((w) => <option key={w} value={w}>Hedef P{w}</option>)}
                    </select>
                  )}
                  {rowOpType !== "SPLIT" && (
                    <select
                      value={opReasonCode}
                      onChange={(e) => setOpReasonCode(e.target.value)}
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded"
                    >
                      {KASA_REASON_CODES.map((rc) => (
                        <option key={rc.code} value={rc.code}>{rc.label}</option>
                      ))}
                    </select>
                  )}
                  {rowOpType === "REFUND" && (
                    <input
                      type="text"
                      required
                      value={opDocNo}
                      onChange={(e) => setOpDocNo(e.target.value)}
                      placeholder="Slip / Belge No *"
                      className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                    />
                  )}
                  <input
                    type="text"
                    required={rowOpType !== "SPLIT"}
                    value={opReasonText}
                    onChange={(e) => setOpReasonText(e.target.value)}
                    placeholder="Açıklama *"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded"
                  />
                  <input
                    type="text"
                    value={opApprover}
                    onChange={(e) => setOpApprover(e.target.value)}
                    placeholder="Onaylayan Yönetici UID"
                    className="px-2 py-1.5 bg-white border border-slate-300 rounded font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3.5 py-1.5 rounded bg-rose-700 text-white font-extrabold cursor-pointer"
                  >
                    {rowOpType} Uygula (Append-Only)
                  </button>
                </div>
              </form>
            )}

            {/* Hareket Tablosu */}
            <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                    <tr>
                      <th className="px-2 py-2 w-7"></th>
                      <th className="px-2 py-2 text-left">Tarih / P</th>
                      <th className="px-2 py-2 text-left">Tür / Kod</th>
                      <th className="px-2 py-2 text-left">Açıklama</th>
                      <th className="px-2 py-2 text-right">Döviz</th>
                      <th className="px-2 py-2 text-right">Kur</th>
                      <th className="px-2 py-2 text-right">Matrah / KDV / KV</th>
                      <th className="px-2 py-2 text-right">Brüt TL</th>
                      <th className="px-2 py-2 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleEntries.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-3 py-8 text-center text-slate-400">
                          Bu pencerede henüz finansal hareket yok.
                        </td>
                      </tr>
                    ) : (
                      visibleEntries.map((e) => {
                        const isLocked = lockedEntryIds.has(e.entry_id);
                        const checked = selectedEntryIds.includes(e.entry_id);
                        return (
                          <tr key={e.entry_id} className="hover:bg-slate-50">
                            <td className="px-2 py-2 text-center">
                              {isLocked ? (
                                <Lock className="w-3.5 h-3.5 text-amber-600 mx-auto" />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedEntryIds((prev) =>
                                      prev.includes(e.entry_id)
                                        ? prev.filter((x) => x !== e.entry_id)
                                        : [...prev, e.entry_id]
                                    )
                                  }
                                />
                              )}
                            </td>
                            <td className="px-2 py-2 font-mono whitespace-nowrap">
                              {e.business_date}
                              <span className="ml-1 px-1 rounded bg-slate-200 text-[9px] font-bold">
                                P{e.window_no}
                              </span>
                            </td>
                            <td className="px-2 py-2 whitespace-nowrap">
                              <div className="font-bold text-slate-800">{e.entry_type}</div>
                              <div className="text-[10px] font-mono text-slate-500">{e.code}</div>
                            </td>
                            <td className="px-2 py-2">
                              <div>{e.description}</div>
                              <div className="text-[9px] text-slate-500 font-mono">
                                {e.payment_channel !== "NONE" ? `${e.payment_channel}` : ""}
                                {e.card_masked ? ` · ${e.card_masked}` : ""}
                                {e.doc_no ? ` · #${e.doc_no}` : ""}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono whitespace-nowrap tabular-nums">
                              {formatAmount(e.amount, e.currency)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[10px] tabular-nums">
                              {formatRate(e.fx_rate)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[9px] text-slate-500 whitespace-nowrap tabular-nums">
                              N:{e.tax_breakdown.net_amount.toFixed(2)} | KDV:{e.tax_breakdown.vat_amount.toFixed(2)} | KV:{e.tax_breakdown.accommodation_tax_amount.toFixed(2)}
                            </td>
                            <td
                              className={`px-2 py-2 text-right font-mono font-extrabold whitespace-nowrap tabular-nums ${
                                e.base_amount < 0 ? "text-emerald-700" : "text-slate-900"
                              }`}
                            >
                              {formatTry(e.base_amount)}
                            </td>
                            <td className="px-2 py-2 text-right whitespace-nowrap">
                              {!isLocked && e.entry_type !== "VOID" && (
                                <div className="inline-flex gap-1">
                                  {(["VOID", "ALLOWANCE", "REFUND", "SPLIT"] as const).map((op) => (
                                    <button
                                      key={op}
                                      type="button"
                                      title={op}
                                      onClick={() => {
                                        setTargetEntry(e);
                                        setRowOpType(op);
                                        setOpAmount(op === "SPLIT" ? String((Math.abs(e.amount) / 2).toFixed(2)) : String(Math.abs(e.amount)));
                                        setPanel("ROW_OP");
                                      }}
                                      className="p-1 rounded border border-slate-200 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                    >
                                      {op === "SPLIT" ? (
                                        <Scissors className="w-3 h-3" />
                                      ) : op === "VOID" ? (
                                        <Undo2 className="w-3 h-3" />
                                      ) : (
                                        <span className="text-[9px] font-bold">{op[0]}</span>
                                      )}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Kesilen Faturalar */}
            {folioInvoices.length > 0 && (
              <div className="bg-white border border-slate-300 rounded-xl p-3 space-y-2 text-xs">
                <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-amber-600" />
                  <span>Folyo Faturaları ({folioInvoices.length})</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {folioInvoices.map((inv) => (
                    <div key={inv.invoice_id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold">{inv.invoice_no}</span> · {inv.invoice_type} ·{" "}
                        {inv.title} ({inv.tax_id_or_tckn}) ·{" "}
                        <strong className="font-mono">{formatTry(inv.grand_total)}</strong>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            inv.status === "ISSUED"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {inv.status}
                        </span>
                        {inv.status === "ISSUED" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCancelInvoice(inv.invoice_id)}
                            className="px-2 py-0.5 rounded border border-rose-300 text-rose-700 text-[10px] font-bold hover:bg-rose-50 cursor-pointer"
                          >
                            İptal Et
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
