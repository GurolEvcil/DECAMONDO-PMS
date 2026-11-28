import { jsPDF } from "jspdf";
import {
  getCompanyFolioKey,
  getFolioInfoKind,
  type CompanyFolioInfo,
  type Reservation,
  type RoomCategory,
} from "../App";
import type {
  FolioHeaderMode,
  FolioPrintScope,
  FolioSplitTarget,
} from "../components/GuestReceiptModal";
import {
  extractDailyRateDateISO,
  formatStayNightsLabel,
  getDailyRateEntryOrderLabel,
  isComplementaryAccommodation,
  isDayUseAccommodation,
} from "../types/pms";

interface GenerateFolioPdfParams {
  reservation: Reservation;
  categories: RoomCategory[];
  systemToday?: string;
  folioScope: FolioPrintScope;
  splitTarget?: FolioSplitTarget | null;
  defaultEurRate?: number;
  headerMode?: FolioHeaderMode;
}

export interface GeneratedFolioPdfResult {
  blob: Blob;
  blobUrl: string;
  filename: string;
}

function formatTrShortDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function formatTL(val: number): string {
  return `${val.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
  lineWidth = 2
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export function generateFolioPdf({
  reservation,
  categories,
  systemToday,
  folioScope,
  splitTarget = null,
  defaultEurRate = 37.5,
  headerMode = "AUTO",
}: GenerateFolioPdfParams): GeneratedFolioPdfResult {
  // High-DPI A4 Canvas (200 DPI: 1654 x 2339 px)
  const PAGE_W = 1654;
  const PAGE_H = 2339;
  const MARGIN_X = 92;
  const MARGIN_TOP = 90;
  const MARGIN_BOTTOM = 110;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const pages: HTMLCanvasElement[] = [];

  const createPage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    pages.push(canvas);
    return ctx;
  };

  let ctx = createPage();
  let cursorY = MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > PAGE_H - MARGIN_BOTTOM) {
      ctx = createPage();
      cursorY = MARGIN_TOP;
      // Repeat compact header on continuation pages
      ctx.fillStyle = "#475569";
      ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(
        `DeCamondo Bosphorus Hotel PMS · PNR: ${reservation.resCode} (${reservation.firstName} ${reservation.lastName})`,
        MARGIN_X,
        cursorY
      );
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, cursorY + 14);
      ctx.lineTo(MARGIN_X + CONTENT_W, cursorY + 14);
      ctx.stroke();
      cursorY += 48;
    }
  };

  const categoryName =
    categories.find((c) => c.id === reservation.categoryId)?.name || "Standart Oda";

  const showUpper = folioScope === "BOTH" || folioScope === "UPPER";
  const showLower = folioScope === "BOTH" || folioScope === "LOWER" || folioScope === "COMPANY";

  const upperSplitId = splitTarget?.area === "UPPER" ? splitTarget.splitId : null;
  const lowerSplitId = splitTarget?.area === "LOWER" ? splitTarget.splitId : null;

  const scopedCharges = (reservation.extraCharges || []).filter((c) => {
    if (c.voided) return false;
    if (folioScope === "COMPANY") return c.folioBucket === "COMPANY";
    if (folioScope === "LOWER") {
      return (
        (!c.folioBucket || c.folioBucket === "GUEST") &&
        (!lowerSplitId || (c.splitOwner || "MAIN") === lowerSplitId)
      );
    }
    return true;
  });

  const extraPosts = scopedCharges.filter((c) => !c.isPayment);
  const extraPayments = scopedCharges.filter((c) => c.isPayment);
  const extraPostsTotal = extraPosts.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const extraPaymentsTotal = extraPayments.reduce(
    (sum, item) => sum + Math.abs(Number(item.amount) || 0),
    0
  );
  const extraBalance = extraPostsTotal - extraPaymentsTotal;

  const eurRate = reservation.checkInRates?.EUR || defaultEurRate || 37.5;
  const dailyEntriesAll = Object.entries(reservation.dailyRatesEUR || {}).sort(([a], [b]) => {
    const baseA = extractDailyRateDateISO(a);
    const baseB = extractDailyRateDateISO(b);
    if (baseA !== baseB) return baseA.localeCompare(baseB);
    const numA = a.includes("#") ? Number(a.split("#")[1]) || 1 : 1;
    const numB = b.includes("#") ? Number(b.split("#")[1]) || 1 : 1;
    return numA - numB;
  });
  const cutoffDate = systemToday || reservation.checkOut;
  const postedDailyEntries = dailyEntriesAll.filter(
    ([dateISO]) =>
      extractDailyRateDateISO(dateISO) <= cutoffDate &&
      (!upperSplitId || (reservation.upperNightSplits?.[dateISO] || "MAIN") === upperSplitId)
  );
  const dailyEurTotal = postedDailyEntries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0);
  const dailyAccommTl = dailyEurTotal > 0 ? Math.round(dailyEurTotal * eurRate) : 0;

  const allActivePostsTotal = (reservation.extraCharges || [])
    .filter((c) => !c.isPayment && !c.voided)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const allActivePaymentsTotal = (reservation.extraCharges || [])
    .filter((c) => c.isPayment && !c.voided)
    .reduce((sum, item) => sum + Math.abs(Number(item.amount) || 0), 0);

  const fallbackAccommodationTotal = Math.max(
    0,
    (Number(reservation.totalAmount) || 0) - allActivePostsTotal
  );
  const useDailyBreakdown = upperSplitId
    ? true
    : postedDailyEntries.length > 0 &&
      (dailyAccommTl > 0 || isComplementaryAccommodation(reservation.accommodationType));
  const accommodationTotal = useDailyBreakdown ? dailyAccommTl : fallbackAccommodationTotal;

  const allUpperPayments = reservation.upperPayments || [];
  const matchedCheckInPayment =
    reservation.checkInPayment &&
    (!upperSplitId || (reservation.checkInPaymentSplitKey || "MAIN") === upperSplitId)
      ? reservation.checkInPayment
      : undefined;
  const matchedUpperPayments = upperSplitId
    ? allUpperPayments.filter((p) => (p.splitOwner || "MAIN") === upperSplitId)
    : allUpperPayments;

  const checkInPaidTl = matchedCheckInPayment?.tlAmount || 0;
  const matchedUpperPaymentsTl = matchedUpperPayments.reduce(
    (sum, p) => sum + (Number(p.tlAmount) || 0),
    0
  );
  const allUpperPaymentsTl = allUpperPayments.reduce(
    (sum, p) => sum + (Number(p.tlAmount) || 0),
    0
  );
  const fullOtherRoomPaidTl = Math.max(
    0,
    Number(
      (
        (Number(reservation.paidAmount) || 0) -
        (reservation.checkInPayment?.tlAmount || 0) -
        allUpperPaymentsTl -
        allActivePaymentsTotal
      ).toFixed(2)
    )
  );
  const otherRoomPaidTl = !upperSplitId || upperSplitId === "MAIN" ? fullOtherRoomPaidTl : 0;
  const roomPaidAmount = Number((checkInPaidTl + matchedUpperPaymentsTl + otherRoomPaidTl).toFixed(2));
  const roomBalance = Math.max(0, Number((accommodationTotal - roomPaidAmount).toFixed(2)));

  const splitSuffix = splitTarget ? ` (${splitTarget.splitLabel})` : "";
  const docBadge =
    folioScope === "UPPER"
      ? `ÜST FOLYO${splitSuffix}`
      : folioScope === "LOWER"
        ? `ALT FOLYO${splitSuffix}`
        : folioScope === "COMPANY"
          ? "ŞİRKET / ACENTA FOLYOSU"
          : "ÇİFT FOLYO HESAP ÖZETİ";

  const issuedDate = systemToday
    ? formatTrShortDate(systemToday)
    : new Date().toLocaleDateString("tr-TR");

  // 1. Hotel & Invoice Header + Large Room Number Banner
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f172a";
  ctx.font = '800 38px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("DeCamondo Bosphorus Hotel PMS", MARGIN_X, cursorY + 36);

  ctx.fillStyle = "#0284c7";
  ctx.font = '900 54px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(
    reservation.roomNumber ? `ODA ${reservation.roomNumber}` : "ODA ATANMADI",
    MARGIN_X,
    cursorY + 102
  );

  ctx.fillStyle = "#475569";
  ctx.font = '600 22px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    `${categoryName} · ${reservation.firstName} ${reservation.lastName}`,
    MARGIN_X,
    cursorY + 134
  );

  // Right Badge
  ctx.font = '800 23px "JetBrains Mono", Consolas, monospace';
  const badgeTextWidth = ctx.measureText(docBadge).width;
  const badgeW = badgeTextWidth + 44;
  drawRoundedRect(
    ctx,
    MARGIN_X + CONTENT_W - badgeW,
    cursorY + 2,
    badgeW,
    46,
    8,
    "#0f172a"
  );
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(docBadge, MARGIN_X + CONTENT_W - badgeW / 2, cursorY + 33);

  ctx.textAlign = "right";
  ctx.fillStyle = "#334155";
  ctx.font = '700 23px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`PNR: ${reservation.resCode}`, MARGIN_X + CONTENT_W, cursorY + 80);

  ctx.fillStyle = "#64748b";
  ctx.font = '500 21px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(`Düzenleme Tarihi: ${issuedDate}`, MARGIN_X + CONTENT_W, cursorY + 112);

  cursorY += 156;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(MARGIN_X + CONTENT_W, cursorY);
  ctx.stroke();
  cursorY += 32;

  // 2. Guest & Stay Details Box
  const infoBoxH = 174;
  drawRoundedRect(ctx, MARGIN_X, cursorY, CONTENT_W, infoBoxH, 12, "#f8fafc", "#cbd5e1", 2);

  ctx.textAlign = "left";
  ctx.fillStyle = "#64748b";
  ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("MİSAFİR ADI SOYADI", MARGIN_X + 28, cursorY + 38);

  ctx.fillStyle = "#0f172a";
  ctx.font = '800 28px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    `${reservation.firstName} ${reservation.lastName}`,
    MARGIN_X + 28,
    cursorY + 74
  );

  ctx.fillStyle = "#64748b";
  ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("ODA NO & TİPİ", MARGIN_X + 28, cursorY + 116);

  ctx.fillStyle = "#1e293b";
  ctx.font = '700 23px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText(
    `Oda ${reservation.roomNumber || "Atanmadı"} · ${categoryName}`,
    MARGIN_X + 28,
    cursorY + 148
  );

  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("KONAKLAMA TARİHLERİ", MARGIN_X + CONTENT_W - 28, cursorY + 38);

  ctx.fillStyle = "#1e293b";
  ctx.font = '700 23px "JetBrains Mono", Consolas, monospace';
  ctx.fillText(
    `${formatTrShortDate(reservation.checkIn)} -> ${formatTrShortDate(reservation.checkOut)} (${formatStayNightsLabel(reservation.nights, reservation.accommodationType)})`,
    MARGIN_X + CONTENT_W - 28,
    cursorY + 74
  );

  ctx.fillStyle = "#64748b";
  ctx.font = '800 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("DURUM", MARGIN_X + CONTENT_W - 28, cursorY + 116);

  ctx.fillStyle = "#065f46";
  ctx.font = '800 23px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText(reservation.lifecycle, MARGIN_X + CONTENT_W - 28, cursorY + 148);

  cursorY += infoBoxH + 24;

  // 2b. Şirket / Cari Fatura veya Gerçek Kişi Bilgileri Box (if assigned)
  const resolvedCompanyFolio: CompanyFolioInfo | undefined = (() => {
    const folios = reservation.companyFolios;
    if (!folios) return undefined;
    if (splitTarget) {
      const match = folios[getCompanyFolioKey(splitTarget.area, splitTarget.splitId)];
      if (match && getFolioInfoKind(match)) return match;
    }
    if (folioScope === "UPPER") return folios["upper_main"];
    if (folioScope === "LOWER" || folioScope === "COMPANY") return folios["lower_main"];
    return folios["upper_main"] || folios["lower_main"];
  })();

  const resolvedKind = getFolioInfoKind(resolvedCompanyFolio);
  const isPersonResolved = resolvedKind === "PERSON";

  const pdfPersonName = isPersonResolved ? resolvedCompanyFolio?.fullName || "" : "";
  const pdfPersonPassport = isPersonResolved ? resolvedCompanyFolio?.passportOrIdNo || "" : "";
  const pdfPersonAddr = isPersonResolved ? resolvedCompanyFolio?.personAddress || "" : "";
  const pdfPersonPhone = isPersonResolved ? resolvedCompanyFolio?.personPhone || "" : "";
  const pdfPersonEmail = isPersonResolved ? resolvedCompanyFolio?.personEmail || "" : "";

  const shouldDrawPersonBox =
    headerMode !== "GUEST_ONLY" &&
    isPersonResolved &&
    Boolean(
      pdfPersonName || pdfPersonPassport || pdfPersonAddr || pdfPersonPhone || pdfPersonEmail
    );

  const pdfCompanyName = isPersonResolved
    ? ""
    : resolvedCompanyFolio?.companyName || reservation.companyName || "";
  const pdfCompanyTax = isPersonResolved
    ? ""
    : resolvedCompanyFolio?.taxNumber || reservation.companyTaxNo || "";
  const pdfCompanyAddr = isPersonResolved ? "" : resolvedCompanyFolio?.companyAddress || "";
  const pdfCompanyPhone = isPersonResolved ? "" : resolvedCompanyFolio?.companyPhone || "";
  const pdfCompanyEmail = isPersonResolved ? "" : resolvedCompanyFolio?.companyEmail || "";

  const shouldDrawCompanyBox =
    headerMode !== "GUEST_ONLY" &&
    !isPersonResolved &&
    Boolean(
      pdfCompanyName ||
        pdfCompanyTax ||
        pdfCompanyAddr ||
        pdfCompanyPhone ||
        pdfCompanyEmail
    );

  if (shouldDrawPersonBox) {
    ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    const addrLines = wrapText(ctx, pdfPersonAddr || "—", CONTENT_W - 60);
    const personBoxH = 178 + Math.max(1, addrLines.length) * 28;
    ensureSpace(personBoxH + 24);
    drawRoundedRect(ctx, MARGIN_X, cursorY, CONTENT_W, personBoxH, 12, "#f0f9ff", "#7dd3fc", 2);

    ctx.textAlign = "left";
    ctx.fillStyle = "#0369a1";
    ctx.font = '800 18px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("GERÇEK KİŞİ / BİREYSEL FOLYO BİLGİLERİ", MARGIN_X + 28, cursorY + 34);

    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("İSİM SOYİSİM", MARGIN_X + 28, cursorY + 66);
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 23px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(pdfPersonName || "—", MARGIN_X + 28, cursorY + 96);

    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("PASAPORT / ID NO", MARGIN_X + CONTENT_W - 28, cursorY + 66);
    ctx.fillStyle = "#0f172a";
    ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(pdfPersonPassport || "—", MARGIN_X + CONTENT_W - 28, cursorY + 96);

    ctx.textAlign = "left";
    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("ADRES", MARGIN_X + 28, cursorY + 128);
    ctx.fillStyle = "#1e293b";
    ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    addrLines.forEach((line, idx) => {
      ctx.fillText(line, MARGIN_X + 28, cursorY + 156 + idx * 28);
    });

    const contactY = cursorY + 156 + Math.max(1, addrLines.length) * 28 + 6;
    ctx.fillStyle = "#334155";
    ctx.font = '700 19px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`Tel: ${pdfPersonPhone || "—"}`, MARGIN_X + 28, contactY);
    ctx.textAlign = "right";
    ctx.font = '600 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`E-Mail: ${pdfPersonEmail || "—"}`, MARGIN_X + CONTENT_W - 28, contactY);

    cursorY += personBoxH + 26;
  } else if (shouldDrawCompanyBox) {
    ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    const addrLines = wrapText(ctx, pdfCompanyAddr || "—", CONTENT_W - 60);
    const compBoxH = 178 + Math.max(1, addrLines.length) * 28;
    ensureSpace(compBoxH + 24);
    drawRoundedRect(ctx, MARGIN_X, cursorY, CONTENT_W, compBoxH, 12, "#fffbeb", "#fcd34d", 2);

    ctx.textAlign = "left";
    ctx.fillStyle = "#92400e";
    ctx.font = '800 18px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("ŞİRKET / CARİ FATURA BİLGİLERİ", MARGIN_X + 28, cursorY + 34);

    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("ŞİRKET ADI", MARGIN_X + 28, cursorY + 66);
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 23px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(pdfCompanyName || "—", MARGIN_X + 28, cursorY + 96);

    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("VERGİ NUMARASI", MARGIN_X + CONTENT_W - 28, cursorY + 66);
    ctx.fillStyle = "#0f172a";
    ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(pdfCompanyTax || "—", MARGIN_X + CONTENT_W - 28, cursorY + 96);

    ctx.textAlign = "left";
    ctx.fillStyle = "#64748b";
    ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText("ADRES", MARGIN_X + 28, cursorY + 128);
    ctx.fillStyle = "#1e293b";
    ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    addrLines.forEach((line, idx) => {
      ctx.fillText(line, MARGIN_X + 28, cursorY + 156 + idx * 28);
    });

    const contactY = cursorY + 156 + Math.max(1, addrLines.length) * 28 + 6;
    ctx.fillStyle = "#334155";
    ctx.font = '700 19px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`Tel: ${pdfCompanyPhone || "—"}`, MARGIN_X + 28, contactY);
    ctx.textAlign = "right";
    ctx.font = '600 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(`E-Mail: ${pdfCompanyEmail || "—"}`, MARGIN_X + CONTENT_W - 28, contactY);

    cursorY += compBoxH + 26;
  } else {
    cursorY += 10;
  }

  // Helper to render a styled section table with automatic page breaks
  interface FolioRow {
    tag?: string;
    tagBg?: string;
    tagColor?: string;
    description: string;
    dateText: string;
    amountText: string;
    amountColor: string;
    rowBg?: string;
  }

  const renderSection = (opts: {
    title: string;
    badge: string;
    rows: FolioRow[];
    emptyText: string;
    col1Header: string;
    col2Header: string;
    col3Header: string;
    accentBg: string;
    accentBorder: string;
    headerBg: string;
    headerText: string;
    summaryLines: { label: string; value: string; color: string; boldLarge?: boolean }[];
  }) => {
    // Section Header Box
    ensureSpace(170);
    drawRoundedRect(
      ctx,
      MARGIN_X,
      cursorY,
      CONTENT_W,
      58,
      10,
      opts.accentBg,
      opts.accentBorder,
      2
    );

    ctx.textAlign = "left";
    ctx.fillStyle = opts.headerText;
    ctx.font = '800 23px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
    ctx.fillText(opts.title, MARGIN_X + 20, cursorY + 37);

    ctx.font = '700 19px "JetBrains Mono", Consolas, monospace';
    const bW = ctx.measureText(opts.badge).width + 24;
    drawRoundedRect(
      ctx,
      MARGIN_X + CONTENT_W - bW - 14,
      cursorY + 12,
      bW,
      34,
      6,
      opts.headerBg
    );
    ctx.fillStyle = opts.headerText;
    ctx.textAlign = "center";
    ctx.fillText(opts.badge, MARGIN_X + CONTENT_W - bW / 2 - 14, cursorY + 35);

    cursorY += 68;

    const drawTableHeader = () => {
      drawRoundedRect(ctx, MARGIN_X, cursorY, CONTENT_W, 46, 4, opts.headerBg);
      ctx.fillStyle = opts.headerText;
      ctx.font = '800 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(opts.col1Header, MARGIN_X + 16, cursorY + 30);
      ctx.textAlign = "center";
      ctx.fillText(opts.col2Header, MARGIN_X + CONTENT_W - 430, cursorY + 30);
      ctx.textAlign = "right";
      ctx.fillText(opts.col3Header, MARGIN_X + CONTENT_W - 16, cursorY + 30);
      cursorY += 48;
    };

    drawTableHeader();

    if (opts.rows.length === 0) {
      ensureSpace(64);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, 60);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(MARGIN_X, cursorY, CONTENT_W, 60);
      ctx.fillStyle = "#64748b";
      ctx.font = 'italic 500 21px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(opts.emptyText, MARGIN_X + CONTENT_W / 2, cursorY + 38);
      cursorY += 68;
    } else {
      const descMaxW = CONTENT_W - 600;
      for (const row of opts.rows) {
        ctx.font = '600 21px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
        const tagWidth = row.tag ? ctx.measureText(row.tag).width + 32 : 0;
        const lines = wrapText(ctx, row.description, descMaxW - (row.tag ? tagWidth : 0));
        const rowH = Math.max(50, lines.length * 29 + 22);

        if (cursorY + rowH > PAGE_H - MARGIN_BOTTOM) {
          ctx = createPage();
          cursorY = MARGIN_TOP;
          drawTableHeader();
        }

        ctx.fillStyle = row.rowBg || "#ffffff";
        ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, rowH);
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, cursorY + rowH);
        ctx.lineTo(MARGIN_X + CONTENT_W, cursorY + rowH);
        ctx.stroke();

        let textStartX = MARGIN_X + 16;
        if (row.tag) {
          ctx.font = '800 17px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
          const pillW = ctx.measureText(row.tag).width + 20;
          drawRoundedRect(
            ctx,
            textStartX,
            cursorY + 12,
            pillW,
            26,
            5,
            row.tagBg || "#e0e7ff"
          );
          ctx.fillStyle = row.tagColor || "#3730a3";
          ctx.textAlign = "center";
          ctx.fillText(row.tag, textStartX + pillW / 2, cursorY + 31);
          textStartX += pillW + 12;
        }

        ctx.fillStyle = "#0f172a";
        ctx.font = '600 21px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = "left";
        lines.forEach((line, lIdx) => {
          const lineX = lIdx === 0 ? textStartX : MARGIN_X + 16;
          ctx.fillText(line, lineX, cursorY + 32 + lIdx * 29);
        });

        ctx.fillStyle = "#475569";
        ctx.font = '500 20px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.fillText(row.dateText, MARGIN_X + CONTENT_W - 430, cursorY + 32);

        ctx.fillStyle = row.amountColor;
        ctx.font = '700 22px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = "right";
        ctx.fillText(row.amountText, MARGIN_X + CONTENT_W - 16, cursorY + 32);

        cursorY += rowH;
      }
      cursorY += 14;
    }

    // Summary block
    const summaryH = opts.summaryLines.length * 36 + 24;
    ensureSpace(summaryH + 30);
    const sumBoxW = 620;
    const sumBoxX = MARGIN_X + CONTENT_W - sumBoxW;

    drawRoundedRect(ctx, sumBoxX, cursorY, sumBoxW, summaryH, 8, opts.accentBg, opts.accentBorder, 1.5);
    let sy = cursorY + 34;
    opts.summaryLines.forEach((line, idx) => {
      if (line.boldLarge && idx > 0) {
        ctx.strokeStyle = opts.accentBorder;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sumBoxX + 16, sy - 24);
        ctx.lineTo(sumBoxX + sumBoxW - 16, sy - 24);
        ctx.stroke();
      }
      ctx.textAlign = "left";
      ctx.fillStyle = line.boldLarge ? opts.headerText : "#334155";
      ctx.font = line.boldLarge
        ? '800 24px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif'
        : '700 20px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(line.label, sumBoxX + 18, sy);

      ctx.textAlign = "right";
      ctx.fillStyle = line.color;
      ctx.font = line.boldLarge
        ? '800 25px "JetBrains Mono", Consolas, monospace'
        : '700 21px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(line.value, sumBoxX + sumBoxW - 18, sy);

      sy += 36;
    });

    cursorY += summaryH + 34;
  };

  // 3. ÜST FOLYO
  if (showUpper) {
    const upperRows: FolioRow[] = [];
    if (useDailyBreakdown) {
      const isDayUseStay = isDayUseAccommodation(reservation.accommodationType);
      postedDailyEntries.forEach(([dateISO, rateVal], idx) => {
        const eurVal = Number(rateVal) || 0;
        const tlVal = Math.round(eurVal * eurRate);
        const orderLabel = getDailyRateEntryOrderLabel(dateISO, idx, isDayUseStay);
        const displayDateISO = extractDailyRateDateISO(dateISO);
        upperRows.push({
          description: `${orderLabel} Postu (${eurVal.toLocaleString("tr-TR")} € × ${eurRate.toFixed(4)})`,
          dateText: formatTrShortDate(displayDateISO),
          amountText: `+${formatTL(tlVal)}`,
          amountColor: "#0f172a",
        });
      });
    } else {
      upperRows.push({
        description: `Oda Konaklama Bedeli (${formatStayNightsLabel(reservation.nights, reservation.accommodationType)} · Günlük Oda Fiyatları)`,
        dateText: formatTrShortDate(reservation.checkIn),
        amountText: `+${formatTL(accommodationTotal)}`,
        amountColor: "#0f172a",
      });
    }

    if (matchedCheckInPayment) {
      upperRows.push({
        description: `Konaklama Ödemesi — Check-In / Ön Ödeme (${matchedCheckInPayment.currency} ${matchedCheckInPayment.amount.toFixed(2)} · Kur: ${matchedCheckInPayment.lockedRate.toFixed(4)})`,
        dateText: formatTrShortDate(matchedCheckInPayment.lockedDate),
        amountText: `-${formatTL(matchedCheckInPayment.tlAmount)}`,
        amountColor: "#047857",
        rowBg: "#ecfdf5",
      });
    }

    matchedUpperPayments.forEach((upay) => {
      upperRows.push({
        description: `Konaklama Ödemesi — Ön Ödeme / Tahsilat (${upay.currency} ${upay.amount.toFixed(2)} · Kur: ${upay.lockedRate.toFixed(4)})`,
        dateText: upay.savedAt || formatTrShortDate(upay.lockedDate),
        amountText: `-${formatTL(upay.tlAmount)}`,
        amountColor: "#047857",
        rowBg: "#ecfdf5",
      });
    });

    if (otherRoomPaidTl > 0) {
      upperRows.push({
        description: "Konaklama Ödemesi — Ön Ödeme / Tahsilat",
        dateText: formatTrShortDate(reservation.checkIn),
        amountText: `-${formatTL(otherRoomPaidTl)}`,
        amountColor: "#047857",
        rowBg: "#ecfdf5",
      });
    }

    renderSection({
      title: "ÜST FOLYO — KONAKLAMA POSTLARI VE KONAKLAMA ÖDEMELERİ",
      badge: `Üst Folyo (Kur: ${eurRate.toFixed(4)} TL)`,
      rows: upperRows,
      emptyText: "Bu folyoda kayıtlı konaklama hareketi bulunmuyor.",
      col1Header: "AÇIKLAMA",
      col2Header: "TARİH",
      col3Header: "TUTAR (TL)",
      accentBg: "#f0fdf4",
      accentBorder: "#86efac",
      headerBg: "#dcfce7",
      headerText: "#064e3b",
      summaryLines: [
        {
          label: "Konaklama Postları Toplamı:",
          value: `+${formatTL(accommodationTotal)}`,
          color: "#0f172a",
        },
        {
          label: "Konaklama Ödemeleri Toplamı:",
          value: `-${formatTL(roomPaidAmount)}`,
          color: "#047857",
        },
        {
          label: "KALAN ODA BAKİYESİ:",
          value: formatTL(roomBalance),
          color: "#064e3b",
          boldLarge: true,
        },
      ],
    });
  }

  // 4. ALT FOLYO
  if (showLower) {
    const lowerRows: FolioRow[] = scopedCharges.map((item) => ({
      tag: item.isPayment ? "ÖDEME" : "POST",
      tagBg: item.isPayment ? "#d1fae5" : "#e0e7ff",
      tagColor: item.isPayment ? "#065f46" : "#3730a3",
      description: `${item.serviceNote} (${item.postedBy})`,
      dateText: item.postedAt,
      amountText: `${item.isPayment ? "" : "+"}${formatTL(item.amount)}`,
      amountColor: item.isPayment ? "#be123c" : "#312e81",
      rowBg: item.isPayment ? "#eef2ff" : "#ffffff",
    }));

    renderSection({
      title: "ALT FOLYO — KONAKLAMA HARİCİ POSTLAR VE ÖDEMELER",
      badge: "Bağımsız Ekstra Hesabı",
      rows: lowerRows,
      emptyText:
        "Bu folyoda henüz işlenmiş konaklama harici POST hizmeti veya ek ödeme bulunmuyor.",
      col1Header: "İŞLEM / HİZMET AÇIKLAMASI",
      col2Header: "İŞLEM TARİHİ",
      col3Header: "TUTAR (TL)",
      accentBg: "#eef2ff",
      accentBorder: "#a5b4fc",
      headerBg: "#e0e7ff",
      headerText: "#1e1b4b",
      summaryLines: [
        {
          label: "Toplam Ekstra Harcama (POST):",
          value: `+${formatTL(extraPostsTotal)}`,
          color: "#312e81",
        },
        {
          label: "Toplam Ek Ödeme (Tahsilat):",
          value: `-${formatTL(extraPaymentsTotal)}`,
          color: "#be123c",
        },
        {
          label: "KALAN EKSTRA BAKİYESİ:",
          value: formatTL(extraBalance),
          color: "#1e1b4b",
          boldLarge: true,
        },
      ],
    });
  }

  // 5. Grand Totals (BOTH only)
  if (folioScope === "BOTH") {
    ensureSpace(170);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, cursorY);
    ctx.lineTo(MARGIN_X + CONTENT_W, cursorY);
    ctx.stroke();
    cursorY += 32;

    const grandBoxW = 620;
    const grandBoxX = MARGIN_X + CONTENT_W - grandBoxW;
    const grandTotal = accommodationTotal + extraPostsTotal;
    const grandPaid = roomPaidAmount + extraPaymentsTotal;
    const grandBalance = Math.max(0, grandTotal - grandPaid);

    const rows = [
      { label: "GENEL TOPLAM (ÜST + ALT):", val: formatTL(grandTotal), color: "#0f172a", large: false },
      { label: "TOPLAM TAHSİLAT:", val: formatTL(grandPaid), color: "#047857", large: false },
      { label: "GENEL KALAN BAKİYE:", val: formatTL(grandBalance), color: "#0f172a", large: true },
    ];
    rows.forEach((r, idx) => {
      if (r.large && idx > 0) {
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(grandBoxX, cursorY - 24);
        ctx.lineTo(grandBoxX + grandBoxW, cursorY - 24);
        ctx.stroke();
      }
      ctx.textAlign = "left";
      ctx.fillStyle = "#0f172a";
      ctx.font = r.large
        ? '800 25px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif'
        : '800 21px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
      ctx.fillText(r.label, grandBoxX, cursorY);

      ctx.textAlign = "right";
      ctx.fillStyle = r.color;
      ctx.font = r.large
        ? '800 26px "JetBrains Mono", Consolas, monospace'
        : '800 22px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(r.val, grandBoxX + grandBoxW, cursorY);
      cursorY += 38;
    });
    cursorY += 20;
  }

  // 6. Signature Block
  ensureSpace(210);
  cursorY += 20;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(MARGIN_X + CONTENT_W, cursorY);
  ctx.stroke();
  cursorY += 44;

  const colLeftCenter = MARGIN_X + CONTENT_W * 0.25;
  const colRightCenter = MARGIN_X + CONTENT_W * 0.75;

  ctx.textAlign = "center";
  ctx.fillStyle = "#334155";
  ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Ödeme / Tahsilat Onayı", colLeftCenter, cursorY);
  ctx.fillText("Misafir İmzası", colRightCenter, cursorY);

  ctx.fillStyle = "#64748b";
  ctx.font = '500 19px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText("Kasiyer / Ön Büro Yetkilisi", colLeftCenter, cursorY + 30);
  ctx.fillText("Kabul ve Beyan Ederim", colRightCenter, cursorY + 30);

  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(colLeftCenter - 170, cursorY + 110);
  ctx.lineTo(colLeftCenter + 170, cursorY + 110);
  ctx.moveTo(colRightCenter - 170, cursorY + 110);
  ctx.lineTo(colRightCenter + 170, cursorY + 110);
  ctx.stroke();
  ctx.setLineDash([]);

  // 7. Page Footers & Assemble jsPDF Document (210 x 297 mm A4)
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const pageCtx = canvas.getContext("2d")!;
    pageCtx.fillStyle = "#94a3b8";
    pageCtx.font = '500 18px "JetBrains Mono", Consolas, monospace';
    pageCtx.textAlign = "left";
    pageCtx.fillText(
      `DeCamondo Bosphorus Hotel PMS · ${reservation.resCode} · ${docBadge}`,
      MARGIN_X,
      PAGE_H - 44
    );
    pageCtx.textAlign = "right";
    pageCtx.fillText(
      `Sayfa ${idx + 1} / ${totalPages}`,
      MARGIN_X + CONTENT_W,
      PAGE_H - 44
    );

    if (idx > 0) pdf.addPage("a4", "portrait");
    const imgData = canvas.toDataURL("image/png");
    pdf.addImage(imgData, "PNG", 0, 0, 210, 297, undefined, "FAST");
  });

  const scopeSuffix =
    folioScope === "UPPER"
      ? "Ust-Folyo"
      : folioScope === "LOWER"
        ? "Alt-Folyo"
        : folioScope === "COMPANY"
          ? "Sirket-Folyosu"
          : "Cift-Folyo";
  const filename = `${reservation.resCode}-${scopeSuffix}-Raporu.pdf`;
  const blob = pdf.output("blob");
  const blobUrl = URL.createObjectURL(blob);

  return { blob, blobUrl, filename };
}
