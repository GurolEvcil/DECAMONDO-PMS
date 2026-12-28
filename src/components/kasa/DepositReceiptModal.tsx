import React, { useState } from "react";
import { Printer, X, FileText, Receipt } from "lucide-react";
import type { DepositReceiptData } from "../../types/crm";

interface DepositReceiptModalProps {
  receipt: DepositReceiptData | null;
  onClose: () => void;
}

export default function DepositReceiptModal({ receipt, onClose }: DepositReceiptModalProps) {
  const [format, setFormat] = useState<"A4" | "THERMAL_80">("A4");
  if (!receipt) return null;

  const fmt = (n: number) =>
    Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Receipt className="w-4 h-4 text-amber-300" />
            <span>ALINDI MAKBUZU — {receipt.receiptNo}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormat("A4")}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                format === "A4" ? "bg-amber-300 text-slate-950" : "bg-slate-800 text-slate-200"
              }`}
            >
              <FileText className="w-3 h-3 inline mr-1" />A4 Kurumsal
            </button>
            <button
              type="button"
              onClick={() => setFormat("THERMAL_80")}
              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                format === "THERMAL_80" ? "bg-amber-300 text-slate-950" : "bg-slate-800 text-slate-200"
              }`}
            >
              80mm Termal
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
            >
              <Printer className="w-3 h-3 inline mr-1" />Yazdır / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-slate-800 cursor-pointer"
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className={`p-5 text-slate-900 ${
            format === "THERMAL_80" ? "max-w-[320px] mx-auto font-mono text-[11px]" : "text-xs"
          }`}
        >
          <div className="border-b border-slate-300 pb-3 mb-3 flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-black tracking-wide">DECAMONDO HOTEL GALATA</div>
              <div className="text-[11px] text-slate-600">ALINDI MAKBUZU / ÖN ÖDEME DEKONTU</div>
            </div>
            <div className="text-right font-mono text-[11px]">
              <div className="font-black text-slate-900">{receipt.receiptNo}</div>
              <div>İş Günü: {receipt.businessDate}</div>
              <div>Tarih: {receipt.issuedAt.slice(0, 16).replace("T", " ")}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Ödeyen / Cari</div>
              <div className="font-extrabold text-slate-900">{receipt.payerTitle}</div>
              {receipt.crmAccountCode && (
                <div className="text-[11px] text-slate-600">CRM Kodu: {receipt.crmAccountCode}</div>
              )}
              {receipt.payerTaxId && (
                <div className="text-[11px] text-slate-600">
                  VKN/TCKN: {receipt.payerTaxId} {receipt.payerTaxOffice ? `· ${receipt.payerTaxOffice}` : ""}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase font-bold text-slate-500">Ödeme Niteliği</div>
              <div className="font-bold text-slate-800">{receipt.scopeLabel}</div>
              {receipt.reservationCode && (
                <div className="text-[11px] text-slate-600">
                  Rez: {receipt.reservationCode} {receipt.roomNumber ? `· Oda ${receipt.roomNumber}` : ""}
                </div>
              )}
            </div>
          </div>

          <table className="w-full border-collapse mb-3">
            <thead>
              <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                <th className="py-1.5 text-left">Kanal</th>
                <th className="py-1.5 text-right">Tutar</th>
                <th className="py-1.5 text-right">Kur</th>
                <th className="py-1.5 text-right">TL Karşılığı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {receipt.lines.map((l, idx) => (
                <tr key={idx}>
                  <td className="py-1.5">
                    {l.channel}
                    {l.docNo ? ` (#${l.docNo})` : ""}
                  </td>
                  <td className="py-1.5 text-right">
                    {fmt(l.amount)} {l.currency}
                  </td>
                  <td className="py-1.5 text-right">{Number(l.fxRate || 1).toFixed(4)}</td>
                  <td className="py-1.5 text-right font-bold">{fmt(l.tryAmount)} TL</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-extrabold">
                <td colSpan={3} className="py-2 text-right">
                  TOPLAM TAHSİLAT
                </td>
                <td className="py-2 text-right font-mono">{fmt(receipt.totalTry)} TL</td>
              </tr>
            </tfoot>
          </table>

          {receipt.linkedReservations && receipt.linkedReservations.length > 0 && (
            <div className="mb-3 border border-slate-200 rounded-lg p-2.5">
              <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                Eşleştirilen Rezervasyonlar
              </div>
              {receipt.linkedReservations.map((lr) => (
                <div key={lr.resCode} className="flex justify-between text-[11px] font-mono">
                  <span>
                    {lr.resCode} · {lr.guestName}
                  </span>
                  <span className="font-bold">{fmt(lr.allocatedTry)} TL</span>
                </div>
              ))}
            </div>
          )}

          {receipt.remainingAdvanceOrDepositTry !== undefined && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-3 flex justify-between font-bold text-emerald-900">
              <span>Güncel Kullanılabilir Avans / Depozito Bakiyesi:</span>
              <span className="font-mono">{fmt(receipt.remainingAdvanceOrDepositTry)} TL</span>
            </div>
          )}

          {receipt.note && <div className="text-[11px] text-slate-600 mb-3">Not: {receipt.note}</div>}

          <div className="grid grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-[11px]">
            <div>
              <div className="font-bold">Tahsil Eden (Kasiyer)</div>
              <div className="text-slate-600">{receipt.cashierName}</div>
              <div className="mt-6 border-b border-slate-400 w-36" />
            </div>
            <div className="text-right">
              <div className="font-bold">Ödeyen / Yetkili</div>
              <div className="text-slate-600">{receipt.payerTitle}</div>
              <div className="mt-6 border-b border-slate-400 w-36 ml-auto" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
