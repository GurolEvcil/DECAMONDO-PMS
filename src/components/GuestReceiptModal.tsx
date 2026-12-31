import React, { useState } from "react";
import { getLowerPostTlAmount } from "../utils/folioBalanceDisplay";
import {
  Printer,
  X,
  Receipt,
  CheckCircle2,
  Building2,
  Layers,
  Download,
  FileText,
  Mail,
  Send,
  ArrowLeft,
  QrCode,
  User as UserIcon,
} from "lucide-react";
import {
  getCompanyFolioKey,
  getFolioInfoKind,
  type CompanyFolioInfo,
  type Reservation,
  type RoomCategory,
} from "../App";
import { generateFolioPdf } from "../utils/folioPdfGenerator";
import {
  extractDailyRateDateISO,
  formatStayNightsLabel,
  getAccommodationTypeLabel,
  getDailyRateEntryOrderLabel,
  isComplementaryAccommodation,
  isDayUseAccommodation,
  normalizeAccommodationType,
} from "../types/pms";

export type FolioPrintScope = "BOTH" | "UPPER" | "LOWER" | "COMPANY";
export type FolioHeaderMode = "AUTO" | "GUEST_ONLY" | "COMPANY_HEADER" | "PERSON_HEADER";

export interface FolioSplitTarget {
  area: "UPPER" | "LOWER";
  splitId: string;
  splitLabel: string;
}

interface GuestReceiptModalProps {
  isOpen: boolean;
  reservation: Reservation | null;
  categories: RoomCategory[];
  systemToday?: string;
  folioScope?: FolioPrintScope;
  splitTarget?: FolioSplitTarget | null;
  headerMode?: FolioHeaderMode;
  defaultEurRate?: number;
  onClose: () => void;
}

function resolveCompanyFolioForScope(
  res: Reservation | null,
  scope: FolioPrintScope,
  split: FolioSplitTarget | null
): CompanyFolioInfo | undefined {
  const folios = res?.companyFolios;
  if (!folios) return undefined;
  if (split) {
    const match = folios[getCompanyFolioKey(split.area, split.splitId)];
    if (match && getFolioInfoKind(match)) return match;
  }
  if (scope === "UPPER") return folios["upper_main"];
  if (scope === "LOWER" || scope === "COMPANY") return folios["lower_main"];
  return folios["upper_main"] || folios["lower_main"];
}

function formatTrShortDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoneyTL(amount: number): string {
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
}

function buildDeterministicEttn(seedStr: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seedStr.length; i++) {
    const ch = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const hex1 = h1.toString(16).padStart(8, "0");
  const hex2 = h2.toString(16).padStart(8, "0");
  const hex3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0");
  const hex4 = ((h1 + h2) >>> 0).toString(16).padStart(8, "0");
  return `${hex1}-${hex2.slice(0, 4)}-4${hex2.slice(5, 8)}-a${hex3.slice(1, 4)}-${hex3.slice(4, 8)}${hex4}`;
}

function amountToTurkishWords(amount: number): string {
  const ones = ["", "Bir", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz"];
  const tens = ["", "On", "Yirmi", "Otuz", "Kırk", "Elli", "Altmış", "Yetmiş", "Seksen", "Doksan"];
  const scales = ["", "Bin", "Milyon", "Milyar"];

  const threeDigitsToWords = (num: number): string => {
    const h = Math.floor(num / 100);
    const t = Math.floor((num % 100) / 10);
    const o = num % 10;
    const parts: string[] = [];
    if (h === 1) parts.push("Yüz");
    else if (h > 1) parts.push(`${ones[h]} Yüz`);
    if (t > 0) parts.push(tens[t]);
    if (o > 0) parts.push(ones[o]);
    return parts.join(" ");
  };

  const intToWords = (num: number): string => {
    if (num === 0) return "Sıfır";
    const groups: string[] = [];
    let n = Math.floor(num);
    let scaleIdx = 0;
    while (n > 0 && scaleIdx < scales.length) {
      const chunk = n % 1000;
      if (chunk > 0) {
        if (scaleIdx === 1 && chunk === 1) {
          groups.unshift("Bin");
        } else {
          const word = threeDigitsToWords(chunk);
          groups.unshift(scales[scaleIdx] ? `${word} ${scales[scaleIdx]}` : word);
        }
      }
      n = Math.floor(n / 1000);
      scaleIdx += 1;
    }
    return groups.join(" ");
  };

  const rounded = Math.max(0, Number(amount.toFixed(2)));
  const lira = Math.floor(rounded);
  const kurus = Math.round((rounded - lira) * 100);
  const liraText = `${intToWords(lira)} Türk Lirası`;
  return kurus > 0 ? `${liraText} ${intToWords(kurus)} Kuruş` : liraText;
}

export default function GuestReceiptModal({
  isOpen,
  reservation,
  categories,
  systemToday,
  folioScope = "BOTH",
  splitTarget = null,
  headerMode = "AUTO",
  defaultEurRate = 37.5,
  onClose,
}: GuestReceiptModalProps) {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [activeScope, setActiveScope] = useState<FolioPrintScope>(folioScope);
  const [activeSplitTarget, setActiveSplitTarget] = useState<FolioSplitTarget | null>(splitTarget);
  const [activeHeaderMode, setActiveHeaderMode] = useState<FolioHeaderMode>(headerMode);
  const [viewMode, setViewMode] = useState<"FOLIO" | "EFATURA">("FOLIO");
  const [eInvoiceEmail, setEInvoiceEmail] = useState("");
  const [eInvoiceTaxId, setEInvoiceTaxId] = useState("");
  const [eInvoiceRecipientName, setEInvoiceRecipientName] = useState("");
  const [eInvoiceSending, setEInvoiceSending] = useState(false);
  const [eInvoiceError, setEInvoiceError] = useState<string | null>(null);
  const [eInvoiceSentRecord, setEInvoiceSentRecord] = useState<{
    email: string;
    invoiceNo: string;
    ettn: string;
    sentAt: string;
  } | null>(null);

  React.useEffect(() => {
    setActiveScope(folioScope);
    setActiveSplitTarget(splitTarget ?? null);
    setActiveHeaderMode(headerMode);
    setViewMode("FOLIO");
    const initFolioInfo = resolveCompanyFolioForScope(
      reservation,
      folioScope,
      splitTarget ?? null
    );
    const initKind = getFolioInfoKind(initFolioInfo);
    const usePerson = headerMode !== "GUEST_ONLY" && initKind === "PERSON";
    const useCompany = headerMode !== "GUEST_ONLY" && initKind === "COMPANY";
    setEInvoiceEmail(
      (usePerson
        ? initFolioInfo?.personEmail
        : useCompany
          ? initFolioInfo?.companyEmail
          : undefined) ||
        reservation?.email ||
        ""
    );
    setEInvoiceTaxId(
      (usePerson
        ? initFolioInfo?.passportOrIdNo
        : useCompany
          ? initFolioInfo?.taxNumber
          : undefined) ||
        (headerMode === "GUEST_ONLY" || usePerson ? "" : reservation?.companyTaxNo) ||
        ""
    );
    setEInvoiceRecipientName(
      (usePerson
        ? initFolioInfo?.fullName
        : useCompany
          ? initFolioInfo?.companyName
          : undefined) ||
        (headerMode === "GUEST_ONLY" || usePerson ? undefined : reservation?.companyName) ||
        (reservation ? `${reservation.firstName} ${reservation.lastName}`.trim() : "")
    );
    setEInvoiceSending(false);
    setEInvoiceError(null);
    setEInvoiceSentRecord(null);
  }, [folioScope, splitTarget, headerMode, reservation?.id, isOpen]);

  React.useEffect(() => {
    if (!isOpen || !reservation || viewMode !== "FOLIO") return;
    const scopedFolioInfo = resolveCompanyFolioForScope(
      reservation,
      activeScope,
      activeSplitTarget
    );
    const scopedKind = getFolioInfoKind(scopedFolioInfo);
    const usePerson = activeHeaderMode !== "GUEST_ONLY" && scopedKind === "PERSON";
    const useCompany = activeHeaderMode !== "GUEST_ONLY" && scopedKind === "COMPANY";
    setEInvoiceEmail(
      (usePerson
        ? scopedFolioInfo?.personEmail
        : useCompany
          ? scopedFolioInfo?.companyEmail
          : undefined) ||
        reservation.email ||
        ""
    );
    setEInvoiceTaxId(
      (usePerson
        ? scopedFolioInfo?.passportOrIdNo
        : useCompany
          ? scopedFolioInfo?.taxNumber
          : undefined) ||
        (activeHeaderMode === "GUEST_ONLY" || usePerson ? "" : reservation.companyTaxNo) ||
        ""
    );
    setEInvoiceRecipientName(
      (usePerson
        ? scopedFolioInfo?.fullName
        : useCompany
          ? scopedFolioInfo?.companyName
          : undefined) ||
        (activeHeaderMode === "GUEST_ONLY" || usePerson ? undefined : reservation.companyName) ||
        `${reservation.firstName} ${reservation.lastName}`.trim()
    );
  }, [activeScope, activeSplitTarget, activeHeaderMode, reservation, isOpen, viewMode]);

  if (!isOpen || !reservation) return null;

  const resolvedCompanyFolio = resolveCompanyFolioForScope(
    reservation,
    activeScope,
    activeSplitTarget
  );
  const resolvedInfoKind = getFolioInfoKind(resolvedCompanyFolio);
  const isPersonResolved = resolvedInfoKind === "PERSON";

  const personHeaderName =
    activeHeaderMode === "GUEST_ONLY" || !isPersonResolved
      ? ""
      : resolvedCompanyFolio?.fullName || "";
  const personHeaderPassport =
    activeHeaderMode === "GUEST_ONLY" || !isPersonResolved
      ? ""
      : resolvedCompanyFolio?.passportOrIdNo || "";
  const personHeaderAddress =
    activeHeaderMode === "GUEST_ONLY" || !isPersonResolved
      ? ""
      : resolvedCompanyFolio?.personAddress || "";
  const personHeaderPhone =
    activeHeaderMode === "GUEST_ONLY" || !isPersonResolved
      ? ""
      : resolvedCompanyFolio?.personPhone || "";
  const personHeaderEmail =
    activeHeaderMode === "GUEST_ONLY" || !isPersonResolved
      ? ""
      : resolvedCompanyFolio?.personEmail || "";
  const hasPersonHeader =
    activeHeaderMode !== "GUEST_ONLY" &&
    isPersonResolved &&
    Boolean(
      personHeaderName ||
        personHeaderPassport ||
        personHeaderAddress ||
        personHeaderPhone ||
        personHeaderEmail
    );

  const companyHeaderName =
    activeHeaderMode === "GUEST_ONLY" || isPersonResolved
      ? ""
      : resolvedCompanyFolio?.companyName ||
        reservation.companyName ||
        (activeScope === "COMPANY" ? "Kurumsal / Acenta Hesabı" : "");
  const companyHeaderTax =
    activeHeaderMode === "GUEST_ONLY" || isPersonResolved
      ? ""
      : resolvedCompanyFolio?.taxNumber || reservation.companyTaxNo || "";
  const companyHeaderAddress =
    activeHeaderMode === "GUEST_ONLY" || isPersonResolved
      ? ""
      : resolvedCompanyFolio?.companyAddress || "";
  const companyHeaderPhone =
    activeHeaderMode === "GUEST_ONLY" || isPersonResolved
      ? ""
      : resolvedCompanyFolio?.companyPhone || "";
  const companyHeaderEmail =
    activeHeaderMode === "GUEST_ONLY" || isPersonResolved
      ? ""
      : resolvedCompanyFolio?.companyEmail || "";
  const hasCompanyHeader =
    activeHeaderMode !== "GUEST_ONLY" &&
    !isPersonResolved &&
    Boolean(
      companyHeaderName ||
        companyHeaderTax ||
        companyHeaderAddress ||
        companyHeaderPhone ||
        companyHeaderEmail
    );

  const getCategoryName = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    return cat ? cat.name : "Standart Oda";
  };

  const categoryName = getCategoryName(reservation.categoryId);
  const showUpper = activeScope === "BOTH" || activeScope === "UPPER";
  const showLower = activeScope === "BOTH" || activeScope === "LOWER" || activeScope === "COMPANY";

  const upperSplitId = activeSplitTarget?.area === "UPPER" ? activeSplitTarget.splitId : null;
  const lowerSplitId = activeSplitTarget?.area === "LOWER" ? activeSplitTarget.splitId : null;

  const allCharges = reservation.extraCharges || [];
  const scopedCharges = allCharges.filter((c) => {
    if (activeScope === "COMPANY") return c.folioBucket === "COMPANY";
    if (activeScope === "LOWER") {
      if (activeHeaderMode !== "AUTO") {
        return !lowerSplitId || (c.splitOwner || "MAIN") === lowerSplitId;
      }
      return (
        (!c.folioBucket || c.folioBucket === "GUEST") &&
        (!lowerSplitId || (c.splitOwner || "MAIN") === lowerSplitId)
      );
    }
    return true;
  });

  // ALT FOLYO / ŞİRKET FOLYOSU: Void edilmemiş POST harcamaları ve ek ödemeler
  const activeScopedCharges = scopedCharges.filter((c) => !c.voided);
  const extraPosts = activeScopedCharges.filter((c) => !c.isPayment);
  const extraPayments = activeScopedCharges.filter((c) => c.isPayment);

  const reportEurRate =
    Number(exchangeRates?.EUR) > 0
      ? Number(exchangeRates.EUR)
      : Number(reservation.checkInRates?.EUR) > 0
        ? Number(reservation.checkInRates!.EUR)
        : 36.5;
  const isReportCheckedOut = reservation.lifecycle === "CHECKED_OUT";
  const getReportExtraAmount = (item: {
    amount?: number;
    eurAmount?: number;
    serviceNote?: string;
    isPayment?: boolean;
  }) =>
    item.isPayment
      ? Number(item.amount) || 0
      : getLowerPostTlAmount(item, reportEurRate, isReportCheckedOut);

  const extraPostsTotal = extraPosts.reduce(
    (sum, item) => sum + getReportExtraAmount(item),
    0
  );
  const extraPaymentsTotal = extraPayments.reduce(
    (sum, item) => sum + Math.abs(Number(item.amount) || 0),
    0
  );
  const extraBalance = extraPostsTotal - extraPaymentsTotal;

  // ÜST FOLYO hesaplamasında tüm aktif (voided olmayan) extra post & payment toplamlarını düş
  const allActivePostsTotal = allCharges
    .filter((c) => !c.isPayment && !c.voided)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const allActivePaymentsTotal = allCharges
    .filter((c) => c.isPayment && !c.voided)
    .reduce((sum, item) => sum + Math.abs(Number(item.amount) || 0), 0);

  // ÜST FOLYO: Konaklama postları (günlük EUR geceler veya rezervasyon konaklama toplamı) ve konaklama ödemeleri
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

  // Vergi Ayrımı (Türkiye Konaklama KDV %10 + Konaklama Vergisi %2)
  const taxableBaseTotal =
    activeScope === "UPPER"
      ? accommodationTotal
      : activeScope === "LOWER" || activeScope === "COMPANY"
        ? extraPostsTotal
        : accommodationTotal + extraPostsTotal;
  const accommPartForTax = showUpper ? accommodationTotal : 0;
  const accommTax2Pct = Number(((accommPartForTax / 1.12) * 0.02).toFixed(2));
  const vat10Pct = Number(((taxableBaseTotal - accommTax2Pct) * (10 / 110)).toFixed(2));
  const netMatrah = Number(Math.max(0, taxableBaseTotal - accommTax2Pct - vat10Pct).toFixed(2));

  const issuedDate = systemToday
    ? formatTrShortDate(systemToday)
    : new Date().toLocaleDateString("tr-TR");

  const splitSuffix = activeSplitTarget ? ` (${activeSplitTarget.splitLabel})` : "";
  const companyPrefix =
    activeHeaderMode === "COMPANY_HEADER"
      ? "ŞİRKET FOLYOSU · "
      : activeHeaderMode === "PERSON_HEADER"
        ? "KİŞİ FOLYOSU · "
        : "";
  const modalTitle =
    activeScope === "UPPER"
      ? `${companyPrefix}ÜST FOLYO RAPORU${splitSuffix} — ${reservation.resCode}`
      : activeScope === "LOWER"
        ? `${companyPrefix}ALT FOLYO RAPORU${splitSuffix} — ${reservation.resCode}`
        : activeScope === "COMPANY"
          ? `ŞİRKET / ACENTA FOLYOSU — ${reservation.resCode}`
          : `${companyPrefix}ÇİFT FOLYO HESABI FİŞİ (ÜST & ALT FOLYO) — ${reservation.resCode}`;

  const docBadge =
    activeScope === "UPPER"
      ? `${companyPrefix}ÜST FOLYO${splitSuffix}`
      : activeScope === "LOWER"
        ? `${companyPrefix}ALT FOLYO${splitSuffix}`
        : activeScope === "COMPANY"
          ? "ŞİRKET / ACENTA FOLYOSU"
          : `${companyPrefix}ÇİFT FOLYO HESAP ÖZETİ`;

  const roomHeadline = reservation.roomNumber
    ? `ODA ${reservation.roomNumber}`
    : "ODA ATANMADI";

  const handleOpenPrintableReport = () => {
    const stayDurationText = formatStayNightsLabel(
      reservation.nights,
      reservation.accommodationType
    );
    const accommTypeNorm = normalizeAccommodationType(reservation.accommodationType);
    const accommTypeTag =
      accommTypeNorm !== "NORMAL" ? ` · ${getAccommodationTypeLabel(accommTypeNorm)}` : "";
    const isDayUseStay = isDayUseAccommodation(reservation.accommodationType);
    const upperRowsHtml = useDailyBreakdown
      ? postedDailyEntries.length === 0
        ? ""
        : postedDailyEntries
            .map(([dateISO, rateVal], idx) => {
              const eurVal = Number(rateVal) || 0;
              const tlVal = Math.round(eurVal * eurRate);
              const entryOrderLabel = getDailyRateEntryOrderLabel(
                dateISO,
                idx,
                isDayUseStay
              );
              const displayDateISO = extractDailyRateDateISO(dateISO);
              return `
                <tr>
                  <td><strong>${escapeHtml(entryOrderLabel)} Postu</strong> (${eurVal.toLocaleString("tr-TR")} € × ${eurRate.toFixed(4)})</td>
                  <td class="center mono">${escapeHtml(formatTrShortDate(displayDateISO))}</td>
                  <td class="right mono bold">+${escapeHtml(formatMoneyTL(tlVal))}</td>
                </tr>
              `;
            })
            .join("")
      : `
          <tr>
            <td><strong>Oda Konaklama Bedeli</strong> (${escapeHtml(stayDurationText)} · Günlük Oda Fiyatları)</td>
            <td class="center mono">${escapeHtml(formatTrShortDate(reservation.checkIn))}</td>
            <td class="right mono bold">+${escapeHtml(formatMoneyTL(accommodationTotal))}</td>
          </tr>
        `;

    const upperPaymentsHtml = `
      ${
        matchedCheckInPayment
          ? `<tr class="highlight-green">
              <td><strong>Konaklama Ödemesi — Check-In / Ön Ödeme</strong> (${escapeHtml(matchedCheckInPayment.currency)} ${matchedCheckInPayment.amount.toFixed(2)} · Kur: ${matchedCheckInPayment.lockedRate.toFixed(4)})</td>
              <td class="center mono">${escapeHtml(formatTrShortDate(matchedCheckInPayment.lockedDate))}</td>
              <td class="right mono green">-${escapeHtml(formatMoneyTL(matchedCheckInPayment.tlAmount))}</td>
            </tr>`
          : ""
      }
      ${matchedUpperPayments
        .map(
          (upay) => `<tr class="highlight-green">
            <td><strong>Konaklama Ödemesi — Ön Ödeme / Tahsilat</strong> (${escapeHtml(upay.currency)} ${upay.amount.toFixed(2)} · Kur: ${upay.lockedRate.toFixed(4)})</td>
            <td class="center mono">${escapeHtml(upay.savedAt || formatTrShortDate(upay.lockedDate))}</td>
            <td class="right mono green">-${escapeHtml(formatMoneyTL(upay.tlAmount))}</td>
          </tr>`
        )
        .join("")}
      ${
        otherRoomPaidTl > 0
          ? `<tr class="highlight-green">
              <td><strong>Konaklama Ödemesi — Ön Ödeme / Tahsilat</strong></td>
              <td class="center mono">${escapeHtml(formatTrShortDate(reservation.checkIn))}</td>
              <td class="right mono green">-${escapeHtml(formatMoneyTL(otherRoomPaidTl))}</td>
            </tr>`
          : ""
      }
    `;

    const upperEmptyHtml =
      !upperRowsHtml && !upperPaymentsHtml.trim()
        ? `<tr><td colspan="3" class="center muted">Bu kişi folyosunda henüz konaklama veya ödeme kalemi bulunmuyor.</td></tr>`
        : "";

    const lowerRowsHtml =
      scopedCharges.length === 0
        ? `<tr><td colspan="3" class="center muted">Bu folyoda henüz işlenmiş hizmet veya ek ödeme bulunmuyor.</td></tr>`
        : scopedCharges
            .map(
              (item) => `
                <tr class="${item.voided ? "muted" : item.isPayment ? "highlight-indigo" : ""}" style="${item.voided ? "text-decoration:line-through;opacity:0.6;" : ""}">
                  <td>
                    <span class="tag ${item.voided ? "tag-indigo" : item.isPayment ? "tag-green" : "tag-indigo"}">${item.voided ? "VOID" : item.isPayment ? "ÖDEME" : item.folioBucket === "COMPANY" ? "ŞİRKET" : "POST"}</span>
                    ${escapeHtml(item.serviceNote)} <span class="muted">(${escapeHtml(item.postedBy)})</span>
                    ${item.voided && item.voidReason ? `<div style="font-size:10px;color:#be123c;text-decoration:none;">İptal: ${escapeHtml(item.voidReason)}</div>` : ""}
                  </td>
                  <td class="center mono">${escapeHtml(item.postedAt)}</td>
                  <td class="right mono bold ${item.isPayment ? "red" : "indigo"}">
                    ${item.isPayment ? "" : "+"}${escapeHtml(formatMoneyTL(item.amount))}
                  </td>
                </tr>
              `
            )
            .join("");

    const upperSectionHtml = showUpper
      ? `
        <section class="folio-box upper-box">
          <div class="section-head upper-head">
            <span>ÜST FOLYO — KONAKLAMA POSTLARI VE KONAKLAMA ÖDEMELERİ</span>
            <span class="pill">Kur: ${eurRate.toFixed(4)} TL</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>AÇIKLAMA</th>
                <th class="center">TARİH</th>
                <th class="right">TUTAR (TL)</th>
              </tr>
            </thead>
            <tbody>
              ${upperRowsHtml}
              ${upperPaymentsHtml}
              ${upperEmptyHtml}
            </tbody>
          </table>
          <div class="summary-wrap">
            <div class="summary-row"><span>Konaklama Postları Toplamı:</span><strong class="mono">+${escapeHtml(formatMoneyTL(accommodationTotal))}</strong></div>
            <div class="summary-row"><span>Konaklama Ödemeleri Toplamı:</span><strong class="mono green">-${escapeHtml(formatMoneyTL(roomPaidAmount))}</strong></div>
            <div class="summary-row total-row"><span>KALAN ODA BAKİYESİ:</span><strong class="mono">${escapeHtml(formatMoneyTL(roomBalance))}</strong></div>
          </div>
        </section>
      `
      : "";

    const lowerTitleText =
      activeScope === "COMPANY"
        ? "ŞİRKET / ACENTA FOLYOSU — KURUMSAL HARCAMALAR VE ÖDEMELER"
        : "ALT FOLYO — KONAKLAMA HARİCİ POSTLAR VE ÖDEMELER";

    const lowerSectionHtml = showLower
      ? `
        <section class="folio-box lower-box">
          <div class="section-head lower-head">
            <span>${lowerTitleText}</span>
            <span class="pill">${activeScope === "COMPANY" ? escapeHtml(reservation.companyName || "Kurumsal Hesap") : "Bağımsız Ekstra Hesabı"}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>İŞLEM / HİZMET AÇIKLAMASI</th>
                <th class="center">İŞLEM TARİHİ</th>
                <th class="right">TUTAR (TL)</th>
              </tr>
            </thead>
            <tbody>
              ${lowerRowsHtml}
            </tbody>
          </table>
          <div class="summary-wrap">
            <div class="summary-row"><span>Toplam Ekstra Harcama (POST):</span><strong class="mono indigo">+${escapeHtml(formatMoneyTL(extraPostsTotal))}</strong></div>
            <div class="summary-row"><span>Toplam Ek Ödeme (Tahsilat):</span><strong class="mono red">-${escapeHtml(formatMoneyTL(extraPaymentsTotal))}</strong></div>
            <div class="summary-row total-row"><span>KALAN EKSTRA BAKİYESİ:</span><strong class="mono">${escapeHtml(formatMoneyTL(extraBalance))}</strong></div>
          </div>
        </section>
      `
      : "";

    const bothSummaryHtml = `
      <div class="grand-total">
        <div class="summary-row"><span>KDV Hariç Net Matrah:</span><strong class="mono">${escapeHtml(formatMoneyTL(netMatrah))}</strong></div>
        <div class="summary-row"><span>KDV (%10):</span><strong class="mono">${escapeHtml(formatMoneyTL(vat10Pct))}</strong></div>
        ${accommTax2Pct > 0 ? `<div class="summary-row"><span>Konaklama Vergisi (%2):</span><strong class="mono">${escapeHtml(formatMoneyTL(accommTax2Pct))}</strong></div>` : ""}
        ${
          activeScope === "BOTH"
            ? `
          <div class="summary-row" style="border-top:1px solid #cbd5e1;margin-top:4px;padding-top:4px;"><span>GENEL TOPLAM (ÜST + ALT):</span><strong class="mono">${escapeHtml(formatMoneyTL(accommodationTotal + extraPostsTotal))}</strong></div>
          <div class="summary-row"><span>TOPLAM TAHSİLAT:</span><strong class="mono green">${escapeHtml(formatMoneyTL(roomPaidAmount + extraPaymentsTotal))}</strong></div>
          <div class="summary-row total-row"><span>GENEL KALAN BAKİYE:</span><strong class="mono">${escapeHtml(formatMoneyTL(Math.max(0, accommodationTotal + extraPostsTotal - (roomPaidAmount + extraPaymentsTotal))))}</strong></div>
        `
            : ""
        }
      </div>
    `;

    const html = `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8" />
        <title>${escapeHtml(docBadge)} - ${escapeHtml(roomHeadline)} (${escapeHtml(reservation.resCode)})</title>
        <style>
          @page { size: A4; margin: 12mm; }
          * { box-sizing: border-box; }
          body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; padding: 18px; color: #0f172a; background: #fff; font-size: 12px; }
          .toolbar { display: flex; gap: 10px; align-items: center; justify-content: space-between; background: #0f172a; color: #fff; padding: 10px 16px; border-radius: 8px; margin-bottom: 18px; }
          .toolbar-btns { display: flex; gap: 8px; }
          .btn { border: none; border-radius: 6px; padding: 8px 16px; font-weight: 800; font-size: 12px; cursor: pointer; }
          .btn-print { background: #0284c7; color: #fff; }
          .btn-close { background: #334155; color: #fff; }
          .top-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
          .hotel-name { font-size: 15px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; margin: 0; }
          .room-giant { font-size: 40px; font-weight: 900; font-family: Consolas, monospace; color: #0369a1; line-height: 1.05; margin: 6px 0 4px; letter-spacing: -0.02em; }
          .room-sub { font-size: 12px; color: #475569; font-weight: 700; }
          .doc-badge { display: inline-block; background: #0f172a; color: #fff; padding: 5px 12px; border-radius: 4px; font-family: Consolas, monospace; font-weight: 800; font-size: 12px; }
          .meta-right { text-align: right; }
          .meta-line { font-family: Consolas, monospace; font-size: 11px; color: #475569; margin-top: 5px; }
          .guest-box { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px; }
          .company-box { background: #fffbeb; border: 1px solid #fcd34d; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px; }
          .company-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; margin-top: 6px; }
          .field-label { font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase; }
          .field-val { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 2px; }
          .folio-box { border-radius: 8px; padding: 12px; margin-bottom: 16px; border: 1px solid #cbd5e1; }
          .upper-box { background: #f0fdf4; border-color: #86efac; }
          .lower-box { background: #eef2ff; border-color: #a5b4fc; }
          .section-head { display: flex; justify-content: space-between; align-items: center; font-weight: 900; font-size: 12px; padding-bottom: 8px; margin-bottom: 8px; border-bottom: 1px solid rgba(0,0,0,0.12); }
          .upper-head { color: #064e3b; }
          .lower-head { color: #1e1b4b; }
          .pill { font-family: Consolas, monospace; font-size: 10px; padding: 2px 8px; border-radius: 4px; background: rgba(255,255,255,0.85); border: 1px solid rgba(0,0,0,0.12); }
          table { width: 100%; border-collapse: collapse; background: #fff; }
          th, td { border-bottom: 1px solid #e2e8f0; padding: 7px 8px; text-align: left; font-size: 11.5px; }
          th { background: #f1f5f9; font-weight: 800; color: #0f172a; }
          .center { text-align: center; }
          .right { text-align: right; }
          .mono { font-family: Consolas, monospace; }
          .bold { font-weight: 700; }
          .muted { color: #64748b; }
          .green { color: #047857; }
          .red { color: #be123c; }
          .indigo { color: #312e81; }
          .highlight-green { background: #ecfdf5; }
          .highlight-indigo { background: #eef2ff; }
          .tag { display: inline-block; padding: 1px 5px; border-radius: 3px; font-size: 9px; font-weight: 800; margin-right: 5px; }
          .tag-green { background: #d1fae5; color: #065f46; }
          .tag-indigo { background: #e0e7ff; color: #3730a3; }
          .summary-wrap { margin-top: 10px; margin-left: auto; width: 310px; font-size: 11.5px; }
          .summary-row { display: flex; justify-content: space-between; padding: 3px 0; }
          .total-row { border-top: 1px solid #94a3b8; margin-top: 4px; padding-top: 6px; font-size: 13px; font-weight: 900; }
          .grand-total { border-top: 2px solid #0f172a; padding-top: 10px; margin-left: auto; width: 320px; }
          .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 30px; padding-top: 18px; border-top: 1px solid #cbd5e1; text-align: center; }
          .sig-line { margin-top: 38px; border-bottom: 1px dashed #64748b; width: 200px; margin-left: auto; margin-right: auto; }
          @media print { .no-print { display: none !important; } body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="toolbar no-print">
          <span><strong>${escapeHtml(docBadge)}</strong> · ${escapeHtml(roomHeadline)} · ${escapeHtml(reservation.resCode)}</span>
          <div class="toolbar-btns">
            <button class="btn btn-print" onclick="window.print()">YAZDIR / PDF OLARAK KAYDET</button>
            <button class="btn btn-close" onclick="window.close()">KAPAT</button>
          </div>
        </div>

        <div class="top-header">
          <div>
            <h1 class="hotel-name" style="display:inline-flex;align-items:center;gap:10px;"><span>DeCamondo Bosphorus Hotel PMS</span><img src="${window.location.origin}/decamondo-logo.png" alt="DeCamondo Logo" style="height:34px;width:auto;object-fit:contain;" /></h1>
            <div class="room-giant">${escapeHtml(roomHeadline)}</div>
            <div class="room-sub">${escapeHtml(categoryName)}</div>
          </div>
          <div class="meta-right">
            <span class="doc-badge">${escapeHtml(docBadge)}</span>
            <div class="meta-line"><strong>PNR:</strong> ${escapeHtml(reservation.resCode)}</div>
            <div class="meta-line">Düzenleme Tarihi: ${escapeHtml(issuedDate)}</div>
          </div>
        </div>

        ${
          activeHeaderMode === "PERSON_HEADER" && hasPersonHeader
            ? `<div class="company-box" style="background:#f0f9ff;border-color:#7dd3fc;margin-bottom:16px;">
                <div class="field-label" style="color:#0369a1;">GERÇEK KİŞİ / BİREYSEL FOLYO BAŞLIĞI</div>
                <div class="company-grid">
                  <div>
                    <div class="field-label">İSİM SOYİSİM</div>
                    <div class="field-val" style="font-size:13.5px;">${escapeHtml(personHeaderName || "—")}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">PASAPORT / ID NO</div>
                    <div class="field-val mono" style="font-size:12.5px;">${escapeHtml(personHeaderPassport || "—")}</div>
                  </div>
                  <div style="grid-column: 1 / -1;">
                    <div class="field-label">ADRES</div>
                    <div style="font-size:11.5px;font-weight:600;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderAddress || "—")}</div>
                  </div>
                  <div>
                    <div class="field-label">TELEFON NUMARASI</div>
                    <div class="mono" style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderPhone || "—")}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">E-MAİL ADRESİ</div>
                    <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderEmail || "—")}</div>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px;padding-top:10px;border-top:1px solid #bae6fd;">
                  <div>
                    <div class="field-label">KONAKLAYAN MİSAFİR / FOLYO</div>
                    <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(reservation.firstName)} ${escapeHtml(reservation.lastName)}${activeSplitTarget ? ` · ${escapeHtml(activeSplitTarget.splitLabel)}` : ""}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">ODA &amp; KONAKLAMA TARİHLERİ</div>
                    <div class="mono" style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(roomHeadline)} · ${escapeHtml(formatTrShortDate(reservation.checkIn))} → ${escapeHtml(formatTrShortDate(reservation.checkOut))} (${escapeHtml(stayDurationText)}${escapeHtml(accommTypeTag)})</div>
                  </div>
                </div>
              </div>`
            : activeHeaderMode === "COMPANY_HEADER" && hasCompanyHeader
            ? `<div class="company-box" style="margin-bottom:16px;">
                <div class="field-label" style="color:#92400e;">RESMİ ŞİRKET / CARİ FATURA BAŞLIĞI</div>
                <div class="company-grid">
                  <div>
                    <div class="field-label">ŞİRKET ADI</div>
                    <div class="field-val" style="font-size:13.5px;">${escapeHtml(companyHeaderName || "—")}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">VERGİ NUMARASI</div>
                    <div class="field-val mono" style="font-size:12.5px;">${escapeHtml(companyHeaderTax || "—")}</div>
                  </div>
                  <div style="grid-column: 1 / -1;">
                    <div class="field-label">ADRES</div>
                    <div style="font-size:11.5px;font-weight:600;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderAddress || "—")}</div>
                  </div>
                  <div>
                    <div class="field-label">TELEFON NUMARASI</div>
                    <div class="mono" style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderPhone || "—")}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">E-MAİL ADRESİ</div>
                    <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderEmail || "—")}</div>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px;padding-top:10px;border-top:1px solid #fde68a;">
                  <div>
                    <div class="field-label">KONAKLAYAN MİSAFİR / FOLYO</div>
                    <div style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(reservation.firstName)} ${escapeHtml(reservation.lastName)}${activeSplitTarget ? ` · ${escapeHtml(activeSplitTarget.splitLabel)}` : ""}</div>
                  </div>
                  <div style="text-align:right;">
                    <div class="field-label">ODA &amp; KONAKLAMA TARİHLERİ</div>
                    <div class="mono" style="font-size:11.5px;font-weight:700;color:#0f172a;margin-top:2px;">${escapeHtml(roomHeadline)} · ${escapeHtml(formatTrShortDate(reservation.checkIn))} → ${escapeHtml(formatTrShortDate(reservation.checkOut))} (${escapeHtml(stayDurationText)}${escapeHtml(accommTypeTag)})</div>
                  </div>
                </div>
              </div>`
            : `<div class="guest-box">
                <div>
                  <div class="field-label">MİSAFİR ADI SOYADI</div>
                  <div class="field-val">${escapeHtml(reservation.firstName)} ${escapeHtml(reservation.lastName)}${activeSplitTarget ? ` <span style="font-size:11px;color:#047857;">(${escapeHtml(activeSplitTarget.splitLabel)})</span>` : ""}</div>
                  <div class="field-label" style="margin-top:8px;">ODA NO &amp; TİPİ</div>
                  <div class="field-val" style="font-size:12px;">${escapeHtml(roomHeadline)} · ${escapeHtml(categoryName)}${escapeHtml(accommTypeTag)}</div>
                </div>
                <div style="text-align:right;">
                  <div class="field-label">KONAKLAMA TARİHLERİ</div>
                  <div class="field-val mono" style="font-size:12px;">${escapeHtml(formatTrShortDate(reservation.checkIn))} → ${escapeHtml(formatTrShortDate(reservation.checkOut))} (${escapeHtml(stayDurationText)})</div>
                  <div class="field-label" style="margin-top:8px;">DURUM</div>
                  <div class="field-val green" style="font-size:12px;">${escapeHtml(reservation.lifecycle)}</div>
                </div>
              </div>
              ${
                hasPersonHeader
                  ? `<div class="company-box" style="background:#f0f9ff;border-color:#7dd3fc;">
                      <div class="field-label" style="color:#0369a1;">GERÇEK KİŞİ / BİREYSEL FOLYO BİLGİLERİ</div>
                      <div class="company-grid">
                        <div>
                          <div class="field-label">İSİM SOYİSİM</div>
                          <div class="field-val" style="font-size:12.5px;">${escapeHtml(personHeaderName || "—")}</div>
                        </div>
                        <div style="text-align:right;">
                          <div class="field-label">PASAPORT / ID NO</div>
                          <div class="field-val mono" style="font-size:12px;">${escapeHtml(personHeaderPassport || "—")}</div>
                        </div>
                        <div style="grid-column: 1 / -1;">
                          <div class="field-label">ADRES</div>
                          <div style="font-size:11.5px;font-weight:600;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderAddress || "—")}</div>
                        </div>
                        <div>
                          <div class="field-label">TELEFON NUMARASI</div>
                          <div class="mono" style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderPhone || "—")}</div>
                        </div>
                        <div style="text-align:right;">
                          <div class="field-label">E-MAİL ADRESİ</div>
                          <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(personHeaderEmail || "—")}</div>
                        </div>
                      </div>
                    </div>`
                  : hasCompanyHeader
                    ? `<div class="company-box">
                        <div class="field-label" style="color:#92400e;">ŞİRKET / CARİ FATURA BİLGİLERİ</div>
                        <div class="company-grid">
                          <div>
                            <div class="field-label">ŞİRKET ADI</div>
                            <div class="field-val" style="font-size:12.5px;">${escapeHtml(companyHeaderName || "—")}</div>
                          </div>
                          <div style="text-align:right;">
                            <div class="field-label">VERGİ NUMARASI</div>
                            <div class="field-val mono" style="font-size:12px;">${escapeHtml(companyHeaderTax || "—")}</div>
                          </div>
                          <div style="grid-column: 1 / -1;">
                            <div class="field-label">ADRES</div>
                            <div style="font-size:11.5px;font-weight:600;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderAddress || "—")}</div>
                          </div>
                          <div>
                            <div class="field-label">TELEFON NUMARASI</div>
                            <div class="mono" style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderPhone || "—")}</div>
                          </div>
                          <div style="text-align:right;">
                            <div class="field-label">E-MAİL ADRESİ</div>
                            <div style="font-size:11.5px;font-weight:700;color:#1e293b;margin-top:2px;">${escapeHtml(companyHeaderEmail || "—")}</div>
                          </div>
                        </div>
                      </div>`
                    : ""
              }`
        }

        ${upperSectionHtml}
        ${lowerSectionHtml}
        ${bothSummaryHtml}

        <div class="signatures">
          <div>
            <strong>Ödeme / Tahsilat Onayı</strong><br />
            <span class="muted" style="font-size:10px;">Kasiyer / Ön Büro Yetkilisi</span>
            <div class="sig-line"></div>
          </div>
          <div>
            <strong>Misafir İmzası</strong><br />
            <span class="muted" style="font-size:10px;">Kabul ve Beyan Ederim</span>
            <div class="sig-line"></div>
          </div>
        </div>

        <script>
          window.addEventListener("load", function () {
            setTimeout(function () { window.print(); }, 250);
          });
        </script>
      </body>
      </html>
    `;

    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
    } else {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(html);
        doc.close();
        window.setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          window.setTimeout(() => {
            if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
          }, 30000);
        }, 300);
      } else {
        window.print();
      }
    }
  };

  const handleDownloadPdf = () => {
    setIsGeneratingPdf(true);
    try {
      const generated = generateFolioPdf({
        reservation,
        categories,
        systemToday,
        folioScope: activeScope,
        splitTarget: activeSplitTarget,
        headerMode: activeHeaderMode,
        defaultEurRate,
      });
      const link = document.createElement("a");
      link.href = generated.blobUrl;
      link.download = generated.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(generated.blobUrl), 5000);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const numericResSeed =
    reservation.resCode.replace(/\D/g, "").slice(-6).padStart(6, "0") || "001024";
  const isCorporateInvoice = Boolean(
    !isPersonResolved &&
      (eInvoiceTaxId.trim().length === 10 ||
        Boolean(resolvedCompanyFolio?.taxNumber) ||
        reservation.companyTaxNo ||
        activeScope === "COMPANY")
  );
  const eInvoiceNo = `DCM2026${numericResSeed}`;
  const eInvoiceEttn = buildDeterministicEttn(
    `${reservation.id}-${reservation.resCode}-${activeScope}`
  );
  const eInvoiceGrossTotal = Number(taxableBaseTotal.toFixed(2));
  const eInvoiceLines: Array<{
    id: string;
    description: string;
    quantity: string;
    netAmount: number;
    vatRate: number;
    vatAmount: number;
    accommTaxRate: number;
    accommTaxAmount: number;
    grossAmount: number;
  }> = [];

  if (showUpper && accommodationTotal > 0) {
    const netAccomm = Number((accommodationTotal / 1.12).toFixed(2));
    const kvAccomm = Number((netAccomm * 0.02).toFixed(2));
    const vatAccomm = Number((accommodationTotal - netAccomm - kvAccomm).toFixed(2));
    eInvoiceLines.push({
      id: "accomm-line",
      description: `Oda Konaklama Hizmeti — Oda ${reservation.roomNumber || "Atanmadı"} (${categoryName}) · ${formatTrShortDate(reservation.checkIn)}–${formatTrShortDate(reservation.checkOut)}`,
      quantity: formatStayNightsLabel(reservation.nights, reservation.accommodationType),
      netAmount: netAccomm,
      vatRate: 10,
      vatAmount: vatAccomm,
      accommTaxRate: 2,
      accommTaxAmount: kvAccomm,
      grossAmount: accommodationTotal,
    });
  }

  if (showLower && extraPosts.length > 0) {
    extraPosts.forEach((item) => {
      const gross = Number(item.amount) || 0;
      const net = Number((gross / 1.1).toFixed(2));
      const vat = Number((gross - net).toFixed(2));
      eInvoiceLines.push({
        id: item.id,
        description: `${item.serviceNote} (${item.postedAt})`,
        quantity: "1 Adet",
        netAmount: net,
        vatRate: 10,
        vatAmount: vat,
        accommTaxRate: 0,
        accommTaxAmount: 0,
        grossAmount: gross,
      });
    });
  }

  const eInvoiceTotalPaid = Number(
    ((showUpper ? roomPaidAmount : 0) + (showLower ? extraPaymentsTotal : 0)).toFixed(2)
  );
  const eInvoiceBalanceDue = Math.max(
    0,
    Number((eInvoiceGrossTotal - eInvoiceTotalPaid).toFixed(2))
  );

  const handleSendEInvoiceEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = eInvoiceEmail.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setEInvoiceError("Lütfen geçerli bir misafir e-posta adresi girin.");
      return;
    }
    if (eInvoiceGrossTotal <= 0) {
      setEInvoiceError("Fatura kesilebilecek tutar (0,00 TL) bulunmuyor.");
      return;
    }
    setEInvoiceError(null);
    setEInvoiceSending(true);
    window.setTimeout(() => {
      const nowTime = new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      });
      setEInvoiceSending(false);
      setEInvoiceSentRecord({
        email: targetEmail,
        invoiceNo: eInvoiceNo,
        ettn: eInvoiceEttn,
        sentAt: `${issuedDate} ${nowTime}`,
      });
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-300 w-[92vw] max-w-4xl max-h-[90vh] flex flex-col overflow-hidden print:max-h-none print:shadow-none print:border-none print:w-full print:rounded-none">
        {/* Modal Header (No Print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-900 text-white shrink-0 no-print">
          <div className="flex items-center gap-2 min-w-0">
            {viewMode === "EFATURA" ? (
              <FileText className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Receipt className="w-4 h-4 text-sky-400 shrink-0" />
            )}
            <h2 className="font-extrabold text-sm tracking-wide truncate">
              {viewMode === "EFATURA"
                ? `E-FATURA / E-ARŞİV ÖNİZLEME — ${eInvoiceNo}`
                : modalTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded bg-slate-800 p-0.5 border border-slate-700 text-[10px] font-bold">
              {(
                [
                  { id: "BOTH", label: "TÜMÜ" },
                  { id: "UPPER", label: "ÜST" },
                  { id: "LOWER", label: "MİSAFİR ALT" },
                  { id: "COMPANY", label: "ŞİRKET / ACENTA" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveScope(tab.id);
                    if (
                      tab.id === "BOTH" ||
                      tab.id === "COMPANY" ||
                      (activeSplitTarget &&
                        ((tab.id === "UPPER" && activeSplitTarget.area !== "UPPER") ||
                          (tab.id === "LOWER" && activeSplitTarget.area !== "LOWER")))
                    ) {
                      setActiveSplitTarget(null);
                    }
                  }}
                  className={`px-2 py-1 rounded transition cursor-pointer whitespace-nowrap ${
                    activeScope === tab.id
                      ? "bg-sky-600 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {activeSplitTarget && (
              <button
                type="button"
                onClick={() => setActiveSplitTarget(null)}
                title="Kişi filtresini kaldırıp tüm oda folyosunu göster"
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
              >
                <span>Kişi: {activeSplitTarget.splitLabel}</span>
                <X className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === "FOLIO" ? "EFATURA" : "FOLIO"))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-extrabold cursor-pointer transition shadow-xs whitespace-nowrap ${
                viewMode === "EFATURA"
                  ? "bg-slate-700 hover:bg-slate-600 text-white border border-slate-500"
                  : "bg-amber-500 hover:bg-amber-600 text-slate-950"
              }`}
            >
              {viewMode === "EFATURA" ? (
                <>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>FOLYO ÖZETİ</span>
                </>
              ) : (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>E-FATURA OLUŞTUR</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isGeneratingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer transition shadow-xs whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isGeneratingPdf ? "HAZIRLANIYOR..." : "PDF İNDİR"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Folyo Raporunu Kapat"
              aria-label="Kapat"
              className="text-slate-300 hover:text-white hover:bg-white/15 rounded-lg cursor-pointer p-1.5 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: E-Fatura View OR Folio Receipt View */}
        {viewMode === "EFATURA" ? (
          <div className="p-6 sm:p-8 flex flex-col gap-5 text-xs overflow-y-auto print:overflow-visible print:p-4 text-slate-900 bg-white">
            {/* E-Posta Gönderim & Fatura Bilgi Kontrol Çubuğu (Yazdırılmaz) */}
            <form
              onSubmit={handleSendEInvoiceEmail}
              className="no-print bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <Mail className="w-4 h-4 text-sky-700" />
                  <span>E-Fatura Alıcı Bilgileri ve E-Posta Gönderimi</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  Fatura No: {eInvoiceNo}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Alıcı Ünvan / Ad Soyad
                  </span>
                  <input
                    type="text"
                    value={eInvoiceRecipientName}
                    onChange={(e) => setEInvoiceRecipientName(e.target.value)}
                    placeholder="Misafir veya Firma Ünvanı"
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    TCKN / VKN
                  </span>
                  <input
                    type="text"
                    value={eInvoiceTaxId}
                    onChange={(e) => setEInvoiceTaxId(e.target.value)}
                    placeholder="11111111111 (Nihai Tüketici)"
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Misafir E-Posta Adresi
                  </span>
                  <input
                    type="email"
                    value={eInvoiceEmail}
                    onChange={(e) => {
                      setEInvoiceEmail(e.target.value);
                      if (eInvoiceError) setEInvoiceError(null);
                    }}
                    placeholder="misafir@ornek.com"
                    className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </label>
              </div>

              {eInvoiceError && (
                <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
                  {eInvoiceError}
                </div>
              )}

              {eInvoiceSentRecord && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-300 rounded px-3.5 py-2.5 text-emerald-950">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-semibold">
                      E-Fatura ({eInvoiceSentRecord.invoiceNo}) başarıyla{" "}
                      <span className="font-mono font-bold">{eInvoiceSentRecord.email}</span>{" "}
                      adresine gönderildi · {eInvoiceSentRecord.sentAt}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-800">
                    ETTN: {eInvoiceSentRecord.ettn}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={eInvoiceSending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {eInvoiceSending
                      ? "E-Fatura Gönderiliyor..."
                      : eInvoiceSentRecord
                        ? "E-Posta ile Tekrar Gönder"
                        : "E-Fatura'yı Misafir E-Postasına Gönder"}
                  </span>
                </button>
              </div>
            </form>

            {/* Resmi E-Fatura / E-Arşiv Belge Alanı */}
            <div className="border border-slate-300 rounded-md p-6 flex flex-col gap-5 bg-white">
              {/* Üst Antet: Satıcı & Fatura Künyesi */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div className="flex flex-col gap-1 max-w-sm">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-slate-900 shrink-0" />
                    <h1 className="text-sm font-black tracking-wide uppercase text-slate-900">
                      DECAMONDO BOSPHORUS HOTEL İŞLETMELERİ A.Ş.
                    </h1>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Kemankeş Karamustafapaşa Mah. Bankalar Cad. No: 42 Beyoğlu / İstanbul
                  </p>
                  <div className="text-[11px] text-slate-700 font-mono tabular-nums">
                    Beyoğlu V.D. · VKN: 2740819350 · MERSİS: 0274081935000018
                  </div>
                  <div className="text-[11px] text-slate-600">
                    muhasebe@decamondobosphorus.com · +90 (212) 555 01 40
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                  <div className="border-2 border-slate-900 px-3 py-1 text-xs font-black tracking-wider uppercase text-slate-900">
                    {isCorporateInvoice ? "E-FATURA" : "E-ARŞİV FATURA"}
                  </div>
                  <table className="text-[11px] border border-slate-300 font-mono tabular-nums">
                    <tbody>
                      <tr className="border-b border-slate-200">
                        <td className="px-2 py-1 bg-slate-50 font-semibold text-slate-600">
                          Özelleştirme No
                        </td>
                        <td className="px-2 py-1 text-right font-bold text-slate-900">
                          TR1.2
                        </td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="px-2 py-1 bg-slate-50 font-semibold text-slate-600">
                          Senaryo / Tip
                        </td>
                        <td className="px-2 py-1 text-right font-bold text-slate-900">
                          {isCorporateInvoice ? "TEMELFATURA" : "EARSIVFATURA"} / SATIŞ
                        </td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="px-2 py-1 bg-slate-50 font-semibold text-slate-600">
                          Fatura No
                        </td>
                        <td className="px-2 py-1 text-right font-bold text-slate-900">
                          {eInvoiceNo}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 bg-slate-50 font-semibold text-slate-600">
                          Düzenleme Tarihi
                        </td>
                        <td className="px-2 py-1 text-right font-bold text-slate-900">
                          {issuedDate}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SAYIN (Alıcı Bilgileri) & ETTN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-slate-200 rounded p-4 bg-slate-50/70">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    SAYIN (ALICI BİLGİLERİ)
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {eInvoiceRecipientName.trim() ||
                      `${reservation.firstName} ${reservation.lastName}`}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-700">
                    VKN / TCKN: {eInvoiceTaxId.trim() || "11111111111 (Nihai Tüketici)"}
                  </span>
                  {(personHeaderAddress || companyHeaderAddress) && (
                    <span className="text-[11px] text-slate-600">
                      Adres: {personHeaderAddress || companyHeaderAddress}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-600">
                    E-Posta: {eInvoiceEmail.trim() || "Belirtilmedi"}
                    {personHeaderPhone || companyHeaderPhone || reservation.phone
                      ? ` · Tel: ${personHeaderPhone || companyHeaderPhone || reservation.phone}`
                      : ""}
                  </span>
                </div>

                <div className="flex flex-col sm:items-end justify-between gap-1.5">
                  <div className="sm:text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                      KONAKLAMA REFERANSI
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-900">
                      PNR: {reservation.resCode} · Oda {reservation.roomNumber || "Atanmadı"}
                    </span>
                    <span className="block text-[11px] font-mono text-slate-600">
                      {formatTrShortDate(reservation.checkIn)} →{" "}
                      {formatTrShortDate(reservation.checkOut)} ({formatStayNightsLabel(reservation.nights, reservation.accommodationType)})
                    </span>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      ETTN (Evrensel Tekil Tanımlama Numarası)
                    </span>
                    <span className="text-[10px] font-mono text-slate-700 break-all">
                      {eInvoiceEttn}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mal / Hizmet Kalemleri Tablosu */}
              <div className="overflow-x-auto border border-slate-200 rounded">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 border-b border-slate-300 font-bold">
                      <th className="py-2 px-2.5 w-10">Sıra</th>
                      <th className="py-2 px-2.5">Mal / Hizmet Açıklaması</th>
                      <th className="py-2 px-2.5 text-center">Miktar</th>
                      <th className="py-2 px-2.5 text-right">Net Tutar</th>
                      <th className="py-2 px-2.5 text-right">KDV (%10)</th>
                      <th className="py-2 px-2.5 text-right">Konaklama V.</th>
                      <th className="py-2 px-2.5 text-right">Toplam (TL)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                    {eInvoiceLines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-6 px-3 text-center text-slate-500 italic"
                        >
                          Seçili folyo kapsamında faturalandırılacak kalem bulunmuyor.
                        </td>
                      </tr>
                    ) : (
                      eInvoiceLines.map((line, index) => (
                        <tr key={line.id}>
                          <td className="py-2 px-2.5 font-mono tabular-nums text-slate-500">
                            {index + 1}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-900">
                            {line.description}
                          </td>
                          <td className="py-2 px-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                            {line.quantity}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMoneyTL(line.netAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatMoneyTL(line.vatAmount)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {line.accommTaxAmount > 0
                              ? formatMoneyTL(line.accommTaxAmount)
                              : "—"}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                            {formatMoneyTL(line.grossAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Alt Toplamlar & QR Doğrulama */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 pt-2">
                <div className="flex items-start gap-3 border border-slate-200 rounded p-3 bg-slate-50/70 max-w-sm">
                  <QrCode className="w-14 h-14 text-slate-800 shrink-0" />
                  <div className="flex flex-col gap-1 text-[10px] text-slate-600">
                    <span className="font-bold text-slate-900">
                      GİB E-Fatura / E-Arşiv Bilgisi
                    </span>
                    <span>
                      Bu belge 509 Sıra No.lu Vergi Usul Kanunu Genel Tebliği
                      uyarınca elektronik ortamda düzenlenmiştir.
                    </span>
                    <span className="font-semibold text-slate-800">
                      Yalnız: {amountToTurkishWords(eInvoiceGrossTotal)}
                    </span>
                  </div>
                </div>

                <div className="w-full sm:w-80 border border-slate-300 rounded overflow-hidden font-mono tabular-nums text-xs">
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200 bg-white">
                    <span className="text-slate-600">Mal Hizmet Toplamı (Net):</span>
                    <span className="font-bold text-slate-900">
                      {formatMoneyTL(netMatrah)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200 bg-white">
                    <span className="text-slate-600">Hesaplanan KDV (%10):</span>
                    <span className="font-bold text-slate-900">
                      {formatMoneyTL(vat10Pct)}
                    </span>
                  </div>
                  {accommTax2Pct > 0 && (
                    <div className="flex justify-between px-3 py-1.5 border-b border-slate-200 bg-white">
                      <span className="text-slate-600">Konaklama Vergisi (%2):</span>
                      <span className="font-bold text-slate-900">
                        {formatMoneyTL(accommTax2Pct)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between px-3 py-2 border-b border-slate-200 bg-slate-900 text-white font-bold text-sm">
                    <span>Ödenecek Tutar:</span>
                    <span>{formatMoneyTL(eInvoiceGrossTotal)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5 bg-slate-50 text-[11px] text-slate-700">
                    <span>Tahsil Edilen / Kalan Bakiye:</span>
                    <span className="font-bold">
                      {formatMoneyTL(eInvoiceTotalPaid)} / {formatMoneyTL(eInvoiceBalanceDue)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
        <div className="p-8 flex flex-col gap-6 text-xs overflow-y-auto print:overflow-visible print:p-6 text-slate-900 bg-white">
          {/* Hotel & Large Room Number Header */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-slate-900">
                <Building2 className="w-5 h-5 text-sky-700" />
                <h1 className="text-base font-black tracking-wider flex items-center gap-2"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-7 w-auto object-contain" /></h1>
              </div>
              <div className="text-3xl sm:text-4xl font-black font-mono text-sky-700 tracking-tight leading-none mt-1">
                {roomHeadline}
              </div>
              <p className="text-xs text-slate-600 font-bold mt-0.5">
                {categoryName}
              </p>
            </div>
            <div className="text-right flex flex-col items-end shrink-0">
              <span className="px-3 py-1 rounded bg-slate-900 text-white font-mono font-extrabold text-xs tracking-wide">
                {docBadge}
              </span>
              <span className="font-mono text-xs font-bold text-slate-700 mt-2">
                PNR: {reservation.resCode}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Düzenleme Tarihi: {issuedDate}
              </span>
            </div>
          </div>

          {/* Guest & Stay Details OR Resmi Şirket / Gerçek Kişi Folyosu Başlığı */}
          {activeHeaderMode === "PERSON_HEADER" && hasPersonHeader ? (
            <div className="bg-sky-50/90 p-5 rounded-lg border-2 border-sky-300 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-sky-200 pb-2">
                <div className="flex items-center gap-2 text-xs font-black text-sky-950 uppercase tracking-wider">
                  <UserIcon className="w-4 h-4 text-sky-700" />
                  <span>GERÇEK KİŞİ / BİREYSEL FOLYO BAŞLIĞI</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-200/80 text-sky-950">
                  {docBadge}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    İSİM SOYİSİM
                  </span>
                  <span className="text-sm font-black text-slate-900">
                    {personHeaderName || "—"}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    PASAPORT / ID NO
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {personHeaderPassport || "—"}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    ADRES
                  </span>
                  <span className="font-semibold text-slate-800">
                    {personHeaderAddress || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    TELEFON NUMARASI
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {personHeaderPhone || "—"}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    E-MAİL ADRESİ
                  </span>
                  <span className="font-semibold text-slate-800">
                    {personHeaderEmail || "—"}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-sky-200 text-[11px]">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    KONAKLAYAN MİSAFİR / FOLYO
                  </span>
                  <span className="font-bold text-slate-900">
                    {reservation.firstName} {reservation.lastName}
                    {activeSplitTarget ? ` · ${activeSplitTarget.splitLabel}` : ""}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    ODA &amp; KONAKLAMA TARİHLERİ
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    Oda {reservation.roomNumber || "Atanmadı"} ·{" "}
                    {formatTrShortDate(reservation.checkIn)} →{" "}
                    {formatTrShortDate(reservation.checkOut)} ({formatStayNightsLabel(reservation.nights, reservation.accommodationType)})
                  </span>
                </div>
              </div>
            </div>
          ) : activeHeaderMode === "COMPANY_HEADER" && hasCompanyHeader ? (
            <div className="bg-amber-50/90 p-5 rounded-lg border-2 border-amber-300 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-950 uppercase tracking-wider">
                  <Building2 className="w-4 h-4 text-amber-700" />
                  <span>RESMİ ŞİRKET / CARİ FATURA BAŞLIĞI</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-200/80 text-amber-950">
                  {docBadge}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    ŞİRKET ADI
                  </span>
                  <span className="text-sm font-black text-slate-900">
                    {companyHeaderName || "—"}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    VERGİ NUMARASI
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {companyHeaderTax || "—"}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    ADRES
                  </span>
                  <span className="font-semibold text-slate-800">
                    {companyHeaderAddress || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    TELEFON NUMARASI
                  </span>
                  <span className="font-mono font-semibold text-slate-800">
                    {companyHeaderPhone || "—"}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    E-MAİL ADRESİ
                  </span>
                  <span className="font-semibold text-slate-800">
                    {companyHeaderEmail || "—"}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5 border-t border-amber-200 text-[11px]">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    KONAKLAYAN MİSAFİR / FOLYO
                  </span>
                  <span className="font-bold text-slate-900">
                    {reservation.firstName} {reservation.lastName}
                    {activeSplitTarget ? ` · ${activeSplitTarget.splitLabel}` : ""}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                    ODA &amp; KONAKLAMA TARİHLERİ
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    Oda {reservation.roomNumber || "Atanmadı"} ·{" "}
                    {formatTrShortDate(reservation.checkIn)} →{" "}
                    {formatTrShortDate(reservation.checkOut)} ({formatStayNightsLabel(reservation.nights, reservation.accommodationType)})
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-md border border-slate-200">
                <div className="flex flex-col gap-1.5">
                  <div>
                    <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide block">
                      MİSAFİR ADI SOYADI
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {reservation.firstName} {reservation.lastName}
                      {activeSplitTarget && (
                        <span className="ml-2 inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono text-[10px] font-extrabold align-middle">
                          {activeSplitTarget.splitLabel}
                        </span>
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide block">
                      ODA NO &amp; TİPİ
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      Oda {reservation.roomNumber || "Atanmadı"} · {categoryName}
                      {normalizeAccommodationType(reservation.accommodationType) !== "NORMAL" && (
                        <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[10px] font-extrabold">
                          {getAccommodationTypeLabel(reservation.accommodationType)}
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 text-right">
                  <div>
                    <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide block">
                      KONAKLAMA TARİHLERİ
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-800">
                      {formatTrShortDate(reservation.checkIn)} → {formatTrShortDate(reservation.checkOut)} ({formatStayNightsLabel(reservation.nights, reservation.accommodationType)})
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide block">
                      DURUM
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{reservation.lifecycle}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* GERÇEK KİŞİ / FOLYO SAHİBİ BİLGİLERİ */}
              {hasPersonHeader && (
                <div className="bg-sky-50/80 p-4 rounded-md border border-sky-300 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-black text-sky-900 uppercase tracking-wider border-b border-sky-200 pb-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-sky-700" />
                    <span>GERÇEK KİŞİ / BİREYSEL FOLYO BİLGİLERİ</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        İSİM SOYİSİM
                      </span>
                      <span className="font-black text-slate-900">
                        {personHeaderName || "—"}
                      </span>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        PASAPORT / ID NO
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {personHeaderPassport || "—"}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        ADRES
                      </span>
                      <span className="font-semibold text-slate-800">
                        {personHeaderAddress || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        TELEFON NUMARASI
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {personHeaderPhone || "—"}
                      </span>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        E-MAİL ADRESİ
                      </span>
                      <span className="font-semibold text-slate-800">
                        {personHeaderEmail || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ŞİRKET / CARİ FATURA BİLGİLERİ */}
              {hasCompanyHeader && (
                <div className="bg-amber-50/80 p-4 rounded-md border border-amber-300 flex flex-col gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-black text-amber-900 uppercase tracking-wider border-b border-amber-200 pb-1.5">
                    <Building2 className="w-3.5 h-3.5 text-amber-700" />
                    <span>ŞİRKET / CARİ FATURA BİLGİLERİ</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        ŞİRKET ADI
                      </span>
                      <span className="font-black text-slate-900">
                        {companyHeaderName || "—"}
                      </span>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        VERGİ NUMARASI
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {companyHeaderTax || "—"}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        ADRES
                      </span>
                      <span className="font-semibold text-slate-800">
                        {companyHeaderAddress || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        TELEFON NUMARASI
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {companyHeaderPhone || "—"}
                      </span>
                    </div>
                    <div className="sm:text-right">
                      <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
                        E-MAİL ADRESİ
                      </span>
                      <span className="font-semibold text-slate-800">
                        {companyHeaderEmail || "—"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* ================================================================ */}
          {/* ÜST FOLYO (KONAKLAMA POSTLARI VE KONAKLAMA ÖDEMELERİ)             */}
          {/* ================================================================ */}
          {showUpper && (
            <div className="flex flex-col gap-2.5 bg-emerald-50/40 p-4 rounded-lg border border-emerald-300">
              <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                <div className="flex items-center gap-2 font-black text-emerald-950 uppercase tracking-wider text-xs">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span>ÜST FOLYO — KONAKLAMA POSTLARI VE KONAKLAMA ÖDEMELERİ</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                  Üst Folyo (Kur: {eurRate.toFixed(4)} TL)
                </span>
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-emerald-100/60 text-emerald-950 border-b border-emerald-200 font-extrabold">
                    <th className="p-2">AÇIKLAMA</th>
                    <th className="p-2 text-center">TARİH</th>
                    <th className="p-2 text-right">TUTAR (TL)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100 font-medium text-slate-800">
                  {useDailyBreakdown ? (
                    postedDailyEntries.map(([dateISO, rateVal], idx) => {
                      const eurVal = Number(rateVal) || 0;
                      const tlVal = Math.round(eurVal * eurRate);
                      const entryLabel = getDailyRateEntryOrderLabel(
                        dateISO,
                        idx,
                        isDayUseAccommodation(reservation.accommodationType)
                      );
                      const displayDateISO = extractDailyRateDateISO(dateISO);
                      return (
                        <tr key={dateISO}>
                          <td className="p-2 font-bold text-slate-900">
                            {entryLabel} Postu ({eurVal.toLocaleString("tr-TR")} € × {eurRate.toFixed(4)})
                          </td>
                          <td className="p-2 text-center font-mono text-slate-600">
                            {formatTrShortDate(displayDateISO)}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-slate-900">
                            +{tlVal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td className="p-2 font-bold text-slate-900">
                        Oda Konaklama Bedeli ({formatStayNightsLabel(reservation.nights, reservation.accommodationType)} · Günlük Oda Fiyatları)
                      </td>
                      <td className="p-2 text-center font-mono text-slate-600">
                        {formatTrShortDate(reservation.checkIn)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-900">
                        +{accommodationTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                      </td>
                    </tr>
                  )}

                  {matchedCheckInPayment && (
                    <tr className="bg-emerald-100/40">
                      <td className="p-2 font-bold text-emerald-950">
                        Konaklama Ödemesi — Check-In / Ön Ödeme ({matchedCheckInPayment.currency}{" "}
                        {matchedCheckInPayment.amount.toFixed(2)} · Kur:{" "}
                        {matchedCheckInPayment.lockedRate.toFixed(4)})
                      </td>
                      <td className="p-2 text-center font-mono text-emerald-800">
                        {formatTrShortDate(matchedCheckInPayment.lockedDate)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-700">
                        -{matchedCheckInPayment.tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                      </td>
                    </tr>
                  )}

                  {matchedUpperPayments.map((upay) => (
                    <tr key={upay.id} className="bg-emerald-100/40">
                      <td className="p-2 font-bold text-emerald-950">
                        Konaklama Ödemesi — Ön Ödeme / Tahsilat ({upay.currency}{" "}
                        {upay.amount.toFixed(2)} · Kur: {upay.lockedRate.toFixed(4)})
                      </td>
                      <td className="p-2 text-center font-mono text-emerald-800">
                        {upay.savedAt || formatTrShortDate(upay.lockedDate)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-700">
                        -{upay.tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                      </td>
                    </tr>
                  ))}

                  {otherRoomPaidTl > 0 && (
                    <tr className="bg-emerald-100/40">
                      <td className="p-2 font-bold text-emerald-950">
                        Konaklama Ödemesi — Ön Ödeme / Tahsilat
                      </td>
                      <td className="p-2 text-center font-mono text-emerald-800">
                        {formatTrShortDate(reservation.checkIn)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-700">
                        -{otherRoomPaidTl.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                      </td>
                    </tr>
                  )}

                  {useDailyBreakdown &&
                    postedDailyEntries.length === 0 &&
                    !matchedCheckInPayment &&
                    matchedUpperPayments.length === 0 &&
                    otherRoomPaidTl <= 0 && (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-slate-500 italic">
                          Bu kişi folyosunda henüz konaklama veya ödeme kalemi bulunmuyor.
                        </td>
                      </tr>
                    )}
                </tbody>
              </table>

              <div className="flex flex-col items-end gap-1 border-t border-emerald-200 pt-2 font-mono text-xs">
                <div className="flex justify-between w-72">
                  <span className="font-bold text-slate-700">Konaklama Postları Toplamı:</span>
                  <span className="font-extrabold text-slate-900">
                    +{accommodationTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-72">
                  <span className="font-bold text-slate-700">Konaklama Ödemeleri Toplamı:</span>
                  <span className="font-extrabold text-emerald-700">
                    -{roomPaidAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-72 border-t border-emerald-300 pt-1 font-bold text-sm">
                  <span className="text-emerald-950">KALAN ODA BAKİYESİ:</span>
                  <span className="text-emerald-900">
                    {roomBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* ALT FOLYO / ŞİRKET FOLYOSU (POSTLAR VE ÖDEMELER)                 */}
          {/* ================================================================ */}
          {showLower && (
            <div className="flex flex-col gap-2.5 bg-indigo-50/40 p-4 rounded-lg border border-indigo-300">
              <div className="flex items-center justify-between border-b border-indigo-200 pb-2">
                <div className="flex items-center gap-2 font-black text-indigo-950 uppercase tracking-wider text-xs">
                  <Receipt className="w-4 h-4 text-indigo-700" />
                  <span>
                    {activeScope === "COMPANY"
                      ? "ŞİRKET / ACENTA FOLYOSU — KURUMSAL HARCAMALAR VE ÖDEMELER"
                      : "ALT FOLYO — KONAKLAMA HARİCİ POSTLAR VE ÖDEMELER"}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold">
                  {activeScope === "COMPANY"
                    ? reservation.companyName || "Kurumsal Folyo"
                    : "Bağımsız Ekstra Hesabı"}
                </span>
              </div>

              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-indigo-100/60 text-indigo-950 border-b border-indigo-200 font-extrabold">
                    <th className="p-2">İŞLEM / HİZMET AÇIKLAMASI</th>
                    <th className="p-2 text-center">İŞLEM TARİHİ</th>
                    <th className="p-2 text-right">TUTAR (TL)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-100 font-medium text-slate-800">
                  {scopedCharges.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-3 text-center text-slate-500 italic">
                        Bu folyoda henüz işlenmiş hizmet veya ek ödeme bulunmuyor.
                      </td>
                    </tr>
                  ) : (
                    scopedCharges.map((item) => (
                      <tr
                        key={item.id}
                        className={
                          item.voided
                            ? "bg-rose-50/40 opacity-60 line-through"
                            : item.isPayment
                              ? "bg-indigo-100/40"
                              : ""
                        }
                      >
                        <td className="p-2 font-semibold text-slate-800">
                          <span
                            className={`inline-block mr-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                              item.voided
                                ? "bg-rose-100 text-rose-800"
                                : item.isPayment
                                  ? "bg-emerald-100 text-emerald-800"
                                  : item.folioBucket === "COMPANY"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-indigo-100 text-indigo-800"
                            }`}
                          >
                            {item.voided
                              ? "VOID"
                              : item.isPayment
                                ? "ÖDEME"
                                : item.folioBucket === "COMPANY"
                                  ? "ŞİRKET"
                                  : "POST"}
                          </span>
                          {item.serviceNote}{" "}
                          <span className="text-[10px] text-slate-500">({item.postedBy})</span>
                          {item.voided && item.voidReason && (
                            <span className="block text-[10px] text-rose-700 no-underline">
                              İptal Nedeni: {item.voidReason}
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono text-slate-600">
                          {item.postedAt}
                        </td>
                        <td
                          className={`p-2 text-right font-mono font-bold ${
                            item.isPayment ? "text-rose-700" : "text-indigo-900"
                          }`}
                        >
                          {item.isPayment ? "" : "+"}
                          {getReportExtraAmount(item).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="flex flex-col items-end gap-1 border-t border-indigo-200 pt-2 font-mono text-xs">
                <div className="flex justify-between w-72">
                  <span className="font-bold text-slate-700">Toplam Ekstra Harcama (POST):</span>
                  <span className="font-extrabold text-indigo-900">
                    +{extraPostsTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-72">
                  <span className="font-bold text-slate-700">Toplam Ek Ödeme (Tahsilat):</span>
                  <span className="font-extrabold text-rose-700">
                    -{extraPaymentsTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-72 border-t border-indigo-300 pt-1 font-bold text-sm">
                  <span className="text-indigo-950">KALAN EKSTRA BAKİYESİ:</span>
                  <span className="text-indigo-900">
                    {extraBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Vergi Özeti & Genel Toplamlar */}
          <div className="flex flex-col items-end gap-1.5 border-t-2 border-slate-900 pt-4 font-mono text-xs">
            <div className="flex justify-between w-80 text-slate-600">
              <span>KDV Hariç Net Matrah:</span>
              <span className="font-bold text-slate-900">{formatMoneyTL(netMatrah)}</span>
            </div>
            <div className="flex justify-between w-80 text-slate-600">
              <span>KDV (%10):</span>
              <span className="font-bold text-slate-900">{formatMoneyTL(vat10Pct)}</span>
            </div>
            {accommTax2Pct > 0 && (
              <div className="flex justify-between w-80 text-slate-600">
                <span>Konaklama Vergisi (%2):</span>
                <span className="font-bold text-slate-900">{formatMoneyTL(accommTax2Pct)}</span>
              </div>
            )}
            {activeScope === "BOTH" && (
              <>
                <div className="flex justify-between w-80 border-t border-slate-200 pt-1.5 mt-1">
                  <span className="font-black text-slate-800">GENEL TOPLAM (ÜST + ALT):</span>
                  <span className="font-black text-slate-900">
                    {(accommodationTotal + extraPostsTotal).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-80">
                  <span className="font-black text-slate-800">TOPLAM TAHSİLAT:</span>
                  <span className="font-black text-emerald-700">
                    {(roomPaidAmount + extraPaymentsTotal).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                  </span>
                </div>
                <div className="flex justify-between w-80 border-t border-slate-300 pt-1.5 text-sm">
                  <span className="font-black text-slate-900">GENEL KALAN BAKİYE:</span>
                  <span className="font-black text-slate-900">
                    {Math.max(
                      0,
                      accommodationTotal + extraPostsTotal - (roomPaidAmount + extraPaymentsTotal)
                    ).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}{" "}
                    TL
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Footer Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-10 border-t border-slate-200 text-center mt-4">
            <div className="flex flex-col items-center gap-1">
              <span className="font-bold text-slate-700">Ödeme / Tahsilat Onayı</span>
              <span className="text-[10px] text-slate-500">Kasiyer / Ön Büro Yetkilisi</span>
              <div className="h-12 border-b border-dashed border-slate-400 w-48 mt-4"></div>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="font-bold text-slate-700">Misafir İmzası</span>
              <span className="text-[10px] text-slate-500">Kabul ve Beyan Ederim</span>
              <div className="h-12 border-b border-dashed border-slate-400 w-48 mt-4"></div>
            </div>
          </div>
        </div>
        )}

        {/* Modal Alt Aksiyon Barı: YAZDIR ve KAPAT */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-slate-100 border-t border-slate-200 shrink-0 no-print">
          <div className="text-xs font-mono font-bold text-slate-600 flex items-center gap-2">
            <span>{docBadge}</span>
            <span>·</span>
            <span>{roomHeadline}</span>
            <span>·</span>
            <span>{reservation.resCode}</span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={() =>
                viewMode === "EFATURA" ? window.print() : handleOpenPrintableReport()
              }
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs tracking-wide uppercase cursor-pointer shadow-xs transition"
            >
              <Printer className="w-4 h-4" />
              <span>YAZDIR</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs tracking-wide uppercase cursor-pointer shadow-xs transition"
            >
              KAPAT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
