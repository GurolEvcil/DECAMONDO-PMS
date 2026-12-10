import { serverTimestamp } from "firebase/firestore";
import { isDayUseAccommodation, normalizeAccommodationType } from "../types/pms";
import { addDaysISO, type UserRole, type RoomCategory, type HotelRoom, type RackDisplayStatus, type PaymentStatus, type RoomRequests, type Reservation } from "../App";

export const USER_ROLES: Record<
  UserRole,
  { label: string; shortLabel: string; canLockRoom: boolean }
> = {
  MANAGER: {
    label: "Otel Müdürü (Tam Yetki)",
    shortLabel: "Otel Müdürü",
    canLockRoom: true,
  },
  RECEPTION: {
    label: "Resepsiyon Personeli",
    shortLabel: "Resepsiyon",
    canLockRoom: false,
  },
  NIGHT_AUDITOR: {
    label: "Gece Müdürü (Night Auditor)",
    shortLabel: "Night Auditor",
    canLockRoom: false,
  },
  HOUSEKEEPING: {
    label: "Housekeeping Departmanı",
    shortLabel: "Housekeeping",
    canLockRoom: false,
  },
  TECHNICIAN: {
    label: "Teknik Servis",
    shortLabel: "Teknik Servis",
    canLockRoom: false,
  },
  REZERVASYON: {
    label: "Rezervasyon",
    shortLabel: "Rezervasyon",
    canLockRoom: true,
  },
};

export const INITIAL_CATEGORIES: RoomCategory[] = [
  { id: "PBAL", name: "Premier Bosphorus With Balcony", defaultRate: 5500 },
  { id: "DHAR", name: "Deluxe Bosphorus Harbour View", defaultRate: 4800 },
  { id: "CBOS", name: "Classic Bosphorus View", defaultRate: 4200 },
  { id: "DGAL", name: "Deluxe Galata Tower View", defaultRate: 4000 },
  { id: "DTWN", name: "Deluxe Twin", defaultRate: 3600 },
  { id: "DCTY", name: "Deluxe City", defaultRate: 3400 },
];

export const LEGACY_CATEGORY_MAP: Record<string, string> = {
  "CAT-1": "PBAL",
  "CAT-2": "DHAR",
  "CAT-3": "CBOS",
  "CAT-4": "DGAL",
  "CAT-5": "DTWN",
  "CAT-6": "DCTY",
  "CAT-7": "DHAR",
  "CAT-8": "CBOS",
};


export const INITIAL_ROOMS: HotelRoom[] = [
  // 1. Kat
  { roomNumber: "4101", floor: 1, categoryId: "DHAR", physicalStatus: "AVAILABLE" },
  { roomNumber: "4102", floor: 1, categoryId: "CBOS", physicalStatus: "AVAILABLE", isDirty: true },
  { roomNumber: "4103", floor: 1, categoryId: "DHAR", physicalStatus: "AVAILABLE" },
  { roomNumber: "4104", floor: 1, categoryId: "DTWN", physicalStatus: "AVAILABLE" },
  { roomNumber: "4105", floor: 1, categoryId: "DCTY", physicalStatus: "AVAILABLE" },
  // 2. Kat
  { roomNumber: "4201", floor: 2, categoryId: "PBAL", physicalStatus: "AVAILABLE" },
  { roomNumber: "4202", floor: 2, categoryId: "CBOS", physicalStatus: "AVAILABLE" },
  { roomNumber: "4203", floor: 2, categoryId: "PBAL", physicalStatus: "AVAILABLE" },
  { roomNumber: "4204", floor: 2, categoryId: "DTWN", physicalStatus: "AVAILABLE" },
  { roomNumber: "4205", floor: 2, categoryId: "DCTY", physicalStatus: "AVAILABLE" },
  // 3. Kat
  {
    roomNumber: "4301",
    floor: 3,
    categoryId: "PBAL",
    physicalStatus: "AVAILABLE",
    isLocked: true,
    lockedBy: "Otel Müdürü",
    lockedAt: "Bugün · 10:20:00",
  },
  { roomNumber: "4302", floor: 3, categoryId: "CBOS", physicalStatus: "AVAILABLE" },
  { roomNumber: "4303", floor: 3, categoryId: "PBAL", physicalStatus: "AVAILABLE" },
  { roomNumber: "4304", floor: 3, categoryId: "DTWN", physicalStatus: "AVAILABLE" },
  { roomNumber: "4305", floor: 3, categoryId: "DCTY", physicalStatus: "AVAILABLE" },
  // 4. Kat
  { roomNumber: "4401", floor: 4, categoryId: "PBAL", physicalStatus: "OUT_OF_ORDER" },
  { roomNumber: "4402", floor: 4, categoryId: "CBOS", physicalStatus: "AVAILABLE" },
  { roomNumber: "4403", floor: 4, categoryId: "PBAL", physicalStatus: "AVAILABLE" },
  { roomNumber: "4404", floor: 4, categoryId: "DGAL", physicalStatus: "AVAILABLE" },
  { roomNumber: "4405", floor: 4, categoryId: "DGAL", physicalStatus: "AVAILABLE" },
];

export const RACK_STATUS_STYLES: Record<
  RackDisplayStatus,
  { label: string; cardBg: string; cardBorder: string; badgeBg: string; badgeText: string }
> = {
  INHOUSE: {
    label: "INHOUSE",
    cardBg: "bg-[var(--pms-rack-inhouse)]",
    cardBorder: "border-sky-300",
    badgeBg: "bg-sky-200",
    badgeText: "text-sky-900",
  },
  BOS: {
    label: "BOŞ",
    cardBg: "bg-[var(--pms-rack-available)]",
    cardBorder: "border-emerald-300",
    badgeBg: "bg-emerald-600",
    badgeText: "text-white",
  },
  DUE_OUT: {
    label: "DUE OUT",
    cardBg: "bg-[var(--pms-rack-dueout)]",
    cardBorder: "border-amber-300",
    badgeBg: "bg-amber-400",
    badgeText: "text-amber-950",
  },
  OUT_OF_ORDER: {
    label: "OUT OF ORDER",
    cardBg: "bg-[var(--pms-rack-blocked)]",
    cardBorder: "border-slate-400",
    badgeBg: "bg-slate-600",
    badgeText: "text-white",
  },
  CLOSED_TO_SALES: {
    label: "CLOSED TO SALES",
    cardBg: "bg-[var(--pms-rack-blocked)]",
    cardBorder: "border-rose-300",
    badgeBg: "bg-rose-400",
    badgeText: "text-rose-950",
  },
};

export const PAYMENT_BADGE_STYLES: Record<
  PaymentStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  ODENDI: {
    label: "ÖDENDİ",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
  },
  KISMI_ODENDI: {
    label: "KISMİ ÖDENDİ",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
  },
  ODENMEDI: {
    label: "ÖDENMEDİ",
    bg: "bg-rose-50",
    text: "text-rose-800",
    border: "border-rose-200",
  },
};


export const INITIAL_ROOM_REQUESTS: Record<string, RoomRequests> = {
  "4104": {
    teknik: "Banyo bataryası sızdırıyor, kontrol edilmeli.",
    hk: "Odaya ekstra yastık bırakılacak.",
    resepsiyon: "",
    teknikCreatedAt: Date.now() - 26 * 60 * 60 * 1000,
    teknikNotes: [
      {
        id: "teknik-init-4104",
        text: "Banyo bataryası sızdırıyor, kontrol edilmeli.",
        createdAt: Date.now() - 26 * 60 * 60 * 1000,
        solved: false,
      },
    ],
    hkNotes: [
      {
        id: "hk-init-4104",
        text: "Odaya ekstra yastık bırakılacak.",
        createdAt: Date.now() - 4 * 60 * 60 * 1000,
        solved: false,
      },
    ],
    resepsiyonNotes: [],
  },
  "4301": {
    teknik: "",
    hk: "",
    resepsiyon: "Sabah 07:30 uyandırma servisi istedi.",
    teknikNotes: [],
    hkNotes: [],
    resepsiyonNotes: [
      {
        id: "resepsiyon-init-4301",
        text: "Sabah 07:30 uyandırma servisi istedi.",
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
        solved: false,
      },
    ],
  },
};

export function buildReservationCreatePayload(res: Reservation, ownerId: string) {
  const payload: Record<string, unknown> = {
    id: res.id,
    resCode: res.resCode,
    roomNumber: res.roomNumber ?? null,
    firstName: res.firstName,
    lastName: res.lastName,
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    nights: isDayUseAccommodation(res.accommodationType)
      ? Math.max(0, Math.round(res.nights))
      : Math.max(1, Math.round(res.nights)),
    categoryId: res.categoryId,
    accommodationType: normalizeAccommodationType(res.accommodationType),
    paymentStatus: res.paymentStatus,
    paidAmount: Number(res.paidAmount) || 0,
    totalAmount: Number(res.totalAmount) || 0,
    notes: res.notes || "",
    lifecycle: res.lifecycle,
    ownerId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (res.groupId) payload.groupId = res.groupId;
  if (res.checkedInAt) payload.checkedInAt = res.checkedInAt;
  if (res.checkedInBusinessDate) payload.checkedInBusinessDate = res.checkedInBusinessDate;
  if (res.checkedOutAt) payload.checkedOutAt = res.checkedOutAt;
  if (res.checkedOutBusinessDate) payload.checkedOutBusinessDate = res.checkedOutBusinessDate;
  if (res.extraCharges && res.extraCharges.length > 0) payload.extraCharges = res.extraCharges;
  if (res.checkInRates) payload.checkInRates = res.checkInRates;
  if (res.checkInPayment) payload.checkInPayment = res.checkInPayment;
  if (res.phone) payload.phone = res.phone;
  if (res.email) payload.email = res.email;
  if (res.dailyRatesEUR) payload.dailyRatesEUR = res.dailyRatesEUR;
  if (res.postedNights && res.postedNights.length > 0) payload.postedNights = res.postedNights;
  if (res.channelName) payload.channelName = res.channelName;
  if (res.ratePlanId) payload.ratePlanId = res.ratePlanId;
  if (res.promoCode) payload.promoCode = res.promoCode;
  if (typeof res.commissionPercent === "number") payload.commissionPercent = res.commissionPercent;
  if (res.companyName) payload.companyName = res.companyName;
  if (res.companyTaxNo) payload.companyTaxNo = res.companyTaxNo;
  if (res.companyFolios && Object.keys(res.companyFolios).length > 0) {
    payload.companyFolios = res.companyFolios;
  }
  if (res.upperFolioSplits && res.upperFolioSplits.length > 0) {
    payload.upperFolioSplits = res.upperFolioSplits;
  }
  if (res.lowerFolioSplits && res.lowerFolioSplits.length > 0) {
    payload.lowerFolioSplits = res.lowerFolioSplits;
  }
  if (res.upperNightSplits) payload.upperNightSplits = res.upperNightSplits;
  if (res.checkInPaymentSplitKey) payload.checkInPaymentSplitKey = res.checkInPaymentSplitKey;
  if (res.upperPayments && res.upperPayments.length > 0) payload.upperPayments = res.upperPayments;
  if (typeof res.extraBed === "number" ? res.extraBed > 0 : Boolean(res.extraBed)) {
    payload.extraBed = res.extraBed;
  }
  if (typeof res.babyCot === "number" ? res.babyCot > 0 : Boolean(res.babyCot)) {
    payload.babyCot = res.babyCot;
  }
  return payload;
}


export function buildRoomCreatePayload(rm: HotelRoom, ownerId: string) {
  const payload: Record<string, unknown> = {
    roomNumber: rm.roomNumber,
    floor: Math.round(rm.floor),
    categoryId: rm.categoryId,
    physicalStatus: rm.physicalStatus,
    isDirty: Boolean(rm.isDirty),
    isLocked: Boolean(rm.isLocked),
    ownerId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (rm.isLocked && rm.lockedBy) payload.lockedBy = rm.lockedBy;
  if (rm.isLocked && rm.lockedAt) payload.lockedAt = rm.lockedAt;
  return payload;
}

