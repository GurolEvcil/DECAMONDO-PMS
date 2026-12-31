import { useIsMobileViewport } from "./hooks/useIsMobileViewport";
import MobileFieldApp from "./components/mobile/MobileFieldApp";
import { FieldDepartmentShell } from "./components/FieldDepartmentShell";
﻿import React from "react";
import MobileFieldTasksView from "./components/MobileFieldTasksView";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp
} from "firebase/firestore";
import {
  db,
  auth,
  signOut
} from "./firebase";
import {
  Search,
  Pencil,
  Plus,
  Layers,
  X,
  LogIn,
  LogOut,
  Calendar,
  CalendarDays,
  BedDouble,
  Grid,
  StickyNote,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
  FileText,
  MessageSquare,
  Save,
  History,
  Users,
  Lock,
  UserCog,
  LayoutDashboard,
  Moon,
  ClipboardList,
  ClipboardCheck
 } from "lucide-react";
import AiAssistantModal from "./components/AiAssistantModal";
import RoomStatusHistoryPanel from "./components/RoomStatusHistoryPanel";
import DashboardModule, {
  type ExchangeRatesMap
} from "./components/DashboardModule";
import EndOfDayModule from "./components/EndOfDayModule";
import {
  PmsThemeProvider,
  ThemeCustomizerDrawer
} from "./components/ThemeContext";

import RoomChangeModule from "./components/RoomChangeModule";
import ReportsModule from "./components/ReportsModule";
import RequestsModule from "./components/RequestsModule";
import HousekeepingDashboard from "./components/HousekeepingDashboard";
import PastStayOperationCardModal from "./components/PastStayOperationCardModal";
import GuestCrmModule from "./components/GuestCrmModule";
import ProfilesModule from "./components/ProfilesModule";
import LostAndFoundModule from "./components/LostAndFoundModule";
import MinibarPosModule from "./components/MinibarPosModule";
import PreventiveMaintenanceModule from "./components/PreventiveMaintenanceModule";
import TechMessagingPanel from "./components/TechMessagingPanel";
import HkMessagingPanel from "./components/HkMessagingPanel";
import PhoneSubscriberPortal from "./components/PhoneSubscriberPortal";
import CrossDeptAlertOverlay from "./components/CrossDeptAlertOverlay";
import HeaderNotificationBell from "./components/HeaderNotificationBell";
import { syncRoomNoteToTechTicket } from "./services/ticketMessagingService";
import { syncRoomNoteToHkTicket } from "./services/hkMessagingService";
import RatePlansModule from "./components/RatePlansModule";
import SettingsPermissionsPanel from "./components/SettingsPermissionsPanel";
import ChannelManagerModule from "./components/ChannelManagerModule";
import RoomGuestsModal from "./components/RoomGuestsModal";
import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "./types/pms";
import {
  normalizeAccommodationType,
  getAccommodationTypeLabel,
  isDayUseAccommodation,
  isComplementaryAccommodation,
  calculateStayNights,
  type AccommodationType,
  type BookingChannel,
  type ExtendedUserRole,
  type RoomGuestProfile
} from "./types/pms";
import {
  UserSquare2,
  PackageSearch,
  ShoppingBag,
  HardHat,
  Percent,
  Globe,
  Wallet
} from "lucide-react";
import KasaModule from "./components/kasa/KasaModule";

// ============================================================================
import {
  RackRoomOperationModal
} from "./components/RackRoomOperationModal";
import {
  PmsSecondaryModals
} from "./components/PmsSecondaryModals";
import {
  useDecamondoPmsController
} from "./hooks/useDecamondoPmsController";
import {
  ReservationTableView
} from "./components/ReservationTableView";
import {
  InhouseRackView
} from "./components/InhouseRackView";
// 1. VERİ MODELLERİ VE TİPLER
// ============================================================================
export type MainModule =
  | "DASHBOARD"
  | "RESERVATION"
  | "ARRIVALS"
  | "INHOUSE_RACK"
  | "DUE_OUTS"
  | "CHECKED_OUT"
  | "ROOM_CHANGE"
  | "END_OF_DAY"
  | "SETTINGS"
  | "SHIFT_HANDOVER"
  | "RAPORLAR"
  | "TALEPLER"
  | "HOUSEKEEPING"
  | "TEKNIK_SERVIS"
  | "GUEST_CRM"
  | "PROFILES"
  | "LOST_AND_FOUND"
  | "MINIBAR_POS"
  | "RATE_PLANS"
  | "CHANNEL_MANAGER"
  | "KASA";

export type TopBarItemId =
  | MainModule
  | "NEW_RESERVATION"
  | "AI_ASSISTANT";
export type SortField = "resCode" | "roomNumber" | "guestName" | "checkIn" | "category" | "paidAmount";
export type SortDirection = "asc" | "desc";
export type PaymentStatus = "ODENDI" | "KISMI_ODENDI" | "ODENMEDI";
export type ResLifecycle = "CONFIRMED" | "INHOUSE" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW" | "PAST";
export type RoomPhysicalStatus = "AVAILABLE" | "OUT_OF_ORDER" | "OUT_OF_SERVICE" | "CLOSED_TO_SALES";
export type RackDisplayStatus = "INHOUSE" | "BOS" | "DUE_OUT" | "OUT_OF_ORDER" | "CLOSED_TO_SALES";

export interface RoomCategory {
  id: string;
  name: string;
  defaultRate: number;
}

export type RoomRequestDepartment = "teknik" | "hk" | "resepsiyon";

export interface RoomNoteEntry {
  id: string;
  text: string;
  createdAt: number;
  solved: boolean;
  solvedAt?: number;
  archivedAtDate?: string;
  wakeupTime?: string;
  wakeupAcknowledgedAt?: number;
}

export function extractWakeupTimeFromNote(
  text: string,
  explicitWakeupTime?: string
): string | null {
  const cleanExplicit = (explicitWakeupTime || "").trim();
  if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(cleanExplicit)) {
    return cleanExplicit;
  }
  if (!/(?:uyand[ıi]r|wake[\s-]?up|wakeup)/i.test(text)) {
    return null;
  }
  const hhmmMatch = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (hhmmMatch) {
    return `${hhmmMatch[1].padStart(2, "0")}:${hhmmMatch[2]}`;
  }
  const hourOnlyMatch = text.match(/\bsaat\s+([01]?\d|2[0-3])\b/i);
  if (hourOnlyMatch) {
    return `${hourOnlyMatch[1].padStart(2, "0")}:00`;
  }
  return null;
}

export function computeWakeupTargetTimestamp(
  createdAtMs: number,
  wakeupTime: string
): number {
  const [hhStr, mmStr] = wakeupTime.split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  const dt = new Date(createdAtMs);
  dt.setHours(Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0);
  // Eğer hedeflenen saat, not oluşturulduktan 1 dakikadan daha geçmişteyse ertesi güne planlanmıştır
  if (dt.getTime() < createdAtMs - 60_000) {
    dt.setDate(dt.getDate() + 1);
  }
  return dt.getTime();
}

export interface RoomRequests {
  teknik: string;
  hk: string;
  resepsiyon: string;
  teknikCreatedAt?: number;
  teknikNotes?: RoomNoteEntry[];
  hkNotes?: RoomNoteEntry[];
  resepsiyonNotes?: RoomNoteEntry[];
}

export function getDeptNotesField(
  dept: RoomRequestDepartment
): "teknikNotes" | "hkNotes" | "resepsiyonNotes" {
  if (dept === "teknik") return "teknikNotes";
  if (dept === "hk") return "hkNotes";
  return "resepsiyonNotes";
}

export function parseRoomNoteList(
  rawList: unknown,
  legacyText: string,
  fallbackTs: number,
  dept: RoomRequestDepartment
): RoomNoteEntry[] {
  if (Array.isArray(rawList)) {
    return rawList
      .map((item, idx) => {
        if (!item || typeof item !== "object") return null;
        const obj = item as Record<string, unknown>;
        const text = typeof obj.text === "string" ? obj.text.trim() : "";
        if (!text) return null;
        const createdAt =
          typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt)
            ? obj.createdAt
            : fallbackTs;
        const solved = Boolean(obj.solved);
        const solvedAt =
          solved && typeof obj.solvedAt === "number" && Number.isFinite(obj.solvedAt)
            ? obj.solvedAt
            : undefined;
        const archivedAtDate =
          typeof obj.archivedAtDate === "string" && obj.archivedAtDate.trim()
            ? obj.archivedAtDate.trim()
            : undefined;
        const wakeupTime =
          typeof obj.wakeupTime === "string" &&
          /^([01]\d|2[0-3]):([0-5]\d)$/.test(obj.wakeupTime.trim())
            ? obj.wakeupTime.trim()
            : extractWakeupTimeFromNote(text) || undefined;
        const wakeupAcknowledgedAt =
          typeof obj.wakeupAcknowledgedAt === "number" &&
          Number.isFinite(obj.wakeupAcknowledgedAt)
            ? obj.wakeupAcknowledgedAt
            : undefined;
        return {
          id:
            typeof obj.id === "string" && obj.id.trim()
              ? obj.id
              : `${dept}-${createdAt}-${idx}`,
          text,
          createdAt,
          solved,
          ...(solvedAt !== undefined ? { solvedAt } : {}),
          ...(archivedAtDate !== undefined ? { archivedAtDate } : {}),
          ...(wakeupTime ? { wakeupTime } : {}),
          ...(wakeupAcknowledgedAt !== undefined ? { wakeupAcknowledgedAt } : {}),
        } as RoomNoteEntry;
      })
      .filter((entry): entry is RoomNoteEntry => Boolean(entry));
  }
  const trimmedLegacy = legacyText.trim();
  if (trimmedLegacy) {
    const wakeupTime = extractWakeupTimeFromNote(trimmedLegacy) || undefined;
    return [
      {
        id: `${dept}-legacy`,
        text: trimmedLegacy,
        createdAt: fallbackTs,
        solved: false,
        ...(wakeupTime ? { wakeupTime } : {}),
      },
    ];
  }
  return [];
}

export function buildSyncedRoomRequests(
  teknikNotes: RoomNoteEntry[],
  hkNotes: RoomNoteEntry[],
  resepsiyonNotes: RoomNoteEntry[]
): RoomRequests {
  const openTeknik = teknikNotes.filter((n) => !n.solved);
  const openHk = hkNotes.filter((n) => !n.solved);
  const openResepsiyon = resepsiyonNotes.filter((n) => !n.solved);

  const teknik = openTeknik.map((n) => n.text).join(" · ").slice(0, 500);
  const hk = openHk.map((n) => n.text).join(" · ").slice(0, 500);
  const resepsiyon = openResepsiyon.map((n) => n.text).join(" · ").slice(0, 500);
  const teknikCreatedAt =
    openTeknik.length > 0
      ? Math.min(...openTeknik.map((n) => n.createdAt))
      : undefined;

  return {
    teknik,
    hk,
    resepsiyon,
    ...(teknikCreatedAt !== undefined ? { teknikCreatedAt } : {}),
    teknikNotes,
    hkNotes,
    resepsiyonNotes,
  };
}

export function formatNoteDateTimeTr(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(epochMs));
  } catch {
    return "";
  }
}

export const TEKNIK_PENDING_ALERT_MS = 24 * 60 * 60 * 1000;

export function formatPendingDuration(elapsedMs: number): string {
  const totalMins = Math.max(1, Math.floor(elapsedMs / 60000));
  const days = Math.floor(totalMins / (24 * 60));
  const hours = Math.floor((totalMins % (24 * 60)) / 60);
  const mins = totalMins % 60;
  if (days > 0) {
    return `${days} gün ${hours} sa`;
  }
  if (hours > 0) {
    return `${hours} sa ${mins} dk`;
  }
  return `${mins} dk`;
}

export type UserRole = ExtendedUserRole;

export interface RoomStatusLogEntry {
  id: string;
  roomNumber: string;
  changeType: "PHYSICAL_STATUS" | "CLEANLINESS" | "ROOM_LOCK";
  fromValue: string;
  toValue: string;
  reason?: string;
  actionLabel: string;
  timestamp: string;
  source: string;
}

export interface RoomChangeLogEntry {
  id: string;
  reservationId: string;
  resCode: string;
  guestName: string;
  fromRoomNumber: string;
  toRoomNumber: string;
  fromCategoryId: string;
  toCategoryId: string;
  reason: string;
  source: string;
  lifecycle: string;
  businessDate: string;
  changedAt: string;
  changedBy: string;
  createdAtMs: number;
}

export interface DailyRateLogEntry {
  id: string;
  categoryId: string;
  categoryName: string;
  oldRate: number;
  newRate: number;
  changedBy: string;
  changedByRole: UserRole;
  timestamp: string;
  source: string;
}

export interface HousekeepingChecklist {
  freshTowels: boolean;
  beddingChanged: boolean;
  minibarRestocked: boolean;
}

export interface HotelRoom {
  roomNumber: string;
  floor: number;
  categoryId: string;
  physicalStatus: RoomPhysicalStatus;
  physicalStatusReason?: string;
  isDirty?: boolean;
  isLocked?: boolean;
  lockedBy?: string;
  lockedAt?: string;
  housekeepingChecklist?: HousekeepingChecklist;
  hkAssignedTo?: string;
  hkInspected?: boolean;
  hkInspectedBy?: string;
  hkInspectedAt?: string;
  checkoutAlertPending?: boolean;
  lastCheckedOutAt?: string;
  lastCheckedOutGuest?: string;
  extraBed?: number | boolean;
  babyCot?: number | boolean;
}

export interface FolioPostEntry {
  id: string;
  serviceNote: string;
  amount: number;
  eurAmount?: number;
  postedAt: string;
  postedBy: string;
  isPayment?: boolean;
  folioBucket?: "GUEST" | "COMPANY";
  splitOwner?: string;
  voided?: boolean;
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface FolioSplitPerson {
  id: string;
  label: string;
}

export interface UpperFolioPaymentEntry extends CheckInPaymentEntry {
  id: string;
  splitOwner?: string;
}

export interface LockedExchangeRates {
  TRY: number;
  EUR: number;
  USD: number;
  GBP: number;
  lockedDate: string;
  bulletinDate: string;
  source: string;
}

export const DEFAULT_EXCHANGE_RATES: ExchangeRatesMap = {
  TRY: 1,
  EUR: 37.45,
  USD: 34.82,
  GBP: 44.15,
};

export type PaymentCurrency = "USD" | "EUR" | "TRY";

export const PAYMENT_CURRENCY_LABELS: Record<PaymentCurrency, string> = {
  USD: "USD$",
  EUR: "Euro€",
  TRY: "TL",
};

export function formatForeignCurrencyValue(amount: number, currency: PaymentCurrency): string {
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${PAYMENT_CURRENCY_LABELS[currency]}`;
}

export interface CheckInPaymentEntry {
  amount: number;
  currency: PaymentCurrency;
  lockedRate: number;
  tlAmount: number;
  lockedDate: string;
  savedAt: string;
  savedBy: string;
}

export interface HotelDocumentRecord {
  id: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
}

export type FolioInfoEntryType = "COMPANY" | "PERSON";

export interface CompanyFolioInfo {
  entryType?: FolioInfoEntryType;
  companyName: string;
  companyAddress: string;
  taxNumber: string;
  companyPhone: string;
  companyEmail: string;
  fullName?: string;
  passportOrIdNo?: string;
  personAddress?: string;
  personPhone?: string;
  personEmail?: string;
  updatedAt?: string;
}

export function getFolioInfoKind(info?: CompanyFolioInfo | null): FolioInfoEntryType | null {
  if (!info) return null;
  if (info.entryType === "PERSON" && info.fullName?.trim()) return "PERSON";
  if (info.entryType !== "PERSON" && info.companyName?.trim()) return "COMPANY";
  if (info.fullName?.trim() && !info.companyName?.trim()) return "PERSON";
  if (info.companyName?.trim()) return "COMPANY";
  return null;
}

export function getCompanyFolioKey(area: "UPPER" | "LOWER", colId: string): string {
  const prefix = area === "UPPER" ? "upper" : "lower";
  if (!colId || colId === "MAIN") return `${prefix}_main`;
  const m = colId.match(/^P(\d+)$/i);
  if (m) return `${prefix}_split_${m[1]}`;
  return `${prefix}_${colId.toLowerCase()}`;
}

export interface Reservation {
  id: string;
  groupId?: string;
  resCode: string;
  roomNumber: string | null;
  firstName: string;
  lastName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  categoryId: string;
  accommodationType?: AccommodationType;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  totalAmount: number;
  crmAccountId?: string;
  depositBalanceTry?: number;
  kasaSyncActive?: boolean;
  kasaTotalChargesTry?: number;
  kasaTotalPaymentsTry?: number;
  kasaNetBalanceTry?: number;
  kasaWindowBalances?: { 1: number; 2: number; 3: number; 4: number };
  notes: string;
  lifecycle: ResLifecycle;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  checkedInAt?: string;
  checkedInBusinessDate?: string;
  checkedOutAt?: string;
  checkedOutBusinessDate?: string;
  extraCharges?: FolioPostEntry[];
  checkInRates?: LockedExchangeRates;
  checkInPayment?: CheckInPaymentEntry;
  phone?: string;
  email?: string;
  dailyRatesEUR?: Record<string, string>;
  postedNights?: string[];
  channelName?: BookingChannel;
  ratePlanId?: string;
  promoCode?: string;
  commissionPercent?: number;
  companyName?: string;
  companyTaxNo?: string;
  companyFolios?: Record<string, CompanyFolioInfo>;
  upperFolioSplits?: FolioSplitPerson[];
  lowerFolioSplits?: FolioSplitPerson[];
  upperNightSplits?: Record<string, string>;
  checkInPaymentSplitKey?: string;
  upperPayments?: UpperFolioPaymentEntry[];
  guests?: RoomGuestProfile[];
  extraBed?: number | boolean;
  babyCot?: number | boolean;
}

// ============================================================================
// 2. SABİT TANIMLAR: 8 ODA KATEGORİSİ VE 4 KAT x 5 ODA (20 ODA)
// ============================================================================
import {
  USER_ROLES,
  LEGACY_CATEGORY_MAP
} from "./utils/pmsBootstrap";

export function normalizeCategoryId(catId: string | undefined | null, cats: RoomCategory[]): string {
  const raw = (catId || "").trim();
  if (raw && cats.some((c) => c.id === raw)) return raw;
  const legacy = LEGACY_CATEGORY_MAP[raw];
  if (legacy && cats.some((c) => c.id === legacy)) return legacy;
  return cats[0]?.id || "PBAL";
}

export function resolveRoomCategoryId(
  roomNumber: string | null | undefined,
  roomsList: HotelRoom[],
  fallbackCatId: string | undefined | null,
  cats: RoomCategory[]
): string {
  if (roomNumber) {
    const matchedRoom = roomsList.find((rm) => rm.roomNumber === roomNumber);
    if (matchedRoom) {
      return normalizeCategoryId(matchedRoom.categoryId, cats);
    }
  }
  return normalizeCategoryId(fallbackCatId, cats);
}

export function isReservationActiveForSystemToday(r: Reservation, _currentSystemToday?: string): boolean {
  return r.lifecycle === "INHOUSE" && Boolean(r.roomNumber);
}

// ============================================================================
// 3. YARDIMCI FONKSİYONLAR
// ============================================================================

export function parseISOLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(isoDate: string, days: number): string {
  const dt = parseISOLocal(isoDate);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatTrDate(isoDate: string): string {
  if (!isoDate) return "";
  const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const [y, m, d] = isoDate.split("-");
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`;
}

export function calculateNights(
  checkIn: string,
  checkOut: string,
  accommodationType?: AccommodationType
): number {
  return calculateStayNights(checkIn, checkOut, accommodationType);
}

export function datesOverlapWithDayUse(
  aIn: string,
  aOut: string,
  bIn: string,
  bOut: string
): boolean {
  if (!aIn || !aOut || !bIn || !bOut) return false;
  if (aIn === aOut && bIn === bOut) return aIn === bIn;
  if (aIn === aOut) return bIn <= aIn && aIn < bOut;
  if (bIn === bOut) return aIn <= bIn && bIn < aOut;
  return aIn < bOut && bIn < aOut;
}

export function recalcRackGuestAccommodationFinancials(
  guest: Reservation,
  nextDailyRatesEUR: Record<string, string>,
  eurRate: number
): Pick<Reservation, "dailyRatesEUR" | "totalAmount" | "paymentStatus"> {
  const sumEUR = Object.values(nextDailyRatesEUR).reduce(
    (acc, v) => acc + (Number(v) || 0),
    0
  );
  const extraPostsSum = (guest.extraCharges || [])
    .filter((c) => !c.isPayment && !c.voided && Number(c.amount) > 0)
    .reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
  const nextTotal = Math.round(sumEUR * (eurRate || 37.5) + extraPostsSum);
  const paid = Number(guest.paidAmount) || 0;
  const nextStatus: PaymentStatus =
    paid >= nextTotal && nextTotal > 0
      ? "ODENDI"
      : paid > 0
        ? "KISMI_ODENDI"
        : "ODENMEDI";
  return {
    dailyRatesEUR: nextDailyRatesEUR,
    totalAmount: nextTotal,
    paymentStatus: nextStatus,
  };
}

export function renderAccommodationTypeBadge(accommodationType?: AccommodationType) {
  const norm = normalizeAccommodationType(accommodationType);
  if (norm === "DAY_USE") {
    return (
      <span
        title="DAY USE (Aynı Gün Giriş-Çıkış)"
        className="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-100 border border-cyan-300 text-cyan-900 text-[10px] font-extrabold tracking-wide"
      >
        DAY USE
      </span>
    );
  }
  if (norm === "COMPLEMENTARY" || norm === "FULL_COMPLEMENTARY") {
    return (
      <span
        title={getAccommodationTypeLabel(norm)}
        className="inline-flex items-center px-1.5 py-0.5 rounded bg-violet-100 border border-violet-300 text-violet-900 text-[10px] font-extrabold tracking-wide"
      >
        COMP
      </span>
    );
  }
  if (norm === "AGENCY_DISCOUNTED") {
    return (
      <span
        title="AGENCY DISCOUNTED"
        className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold tracking-wide"
      >
        AGENCY DISC.
      </span>
    );
  }
  return null;
}

export function generateDefaultDailyRates(
  checkIn: string,
  checkOut: string,
  defaultRate: number = 69,
  accommodationType?: AccommodationType
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!checkIn || !checkOut) return result;
  const effectiveRate = isComplementaryAccommodation(accommodationType) ? 0 : defaultRate;
  if (isDayUseAccommodation(accommodationType) && checkIn === checkOut) {
    result[checkIn] = String(effectiveRate);
    return result;
  }
  const start = parseISOLocal(checkIn);
  const end = parseISOLocal(checkOut);
  const curr = new Date(start.getTime());
  while (curr < end) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, "0");
    const d = String(curr.getDate()).padStart(2, "0");
    result[`${y}-${m}-${d}`] = String(effectiveRate);
    curr.setDate(curr.getDate() + 1);
  }
  return result;
}

export function formatNowTimestamp(businessDateISO?: string): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  if (businessDateISO && /^\d{4}-\d{2}-\d{2}$/.test(businessDateISO)) {
    return `${formatTrDate(businessDateISO)} · ${hh}:${mm}:${ss}`;
  }
  const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const d = now.getDate();
  const m = months[now.getMonth()];
  const y = now.getFullYear();
  return `${d} ${m} ${y} · ${hh}:${mm}:${ss}`;
}

// ============================================================================
// 4. ORTAK REZERVASYON KARTI (RESERVATION & ARRIVALS İÇİN BİREBİR AYNI)
// ============================================================================
import {
  ReservationCardModal
} from "./components/ReservationCardModal";

// ============================================================================
// 5. ANA UYGULAMA: DeCAMONDO BOSPHORUS PMS (CLOUD FIRESTORE REAL-TIME)
// ============================================================================
export function getLocalTodayISO() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function DecamondoBosphorusPmsInner() {
  const isMobileFieldViewport = useIsMobileViewport(767);
  const ctx = useDecamondoPmsController();
  const [profilesSubTab, setProfilesSubTab] = React.useState<"PRF" | "CRM">("PRF");
  const {
    activeInhouseRoomRequests,
    activeModule,
    activeRateType,
    activeRolePerms,
    archivedRoomRequests,
    auditLogs,
    authBusy,
    authError,
    authReady,
    bannerMsg,
    categories,
    channelConfigs,
    computeActiveRatesMap,
    currentUser,
    currentUserRole,
    dailyRateLogs,
    dateFilter,
    deleteSingleRoomNoteForRoom,
    dismissedTeknikAlertSig,
    dragOverRoomNumber,
    draggedHeaderItem,
    draggedInhouseResId,
    dueOutPaymentInputs,
    eodReports,
    exchangeRates,
    expandedGroupIds,
    filteredTableRows,
    financialSummary,
    firestoreLoaded,
    getCategoryBadgeCode,
    getCategoryName,
    getEffectiveCheckInRatesForRes,
    getRackDisplayStatus,
    groupReservationsList,
    guestHistoryOpen,
    guestHistoryQuery,
    guestProfiles,
    handleBulkCheckOut,
    handleBulkMarkRoomsClean,
    handleCancelReservation,
    handleChangeActiveRateType,
    handleCheckIn,
    handleCheckOut,
    handleDeleteGuestProfile,
    handleDeleteLostFoundItem,
    handleDeleteMaintenanceTask,
    handleDeletePosCatalogItem,
    handleDeleteRatePlan,
    handleDropInhouseRackRoomChange,
    handleDropOnColumn,
    handleDropOnItem,
    handleExtendStayOneNight,
    handleGoogleLogin,
    handleMarkNoShow,
    handleModuleChange,
    handleMoveReservationAndDates,
    handleMoveReservationRoomOnly,
    handleOpenCheckedOutOperationCard,
    handleOpenRackCard,
    handlePersistRoomGuests,
    handlePostPosOrderToRoom,
    handlePostRoomCharge,
    handleRecordRateChange,
    handleRefreshTcmbRates,
    handleResizeReservationDates,
    handleRollbackEndOfDay,
    handleSaveChannelConfig,
    handleSaveGuestProfile,
    handleSaveLostFoundItem,
    handleSaveMaintenanceTask,
    handleSavePosCatalogItem,
    handleSaveRackCheckInPayment,
    handleSaveRatePlan,
    handleSaveReservation,
    handleSaveRolePermissions,
    handleSaveShiftReconciliation,
    handleSetRoomPhysicalStatus,
    handleSimulateWebhook,
    handleSyncChannel,
    handleToggleRoomDirty,
    handleToggleRoomLock,
    handleUndoCheckIn,
    handleUndoCheckOut,
    handleUpdateRoomChangeReason,
    headerCols,
    historyPanelRoomNumber,
    historyStayModalRes,
    hkActionableCount,
    isAuthorizedStaff,
    isClosingDay,
    isFetchingRates,
    isPrimaryAdmin,
    isRollingBackEod,
    isSubmittingBulkCheckOut,
    lostFoundItems,
    maintenanceTasks,
    moduleCounts,
    nextBusinessDate,
    nowMs,
    onlyDirtyRack,
    onlyLockedRack,
    onlyMultiRoom,
    onlyOverdueTeknikRack,
    openEarlyCheckOutModal,
    openRequestsTotalCount,
    openRoomPhysicalStatusModal,
    otaWebhookLogs,
    overdueTeknikAlerts,
    overdueTeknikRoomsMap,
    overdueTeknikSig,
    pastStatusFilter,
    paymentFilter,
    posCatalog,
    rackFilter,
    rackModalMode,
    rackOperationDraft,
    rackPaymentDrafts,
    rackSearchQuery,
    rackSortBy,
    rackStats,
    ratePlans,
    ratesMeta,
    receiptModalRes,
    renderSortIcon,
    resModal,
    reservations,
    resolvedReservations,
    rolePermissions,
    rolesLoaded,
    roomChangeLogs,
    roomGuestsModalResId,
    roomRequests,
    roomStatusLogs,
    rooms,
    saveRoomNoteForRoom,
    savingRackPaymentId,
    searchQuery,
    selectedDueOutIds,
    selectedEodReportId,
    setActiveModule,
    setBannerMsg,
    setCategories,
    setCurrentUserRole,
    setDateFilter,
    setDismissedTeknikAlertSig,
    setDragOverRoomNumber,
    setDraggedHeaderItem,
    setDraggedInhouseResId,
    setDueOutPaymentInputs,
    setEodSyncError,
    setEodSyncLog,
    setErrorPopup,
    setExpandedGroupIds,
    setGuestHistoryOpen,
    setGuestHistoryQuery,
    setHistoryPanelRoomNumber,
    setHistoryStayModalRes,
    setIsEodModalOpen,
    setOnlyDirtyRack,
    setOnlyLockedRack,
    setOnlyMultiRoom,
    setOnlyOverdueTeknikRack,
    setPastStatusFilter,
    setPaymentFilter,
    setRackFilter,
    setRackPaymentDrafts,
    setRackSearchQuery,
    setRackSortBy,
    setReceiptFolioScope,
    setReceiptHeaderMode,
    setReceiptModalRes,
    setReceiptSplitTarget,
    setResModal,
    setRoomGuestsModalResId,
    setSearchQuery,
    setSelectedDueOutIds,
    setSelectedEodReportId,
    shiftReconciliations,
    showExtraModules,
    staffAssignments,
    staffOwnerEmail,
    systemToday,
    tcmbRatesTable,
    toggleRoomNoteSolvedForRoom,
    toggleSort,
  } = ctx;

React.useEffect(() => {
    if (
      currentUserRole === "HOUSEKEEPING" &&
      !["HOUSEKEEPING", "RAPORLAR", "TALEPLER", "LOST_AND_FOUND"].includes(activeModule)) { setActiveModule("HOUSEKEEPING"); } if (currentUserRole === "TECHNICIAN" && !["TEKNIK_SERVIS", "TALEPLER", "RAPORLAR"].includes(activeModule)
    ) {
      setActiveModule("HOUSEKEEPING");
    }
  }, [currentUserRole, activeModule, setActiveModule]);
  React.useEffect(() => {
    const validMods = new Set(["HOUSEKEEPING", "TEKNIK_SERVIS", "TALEPLER", "RAPORLAR", "LOST_AND_FOUND"]);
    const applyModule = (raw: unknown) => {
      const mod = String(raw || "").trim().toUpperCase();
      if (!validMods.has(mod)) return;
      setActiveModule(mod as never);
      try {
        const u = new URL(window.location.href);
        if (u.searchParams.has("module")) {
          u.searchParams.delete("module");
          window.history.replaceState({}, "", u.pathname + (u.search ? u.search : ""));
        }
      } catch {}
    };
    try {
      const initialMod = new URLSearchParams(window.location.search).get("module");
      if (initialMod) applyModule(initialMod);
    } catch {}
    const onSwMsg = (ev: MessageEvent) => {
      if (ev && ev.data && ev.data.type === "HK_OPEN_MODULE") applyModule(ev.data.module);
    };
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMsg);
      return () => navigator.serviceWorker.removeEventListener("message", onSwMsg);
    }
  }, [currentUserRole, setActiveModule]);

  const hkAlertQueue: unknown[] = []; const playHkToneAndVibrate = () => { try { if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate([120, 60, 120]); const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (AC) { const ctx = new AC(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); osc.frequency.value = 880; gain.gain.value = 0.05; osc.start(); osc.stop(ctx.currentTime + 0.14); } } catch {} }; const [hkPushStatus, setHkPushStatus] = React.useState<string>(""); const registerHkPushSubscription = React.useCallback(async () => { try { if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setHkPushStatus("Tarayici Push desteklemiyor"); return; } const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission(); if (perm !== "granted") { setHkPushStatus("Bildirim izni verilmedi"); return; } const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; const raw = atob(("BNpuC_E3rSeWZJdRS3Ec_MX85cvOaI0yZei4Vfd3gkIbwvBR7I94ijMvQA7DhJxETp_-ofn8Mw7POpWnG6CDDaE" + "=".repeat((4 - "BNpuC_E3rSeWZJdRS3Ec_MX85cvOaI0yZei4Vfd3gkIbwvBR7I94ijMvQA7DhJxETp_-ofn8Mw7POpWnG6CDDaE".length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")); const keyArr = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) keyArr[i] = raw.charCodeAt(i); let sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyArr }); const subJson = sub.toJSON(); if (!subJson || !subJson.endpoint) return; const docId = "hk_" + btoa(subJson.endpoint).replace(/[^a-zA-Z0-9]/g, "").slice(-36); await setDoc(doc(db, "hk_push_subscriptions", docId), { active: true, role: "HOUSEKEEPING", subscription: subJson, userAgent: navigator.userAgent || "", updatedAt: serverTimestamp() }, { merge: true }); setHkPushStatus("Bildirim Aktif"); } catch (err) { setHkPushStatus("Push Hata: " + (err instanceof Error ? err.message : String(err))); } }, []); React.useEffect(() => { if (currentUserRole === "HOUSEKEEPING") { void registerHkPushSubscription(); } }, [currentUserRole, registerHkPushSubscription]); const [techPushStatus, setTechPushStatus] = React.useState<string>(""); const [techNoteDrafts, setTechNoteDrafts] = React.useState<Record<string, string>>({}); const registerTechPushSubscription = React.useCallback(async () => { try { if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setTechPushStatus("Tarayici Push desteklemiyor"); return; } const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission(); if (perm !== "granted") { setTechPushStatus("Bildirim izni verilmedi"); return; } const reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; const raw = atob(("BNpuC_E3rSeWZJdRS3Ec_MX85cvOaI0yZei4Vfd3gkIbwvBR7I94ijMvQA7DhJxETp_-ofn8Mw7POpWnG6CDDaE" + "=".repeat((4 - "BNpuC_E3rSeWZJdRS3Ec_MX85cvOaI0yZei4Vfd3gkIbwvBR7I94ijMvQA7DhJxETp_-ofn8Mw7POpWnG6CDDaE".length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")); const keyArr = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) keyArr[i] = raw.charCodeAt(i); let sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyArr }); const subJson = sub.toJSON(); if (!subJson || !subJson.endpoint) return; const docId = "tech_" + btoa(subJson.endpoint).replace(/[^a-zA-Z0-9]/g, "").slice(-36); await setDoc(doc(db, "tech_push_subscriptions", docId), { active: true, role: "TECHNICIAN", subscription: subJson, userAgent: navigator.userAgent || "", updatedAt: serverTimestamp() }, { merge: true }); setTechPushStatus("Bildirim Aktif"); } catch (err) { setTechPushStatus("Push Hata: " + (err instanceof Error ? err.message : String(err))); } }, []); React.useEffect(() => { if (currentUserRole === "TECHNICIAN") { void registerTechPushSubscription(); } }, [currentUserRole, registerTechPushSubscription]); const [isFieldTasksMode, setIsFieldTasksMode] = React.useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "field-tasks") return true;
    return window.innerWidth <= 768;
  });

  const [isProfileModalOpen, setIsProfileModalOpen] = React.useState<boolean>(true);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = React.useState<boolean>(false);
  const [isApkPhoneMode, setIsApkPhoneMode] = React.useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("apk") === "1") return true;
    if (params.get("google") === "1") return false;
    const host = window.location.hostname || "";
    const isLocalIp = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    return isLocalIp;
  });

  const syncedLegacyNotesRef = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    if (!currentUser || currentUser.isAnonymous) return;
    const creatorLabel =
      currentUser.displayName || currentUser.email?.split("@")[0] || "Resepsiyon";

    Object.entries(activeInhouseRoomRequests || {}).forEach(([docKey, req]) => {
      if (!req) return;
      const roomNo = String((req as any).roomNumber || docKey);
      const isOccupied = reservations.some(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNo
      );
      const occLabel = isOccupied ? "Dolu" : "Boş";

      const hkList = Array.isArray(req.hkNotes) ? req.hkNotes : [];
      hkList.forEach((n) => {
        const key = `hk_${roomNo}_${n.id}_${Boolean(n.solved)}`;
        if (syncedLegacyNotesRef.current.has(key)) return;
        syncedLegacyNotesRef.current.add(key);
        void syncRoomNoteToHkTicket({
          roomNumber: roomNo,
          noteId: n.id,
          text: n.text,
          solved: Boolean(n.solved),
          occupancyLabel: occLabel,
          creatorName: creatorLabel,
        }).catch(() => {});
      });

      const techList = Array.isArray(req.teknikNotes) ? req.teknikNotes : [];
      techList.forEach((n) => {
        const key = `tech_${roomNo}_${n.id}_${Boolean(n.solved)}`;
        if (syncedLegacyNotesRef.current.has(key)) return;
        syncedLegacyNotesRef.current.add(key);
        void syncRoomNoteToTechTicket({
          roomNumber: roomNo,
          noteId: n.id,
          text: n.text,
          solved: Boolean(n.solved),
          occupancyLabel: occLabel,
          creatorName: creatorLabel,
        }).catch(() => {});
      });
    });

    rooms.forEach((rm) => {
      if (!rm.isDirty) return;
      const key = `dirty_${rm.roomNumber}`;
      if (syncedLegacyNotesRef.current.has(key)) return;
      syncedLegacyNotesRef.current.add(key);
      const isOccupied = reservations.some(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === rm.roomNumber
      );
      void syncRoomNoteToHkTicket({
        roomNumber: rm.roomNumber,
        noteId: "dirty_room",
        text: "Oda kirli — temizlik bekliyor",
        solved: false,
        occupancyLabel: isOccupied ? "Dolu" : "Boş",
        creatorName: "PMS Oda Rack",
      }).catch(() => {});
    });
  }, [currentUser, activeInhouseRoomRequests, rooms, reservations]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--pms-surface-bg)] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-300 rounded-lg shadow-md px-6 py-5 flex items-center gap-3 text-xs font-bold text-slate-700">
          <Clock className="w-4 h-4 text-sky-600 animate-spin" />
          <span>DeCamondo Bosphorus Hotel PMS · Cloud Firestore bağlantısı hazırlanıyor...</span>
        </div>
      </div>
    );
  }

  if (isApkPhoneMode || currentUser?.isAnonymous) {
    return (
      <PhoneSubscriberPortal
        onBackToGoogleLogin={() => {
          if (currentUser?.isAnonymous) {
            void signOut(auth);
          }
          setIsApkPhoneMode(false);
        }}
      />
    );
  }

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[var(--pms-surface-bg)] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-300 rounded-lg shadow-xl max-w-md w-full overflow-hidden">
          <div className="bg-[var(--pms-header-bg)] text-[var(--pms-header-text)] px-5 py-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <BedDouble className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="font-extrabold text-base tracking-tight flex items-center gap-2">
                <span>DeCamondo Bosphorus Hotel PMS</span>
                <img
                  src="/decamondo-logo.png"
                  alt="DeCamondo Logo"
                  className="h-7 w-auto object-contain bg-white rounded px-1.5 py-0.5 shrink-0"
                />
              </h1>
              <p className="text-[11px] text-slate-300">
                Cloud Firestore Gerçek Zamanlı Otel Operasyon Sistemi
              </p>
            </div>
          </div>

          <div className="p-5 flex flex-col gap-4 text-xs text-slate-700">
            <p className="leading-relaxed">
              <strong>reservations</strong>, <strong>rooms</strong> ve{" "}
              <strong>room_requests</strong> koleksiyonlarını gerçek zamanlı (
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">onSnapshot</code>)
              senkronize etmek için Google hesabınızla oturum açın.
            </p>

            {authError && (
              <div className="p-2.5 rounded bg-rose-50 border border-rose-300 text-rose-800 font-semibold">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{authBusy ? "Oturum Açılıyor..." : "Google ile Giriş Yap"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsApkPhoneMode(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-xs cursor-pointer"
            >
              <span>APK / Telefon Numarası ile Giriş (Google İzni Gerekmez)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (rolesLoaded && !isAuthorizedStaff) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white border border-rose-300 rounded-xl shadow-xl max-w-md w-full overflow-hidden">
          <div className="bg-rose-700 text-white px-5 py-4 flex items-center gap-3">
            <Lock className="w-5 h-5 text-rose-200 shrink-0" />
            <div>
              <h1 className="font-extrabold text-sm uppercase">Yetkisiz Kullanici</h1>
              <p className="text-[11px] text-rose-100">DeCamondo Bosphorus Hotel PMS Erişim Kontrolü</p>
            </div>
          </div>
          <div className="p-5 flex flex-col gap-4 text-xs text-slate-700">
            <p className="font-semibold leading-relaxed">
              Oturum actiginiz <strong className="font-mono text-slate-900">{currentUser.email}</strong> hesabi henuz sistemde yetkilendirilmemis. Yoneticinizden e-posta adresinizi <strong>Ayarlar &gt; Personel &amp; Yetki Yonetimi</strong> bolumunden tanimlamasini isteyin.
            </p>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-slate-900 text-white font-extrabold text-xs cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cikis Yap / Farkli Google Hesabi Sec</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const urlMobileParam =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("mobile")?.toLowerCase()
      : null;
  const forceMobileApp = urlMobileParam === "hk" || urlMobileParam === "tech";

  if (
    currentUser &&
    (forceMobileApp ||
      (isMobileFieldViewport &&
        (isFieldTasksMode ||
          currentUserRole === "HOUSEKEEPING" ||
          currentUserRole === "TECHNICIAN" ||
          activeModule === "HOUSEKEEPING" ||
          activeModule === "TEKNIK_SERVIS")))
  ) {
    const resolvedMobileRole =
      urlMobileParam === "tech" ||
      currentUserRole === "TECHNICIAN" ||
      activeModule === "TEKNIK_SERVIS"
        ? "TECHNICIAN"
        : "HOUSEKEEPING";
    return (
      <MobileFieldApp
        staffName={currentUser.displayName || currentUser.email || resolvedMobileRole}
        staffPhone={currentUser.email || ""}
        staffRole={resolvedMobileRole}
        channels={resolvedMobileRole === "TECHNICIAN" ? ["TECH", "HK"] : ["HK", "TECH"]}
        rooms={rooms}
        onLogout={() => {
          if (forceMobileApp) {
            window.location.href = "/";
          } else {
            void handleSignOut();
          }
        }}
      />
    );
  }

  if (isFieldTasksMode) {
    return (
      <MobileFieldTasksView
        rooms={rooms}
        roomRequests={activeInhouseRoomRequests}
        maintenanceTasks={maintenanceTasks}
        onToggleNoteSolved={toggleRoomNoteSolvedForRoom}
        onToggleRoomClean={(rm) => handleToggleRoomDirty(rm.roomNumber)}
        onCompleteMaintenanceTask={(task) =>
          handleSaveMaintenanceTask({
            ...task,
            status: "COMPLETED",
          })
        }
        onExitMobileView={() => setIsFieldTasksMode(false)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--pms-surface-bg)] text-slate-900 flex flex-col transition-colors relative overflow-x-hidden">
      {/* İLK AÇILIŞ KULLANICI PROFİLİ SEÇİM POP-UP'I (ARKA PLAN BLUR) */}
      {isPrimaryAdmin && isProfileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Kullanıcı Profili Seçimi"
          className="fixed inset-0 z-[10000] bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4 no-print"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
                <UserCog className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold tracking-wide">
                  Kullanıcı Profili Seçin
                </h2>
                <p className="text-[11px] text-slate-300">
                  DeCamondo Bosphorus Hotel PMS — Devam etmek için profil seçin
                </p>
              </div>
            </div>

            <div className="p-4 flex flex-col gap-2.5">
              {(
                [
                  {
                    role: "REZERVASYON" as UserRole,
                    title: USER_ROLES.REZERVASYON.label,
                    desc: "Tüm modüller, fiyat kampanyaları ve kanal yöneticisi",
                    accent: "hover:border-violet-400 hover:bg-violet-50/70",
                  },
                  {
                    role: "RECEPTION" as UserRole,
                    title: USER_ROLES.RECEPTION.label,
                    desc: "Ön büro, rezervasyon, check-in/out ve folyolar",
                    accent: "hover:border-sky-400 hover:bg-sky-50/70",
                  },
                  {
                    role: "HOUSEKEEPING" as UserRole,
                    title: USER_ROLES.HOUSEKEEPING.label,
                    desc: "Kat hizmetleri, temizlik ve oda talepleri",
                    accent: "hover:border-emerald-400 hover:bg-emerald-50/70",
                  },
                  {
                    role: "TECHNICIAN" as UserRole,
                    title: USER_ROLES.TECHNICIAN.label,
                    desc: "Arıza, bakım ve OOO / satışa kapalı odalar",
                    accent: "hover:border-amber-400 hover:bg-amber-50/70",
                  },
                ]
              ).map((opt) => (
                <button
                  key={opt.role}
                  type="button"
                  onClick={() => {
                    setCurrentUserRole(opt.role);
                    if (opt.role === "HOUSEKEEPING") {
                      setActiveModule("HOUSEKEEPING");
                    } else if (opt.role === "TECHNICIAN") {
                      setActiveModule("TEKNIK_SERVIS");
                    } else {
                      setActiveModule("DASHBOARD");
                    }
                    setIsProfileModalOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 rounded-xl border-2 border-slate-200 bg-white transition-all cursor-pointer flex items-center justify-between gap-3 ${opt.accent}`}
                >
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {opt.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {opt.desc}
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-slate-400">→</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ÜST GEZİNTİ ÇUBUĞU — TEK BİRLEŞİK SÜRÜKLE-BIRAK ÇUBUĞU */}
      {(currentUserRole === "HOUSEKEEPING" || currentUserRole === "TECHNICIAN") ? (<FieldDepartmentShell role={currentUserRole} activeModule={activeModule} setActiveModule={handleModuleChange} systemToday={systemToday} formatTrDate={formatTrDate} isPrimaryAdmin={isPrimaryAdmin} onSwitchRole={(r: any) => { setCurrentUserRole(r); if (r === "HOUSEKEEPING") setActiveModule("HOUSEKEEPING"); if (r === "TECHNICIAN") setActiveModule("TEKNIK_SERVIS"); }} onLogout={() => void signOut(auth)} techPushStatus={techPushStatus} onEnableTechPush={() => void registerTechPushSubscription()} openTechCount={Object.values(roomRequests || {}).filter((r: any) => r && (String(r.teknik || "").trim() || (Array.isArray(r.teknikNotes) && r.teknikNotes.some((n: any) => !n?.solved)))).length} dirtyRoomCount={rooms.filter((r) => r.hkStatus === "DIRTY").length} openRequestCount={Object.values(roomRequests || {}).filter((r: any) => r && (String(r.hk || "").trim() || String(r.teknik || "").trim())).length} />) : (<header className="pms-futuristic-header text-slate-100 px-4 lg:px-6 py-3 no-print transition-colors">
      {currentUserRole === 'HOUSEKEEPING' && (
        <style>{`@media (max-width: 767px) { .hkMobileCleanHeader ~ * .overflow-x-auto .hkMobileCleanHeader ~ * .pms-desktop-only, .hkMobileCleanHeader ~ * [data-desktop-only='true'] { display: none !important; } .hkMobileCleanHeader ~ * { max-width: 100vw !important; overflow-x: hidden !important; padding-bottom: 5.25rem !important; } }`}</style>
      )}
      {currentUserRole === 'HOUSEKEEPING' && (
        <div className="hkMobileCleanHeader md:hidden sticky top-0 z-[9980] bg-slate-900 text-white border-b border-slate-700 px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 leading-none">Housekeeping Departmani</div>
            <div className="text-sm font-extrabold truncate leading-tight mt-0.5">{activeModule === 'HOUSEKEEPING' ? 'HK Odalar' : activeModule === 'LOST_AND_FOUND' ? 'Kayip Esya' : activeModule}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hkAlertQueue.length > 0 && (
              <span className="px-2 py-1 rounded-md bg-amber-500 text-slate-950 font-black text-[11px]">{hkAlertQueue.length} Uyari</span>
            )}
            <button type="button" onClick={() => playHkToneAndVibrate()} className="px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-600 text-slate-100 font-bold text-[11px] cursor-pointer">Ses Test</button>
          </div>
        </div>
      )}

        <div className="w-full max-w-none mx-auto flex flex-col gap-3">
          {/* Üst Satır: Marka ve Sistem Bilgileri */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[var(--pms-radius)] bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center">
                  <BedDouble className="w-4 h-4 text-cyan-300" />
                </div>
                <span className="font-extrabold text-base tracking-tight whitespace-nowrap flex items-center gap-2 text-slate-100"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-7 w-auto object-contain bg-white rounded px-1.5 py-0.5 shrink-0 shadow-xs" /></span>
              </div>
              <span className="text-cyan-400/30 hidden sm:inline">|</span>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-cyan-300" />
                <span>{formatTrDate(systemToday)}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-cyan-200/80">20 Oda / 4 Kat</span>
              </div>
              {(currentUserRole === "HOUSEKEEPING" || currentUserRole === "TECHNICIAN") ? (<FieldDepartmentShell role={currentUserRole} activeModule={activeModule} setActiveModule={handleModuleChange} systemToday={systemToday} formatTrDate={formatTrDate} isPrimaryAdmin={isPrimaryAdmin} onSwitchRole={(r: any) => { setCurrentUserRole(r); if (r === "HOUSEKEEPING") setActiveModule("HOUSEKEEPING"); if (r === "TECHNICIAN") setActiveModule("TEKNIK_SERVIS"); }} onLogout={() => void signOut(auth)} techPushStatus={techPushStatus} onEnableTechPush={() => void registerTechPushSubscription()} openTechCount={Object.values(roomRequests || {}).filter((r: any) => r && (String(r.teknik || "").trim() || (Array.isArray(r.teknikNotes) && r.teknikNotes.some((n: any) => !n?.solved)))).length} dirtyRoomCount={rooms.filter((r) => r.hkStatus === "DIRTY").length} openRequestCount={Object.values(roomRequests || {}).filter((r: any) => r && (String(r.hk || "").trim() || String(r.teknik || "").trim())).length} />) : (<><button
                type="button"
                onClick={() => { if (isPrimaryAdmin) setIsProfileModalOpen(true); }}
                title={isPrimaryAdmin ? "Kullanıcı profilini değiştir" : undefined}
                className={`flex items-center gap-1.5 bg-slate-900/90 border rounded-md px-2.5 py-1 ${
                  currentUserRole === "HOUSEKEEPING"
                    ? "border-[#90B780]"
                    : currentUserRole === "TECHNICIAN"
                      ? "border-[#B7E6EC]"
                      : "border-[#F3E083]/70"
                } ${isPrimaryAdmin ? "hover:bg-slate-800 cursor-pointer" : ""}`}
              >
                <UserCog
                  className={`w-3.5 h-3.5 shrink-0 ${
                    currentUserRole === "HOUSEKEEPING"
                      ? "text-[#90B780]"
                      : currentUserRole === "TECHNICIAN"
                        ? "text-[#B7E6EC]"
                        : "text-[#F3E083]"
                  }`}
                />
                <span
                  className={`text-xs font-extrabold ${
                    currentUserRole === "HOUSEKEEPING"
                      ? "text-[#90B780]"
                      : currentUserRole === "TECHNICIAN"
                        ? "text-[#B7E6EC]"
                        : "text-[#F3E083]"
                  }`}
                >
                  {USER_ROLES[currentUserRole]?.label || currentUserRole}
                </span>
              </button>
              <HeaderNotificationBell
                currentUserRole={currentUserRole}
                actorName={currentUser?.displayName || USER_ROLES[currentUserRole]?.label || currentUserRole}
                onNavigateItem={(item) => {
                  if (
                    item.eventType === "TICKET_CREATED" ||
                    item.eventType === "TICKET_MESSAGE_ADDED" ||
                    item.eventType === "TICKET_STATUS_CHANGED"
                  ) {
                    handleModuleChange("TALEPLER");
                  } else if (item.eventType === "LOST_AND_FOUND_LOGGED") {
                    handleModuleChange("LOST_AND_FOUND");
                  } else {
                    handleModuleChange("INHOUSE_RACK");
                  }
                }}
              />
        </>)}
            </div>
          </div>

          {/* 6 Kategorize Sütunlu Üst Çubuk - Sürükle Bırak ve Dikey Dizilim */}
          {(() => {
            const allCols = [
              { key: "col1", title: "Siyah", bg: "bg-black" },
              { key: "col2", title: "Koyu Slate", bg: "bg-[#1e293b]" },
              { key: "col3", title: "Gri", bg: "bg-[#4a4a4a]" },
              { key: "col4", title: "Antrasit", bg: "bg-[#1e2229]" },
              { key: "col5", title: "Koyu Çelik", bg: "bg-[#2b3440]" },
              { key: "col6", title: "Koyu Bej", bg: "bg-[#4a4036]" },
            ] as const;
            const filterColItems = (colKey: (typeof allCols)[number]["key"]) => {
              if (!Object.values(headerCols).flat().includes("TEKNIK_SERVIS") && colKey === "col4") headerCols.col4.push("TEKNIK_SERVIS");
              return headerCols[colKey].filter((id) => {
                if (currentUserRole === "HOUSEKEEPING") return ["HOUSEKEEPING", "RAPORLAR", "TALEPLER", "LOST_AND_FOUND", "LOGOUT"].includes(id);
                if (currentUserRole === "TECHNICIAN") return ["TEKNIK_SERVIS", "TALEPLER", "RAPORLAR", "LOGOUT"].includes(id);
                if ((id === "RATE_PLANS" || id === "CHANNEL_MANAGER") && currentUserRole !== "REZERVASYON") return false;
                if (!isPrimaryAdmin && id === "SETTINGS") return false;
                if (!activeRolePerms.canRunEndOfDay && id === "END_OF_DAY") return false;
                return true;
              });
            };
            const visibleCols = allCols.filter((c) => c.key !== "col6" || isPrimaryAdmin || filterColItems("col6").length > 0);
            return (
          <div className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 ${visibleCols.length === 6 ? "lg:grid-cols-6" : "lg:grid-cols-5"} rounded-[var(--pms-radius)] border border-cyan-500/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden bg-[#060b16]`}>
            {visibleCols.map((colMeta, cIdx, arr) => {
              const colItems = filterColItems(colMeta.key);
              return (
                <div
                  key={colMeta.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnColumn(colMeta.key)}
                  className={`flex flex-col gap-1.5 p-2 ${colMeta.bg} ${
                    cIdx < arr.length - 1 ? "border-b lg:border-b-0 border-r border-cyan-500/15" : ""
                  } min-h-[60px] transition-all`}
                >
                  {colItems.map((itemId) => {
                    const isModule = [
                      "DASHBOARD",
                      "RESERVATION",
                      "ARRIVALS",
                      "INHOUSE_RACK",
                      "DUE_OUTS",
                      "CHECKED_OUT",
                      "ROOM_CHANGE",
                      "END_OF_DAY",
                      "SETTINGS",
                      "SHIFT_HANDOVER",
                      "RAPORLAR",
                      "TALEPLER",
                      "HOUSEKEEPING",
                      "TEKNIK_SERVIS",
                      "GUEST_CRM",
                      "LOST_AND_FOUND",
                      "MINIBAR_POS",
                      "RATE_PLANS",
                      "CHANNEL_MANAGER",
                      "KASA",
                    ].includes(itemId);

                    const itemWrapperProps = {
                      draggable: true,
                      onDragStart: (e: React.DragEvent) => {
                        setDraggedHeaderItem({ id: itemId, fromCol: colMeta.key });
                        e.dataTransfer.setData("text/plain", itemId);
                      },
                      onDragOver: (e: React.DragEvent) => e.preventDefault(),
                      onDrop: (e: React.DragEvent) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleDropOnItem(itemId, colMeta.key);
                      },
                      className: `transition-all cursor-grab active:cursor-grabbing w-full ${
                        draggedHeaderItem?.id === itemId ? "opacity-40" : ""
                      }`,
                      title: "Sürükleyip bırakarak yerini değiştirebilirsiniz",
                    };

                    if (isModule) {
                      const modKey = itemId as MainModule;
                      const cfg: Record<MainModule, { label: string; icon: React.ReactNode; count?: number | string }> = {
                        DASHBOARD: { label: "DASHBOARD", icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
                        RESERVATION: { label: "RESERVATION", icon: <Calendar className="w-3.5 h-3.5" />, count: moduleCounts.totalRes },
                        ARRIVALS: { label: "ARRIVALS", icon: <LogIn className="w-3.5 h-3.5" />, count: moduleCounts.arrivalsPending },
                        INHOUSE_RACK: { label: "INHOUSE / RACK", icon: <Grid className="w-3.5 h-3.5" />, count: moduleCounts.inhouseActive },
                        DUE_OUTS: { label: "DUE OUTS", icon: <LogOut className="w-3.5 h-3.5" />, count: moduleCounts.dueOutsPending },
                        CHECKED_OUT: { label: "CHECKED OUT", icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />, count: reservations.filter((r) => r.lifecycle === "CHECKED_OUT").length },
                        ROOM_CHANGE: { label: "ODA & TAKVİM", icon: <CalendarDays className="w-3.5 h-3.5 text-sky-400" /> },
                        END_OF_DAY: { label: "END OF DAY", icon: <Moon className="w-3.5 h-3.5" /> },
                        SETTINGS: { label: "AYARLAR (SETTINGS)", icon: <UserCog className="w-3.5 h-3.5 text-amber-300" /> },
                        SHIFT_HANDOVER: { label: "SHIFT HANDOVER", icon: <ClipboardList className="w-3.5 h-3.5 text-indigo-400" /> },
                        RAPORLAR: { label: "RAPORLAR", icon: <FileText className="w-3.5 h-3.5 text-sky-300" /> },
                        TALEPLER: { label: "TALEPLER", icon: <StickyNote className="w-3.5 h-3.5 text-amber-300" />, count: openRequestsTotalCount },
                        HOUSEKEEPING: { label: "HOUSEKEEPING", icon: <ClipboardCheck className="w-3.5 h-3.5 text-emerald-300" />, count: hkActionableCount },
                        TEKNIK_SERVIS: { label: "TEKNIK SERVIS", icon: <AlertCircle className="w-3.5 h-3.5 text-sky-300" />, count: openRequestsTotalCount },
                        PROFILES: { label: "PROFILES", icon: <UserSquare2 className="w-3.5 h-3.5 text-emerald-300" /> },
                        GUEST_CRM: { label: "MİSAFİR PROFİLLERİ", icon: <UserSquare2 className="w-3.5 h-3.5 text-sky-300" />, count: moduleCounts.stayGuestProfileCount },
                        LOST_AND_FOUND: { label: "KAYIP EŞYA", icon: <PackageSearch className="w-3.5 h-3.5 text-amber-300" />, count: lostFoundItems.filter((i) => i.status === "FOUND" || i.status === "CONTACTED").length },
                        MINIBAR_POS: { label: "MİNİBAR & POS", icon: <ShoppingBag className="w-3.5 h-3.5 text-emerald-300" /> },
                        RATE_PLANS: { label: "FİYAT & KAMPANYA", icon: <Percent className="w-3.5 h-3.5 text-violet-300" />, count: ratePlans.filter((p) => p.isActive).length },
                        CHANNEL_MANAGER: { label: "KANAL YÖNETİCİSİ", icon: <Globe className="w-3.5 h-3.5 text-indigo-300" />, count: channelConfigs.filter((c) => c.isActive).length },
                        KASA: { label: "KASA", icon: <Wallet className="w-3.5 h-3.5 text-cyan-300" /> },
                      };
                      const item = cfg[modKey];
                      if (!item) return null;
                      const isActive = activeModule === modKey;
                      const isResDept = [
                        "DASHBOARD",
                        "RESERVATION",
                        "ARRIVALS",
                        "INHOUSE_RACK",
                        "DUE_OUTS",
                        "CHECKED_OUT",
                        "ROOM_CHANGE",
                        "RATE_PLANS",
                        "CHANNEL_MANAGER",
                      ].includes(modKey);
                      const activeBtnClass =
                        modKey === "HOUSEKEEPING"
                          ? "bg-[#90B780] text-slate-950 [&_svg]:!text-slate-950 border border-[#6d945e] shadow-xs"
                          : modKey === "TEKNIK_SERVIS"
                            ? "bg-[#B7E6EC] text-slate-950 [&_svg]:!text-slate-950 border border-[#6cbac6] shadow-xs"
                            : isResDept
                              ? "bg-[#F3E083] text-slate-950 [&_svg]:!text-slate-950 border border-[#cfb444] shadow-xs"
                              : "bg-[var(--pms-accent)] text-white shadow-xs";
                      return (
                        <div key={itemId} {...itemWrapperProps}>
                          <button
                            type="button"
                            onClick={() => handleModuleChange(modKey)}
                            className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-[var(--pms-radius)] text-xs font-bold whitespace-nowrap transition-all duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                              isActive
                                ? activeBtnClass
                                : "bg-white/10 text-slate-200 hover:text-white hover:bg-white/20 border border-white/10"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              {item.icon}
                              <span className="truncate">{item.label}</span>
                            </div>
                            <div className="flex items-center gap-1 ml-1 shrink-0">
                              {item.count !== undefined && (
                                <span className="font-mono text-[11px] opacity-90">({item.count})</span>
                              )}
                            </div>
                          </button>
                        </div>
                      );
                    }

                    switch (itemId) {
                      case "END_OF_DAY":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => {
                                handleModuleChange("END_OF_DAY");
                                setEodSyncLog(null);
                                setEodSyncError(null);
                                setIsEodModalOpen(true);
                              }}
                              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded bg-orange-500 hover:bg-orange-600 text-white border border-orange-400 text-xs font-extrabold tracking-wide shadow-xs cursor-pointer transition whitespace-nowrap ${
                                activeModule === "END_OF_DAY" ? "ring-2 ring-amber-200" : ""
                              }`}
                            >
                              <Moon className="w-3.5 h-3.5" />
                              <span>GÜNÜ KAPAT (END OF DAY)</span>
                            </button>
                          </div>
                        );
                      case "NEW_RESERVATION":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => setResModal({ isOpen: true, mode: "CREATE", target: null })}
                              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-md bg-[#F3E083] hover:bg-[#ebd368] text-slate-950 border border-[#cfb444] text-xs font-extrabold tracking-wide whitespace-nowrap shadow-xs cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>YENİ REZERVASYON</span>
                            </button>
                          </div>
                        );
                      case "AI_ASSISTANT":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => setIsAiAssistantOpen(true)}
                              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-md bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white border border-violet-400/50 text-xs font-extrabold tracking-wide whitespace-nowrap shadow-xs cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>YAPAY ZEKA</span>
                            </button>
                          </div>
                        );
                      default:
                        return null;
                    }
                  })}
                </div>
              );
            })}
          </div>
            );
          })()}
        </div>
      </header>)}

      {/* İSTEĞE BAĞLI EK ÖZET & HOUSEKEEPING PANELİ */}
      {showExtraModules && (
        <section className="bg-white border-b border-slate-200 px-2 sm:px-3 lg:px-4 py-3 no-print">
          <div className="w-full max-w-none mx-auto grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-slate-500 font-semibold">Toplam Rezervasyon Tutarı</div>
                <div className="text-base font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                  {financialSummary.totalExpected.toLocaleString("tr-TR")} TL
                </div>
              </div>
              <FileText className="w-5 h-5 text-slate-400" />
            </div>

            <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
              <div>
                <div className="text-emerald-700 font-semibold">Tahsil Edilen Ödeme</div>
                <div className="text-base font-extrabold text-emerald-900 font-mono tabular-nums mt-0.5">
                  {financialSummary.totalCollected.toLocaleString("tr-TR")} TL
                </div>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="p-3 rounded-md bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <div>
                <div className="text-amber-800 font-semibold">Bekleyen Bakiye</div>
                <div className="text-base font-extrabold text-amber-950 font-mono tabular-nums mt-0.5">
                  {financialSummary.totalRemaining.toLocaleString("tr-TR")} TL
                </div>
              </div>
              <Clock className="w-5 h-5 text-amber-600" />
            </div>

            <div className="p-3 rounded-md bg-sky-50/70 border border-sky-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sky-800 font-semibold">Housekeeping — Kirli Odalar</div>
                <div className="text-xs font-bold text-sky-950 truncate mt-1">
                  {financialSummary.dirtyRooms.length > 0
                    ? financialSummary.dirtyRooms.join(", ")
                    : "Tüm odalar temiz"}
                </div>
              </div>
              <Sparkles className="w-5 h-5 text-sky-600 shrink-0" />
            </div>
          </div>
        </section>
      )}

      {/* ANA İÇERİK ALANI */}
      {(() => {
        const supportsViewTransition =
          typeof document !== "undefined" && "startViewTransition" in document;
        return (
      <main
        id="pms-main-content"
        tabIndex={-1}
        key={supportsViewTransition ? undefined : activeModule}
        className={`flex-1 w-full ${activeModule === "INHOUSE_RACK" ? "max-w-none" : "max-w-[1440px]"} mx-auto px-2 sm:px-3 lg:px-4 py-4 flex flex-col gap-3 focus:outline-none ${supportsViewTransition ? "pms-module-stage" : "pms-module-fallback-enter"} ${receiptModalRes ? "no-print" : ""}`}
      >
        {!firestoreLoaded && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-md border border-sky-200 bg-sky-50 text-sky-900 text-xs font-semibold no-print">
            <Clock className="w-3.5 h-3.5 text-sky-600 animate-spin shrink-0" />
            <span>Cloud Firestore verileri (reservations, rooms, room_requests) senkronize ediliyor...</span>
          </div>
        )}

        {/* BİLDİRİM / HATA BANNERI */}
        {bannerMsg && (
          <div
            className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-md border text-xs font-semibold no-print ${
              bannerMsg.type === "error"
                ? "bg-rose-50 border-rose-300 text-rose-900"
                : "bg-sky-50 border-sky-300 text-sky-900"
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerMsg.type === "error" ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
              )}
              <span>{bannerMsg.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMsg(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        
        
        
        )}

        {/* ================================================================ */}
        {/* MODÜL 0: DASHBOARD (OPERASYONEL ÖZET & TRENDLER)                 */}
        {/* ================================================================ */}
        {activeModule === "DASHBOARD" && (
          <DashboardModule
            rooms={rooms}
            reservations={resolvedReservations}
            categories={categories}
            systemToday={systemToday}
            exchangeRates={exchangeRates}
            exchangeState={{
              bulletinDate: ratesMeta.bulletinDate,
              lastUpdatedAt: ratesMeta.updatedAt,
              activeRateType,
              rates: tcmbRatesTable,
            }}
            ratesMeta={ratesMeta}
            isFetchingRates={isFetchingRates}
            onRefreshTcmbRates={() => handleRefreshTcmbRates(true)}
            onChangeActiveRateType={handleChangeActiveRateType}
            onNavigateModule={(target) => handleModuleChange(target)}
            roomRequests={activeInhouseRoomRequests}
          />
        )}

        <ReservationTableView ctx={ctx} />
        <InhouseRackView ctx={ctx} />

        {activeModule === "RAPORLAR" && (
          <ReportsModule
            rooms={rooms}
            reservations={resolvedReservations}
            categories={categories}
            roomRequests={activeInhouseRoomRequests}
            roomChangeLogs={roomChangeLogs}
            onUpdateRoomChangeReason={handleUpdateRoomChangeReason}
            onOpenRoomOperationCard={(rmNo) => {
              const rm = rooms.find((r) => r.roomNumber === rmNo);
              if (rm) handleOpenRackCard(rm);
            }}
            systemToday={systemToday}
            formatTrDate={formatTrDate}
          />
        )}

        {activeModule === "TALEPLER" && (
          <RequestsModule
            rooms={rooms}
            reservations={resolvedReservations}
            categories={categories}
            roomRequests={activeInhouseRoomRequests}
            nowMs={nowMs}
            onCreateRequest={saveRoomNoteForRoom}
            onToggleSolved={toggleRoomNoteSolvedForRoom}
            onDeleteRequest={deleteSingleRoomNoteForRoom}
            onOpenRoomCard={(rm) => {
              handleModuleChange("INHOUSE_RACK");
              handleOpenRackCard(rm);
            }}
          />
        )}

        {activeModule === "TEKNIK_SERVIS" && (() => {
          const techRequestEntries = Object.entries(roomRequests || {}).filter(
            ([, r]: [string, any]) =>
              r &&
              (String(r.teknik || "").trim() ||
                (Array.isArray(r.teknikNotes) && r.teknikNotes.some((n: any) => !n?.solved)))
          );
          const blockedRooms = rooms.filter(
            (rm) => rm.physicalStatus === "OUT_OF_ORDER" || rm.physicalStatus === "CLOSED_TO_SALES"
          );

          return (
            <div className="flex flex-col gap-4">
              <div className="bg-[#B7E6EC] text-slate-950 border border-[#6cbac6] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#0f333b]/80">
                    Teknik Servis Departmanı
                  </div>
                  <h2 className="text-base font-extrabold">
                    TEKNİK SERVİS — Açık Arıza, Bakım &amp; OOO / Satışa Kapalı Odalar
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono font-bold">
                  <span className="px-2.5 py-1 rounded-md bg-[#0f333b] text-[#B7E6EC]">
                    Açık Talep: {techRequestEntries.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-rose-600 text-white">
                    OOO / Kapalı Oda: {blockedRooms.length}
                  </span>
                </div>
              </div>

              <TechMessagingPanel
                rooms={rooms.map((rm) => {
                  const activeRes = reservations.find(
                    (res) =>
                      res.roomNumber === rm.roomNumber &&
                      res.lifecycle === "INHOUSE"
                  );
                  const occupancyLabel = activeRes
                    ? activeRes.checkOut === systemToday
                      ? "Due Out (Çıkış Bekliyor)"
                      : "Dolu"
                    : rm.physicalStatus === "OUT_OF_ORDER"
                      ? "Arızalı (OOO)"
                      : "Boş";
                  return {
                    roomNumber: rm.roomNumber,
                    physicalStatus: rm.physicalStatus,
                    isDirty: rm.isDirty,
                    occupancyLabel,
                  };
                })}
                currentUserRole={
                  currentUserRole === "TECHNICIAN"
                    ? "TECHNICIAN"
                    : currentUserRole === "HOUSEKEEPING"
                      ? "HOUSEKEEPING"
                      : currentUserRole === "MANAGER"
                        ? "MANAGER"
                        : "RECEPTION"
                }
                currentUserName={
                  currentUser?.displayName ||
                  currentUser?.email?.split("@")[0] ||
                  "Personel"
                }
              />

              {/* 1. TEKNİK SERVİSE ÖZEL BİLDİRİM KARTLARI */}
              {techRequestEntries.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 px-1">
                    Teknik Arıza &amp; Bakım Bildirim Kartları ({techRequestEntries.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {techRequestEntries.map(([docKey, r]: [string, any]) => {
                      const rmKey = String(r.roomNumber || docKey);
                      const notesList = Array.isArray(r.teknikNotes) ? r.teknikNotes : [];
                      const draftVal = techNoteDrafts[rmKey] || "";
                      const addNote = async () => {
                        const clean = draftVal.trim();
                        if (!clean) return;
                        const nextNotes = [
                          ...notesList,
                          {
                            id: "tn_" + Date.now(),
                            text: clean,
                            createdAt: new Date().toISOString(),
                            solved: false,
                            by: "TEKNIK SERVIS",
                          },
                        ];
                        const nextMain = String(r.teknik || "").trim() || clean;
                        setTechNoteDrafts((prev) => ({ ...prev, [rmKey]: "" }));
                        await setDoc(
                          doc(db, "room_requests", String(docKey)),
                          {
                            ...r,
                            roomNumber: rmKey,
                            teknik: nextMain,
                            teknikNotes: nextNotes,
                            updatedAt: serverTimestamp(),
                          },
                          { merge: true }
                        );
                      };
                      const solveTech = async () => {
                        const closedNotes = notesList.map((n: any) =>
                          typeof n === "object" && n
                            ? { ...n, solved: true, solvedAt: new Date().toISOString() }
                            : n
                        );
                        await setDoc(
                          doc(db, "room_requests", String(docKey)),
                          {
                            ...r,
                            roomNumber: rmKey,
                            teknik: "",
                            teknikNotes: closedNotes,
                            updatedAt: serverTimestamp(),
                          },
                          { merge: true }
                        );
                      };
                      return (
                        <div
                          key={rmKey}
                          className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-0.5 rounded-md bg-sky-100 text-sky-900 font-extrabold text-xs">
                              Oda {rmKey}
                            </span>
                            <button
                              type="button"
                              onClick={() => void solveTech()}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              Arıza Çözüldü / Kapat
                            </button>
                          </div>
                          {String(r.teknik || "").trim() && (
                            <p className="text-xs font-semibold text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-100 rounded-lg p-2">
                              {String(r.teknik).trim()}
                            </p>
                          )}
                          {notesList.length > 0 && (
                            <div className="flex flex-col gap-1 max-h-28 overflow-y-auto">
                              {notesList.map((n: any, idx: number) => {
                                const txt =
                                  typeof n === "object" && n
                                    ? String(n.text || n.note || n.content || "")
                                    : String(n || "");
                                const ok = Boolean(n && typeof n === "object" && n.solved);
                                return txt.trim() ? (
                                  <div
                                    key={String((n && n.id) || idx)}
                                    className={
                                      ok
                                        ? "text-[11px] px-2 py-1 rounded border bg-emerald-50/60 border-emerald-200 text-slate-500 line-through"
                                        : "text-[11px] px-2 py-1 rounded border bg-amber-50/70 border-amber-200 text-slate-800"
                                    }
                                  >
                                    {txt}
                                  </div>
                                ) : null;
                              })}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
                            <input
                              type="text"
                              value={draftVal}
                              onChange={(e) =>
                                setTechNoteDrafts((prev) => ({
                                  ...prev,
                                  [rmKey]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void addNote();
                              }}
                              placeholder="Teknisyen notu ekle..."
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                            />
                            <button
                              type="button"
                              onClick={() => void addNote()}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                              Not Ekle
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. TEKNİK NEDENLE OUT OF ORDER & SATIŞA KAPATILMIŞ ODALAR KARTLARI */}
              {blockedRooms.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-rose-800 px-1">
                    Out Of Order (OOO) &amp; Satışa Kapatılmış Odalar ({blockedRooms.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {blockedRooms.map((rm) => {
                      const isOoo = rm.physicalStatus === "OUT_OF_ORDER";
                      const catName =
                        categories.find((c) => c.id === rm.categoryId)?.name || rm.categoryId;
                      const reqNote = String((roomRequests as Record<string, any>)?.[rm.roomNumber]?.teknik || "").trim();
                      return (
                        <div
                          key={rm.roomNumber}
                          className={`rounded-xl border-2 p-3.5 shadow-xs flex flex-col gap-2.5 ${
                            isOoo
                              ? "bg-rose-50/70 border-rose-300"
                              : "bg-amber-50/70 border-amber-300"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-mono font-extrabold text-xs">
                                Oda {rm.roomNumber}
                              </span>
                              <span className="text-[11px] font-bold text-slate-600">
                                {rm.floor}. Kat · {catName}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                isOoo
                                  ? "bg-rose-600 text-white"
                                  : "bg-amber-600 text-white"
                              }`}
                            >
                              {isOoo ? "OUT OF ORDER" : "SATIŞA KAPALI"}
                            </span>
                          </div>

                          {(rm.physicalStatusReason || reqNote) && (
                            <p className="text-xs font-semibold text-slate-800 bg-white/90 border border-slate-200 rounded-lg p-2 whitespace-pre-wrap">
                              {rm.physicalStatusReason || reqNote}
                            </p>
                          )}

                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/70">
                            <button
                              type="button"
                              onClick={() => openRoomPhysicalStatusModal(rm)}
                              className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-[11px] font-extrabold cursor-pointer"
                            >
                              Durumu Güncelle / Satışa Aç
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {techRequestEntries.length === 0 && blockedRooms.length === 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 font-semibold">
                  Şu anda açık teknik arıza talebi veya Out of Order / Satışa Kapalı oda bulunmuyor.
                </div>
              )}
            </div>
          );
        })()}
{activeModule === "HOUSEKEEPING" && (
          <div className="space-y-4">
            <HkMessagingPanel
              rooms={rooms.map((rm) => {
                const activeRes = reservations.find(
                  (res) =>
                    res.roomNumber === rm.roomNumber &&
                    res.lifecycle === "INHOUSE"
                );
                const occupancyLabel = activeRes
                  ? activeRes.checkOut === systemToday
                    ? "Due Out (Çıkış Bekliyor)"
                    : "Dolu"
                  : rm.physicalStatus === "OUT_OF_ORDER"
                    ? "Arızalı (OOO)"
                    : "Boş";
                return {
                  roomNumber: rm.roomNumber,
                  physicalStatus: rm.physicalStatus,
                  isDirty: rm.isDirty,
                  occupancyLabel,
                };
              })}
              currentUserRole={
                currentUserRole === "HOUSEKEEPING"
                  ? "HOUSEKEEPING"
                  : currentUserRole === "TECHNICIAN"
                    ? "TECHNICIAN"
                    : currentUserRole === "MANAGER"
                      ? "MANAGER"
                      : "RECEPTION"
              }
              currentUserName={
                currentUser?.displayName ||
                currentUser?.email?.split("@")[0] ||
                "Personel"
              }
            />
            <HkModuleErrorBoundary><HousekeepingDashboard
              rooms={rooms}
              reservations={resolvedReservations}
              categories={categories}
              roomRequests={activeInhouseRoomRequests}
              roomChangeLogs={roomChangeLogs}
              onUpdateRoomChangeReason={handleUpdateRoomChangeReason}
              onOpenRoomOperationCard={(rmNo) => {
                const rm = rooms.find((r) => r.roomNumber === rmNo);
                if (rm) handleOpenRackCard(rm);
              }}
              systemToday={systemToday}
              formatTrDate={formatTrDate}
              onBulkMarkClean={handleBulkMarkRoomsClean}
              onOpenRoomCard={(rm) => {
                handleModuleChange("INHOUSE_RACK");
                handleOpenRackCard(rm);
              }}
              onOpenStatusHistory={(rmNo) => setHistoryPanelRoomNumber(rmNo)}
              onNavigateToRack={() => handleModuleChange("INHOUSE_RACK")}
            /></HkModuleErrorBoundary>
          </div>
        )}
        {activeModule === "GUEST_CRM" && (
          <div className="space-y-3 w-full">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setProfilesSubTab("PRF")}
                className={`px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition cursor-pointer border ${
                  profilesSubTab === "PRF"
                    ? "bg-emerald-600 text-white border-emerald-500 shadow"
                    : "bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700"
                }`}
              >
                KİŞİ / ACENTA / ŞİRKET PROFİLLERİ (PRF)
              </button>
              <button
                type="button"
                onClick={() => setProfilesSubTab("CRM")}
                className={`px-4 py-2 rounded-lg text-xs font-bold tracking-wide transition cursor-pointer border ${
                  profilesSubTab === "CRM"
                    ? "bg-sky-600 text-white border-sky-500 shadow"
                    : "bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700"
                }`}
              >
                MİSAFİR GEÇMİŞİ & CRM
              </button>
            </div>
            {profilesSubTab === "PRF" ? (
              <ProfilesModule />
            ) : (
              <GuestCrmModule
            profiles={guestProfiles}
            reservations={resolvedReservations}
            rooms={rooms}
            categories={categories}
            systemToday={systemToday}
            formatTrDate={formatTrDate}
            onSaveProfile={handleSaveGuestProfile}
            onDeleteProfile={handleDeleteGuestProfile}
            onNewReservationForGuest={(prefill) => {
              setResModal({
                isOpen: true,
                mode: "CREATE",
                target: {
                  id: `RES-${Date.now()}`,
                  resCode: `SF-${Math.floor(1000 + Math.random() * 9000)}`,
                  roomNumber: prefill.roomNumber || null,
                  firstName: prefill.firstName,
                  lastName: prefill.lastName,
                  phone: prefill.phone,
                  email: prefill.email,
                  checkIn: systemToday,
                  checkOut: addDaysISO(systemToday, 2),
                  nights: 2,
                  categoryId: categories[0]?.id || "CAT-1",
                  paymentStatus: "ODENMEDI",
                  paidAmount: 0,
                  totalAmount: (categories[0]?.defaultRate || 4000) * 2,
                  notes: prefill.notes || "",
                  lifecycle: "CONFIRMED",
                },
              });
            }}
            onOpenReservationCard={(res) =>
              setResModal({ isOpen: true, mode: "EDIT", target: res })
            }
            onOpenPastStayHistory={(res) => setHistoryStayModalRes(res)}
            initialSearchQuery={guestHistoryQuery}
          />
            )}
          </div>
        )}

        {activeModule === "LOST_AND_FOUND" && (
          <LostAndFoundModule
            items={lostFoundItems}
            rooms={rooms}
            reservations={resolvedReservations}
            systemToday={systemToday}
            formatTrDate={formatTrDate}
            onSaveItem={handleSaveLostFoundItem}
            onDeleteItem={handleDeleteLostFoundItem}
          />
        )}

        {activeModule === "MINIBAR_POS" && (
          <MinibarPosModule
            catalog={posCatalog}
            reservations={resolvedReservations}
            exchangeRates={exchangeRates}
            systemToday={systemToday}
            onPostOrderToRoom={handlePostPosOrderToRoom}
            onSaveCatalogItem={handleSavePosCatalogItem}
            onDeleteCatalogItem={handleDeletePosCatalogItem}
          />
        )}

        {activeModule === "RATE_PLANS" && (
          <RatePlansModule
            ratePlans={ratePlans}
            categories={categories}
            reservations={resolvedReservations}
            systemToday={systemToday}
            eurRate={computeActiveRatesMap(tcmbRatesTable, activeRateType).EUR}
            formatTrDate={formatTrDate}
            onSaveRatePlan={handleSaveRatePlan}
            onDeleteRatePlan={handleDeleteRatePlan}
          />
        )}

        {/* ================================================================ */}
        {/* MODÜL: CHANNEL MANAGER (KANAL YÖNETİCİSİ & OTA ENTEGRASYONU)     */}
        {/* ================================================================ */}
        {activeModule === "CHANNEL_MANAGER" && (
          <ChannelManagerModule
            channels={channelConfigs}
            logs={otaWebhookLogs}
            rooms={rooms}
            categories={categories}
            systemToday={systemToday}
            formatTrDate={formatTrDate}
            onSaveChannelConfig={handleSaveChannelConfig}
            onSimulateWebhook={handleSimulateWebhook}
            onSyncChannel={handleSyncChannel}
          />
        )}

        {/* ================================================================ */}
        {/* MODÜL: GROUP RESERVATIONS (GRUP REZERVASYONLARI & TOPLAM BAKIYE)  */}
        {/* ================================================================ */}
        {activeModule === "GROUP_RESERVATIONS" && (
          <div className="flex flex-col gap-3">
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-600" />
                <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
                  GRUP REZERVASYONLARI (GROUP RESERVATIONS)
                </h1>
                <span className="text-xs text-slate-500">
                  · {groupReservationsList.length} grup listeleniyor
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Grup Kodu veya Misafir Ara..."
                    className="pl-8 pr-3 py-1.5 w-60 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
            </div>

            {groupReservationsList.length === 0 ? (
              <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-8 text-center text-slate-500 text-xs font-semibold">
                Sistemde grup rezervasyonu bulunamadı (GroupId girilmiş rezervasyon yok).
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groupReservationsList
                  .filter((group) => {
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
                    if (group.groupId.toLocaleLowerCase("tr-TR").includes(q)) return true;
                    return group.reservations.some(
                      (r) =>
                        `${r.firstName} ${r.lastName}`.toLocaleLowerCase("tr-TR").includes(q) ||
                        (r.roomNumber && r.roomNumber.toLocaleLowerCase("tr-TR").includes(q)) ||
                        r.resCode.toLocaleLowerCase("tr-TR").includes(q)
                    );
                  })
                  .map((group) => {
                    const isExpanded = expandedGroupIds.has(group.groupId);
                    return (
                      <div
                        key={group.groupId}
                        className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 shadow-xs overflow-hidden"
                      >
                        {/* Grup Başlık Kartı */}
                        <div className="p-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-sky-600 text-white font-mono font-extrabold text-xs">
                              <Layers className="w-3.5 h-3.5" />
                              {group.groupId}
                            </span>
                            <div className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                              <span>Toplam Oda: <strong className="text-white font-mono">{group.totalRooms}</strong></span>
                              <span>·</span>
                              <span>Inhouse: <strong className="text-emerald-400 font-mono">{group.inhouseCount}</strong></span>
                              <span>·</span>
                              <span>Bekleyen: <strong className="text-amber-400 font-mono">{group.confirmedCount}</strong></span>
                              <span>·</span>
                              <span>Çıkış Yapan: <strong className="text-slate-400 font-mono">{group.checkedOutCount}</strong></span>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 text-xs">
                            <div className="flex items-center gap-3 font-mono font-bold">
                              <span>Toplam Tutar: <span className="text-sky-300">{group.totalAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span></span>
                              <span>Ödenen: <span className="text-emerald-300">{group.totalPaid.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span></span>
                              <span>Bakiye: <span className={group.totalBalance > 0 ? "text-rose-300" : "text-emerald-300"}>{group.totalBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span></span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setExpandedGroupIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(group.groupId)) next.delete(group.groupId);
                                  else next.add(group.groupId);
                                  return next;
                                });
                              }}
                              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-bold text-xs cursor-pointer transition"
                            >
                              {isExpanded ? "Gizle ▲" : "Odaları Göster ▼"}
                            </button>
                          </div>
                        </div>

                        {/* Grup Odaları Tablosu */}
                        {isExpanded && (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                                  <th className="p-2.5">Oda No</th>
                                  <th className="p-2.5">Misafir Adı Soyadı</th>
                                  <th className="p-2.5">PNR / Kod</th>
                                  <th className="p-2.5">Giriş / Çıkış</th>
                                  <th className="p-2.5">Gece</th>
                                  <th className="p-2.5">Oda Tipi</th>
                                  <th className="p-2.5">Durum</th>
                                  <th className="p-2.5 text-right">Tutar</th>
                                  <th className="p-2.5 text-right">Ödenen</th>
                                  <th className="p-2.5 text-right">Bakiye</th>
                                  <th className="p-2.5 text-center">İşlem</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                                {group.reservations.map((res) => {
                                  const bal = Math.max(0, (res.totalAmount || 0) - (res.paidAmount || 0));
                                  return (
                                    <tr key={res.id} className="hover:bg-slate-50 transition-colors">
                                      <td className="p-2.5 font-mono font-extrabold">
                                        {res.roomNumber ? (
                                          <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300">
                                            {res.roomNumber}
                                          </span>
                                        ) : (
                                          <span className="text-slate-400 italic">Atanmadı</span>
                                        )}
                                      </td>
                                      <td className="p-2.5 font-bold text-slate-900">
                                        {res.firstName} {res.lastName}
                                      </td>
                                      <td className="p-2.5 font-mono text-slate-600">
                                        {res.resCode}
                                      </td>
                                      <td className="p-2.5 font-mono text-slate-700 text-[11px]">
                                        {formatTrDate(res.checkIn)} → {formatTrDate(res.checkOut)}
                                      </td>
                                      <td className="p-2.5 font-mono font-semibold">
                                        {res.nights} G.
                                      </td>
                                      <td className="p-2.5 font-semibold text-slate-700">
                                        {getCategoryName(res.categoryId)}
                                      </td>
                                      <td className="p-2.5">
                                        {res.lifecycle === "INHOUSE" && (
                                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">
                                            IN-HOUSE
                                          </span>
                                        )}
                                        {false && (
                                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold text-[10px]">
                                            CONFIRMED
                                          </span>
                                        )}
                                        {res.lifecycle === "CHECKED_OUT" && (
                                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-extrabold text-[10px]">
                                            CHECKED-OUT
                                          </span>
                                        )}
                                        {res.lifecycle === "CANCELLED" && (
                                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-extrabold text-[10px]">
                                            CANCELLED
                                          </span>
                                        )}
                                      </td>
                                      <td className="p-2.5 font-mono font-bold text-right text-slate-900">
                                        {(res.totalAmount || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                                      </td>
                                      <td className="p-2.5 font-mono font-bold text-right text-emerald-700">
                                        {(res.paidAmount || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                                      </td>
                                      <td className={`p-2.5 font-mono font-bold text-right ${bal > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                                        {bal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                                      </td>
                                      <td className="p-2.5 text-center">
                                        <button
                                          type="button"
                                          onClick={() => setResModal({ isOpen: true, mode: "EDIT", target: res })}
                                          title="Rezervasyon Kartını Aç"
                                          className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer inline-flex items-center justify-center"
                                        >
                                          <Pencil className="w-3.5 h-3.5 text-sky-600" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {activeModule === "ROOM_CHANGE" && (
          <RoomChangeModule
            activeToday={systemToday}
            categories={categories}
            initialRooms={rooms.map((r) => ({
              id: r.roomNumber,
              type: normalizeCategoryId(r.categoryId, categories),
              floor: r.floor,
              physicalStatus: r.physicalStatus,
              isDirty: Boolean(r.isDirty),
            }))}
            initialReservations={resolvedReservations
              .filter((r) => r.lifecycle !== "CANCELLED" && r.lifecycle !== "CHECKED_OUT" && r.lifecycle !== "PAST" && r.lifecycle !== "NO_SHOW")
              .map((r) => ({
                id: r.id,
                guestName: `${r.firstName} ${r.lastName}`,
                phone: r.phone || "",
                email: r.email || "",
                nationality: "TR",
                adults: 2,
                children: 0,
                boardType: "BB (Oda Kahvaltı)",
                nightlyRate: 4000,
                currency: "TRY",
                roomId: r.roomNumber,
                bookedRoomType: normalizeCategoryId(r.categoryId, categories),
                checkIn: r.checkIn,
                checkOut: r.checkOut,
                channel: "Rezervasyon",
                status: r.lifecycle === "INHOUSE" ? "Konaklayan" : "Onaylı",
                note: r.notes || "",
              }))}
            onMoveReservation={handleMoveReservationRoomOnly}
            onMoveReservationAndDates={handleMoveReservationAndDates}
            onResizeReservationDates={handleResizeReservationDates}
            onBlockedDrop={(title, message) => {
              setErrorPopup({ title, message });
            }}
            onOpenReservationCard={(resId) => {
              const targetRes = resolvedReservations.find((r) => r.id === resId);
              if (targetRes) {
                setResModal({ isOpen: true, mode: "EDIT", target: targetRes });
              }
            }}
          />
        )}

        {/* ================================================================ */}
        {/* MODÜL: AYARLAR (SETTINGS)                                        */}
        {/* ================================================================ */}
        {activeModule === "SETTINGS" && (
          <div className="flex flex-col gap-4">
            {/* Üst Başlık */}
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-md bg-amber-500/10 border border-amber-300 text-amber-700">
                  <UserCog className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
                    AYARLAR &amp; SİSTEM YÖNETİMİ (SETTINGS)
                  </h1>
                  <p className="text-xs text-slate-500">
                    Sistem yetki ve personel yönetimi ayarları (Oda numaraları ve oda tipleri sistem genelinde otomatik bağlıdır)
                  </p>
                </div>
              </div>
            </div>

            <SettingsPermissionsPanel permissions={rolePermissions} currentUserRole={currentUserRole} canManage={isPrimaryAdmin} auditLogs={auditLogs} onSavePermissions={handleSaveRolePermissions} staffAssignments={staffAssignments} ownerEmail={staffOwnerEmail} onSaveStaffAssignments={async (nextList) => { await setDoc(doc(db, "settings", "roles"), { ownerEmail: staffOwnerEmail, members: nextList, updatedAt: serverTimestamp() }, { merge: true }); setBannerMsg({ type: "info", text: "Personel Google e-posta yetki listesi guncellendi." }); }} />
          </div>
        )}

        {activeModule === "KASA" && (
          <KasaModule
            systemToday={systemToday}
            formatTrDate={formatTrDate}
            reservations={resolvedReservations}
            exchangeRates={{
              TRY: 1,
              EUR: exchangeRates.EUR,
              USD: exchangeRates.USD,
              GBP: exchangeRates.GBP,
            }}
            currentUserUid={currentUser?.uid || ""}
            currentUserEmail={currentUser?.email || ""}
            currentUserName={
              currentUser?.displayName ||
              currentUser?.email?.split("@")[0] ||
              "Personel"
            }
            currentUserRole={currentUserRole}
          />
        )}

        {/* ================================================================ */}
        {/* MODÜL 6: END OF DAY (GÜN KAPAMA & GERİYE DÖNÜK RAPOR ARŞİVİ)      */}
        {/* ================================================================ */}
        {activeModule === "END_OF_DAY" && (
          <EndOfDayModule
            rooms={rooms}
            reservations={resolvedReservations}
            categories={categories}
            systemToday={systemToday}
            nextBusinessDate={nextBusinessDate}
            eodReports={eodReports}
            selectedReportId={selectedEodReportId}
            onSelectReport={setSelectedEodReportId}
            onExecuteEndOfDay={async () => {
              setEodSyncLog(null);
              setEodSyncError(null);
              setIsEodModalOpen(true);
            }}
            isClosingDay={isClosingDay}
            onRollbackEndOfDay={handleRollbackEndOfDay}
            isRollingBackEod={isRollingBackEod}
            openRequestsCount={openRequestsTotalCount}
            onQuickCheckIn={async (resId) => {
              const target = resolvedReservations.find((r) => r.id === resId);
              if (target) await handleCheckIn(target);
            }}
            onMarkNoShow={handleMarkNoShow}
            onExtendStayOneNight={handleExtendStayOneNight}
            onNavigateToModule={(mod) => handleModuleChange(mod)}
          />
        )}
      </main>
        );
      })()}

      {/* ================================================================== */}
      {/* REZERVASYON OLUŞTURMA / DÜZENLEME MODALI                           */}
      {/* ================================================================== */}
      <ReservationCardModal
        key={resModal.target?.id || (resModal.isOpen ? "CREATE_NEW" : "CLOSED")}
        isOpen={resModal.isOpen}
        mode={resModal.mode}
        initialData={resModal.target}
        categories={categories}
        rooms={rooms}
        reservations={resolvedReservations}
        currentUserRole={currentUserRole}
        dailyRateLogs={dailyRateLogs}
        onRecordRateChange={handleRecordRateChange}
        onUpdateCategories={setCategories}
        defaultCheckInDate={systemToday}
        exchangeRates={exchangeRates}
        activeRateType={activeRateType}
        ratesBulletinDate={ratesMeta.bulletinDate || formatTrDate(systemToday)}
        onClose={() => setResModal({ isOpen: false, mode: "CREATE", target: null })}
        onSave={handleSaveReservation}
        onCancel={handleCancelReservation}
        onRequestRoomPhysicalStatus={openRoomPhysicalStatusModal}
        guestProfiles={guestProfiles}
        ratePlans={ratePlans}
        canUnlockRooms={activeRolePerms.canUnlockRooms}
      />

      <RackRoomOperationModal ctx={ctx} />
      {/* ================================================================== */}
      {/* PAST RESERVATIONS — DEAKTİVE ODA OPERASYON KARTI (HISTORY) MODALI  */}
      {/* ================================================================== */}
      <PastStayOperationCardModal
        reservation={historyStayModalRes}
        allPastStaysForRoom={
          historyStayModalRes?.roomNumber
            ? resolvedReservations
                .filter(
                  (r) =>
                    r.lifecycle === "PAST" &&
                    r.roomNumber === historyStayModalRes.roomNumber
                )
                .sort((a, b) => b.checkIn.localeCompare(a.checkIn))
            : historyStayModalRes
              ? [historyStayModalRes]
              : []
        }
        rooms={rooms}
        categories={categories}
        archivedRoomRequests={archivedRoomRequests}
        roomChangeLogs={roomChangeLogs}
        roomStatusLogs={roomStatusLogs}
        formatTrDate={formatTrDate}
        onSelectReservation={(res) => setHistoryStayModalRes(res)}
        onPrintFolio={(res, scope) => {
          setReceiptFolioScope(scope);
          setReceiptSplitTarget(null);
          setReceiptHeaderMode("AUTO");
          setReceiptModalRes(res);
        }}
        onOpenReservationCard={(res) => {
          setHistoryStayModalRes(null);
          setResModal({ isOpen: true, mode: "EDIT", target: res });
        }}
        onClose={() => setHistoryStayModalRes(null)}
      />

      {/* ================================================================== */}
      {/* ROOM STATUS HISTORY YAN PANELİ                                     */}
      {/* ================================================================== */}
      <RoomStatusHistoryPanel
        roomNumber={historyPanelRoomNumber}
        rooms={rooms}
        categories={categories}
        logs={roomStatusLogs}
        onSelectRoom={(rmNo) => setHistoryPanelRoomNumber(rmNo)}
        onClose={() => setHistoryPanelRoomNumber(null)}
        onChangePhysicalStatus={handleSetRoomPhysicalStatus}
        onToggleDirty={handleToggleRoomDirty}
      />

      <PmsSecondaryModals ctx={ctx} />
      <AiAssistantModal
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        reservations={resolvedReservations}
        rooms={rooms}
        categories={categories}
        systemToday={systemToday}
        posCatalog={posCatalog}
        exchangeRates={exchangeRates}
        guestProfiles={guestProfiles}
        lostFoundItems={lostFoundItems}
        roomRequests={roomRequests}
        archivedRoomRequests={archivedRoomRequests}
        maintenanceTasks={maintenanceTasks}
        roomChangeLogs={roomChangeLogs}
        onPostPosOrderToRoom={handlePostPosOrderToRoom}
        onPostCustomCharge={async (res, note, eurStr) => {
          await handlePostRoomCharge(res, note, eurStr, "GUEST", "MAIN");
        }}
      />
      {roomGuestsModalResId && (() => {
        const targetGuestsRes =
          (rackOperationDraft?.guest?.id === roomGuestsModalResId
            ? rackOperationDraft.guest
            : undefined) ||
          resolvedReservations.find((r) => r.id === roomGuestsModalResId) ||
          null;
        return (
          <RoomGuestsModal
            isOpen={Boolean(targetGuestsRes)}
            reservation={targetGuestsRes}
            readOnly={
              targetGuestsRes?.lifecycle === "CHECKED_OUT" ||
              rackModalMode === "CHECKED_OUT"
            }
            onPersistGuests={handlePersistRoomGuests}
            onClose={() => setRoomGuestsModalResId(null)}
          />
        );
      })()}

      <CrossDeptAlertOverlay
        currentUserRole={currentUserRole}
        onSelectChannel={(dept) => {
          handleModuleChange(dept === "TECH" ? "TEKNIK_SERVIS" : "HOUSEKEEPING");
        }}
      />
    </div>
  );
}

class HkModuleErrorBoundary extends React.Component<{children:React.ReactNode},{error:string|null}>{constructor(props:{children:React.ReactNode}){super(props);this.state={error:null};}static getDerivedStateFromError(err:unknown){return{error:err instanceof Error?err.message:String(err)};}render(){if(this.state.error){return <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold">HK Modulu yuklenirken hata olustu: {this.state.error}</div>;}return this.props.children;}}

export default function DecamondoBosphorusPmsApp() {
  return (
    <PmsThemeProvider>
      <DecamondoBosphorusPmsInner />
    </PmsThemeProvider>
  );
}