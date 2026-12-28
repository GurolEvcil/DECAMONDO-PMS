// ============================================================================
// DECAMONDO-PMS — KASA CSV & YAZDIRILABİLİR RAPOR YARDIMCILARI
// ============================================================================

import { CURRENCY_SYMBOLS, type KasaCurrency } from "../../types/kasa";

export function formatTry(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return `${num.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ₺`;
}

export function formatAmount(value: number, currency: KasaCurrency): string {
  const num = Number.isFinite(value) ? value : 0;
  return `${num.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${CURRENCY_SYMBOLS[currency] || currency}`;
}

export function formatRate(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString("tr-TR", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

export function escapeHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  if (/[;"\n\r,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Excel Türkiye uyumlu (UTF-8 BOM + noktalı virgül) CSV indirir */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((r) => r.map(escapeCsvCell).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Temiz, imzalı ve A4 uyumlu rapor yazdırma penceresi açar */
export function printKasaReportHtml(params: {
  title: string;
  subtitle?: string;
  businessDate: string;
  bodyHtml: string;
  withSignatures?: boolean;
}): void {
  const win = window.open("", "_blank", "width=1024,height=768");
  if (!win) {
    alert("Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.");
    return;
  }

  const sigHtml = params.withSignatures
    ? `
      <div class="signatures">
        <div class="sig-box">
          <div class="sig-line">Kasiyer / Teslim Eden</div>
          <div class="sig-sub">Ad Soyad / Tarih / İmza</div>
        </div>
        <div class="sig-box">
          <div class="sig-line">Supervisor / Genel Kasa (Teslim Alan)</div>
          <div class="sig-sub">Ad Soyad / Tarih / İmza</div>
        </div>
      </div>
    `
    : "";

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; padding: 20px; font-size: 11px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 16px; }
    .hdr h1 { margin: 0; font-size: 16px; letter-spacing: 0.3px; }
    .hdr p { margin: 3px 0 0; font-size: 11px; color: #475569; }
    .meta { text-align: right; font-size: 10px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 7px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: bold; font-size: 10px; text-transform: uppercase; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; font-family: monospace; }
    .card-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; background: #f8fafc; }
    .card .lbl { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: bold; }
    .card .val { font-size: 13px; font-weight: bold; margin-top: 3px; font-family: monospace; }
    .ok { color: #047857; font-weight: bold; }
    .bad { color: #be123c; font-weight: bold; }
    .signatures { display: flex; justify-content: space-between; gap: 40px; margin-top: 40px; page-break-inside: avoid; }
    .sig-box { flex: 1; text-align: center; }
    .sig-line { border-top: 1px solid #0f172a; padding-top: 6px; font-weight: bold; margin-top: 36px; }
    .sig-sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    @media print { body { padding: 10px; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>DECAMONDO-PMS · ${escapeHtml(params.title)}</h1>
      ${params.subtitle ? `<p>${escapeHtml(params.subtitle)}</p>` : ""}
    </div>
    <div class="meta">
      <div><strong>İş Günü:</strong> ${escapeHtml(params.businessDate)}</div>
      <div><strong>Oluşturma:</strong> ${escapeHtml(new Date().toLocaleString("tr-TR"))}</div>
    </div>
  </div>
  ${params.bodyHtml}
  ${sigHtml}
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
