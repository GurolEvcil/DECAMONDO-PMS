import AgencyAdvanceModal from "./AgencyAdvanceModal";
import DepositReceiptModal from "./DepositReceiptModal";
import type { DepositReceiptData } from "../../types/crm";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  KASA_CURRENCIES,
  type CashMovement,
  type CashierShift,
  type KasaCurrency,
  type KasaDepartmentCode,
  type KasaFolio,
  type KasaFxRate,
  type KasaLedgerEntry,
} from "../../types/kasa";
import { computeShiftTheoreticalCash } from "../../services/kasaMathEngine";
import {
  ensureDailyKasaShift,
  ensureGuestFolioForReservation,
  postCashExpenseAtomic,
  postFxExchangeAtomic,
  postLedgerEntryAtomic,
  postPaidOutAtomic,
  postPaidOutToRoom,
  type KasaActor,
} from "../../services/kasaService";
import { formatAmount, formatRate } from "./kasaReportExport";

type QuickKasaAction = "PAID_OUT" | "EXPENSE" | "FX" | "CASH_IN";

interface SimpleReservationOption {
  id: string;
  resCode: string;
  roomNumber?: string | null;
  firstName: string;
  lastName: string;
  lifecycle: string;
  accommodationType?: string;
  channelName?: string;
}

interface KasaFrontDeskTabProps {
  businessDate: string;
  actor: KasaActor;
  myOpenShift: CashierShift | null;
  shifts: CashierShift[];
  folios: KasaFolio[];
  reservations?: SimpleReservationOption[];
  todayEntries: KasaLedgerEntry[];
  myShiftMovements: CashMovement[];
  fxRates: KasaFxRate[];
  deptCodes: KasaDepartmentCode[];
  onNotify: (type: "success" | "error", text: string) => void;
  onGoToBlindDrop?: () => void;
}

interface RoomFolioChoice {
  key: string;
  folioId: string;
  label: string;
  reservation?: SimpleReservationOption;
}

interface UnifiedActivityRow {
  id: string;
  timestamp: string;
  badge: string;
  badgeClass: string;
  description: string;
  docNo: string;
  amountLabel: string;
  subLabel?: string;
  isPositive: boolean;
}

export default function KasaFrontDeskTab({
  businessDate,
  actor,
  myOpenShift,
  folios,
  reservations = [],
  todayEntries,
  myShiftMovements,
  fxRates,
  deptCodes,
  onNotify,
}: KasaFrontDeskTabProps) {
  const [activeAction, setActiveAction] = useState<QuickKasaAction>("PAID_OUT");
  const [busy, setBusy] = useState(false);
  const [agencyModalOpen, setAgencyModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<DepositReceiptData | null>(null);

  // Paid-Out (Misafir adına nakit çıkış)
  const [poTargetKey, setPoTargetKey] = useState("");
  const [poCur, setPoCur] = useState<KasaCurrency>("TRY");
  const [poAmount, setPoAmount] = useState("");
  const [poDesc, setPoDesc] = useState("");
  const [poDocNo, setPoDocNo] = useState("");

  // Kasa Masrafı (Çiçekçi, kargo, kırtasiye vb.)
  const [expCur, setExpCur] = useState<KasaCurrency>("TRY");
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expDocNo, setExpDocNo] = useState("");

  // Döviz Bozma (FX)
  const [fxMode, setFxMode] = useState<"FX_BUY" | "FX_SELL">("FX_BUY");
  const [fxCur, setFxCur] = useState<Exclude<KasaCurrency, "TRY">>("EUR");
  const [fxAmount, setFxAmount] = useState("");
  const [fxRateInput, setFxRateInput] = useState("");
  const [fxDocNo, setFxDocNo] = useState("");

  // Nakit Tahsilat (Kasaya Giriş)
  const [inTargetKey, setInTargetKey] = useState("");
  const [inFolioTarget, setInFolioTarget] = useState<"UPPER" | "LOWER">("UPPER");
  const [inCur, setInCur] = useState<KasaCurrency>("TRY");
  const [inAmount, setInAmount] = useState("");
  const [inDesc, setInDesc] = useState("");

  // Aktif INHOUSE odalar ve mevcut GUEST folyolarını tek seçim listesinde birleştir
  const roomChoices = useMemo<RoomFolioChoice[]>(() => {
    const map = new Map<string, RoomFolioChoice>();
    for (const r of reservations) {
      if (r.lifecycle !== "INHOUSE") continue;
      const fId = `FOL_RES_${r.id}`;
      const roomPart = r.roomNumber ? `Oda ${r.roomNumber}` : r.resCode;
      map.set(fId, {
        key: fId,
        folioId: fId,
        label: `${roomPart} · ${r.firstName} ${r.lastName}`.trim(),
        reservation: r,
      });
    }
    for (const f of folios) {
      if (f.folio_type !== "GUEST" && f.folio_type !== "HOUSE") continue;
      if (map.has(f.folio_id)) continue;
      map.set(f.folio_id, {
        key: f.folio_id,
        folioId: f.folio_id,
        label: `${f.room_number ? `Oda ${f.room_number} · ` : ""}${f.title}`,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "tr", { numeric: true })
    );
  }, [reservations, folios]);

  // Varsayılan oda/folyo ve döviz kurunu otomatik doldur
  useEffect(() => {
    if (!poTargetKey && roomChoices[0]) setPoTargetKey(roomChoices[0].key);
    if (!inTargetKey && roomChoices[0]) setInTargetKey(roomChoices[0].key);
  }, [roomChoices, poTargetKey, inTargetKey]);

  useEffect(() => {
    const found = fxRates.find((r) => r.currency_code === fxCur);
    if (found && !fxRateInput) {
      setFxRateInput(String(fxMode === "FX_BUY" ? found.buy_rate : found.sell_rate));
    }
  }, [fxRates, fxCur, fxMode, fxRateInput]);

  // Dinamik Ön Kasa Bakiyesi (açılış 20.000 TL varsayılan)
  const theoretical = useMemo(() => {
    if (!myOpenShift) {
      return {
        theoreticalCashByCurrency: { TRY: 20000, EUR: 0, USD: 0, GBP: 0 },
        dropNetByCurrency: { TRY: 0, EUR: 0, USD: 0, GBP: 0 },
        posTotalsByTerminal: {} as Record<string, number>,
        virtualPosTotalTry: 0,
        bankTotalTry: 0,
      };
    }
    return computeShiftTheoreticalCash(myOpenShift, todayEntries, myShiftMovements);
  }, [myOpenShift, todayEntries, myShiftMovements]);

  const ensureActiveShiftId = async (): Promise<string> => {
    if (myOpenShift && myOpenShift.status === "OPEN") {
      return myOpenShift.shift_id;
    }
    const shift = await ensureDailyKasaShift({
      businessDate,
      actor,
      defaultTryFloat: 20000,
    });
    return shift.shift_id;
  };

  const resolveChoiceFolioId = async (choiceKey: string): Promise<string> => {
    const found = roomChoices.find((c) => c.key === choiceKey);
    if (!found) {
      throw new Error("Lütfen listeden bir oda veya misafir seçin.");
    }
    if (found.reservation && !folios.some((f) => f.folio_id === found.folioId)) {
      await ensureGuestFolioForReservation({
        reservationId: found.reservation.id,
        resCode: found.reservation.resCode,
        roomNumber: found.reservation.roomNumber,
        guestName: `${found.reservation.firstName} ${found.reservation.lastName}`.trim(),
        accommodationType: found.reservation.accommodationType,
        channelName: found.reservation.channelName,
      });
    }
    return found.folioId;
  };

  const handleSelectFxMode = (nextMode: "FX_BUY" | "FX_SELL", cur: Exclude<KasaCurrency, "TRY">) => {
    setFxMode(nextMode);
    setFxCur(cur);
    const found = fxRates.find((r) => r.currency_code === cur);
    if (found) {
      setFxRateInput(String(nextMode === "FX_BUY" ? found.buy_rate : found.sell_rate));
    }
  };

  const handleSubmitPaidOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poDesc.trim()) {
      onNotify("error", "Lütfen açıklama girin (ör. misafir için çiçek alındı).");
      return;
    }
    setBusy(true);
    try {
      const shiftId = await ensureActiveShiftId();
      const foundChoice = roomChoices.find((c) => c.key === poTargetKey);
      if (foundChoice?.reservation) {
        await postPaidOutToRoom({
          businessDate,
          reservationId: foundChoice.reservation.id,
          roomNumber: foundChoice.reservation.roomNumber || "",
          shiftId,
          amount: Number(poAmount),
          currency: poCur,
          docNo: poDocNo.trim() || `PO-${Date.now().toString().slice(-6)}`,
          description: poDesc.trim(),
          fxRates,
          actor,
        });
      } else {
        const folioId = await resolveChoiceFolioId(poTargetKey);
        await postPaidOutAtomic({
          businessDate,
          folioId,
          windowNo: 2,
          shiftId,
          positiveAmount: Number(poAmount),
          currency: poCur,
          docNo: poDocNo.trim() || `PO-${Date.now().toString().slice(-6)}`,
          description: poDesc.trim(),
          fxRates,
          deptCodes,
          actor,
          approvedBy: actor.uid,
        });
      }
      onNotify("success", `Paid-Out (${formatAmount(Number(poAmount), poCur)}) kasadan düşüldü ve odanın Alt Folyosuna işlendi.`);
      setPoAmount("");
      setPoDesc("");
      setPoDocNo("");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Paid-Out işlemi kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim()) {
      onNotify("error", "Lütfen masraf açıklaması girin (ör. çiçekçi, kargo, market).");
      return;
    }
    setBusy(true);
    try {
      const shiftId = await ensureActiveShiftId();
      await postCashExpenseAtomic({
        businessDate,
        shiftId,
        currency: expCur,
        amount: Number(expAmount),
        docNo: expDocNo.trim(),
        description: expDesc.trim(),
        approvedBy: actor.uid,
        actor,
      });
      onNotify("success", `Masraf (${formatAmount(Number(expAmount), expCur)}) kasadan düşüldü.`);
      setExpAmount("");
      setExpDesc("");
      setExpDocNo("");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Masraf kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const shiftId = await ensureActiveShiftId();
      await postFxExchangeAtomic({
        businessDate,
        shiftId,
        mode: fxMode,
        foreignCurrency: fxCur,
        foreignAmount: Number(fxAmount),
        appliedRate: Number(fxRateInput),
        docNo: fxDocNo.trim(),
        actor,
      });
      onNotify("success", "Döviz bozma işlemi kasaya kaydedildi.");
      setFxAmount("");
      setFxDocNo("");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Döviz bozma hatası.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCashIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(inAmount);
    if (!Number.isFinite(num) || num <= 0) {
      onNotify("error", "Lütfen geçerli bir tahsilat tutarı girin.");
      return;
    }
    setBusy(true);
    try {
      const shiftId = await ensureActiveShiftId();
      const folioId = await resolveChoiceFolioId(inTargetKey);
      await postLedgerEntryAtomic({
        businessDate,
        folioId,
        windowNo: 2,
        shiftId,
        entryType: "PAYMENT",
        code: "CASH_IN",
        currency: inCur,
        amount: -Math.abs(num),
        paymentChannel: "CASH",
        description: inDesc.trim() || "Oda Nakit Tahsilatı",
        deptCodes,
        fxRates,
        actor,
      });

      // Eğer bir INHOUSE oda için nakit tahsilat alındıysa Oda Operasyon Kartına da (reservations/{resId}) anında senkronize et
      if (folioId.startsWith("FOL_RES_")) {
        const resId = folioId.slice("FOL_RES_".length);
        const rate =
          inCur === "TRY"
            ? 1
            : fxRates.find((r) => r.currency_code === inCur)?.cb_rate || 1;
        const amountTry = Math.round(Math.abs(num) * rate * 100) / 100;
        try {
          const { doc: fsDoc, getDoc: fsGetDoc, updateDoc: fsUpdateDoc } = await import("firebase/firestore");
          const { db } = await import("../../firebase");
          const resRef = fsDoc(db, "reservations", resId);
          const resSnap = await fsGetDoc(resRef);
          if (resSnap.exists()) {
            const rData = resSnap.data() as Record<string, unknown>;
            const prevPaid = Number(rData.paidAmount) || 0;
            const totalAmt = Number(rData.totalAmount) || 0;
            const nextPaid = Math.round((prevPaid + amountTry) * 100) / 100;
            const nextStatus =
              totalAmt > 0 && nextPaid >= totalAmt - 0.01
                ? "ODENDI"
                : nextPaid > 0
                  ? "KISMI_ODENDI"
                  : "ODENMEDI";
            const nowStr = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            if (inFolioTarget === "LOWER") {
              const prevExtras = Array.isArray(rData.extraCharges) ? rData.extraCharges : [];
              const curSym = inCur === "EUR" ? "€" : inCur === "USD" ? "$" : inCur === "GBP" ? "£" : "TL";
              await fsUpdateDoc(resRef, {
                paidAmount: nextPaid,
                paymentStatus: nextStatus,
                extraCharges: [
                  ...prevExtras,
                  {
                    id: `POST-PAY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    serviceNote: (inDesc.trim() || `KASA NAKİT TAHSİLAT (-${Math.abs(num).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${curSym})`).toLocaleUpperCase("tr-TR"),
                    amount: -amountTry,
                    postedAt: `${businessDate} ${nowStr}`,
                    postedBy: actor.name || "Kasa",
                    isPayment: true,
                    splitOwner: "MAIN",
                  },
                ],
              });
            } else {
              const prevUpper = Array.isArray(rData.upperPayments) ? rData.upperPayments : [];
              await fsUpdateDoc(resRef, {
                paidAmount: nextPaid,
                paymentStatus: nextStatus,
                upperPayments: [
                  ...prevUpper,
                  {
                    id: `kasa_cashin_${Date.now()}`,
                    amountTL: amountTry,
                    currency: inCur,
                    originalAmount: Math.abs(num),
                    method: "NAKIT",
                    note: inDesc.trim() || "Kasa Nakit Tahsilatı",
                    date: businessDate,
                    time: nowStr,
                    createdBy: actor.name || "Kasa",
                  },
                ],
              });
            }
          }
        } catch (syncErr) {
          console.warn("Nakit tahsilat oda kartı senkronizasyonu atlandı:", syncErr);
        }
      }

      onNotify(
        "success",
        `Nakit tahsilat (${formatAmount(num, inCur)}) kasaya ve oda ${inFolioTarget === "LOWER" ? "Alt Folyosuna" : "Üst Folyosuna"} işlendi.`
      );
      setInAmount("");
      setInDesc("");
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Nakit giriş hatası.");
    } finally {
      setBusy(false);
    }
  };

  // Sağ sütun: Tüm giriş ve çıkış hareketleri tek bir kronolojik listede (en yeni üstte)
  const activityRows = useMemo<UnifiedActivityRow[]>(() => {
    const folioLabelMap = new Map<string, string>();
    for (const c of roomChoices) folioLabelMap.set(c.folioId, c.label);

    const rows: UnifiedActivityRow[] = [];

    for (const e of todayEntries) {
      if (e.payment_channel !== "CASH") continue;
      // amount < 0 kasaya giriş (+), amount > 0 kasadan çıkış (-)
      const cashDelta = -e.amount;
      const isPos = cashDelta >= 0;
      const targetName = folioLabelMap.get(e.folio_id);
      const badge =
        e.entry_type === "PAID_OUT"
          ? "PAID-OUT"
          : e.entry_type === "PAYMENT"
            ? "NAKİT GİRİŞ"
            : e.entry_type === "REFUND"
              ? "İADE"
              : e.entry_type === "VOID"
                ? "İPTAL (VOID)"
                : e.entry_type;
      const badgeClass =
        e.entry_type === "PAID_OUT"
          ? "bg-rose-100 text-rose-800 border-rose-300"
          : e.entry_type === "PAYMENT"
            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
            : "bg-slate-100 text-slate-700 border-slate-300";

      rows.push({
        id: `le_${e.entry_id}`,
        timestamp: e.created_at,
        badge,
        badgeClass,
        description: targetName ? `${targetName} — ${e.description}` : e.description,
        docNo: e.doc_no || "",
        amountLabel: `${isPos ? "+" : "-"}${formatAmount(Math.abs(cashDelta), e.currency)}`,
        subLabel:
          e.currency !== "TRY" ? `${formatAmount(Math.abs(e.base_amount), "TRY")} (@${formatRate(e.fx_rate)})` : undefined,
        isPositive: isPos,
      });
    }

    for (const m of myShiftMovements) {
      const amt = Math.abs(m.amount);
      if (m.type === "FLOAT_IN") {
        rows.push({
          id: `mv_${m.movement_id}`,
          timestamp: m.created_at,
          badge: "AÇILIŞ KASASI",
          badgeClass: "bg-cyan-100 text-cyan-800 border-cyan-300",
          description: m.description,
          docNo: m.doc_no || "",
          amountLabel: `+${formatAmount(amt, m.currency)}`,
          isPositive: true,
        });
      } else if (m.type === "EXPENSE") {
        rows.push({
          id: `mv_${m.movement_id}`,
          timestamp: m.created_at,
          badge: "MASRAF",
          badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
          description: m.description,
          docNo: m.doc_no || "",
          amountLabel: `-${formatAmount(amt, m.currency)}`,
          isPositive: false,
        });
      } else if (m.type === "FX_BUY") {
        rows.push({
          id: `mv_${m.movement_id}`,
          timestamp: m.created_at,
          badge: "DÖVİZ ALIŞ",
          badgeClass: "bg-sky-100 text-sky-900 border-sky-300",
          description: m.description,
          docNo: m.doc_no || "",
          amountLabel: `+${formatAmount(amt, m.currency)}`,
          subLabel:
            m.counter_currency && m.counter_amount != null
              ? `-${formatAmount(Math.abs(m.counter_amount), m.counter_currency)} (@${formatRate(m.fx_rate || 1)})`
              : undefined,
          isPositive: true,
        });
      } else if (m.type === "FX_SELL") {
        rows.push({
          id: `mv_${m.movement_id}`,
          timestamp: m.created_at,
          badge: "DÖVİZ SATIŞ",
          badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-300",
          description: m.description,
          docNo: m.doc_no || "",
          amountLabel: `-${formatAmount(amt, m.currency)}`,
          subLabel:
            m.counter_currency && m.counter_amount != null
              ? `+${formatAmount(Math.abs(m.counter_amount), m.counter_currency)} (@${formatRate(m.fx_rate || 1)})`
              : undefined,
          isPositive: false,
        });
      }
    }

    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [todayEntries, myShiftMovements, roomChoices]);

  const openingTry = myOpenShift?.opening_float_by_currency?.TRY ?? 20000;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setAgencyModalOpen(true)}
          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-400/40 text-xs font-extrabold cursor-pointer"
        >
          + Acenta / Kurumsal Avans Al (340.02)
        </button>
      </div>
      <AgencyAdvanceModal
        open={agencyModalOpen}
        businessDate={businessDate}
        shiftId={myOpenShift?.shift_id || null}
        fxRates={fxRates}
        actor={actor}
        onClose={() => setAgencyModalOpen(false)}
        onReceiptReady={(r) => setActiveReceipt(r)}
        onNotify={onNotify}
      />
      <DepositReceiptModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
      {/* Üst Kasa Bakiye Kartları — Her zaman görünür, gizleme / zarf / vardiya açma yok */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {KASA_CURRENCIES.map((cur) => {
          const bal = theoretical.theoreticalCashByCurrency[cur] ?? 0;
          const flt = myOpenShift?.opening_float_by_currency?.[cur] ?? (cur === "TRY" ? 20000 : 0);
          return (
            <div
              key={cur}
              className={`rounded-xl p-3.5 border shadow-xs ${
                cur === "TRY"
                  ? "bg-slate-900 text-white border-cyan-500/40"
                  : "bg-white text-slate-900 border-slate-200"
              }`}
            >
              <div
                className={`flex items-center justify-between text-[11px] font-bold ${
                  cur === "TRY" ? "text-cyan-300" : "text-slate-500"
                }`}
              >
                <span>{cur} KASA BAKİYESİ</span>
                <Banknote className="w-4 h-4" />
              </div>
              <div className="mt-1.5 text-xl font-mono font-extrabold tabular-nums">
                {formatAmount(bal, cur)}
              </div>
              <div
                className={`mt-1 text-[10px] font-mono ${
                  cur === "TRY" ? "text-slate-400" : "text-slate-500"
                }`}
              >
                Açılış: {formatAmount(flt, cur)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Ana 2 Sütunlu Yerleşim: Sol = Veri Girişi, Sağ = Alt Alta İşlemler */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* SOL SÜTUN: VERİ GİRİŞİ */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-cyan-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Kasa İşlem Girişi</h3>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
              <CheckCircle2 className="w-3 h-3" />
              <span>Açık ({openingTry.toLocaleString("tr-TR")} TL)</span>
            </span>
          </div>

          {/* 4 Doğrudan İşlem Butonu */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveAction("PAID_OUT")}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                activeAction === "PAID_OUT"
                  ? "bg-rose-600 text-white border-rose-700 shadow-xs"
                  : "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Paid-Out (Odaya)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAction("EXPENSE")}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                activeAction === "EXPENSE"
                  ? "bg-amber-600 text-white border-amber-700 shadow-xs"
                  : "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Kasa Masrafı</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleSelectFxMode(fxMode, fxCur);
                setActiveAction("FX");
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                activeAction === "FX"
                  ? "bg-cyan-600 text-white border-cyan-700 shadow-xs"
                  : "bg-cyan-50 text-cyan-900 border-cyan-200 hover:bg-cyan-100"
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Döviz Bozma (FX)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveAction("CASH_IN")}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                activeAction === "CASH_IN"
                  ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                  : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Nakit Tahsilat (+)</span>
            </button>
          </div>

          {/* 1. PAID-OUT FORMU */}
          {activeAction === "PAID_OUT" && (
            <form onSubmit={handleSubmitPaidOut} className="space-y-3 pt-1">
              <div className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                Misafir adına kasadan nakit ödenir (ör. çiçekçiden çiçek, taksi, kargo). Tutar hem kasadan düşer hem seçili odaya borç yazılır.
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Oda / Misafir *</label>
                <select
                  required
                  value={poTargetKey}
                  onChange={(e) => setPoTargetKey(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  <option value="">Oda veya misafir seçin...</option>
                  {roomChoices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Döviz</label>
                  <select
                    value={poCur}
                    onChange={(e) => setPoCur(e.target.value as KasaCurrency)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tutar *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={poAmount}
                    onChange={(e) => setPoAmount(e.target.value)}
                    placeholder="Örn: 750"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Açıklama *</label>
                <textarea
                  required
                  rows={2}
                  value={poDesc}
                  onChange={(e) => setPoDesc(e.target.value)}
                  placeholder="Örn: Misafir için çiçekçiden çiçek alındı ve kasadan ödendi"
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs resize-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Fiş / Belge No (Opsiyonel)</label>
                <input
                  type="text"
                  value={poDocNo}
                  onChange={(e) => setPoDocNo(e.target.value)}
                  placeholder="Boş bırakılırsa otomatik üretilir"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
              >
                {busy ? "Kaydediliyor..." : "Kasadan Öde & Odaya İşle"}
              </button>
            </form>
          )}

          {/* 2. KASA MASRAFI FORMU */}
          {activeAction === "EXPENSE" && (
            <form onSubmit={handleSubmitExpense} className="space-y-3 pt-1">
              <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Otel geneli için kasadan yapılan doğrudan masraf girişidir. Tutar doğrudan kasa bakiyesinden düşülür.
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Döviz</label>
                  <select
                    value={expCur}
                    onChange={(e) => setExpCur(e.target.value as KasaCurrency)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tutar *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="Örn: 450"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Masraf Açıklaması *</label>
                <textarea
                  required
                  rows={2}
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Örn: Çiçekçi, kargo, kırtasiye veya market masrafı"
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs resize-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Fiş / Belge No (Opsiyonel)</label>
                <input
                  type="text"
                  value={expDocNo}
                  onChange={(e) => setExpDocNo(e.target.value)}
                  placeholder="Boş bırakılırsa otomatik üretilir"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
              >
                {busy ? "Kaydediliyor..." : "Masrafı Kasadan Düş"}
              </button>
            </form>
          )}

          {/* 3. DÖVİZ BOZMA (FX) FORMU */}
          {activeAction === "FX" && (
            <form onSubmit={handleSubmitFx} className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">İşlem Türü</label>
                  <select
                    value={fxMode}
                    onChange={(e) => handleSelectFxMode(e.target.value as "FX_BUY" | "FX_SELL", fxCur)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    <option value="FX_BUY">Döviz Alış (Kasaya Döviz +)</option>
                    <option value="FX_SELL">Döviz Satış (Kasadan Döviz -)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Döviz Cinsi</label>
                  <select
                    value={fxCur}
                    onChange={(e) => handleSelectFxMode(fxMode, e.target.value as Exclude<KasaCurrency, "TRY">)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tutar ({fxCur}) *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={fxAmount}
                    onChange={(e) => setFxAmount(e.target.value)}
                    placeholder="100"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Kur (TL) *</label>
                  <input
                    type="number"
                    required
                    min={0.0001}
                    step="0.0001"
                    value={fxRateInput}
                    onChange={(e) => setFxRateInput(e.target.value)}
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Makbuz No (Opsiyonel)</label>
                <input
                  type="text"
                  value={fxDocNo}
                  onChange={(e) => setFxDocNo(e.target.value)}
                  placeholder="Boş bırakılırsa otomatik üretilir"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
              >
                {busy
                  ? "Kaydediliyor..."
                  : `Döviz İşlemini Kaydet (${formatAmount((Number(fxAmount) || 0) * (Number(fxRateInput) || 0), "TRY")})`}
              </button>
            </form>
          )}

          {/* 4. NAKİT TAHSİLAT (GİRİŞ) FORMU */}
          {activeAction === "CASH_IN" && (
            <form onSubmit={handleSubmitCashIn} className="space-y-3 pt-1">
              <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Misafirden nakit tahsilat alır; tutar kasaya giriş (+) ve seçili oda hesabına ödeme olarak işlenir.
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Oda / Misafir *</label>
                <select
                  required
                  value={inTargetKey}
                  onChange={(e) => setInTargetKey(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                >
                  <option value="">Oda veya misafir seçin...</option>
                  {roomChoices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  İşlenecek Folyo (Oda Kartı)
                </label>
                <select
                  value={inFolioTarget}
                  onChange={(e) => setInFolioTarget(e.target.value as "UPPER" | "LOWER")}
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                >
                  <option value="UPPER">Üst Folyo (Konaklama)</option>
                  <option value="LOWER">Alt Folyo (Ekstra / Harcamalar)</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Döviz</label>
                  <select
                    value={inCur}
                    onChange={(e) => setInCur(e.target.value as KasaCurrency)}
                    className="w-full px-2 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold"
                  >
                    {KASA_CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tutar *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={inAmount}
                    onChange={(e) => setInAmount(e.target.value)}
                    placeholder="Örn: 2500"
                    className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Açıklama</label>
                <input
                  type="text"
                  value={inDesc}
                  onChange={(e) => setInDesc(e.target.value)}
                  placeholder="Oda Nakit Tahsilatı"
                  className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition"
              >
                {busy ? "Kaydediliyor..." : "Kasaya Giriş İşle"}
              </button>
            </form>
          )}
        </div>

        {/* SAĞ SÜTUN: YAPILAN İŞLEMLER (ALT ALTA SIRALI) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Bugünkü Kasa İşlemleri ({activityRows.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Tüm giriş, çıkış, Paid-Out, masraf ve döviz işlemleri en yeniden eskiye alt alta sıralanır.
              </p>
            </div>
            <span className="text-xs font-mono font-extrabold text-slate-800 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
              Güncel TRY: {formatAmount(theoretical.theoreticalCashByCurrency.TRY, "TRY")}
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {activityRows.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-slate-400">
                Bugün henüz kasa hareketi girilmedi. Soldaki panelden Paid-Out, masraf, döviz veya nakit tahsilat ekleyebilirsiniz.
              </div>
            ) : (
              activityRows.map((row) => (
                <div
                  key={row.id}
                  className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">
                        {new Date(row.timestamp).toLocaleTimeString("tr-TR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${row.badgeClass}`}
                      >
                        {row.badge}
                      </span>
                      {row.docNo && (
                        <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          #{row.docNo}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 break-words">
                      {row.description}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-mono font-extrabold tabular-nums ${
                        row.isPositive ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {row.amountLabel}
                    </div>
                    {row.subLabel && (
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        {row.subLabel}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
