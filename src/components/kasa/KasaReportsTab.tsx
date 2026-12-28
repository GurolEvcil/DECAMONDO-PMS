import React, { useMemo } from "react";
import { Download, Printer, ShieldAlert } from "lucide-react";
import {
  KASA_ROLE_CAPABILITIES,
  type CashMovement,
  type CashierShift,
  type KasaAuditLog,
  type KasaBusinessDate,
  type KasaFolio,
  type KasaLedgerEntry,
  type ShiftReconciliation,
} from "../../types/kasa";
import { computeTrialBalance } from "../../services/kasaMathEngine";
import {
  downloadCsv,
  escapeHtml,
  formatAmount,
  formatRate,
  formatTry,
  printKasaReportHtml,
} from "./kasaReportExport";

interface KasaReportsTabProps {
  businessDate: string;
  businessDateDoc: KasaBusinessDate | null;
  role: keyof typeof KASA_ROLE_CAPABILITIES;
  shifts: CashierShift[];
  reconciliations: ShiftReconciliation[];
  todayEntries: KasaLedgerEntry[];
  fxMovements: CashMovement[];
  auditLogs: KasaAuditLog[];
  pendingInvoiceFolios?: KasaFolio[];
}

export default function KasaReportsTab({
  businessDate,
  businessDateDoc,
  role,
  shifts,
  reconciliations,
  todayEntries,
  fxMovements,
  auditLogs,
  pendingInvoiceFolios = [],
}: KasaReportsTabProps) {
  const canViewAudit = KASA_ROLE_CAPABILITIES[role].canViewAuditLogs;

  const trialBalance = useMemo(
    () =>
      computeTrialBalance({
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
      }),
    [businessDate, businessDateDoc, todayEntries]
  );

  const exceptionEntries = useMemo(
    () =>
      todayEntries.filter((e) =>
        ["VOID", "CORRECTION", "ALLOWANCE", "REFUND"].includes(e.entry_type)
      ),
    [todayEntries]
  );

  const channelSummary = useMemo(() => {
    const map = new Map<string, { channel: string; terminal: string; count: number; totalTry: number }>();
    todayEntries
      .filter((e) => e.payment_channel !== "NONE")
      .forEach((e) => {
        const key = `${e.payment_channel}|${e.pos_terminal_id || "-"}`;
        const cur = map.get(key) || {
          channel: e.payment_channel,
          terminal: e.pos_terminal_id || "-",
          count: 0,
          totalTry: 0,
        };
        cur.count += 1;
        cur.totalTry += -e.base_amount;
        map.set(key, cur);
      });
    return Array.from(map.values());
  }, [todayEntries]);

  const reports = [
    {
      id: "shift_handover",
      title: "1. Vardiya Kapanış ve Devir Raporu",
      desc: "Kasiyer, küpür dökümü, POS Z-raporu, kasa farkı ve imza alanları.",
      csv: () =>
        downloadCsv(
          `vardiya_devir_${businessDate}.csv`,
          ["Vardiya", "Kanal", "Terminal", "Döviz", "Teorik", "Sayım", "Fark", "Durum", "Açıklama"],
          reconciliations.map((r) => [
            r.shift_id,
            r.channel_type,
            r.channel_id,
            r.currency,
            r.expected_amount,
            r.counted_amount,
            r.variance_amount,
            r.variance_type,
            r.variance_reason || "",
          ])
        ),
      print: () =>
        printKasaReportHtml({
          title: "Vardiya Kapanış ve Devir Raporu",
          businessDate,
          withSignatures: true,
          bodyHtml: `<table><thead><tr><th>Vardiya</th><th>Kanal</th><th>Döviz</th><th class="num">Teorik</th><th class="num">Sayım</th><th class="num">Fark</th><th>Durum</th></tr></thead><tbody>${reconciliations
            .map(
              (r) =>
                `<tr><td>${escapeHtml(r.shift_id)}</td><td>${escapeHtml(r.channel_id)}</td><td>${escapeHtml(r.currency)}</td><td class="num">${escapeHtml(formatAmount(r.expected_amount, r.currency))}</td><td class="num">${escapeHtml(formatAmount(r.counted_amount, r.currency))}</td><td class="num">${escapeHtml(formatAmount(r.variance_amount, r.currency))}</td><td>${escapeHtml(r.variance_type)}</td></tr>`
            )
            .join("")}</tbody></table><p>Toplam Vardiya: ${shifts.length}</p>`,
        }),
    },
    {
      id: "cashier_detail",
      title: "2. Kasiyer Detay Hareket Dökümü",
      desc: "Ödeme kanalı, folyo penceresi ve döviz kırılımlı tüm hareketler.",
      csv: () =>
        downloadCsv(
          `kasiyer_detay_${businessDate}.csv`,
          ["ID", "Vardiya", "Folyo", "Pencere", "Tür", "Kod", "Döviz", "Tutar", "Kur", "TRY", "Kanal", "Belge"],
          todayEntries.map((e) => [
            e.entry_id,
            e.shift_id || "NIGHT_AUDIT",
            e.folio_id,
            e.window_no,
            e.entry_type,
            e.code,
            e.currency,
            e.amount,
            e.fx_rate,
            e.base_amount,
            e.payment_channel,
            e.doc_no || "",
          ])
        ),
      print: () =>
        printKasaReportHtml({
          title: "Kasiyer Detay Hareket Dökümü",
          businessDate,
          bodyHtml: `<table><thead><tr><th>Saat</th><th>Folyo</th><th>Tür</th><th>Kod</th><th>Kanal</th><th class="num">Döviz</th><th class="num">TRY</th></tr></thead><tbody>${todayEntries
            .map(
              (e) =>
                `<tr><td>${escapeHtml(new Date(e.created_at).toLocaleTimeString("tr-TR"))}</td><td>${escapeHtml(e.folio_id)} P${e.window_no}</td><td>${escapeHtml(e.entry_type)}</td><td>${escapeHtml(e.code)}</td><td>${escapeHtml(e.payment_channel)}</td><td class="num">${escapeHtml(formatAmount(e.amount, e.currency))}</td><td class="num">${escapeHtml(formatTry(e.base_amount))}</td></tr>`
            )
            .join("")}</tbody></table>`,
        }),
    },
    {
      id: "trial_balance",
      title: "3. Günlük Mizan (Trial Balance)",
      desc: "Açılış + Net Gelir & Vergi - Net Tahsilat = Guest + City + Deposit + House denkliği.",
      csv: () =>
        downloadCsv(
          `gunluk_mizan_${businessDate}.csv`,
          ["Kalem", "Tutar (TRY)"],
          [
            ["Açılış Toplam Alacak", trialBalance.openingTotals.total],
            ["Bugünkü Net Gelir & Vergi", trialBalance.todayNetRevenueAndTax],
            ["KDV Toplamı", trialBalance.todayNetVat],
            ["Konaklama Vergisi Toplamı", trialBalance.todayNetAccommodationTax],
            ["Bugünkü Net Tahsilat", trialBalance.todayNetPayments],
            ["Beklenen Kapanış Toplamı", trialBalance.expectedClosingTotal],
            ["Guest Ledger", trialBalance.actualClosingTotals.guest],
            ["City Ledger", trialBalance.actualClosingTotals.city],
            ["Deposit Ledger", trialBalance.actualClosingTotals.deposit],
            ["House / PM Ledger", trialBalance.actualClosingTotals.house],
            ["Gerçek Kapanış Toplamı", trialBalance.actualClosingTotals.total],
            ["Mizan Farkı", trialBalance.diff],
          ]
        ),
      print: () =>
        printKasaReportHtml({
          title: "Günlük Mizan (Trial Balance)",
          businessDate,
          withSignatures: true,
          bodyHtml: `<div class="card-grid">
            <div class="card"><div class="lbl">Açılış Alacak</div><div class="val">${escapeHtml(formatTry(trialBalance.openingTotals.total))}</div></div>
            <div class="card"><div class="lbl">Net Gelir & Vergi</div><div class="val">${escapeHtml(formatTry(trialBalance.todayNetRevenueAndTax))}</div></div>
            <div class="card"><div class="lbl">Net Tahsilat</div><div class="val">${escapeHtml(formatTry(trialBalance.todayNetPayments))}</div></div>
            <div class="card"><div class="lbl">Fark</div><div class="val ${trialBalance.isBalanced ? "ok" : "bad"}">${escapeHtml(formatTry(trialBalance.diff))}</div></div>
          </div>
          <table><thead><tr><th>Alt Defter</th><th class="num">Bakiye (TRY)</th></tr></thead><tbody>
            <tr><td>Guest Ledger</td><td class="num">${escapeHtml(formatTry(trialBalance.actualClosingTotals.guest))}</td></tr>
            <tr><td>City Ledger</td><td class="num">${escapeHtml(formatTry(trialBalance.actualClosingTotals.city))}</td></tr>
            <tr><td>Deposit Ledger</td><td class="num">${escapeHtml(formatTry(trialBalance.actualClosingTotals.deposit))}</td></tr>
            <tr><td>House / PM Ledger</td><td class="num">${escapeHtml(formatTry(trialBalance.actualClosingTotals.house))}</td></tr>
            <tr><td><strong>Toplam Kapanış</strong></td><td class="num"><strong>${escapeHtml(formatTry(trialBalance.actualClosingTotals.total))}</strong></td></tr>
          </tbody></table>`,
        }),
    },
    {
      id: "exceptions",
      title: "4. Void / Correction / Allowance / Refund Denetim Raporu",
      desc: "Neden kodu, referans kayıt ve onaylayan yönetici bazlı kritik düzeltme listesi.",
      csv: () =>
        downloadCsv(
          `denetim_duzeltme_${businessDate}.csv`,
          ["ID", "Tür", "Folyo", "Tutar (TRY)", "Neden Kodu", "Ref ID", "Oluşturan", "Onaylayan", "Açıklama"],
          exceptionEntries.map((e) => [
            e.entry_id,
            e.entry_type,
            e.folio_id,
            e.base_amount,
            e.reason_code || "",
            e.ref_entry_id || "",
            e.created_by,
            e.approved_by || "",
            e.description,
          ])
        ),
      print: () =>
        printKasaReportHtml({
          title: "Void / Correction / Allowance / Refund Denetim Raporu",
          businessDate,
          withSignatures: true,
          bodyHtml: `<table><thead><tr><th>Tür</th><th>Folyo</th><th>Neden</th><th>Onaylayan</th><th class="num">Tutar (TRY)</th></tr></thead><tbody>${exceptionEntries
            .map(
              (e) =>
                `<tr><td>${escapeHtml(e.entry_type)}</td><td>${escapeHtml(e.folio_id)}</td><td>${escapeHtml(e.reason_code || "-")} — ${escapeHtml(e.description)}</td><td>${escapeHtml(e.approved_by || "-")}</td><td class="num">${escapeHtml(formatTry(e.base_amount))}</td></tr>`
            )
            .join("")}</tbody></table>`,
        }),
    },
    {
      id: "fx_exchange",
      title: "5. Döviz Bozma ve Kur Farkı (646/656) Raporu",
      desc: "Döviz alış/satış makbuzları ve kambiyo kâr/zarar farkları.",
      csv: () =>
        downloadCsv(
          `doviz_kur_farki_${businessDate}.csv`,
          ["ID", "Tür", "Döviz", "Tutar", "TRY Karşılığı", "Kur", "Makbuz", "Açıklama"],
          fxMovements.map((m) => [
            m.movement_id,
            m.type,
            m.currency,
            m.amount,
            m.counter_amount || 0,
            m.fx_rate || 1,
            m.doc_no || "",
            m.description,
          ])
        ),
      print: () =>
        printKasaReportHtml({
          title: "Döviz Bozma ve Kur Farkı (646/656) Raporu",
          subtitle: `Günlük Kambiyo Farkı Toplamı: ${formatTry(trialBalance.todayFxDiffTotal)}`,
          businessDate,
          bodyHtml: `<table><thead><tr><th>Tür</th><th>Makbuz</th><th class="num">Döviz</th><th class="num">Kur</th><th class="num">TRY</th></tr></thead><tbody>${fxMovements
            .map(
              (m) =>
                `<tr><td>${escapeHtml(m.type)}</td><td>${escapeHtml(m.doc_no || "-")}</td><td class="num">${escapeHtml(formatAmount(m.amount, m.currency))}</td><td class="num">${escapeHtml(formatRate(m.fx_rate || 1))}</td><td class="num">${escapeHtml(formatTry(m.counter_amount || 0))}</td></tr>`
            )
            .join("")}</tbody></table>`,
        }),
    },
    {
      id: "pos_channel",
      title: "6. Ödeme Kanalı ve POS Terminal Mutabakat Raporu",
      desc: "Fiziksel POS terminal, Sanal POS, Nakit ve Banka/EFT konsolidasyonu.",
      csv: () =>
        downloadCsv(
          `pos_mutabakat_${businessDate}.csv`,
          ["Kanal", "Terminal ID", "İşlem Adedi", "Net Tutar (TRY)"],
          channelSummary.map((c) => [c.channel, c.terminal, c.count, c.totalTry])
        ),
      print: () =>
        printKasaReportHtml({
          title: "Ödeme Kanalı ve POS Terminal Mutabakat Raporu",
          businessDate,
          withSignatures: true,
          bodyHtml: `<table><thead><tr><th>Ödeme Kanalı</th><th>Terminal ID</th><th class="num">Adet</th><th class="num">Net Tahsilat (TRY)</th></tr></thead><tbody>${channelSummary
            .map(
              (c) =>
                `<tr><td>${escapeHtml(c.channel)}</td><td>${escapeHtml(c.terminal)}</td><td class="num">${c.count}</td><td class="num">${escapeHtml(formatTry(c.totalTry))}</td></tr>`
            )
            .join("")}</tbody></table>`,
        }),
    },
  ];

  return (
    <div className="space-y-4">
      {pendingInvoiceFolios.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-xs space-y-1.5">
          <div className="font-extrabold text-amber-950">
            Fatura Bekleyen Çıkışlar (pendingInvoice: {pendingInvoiceFolios.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingInvoiceFolios.map((f) => (
              <span
                key={f.folio_id}
                className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono text-[11px] font-bold text-amber-900"
              >
                {f.room_number ? `Oda ${f.room_number} · ` : ""}{f.title}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {reports.map((rep) => (
          <div
            key={rep.id}
            className="bg-white border border-slate-300 rounded-xl p-4 shadow-xs flex flex-col justify-between gap-3"
          >
            <div>
              <h4 className="text-xs font-extrabold text-slate-900">{rep.title}</h4>
              <p className="text-[11px] text-slate-500 mt-1">{rep.desc}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={rep.csv}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV İndir</span>
              </button>
              <button
                type="button"
                onClick={rep.print}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Yazdır / PDF</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Denetim İzi (Audit Logs) */}
      {canViewAudit && (
        <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs">
          <div className="px-3.5 py-2.5 bg-slate-900 text-white text-xs font-extrabold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-cyan-300" />
            <span>Değiştirilemez Finansal Denetim İzi ({auditLogs.length})</span>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left">Saat</th>
                  <th className="px-3 py-2 text-left">Aksiyon</th>
                  <th className="px-3 py-2 text-left">Kullanıcı / Rol</th>
                  <th className="px-3 py-2 text-left">Kayıt</th>
                  <th className="px-3 py-2 text-left">Neden</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                      Bugün henüz denetim kaydı oluşmadı.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((l) => (
                    <tr key={l.log_id} className="hover:bg-slate-50">
                      <td className="px-3 py-1.5 font-mono">
                        {new Date(l.created_at).toLocaleTimeString("tr-TR")}
                      </td>
                      <td className="px-3 py-1.5 font-bold">{l.action_type}</td>
                      <td className="px-3 py-1.5">
                        {l.actor_email} <span className="text-slate-400">({l.actor_role})</span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[10px]">{l.entity_id}</td>
                      <td className="px-3 py-1.5">{l.reason || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
