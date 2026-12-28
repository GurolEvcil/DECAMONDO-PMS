import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, Printer } from "lucide-react";
import {
  CURRENCY_DENOMINATIONS,
  KASA_CURRENCIES,
  KASA_REASON_CODES,
  type CashierShift,
  type KasaCurrency,
  type KasaLedgerEntry,
  type ShiftReconciliation,
} from "../../types/kasa";
import { computeDenominationTotal } from "../../services/kasaMathEngine";
import {
  closeCashierShiftBlindDrop,
  type KasaActor,
} from "../../services/kasaService";
import { escapeHtml, formatAmount, formatTry, printKasaReportHtml } from "./kasaReportExport";

interface KasaBlindDropTabProps {
  businessDate: string;
  actor: KasaActor;
  myOpenShift: CashierShift | null;
  todayEntries: KasaLedgerEntry[];
  onNotify: (type: "success" | "error", text: string) => void;
}

export default function KasaBlindDropTab({
  businessDate,
  actor,
  myOpenShift,
  todayEntries,
  onNotify,
}: KasaBlindDropTabProps) {
  const [busy, setBusy] = useState(false);
  const [activeCur, setActiveCur] = useState<KasaCurrency>("TRY");
  const [denominations, setDenominations] = useState<
    Record<KasaCurrency, Record<string, number>>
  >({ TRY: {}, EUR: {}, USD: {}, GBP: {} });

  // Dinamik POS terminal listesi (tutarları göstermez — kör sayım!)
  const detectedTerminals = useMemo(() => {
    if (!myOpenShift) return ["POS-01"];
    const set = new Set<string>();
    todayEntries.forEach((e) => {
      if (e.shift_id === myOpenShift.shift_id && e.payment_channel === "POS_TERMINAL") {
        set.add(e.pos_terminal_id || "POS-GENEL");
      }
    });
    if (set.size === 0) set.add("POS-01");
    return Array.from(set);
  }, [myOpenShift, todayEntries]);

  const [posZReports, setPosZReports] = useState<Record<string, string>>({});
  const [vposCounted, setVposCounted] = useState("");
  const [bankCounted, setBankCounted] = useState("");
  const [dropEnvelopeNo, setDropEnvelopeNo] = useState("");
  const [varianceReason, setVarianceReason] = useState("");
  const [approverId, setApproverId] = useState("");
  const [needsVarianceApproval, setNeedsVarianceApproval] = useState(false);

  const [closedResult, setClosedResult] = useState<{
    shift: CashierShift;
    reconciliations: ShiftReconciliation[];
    hasVariance: boolean;
  } | null>(null);

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myOpenShift) return;
    setBusy(true);
    try {
      const posMap: Record<string, number> = {};
      for (const term of detectedTerminals) {
        posMap[term] = Number(posZReports[term] || 0);
      }
      const res = await closeCashierShiftBlindDrop({
        shiftId: myOpenShift.shift_id,
        actor,
        dropEnvelopeNo,
        cashDenominationsByCurrency: denominations,
        posZReportsByTerminal: posMap,
        virtualPosCountedTry: Number(vposCounted || 0),
        bankCountedTry: Number(bankCounted || 0),
        varianceReason: varianceReason.trim() || undefined,
        approverId: approverId.trim() || null,
      });
      setClosedResult(res);
      setNeedsVarianceApproval(false);
      onNotify(
        res.hasVariance ? "error" : "success",
        res.hasVariance
          ? "Vardiya kasa farkı kaydıyla kapatıldı ve zarfa alındı."
          : "Kör sayım birebir tuttu! Vardiya kapatıldı."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Vardiya kapatılamadı.";
      if (msg.includes("fark") || msg.includes("variance_reason") || msg.includes("onay")) {
        setNeedsVarianceApproval(true);
      }
      onNotify("error", msg);
    } finally {
      setBusy(false);
    }
  };

  const handlePrintHandover = () => {
    if (!closedResult) return;
    const rows = closedResult.reconciliations
      .map(
        (r) => `
      <tr>
        <td>${escapeHtml(r.channel_type)}</td>
        <td>${escapeHtml(r.channel_id)}</td>
        <td>${escapeHtml(r.currency)}</td>
        <td class="num">${escapeHtml(formatAmount(r.expected_amount, r.currency))}</td>
        <td class="num">${escapeHtml(formatAmount(r.counted_amount, r.currency))}</td>
        <td class="num ${r.variance_type === "BALANCED" ? "ok" : "bad"}">${escapeHtml(
          formatAmount(r.variance_amount, r.currency)
        )} (${escapeHtml(r.variance_type)})</td>
        <td>${escapeHtml(r.variance_reason || "—")}</td>
      </tr>`
      )
      .join("");

    printKasaReportHtml({
      title: "Vardiya Kapanış & Devir Tutanağı (Blind Drop)",
      subtitle: `Vardiya: ${closedResult.shift.shift_id} · Kasiyer: ${closedResult.shift.cashier_name} · Zarf No: #${closedResult.shift.drop_envelope_no}`,
      businessDate: closedResult.shift.business_date,
      withSignatures: true,
      bodyHtml: `
        <table>
          <thead>
            <tr>
              <th>Kanal</th><th>Terminal / Kasa</th><th>Döviz</th>
              <th class="num">Teorik</th><th class="num">Sayım</th><th class="num">Fark</th><th>Açıklama</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`,
    });
  };

  if (closedResult) {
    return (
      <div className="bg-white border border-slate-300 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {closedResult.hasVariance ? (
              <AlertTriangle className="w-6 h-6 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            )}
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Vardiya Kapatıldı — {closedResult.shift.shift_id} (Zarf: #{closedResult.shift.drop_envelope_no})
              </h3>
              <p className="text-xs text-slate-500">
                {closedResult.hasVariance
                  ? "Kasa veya POS sayımında fark tespit edildi ve denetim kaydına işlendi."
                  : "Tüm nakit ve POS kanalları teorik tutarla birebir eşleşti."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePrintHandover}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Devir Tutanağını Yazdır</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-slate-200">
            <thead className="bg-slate-100 text-[10px] uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left">Kanal</th>
                <th className="px-3 py-2 text-left">Detay</th>
                <th className="px-3 py-2 text-right">Teorik</th>
                <th className="px-3 py-2 text-right">Sayım</th>
                <th className="px-3 py-2 text-right">Fark</th>
                <th className="px-3 py-2 text-left">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {closedResult.reconciliations.map((r) => (
                <tr key={r.recon_id}>
                  <td className="px-3 py-2 font-bold">{r.channel_type}</td>
                  <td className="px-3 py-2 font-mono">{r.channel_id}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {formatAmount(r.expected_amount, r.currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                    {formatAmount(r.counted_amount, r.currency)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono font-extrabold tabular-nums ${
                      r.variance_type === "BALANCED" ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {formatAmount(r.variance_amount, r.currency)}
                  </td>
                  <td className="px-3 py-2 font-bold">{r.variance_type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (!myOpenShift) {
    return (
      <div className="bg-white border border-slate-300 rounded-xl p-6 text-center text-xs text-slate-500">
        Kör sayım (Blind Drop) kapanışı yapabilmek için önce <strong>Ön Kasa</strong> sekmesinden bir vardiya açın.
      </div>
    );
  }

  return (
    <form onSubmit={handleCloseShift} className="space-y-4">
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs text-amber-950 flex items-center gap-2.5">
        <Lock className="w-4 h-4 text-amber-700 shrink-0" />
        <div>
          <strong>Kör Sayım (Blind Drop) Kuralı:</strong> Beklenen nakit ve POS tutarları kapanış onayı verilene kadar gizli tutulur. Lütfen elinizdeki nakdi küpür bazında sayarak ve POS Z-raporlarını okuyarak girin.
        </div>
      </div>

      {/* Adım 1: Küpür Hesaplayıcı */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
            1. Banknot & Küpür Sayımı
          </h3>
          <div className="flex gap-1">
            {KASA_CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setActiveCur(cur)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  activeCur === cur
                    ? "bg-slate-900 text-cyan-300"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cur}: {formatAmount(computeDenominationTotal(denominations[cur]), cur)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {CURRENCY_DENOMINATIONS[activeCur].map((denom) => {
            const key = String(denom);
            const count = denominations[activeCur][key] || 0;
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50"
              >
                <span className="font-mono font-bold text-xs text-slate-700">
                  {denom} {activeCur}
                </span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={count || ""}
                  placeholder="0"
                  onChange={(e) =>
                    setDenominations((prev) => ({
                      ...prev,
                      [activeCur]: {
                        ...prev[activeCur],
                        [key]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className="w-16 px-2 py-1 text-right bg-white border border-slate-300 rounded font-mono text-xs font-bold tabular-nums"
                />
              </div>
            );
          })}
        </div>
        <div className="text-right text-xs font-mono font-extrabold text-slate-900">
          {activeCur} Sayım Toplamı:{" "}
          {formatAmount(computeDenominationTotal(denominations[activeCur]), activeCur)}
        </div>
      </div>

      {/* Adım 2: POS Z-Raporları & Zarf Seri No */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
          2. POS Z-Raporları & Zarf Devir Numarası
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {detectedTerminals.map((term) => (
            <div key={term}>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {term} Z-Raporu (TL)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={posZReports[term] || ""}
                onChange={(e) =>
                  setPosZReports((prev) => ({ ...prev, [term]: e.target.value }))
                }
                placeholder="0.00"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
              />
            </div>
          ))}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Sanal POS Toplamı (TL)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={vposCounted}
              onChange={(e) => setVposCounted(e.target.value)}
              placeholder="0.00"
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Banka / EFT Toplamı (TL)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={bankCounted}
              onChange={(e) => setBankCounted(e.target.value)}
              placeholder="0.00"
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-rose-700 mb-1">
              Zarf / Poşet Seri No *
            </label>
            <input
              type="text"
              required
              value={dropEnvelopeNo}
              onChange={(e) => setDropEnvelopeNo(e.target.value)}
              placeholder="Örn: ZRF-2026-001"
              className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg text-xs font-mono font-bold"
            />
          </div>
        </div>
      </div>

      {/* Fark Açıklaması & Yönetici Onayı (gerekiyorsa görünür veya önceden doldurulabilir) */}
      <div
        className={`rounded-xl p-4 border space-y-2.5 ${
          needsVarianceApproval
            ? "bg-rose-50 border-rose-400"
            : "bg-slate-50 border-slate-200"
        }`}
      >
        <div className="text-xs font-extrabold text-slate-800">
          3. Kasa Farkı Notu & Yönetici Onayı {needsVarianceApproval ? "(Fark tespit edildi — doldurmanız zorunlu)" : "(Fark varsa zorunlu)"}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={varianceReason}
            onChange={(e) => setVarianceReason(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
          >
            <option value="">Fark nedeni seçin...</option>
            {KASA_REASON_CODES.map((rc) => (
              <option key={rc.code} value={`${rc.code}: ${rc.label}`}>
                {rc.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={approverId}
            onChange={(e) => setApproverId(e.target.value)}
            placeholder="Onaylayan Supervisor / GM UID"
            className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono"
          />
          <div className="text-[11px] text-slate-600 flex items-center">
            İş Günü: <strong className="ml-1 font-mono">{businessDate}</strong> · Vardiya:{" "}
            <strong className="ml-1 font-mono">{formatTry(computeDenominationTotal(denominations.TRY))}</strong>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer"
        >
          <Lock className="w-4 h-4" />
          <span>{busy ? "Kapatılıyor..." : "KÖR SAYIMI ONAYLA VE VARDİYAYI KAPAT"}</span>
        </button>
      </div>
    </form>
  );
}
