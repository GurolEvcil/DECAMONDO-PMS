import React, { useMemo, useState } from "react";
import { ArrowUpRight, X, CheckCircle2, AlertCircle } from "lucide-react";
import { auth } from "../../firebase";
import type { Reservation } from "../../App";
import {
  KASA_CURRENCIES,
  type KasaCurrency,
  type KasaFxRate,
  type KasaRole,
} from "../../types/kasa";
import {
  ensureDailyKasaShift,
  postPaidOutToRoom,
  type KasaActor,
} from "../../services/kasaService";

function resolveKasaRole(rawRole: string): KasaRole {
  const up = (rawRole || "").toUpperCase();
  if (up === "ADMIN" || up === "ADMIN_GM") return "ADMIN_GM";
  if (up === "MANAGER" || up === "SUPERVISOR") return "SUPERVISOR";
  if (up === "ACCOUNTING") return "SUPERVISOR";
  if (up === "NIGHT_AUDITOR") return "NIGHT_AUDITOR";
  return "RECEPTIONIST";
}

function formatMoney(amount: number, cur: KasaCurrency): string {
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${cur}`;
}

interface RoomPaidOutModalProps {
  open: boolean;
  onClose: () => void;
  reservation: Reservation;
  roomNumber: string;
  businessDate: string;
  exchangeRates: Record<string, any>;
  currentUserRole: string;
  onPostedExtraCharge?: (charge: {
    id: string;
    date: string;
    serviceNote: string;
    amount: number;
    folioBucket?: "GUEST" | "COMPANY";
    splitId?: string;
  }) => void;
  onSuccess?: (message: string) => void;
}

export default function RoomPaidOutModal({
  open,
  onClose,
  reservation,
  roomNumber,
  businessDate,
  exchangeRates,
  currentUserRole,
  onPostedExtraCharge,
  onSuccess,
}: RoomPaidOutModalProps) {
  const [poCur, setPoCur] = useState<KasaCurrency>("TRY");
  const [poAmount, setPoAmount] = useState("");
  const [poDesc, setPoDesc] = useState("");
  const [poDocNo, setPoDocNo] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fxRates: KasaFxRate[] = useMemo(() => {
    const nowIso = new Date().toISOString();
    const mk = (code: KasaCurrency, rawRate: number): KasaFxRate => {
      const rate = Number.isFinite(rawRate) && rawRate > 0 ? rawRate : 1;
      return {
        business_date: businessDate,
        currency_code: code,
        buy_rate: rate,
        sell_rate: rate,
        cb_rate: rate,
        source: "MANUAL",
        updated_at: nowIso,
        updated_by: "system",
      };
    };
    return [
      mk("TRY", 1),
      mk("EUR", Number(exchangeRates?.EUR) || 38.5),
      mk("USD", Number(exchangeRates?.USD) || 36.0),
      mk("GBP", Number(exchangeRates?.GBP) || 45.5),
    ];
  }, [businessDate, exchangeRates]);

  if (!open) return null;

  const guestFullName = `${reservation.firstName || ""} ${reservation.lastName || ""}`.trim();
  const roomLabel = `Oda ${roomNumber} · ${guestFullName || reservation.resCode}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const amountNum = Number(poAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setErrorMsg("Lütfen geçerli bir tutar girin.");
      return;
    }
    if (!poDesc.trim()) {
      setErrorMsg("Lütfen açıklama girin (ör. misafir için çiçek alındı).");
      return;
    }

    setBusy(true);
    try {
      const fbUser = auth.currentUser;
      const actor: KasaActor = {
        uid: fbUser?.uid || "frontdesk_user",
        name: fbUser?.displayName || fbUser?.email || "Resepsiyon",
        email: fbUser?.email || "frontdesk@decamondo.local",
        role: resolveKasaRole(currentUserRole),
      };

      const shift = await ensureDailyKasaShift({
        businessDate,
        actor,
        defaultTryFloat: 20000,
      });

      const entry = await postPaidOutToRoom({
        businessDate,
        reservationId: reservation.id,
        roomNumber,
        shiftId: shift.shift_id,
        amount: amountNum,
        currency: poCur,
        docNo: poDocNo.trim() || `PO-${Date.now().toString().slice(-6)}`,
        description: poDesc.trim(),
        fxRates,
        actor,
      });

      onPostedExtraCharge?.({
        id: `kasa_${entry.entry_id}`,
        date: businessDate,
        serviceNote: `[PAID-OUT] ${entry.description}`,
        amount: entry.base_amount,
        folioBucket: "GUEST",
        splitId: "MAIN",
      });

      const msg = `Paid-Out (${formatMoney(amountNum, poCur)}) kasadan düşüldü ve Oda ${roomNumber} Alt Folyosuna işlendi.`;
      setSuccessMsg(msg);
      setPoAmount("");
      setPoDesc("");
      setPoDocNo("");
      onSuccess?.(msg);
      window.setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 900);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Paid-Out işlemi kaydedilemedi."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Üst Başlık */}
        <div className="px-5 py-3.5 bg-rose-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="w-4 h-4" />
            <span className="text-sm font-extrabold tracking-wide">
              Paid-Out (Odaya)
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-rose-700 cursor-pointer disabled:opacity-50"
            title="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
            Misafir adına kasadan nakit ödenir (ör. çiçekçiden çiçek, taksi, kargo). Tutar hem kasadan düşer hem seçili odaya borç yazılır.
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-900 bg-rose-100 border border-rose-300 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-700" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-lg px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Oda / Misafir *
            </label>
            <input
              type="text"
              readOnly
              value={roomLabel}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Döviz
              </label>
              <select
                value={poCur}
                onChange={(e) => setPoCur(e.target.value as KasaCurrency)}
                className="w-full px-2.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold"
              >
                {KASA_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tutar *
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={poAmount}
                onChange={(e) => setPoAmount(e.target.value)}
                placeholder="Örn: 750"
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Açıklama *
            </label>
            <textarea
              required
              rows={2}
              value={poDesc}
              onChange={(e) => setPoDesc(e.target.value)}
              placeholder="Örn: Misafir için çiçekçiden çiçek alındı ve kasadan ödendi"
              className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Fiş / Belge No (Opsiyonel)
            </label>
            <input
              type="text"
              value={poDocNo}
              onChange={(e) => setPoDocNo(e.target.value)}
              placeholder="Boş bırakılırsa otomatik üretilir"
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer transition shadow-sm"
          >
            {busy ? "Kaydediliyor..." : "Kasadan Öde & Odaya İşle"}
          </button>
        </form>
      </div>
    </div>
  );
}
