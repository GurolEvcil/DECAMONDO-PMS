export type GuestVipTier = "STANDARD" | "VIP" | "VVIP";

export interface GuestProfile {
  id: string;
  firstName: string;
  lastName: string;
  fullNameNormalized: string;
  phone: string;
  email: string;
  passportOrId: string;
  nationality: string;
  vipTier: GuestVipTier;
  preferredRoom: string;
  preferredFloor: string;
  pillowPreference: string;
  allergiesOrNotes: string;
  updatedAtMs: number;
}

export type LostFoundCategory =
  | "ELEKTRONİK"
  | "GİYİM"
  | "BELGE / CÜZDAN"
  | "TAKI / DEĞERLİ"
  | "DİĞER";

export type LostFoundStatus =
  | "FOUND"
  | "CONTACTED"
  | "SHIPPED"
  | "PICKED_UP"
  | "DISPOSED";

export interface LostFoundItem {
  id: string;
  itemName: string;
  category: LostFoundCategory;
  description: string;
  roomNumber: string;
  reservationId: string;
  resCode: string;
  guestName: string;
  foundDate: string;
  foundBy: string;
  storageLocation: string;
  status: LostFoundStatus;
  contactNotes: string;
  resolvedAt?: string;
  createdAtMs: number;
}

export type PosCatalogCategory =
  | "MİNİBAR"
  | "F&B"
  | "LAUNDRY"
  | "TRANSFER & SPA"
  | "KONAKLAMA BEDELİ"
  | "DİĞER"
  | "GEÇ ÇIKIŞ / DİĞER";

export interface PosCatalogItem {
  id: string;
  name: string;
  category: PosCatalogCategory;
  unitPriceEur: number;
  unitPriceTl?: number;
  stockQty: number;
  isActive: boolean;
}

export function getCatalogItemEurPrice(item: PosCatalogItem): number {
  if (typeof item.unitPriceEur === "number" && !isNaN(item.unitPriceEur)) {
    return item.unitPriceEur;
  }
  if (typeof item.unitPriceTl === "number" && !isNaN(item.unitPriceTl)) {
    return item.unitPriceTl / 36.5;
  }
  return 0;
}

export type MaintenanceAssetType =
  | "KLİMA / HVAC"
  | "TESİSAT / SU"
  | "ELEKTRİK"
  | "MOBİLYA / DOĞRAMA"
  | "GENEL BİNA";

export type MaintenanceStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED";

export interface MaintenanceTask {
  id: string;
  title: string;
  assetType: MaintenanceAssetType;
  roomNumber: string;
  scheduleType: "RECURRING" | "ONE_TIME";
  frequencyDays: number;
  dueDate: string;
  lastCompletedDate?: string;
  vendorName: string;
  estimatedCostTl: number;
  actualCostTl: number;
  status: MaintenanceStatus;
  notes: string;
  oooLostNights: number;
  completedBy?: string;
  createdAtMs: number;
}

export type RatePlanType = "SEASONAL" | "PROMO" | "CORPORATE" | "CHANNEL";
export type BookingChannel =
  | "DIRECT"
  | "BOOKING_COM"
  | "EXPEDIA"
  | "AGENCY"
  | "CORPORATE";

export interface RatePlan {
  id: string;
  name: string;
  code: string;
  planType: RatePlanType;
  channelName: BookingChannel;
  categoryId: string;
  startDate: string;
  endDate: string;
  adjustmentType: "PERCENT" | "FIXED_EUR";
  adjustmentValue: number;
  promoCode: string;
  commissionPercent: number;
  isActive: boolean;
  notes: string;
}

export interface ShiftReconciliationRecord {
  id: string;
  businessDate: string;
  shiftName: string;
  operator: string;
  expectedTry: number;
  countedTry: number;
  expectedEur: number;
  countedEur: number;
  expectedUsd: number;
  countedUsd: number;
  varianceNote: string;
  savedAt: string;
  createdAtMs: number;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  module: string;
  targetId: string;
  details: string;
  performedBy: string;
  performedByRole: string;
  businessDate: string;
  timestamp: string;
  createdAtMs: number;
}

export interface ShiftNoteItem {
  id: string;
  roomNumber: string;
  guestName: string;
  note: string;
  completed: boolean;
  archivedAtDate?: string;
  createdDate: string;
  createdAt: string;
  createdBy: string;
  completedAt?: string;
  completedBy?: string;
  createdAtMs: number;
}

export interface RolePermissionMatrix {
  canUnlockRooms: boolean;
  canEditFolioPrices: boolean;
  canApplyCompOrDiscount: boolean;
  canRunEndOfDay: boolean;
  canVoidFolioPost: boolean;
  canManageRatesAndSettings: boolean;
}

export type ExtendedUserRole =
  | "MANAGER"
  | "RECEPTION"
  | "HOUSEKEEPING"
  | "TECHNICIAN"
  | "NIGHT_AUDITOR"
  | "REZERVASYON";

export type RolePermissionsMap = Record<ExtendedUserRole, RolePermissionMatrix>;

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMap = {
  MANAGER: {
    canUnlockRooms: true,
    canEditFolioPrices: true,
    canApplyCompOrDiscount: true,
    canRunEndOfDay: true,
    canVoidFolioPost: true,
    canManageRatesAndSettings: true,
  },
  RECEPTION: {
    canUnlockRooms: false,
    canEditFolioPrices: true,
    canApplyCompOrDiscount: false,
    canRunEndOfDay: true,
    canVoidFolioPost: false,
    canManageRatesAndSettings: false,
  },
  NIGHT_AUDITOR: {
    canUnlockRooms: false,
    canEditFolioPrices: true,
    canApplyCompOrDiscount: false,
    canRunEndOfDay: true,
    canVoidFolioPost: true,
    canManageRatesAndSettings: false,
  },
  HOUSEKEEPING: {
    canUnlockRooms: false,
    canEditFolioPrices: false,
    canApplyCompOrDiscount: false,
    canRunEndOfDay: false,
    canVoidFolioPost: false,
    canManageRatesAndSettings: false,
  },
  TECHNICIAN: {
    canUnlockRooms: false,
    canEditFolioPrices: false,
    canApplyCompOrDiscount: false,
    canRunEndOfDay: false,
    canVoidFolioPost: false,
    canManageRatesAndSettings: false,
  },
  REZERVASYON: {
    canUnlockRooms: true,
    canEditFolioPrices: true,
    canApplyCompOrDiscount: true,
    canRunEndOfDay: true,
    canVoidFolioPost: true,
    canManageRatesAndSettings: true,
  },
};

export type OtaProvider = "BOOKING_COM" | "EXPEDIA" | "AIRBNB" | "HOTELRUNNER" | "SITEMINDER";

export interface ChannelConnectionConfig {
  provider: OtaProvider;
  name: string;
  isActive: boolean;
  apiKey: string;
  apiSecret: string;
  hotelId: string;
  webhookUrl: string;
  lastSyncedAt?: string;
  syncStatus: "SYNCED" | "ERROR" | "IDLE" | "SYNCING";
  autoAcceptReservations: boolean;
  defaultChannelCommission: number;
}

export interface OtaWebhookEventLog {
  id: string;
  provider: OtaProvider;
  eventAction: "NEW_RESERVATION" | "MODIFICATION" | "CANCELLATION" | "RATE_PUSH" | "AVAILABILITY_PUSH";
  payloadSummary: string;
  receivedAt: string;
  status: "SUCCESS" | "FAILED" | "PENDING";
  errorDetails?: string;
}

export type AccommodationType =
  | "NORMAL"
  | "DAY_USE"
  | "COMPLEMENTARY"
  | "FULL_COMPLEMENTARY"
  | "AGENCY_DISCOUNTED";

export const ACCOMMODATION_TYPE_OPTIONS: {
  value: AccommodationType;
  label: string;
}[] = [
  { value: "NORMAL", label: "NORMAL" },
  { value: "DAY_USE", label: "DAY USE" },
  { value: "COMPLEMENTARY", label: "COMPLEMENTARY" },
  { value: "FULL_COMPLEMENTARY", label: "FULL COMPLEMENTARY" },
  { value: "AGENCY_DISCOUNTED", label: "AGENCY DISCOUNTED" },
];

export const SAME_DAY_CHECKOUT_BLOCK_MESSAGE =
  "Aynı gün giriş-çıkış işlemleri yalnızca DAY USE konaklama tipinde yapılabilir.";

export function normalizeAccommodationType(val?: unknown): AccommodationType {
  const raw = String(val ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "_");
  if (raw === "DAY_USE" || raw === "DAYUSE") return "DAY_USE";
  if (raw === "COMPLEMENTARY" || raw === "COMP") return "COMPLEMENTARY";
  if (raw === "FULL_COMPLEMENTARY" || raw === "FULL_COMP")
    return "FULL_COMPLEMENTARY";
  if (raw === "AGENCY_DISCOUNTED" || raw === "AGENCY_DISC")
    return "AGENCY_DISCOUNTED";
  return "NORMAL";
}

export function getAccommodationTypeLabel(val?: unknown): string {
  const norm = normalizeAccommodationType(val);
  return (
    ACCOMMODATION_TYPE_OPTIONS.find((o) => o.value === norm)?.label || "NORMAL"
  );
}

export function isDayUseAccommodation(val?: unknown): boolean {
  return normalizeAccommodationType(val) === "DAY_USE";
}

export function isComplementaryAccommodation(val?: unknown): boolean {
  const norm = normalizeAccommodationType(val);
  return norm === "COMPLEMENTARY" || norm === "FULL_COMPLEMENTARY";
}

export function isAgencyDiscountedAccommodation(val?: unknown): boolean {
  return normalizeAccommodationType(val) === "AGENCY_DISCOUNTED";
}

export function extractDailyRateDateISO(key: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(key)) {
    return key.slice(0, 10);
  }
  return key;
}

export function getDailyRateEntryOrderLabel(
  key: string,
  idx: number,
  isDayUse?: boolean
): string {
  const hasSuffix = key.includes("#");
  if (isDayUse || hasSuffix) {
    return `${idx + 1}. Kalem Konaklama`;
  }
  return `${idx + 1}. Gün Konaklama`;
}

export function calculateStayNights(
  checkIn: string,
  checkOut: string,
  accommodationType?: unknown
): number {
  const dayUse = isDayUseAccommodation(accommodationType);
  if (!checkIn || !checkOut) return dayUse ? 0 : 1;
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return dayUse ? 0 : 1;
  const diff = Math.round((end - start) / 86400000);
  if (dayUse) return Math.max(0, diff);
  return Math.max(1, diff);
}

export function formatStayNightsLabel(
  nights: number,
  accommodationType?: unknown
): string {
  if (isDayUseAccommodation(accommodationType) && (nights || 0) === 0) {
    return "DAY USE (Aynı Gün)";
  }
  return `${nights} Gece`;
}

export function isSameDayCheckOutBlocked(
  res: {
    checkIn: string;
    checkedInBusinessDate?: string;
    accommodationType?: unknown;
  },
  systemToday: string
): boolean {
  if (isDayUseAccommodation(res.accommodationType)) return false;
  return (
    res.checkIn === systemToday || res.checkedInBusinessDate === systemToday
  );
}

export interface RoomGuestProfile {
  id: string;
  name: string;
  familyName: string;
  birthday: string;
  gender: "MALE" | "FEMALE" | "";
  nationality: string;
  passportOrIdNumber: string;
}

export function calculateGuestAge(
  birthdayISO: string,
  referenceDateISO?: string
): number | null {
  if (!birthdayISO || !/^\d{4}-\d{2}-\d{2}$/.test(birthdayISO)) return null;
  const [by, bm, bd] = birthdayISO.split("-").map(Number);
  if (!by || !bm || !bd) return null;

  let refY: number;
  let refM: number;
  let refD: number;
  if (referenceDateISO && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateISO)) {
    [refY, refM, refD] = referenceDateISO.split("-").map(Number);
  } else {
    const now = new Date();
    refY = now.getFullYear();
    refM = now.getMonth() + 1;
    refD = now.getDate();
  }

  let age = refY - by;
  if (refM < bm || (refM === bm && refD < bd)) {
    age -= 1;
  }
  if (age < 0 || age > 130) return null;
  return age;
}

export function formatIsoDateDdMmYyyy(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate || "";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function formatBirthdayWithAge(
  birthdayISO: string,
  referenceDateISO?: string
): string {
  if (!birthdayISO) return "—";
  const formatted = formatIsoDateDdMmYyyy(birthdayISO);
  const age = calculateGuestAge(birthdayISO, referenceDateISO);
  return age !== null ? `${formatted} (${age} Yaş)` : formatted;
}

export interface StayGuestProfileRow {
  rowKey: string;
  reservationId: string;
  resCode: string;
  roomNumber: string | null;
  categoryId: string;
  lifecycle: "CONFIRMED" | "INHOUSE" | "CHECKED_OUT" | "PAST";
  statusBucket: "INHOUSE" | "CHECKED_OUT";
  checkIn: string;
  checkOut: string;
  nights: number;
  guestId: string;
  guestIndex: number;
  name: string;
  familyName: string;
  birthday: string;
  gender: "MALE" | "FEMALE" | "";
  nationality: string;
  passportOrIdNumber: string;
  phone: string;
  email: string;
  isFallbackPrimaryGuest: boolean;
}

export function extractStayGuestProfileRows<
  T extends {
    id: string;
    resCode: string;
    roomNumber: string | null;
    categoryId: string;
    firstName: string;
    lastName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    lifecycle: string;
    phone?: string;
    email?: string;
    guests?: RoomGuestProfile[];
  },
>(reservations: T[]): StayGuestProfileRow[] {
  const rows: StayGuestProfileRow[] = [];

  for (const res of reservations) {
    if (res.id.startsWith("DUMMY-")) continue;
    if (
      res.lifecycle !== "CONFIRMED" &&
      res.lifecycle !== "INHOUSE" &&
      res.lifecycle !== "CHECKED_OUT" &&
      res.lifecycle !== "PAST"
    ) {
      continue;
    }
    if (res.lifecycle === "INHOUSE" && !(res.roomNumber && res.roomNumber.trim())) {
      continue;
    }

    const typedLifecycle = res.lifecycle as "CONFIRMED" | "INHOUSE" | "CHECKED_OUT" | "PAST";
    const statusBucket: "INHOUSE" | "CHECKED_OUT" =
      typedLifecycle === "INHOUSE" ? "INHOUSE" : "CHECKED_OUT";
    const savedGuests = Array.isArray(res.guests) ? res.guests : [];

    if (savedGuests.length > 0) {
      savedGuests.forEach((g, idx) => {
        rows.push({
          rowKey: `${res.id}__${g.id || idx}`,
          reservationId: res.id,
          resCode: res.resCode,
          roomNumber: res.roomNumber,
          categoryId: res.categoryId,
          lifecycle: typedLifecycle,
          statusBucket,
          checkIn: res.checkIn,
          checkOut: res.checkOut,
          nights: res.nights,
          guestId: g.id || `${res.id}-gst-${idx + 1}`,
          guestIndex: idx + 1,
          name: (g.name || "").trim(),
          familyName: (g.familyName || "").trim(),
          birthday: (g.birthday || "").trim(),
          gender: g.gender === "MALE" || g.gender === "FEMALE" ? g.gender : "",
          nationality: (g.nationality || "").trim(),
          passportOrIdNumber: (g.passportOrIdNumber || "").trim(),
          phone: String((g as unknown as { phone?: string }).phone || res.phone || "").trim(),
          email: String((g as unknown as { email?: string }).email || res.email || "").trim(),
          isFallbackPrimaryGuest: false,
        });
      });
    } else {
      rows.push({
        rowKey: `${res.id}__primary`,
        reservationId: res.id,
        resCode: res.resCode,
        roomNumber: res.roomNumber,
        categoryId: res.categoryId,
        lifecycle: typedLifecycle,
        statusBucket,
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        nights: res.nights,
        guestId: `${res.id}-primary`,
        guestIndex: 1,
        name: (res.firstName || "").trim(),
        familyName: (res.lastName || "").trim(),
        birthday: "",
        gender: "",
        nationality: "",
        passportOrIdNumber: "",
        phone: String(res.phone || "").trim(),
        email: String(res.email || "").trim(),
        isFallbackPrimaryGuest: true,
      });
    }
  }

  return rows;
}

// ============================================================================
// RESEPSİYON & TEKNİK SERVİS ODA BAZLI ARIZA MESAJLAŞMA VERİ MODELİ
// ============================================================================

export type TicketCategory = "HVAC" | "ELECTRICAL" | "PLUMBING" | "LOCK" | "OTHER";
export type TicketPriority = "URGENT" | "HIGH" | "NORMAL" | "LOW";
export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";
export type TicketSenderRole =
  | "RECEPTION"
  | "TECHNICIAN"
  | "HOUSEKEEPING"
  | "MANAGER"
  | "SYSTEM";

export interface MaintenanceTicket {
  id: string;
  ticketCode: string;
  roomNumber: string;
  occupancyLabel: string;
  category: TicketCategory;
  priority: TicketPriority;
  slaMinutes: number;
  slaDeadlineAt: string;
  status: TicketStatus;
  description: string;
  assignedTechnician: string | null;
  pmsRoomRefId: string;
  pmsRoomStatus: string;
  setRoomOutOfService: boolean;
  createdByRole: TicketSenderRole;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  resolvedAt?: string | null;
  resolvedByName?: string | null;
  lastMessageText: string;
  lastMessageAt: string;
  lastMessageSenderRole: TicketSenderRole;
  lastActorUid?: string | null;
  lastActorClientId?: string | null;
}

export interface TicketMessage {
  id: string;
  senderRole: TicketSenderRole;
  senderName: string;
  text: string;
  imageDataUrl?: string | null;
  audioNoteLabel?: string | null;
  createdAt: string;
  readBy: string[];
}

export const TICKET_CATEGORY_OPTIONS: Array<{
  id: TicketCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: "HVAC", label: "Klima / HVAC", shortLabel: "Klima" },
  { id: "ELECTRICAL", label: "Elektrik", shortLabel: "Elektrik" },
  { id: "PLUMBING", label: "Tesisat / Su", shortLabel: "Tesisat" },
  { id: "LOCK", label: "Kapı / Kilit", shortLabel: "Kilit" },
  { id: "OTHER", label: "Diğer Arıza", shortLabel: "Diğer" },
];

export const TICKET_PRIORITY_OPTIONS: Array<{
  id: TicketPriority;
  label: string;
  slaMinutes: number;
  badgeText: string;
}> = [
  { id: "URGENT", label: "Acil", slaMinutes: 15, badgeText: "ACİL" },
  { id: "HIGH", label: "Yüksek", slaMinutes: 45, badgeText: "YÜKSEK" },
  { id: "NORMAL", label: "Normal", slaMinutes: 120, badgeText: "NORMAL" },
  { id: "LOW", label: "Düşük", slaMinutes: 1440, badgeText: "DÜŞÜK" },
];

// ============================================================================
// RESEPSİYON & HOUSEKEEPING ODA BAZLI MESAJLAŞMA VERİ MODELİ
// ============================================================================

export type HkTicketCategory =
  | "CHECKOUT_CLEAN"
  | "STAYOVER_CLEAN"
  | "VIP_PREP"
  | "INSPECTION"
  | "LINEN_AMENITY"
  | "TURNDOWN";

export type HkTicketPriority = "VIP_ARRIVAL" | "URGENT" | "NORMAL" | "LOW";

export interface HkTicket {
  id: string;
  ticketCode: string;
  roomNumber: string;
  occupancyLabel: string;
  category: HkTicketCategory;
  priority: HkTicketPriority;
  slaMinutes: number;
  slaDeadlineAt: string;
  status: TicketStatus;
  description: string;
  assignedHousekeeper: string | null;
  pmsRoomRefId: string;
  pmsRoomDirty: boolean;
  markRoomDirtyOnOpen: boolean;
  createdByRole: TicketSenderRole;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  resolvedAt?: string | null;
  resolvedByName?: string | null;
  lastMessageText: string;
  lastMessageAt: string;
  lastMessageSenderRole: TicketSenderRole;
  lastActorUid?: string | null;
  lastActorClientId?: string | null;
}

export const HK_CATEGORY_OPTIONS: Array<{
  id: HkTicketCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: "CHECKOUT_CLEAN", label: "Çıkış Temizliği (C/O)", shortLabel: "C/O Temizlik" },
  { id: "STAYOVER_CLEAN", label: "Konaklayan / Çarşaf", shortLabel: "Konaklayan" },
  { id: "VIP_PREP", label: "VIP / Ekstra Yatak", shortLabel: "VIP Hazırlık" },
  { id: "INSPECTION", label: "Kontrol / Onay", shortLabel: "Kontrol" },
  { id: "LINEN_AMENITY", label: "Havlu / Buklet Eksik", shortLabel: "Buklet/Havlu" },
  { id: "TURNDOWN", label: "Turndown Servisi", shortLabel: "Turndown" },
];

export const HK_PRIORITY_OPTIONS: Array<{
  id: HkTicketPriority;
  label: string;
  slaMinutes: number;
  badgeText: string;
}> = [
  { id: "VIP_ARRIVAL", label: "Erken Giriş / VIP", slaMinutes: 15, badgeText: "VIP" },
  { id: "URGENT", label: "Acil Talep", slaMinutes: 20, badgeText: "ACİL" },
  { id: "NORMAL", label: "Standart Temizlik", slaMinutes: 45, badgeText: "STANDART" },
  { id: "LOW", label: "Gün İçi Rutin", slaMinutes: 120, badgeText: "RUTİN" },
];

// ============================================================================
// TELEFON NUMARASI ABONELİĞİ (APK / GOOGLE YETKİSİZ ANLIK MESAJLAŞMA)
// ============================================================================

export type SubscriptionChannel = "TECH" | "HK";

export interface PhoneSubscription {
  id: string;
  phone: string;
  normalizedPhone: string;
  name: string;
  role: TicketSenderRole;
  channels: SubscriptionChannel[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}




