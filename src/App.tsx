import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  deleteField,
  getDocs,
  getDoc,
} from "firebase/firestore";
import {
  db,
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  OperationType,
  handleFirestoreError,
  type User,
} from "./firebase";
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Eye,
  Pencil,
  Printer,
  Plus,
  Layers,
  X,
  CalendarPlus,
  Check,
  LogIn,
  LogOut,
  Calendar,
  CalendarDays,
  BedDouble,
  Grid,
  StickyNote,
  CheckCircle2,
  Clock,
  Undo2,
  AlertCircle,
  Sparkles,
  FileText,
  Wrench,
  MessageSquare,
  Trash2,
  Save,
  Filter,
  Ban,
  ShieldCheck,
  History,
  BarChart3,
  Users,
  Lock,
  Unlock,
  UserCog,
  LayoutDashboard,
  Receipt,
  Send,
  Moon,
  RefreshCw,
  AlertTriangle,
  CalendarArrowUp,
  ClipboardList,
  ClipboardCheck,
  UserPlus,
  GripVertical,
  Building2,
  User as UserIcon,
} from "lucide-react";
import RoomOccupancyTrends from "./components/RoomOccupancyTrends";
import RoomStatusHistoryPanel from "./components/RoomStatusHistoryPanel";
import OccupancyReport from "./components/OccupancyReport";
import GuestHistoryPanel from "./components/GuestHistoryPanel";
import DashboardModule, {
  type ExchangeRatesMap,
  type ExchangeRatesMeta,
  type TcmbRateItem,
  type TcmbRateType,
  type SystemExchangeState,
} from "./components/DashboardModule";
import EndOfDayModule, {
  buildEndOfDaySnapshot,
  type EndOfDayReport,
} from "./components/EndOfDayModule";
import {
  PmsThemeProvider,
  ThemeCustomizerDrawer,
  usePmsTheme,
} from "./components/ThemeContext";
import ErrorBoundary from "./components/ErrorBoundary";
import GuestReceiptModal, {
  type FolioHeaderMode,
  type FolioPrintScope,
  type FolioSplitTarget,
} from "./components/GuestReceiptModal";
import RoomChangeModule from "./components/RoomChangeModule";
import ShiftHandoverModule from "./components/ShiftHandoverModule";
import ReportsModule from "./components/ReportsModule";
import RequestsModule from "./components/RequestsModule";
import HousekeepingDashboard from "./components/HousekeepingDashboard";
import PastStayOperationCardModal, {
  type ArchivedRoomRequestRecord,
} from "./components/PastStayOperationCardModal";
import GuestCrmModule from "./components/GuestCrmModule";
import LostAndFoundModule from "./components/LostAndFoundModule";
import MinibarPosModule from "./components/MinibarPosModule";
import PreventiveMaintenanceModule from "./components/PreventiveMaintenanceModule";
import RatePlansModule from "./components/RatePlansModule";
import SettingsPermissionsPanel, { type StaffRoleAssignment } from "./components/SettingsPermissionsPanel";
import ChannelManagerModule from "./components/ChannelManagerModule";
import RoomGuestsModal from "./components/RoomGuestsModal";
import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "./types/pms";
import {
  DEFAULT_ROLE_PERMISSIONS,
  getCatalogItemEurPrice,
  ACCOMMODATION_TYPE_OPTIONS,
  SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
  normalizeAccommodationType,
  getAccommodationTypeLabel,
  isDayUseAccommodation,
  isComplementaryAccommodation,
  isAgencyDiscountedAccommodation,
  extractDailyRateDateISO,
  getDailyRateEntryOrderLabel,
  calculateStayNights,
  formatStayNightsLabel,
  isSameDayCheckOutBlocked,
  extractStayGuestProfileRows,
  type AccommodationType,
  type AuditLogEntry,
  type BookingChannel,
  type ExtendedUserRole,
  type GuestProfile,
  type LostFoundItem,
  type MaintenanceTask,
  type PosCatalogItem,
  type RatePlan,
  type RolePermissionsMap,
  type RoomGuestProfile,
  type ShiftReconciliationRecord,
} from "./types/pms";
import {
  UserSquare2,
  PackageSearch,
  ShoppingBag,
  HardHat,
  Percent,
  Globe,
  Crown,
} from "lucide-react";

// ============================================================================
// 1. VERİ MODELLERİ VE TİPLER
// ============================================================================
type MainModule =
  | "DASHBOARD"
  | "RESERVATION"
  | "ARRIVALS"
  | "INHOUSE_RACK"
  | "DUE_OUTS"
  | "CHECKED_OUT"
  | "PAST_RESERVATIONS"
  | "ROOM_CHANGE"
  | "GROUP_RESERVATIONS"
  | "OCCUPANCY_REPORT"
  | "END_OF_DAY"
  | "SETTINGS"
  | "SHIFT_HANDOVER"
  | "RAPORLAR"
  | "TALEPLER"
  | "HOUSEKEEPING"
  | "GUEST_CRM"
  | "LOST_AND_FOUND"
  | "MINIBAR_POS"
  | "PREVENTIVE_MAINTENANCE"
  | "RATE_PLANS"
  | "CHANNEL_MANAGER";

export type TopBarItemId =
  | MainModule
  | "THEME"
  | "GUEST_HISTORY"
  | "NEW_RESERVATION"
  | "WHATSAPP_GROUP"
  | "LOGOUT";
type SortField = "resCode" | "roomNumber" | "guestName" | "checkIn" | "category" | "paidAmount";
type SortDirection = "asc" | "desc";
export type PaymentStatus = "ODENDI" | "KISMI_ODENDI" | "ODENMEDI";
type ResLifecycle = "CONFIRMED" | "INHOUSE" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW" | "PAST";
export type RoomPhysicalStatus = "AVAILABLE" | "OUT_OF_ORDER" | "CLOSED_TO_SALES";
type RackDisplayStatus = "INHOUSE" | "BOS" | "DUE_OUT" | "OUT_OF_ORDER" | "CLOSED_TO_SALES";

export interface RoomCategory {
  id: string;
  name: string;
  defaultRate: number;
}

export type RoomRequestDepartment = "teknik" | "hk" | "resepsiyon";
export type WhatsAppTargetGroup = "HK_GRUBU" | "RESEPSIYON_GRUBU" | "FB_GRUBU";

export interface RoomNoteEntry {
  id: string;
  text: string;
  createdAt: number;
  solved: boolean;
  solvedAt?: number;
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

function getDeptNotesField(
  dept: RoomRequestDepartment
): "teknikNotes" | "hkNotes" | "resepsiyonNotes" {
  if (dept === "teknik") return "teknikNotes";
  if (dept === "hk") return "hkNotes";
  return "resepsiyonNotes";
}

function parseRoomNoteList(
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

function buildSyncedRoomRequests(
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

function formatNoteDateTimeTr(epochMs: number): string {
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

const TEKNIK_PENDING_ALERT_MS = 24 * 60 * 60 * 1000;

function formatPendingDuration(elapsedMs: number): string {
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

const DEFAULT_EXCHANGE_RATES: ExchangeRatesMap = {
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
const USER_ROLES: Record<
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
    label: "Housekeeping Şefi",
    shortLabel: "Housekeeping",
    canLockRoom: false,
  },
  TECHNICIAN: {
    label: "Teknik Servis",
    shortLabel: "Teknik Servis",
    canLockRoom: false,
  },
};

const INITIAL_CATEGORIES: RoomCategory[] = [
  { id: "PBAL", name: "Premier Bosphorus With Balcony", defaultRate: 5500 },
  { id: "DHAR", name: "Deluxe Bosphorus Harbour View", defaultRate: 4800 },
  { id: "CBOS", name: "Classic Bosphorus View", defaultRate: 4200 },
  { id: "DGAL", name: "Deluxe Galata Tower View", defaultRate: 4000 },
  { id: "DTWN", name: "Deluxe Twin", defaultRate: 3600 },
  { id: "DCTY", name: "Deluxe City", defaultRate: 3400 },
];

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  "CAT-1": "PBAL",
  "CAT-2": "DHAR",
  "CAT-3": "CBOS",
  "CAT-4": "DGAL",
  "CAT-5": "DTWN",
  "CAT-6": "DCTY",
  "CAT-7": "DHAR",
  "CAT-8": "CBOS",
};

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

const INITIAL_ROOMS: HotelRoom[] = [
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

const RACK_STATUS_STYLES: Record<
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

const PAYMENT_BADGE_STYLES: Record<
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

export function isReservationActiveForSystemToday(r: Reservation, _currentSystemToday?: string): boolean {
  return r.lifecycle === "INHOUSE" && Boolean(r.roomNumber);
}

// ============================================================================
// 3. YARDIMCI FONKSİYONLAR
// ============================================================================
function getSystemTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseISOLocal(isoDate: string): Date {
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

function datesOverlapWithDayUse(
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

function recalcRackGuestAccommodationFinancials(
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

function renderAccommodationTypeBadge(accommodationType?: AccommodationType) {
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

function generateDefaultDailyRates(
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

function formatNowTimestamp(businessDateISO?: string): string {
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
interface ReservationCardModalProps {
  isOpen: boolean;
  mode: "CREATE" | "EDIT";
  initialData?: Reservation | null;
  categories: RoomCategory[];
  rooms: HotelRoom[];
  reservations: Reservation[];
  currentUserRole: UserRole;
  dailyRateLogs: DailyRateLogEntry[];
  onRecordRateChange: (
    categoryId: string,
    oldRate: number,
    newRate: number,
    source?: string
  ) => void;
  onUpdateCategories: (updated: RoomCategory[]) => void;
  defaultCheckInDate: string;
  exchangeRates: ExchangeRatesMap;
  activeRateType: TcmbRateType;
  ratesBulletinDate: string;
  onClose: () => void;
  onSave: (savedRow: Reservation, isNew: boolean, roomChangeReason?: string) => void;
  onCancel?: (reservation: Reservation, cancellationReason: string) => Promise<void> | void;
  onRequestRoomPhysicalStatus?: (
    roomNumber: string,
    targetStatus: RoomPhysicalStatus,
    source: string
  ) => void;
  guestProfiles?: GuestProfile[];
  ratePlans?: RatePlan[];
  canUnlockRooms?: boolean;
}

function ReservationCardModal({
  isOpen,
  mode,
  initialData,
  categories,
  rooms,
  reservations,
  currentUserRole,
  dailyRateLogs,
  onRecordRateChange,
  onUpdateCategories,
  defaultCheckInDate,
  exchangeRates,
  activeRateType,
  ratesBulletinDate,
  onClose,
  onSave,
  onCancel,
  onRequestRoomPhysicalStatus,
  guestProfiles = [],
  ratePlans = [],
  canUnlockRooms = currentUserRole === "MANAGER",
}: ReservationCardModalProps) {
  const getCategoryName = (catId: string) =>
    categories.find((c) => c.id === normalizeCategoryId(catId, categories))?.name || catId;
  const resolveCatForRoom = (rmNo: string | null | undefined, fallbackCatId?: string) =>
    resolveRoomCategoryId(rmNo, rooms, fallbackCatId, categories);

  const initialResolvedCatId = resolveCatForRoom(
    initialData?.roomNumber,
    initialData?.categoryId || categories[0].id
  );
  const initialCatObj =
    categories.find((c) => c.id === initialResolvedCatId) || categories[0];

  const [firstName, setFirstName] = useState(initialData?.firstName || "");
  const [lastName, setLastName] = useState(initialData?.lastName || "");
  const [phone, setPhone] = useState(initialData?.phone || "");
  const [email, setEmail] = useState(initialData?.email || "");
  const [groupId, setGroupId] = useState(initialData?.groupId || "");
  const [channelName, setChannelName] = useState<BookingChannel>(
    initialData?.channelName || "DIRECT"
  );
  const [ratePlanId, setRatePlanId] = useState(initialData?.ratePlanId || "");
  const [promoCode, setPromoCode] = useState(initialData?.promoCode || "");
  const [commissionPercent, setCommissionPercent] = useState<number>(
    initialData?.commissionPercent ?? 0
  );
  const [companyName, setCompanyName] = useState(initialData?.companyName || "");
  const [companyTaxNo, setCompanyTaxNo] = useState(initialData?.companyTaxNo || "");
  const [roomNumber, setRoomNumber] = useState(initialData?.roomNumber || "");
  const [checkInDate, setCheckInDate] = useState(initialData?.checkIn || defaultCheckInDate);
  const [accommodationType, setAccommodationType] = useState<AccommodationType>(() =>
    normalizeAccommodationType(initialData?.accommodationType)
  );
  const [checkOutDate, setCheckOutDate] = useState(() => {
    const initAcc = normalizeAccommodationType(initialData?.accommodationType);
    const cIn = initialData?.checkIn || defaultCheckInDate;
    if (initialData?.checkOut) return initialData.checkOut;
    return isDayUseAccommodation(initAcc) ? cIn : addDaysISO(cIn, 2);
  });
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialResolvedCatId);
  const [hasEditedRatesManually, setHasEditedRatesManually] = useState<boolean>(
    mode === "EDIT"
  );

  const [showRegistrationCardPopup, setShowRegistrationCardPopup] = useState(false);

  const matchedCrmProfile = useMemo(() => {
    const norm = `${firstName} ${lastName}`.trim().toLocaleLowerCase("tr-TR");
    if (!norm) return null;
    return guestProfiles.find((p) => p.fullNameNormalized === norm) || null;
  }, [firstName, lastName, guestProfiles]);

  const getRegistrationCardHtml = () => {
    const nights = calculateStayNights(checkInDate, checkOutDate, accommodationType);
    const staysLabel = formatStayNightsLabel(nights, accommodationType);
    const accTypeLabel = getAccommodationTypeLabel(accommodationType);
    const catName = getCategoryName(selectedCategoryId);
    return `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <title>Registration Card - ${firstName} ${lastName}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 0; padding: 20px; color: #1e293b; background: #fff; }
          .container { max-width: 800px; margin: 0 auto; border: 2px solid #334155; padding: 30px; border-radius: 8px; }
          .header { text-align: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 22px; color: #0f172a; text-transform: uppercase; }
          .header p { margin: 5px 0 0; font-size: 13px; color: #64748b; }
          .section-title { font-size: 14px; font-weight: bold; background: #f1f5f9; padding: 8px 12px; margin: 15px 0 10px; border-left: 4px solid #0284c7; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font-size: 13px; }
          .field { margin-bottom: 8px; }
          .label { font-weight: bold; color: #475569; display: block; font-size: 11px; text-transform: uppercase; }
          .value { font-size: 13px; font-weight: 600; color: #0f172a; border-bottom: 1px dotted #cbd5e1; padding-bottom: 2px; }
          .terms { font-size: 11px; color: #475569; margin-top: 25px; line-height: 1.5; border-top: 1px solid #e2e8f0; padding-top: 10px; }
          .signatures { display: flex; justify-content: space-between; margin-top: 40px; }
          .sig-box { width: 45%; text-align: center; font-size: 12px; }
          .sig-line { border-top: 1px solid #334155; margin-top: 40px; padding-top: 5px; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1 style="display:inline-flex;align-items:center;justify-content:center;gap:10px;"><span>DeCamondo Bosphorus Hotel PMS</span><img src="${window.location.origin}/decamondo-logo.png" alt="DeCamondo Logo" style="height:36px;width:auto;object-fit:contain;" /></h1>
            <p>GUEST REGISTRATION CARD (MİSAFİR KAYIT FORMU)</p>
          </div>

          <div class="section-title">Misafir Bilgileri (Guest Information)</div>
          <div class="grid">
            <div class="field">
              <span class="label">Ad Soyad (Guest Name)</span>
              <div class="value">${firstName} ${lastName}</div>
            </div>
            <div class="field">
              <span class="label">Telefon (Phone)</span>
              <div class="value">${phone || "-"}</div>
            </div>
            <div class="field">
              <span class="label">E-Posta (Email)</span>
              <div class="value">${email || "-"}</div>
            </div>
            <div class="field">
              <span class="label">Rezervasyon Kodu (PNR)</span>
              <div class="value">${initialData?.resCode || "YENİ-REZ"}</div>
            </div>
          </div>

          <div class="section-title">Konaklama Detayları (Stay Details)</div>
          <div class="grid">
            <div class="field">
              <span class="label">Oda Numarası (Room No)</span>
              <div class="value">Oda ${roomNumber || "Atanmadı"}</div>
            </div>
            <div class="field">
              <span class="label">Oda Tipi / Konaklama Tipi</span>
              <div class="value">${catName} · ${accTypeLabel}</div>
            </div>
            <div class="field">
              <span class="label">Giriş Tarihi (Check-In)</span>
              <div class="value">${checkInDate}</div>
            </div>
            <div class="field">
              <span class="label">Çıkış Tarihi (Check-Out)</span>
              <div class="value">${checkOutDate}</div>
            </div>
            <div class="field">
              <span class="label">Konaklama Süresi (Nights)</span>
              <div class="value">${staysLabel}</div>
            </div>
            <div class="field">
              <span class="label">Toplam Tutar (Total Amount)</span>
              <div class="value">${totalPrice.toLocaleString("tr-TR")} TL</div>
            </div>
          </div>

          <div class="section-title">Otel Kuralları ve Beyan (Terms &amp; Conditions)</div>
          <div class="terms">
            Otel kurallarına uyacağımı, konaklama ücretini ve ekstra harcamalarımı ayrılış anında nakit veya kredi kartı ile ödemeyi kabul ve taahhüt ederim. I agree to abide by hotel regulations and settle all charges upon departure.
          </div>

          <div class="signatures">
            <div class="sig-box">
              <div class="sig-line">Otel Yetkilisi (Hotel Representative)</div>
            </div>
            <div class="sig-box">
              <div class="sig-line">Misafir İmzası (Guest Signature)</div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  };

  const handleViewRegistrationCard = () => {
    const html = getRegistrationCardHtml();
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  const handlePrintRegistrationCard = () => {
    const html = getRegistrationCardHtml();
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => {
        win.print();
      }, 500);
    }
  };
  const [totalPrice, setTotalPrice] = useState<number>(() => {
    if (initialData?.totalAmount !== undefined) return initialData.totalAmount;
    const initAcc = normalizeAccommodationType(initialData?.accommodationType);
    if (isComplementaryAccommodation(initAcc)) return 0;
    if (isDayUseAccommodation(initAcc)) return initialCatObj.defaultRate;
    return initialCatObj.defaultRate * 2;
  });
  const [paidAmount, setPaidAmount] = useState<number>(initialData?.paidAmount ?? 0);
  const [notes, setNotes] = useState<string>(initialData?.notes || "");
  const [extraBed, setExtraBed] = useState<number>(() =>
    typeof initialData?.extraBed === "number"
      ? Math.max(0, Math.floor(initialData.extraBed))
      : initialData?.extraBed
        ? 1
        : 0
  );
  const [babyCot, setBabyCot] = useState<number>(() =>
    typeof initialData?.babyCot === "number"
      ? Math.max(0, Math.floor(initialData.babyCot))
      : initialData?.babyCot
        ? 1
        : 0
  );
  const [calcCurrency, setCalcCurrency] = useState<"EUR" | "USD" | "GBP">("EUR");
  const [calcForeignAmount, setCalcForeignAmount] = useState<string>("");

  const [dailyRatesEUR, setDailyRatesEUR] = useState<Record<string, string>>(() => {
    if (initialData?.dailyRatesEUR && Object.keys(initialData.dailyRatesEUR).length > 0) {
      return initialData.dailyRatesEUR;
    }
    const initAcc = normalizeAccommodationType(initialData?.accommodationType);
    const isComp = isComplementaryAccommodation(initAcc);
    const isDayUse = isDayUseAccommodation(initAcc);
    const initial: Record<string, string> = {};
    const cIn = initialData?.checkIn || defaultCheckInDate;
    const cOut = initialData?.checkOut || (isDayUse ? cIn : addDaysISO(defaultCheckInDate, 2));
    const n = calculateStayNights(cIn, cOut, initAcc);
    const slotCount = isDayUse ? Math.max(1, n) : n;
    const defaultEur = isComp ? 0 : Math.round(initialCatObj.defaultRate / (exchangeRates.EUR || 37.5));
    for (let i = 0; i < slotCount; i++) {
      const dISO = addDaysISO(cIn, i);
      initial[dISO] = String(defaultEur);
    }
    return initial;
  });

  const rateEntryKeys = useMemo(() => {
    const isDayUse = isDayUseAccommodation(accommodationType);
    const n = calculateStayNights(checkInDate, checkOutDate, accommodationType);
    const slotCount = isDayUse ? Math.max(1, n) : n;
    const baseDates: string[] = [];
    for (let i = 0; i < slotCount; i++) {
      baseDates.push(addDaysISO(checkInDate, i));
    }
    const baseSet = new Set(baseDates);
    const extraKeys = Object.keys(dailyRatesEUR)
      .filter((k) => k.includes("#") && baseSet.has(extractDailyRateDateISO(k)))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return [...baseDates, ...extraKeys].sort((a, b) => {
      const da = extractDailyRateDateISO(a);
      const db = extractDailyRateDateISO(b);
      if (da !== db) return da.localeCompare(db);
      const aHasHash = a.includes("#");
      const bHasHash = b.includes("#");
      if (!aHasHash && bHasHash) return -1;
      if (aHasHash && !bHasHash) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }, [checkInDate, checkOutDate, accommodationType, dailyRatesEUR]);


  const [showCancelPanel, setShowCancelPanel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [roomChangeReason, setRoomChangeReason] = useState("");

  if (!isOpen) return null;

  const isCancelledRes = mode === "EDIT" && initialData?.lifecycle === "CANCELLED";
  const isActiveCancellable =
    mode === "EDIT" &&
    Boolean(initialData) &&
    (initialData?.lifecycle === "INHOUSE" || initialData?.lifecycle === "CONFIRMED");

  const initialRoomObj = initialData?.roomNumber
    ? rooms.find((rm) => rm.roomNumber === initialData.roomNumber)
    : undefined;
  const selectedRoomObj = roomNumber
    ? rooms.find((rm) => rm.roomNumber === roomNumber)
    : undefined;
  const lockedRoomObj = initialRoomObj?.isLocked
    ? initialRoomObj
    : selectedRoomObj?.isLocked
      ? selectedRoomObj
      : null;
  const isRoomLocked = Boolean(lockedRoomObj);
  const isReceptionRestricted = !canUnlockRooms && isRoomLocked;

  const nights = calculateStayNights(checkInDate, checkOutDate, accommodationType);
  const staysLabel = formatStayNightsLabel(nights, accommodationType);
  const isDayUseType = isDayUseAccommodation(accommodationType);
  const isCompType = isComplementaryAccommodation(accommodationType);
  const isAgencyDiscType = isAgencyDiscountedAccommodation(accommodationType);
  const extraChargesTotal = (initialData?.extraCharges || [])
    .filter((c) => !c.isPayment && !c.voided && c.amount > 0)
    .reduce((sum, item) => sum + item.amount, 0);
  const remainingPayment = Math.max(0, totalPrice - paidAmount);
  const effectiveRates: ExchangeRatesMap = initialData?.checkInRates ?? exchangeRates;
  const hasLockedCheckInRates = Boolean(initialData?.checkInRates);
  const activeCalcRate = Math.max(0.0001, effectiveRates[calcCurrency] || 1);
  const parsedForeignVal = Math.max(0, Number(calcForeignAmount) || 0);
  const convertedForeignTry = Math.round(parsedForeignVal * activeCalcRate);

  const handleDateOrCatChange = (
    newIn: string,
    newOut: string,
    newCatId: string,
    options?: { skipClearMismatchedRoom?: boolean; nextAccType?: AccommodationType }
  ) => {
    const nextAcc = options?.nextAccType ?? accommodationType;
    const nextIsDayUse = isDayUseAccommodation(nextAcc);
    const nextIsComp = isComplementaryAccommodation(nextAcc);
    const wasComp = isComplementaryAccommodation(accommodationType);
    const accTypeChanged = nextAcc !== accommodationType;

    const safeOut = nextIsDayUse
      ? newOut < newIn
        ? newIn
        : newOut
      : newOut <= newIn
        ? addDaysISO(newIn, 1)
        : newOut;
    const effectiveCatId = isReceptionRestricted ? selectedCategoryId : newCatId;
    const categoryChanged = effectiveCatId !== selectedCategoryId;

    if (!options?.skipClearMismatchedRoom && categoryChanged && roomNumber) {
      const currentRoomObj = rooms.find((rm) => rm.roomNumber === roomNumber);
      if (currentRoomObj && normalizeCategoryId(currentRoomObj.categoryId, categories) !== effectiveCatId) {
        setRoomNumber("");
      }
    }

    setCheckInDate(newIn);
    setCheckOutDate(safeOut);
    setSelectedCategoryId(effectiveCatId);
    if (accTypeChanged) {
      setAccommodationType(nextAcc);
    }

    const n = calculateStayNights(newIn, safeOut, nextAcc);
    const slotCount = nextIsDayUse ? Math.max(1, n) : n;
    const cat = categories.find((c) => c.id === effectiveCatId) || categories[0];
    const defaultEur = nextIsComp ? 0 : Math.round(cat.defaultRate / (effectiveRates.EUR || 37.5));
    const shouldRefreshDefaultRates = mode === "CREATE" && !hasEditedRatesManually;

    setDailyRatesEUR((prev) => {
      const nextRates: Record<string, string> = {};
      const baseSet = new Set<string>();
      for (let i = 0; i < slotCount; i++) {
        const dISO = addDaysISO(newIn, i);
        baseSet.add(dISO);
        if (nextIsComp) {
          nextRates[dISO] = "0";
        } else if (wasComp && !nextIsComp) {
          nextRates[dISO] =
            prev[dISO] && Number(prev[dISO]) > 0 ? prev[dISO] : String(defaultEur);
        } else if (shouldRefreshDefaultRates && categoryChanged) {
          nextRates[dISO] = String(defaultEur);
        } else {
          nextRates[dISO] = prev[dISO] !== undefined ? prev[dISO] : String(defaultEur);
        }
      }
      if (nextIsDayUse) {
        Object.entries(prev).forEach(([k, v]) => {
          if (k.includes("#")) {
            const suffix = k.slice(k.indexOf("#"));
            const mappedKey = `${newIn}${suffix}`;
            if (baseSet.has(extractDailyRateDateISO(mappedKey))) {
              nextRates[mappedKey] = nextIsComp ? "0" : v;
            }
          }
        });
      }
      if (
        mode === "CREATE" ||
        newIn !== checkInDate ||
        safeOut !== checkOutDate ||
        accTypeChanged
      ) {
        const sumEUR = Object.values(nextRates).reduce((acc, v) => acc + (Number(v) || 0), 0);
        const totalTL = Math.round(sumEUR * (effectiveRates.EUR || 37.5) + extraChargesTotal);
        setTotalPrice(totalTL);
      }
      return nextRates;
    });
  };

  const handleAccommodationTypeChange = (nextAccType: AccommodationType) => {
    const nextIsDayUse = isDayUseAccommodation(nextAccType);
    const nextOut = nextIsDayUse
      ? checkInDate
      : checkOutDate <= checkInDate
        ? addDaysISO(checkInDate, 1)
        : checkOutDate;
    handleDateOrCatChange(checkInDate, nextOut, selectedCategoryId, {
      skipClearMismatchedRoom: true,
      nextAccType,
    });
  };

  const handleAddDayUseRateEntry = () => {
    const existingForDay = Object.keys(dailyRatesEUR).filter(
      (k) => extractDailyRateDateISO(k) === checkInDate
    );
    let idx = 2;
    while (existingForDay.includes(`${checkInDate}#${idx}`)) {
      idx += 1;
    }
    const newKey = `${checkInDate}#${idx}`;
    const cat = categories.find((c) => c.id === selectedCategoryId) || categories[0];
    const defaultEur = isCompType ? 0 : Math.round(cat.defaultRate / (effectiveRates.EUR || 37.5));
    setHasEditedRatesManually(true);
    setDailyRatesEUR((prev) => {
      const updated = { ...prev, [newKey]: String(defaultEur) };
      const sumEUR = Object.values(updated).reduce((acc, v) => acc + (Number(v) || 0), 0);
      setTotalPrice(Math.round(sumEUR * (effectiveRates.EUR || 37.5) + extraChargesTotal));
      return updated;
    });
  };

  const handleRemoveExtraRateEntry = (keyToRemove: string) => {
    if (!keyToRemove.includes("#")) return;
    setHasEditedRatesManually(true);
    setDailyRatesEUR((prev) => {
      const updated = { ...prev };
      delete updated[keyToRemove];
      const sumEUR = Object.values(updated).reduce((acc, v) => acc + (Number(v) || 0), 0);
      setTotalPrice(Math.round(sumEUR * (effectiveRates.EUR || 37.5) + extraChargesTotal));
      return updated;
    });
  };

  const handleRoomNumberChange = (nextRoomNo: string) => {
    if (isReceptionRestricted) return;
    setRoomNumber(nextRoomNo);
    if (!nextRoomNo) return;
    const matchedRoom = rooms.find((rm) => rm.roomNumber === nextRoomNo);
    if (matchedRoom) {
      const assignedCatId = normalizeCategoryId(matchedRoom.categoryId, categories);
      handleDateOrCatChange(checkInDate, checkOutDate, assignedCatId, {
        skipClearMismatchedRoom: true,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;

    let status: PaymentStatus = "ODENMEDI";
    if (paidAmount >= totalPrice && totalPrice > 0) status = "ODENDI";
    else if (paidAmount > 0 && paidAmount < totalPrice) status = "KISMI_ODENDI";

    const trimmedRoomNo = roomNumber.trim() ? roomNumber.trim() : null;
    const finalCategoryId = resolveCatForRoom(trimmedRoomNo, selectedCategoryId);
    const safeFinalOut = isDayUseType
      ? checkOutDate < checkInDate
        ? checkInDate
        : checkOutDate
      : checkOutDate <= checkInDate
        ? addDaysISO(checkInDate, 1)
        : checkOutDate;
    const finalNights = calculateStayNights(checkInDate, safeFinalOut, accommodationType);

    const rowPayload: Reservation = {
      id: initialData?.id || `RES-${Date.now()}`,
      groupId: groupId.trim() ? groupId.trim() : undefined,
      resCode: initialData?.resCode || `SF-${Math.floor(1000 + Math.random() * 9000)}`,
      roomNumber: trimmedRoomNo,
      firstName: firstName.trim().toLocaleUpperCase("tr-TR"),
      lastName: lastName.trim().toLocaleUpperCase("tr-TR"),
      phone: phone.trim() ? phone.trim() : undefined,
      email: email.trim() ? email.trim() : undefined,
      checkIn: checkInDate,
      checkOut: safeFinalOut,
      nights: finalNights,
      categoryId: finalCategoryId,
      accommodationType,
      paymentStatus: status,
      paidAmount,
      totalAmount: totalPrice,
      notes,
      lifecycle: initialData?.lifecycle || "CONFIRMED",
      checkedInAt: initialData?.checkedInAt,
      checkedInBusinessDate: initialData?.checkedInBusinessDate,
      checkedOutAt: initialData?.checkedOutAt,
      checkedOutBusinessDate: initialData?.checkedOutBusinessDate,
      extraCharges: initialData?.extraCharges,
      checkInRates: initialData?.checkInRates,
      checkInPayment: initialData?.checkInPayment,
      dailyRatesEUR,
      channelName,
      ratePlanId: ratePlanId || undefined,
      promoCode: promoCode.trim() || undefined,
      commissionPercent: commissionPercent || 0,
      companyName: companyName.trim() || undefined,
      companyTaxNo: companyTaxNo.trim() || undefined,
      extraBed: extraBed > 0 ? extraBed : undefined,
      babyCot: babyCot > 0 ? babyCot : undefined,
    };

    onSave(rowPayload, mode === "CREATE", roomChangeReason.trim() || undefined);
  };

  const handleConfirmCancel = async () => {
    if (!initialData || !onCancel || isCancelling) return;
    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setCancelError("Lütfen rezervasyon iptal nedenini not alanına yazın.");
      return;
    }
    setCancelError("");
    setIsCancelling(true);
    try {
      await onCancel(initialData, trimmed);
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="reservation-card-modal bg-white rounded-xl shadow-2xl border border-slate-300 w-full max-w-5xl aspect-[16/9] max-h-[96vh] flex flex-col overflow-hidden resize overflow-auto">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2">
            <CalendarPlus className="w-4 h-4 text-sky-400" />
            <h2 className="font-bold text-sm tracking-wide">
              {mode === "CREATE"
                ? "YENİ REZERVASYON KARTI"
                : `REZERVASYON KARTI — ${initialData?.resCode}`}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-3 text-xs overflow-y-auto">
          {isCancelledRes && (
            <div className="p-2.5 rounded-md border bg-rose-50 border-rose-300 text-rose-950 flex items-start gap-2">
              <Ban className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <div className="font-extrabold">
                  BU REZERVASYON İPTAL EDİLDİ
                  {initialData?.cancelledAt ? ` (${initialData.cancelledAt})` : ""}
                </div>
                <p className="mt-0.5 font-semibold">
                  İptal Nedeni: {initialData?.cancellationReason || "Belirtilmedi"}
                </p>
                {initialData?.cancelledBy && (
                  <p className="text-[10px] text-rose-700 mt-0.5">
                    İşlemi Yapan: {initialData.cancelledBy}
                  </p>
                )}
              </div>
            </div>
          )}
          {isRoomLocked && (
            <div
              className={`p-2.5 rounded-md border flex items-start gap-2 ${
                isReceptionRestricted
                  ? "bg-rose-50 border-rose-300 text-rose-950"
                  : "bg-amber-50 border-amber-300 text-amber-950"
              }`}
            >
              <Lock
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isReceptionRestricted ? "text-rose-600" : "text-amber-700"
                }`}
              />
              <div className="text-[11px] leading-relaxed">
                <div className="font-extrabold">
                  ODA {lockedRoomObj?.roomNumber} KİLİTLİ
                  {isReceptionRestricted
                    ? " — RESEPSİYON DÜZENLEMESİ ENGELLENDİ"
                    : " (OTEL MÜDÜRÜ YETKİSİ AKTİF)"}
                </div>
                <p className="mt-0.5 font-medium">
                  {isReceptionRestricted
                    ? `Bu oda yetkili kullanıcı (${lockedRoomObj?.lockedBy || "Otel Müdürü"}) tarafından kilitlenmiştir. Resepsiyon personeli oda tipi değişikliği, oda değişimi ve misafir bilgisi (Ad / Soyad) düzenlemesi yapamaz.`
                    : `Bu oda kilitli durumdadır. Resepsiyon personeli oda tipi ve misafir bilgisi düzenleyemez; yönetici olarak düzenleme yapabilir veya INHOUSE/RACK üzerinden kilidi açabilirsiniz.`}
                </p>
              </div>
            </div>
          )}

          {matchedCrmProfile && (
            <div
              className={`p-2.5 rounded-md border flex items-start gap-2 ${
                matchedCrmProfile.vipTier === "BLACKLIST"
                  ? "bg-rose-50 border-rose-400 text-rose-950"
                  : matchedCrmProfile.vipTier === "VVIP" || matchedCrmProfile.vipTier === "VIP"
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-sky-50 border-sky-200 text-sky-950"
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <div className="font-extrabold">
                  CRM Profili Eşleşti: {matchedCrmProfile.vipTier}
                  {matchedCrmProfile.preferredRoom
                    ? ` · Tercih Edilen Oda: ${matchedCrmProfile.preferredRoom}`
                    : ""}
                </div>
                {matchedCrmProfile.vipTier === "BLACKLIST" && (
                  <p className="font-bold text-rose-800 mt-0.5">
                    Kara Liste Sebebi: {matchedCrmProfile.blacklistReason || "Belirtilmedi"}
                  </p>
                )}
                {matchedCrmProfile.allergiesOrNotes && (
                  <p className="mt-0.5">{matchedCrmProfile.allergiesOrNotes}</p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                <span>Ad *</span>
                {isReceptionRestricted && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-700">
                    <Lock className="w-2.5 h-2.5" />
                    KİLİTLİ
                  </span>
                )}
              </label>
              <input
                type="text"
                required
                autoFocus={!isReceptionRestricted}
                disabled={isReceptionRestricted}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Örn: Ahmet"
                className={`w-full border rounded px-2.5 py-1.5 text-sm font-medium focus:outline-none ${
                  isReceptionRestricted
                    ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                    : "border-slate-300 focus:border-sky-600"
                }`}
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                <span>Soyad *</span>
                {isReceptionRestricted && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-700">
                    <Lock className="w-2.5 h-2.5" />
                    KİLİTLİ
                  </span>
                )}
              </label>
              <input
                type="text"
                required
                disabled={isReceptionRestricted}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Örn: Yılmaz"
                className={`w-full border rounded px-2.5 py-1.5 text-sm font-medium focus:outline-none ${
                  isReceptionRestricted
                    ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                    : "border-slate-300 focus:border-sky-600"
                }`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                <span>Telefon (Phone)</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Örn: +90 532 000 0000"
                className="w-full border rounded px-2.5 py-1.5 text-xs font-medium border-slate-300 focus:border-sky-600 focus:outline-none bg-white"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                <span>E-posta (Email)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Örn: ahmet@example.com"
                className="w-full border rounded px-2.5 py-1.5 text-xs font-medium border-slate-300 focus:border-sky-600 focus:outline-none bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                <span>Oda No</span>
                {isReceptionRestricted && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-rose-700">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </label>
              <select
                value={roomNumber}
                disabled={isReceptionRestricted}
                onChange={(e) => handleRoomNumberChange(e.target.value)}
                className={`w-full border rounded px-2 py-1.5 text-xs font-bold focus:outline-none ${
                  isReceptionRestricted
                    ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                    : "border-slate-300 bg-white focus:border-sky-600"
                }`}
              >
                <option value="">Atanmadı (Boş)</option>
                {(() => {
                  const renderRoomOption = (rm: HotelRoom) => {
                    const rmCatId = normalizeCategoryId(rm.categoryId, categories);
                    const inhouseGuest = reservations.find(
                      (r) =>
                        r.id !== initialData?.id &&
                        r.lifecycle === "INHOUSE" &&
                        r.roomNumber === rm.roomNumber
                    );
                    const lockSuffix = rm.isLocked ? " · KİLİTLİ" : "";
                    const statusSuffix = inhouseGuest
                      ? ` · INHOUSE (${inhouseGuest.firstName} ${inhouseGuest.lastName})`
                      : rm.physicalStatus === "OUT_OF_ORDER"
                        ? " · OOO"
                        : rm.physicalStatus === "CLOSED_TO_SALES"
                          ? " · CTS"
                          : rm.isDirty
                            ? " · KİRLİ"
                            : "";
                    return (
                      <option
                        key={rm.roomNumber}
                        value={rm.roomNumber}
                        disabled={!canUnlockRooms && Boolean(rm.isLocked)}
                      >
                        {rm.roomNumber} ({rmCatId} - {getCategoryName(rmCatId)})
                        {lockSuffix}
                        {statusSuffix}
                      </option>
                    );
                  };
                  const sortedRooms = [...rooms].sort((a, b) =>
                    a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true })
                  );
                  return sortedRooms.map(renderRoomOption);
                })()}
              </select>
              {(() => {
                const selectedRoomObj = roomNumber
                  ? rooms.find((rm) => rm.roomNumber === roomNumber)
                  : undefined;
                if (!selectedRoomObj || !onRequestRoomPhysicalStatus) return null;
                const isBlocked =
                  selectedRoomObj.physicalStatus === "OUT_OF_ORDER" ||
                  selectedRoomObj.physicalStatus === "CLOSED_TO_SALES";
                return (
                  <div className="mt-1.5 flex items-center justify-between gap-2 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px]">
                    <span className="font-semibold text-slate-600 truncate flex items-center gap-1.5">
                      <span>
                        Oda Durumu:{" "}
                        <strong
                          className={
                            isBlocked ? "text-rose-700" : "text-emerald-700"
                          }
                        >
                          {selectedRoomObj.physicalStatus === "OUT_OF_ORDER"
                            ? "OUT OF ORDER (OOO)"
                            : selectedRoomObj.physicalStatus === "CLOSED_TO_SALES"
                              ? "SATIŞA KAPALI"
                              : "SATIŞA AÇIK"}
                        </strong>
                      </span>
                      {selectedRoomObj.isDirty && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-300 border border-amber-400 text-amber-950 font-extrabold text-[10px]">
                          KİRLİ
                        </span>
                      )}
                    </span>
                    {isBlocked ? (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRoomPhysicalStatus(
                            selectedRoomObj.roomNumber,
                            "AVAILABLE",
                            "Reservation Modülü (Kart)"
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px] shrink-0 cursor-pointer"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        <span>SATIŞA AÇ</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRoomPhysicalStatus(
                            selectedRoomObj.roomNumber,
                            "OUT_OF_ORDER",
                            "Reservation Modülü (Kart)"
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-[10px] shrink-0 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" />
                        <span>OOO YAP</span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Grup Kodu (GroupId)
              </label>
              <input
                type="text"
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                placeholder="Örn: GRP-KAYA"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono font-bold uppercase focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          {/* Kanal, Fiyat Planı & Kurumsal Fatura (Split Folio) Alanları */}
          <div className="p-2.5 rounded-md border border-slate-200 bg-slate-50/70 grid grid-cols-1 md:grid-cols-4 gap-2">
            <div>
              <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                Satış Kanalı
              </label>
              <select
                value={channelName}
                onChange={(e) => setChannelName(e.target.value as BookingChannel)}
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-semibold bg-white"
              >
                <option value="DIRECT">DIRECT (Direkt)</option>
                <option value="BOOKING_COM">Booking.com</option>
                <option value="EXPEDIA">Expedia</option>
                <option value="AGENCY">Acenta</option>
                <option value="CORPORATE">Kurumsal</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                Fiyat / Kampanya Planı
              </label>
              <select
                value={ratePlanId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setRatePlanId(chosenId);
                  const plan = ratePlans.find((p) => p.id === chosenId);
                  if (plan) {
                    setChannelName(plan.channelName);
                    setPromoCode(plan.promoCode || "");
                    setCommissionPercent(plan.commissionPercent || 0);
                    const cat =
                      categories.find((c) => c.id === selectedCategoryId) || categories[0];
                    const baseEur = Math.round(
                      cat.defaultRate / (effectiveRates.EUR || 37.5)
                    );
                    const finalEur =
                      plan.adjustmentType === "FIXED_EUR"
                        ? Math.max(1, plan.adjustmentValue)
                        : Math.max(
                            1,
                            Math.round(baseEur * (1 + plan.adjustmentValue / 100))
                          );
                    const baseKeys = Array.from(
                      { length: isDayUseType ? Math.max(1, nights) : nights },
                      (_, i) => addDaysISO(checkInDate, i)
                    );
                    const extraDayUseKeys = isDayUseType
                      ? Object.keys(dailyRatesEUR).filter((k) => k.includes("#"))
                      : [];
                    const targetKeys = [...baseKeys, ...extraDayUseKeys];
                    const effectivePlanEur = isCompType ? 0 : finalEur;
                    const updatedDaily: Record<string, string> = {};
                    targetKeys.forEach((d) => {
                      updatedDaily[d] = String(effectivePlanEur);
                    });
                    setHasEditedRatesManually(true);
                    setDailyRatesEUR(updatedDaily);
                    setTotalPrice(
                      Math.round(
                        targetKeys.length * effectivePlanEur * (effectiveRates.EUR || 37.5) +
                          extraChargesTotal
                      )
                    );
                  }
                }}
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-semibold bg-white"
              >
                <option value="">Standart BAR</option>
                {ratePlans
                  .filter((p) => p.isActive)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                Şirket / Acenta Ünvanı
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Kurumsal / Split Folyo için"
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1 text-[11px]">
                Vergi Dairesi / VKN
              </label>
              <input
                type="text"
                value={companyTaxNo}
                onChange={(e) => setCompanyTaxNo(e.target.value)}
                placeholder="Örn: 1234567890"
                className="w-full border border-slate-300 rounded px-2 py-1 text-xs font-mono bg-white"
              />
            </div>
          </div>
          {mode === "EDIT" &&
            Boolean(initialData?.roomNumber) &&
            roomNumber.trim() !== (initialData?.roomNumber || "") && (
              <div className="p-2.5 rounded-md border border-amber-300 bg-amber-50 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-amber-950 uppercase tracking-wide">
                    Oda Değişikliği Sebebi ({initialData?.roomNumber} → {roomNumber.trim() || "Havuz"})
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {["Misafir Talebi", "Teknik Arıza", "Temizlik / HK", "Upgrade"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRoomChangeReason(preset)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                          roomChangeReason === preset
                            ? "bg-amber-600 border-amber-700 text-white"
                            : "bg-white border-amber-300 text-amber-900 hover:bg-amber-100"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={500}
                  value={roomChangeReason}
                  onChange={(e) => setRoomChangeReason(e.target.value)}
                  placeholder="Oda değişikliği nedenini yazın (örn: Klima arızası nedeniyle misafir taşındı)..."
                  className="w-full border border-amber-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:outline-none focus:border-amber-600"
                />
                {initialData?.lifecycle === "INHOUSE" && (
                  <div className="text-[10px] font-bold text-amber-900">
                    Not: Aktif konaklama taşındığı için boşaltılan Oda {initialData.roomNumber} otomatik olarak KİRLİ işaretlenecektir.
                  </div>
                )}
              </div>
            )}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700 flex items-center gap-1.5">
                <span>KONAKLAMA TİPİ *</span>
                {isDayUseType && (
                  <span className="px-1.5 py-0.5 rounded bg-cyan-100 border border-cyan-300 text-cyan-900 text-[10px] font-extrabold">
                    DAY USE (Aynı Gün)
                  </span>
                )}
                {isCompType && (
                  <span className="px-1.5 py-0.5 rounded bg-violet-100 border border-violet-300 text-violet-900 text-[10px] font-extrabold">
                    COMP
                  </span>
                )}
                {isAgencyDiscType && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-extrabold">
                    AGENCY DISC.
                  </span>
                )}
              </label>
              {roomNumber && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  Oda {roomNumber} ({getCategoryName(selectedCategoryId)})
                </span>
              )}
            </div>
            <select
              value={accommodationType}
              onChange={(e) =>
                handleAccommodationTypeChange(e.target.value as AccommodationType)
              }
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-bold bg-white focus:border-sky-600 focus:outline-none"
            >
              {ACCOMMODATION_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Giriş Tarihi *</label>
              <input
                type="date"
                required
                value={checkInDate}
                onChange={(e) =>
                  handleDateOrCatChange(e.target.value, checkOutDate, selectedCategoryId)
                }
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-medium bg-white"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Çıkış Tarihi * <span className="text-sky-700">({staysLabel})</span>
              </label>
              <input
                type="date"
                required
                min={isDayUseType ? checkInDate : addDaysISO(checkInDate, 1)}
                value={checkOutDate}
                onChange={(e) =>
                  handleDateOrCatChange(checkInDate, e.target.value, selectedCategoryId)
                }
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-medium bg-white"
              />
            </div>
          </div>

          {/* GECE SAYISI VE GÜNLÜK KONAKLAMA ÜCRETLERİ (EURO €) */}
          <div className="p-3 rounded-md bg-sky-50 border border-sky-300 flex items-center justify-between text-xs">
            <span className="font-extrabold text-sky-950 uppercase tracking-wide">
              KONAKLAMA SÜRESİ:
            </span>
            <span className="font-mono font-extrabold text-base text-sky-900 bg-white px-3 py-1 rounded border border-sky-300 shadow-2xs tabular-nums">
              {isDayUseType && nights === 0
                ? `DAY USE (Aynı Gün) · ${formatTrDate(checkInDate)}`
                : `${nights} GECE (${formatTrDate(checkInDate)} — ${formatTrDate(checkOutDate)})`}
            </span>
          </div>

          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-slate-800 text-xs">
                {isDayUseType
                  ? "DAY USE KONAKLAMA ÜCRETİ KALEMLERİ (EURO €)"
                  : "HER GÜN İÇİN KONAKLAMA ÜCRETİ (EURO €)"}
              </span>
              <div className="flex items-center gap-2">
                {isDayUseType && (
                  <button
                    type="button"
                    onClick={handleAddDayUseRateEntry}
                    className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-700 text-white text-[10px] font-bold cursor-pointer"
                  >
                    + Ek Konaklama Kalemi
                  </button>
                )}
                <span className="text-[10px] font-mono text-slate-500">
                  Toplam EUR: <strong className="text-emerald-700">{Object.values(dailyRatesEUR).reduce((acc, v) => acc + (Number(v) || 0), 0).toLocaleString("tr-TR")} €</strong>
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
              {rateEntryKeys.map((rateKey, idx) => {
                const baseDateISO = extractDailyRateDateISO(rateKey);
                const val = dailyRatesEUR[rateKey] ?? "";
                const isExtraRow = rateKey.includes("#");
                const entryLabel = getDailyRateEntryOrderLabel(rateKey, idx, isDayUseType);
                return (
                  <div key={rateKey} className="flex items-center justify-between gap-2 bg-white p-2 rounded border border-slate-200 shadow-2xs">
                    <div className="flex flex-col">
                      <span className="font-bold text-slate-800 text-[11px]">
                        {entryLabel} ({formatTrDate(baseDateISO)})
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{baseDateISO}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={val}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setHasEditedRatesManually(true);
                          setDailyRatesEUR((prev) => {
                            const updated = { ...prev, [rateKey]: nextVal };
                            const sumEUR = Object.values(updated).reduce((acc, v) => acc + (Number(v) || 0), 0);
                            const eurRate = effectiveRates.EUR || 37.5;
                            const totalTL = Math.round(sumEUR * eurRate + extraChargesTotal);
                            setTotalPrice(totalTL);
                            return updated;
                          });
                        }}
                        placeholder="Örn: 100"
                        aria-label={`${formatTrDate(baseDateISO)} Konaklama Ücreti`}
                        className="w-24 px-2 py-1 text-xs font-mono font-bold text-right bg-white border border-slate-300 rounded focus:border-sky-600 focus:outline-none tabular-nums"
                      />
                      <span className="text-xs font-extrabold text-sky-800">€</span>
                      {isExtraRow && (
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraRateEntry(rateKey)}
                          title="Kalemi Kaldır"
                          className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-3">
            {/* Üst Kısım: Döviz Hesaplama & Tahsilat (Sol) ve Ön Ödeme & Deposit (Sağ) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-center pb-2.5 border-b border-slate-200">
              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className="font-extrabold text-slate-700">
                    Döviz Hesaplama &amp; Tahsilat
                  </span>
                  <span className="font-mono font-bold text-sky-800">
                    {hasLockedCheckInRates
                      ? `Sabit Check-In Kuru (${formatTrDate(initialData!.checkInRates!.lockedDate)})`
                      : `TCMB ${activeRateType === "FOREX_BUYING" ? "Alış" : "Satış"} (${ratesBulletinDate})`}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={calcCurrency}
                    onChange={(e) => setCalcCurrency(e.target.value as "EUR" | "USD" | "GBP")}
                    aria-label="Hesaplama Döviz Birimi"
                    className="border border-slate-300 rounded px-2 py-1 text-[11px] font-bold bg-white"
                  >
                    <option value="EUR">EUR ({effectiveRates.EUR.toFixed(4)} TL)</option>
                    <option value="USD">USD ({effectiveRates.USD.toFixed(4)} TL)</option>
                    <option value="GBP">GBP ({effectiveRates.GBP.toFixed(4)} TL)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={calcForeignAmount}
                    onChange={(e) => setCalcForeignAmount(e.target.value)}
                    placeholder={`Tutar (${calcCurrency})`}
                    className="w-28 border border-slate-300 rounded px-2 py-1 text-[11px] font-mono font-bold bg-white tabular-nums"
                  />
                  <span className="text-[11px] font-mono font-extrabold text-slate-800 tabular-nums">
                    = {convertedForeignTry.toLocaleString("tr-TR")} TL
                  </span>
                  <div className="flex items-center gap-1 ml-auto">
                    <button
                      type="button"
                      disabled={convertedForeignTry <= 0}
                      onClick={() => {
                        if (convertedForeignTry > 0) {
                          setHasEditedRatesManually(true);
                          setTotalPrice(convertedForeignTry);
                        }
                      }}
                      className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      Total&apos;e Yaz
                    </button>
                    <button
                      type="button"
                      disabled={convertedForeignTry <= 0}
                      onClick={() => {
                        if (convertedForeignTry > 0) {
                          setPaidAmount((prev) =>
                            Math.min(
                              totalPrice > 0 ? totalPrice : convertedForeignTry,
                              prev + convertedForeignTry
                            )
                          );
                          setCalcForeignAmount("");
                        }
                      }}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer disabled:cursor-not-allowed"
                    >
                      Ödeme Ekle
                    </button>
                  </div>
                </div>
              </div>

              {/* Sağ Taraf: Ön Ödeme & Deposit */}
              <div className="flex flex-col gap-1">
                <label className="font-bold text-slate-700 text-xs">Ön Ödeme &amp; Deposit</label>
                <input
                  type="number"
                  min={0}
                  max={totalPrice}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Math.max(0, Number(e.target.value)))}
                  className="w-full border border-emerald-400 rounded px-2 py-1 font-bold text-xs bg-white text-emerald-900 tabular-nums"
                />
              </div>
            </div>

            {/* Alt Kısım: Total Ödeme ve Kalan Ödeme */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-bold text-slate-600 block mb-1">Total Ödeme (TL)</label>
                <input
                  type="number"
                  min={0}
                  value={totalPrice}
                  onChange={(e) => setTotalPrice(Math.max(0, Number(e.target.value)))}
                  className="w-full border border-slate-300 rounded px-2 py-1 font-bold text-xs bg-white tabular-nums"
                />
                <div className="mt-1 text-[10px] font-mono text-slate-600 tabular-nums">
                  ≈ {(totalPrice / effectiveRates.EUR).toFixed(2)} € ·{" "}
                  {(totalPrice / effectiveRates.USD).toFixed(2)} $ ·{" "}
                  {(totalPrice / effectiveRates.GBP).toFixed(2)} £
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-600 block mb-1">Kalan Ödeme</label>
                <div
                  className={`w-full px-2 py-1 rounded border font-extrabold text-xs tabular-nums ${
                    remainingPayment > 0
                      ? "bg-amber-50 border-amber-300 text-amber-800"
                      : "bg-emerald-50 border-emerald-300 text-emerald-800"
                  }`}
                >
                  {remainingPayment.toLocaleString("tr-TR")} TL
                </div>
                {remainingPayment > 0 && (
                  <div className="mt-1 text-[10px] font-mono font-bold text-amber-800 tabular-nums">
                    ≈ {(remainingPayment / effectiveRates.EUR).toFixed(2)} € ·{" "}
                    {(remainingPayment / effectiveRates.USD).toFixed(2)} $ ·{" "}
                    {(remainingPayment / effectiveRates.GBP).toFixed(2)} £
                  </div>
                )}
              </div>
            </div>

            {extraChargesTotal > 0 && (
              <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-indigo-800 font-semibold">
                <span>Ekstra POST Hizmetleri ({initialData?.extraCharges?.length} kalem):</span>
                <span className="font-mono font-bold tabular-nums">
                  +{extraChargesTotal.toLocaleString("tr-TR")} TL
                </span>
              </div>
            )}
            {initialData?.checkInPayment && (
              <div className="pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-950 bg-sky-50/70 rounded px-2 py-1">
                <span className="inline-flex items-center gap-1 font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                  <span>
                    Kayıtlı Check-In Ödemesi ({formatTrDate(initialData.checkInPayment.lockedDate)}):
                  </span>
                </span>
                <span className="font-mono font-extrabold tabular-nums">
                  {formatForeignCurrencyValue(
                    initialData.checkInPayment.amount,
                    initialData.checkInPayment.currency
                  )}{" "}
                  ={" "}
                  {initialData.checkInPayment.tlAmount.toLocaleString("tr-TR", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{" "}
                  TL (Kur: {initialData.checkInPayment.lockedRate.toFixed(4)})
                </span>
              </div>
            )}
            {initialData?.checkInRates && (
              <div className="pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
                <span className="inline-flex items-center gap-1 font-bold">
                  <Lock className="w-3 h-3 text-emerald-700" />
                  <span>
                    Check-In Kuru Sabit ({formatTrDate(initialData.checkInRates.lockedDate)} ·{" "}
                    {initialData.checkInRates.source})
                  </span>
                </span>
                <span className="font-mono font-bold tabular-nums">
                  EUR {initialData.checkInRates.EUR.toFixed(4)} · USD{" "}
                  {initialData.checkInRates.USD.toFixed(4)} · GBP{" "}
                  {initialData.checkInRates.GBP.toFixed(4)}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 rounded-md border border-slate-200 bg-slate-50/70">
            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
              <div>
                <div className="font-bold text-slate-800 text-xs">Ek Yatak (Extra Bed)</div>
                <div className="text-[10px] text-slate-500">Oda içine ilave yatak kurulumu</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setExtraBed((prev) => Math.max(0, prev - 1))}
                  className="w-6 h-6 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-800 cursor-pointer"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono font-extrabold text-xs text-slate-900">
                  {extraBed}
                </span>
                <button
                  type="button"
                  onClick={() => setExtraBed((prev) => Math.min(4, prev + 1))}
                  className="w-6 h-6 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-800 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
              <div>
                <div className="font-bold text-slate-800 text-xs">Baby Cot (Bebek Yatağı)</div>
                <div className="text-[10px] text-slate-500">Bebek yatağı / beşik kurulumu</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBabyCot((prev) => Math.max(0, prev - 1))}
                  className="w-6 h-6 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-800 cursor-pointer"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono font-extrabold text-xs text-slate-900">
                  {babyCot}
                </span>
                <button
                  type="button"
                  onClick={() => setBabyCot((prev) => Math.min(4, prev + 1))}
                  className="w-6 h-6 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 font-extrabold text-slate-800 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
              <StickyNote className="w-3.5 h-3.5 text-slate-500" />
              Notlar / Serbest Not
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misafir notları, özel istekler, geliş saati..."
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-slate-50/60 focus:bg-white focus:outline-none focus:border-sky-600 resize-y"
            />
          </div>

          {isActiveCancellable && showCancelPanel && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-300 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label className="font-extrabold text-rose-950 flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5 text-rose-600" />
                  <span>REZERVASYON İPTAL NEDENİ *</span>
                </label>
                <span className="text-[10px] font-mono text-rose-700">
                  {cancelReason.length}/500
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  "Misafir talebiyle iptal",
                  "Tarih / plan değişikliği",
                  "No-Show (Gelmedi)",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCancelReason(preset);
                      setCancelError("");
                    }}
                    className="px-2 py-0.5 rounded bg-white hover:bg-rose-100 border border-rose-200 text-[10px] font-bold text-rose-900 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  if (cancelError) setCancelError("");
                }}
                placeholder="İptal nedenini detaylı not olarak yazın..."
                className="w-full border border-rose-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-900 focus:outline-none focus:border-rose-600 resize-y"
              />

              {cancelError && (
                <div className="text-[11px] font-bold text-rose-700">{cancelError}</div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => {
                    setShowCancelPanel(false);
                    setCancelError("");
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => void handleConfirmCancel()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold tracking-wide cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>{isCancelling ? "İPTAL EDİLİYOR..." : "İPTALİ ONAYLA"}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
            <div>
              {isActiveCancellable && onCancel && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelPanel((prev) => !prev);
                    setCancelError("");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold tracking-wide cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Rezervasyonu İptal Et</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRegistrationCardPopup(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-800 font-extrabold tracking-wide cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-sky-600" />
                <span>Reservation Card</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold tracking-wide cursor-pointer"
              >
                KAPAT
              </button>
              {!isCancelledRes && (
                <button
                  type="submit"
                  className="px-5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold tracking-wide shadow-xs cursor-pointer"
                >
                  SAVE
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {showRegistrationCardPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl border border-slate-200 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/10 text-sky-700 border border-sky-300">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">
                    Reservation Card (Kayıt Kartı)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Misafir konaklama kayıt belgesi işlemleri
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRegistrationCardPopup(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="font-bold text-slate-800 mb-1">
                {firstName} {lastName} (Oda: {roomNumber || "Atanmadı"})
              </p>
              <p>
                Giriş: {formatTrDate(checkInDate)} · Çıkış: {formatTrDate(checkOutDate)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Firestore hafızasında kayıtlı Registration Card belgesini görüntüleyebilir veya yazdırabilirsiniz.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowRegistrationCardPopup(false);
                  handleViewRegistrationCard();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>GÖSTER</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRegistrationCardPopup(false);
                  handlePrintRegistrationCard();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>PRINT ET</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const INITIAL_ROOM_REQUESTS: Record<string, RoomRequests> = {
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

function buildDummyReservations(systemToday: string): Reservation[] {
  return [
    {
      id: "DUMMY-01",
      resCode: "SF-9001",
      roomNumber: null,
      firstName: "ORHAN",
      lastName: "PAMUK",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 2),
      nights: 2,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 9000,
      totalAmount: 9000,
      notes: "Test Rezervasyonu 1 - Tam Ödeme",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-02",
      resCode: "SF-9002",
      roomNumber: null,
      firstName: "HALİDE EDİP",
      lastName: "ADIVAR",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 3),
      nights: 3,
      categoryId: "CAT-2",
      paymentStatus: "ODENDI",
      paidAmount: 12000,
      totalAmount: 12000,
      notes: "Test Rezervasyonu 2 - Tam Ödeme",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-03",
      resCode: "SF-9003",
      roomNumber: null,
      firstName: "YAHYA KEMAL",
      lastName: "BEYATLI",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 1),
      nights: 1,
      categoryId: "CAT-3",
      paymentStatus: "ODENDI",
      paidAmount: 3800,
      totalAmount: 3800,
      notes: "Test Rezervasyonu 3 - Tam Ödeme",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-04",
      resCode: "SF-9004",
      roomNumber: null,
      firstName: "ATİLLA",
      lastName: "İLHAN",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 4),
      nights: 4,
      categoryId: "CAT-4",
      paymentStatus: "KISMI_ODENDI",
      paidAmount: 5000,
      totalAmount: 13600,
      notes: "Test Rezervasyonu 4 - Kısmi Ödeme",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-05",
      resCode: "SF-9005",
      roomNumber: null,
      firstName: "NAZIM",
      lastName: "HİKMET",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 2),
      nights: 2,
      categoryId: "CAT-5",
      paymentStatus: "KISMI_ODENDI",
      paidAmount: 4000,
      totalAmount: 8600,
      notes: "Test Rezervasyonu 5 - Kısmi Ödeme",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-06",
      resCode: "SF-9006",
      roomNumber: null,
      firstName: "SABAHATTİN",
      lastName: "ALİ",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 3),
      nights: 3,
      categoryId: "CAT-6",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 11400,
      notes: "Test Rezervasyonu 6 - Ödenmedi",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-07",
      resCode: "SF-9007",
      roomNumber: null,
      firstName: "OĞUZ",
      lastName: "ATAY",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 5),
      nights: 5,
      categoryId: "CAT-7",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 18000,
      notes: "Test Rezervasyonu 7 - Ödenmedi",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-08",
      resCode: "SF-9008",
      roomNumber: null,
      firstName: "ORHAN",
      lastName: "KEMAL",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 2),
      nights: 2,
      categoryId: "CAT-8",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 6400,
      notes: "Test Rezervasyonu 8 - Ödenmedi",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-09",
      resCode: "SF-9009",
      roomNumber: null,
      firstName: "YAŞAR",
      lastName: "KEMAL",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 4),
      nights: 4,
      categoryId: "CAT-1",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 18000,
      notes: "Test Rezervasyonu 9 - Ödenmedi",
      lifecycle: "INHOUSE",
    },
    {
      id: "DUMMY-10",
      resCode: "SF-9010",
      roomNumber: null,
      firstName: "REŞAT NURİ",
      lastName: "GÜNTEKİN",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 3),
      nights: 3,
      categoryId: "CAT-2",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 12000,
      notes: "Test Rezervasyonu 10 - Ödenmedi",
      lifecycle: "INHOUSE",
    },
  ];
}

function buildInitialReservations(
  systemToday: string,
  yesterday: string,
  tomorrow: string,
  next3Days: string
): Reservation[] {
  return [
    ...buildDummyReservations(systemToday),
    // --- BUGÜN GİRİŞ YAPACAKLAR (ARRIVALS) ---
    {
      id: "R-101",
      resCode: "SF-8192",
      roomNumber: "4101",
      firstName: "AHMET",
      lastName: "YILMAZ",
      checkIn: systemToday,
      checkOut: next3Days,
      nights: 3,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 13500,
      totalAmount: 13500,
      notes: "Yüksek kat ve sessiz oda talep edildi.",
      lifecycle: "CONFIRMED",
    },
    {
      id: "R-102",
      resCode: "SF-8193",
      roomNumber: null,
      firstName: "MELİS",
      lastName: "ŞEN",
      checkIn: systemToday,
      checkOut: addDaysISO(systemToday, 2),
      nights: 2,
      categoryId: "CAT-4",
      paymentStatus: "KISMI_ODENDI",
      paidAmount: 3400,
      totalAmount: 6800,
      notes: "14:30 gibi giriş yapacak.",
      lifecycle: "CONFIRMED",
    },
    {
      id: "R-103",
      groupId: "GRP-KAYA",
      resCode: "SF-3104",
      roomNumber: "4201",
      firstName: "SELİN",
      lastName: "KAYA",
      checkIn: systemToday,
      checkOut: next3Days,
      nights: 3,
      categoryId: "CAT-2",
      paymentStatus: "ODENDI",
      paidAmount: 12000,
      totalAmount: 12000,
      notes: "Çoklu oda rezervasyonu (1/2)",
      lifecycle: "CONFIRMED",
    },
    {
      id: "R-104",
      groupId: "GRP-KAYA",
      resCode: "SF-3105",
      roomNumber: "4203",
      firstName: "SELİN",
      lastName: "KAYA",
      checkIn: systemToday,
      checkOut: next3Days,
      nights: 3,
      categoryId: "CAT-6",
      paymentStatus: "ODENMEDI",
      paidAmount: 0,
      totalAmount: 11400,
      notes: "Çoklu oda rezervasyonu (2/2)",
      lifecycle: "CONFIRMED",
    },

    // --- HALİHAZIRDA KONAKLAYANLAR (INHOUSE) ---
    {
      id: "R-201",
      resCode: "SF-7710",
      roomNumber: "4104",
      firstName: "CAN",
      lastName: "DEMİR",
      checkIn: yesterday,
      checkOut: tomorrow,
      nights: 3,
      categoryId: "CAT-2",
      paymentStatus: "ODENDI",
      paidAmount: 12000,
      totalAmount: 12000,
      notes: "",
      lifecycle: "INHOUSE",
      checkedInAt: "14:10",
    },
    {
      id: "R-202",
      resCode: "SF-7712",
      roomNumber: "4301",
      firstName: "ELİF",
      lastName: "ŞEN",
      checkIn: systemToday,
      checkOut: next3Days,
      nights: 3,
      categoryId: "CAT-3",
      paymentStatus: "ODENDI",
      paidAmount: 11400,
      totalAmount: 11400,
      notes: "Erken giriş yapıldı.",
      lifecycle: "INHOUSE",
      checkedInAt: "10:15",
    },
    {
      id: "R-203",
      resCode: "SF-7715",
      roomNumber: "4402",
      firstName: "HAKAN",
      lastName: "ACAR",
      checkIn: yesterday,
      checkOut: tomorrow,
      nights: 3,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 13500,
      totalAmount: 13500,
      notes: "",
      lifecycle: "INHOUSE",
      checkedInAt: "15:20",
    },

    // --- BUGÜN ÇIKIŞ YAPACAKLAR (DUE OUTS) ---
    {
      id: "R-301",
      resCode: "SF-6501",
      roomNumber: "4103",
      firstName: "MELİSA",
      lastName: "KAYA",
      checkIn: yesterday,
      checkOut: systemToday,
      nights: 2,
      categoryId: "CAT-8",
      paymentStatus: "ODENDI",
      paidAmount: 6400,
      totalAmount: 6400,
      notes: "",
      lifecycle: "INHOUSE",
      checkedInAt: "13:00",
    },
    {
      id: "R-302",
      resCode: "SF-6502",
      roomNumber: "4205",
      firstName: "ÖMER",
      lastName: "AVCI",
      checkIn: yesterday,
      checkOut: systemToday,
      nights: 2,
      categoryId: "CAT-7",
      paymentStatus: "KISMI_ODENDI",
      paidAmount: 6000,
      totalAmount: 7200,
      notes: "Kalan 1.200 TL çıkışta tahsil edilecek.",
      lifecycle: "INHOUSE",
      checkedInAt: "14:40",
    },
    {
      id: "R-303",
      resCode: "SF-6503",
      roomNumber: "4304",
      firstName: "DERYA",
      lastName: "KARA",
      checkIn: yesterday,
      checkOut: systemToday,
      nights: 2,
      categoryId: "CAT-4",
      paymentStatus: "ODENDI",
      paidAmount: 6800,
      totalAmount: 6800,
      notes: "",
      lifecycle: "INHOUSE",
      checkedInAt: "12:15",
    },
    {
      id: "R-304",
      resCode: "SF-6504",
      roomNumber: "4405",
      firstName: "UFUK",
      lastName: "ÖZKAN",
      checkIn: yesterday,
      checkOut: systemToday,
      nights: 2,
      categoryId: "CAT-1",
      paymentStatus: "KISMI_ODENDI",
      paidAmount: 8550,
      totalAmount: 9000,
      notes: "Kalan 450 TL tahsil edilecek.",
      lifecycle: "INHOUSE",
      checkedInAt: "16:05",
    },

    // --- BUGÜN ÇIKIŞI TAMAMLANANLAR (CHECKED OUT) ---
    {
      id: "R-401",
      resCode: "SF-6490",
      roomNumber: "4102",
      firstName: "BURAK",
      lastName: "ÖZKAN",
      checkIn: yesterday,
      checkOut: systemToday,
      nights: 2,
      categoryId: "CAT-4",
      paymentStatus: "ODENDI",
      paidAmount: 6800,
      totalAmount: 6800,
      notes: "Hipoalerjenik yastık ve ekstra havlu talep edildi.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "09:45",
    },

    // --- SON 6 GÜNÜN TAMAMLANMIŞ KONAKLAMALARI (DOLULUK TRENDİ VERİSİ) ---
    {
      id: "R-501",
      resCode: "SF-6101",
      roomNumber: "4101",
      firstName: "KEREM",
      lastName: "AYDIN",
      checkIn: addDaysISO(systemToday, -6),
      checkOut: addDaysISO(systemToday, -3),
      nights: 3,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 13500,
      totalAmount: 13500,
      notes: "Geç çıkış (14:00) sağlandı, kurumsal fatura kesildi.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:00",
    },
    {
      id: "R-502",
      resCode: "SF-6102",
      roomNumber: "4402",
      firstName: "ZEYNEP",
      lastName: "KOÇ",
      checkIn: addDaysISO(systemToday, -6),
      checkOut: addDaysISO(systemToday, -2),
      nights: 4,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 18000,
      totalAmount: 18000,
      notes: "Meyve sepeti ikram edildi; balkonlu kat tercih ediyor.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:20",
    },
    {
      id: "R-503",
      resCode: "SF-6103",
      roomNumber: "4403",
      firstName: "EMRE",
      lastName: "DOĞAN",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -2),
      nights: 2,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 9000,
      totalAmount: 9000,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:30",
    },
    {
      id: "R-504",
      resCode: "SF-6104",
      roomNumber: "4405",
      firstName: "ALPER",
      lastName: "TEKİN",
      checkIn: addDaysISO(systemToday, -5),
      checkOut: addDaysISO(systemToday, -3),
      nights: 2,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 9000,
      totalAmount: 9000,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:45",
    },
    {
      id: "R-505",
      resCode: "SF-6105",
      roomNumber: "4201",
      firstName: "NAZ",
      lastName: "ERDEM",
      checkIn: addDaysISO(systemToday, -6),
      checkOut: addDaysISO(systemToday, -3),
      nights: 3,
      categoryId: "CAT-2",
      paymentStatus: "ODENDI",
      paidAmount: 12000,
      totalAmount: 12000,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:50",
    },
    {
      id: "R-506",
      resCode: "SF-6106",
      roomNumber: "4104",
      firstName: "CEM",
      lastName: "ASLAN",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -2),
      nights: 2,
      categoryId: "CAT-2",
      paymentStatus: "ODENDI",
      paidAmount: 8000,
      totalAmount: 8000,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:10",
    },
    {
      id: "R-507",
      resCode: "SF-6107",
      roomNumber: "4301",
      firstName: "DENİZ",
      lastName: "YILDIZ",
      checkIn: addDaysISO(systemToday, -5),
      checkOut: addDaysISO(systemToday, -2),
      nights: 3,
      categoryId: "CAT-3",
      paymentStatus: "ODENDI",
      paidAmount: 11400,
      totalAmount: 11400,
      notes: "Havaalanı VIP transfer düzenlendi.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:15",
    },
    {
      id: "R-508",
      resCode: "SF-6108",
      roomNumber: "4302",
      firstName: "TOLGA",
      lastName: "KURT",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -1),
      nights: 3,
      categoryId: "CAT-3",
      paymentStatus: "ODENDI",
      paidAmount: 11400,
      totalAmount: 11400,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "12:00",
    },
    {
      id: "R-509",
      resCode: "SF-6109",
      roomNumber: "4202",
      firstName: "SİMGE",
      lastName: "BULUT",
      checkIn: addDaysISO(systemToday, -6),
      checkOut: addDaysISO(systemToday, -4),
      nights: 2,
      categoryId: "CAT-4",
      paymentStatus: "ODENDI",
      paidAmount: 6800,
      totalAmount: 6800,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:40",
    },
    {
      id: "R-510",
      resCode: "SF-6110",
      roomNumber: "4304",
      firstName: "MURAT",
      lastName: "ÇELİK",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -2),
      nights: 2,
      categoryId: "CAT-4",
      paymentStatus: "ODENDI",
      paidAmount: 6800,
      totalAmount: 6800,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:30",
    },
    {
      id: "R-511",
      resCode: "SF-6111",
      roomNumber: "4303",
      firstName: "İREM",
      lastName: "ARSLAN",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -1),
      nights: 3,
      categoryId: "CAT-5",
      paymentStatus: "ODENDI",
      paidAmount: 12900,
      totalAmount: 12900,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:05",
    },
    {
      id: "R-512",
      resCode: "SF-6112",
      roomNumber: "4404",
      firstName: "KADİR",
      lastName: "ŞAHİN",
      checkIn: addDaysISO(systemToday, -3),
      checkOut: addDaysISO(systemToday, -1),
      nights: 2,
      categoryId: "CAT-5",
      paymentStatus: "ODENDI",
      paidAmount: 8600,
      totalAmount: 8600,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:25",
    },
    {
      id: "R-513",
      resCode: "SF-6113",
      roomNumber: "4203",
      firstName: "ECE",
      lastName: "GÜNEŞ",
      checkIn: addDaysISO(systemToday, -5),
      checkOut: addDaysISO(systemToday, -3),
      nights: 2,
      categoryId: "CAT-6",
      paymentStatus: "ODENDI",
      paidAmount: 7600,
      totalAmount: 7600,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:50",
    },
    {
      id: "R-514",
      resCode: "SF-6114",
      roomNumber: "4305",
      firstName: "BARIŞ",
      lastName: "AKSOY",
      checkIn: addDaysISO(systemToday, -6),
      checkOut: addDaysISO(systemToday, -3),
      nights: 3,
      categoryId: "CAT-7",
      paymentStatus: "ODENDI",
      paidAmount: 10800,
      totalAmount: 10800,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:55",
    },
    {
      id: "R-515",
      resCode: "SF-6115",
      roomNumber: "4205",
      firstName: "GİZEM",
      lastName: "POLAT",
      checkIn: addDaysISO(systemToday, -4),
      checkOut: addDaysISO(systemToday, -2),
      nights: 2,
      categoryId: "CAT-7",
      paymentStatus: "ODENDI",
      paidAmount: 7200,
      totalAmount: 7200,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:15",
    },
    {
      id: "R-516",
      resCode: "SF-6116",
      roomNumber: "4103",
      firstName: "ONUR",
      lastName: "TAŞ",
      checkIn: addDaysISO(systemToday, -5),
      checkOut: addDaysISO(systemToday, -2),
      nights: 3,
      categoryId: "CAT-8",
      paymentStatus: "ODENDI",
      paidAmount: 9600,
      totalAmount: 9600,
      notes: "",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:05",
    },
    {
      id: "R-517",
      resCode: "SF-5904",
      roomNumber: "4402",
      firstName: "AHMET",
      lastName: "YILMAZ",
      checkIn: addDaysISO(systemToday, -32),
      checkOut: addDaysISO(systemToday, -29),
      nights: 3,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 13500,
      totalAmount: 13500,
      notes: "Sadık misafir: Asansörden uzak sessiz oda ve sert ortopedik yastık istiyor.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "10:35",
    },
    {
      id: "R-518",
      resCode: "SF-5918",
      roomNumber: "4101",
      firstName: "ZEYNEP",
      lastName: "KOÇ",
      checkIn: addDaysISO(systemToday, -25),
      checkOut: addDaysISO(systemToday, -22),
      nights: 3,
      categoryId: "CAT-1",
      paymentStatus: "ODENDI",
      paidAmount: 13500,
      totalAmount: 13500,
      notes: "Oda içi kahve makinesi için ekstra kapsül talep etmişti.",
      lifecycle: "CHECKED_OUT",
      checkedOutAt: "11:10",
    },
  ];
}

function buildReservationCreatePayload(res: Reservation, ownerId: string) {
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

function buildRoomCreatePayload(rm: HotelRoom, ownerId: string) {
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

// ============================================================================
// 5. ANA UYGULAMA: DeCAMONDO BOSPHORUS PMS (CLOUD FIRESTORE REAL-TIME)
// ============================================================================
function getLocalTodayISO() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function DecamondoBosphorusPmsInner() {
  const { tokens } = usePmsTheme();
  const realToday = useMemo(() => getLocalTodayISO(), []);
  const seedYesterday = useMemo(() => addDaysISO(realToday, -2), [realToday]);
  const seedTomorrow = useMemo(() => addDaysISO(realToday, 1), [realToday]);
  const seedNext3Days = useMemo(() => addDaysISO(realToday, 3), [realToday]);

  const [activeBusinessDate, setActiveBusinessDate] = useState<string>(() => {
    try {
      const saved = localStorage.getItem("stayflow_active_business_date");
      if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
        return saved;
      }
    } catch {}
    return "2026-11-26";
  });
  const updateBusinessDate = (newDate: string) => {
    if (typeof newDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
      setActiveBusinessDate(newDate);
      try {
        localStorage.setItem("stayflow_active_business_date", newDate);
      } catch {}
    }
  };
  const systemToday = activeBusinessDate;
  const nextBusinessDate = useMemo(() => addDaysISO(systemToday, 1), [systemToday]);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firestoreLoaded, setFirestoreLoaded] = useState(false);

  const [activeModule, setActiveModule] = useState<MainModule>("DASHBOARD");
  const [isModuleTransitioning, setIsModuleTransitioning] = useState(false);
  const [moduleProgressKey, setModuleProgressKey] = useState(0);

  const handleModuleChange = (mod: MainModule) => {
    if (mod === activeModule) return;
    setActiveModule(mod);
    setIsModuleTransitioning(true);
    setModuleProgressKey((prev) => prev + 1);
    setTimeout(() => {
      setIsModuleTransitioning(false);
    }, 200);
  };
  const [headerCols, setHeaderCols] = useState<{
    col1: TopBarItemId[];
    col2: TopBarItemId[];
    col3: TopBarItemId[];
    col4: TopBarItemId[];
    col5: TopBarItemId[];
    col6: TopBarItemId[];
  }>(() => {
    try {
      const saved = localStorage.getItem("stayflow_fixed_header_cols_v6");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed &&
          parsed.col1 &&
          parsed.col2 &&
          parsed.col3 &&
          parsed.col4 &&
          parsed.col5 &&
          parsed.col6
        ) {
          const stripRemoved = (arr: TopBarItemId[]) =>
            arr.filter((id) => (id as string) !== "ROOM_CALENDAR");
          const cleaned = {
            col1: stripRemoved(parsed.col1),
            col2: stripRemoved(parsed.col2),
            col3: stripRemoved(parsed.col3),
            col4: stripRemoved(parsed.col4),
            col5: stripRemoved(parsed.col5),
            col6: stripRemoved(parsed.col6),
          };
          const allItems = [
            ...cleaned.col1,
            ...cleaned.col2,
            ...cleaned.col3,
            ...cleaned.col4,
            ...cleaned.col5,
            ...cleaned.col6,
          ];
          if (!allItems.includes("RAPORLAR")) cleaned.col5.push("RAPORLAR");
          if (!allItems.includes("TALEPLER")) cleaned.col3.push("TALEPLER");
          if (!allItems.includes("HOUSEKEEPING")) cleaned.col3.push("HOUSEKEEPING");
          if (!allItems.includes("GUEST_CRM")) cleaned.col4.push("GUEST_CRM");
          if (!allItems.includes("LOST_AND_FOUND")) cleaned.col3.push("LOST_AND_FOUND");
          if (!allItems.includes("MINIBAR_POS")) cleaned.col4.push("MINIBAR_POS");
          if (!allItems.includes("PREVENTIVE_MAINTENANCE")) cleaned.col3.push("PREVENTIVE_MAINTENANCE");
          if (!allItems.includes("RATE_PLANS")) cleaned.col4.push("RATE_PLANS");
          if (!allItems.includes("CHANNEL_MANAGER")) cleaned.col4.push("CHANNEL_MANAGER");
          if (!allItems.includes("WHATSAPP_GROUP")) cleaned.col1.push("WHATSAPP_GROUP");
          return cleaned;
        }
      }
    } catch {}
    return {
      col1: ["DASHBOARD", "NEW_RESERVATION", "END_OF_DAY", "WHATSAPP_GROUP"],
      col2: ["RESERVATION", "ARRIVALS", "INHOUSE_RACK", "DUE_OUTS", "CHECKED_OUT"],
      col3: [
        "ROOM_CHANGE",
        "HOUSEKEEPING",
        "TALEPLER",
        "LOST_AND_FOUND",
        "PREVENTIVE_MAINTENANCE",
      ],
      col4: [
        "GROUP_RESERVATIONS",
        "MINIBAR_POS",
        "GUEST_CRM",
        "RATE_PLANS",
        "CHANNEL_MANAGER",
      ],
      col5: ["PAST_RESERVATIONS", "OCCUPANCY_REPORT", "SHIFT_HANDOVER", "RAPORLAR"],
      col6: ["SETTINGS", "THEME", "GUEST_HISTORY", "LOGOUT"],
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem("stayflow_fixed_header_cols_v6", JSON.stringify(headerCols));
    } catch {}
  }, [headerCols]);
  const [draggedHeaderItem, setDraggedHeaderItem] = useState<{ id: TopBarItemId; fromCol: string } | null>(null);
  const [draggedInhouseResId, setDraggedInhouseResId] = useState<string | null>(null);
  const [dragOverRoomNumber, setDragOverRoomNumber] = useState<string | null>(null);
  const [channelConnections, setChannelConnections] = useState<ChannelConnectionConfig[]>([]);
  const [otaLogs, setOtaLogs] = useState<OtaWebhookEventLog[]>([]);

  const handleDropOnItem = (
    targetId: TopBarItemId,
    targetCol: "col1" | "col2" | "col3" | "col4" | "col5" | "col6"
  ) => {
    if (!draggedHeaderItem) return;
    const { id: draggedId, fromCol } = draggedHeaderItem;
    if (fromCol === targetCol && draggedId === targetId) return;

    setHeaderCols((prev) => {
      const next = {
        col1: [...prev.col1],
        col2: [...prev.col2],
        col3: [...prev.col3],
        col4: [...prev.col4],
        col5: [...prev.col5],
        col6: [...prev.col6],
      };
      next[fromCol as keyof typeof next] = next[fromCol as keyof typeof next].filter((i) => i !== draggedId);
      const targetList = next[targetCol];
      const targetIdx = targetList.indexOf(targetId);
      if (targetIdx >= 0) {
        targetList.splice(targetIdx, 0, draggedId);
      } else {
        targetList.push(draggedId);
      }
      return next;
    });
    setDraggedHeaderItem(null);
  };

  const handleDropOnColumn = (targetCol: "col1" | "col2" | "col3" | "col4" | "col5" | "col6") => {
    if (!draggedHeaderItem) return;
    const { id: draggedId, fromCol } = draggedHeaderItem;
    if (fromCol === targetCol) return;

    setHeaderCols((prev) => {
      const next = {
        col1: [...prev.col1],
        col2: [...prev.col2],
        col3: [...prev.col3],
        col4: [...prev.col4],
        col5: [...prev.col5],
        col6: [...prev.col6],
      };
      next[fromCol as keyof typeof next] = next[fromCol as keyof typeof next].filter((i) => i !== draggedId);
      next[targetCol].push(draggedId);
      return next;
    });
    setDraggedHeaderItem(null);
  };
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>("MANAGER");
  const [occupancyThreshold, setOccupancyThreshold] = useState<number>(90);
  const [categories, setCategories] = useState<RoomCategory[]>(INITIAL_CATEGORIES);
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [roomRequests, setRoomRequests] = useState<Record<string, RoomRequests>>({});
  const [archivedRoomRequests, setArchivedRoomRequests] = useState<ArchivedRoomRequestRecord[]>([]);
  const [roomChangeLogs, setRoomChangeLogs] = useState<RoomChangeLogEntry[]>([]);
  const [guestProfiles, setGuestProfiles] = useState<GuestProfile[]>([]);
  const [lostFoundItems, setLostFoundItems] = useState<LostFoundItem[]>([]);
  const [posCatalog, setPosCatalog] = useState<PosCatalogItem[]>([]);
  const [maintenanceTasks, setMaintenanceTasks] = useState<MaintenanceTask[]>([]);
  const [ratePlans, setRatePlans] = useState<RatePlan[]>([]);
  const [channelConfigs, setChannelConfigs] = useState<ChannelConnectionConfig[]>([
    { provider: "BOOKING_COM", name: "Booking.com Extranet / Connectivity API", isActive: true, apiKey: "bk_live_99a81827376a", apiSecret: "secret_bk_***771", hotelId: "TR_IST_99182", webhookUrl: "https://pms.cloud/api/webhooks/booking", syncStatus: "SYNCED", lastSyncedAt: "Bugün 10:45", autoAcceptReservations: true, defaultChannelCommission: 18 },
    { provider: "EXPEDIA", name: "Expedia Partner Central (EPS API)", isActive: true, apiKey: "exp_live_447182930", apiSecret: "secret_exp_***882", hotelId: "EXP_881920", webhookUrl: "https://pms.cloud/api/webhooks/expedia", syncStatus: "SYNCED", lastSyncedAt: "Bugün 11:12", autoAcceptReservations: true, defaultChannelCommission: 17 },
    { provider: "AIRBNB", name: "Airbnb API (Host Connectivity)", isActive: false, apiKey: "", apiSecret: "", hotelId: "", webhookUrl: "https://pms.cloud/api/webhooks/airbnb", syncStatus: "IDLE", autoAcceptReservations: false, defaultChannelCommission: 15 },
    { provider: "HOTELRUNNER", name: "HotelRunner Channel Manager Gateway", isActive: true, apiKey: "hr_live_token_77182", apiSecret: "secret_hr_***331", hotelId: "HR_HOTEL_441", webhookUrl: "https://pms.cloud/api/webhooks/hotelrunner", syncStatus: "SYNCED", lastSyncedAt: "Bugün 09:30", autoAcceptReservations: true, defaultChannelCommission: 12 },
    { provider: "SITEMINDER", name: "SiteMinder (iGMS / YieldPlanet)", isActive: false, apiKey: "", apiSecret: "", hotelId: "", webhookUrl: "https://pms.cloud/api/webhooks/siteminder", syncStatus: "IDLE", autoAcceptReservations: false, defaultChannelCommission: 12 },
  ]);
  const [otaWebhookLogs, setOtaWebhookLogs] = useState<OtaWebhookEventLog[]>([
    {
      id: "log_1",
      provider: "BOOKING_COM",
      eventAction: "NEW_RESERVATION",
      payloadSummary: "Rezervasyon #BK-99182: AHMAD AHMADOV (Oda Tipi: Deluxe Bosphorus, 2 Gece, 31,909 TL)",
      receivedAt: "Bugün 10:45",
      status: "SUCCESS",
    },
    {
      id: "log_2",
      provider: "EXPEDIA",
      eventAction: "MODIFICATION",
      payloadSummary: "Rezervasyon #EXP-4481: ERDEM ŞEKER (Tarih Güncellemesi)",
      receivedAt: "Bugün 11:12",
      status: "SUCCESS",
    },
  ]);
  const [shiftReconciliations, setShiftReconciliations] = useState<ShiftReconciliationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsMap>(
    DEFAULT_ROLE_PERMISSIONS
  );
  const [postFolioBucket, setPostFolioBucket] = useState<"GUEST" | "COMPANY">("GUEST");
  const [voidModalTarget, setVoidModalTarget] = useState<{
    reservation: Reservation;
    chargeId: string;
    serviceNote: string;
    amount: number;
  } | null>(null);
  const [voidReasonDraft, setVoidReasonDraft] = useState("");
  const [eodReports, setEodReports] = useState<EndOfDayReport[]>([]);
  const [selectedEodReportId, setSelectedEodReportId] = useState<string | null>(null);
  const [isClosingDay, setIsClosingDay] = useState(false);
  const [isRollingBackEod, setIsRollingBackEod] = useState(false);
  const [eodCompletedPopup, setEodCompletedPopup] = useState<{
    closedDate: string;
    nextDate: string;
    report: EndOfDayReport;
    newDayRates?: ExchangeRatesMap;
    newDayTcmbTable?: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
    newDayBulletinDate?: string;
    newDayRateSource?: string;
    syncLog?: string | null;
    syncError?: string | null;
  } | null>(null);
  const DEFAULT_TCMB_RATES: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> = useMemo(
    () => ({
      TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
      USD: { code: "USD", name: "ABD DOLARI", forexBuying: 34.821, forexSelling: 34.8837 },
      EUR: { code: "EUR", name: "EURO", forexBuying: 37.452, forexSelling: 37.5194 },
      GBP: { code: "GBP", name: "İNGİLİZ STERLİNİ", forexBuying: 44.151, forexSelling: 44.3812 },
    }),
    []
  );
  const [activeRateType, setActiveRateType] = useState<TcmbRateType>("FOREX_BUYING");
  const [tcmbRatesTable, setTcmbRatesTable] = useState<
    Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>
  >(DEFAULT_TCMB_RATES);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRatesMap>(DEFAULT_EXCHANGE_RATES);
  const [ratesMeta, setRatesMeta] = useState<ExchangeRatesMeta>({
    date: "2026-11-15",
    bulletinDate: "15.11.2026",
    source: "VARSAYILAN",
    updatedAt: "",
  });
  const [isFetchingRates, setIsFetchingRates] = useState(false);
  const [isEodModalOpen, setIsEodModalOpen] = useState(false);
  const [eodSyncLog, setEodSyncLog] = useState<string | null>(null);
  const [eodSyncError, setEodSyncError] = useState<string | null>(null);
  const [settingsSyncedTick, setSettingsSyncedTick] = useState(0);
  const [exchangeRatesSyncedTick, setExchangeRatesSyncedTick] = useState(0);
  const roomRequestDocIdsRef = useRef<Set<string>>(new Set());
  const settingsDocExistsRef = useRef<boolean>(false);
  const exchangeRatesDocExistsRef = useRef<boolean>(false);
  const settingsRatesDateRef = useRef<string | null>(null);
  const autoFetchedDateRef = useRef<string | null>(null);
  const seededUidRef = useRef<string | null>(null);

  const [showExtraModules, setShowExtraModules] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: "error" | "info"; text: string } | null>(null);

  const [newCatName, setNewCatName] = useState("");
  const [newCatRate, setNewCatRate] = useState<number>(3500);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [whatsappGroupPhone, setWhatsappGroupPhone] = useState<string>("905352107659");
  const [whatsappTechPhone, setWhatsappTechPhone] = useState<string>("905352107659");
  const [autoWhatsappShare, setAutoWhatsappShare] = useState<boolean>(true); const [staffOwnerEmail, setStaffOwnerEmail] = useState<string>(""); const [staffAssignments, setStaffAssignments] = useState<StaffRoleAssignment[]>([]); const [rolesLoaded, setRolesLoaded] = useState<boolean>(false); const [waSettings, setWaSettings] = useState({ teknikGroupId: "", hkGroupId: "", resepsiyonGroupId: "", bridgeEnabled: true }); const [waQueueStats, setWaQueueStats] = useState({ pending: 0, sent: 0, failed: 0 }); const [isSavingWaSettings, setIsSavingWaSettings] = useState<boolean>(false);

  const [whatsappGroupFeed, setWhatsappGroupFeed] = useState<
    Array<{
      id: string;
      type: WhatsAppTargetGroup | "CHECK_IN" | "CHECK_OUT";
      roomNumber?: string;
      guestName?: string;
      resCode?: string;
      text: string;
      timestamp: string;
    }>
  >([
    {
      id: "WA-INIT-1",
      type: "HK_GRUBU",
      roomNumber: "4101",
      guestName: "Ahmet Yılmaz",
      resCode: "PNR-1024",
      text: "*[House Keeping (HK) Grubu]*\n🏨 *Oda:* 4101 (Ahmet Yılmaz - PNR: PNR-1024)\n📌 *İşlem:* CHECK OUT YAPILDI\n📝 *Detay:* Oda boşaltıldı ve çıkış işlemi tamamlandı.\n🕒 *Saat:* 11:30\n\n_Bu mesaj DeCamondo Bosphorus Hotel PMS otelcilik yazılımından otomatik olarak iletilmiştir._",
      timestamp: "Bugün 11:30",
    },
  ]);
  const [isWhatsappFeedOpen, setIsWhatsappFeedOpen] = useState(false);

  const dispatchWhatsAppNotification = ({
    group,
    roomNumber,
    title,
    message,
    resCode,
    guestName,
    phoneOverride,
  }: {
    group: WhatsAppTargetGroup;
    roomNumber?: string;
    title: string;
    message: string;
    resCode?: string;
    guestName?: string;
    phoneOverride?: string;
  }) => {
    const groupTitle =
      group === "HK_GRUBU"
        ? "House Keeping (HK) Grubu"
        : group === "RESEPSIYON_GRUBU"
        ? "RESEPSİYON GRUBU"
        : "F&B Grubu";
    const nowStr = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const roomPart = roomNumber ? `\n🏨 *Oda:* ${roomNumber}` : "";
    const guestPart = guestName ? ` (${guestName}${resCode ? ` - PNR: ${resCode}` : ""})` : "";
    const fullText = `*[${groupTitle}]*${roomPart}${guestPart}\n📌 *İşlem:* ${title}\n📝 *Detay:* ${message}\n🕒 *Saat:* ${nowStr}\n\n_Bu mesaj DeCamondo Bosphorus Hotel PMS otelcilik yazılımından otomatik olarak iletilmiştir._`;

    const feedItem = {
      id: `WA-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: group,
      roomNumber,
      guestName,
      resCode,
      text: fullText,
      timestamp: `${formatTrDate(systemToday)} · ${nowStr}`,
    };
    setWhatsappGroupFeed((prev) => [feedItem, ...prev]);

    if (autoWhatsappShare && !waSettings.bridgeEnabled) {
      const phone = phoneOverride || whatsappGroupPhone || "905352107659";
      window.open(
        `https://wa.me/${phone}?text=${encodeURIComponent(fullText)}`,
        "_blank"
      );
    }

    setBannerMsg({
      type: "info",
      text: `WhatsApp bildirimi (${groupTitle}) gönderildi.`,
    });
  };

  const sendCheckoutWhatsAppNotification = (roomNumber: string) => {
    if (!roomNumber) return;
    const res = resolvedReservations.find(
      (r) =>
        r.roomNumber === roomNumber &&
        (r.lifecycle === "CHECKED_OUT" || r.lifecycle === "INHOUSE")
    );
    dispatchWhatsAppNotification({
      group: "HK_GRUBU",
      roomNumber,
      title: "CHECK OUT YAPILDI",
      message: "Oda boşaltıldı ve çıkış işlemi tamamlandı.",
      resCode: res?.resCode,
      guestName: res ? `${res.firstName} ${res.lastName}` : "Misafir",
    });
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    if (editingCatId) {
      setCategories((prev) =>
        prev.map((c) => (c.id === editingCatId ? { ...c, name: newCatName.trim(), defaultRate: newCatRate } : c))
      );
      setEditingCatId(null);
    } else {
      const newId = `CAT-${Date.now()}`;
      setCategories((prev) => [...prev, { id: newId, name: newCatName.trim(), defaultRate: newCatRate }]);
    }
    setNewCatName("");
    setNewCatRate(3500);
    setBannerMsg({ type: "info", text: "Oda tipi başarıyla kaydedildi." });
  };

  const handleEditCategory = (cat: RoomCategory) => {
    setEditingCatId(cat.id);
    setNewCatName(cat.name);
    setNewCatRate(cat.defaultRate);
  };

  const handleDeleteCategory = (catId: string) => {
    if (categories.length <= 1) {
      setBannerMsg({ type: "error", text: "Sistemde en az bir oda tipi kalmalıdır." });
      return;
    }
    if (confirm("Bu oda tipini silmek istediğinize emin misiniz?")) {
      setCategories((prev) => prev.filter((c) => c.id !== catId));
      setBannerMsg({ type: "info", text: "Oda tipi silindi." });
    }
  };

  // DUE OUTS ekranında her satır için "ÖDEME AL" kutusuna girilen anlık tutarlar
  const [dueOutPaymentInputs, setDueOutPaymentInputs] = useState<Record<string, string>>({});
  // INHOUSE / RACK odaları için birbirinden bağımsız Check-In günü döviz/TL ödeme taslakları
  const [rackPaymentDrafts, setRackPaymentDrafts] = useState<
    Record<string, { amount: string; currency: PaymentCurrency }>
  >({});
  const [savingRackPaymentId, setSavingRackPaymentId] = useState<string | null>(null);
  const [rackExtraPaymentDrafts, setRackExtraPaymentDrafts] = useState<
    Record<string, { amount: string; currency: PaymentCurrency }>
  >({});
  const [savingExtraPaymentId, setSavingExtraPaymentId] = useState<string | null>(null);
  // ERKEN ÇIKIŞ (EARLY CHECK-OUT): Ödeme sabit kalır, kalmadığı geceler POST edilir, BALANCE=0 olunca Check-Out izni verilir
  const [earlyCheckOutTarget, setEarlyCheckOutTarget] = useState<Reservation | null>(null);
  const [earlyCheckOutCollectionInput, setEarlyCheckOutCollectionInput] = useState<string>("");
  const [isSubmittingEarlyCheckOut, setIsSubmittingEarlyCheckOut] = useState(false);

  // OOO / SATIŞA AÇ SEBEP POP-UP MODALI
  const [physicalStatusReasonModal, setPhysicalStatusReasonModal] = useState<{
    roomNumber: string;
    targetStatus: RoomPhysicalStatus;
    source: string;
  } | null>(null);
  const [physicalStatusReasonDraft, setPhysicalStatusReasonDraft] = useState("");
  const [physicalStatusReasonError, setPhysicalStatusReasonError] = useState<string | null>(null);
  const [isSubmittingPhysicalStatus, setIsSubmittingPhysicalStatus] = useState(false);

  // Firebase Auth Oturum Dinleyicisi
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setRooms([]);
        setReservations([]);
        setRoomRequests({});
        setArchivedRoomRequests([]);
        setRoomChangeLogs([]);
        setGuestProfiles([]);
        setLostFoundItems([]);
        setPosCatalog([]);
        setMaintenanceTasks([]);
        setRatePlans([]);
        setShiftReconciliations([]);
        setAuditLogs([]);
        setRolePermissions(DEFAULT_ROLE_PERMISSIONS); setStaffOwnerEmail(""); setStaffAssignments([]); setRolesLoaded(false);
        setEodReports([]);
        setSelectedEodReportId(null);
        updateBusinessDate("2026-11-15");
        setActiveRateType("FOREX_BUYING");
        setTcmbRatesTable(DEFAULT_TCMB_RATES);
        setExchangeRates(DEFAULT_EXCHANGE_RATES);
        setRatesMeta({
          date: "2026-11-15",
          bulletinDate: "15.11.2026",
          source: "VARSAYILAN",
          updatedAt: "",
        });
        setIsEodModalOpen(false);
        setEodSyncLog(null);
        setEodSyncError(null);
        settingsDocExistsRef.current = false;
        exchangeRatesDocExistsRef.current = false;
        settingsRatesDateRef.current = null;
        autoFetchedDateRef.current = null;
        setSettingsSyncedTick(0);
        setExchangeRatesSyncedTick(0);
        setRackPaymentDrafts({});
        setEarlyCheckOutTarget(null);
        setEarlyCheckOutCollectionInput("");
        setSavingRackPaymentId(null);
        roomRequestDocIdsRef.current = new Set();
        setFirestoreLoaded(false);
        seededUidRef.current = null;
      }
    });
    return () => unsub();
  }, [realToday, DEFAULT_TCMB_RATES]);

  // Cloud Firestore Gerçek Zamanlı onSnapshot Dinleyicileri (reservations, rooms, room_requests, pms_settings, end_of_day_logs)
  useEffect(() => {
    if (!authReady || !currentUser) return;

    const settingsDocId = "stayflow_active";
    const roomsQ = collection(db, "rooms");
    const resQ = collection(db, "reservations");
    const reqQ = collection(db, "room_requests");
    const archivedReqQ = collection(db, "archived_room_requests");
    const roomChangeQ = collection(db, "room_change_logs");
    const eodQ = collection(db, "end_of_day_logs");

    let cancelled = false;
    let loadedCount = 0;
    const markPartLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 3 && !cancelled) {
        setFirestoreLoaded(true);
      }
    };

    // İlk kurulum ve tek seferlik 15 Kasım 2026'ya dönüş (16 ve 17 Kasım işlemlerinin tamamen silinmesi)
    const ensureInitialSeedAndOneTimeRollback = async () => {
      if (seededUidRef.current === currentUser.uid) return;
      seededUidRef.current = currentUser.uid;
      const settingsRef = doc(db, "pms_settings", settingsDocId);
      const exchangeRatesRef = doc(db, "pms_settings", "exchange_rates");
      try {
        const [roomsSnap, resSnap, settingsSnap, eodSnap, exchangeSnap] = await Promise.all([
          getDocs(roomsQ),
          getDocs(resQ),
          getDoc(settingsRef),
          getDocs(eodQ),
          getDoc(exchangeRatesRef),
        ]);
        if (cancelled) return;
        if (roomsSnap.empty && resSnap.empty) {
          const batch = writeBatch(db);
          INITIAL_ROOMS.forEach((rm) => {
            batch.set(
              doc(db, "rooms", rm.roomNumber),
              buildRoomCreatePayload(rm, currentUser.uid)
            );
          });
          buildInitialReservations(realToday, seedYesterday, seedTomorrow, seedNext3Days).forEach((res) => {
            batch.set(
              doc(db, "reservations", res.id),
              buildReservationCreatePayload(res, currentUser.uid)
            );
          });
          Object.entries(INITIAL_ROOM_REQUESTS).forEach(([roomNumber, req]) => {
            batch.set(doc(db, "room_requests", roomNumber), {
              roomNumber,
              teknik: req.teknik,
              ...(req.teknik && req.teknikCreatedAt ? { teknikCreatedAt: req.teknikCreatedAt } : {}),
              teknikNotes: req.teknikNotes || [],
              hk: req.hk,
              hkNotes: req.hkNotes || [],
              resepsiyon: req.resepsiyon,
              resepsiyonNotes: req.resepsiyonNotes || [],
              ownerId: currentUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          batch.set(settingsRef, {
            id: settingsDocId,
            activeBusinessDate: "2026-11-15",
            rollback20261113Done: true,
            resetTo20261115Done: true,
            ownerId: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
          settingsDocExistsRef.current = true;
          updateBusinessDate("2026-11-15");
        } else if (!settingsSnap.exists() || settingsSnap.data()?.resetTo20261115Done !== true) {
          // 16 Kasım ve 17 Kasım tarihlerine ait tüm EOD kayıtlarını ve sistem işlemlerini sil, işleyişi 15 Kasım 2026'ya al
          const eodDocsToDelete = eodSnap.docs.filter((d) => {
            const data = d.data();
            const bDate = String(data.businessDate || "");
            const nDate = String(data.nextBusinessDate || "");
            return bDate >= "2026-11-15" || nDate >= "2026-11-16";
          });
          const remainingEodDocs = eodSnap.docs
            .filter((d) => {
              const data = d.data();
              const bDate = String(data.businessDate || "");
              const nDate = String(data.nextBusinessDate || "");
              return bDate < "2026-11-15" && nDate < "2026-11-16";
            })
            .sort((a, b) =>
              String(b.data().businessDate || "").localeCompare(String(a.data().businessDate || ""))
            );

          const earliestDeletedEod = [...eodDocsToDelete]
            .map((d) => d.data())
            .sort((a, b) => String(a.businessDate || "").localeCompare(String(b.businessDate || "")))[0];
          const earliestGuestSnaps = Array.isArray(earliestDeletedEod?.guestSnapshots)
            ? (earliestDeletedEod.guestSnapshots as Array<{ resCode?: string; lifecycle?: ResLifecycle }>)
            : [];

          const lastRemainingClosedDate = remainingEodDocs[0]
            ? String(remainingEodDocs[0].data().businessDate || "")
            : "";

          const hadLaterOperations =
            eodDocsToDelete.length > 0 ||
            (settingsSnap.exists() && String(settingsSnap.data()?.activeBusinessDate || "") >= "2026-11-16");

          const rollbackBatch = writeBatch(db);
          eodDocsToDelete.forEach((d) => {
            rollbackBatch.delete(d.ref);
          });

          if (settingsSnap.exists()) {
            rollbackBatch.update(settingsRef, {
              activeBusinessDate: "2026-11-15",
              lastClosedDate: lastRemainingClosedDate || deleteField(),
              rollback20261113Done: true,
              resetTo20261115Done: true,
              updatedAt: serverTimestamp(),
            });
          } else {
            rollbackBatch.set(settingsRef, {
              id: settingsDocId,
              activeBusinessDate: "2026-11-15",
              ...(lastRemainingClosedDate ? { lastClosedDate: lastRemainingClosedDate } : {}),
              rollback20261113Done: true,
              resetTo20261115Done: true,
              ownerId: currentUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (exchangeSnap.exists()) {
            const exData = exchangeSnap.data();
            const exUpdates: Record<string, unknown> = {
              activeBusinessDate: "2026-11-15",
              resetTo20261115Done: true,
              updatedAt: serverTimestamp(),
            };
            if (typeof exData.ratesDate === "string" && exData.ratesDate >= "2026-11-16") {
              exUpdates.ratesDate = "2026-11-15";
              exUpdates.ratesBulletinDate = "15.11.2026";
            }
            rollbackBatch.update(exchangeRatesRef, exUpdates);
          }

          const isNov16Or17Text = (txt?: string) => {
            if (!txt) return false;
            return (
              txt.includes("16 Kas 2026") ||
              txt.includes("17 Kas 2026") ||
              txt.includes("2026-11-16") ||
              txt.includes("2026-11-17") ||
              txt.includes("16.11.2026") ||
              txt.includes("17.11.2026")
            );
          };

          resSnap.docs.forEach((resDoc) => {
            const r = resDoc.data();
            const updates: Record<string, unknown> = {};
            let needsUpdate = false;

            const currentPosted: string[] = Array.isArray(r.postedNights) ? r.postedNights : [];
            const cleanedPosted = currentPosted.filter((d) => d < "2026-11-15");
            if (cleanedPosted.length !== currentPosted.length) {
              updates.postedNights = cleanedPosted;
              needsUpdate = true;
            }

            const currentExtra: FolioPostEntry[] = Array.isArray(r.extraCharges) ? r.extraCharges : [];
            const removedExtra = currentExtra.filter(
              (c) => isNov16Or17Text(c.postedAt) || isNov16Or17Text(c.serviceNote)
            );
            if (removedExtra.length > 0) {
              const keptExtra = currentExtra.filter(
                (c) => !isNov16Or17Text(c.postedAt) && !isNov16Or17Text(c.serviceNote)
              );
              const removedChargeSum = removedExtra
                .filter((c) => !c.isPayment && c.amount > 0)
                .reduce((acc, c) => acc + c.amount, 0);
              const removedPaymentSum = removedExtra
                .filter((c) => c.isPayment || c.amount < 0)
                .reduce((acc, c) => acc + Math.abs(c.amount), 0);
              updates.extraCharges = keptExtra;
              if (removedChargeSum > 0) {
                updates.totalAmount = Math.max(0, (Number(r.totalAmount) || 0) - removedChargeSum);
              }
              if (removedPaymentSum > 0) {
                const nextPaid = Math.max(0, (Number(r.paidAmount) || 0) - removedPaymentSum);
                updates.paidAmount = nextPaid;
              }
              needsUpdate = true;
            }

            const checkInPayment = r.checkInPayment as CheckInPaymentEntry | undefined;
            if (
              checkInPayment &&
              (String(checkInPayment.lockedDate || "") >= "2026-11-16" ||
                isNov16Or17Text(checkInPayment.savedAt))
            ) {
              updates.checkInPayment = deleteField();
              const basePaid =
                typeof updates.paidAmount === "number"
                  ? (updates.paidAmount as number)
                  : Number(r.paidAmount) || 0;
              const nextPaid = Math.max(0, basePaid - (Number(checkInPayment.tlAmount) || 0));
              updates.paidAmount = nextPaid;
              const effectiveTotal =
                typeof updates.totalAmount === "number"
                  ? (updates.totalAmount as number)
                  : Number(r.totalAmount) || 0;
              updates.paymentStatus =
                nextPaid <= 0 ? "ODENMEDI" : nextPaid >= effectiveTotal ? "ODENDI" : "KISMI_ODENDI";
              needsUpdate = true;
            }

            const checkInRates = r.checkInRates as LockedExchangeRates | undefined;
            if (checkInRates && String(checkInRates.lockedDate || "") >= "2026-11-16") {
              updates.checkInRates = deleteField();
              needsUpdate = true;
            }

            const checkInIso = String(r.checkIn || "");
            const currentLifecycle = String(r.lifecycle || "CONFIRMED") as ResLifecycle;

            if (checkInIso >= "2026-11-16" && (currentLifecycle === "INHOUSE" || currentLifecycle === "CHECKED_OUT" || currentLifecycle === "PAST")) {
              updates.lifecycle = "CONFIRMED";
              updates.checkedInAt = deleteField();
              updates.checkedOutAt = deleteField();
              updates.checkInRates = deleteField();
              updates.checkInPayment = deleteField();
              updates.postedNights = [];
              needsUpdate = true;
            } else {
              const snapMatch = earliestGuestSnaps.find((g) => g.resCode === r.resCode);
              if (
                snapMatch &&
                (snapMatch.lifecycle === "INHOUSE" || snapMatch.lifecycle === "CHECKED_OUT") &&
                (currentLifecycle === "PAST" || (snapMatch.lifecycle === "INHOUSE" && currentLifecycle === "CHECKED_OUT"))
              ) {
                updates.lifecycle = snapMatch.lifecycle;
                if (snapMatch.lifecycle === "INHOUSE") {
                  updates.checkedOutAt = deleteField();
                }
                needsUpdate = true;
              }
            }

            if (isNov16Or17Text(r.cancelledAt)) {
              updates.cancelledAt = deleteField();
              updates.cancelledBy = deleteField();
              updates.cancellationReason = deleteField();
              if (currentLifecycle === "CANCELLED") {
                updates.lifecycle = "CONFIRMED";
              }
              needsUpdate = true;
            }

            if (needsUpdate) {
              updates.updatedAt = serverTimestamp();
              rollbackBatch.update(resDoc.ref, updates);
            }
          });

          await rollbackBatch.commit();
          if (cancelled) return;

          settingsDocExistsRef.current = true;
          settingsRatesDateRef.current = "2026-11-15";
          updateBusinessDate("2026-11-15");
          setSelectedEodReportId(null);
          setEodCompletedPopup(null);
          if (hadLaterOperations) {
            setBannerMsg({
              type: "info",
              text: "Sistem işleyişi 15 Kasım 2026 tarihine alındı. 16 ve 17 Kasım tarihlerine ait tüm işlemler silindi.",
            });
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, "eod_one_time_rollback");
      }
    };
    void ensureInitialSeedAndOneTimeRollback();

    const unsubRooms = onSnapshot(
      roomsQ,
      (snapshot) => {
        const nextRooms: HotelRoom[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              roomNumber: String(data.roomNumber || d.id),
              floor: Number(data.floor) || 1,
              categoryId: String(data.categoryId || "CAT-1"),
              physicalStatus: (data.physicalStatus as RoomPhysicalStatus) || "AVAILABLE",
              physicalStatusReason:
                typeof data.physicalStatusReason === "string"
                  ? data.physicalStatusReason
                  : undefined,
              isDirty: Boolean(data.isDirty),
              isLocked: Boolean(data.isLocked),
              lockedBy: typeof data.lockedBy === "string" ? data.lockedBy : undefined,
              lockedAt: typeof data.lockedAt === "string" ? data.lockedAt : undefined,
              housekeepingChecklist: data.housekeepingChecklist
                ? {
                    freshTowels: Boolean(data.housekeepingChecklist.freshTowels),
                    beddingChanged: Boolean(data.housekeepingChecklist.beddingChanged),
                    minibarRestocked: Boolean(data.housekeepingChecklist.minibarRestocked),
                  }
                : undefined,
              hkAssignedTo:
                typeof data.hkAssignedTo === "string" ? data.hkAssignedTo : undefined,
              hkInspected: Boolean(data.hkInspected),
              hkInspectedBy:
                typeof data.hkInspectedBy === "string" ? data.hkInspectedBy : undefined,
              hkInspectedAt:
                typeof data.hkInspectedAt === "string" ? data.hkInspectedAt : undefined,
              checkoutAlertPending: Boolean(data.checkoutAlertPending),
              lastCheckedOutAt:
                typeof data.lastCheckedOutAt === "string" ? data.lastCheckedOutAt : undefined,
              lastCheckedOutGuest:
                typeof data.lastCheckedOutGuest === "string" ? data.lastCheckedOutGuest : undefined,
              ...(typeof data.extraBed === "number" || typeof data.extraBed === "boolean"
                ? { extraBed: data.extraBed }
                : {}),
              ...(typeof data.babyCot === "number" || typeof data.babyCot === "boolean"
                ? { babyCot: data.babyCot }
                : {}),
            };
          })
          .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
        setRooms(nextRooms);
        markPartLoaded();
      },
      (err) => {
        setBannerMsg({ type: "error", text: "Firestore rooms dinleme hatası oluştu." });
        handleFirestoreError(err, OperationType.LIST, "rooms");
      }
    );

    const unsubReservations = onSnapshot(
      resQ,
      (snapshot) => {
        const nextRes = snapshot.docs
          .map((d) => {
            const data = d.data();
            const rawLifecycle = String(data.lifecycle || "INHOUSE");
            const rawAccType = normalizeAccommodationType(data.accommodationType);
            const rawCheckIn = String(data.checkIn || "");
            const rawCheckOut = String(data.checkOut || "");
            const hydratedNights =
              typeof data.nights === "number" && Number.isFinite(data.nights)
                ? isDayUseAccommodation(rawAccType)
                  ? Math.max(0, Math.round(data.nights))
                  : Math.max(1, Math.round(data.nights))
                : calculateStayNights(rawCheckIn, rawCheckOut, rawAccType);
            return {
              id: String(data.id || d.id),
              groupId: typeof data.groupId === "string" ? data.groupId : undefined,
              resCode: String(data.resCode || ""),
              roomNumber: typeof data.roomNumber === "string" ? data.roomNumber : null,
              firstName: String(data.firstName || ""),
              lastName: String(data.lastName || ""),
              phone: typeof data.phone === "string" ? data.phone : undefined,
              email: typeof data.email === "string" ? data.email : undefined,
              checkIn: rawCheckIn,
              checkOut: rawCheckOut,
              nights: hydratedNights,
              categoryId: String(data.categoryId || "CAT-1"),
              accommodationType: rawAccType,
              paymentStatus: (data.paymentStatus as PaymentStatus) || "ODENMEDI",
              paidAmount: Number(data.paidAmount) || 0,
              totalAmount: Number(data.totalAmount) || 0,
              notes: typeof data.notes === "string" ? data.notes : "",
              lifecycle: (rawLifecycle as ResLifecycle) || "INHOUSE",
            cancellationReason:
              typeof data.cancellationReason === "string" ? data.cancellationReason : undefined,
            cancelledAt: typeof data.cancelledAt === "string" ? data.cancelledAt : undefined,
            cancelledBy: typeof data.cancelledBy === "string" ? data.cancelledBy : undefined,
            checkedInAt: typeof data.checkedInAt === "string" ? data.checkedInAt : undefined,
            checkedInBusinessDate:
              typeof data.checkedInBusinessDate === "string"
                ? data.checkedInBusinessDate
                : undefined,
            checkedOutAt: typeof data.checkedOutAt === "string" ? data.checkedOutAt : undefined,
            checkedOutBusinessDate:
              typeof data.checkedOutBusinessDate === "string"
                ? data.checkedOutBusinessDate
                : undefined,
            extraCharges: Array.isArray(data.extraCharges)
              ? (data.extraCharges as FolioPostEntry[])
              : undefined,
            checkInRates:
              data.checkInRates &&
              typeof data.checkInRates === "object" &&
              typeof (data.checkInRates as Record<string, unknown>).EUR === "number" &&
              typeof (data.checkInRates as Record<string, unknown>).USD === "number" &&
              typeof (data.checkInRates as Record<string, unknown>).GBP === "number"
                ? {
                    TRY: Number((data.checkInRates as Record<string, unknown>).TRY) || 1,
                    EUR: Number((data.checkInRates as Record<string, unknown>).EUR),
                    USD: Number((data.checkInRates as Record<string, unknown>).USD),
                    GBP: Number((data.checkInRates as Record<string, unknown>).GBP),
                    lockedDate: String(
                      (data.checkInRates as Record<string, unknown>).lockedDate || data.checkIn || ""
                    ),
                    bulletinDate: String(
                      (data.checkInRates as Record<string, unknown>).bulletinDate || ""
                    ),
                    source: String(
                      (data.checkInRates as Record<string, unknown>).source || "TCMB"
                    ),
                  }
                : undefined,
            checkInPayment:
              data.checkInPayment &&
              typeof data.checkInPayment === "object" &&
              typeof (data.checkInPayment as Record<string, unknown>).amount === "number" &&
              typeof (data.checkInPayment as Record<string, unknown>).tlAmount === "number"
                ? {
                    amount: Number((data.checkInPayment as Record<string, unknown>).amount),
                    currency: (["USD", "EUR", "TRY"].includes(
                      String((data.checkInPayment as Record<string, unknown>).currency)
                    )
                      ? String((data.checkInPayment as Record<string, unknown>).currency)
                      : "TRY") as PaymentCurrency,
                    lockedRate:
                      Number((data.checkInPayment as Record<string, unknown>).lockedRate) || 1,
                    tlAmount: Number((data.checkInPayment as Record<string, unknown>).tlAmount),
                    lockedDate: String(
                      (data.checkInPayment as Record<string, unknown>).lockedDate ||
                        data.checkIn ||
                        ""
                    ),
                    savedAt: String(
                      (data.checkInPayment as Record<string, unknown>).savedAt || ""
                    ),
                    savedBy: String(
                      (data.checkInPayment as Record<string, unknown>).savedBy || ""
                    ),
                  }
                : undefined,
            dailyRatesEUR: (() => {
              const rawDaily = data.dailyRatesEUR && typeof data.dailyRatesEUR === "object"
                ? (data.dailyRatesEUR as Record<string, string>)
                : undefined;
              if (rawDaily && Object.keys(rawDaily).length > 0) return rawDaily;
              const chIn = String(data.checkIn || "2026-11-15");
              const chOut = String(data.checkOut || "2026-11-18");
              return generateDefaultDailyRates(chIn, chOut, 69, rawAccType);
            })(),
            postedNights: Array.isArray(data.postedNights)
              ? (data.postedNights as string[])
              : undefined,
            channelName:
              typeof data.channelName === "string"
                ? (data.channelName as BookingChannel)
                : undefined,
            ratePlanId: typeof data.ratePlanId === "string" ? data.ratePlanId : undefined,
            promoCode: typeof data.promoCode === "string" ? data.promoCode : undefined,
            commissionPercent:
              typeof data.commissionPercent === "number" ? data.commissionPercent : undefined,
            companyName: typeof data.companyName === "string" ? data.companyName : undefined,
            companyTaxNo: typeof data.companyTaxNo === "string" ? data.companyTaxNo : undefined,
            companyFolios:
              data.companyFolios && typeof data.companyFolios === "object"
                ? (Object.fromEntries(
                    Object.entries(data.companyFolios as Record<string, unknown>)
                      .filter(([, val]) => val && typeof val === "object")
                      .map(([k, val]) => {
                        const obj = val as Record<string, unknown>;
                        return [
                          k,
                          {
                            entryType: obj.entryType === "PERSON" ? "PERSON" : "COMPANY",
                            companyName: typeof obj.companyName === "string" ? obj.companyName : "",
                            companyAddress:
                              typeof obj.companyAddress === "string" ? obj.companyAddress : "",
                            taxNumber: typeof obj.taxNumber === "string" ? obj.taxNumber : "",
                            companyPhone:
                              typeof obj.companyPhone === "string" ? obj.companyPhone : "",
                            companyEmail:
                              typeof obj.companyEmail === "string" ? obj.companyEmail : "",
                            ...(typeof obj.fullName === "string" ? { fullName: obj.fullName } : {}),
                            ...(typeof obj.passportOrIdNo === "string"
                              ? { passportOrIdNo: obj.passportOrIdNo }
                              : {}),
                            ...(typeof obj.personAddress === "string"
                              ? { personAddress: obj.personAddress }
                              : {}),
                            ...(typeof obj.personPhone === "string"
                              ? { personPhone: obj.personPhone }
                              : {}),
                            ...(typeof obj.personEmail === "string"
                              ? { personEmail: obj.personEmail }
                              : {}),
                            ...(typeof obj.updatedAt === "string"
                              ? { updatedAt: obj.updatedAt }
                              : {}),
                          } satisfies CompanyFolioInfo,
                        ];
                      })
                  ) as Record<string, CompanyFolioInfo>)
                : undefined,
            upperFolioSplits: Array.isArray(data.upperFolioSplits)
              ? (data.upperFolioSplits as FolioSplitPerson[])
              : undefined,
            lowerFolioSplits: Array.isArray(data.lowerFolioSplits)
              ? (data.lowerFolioSplits as FolioSplitPerson[])
              : undefined,
            upperNightSplits:
              data.upperNightSplits && typeof data.upperNightSplits === "object"
                ? (data.upperNightSplits as Record<string, string>)
                : undefined,
            checkInPaymentSplitKey:
              typeof data.checkInPaymentSplitKey === "string"
                ? data.checkInPaymentSplitKey
                : undefined,
            upperPayments: Array.isArray(data.upperPayments)
              ? (data.upperPayments as UpperFolioPaymentEntry[])
              : undefined,
            guests: Array.isArray(data.guests)
              ? data.guests
                  .filter((g) => g && typeof g === "object")
                  .map((g) => {
                    const obj = g as Record<string, unknown>;
                    return {
                      id:
                        typeof obj.id === "string" && obj.id
                          ? obj.id
                          : `GST-${Math.random().toString(36).slice(2, 8)}`,
                      name: typeof obj.name === "string" ? obj.name : "",
                      familyName: typeof obj.familyName === "string" ? obj.familyName : "",
                      birthday: typeof obj.birthday === "string" ? obj.birthday : "",
                      gender:
                        obj.gender === "MALE" || obj.gender === "FEMALE" ? obj.gender : "",
                      nationality: typeof obj.nationality === "string" ? obj.nationality : "",
                      passportOrIdNumber:
                        typeof obj.passportOrIdNumber === "string"
                          ? obj.passportOrIdNumber
                          : "",
                    } satisfies RoomGuestProfile;
                  })
              : undefined,
            ...(typeof data.extraBed === "number" || typeof data.extraBed === "boolean"
              ? { extraBed: data.extraBed }
              : {}),
            ...(typeof data.babyCot === "number" || typeof data.babyCot === "boolean"
              ? { babyCot: data.babyCot }
              : {}),
          };
        });
        setReservations(nextRes.filter(Boolean) as unknown as Reservation[]);
        markPartLoaded();
      },
      (err) => {
        setBannerMsg({ type: "error", text: "Firestore reservations dinleme hatası oluştu." });
        handleFirestoreError(err, OperationType.LIST, "reservations");
      }
    );

    const unsubRoomRequests = onSnapshot(
      reqQ,
      (snapshot) => {
        const nextReqs: Record<string, RoomRequests> = {};
        const docIds = new Set<string>();
        snapshot.docs.forEach((d) => {
          const data = d.data();
          const rmNo = String(data.roomNumber || d.id);
          docIds.add(rmNo);
          const teknikText = typeof data.teknik === "string" ? data.teknik : "";
          const hkText = typeof data.hk === "string" ? data.hk : "";
          const resepsiyonText = typeof data.resepsiyon === "string" ? data.resepsiyon : "";
          const fallbackUpdatedMs =
            typeof data.updatedAt?.toMillis === "function"
              ? data.updatedAt.toMillis()
              : typeof data.createdAt?.toMillis === "function"
                ? data.createdAt.toMillis()
                : Date.now();
          const legacyTeknikCreatedAt =
            typeof data.teknikCreatedAt === "number" && Number.isFinite(data.teknikCreatedAt)
              ? data.teknikCreatedAt
              : fallbackUpdatedMs;

          const teknikNotes = parseRoomNoteList(
            data.teknikNotes,
            teknikText,
            legacyTeknikCreatedAt,
            "teknik"
          );
          const hkNotes = parseRoomNoteList(
            data.hkNotes,
            hkText,
            fallbackUpdatedMs,
            "hk"
          );
          const resepsiyonNotes = parseRoomNoteList(
            data.resepsiyonNotes,
            resepsiyonText,
            fallbackUpdatedMs,
            "resepsiyon"
          );

          nextReqs[rmNo] = buildSyncedRoomRequests(
            teknikNotes,
            hkNotes,
            resepsiyonNotes
          );
        });
        roomRequestDocIdsRef.current = docIds;
        setRoomRequests(nextReqs);
        markPartLoaded();
      },
      (err) => {
        setBannerMsg({ type: "error", text: "Firestore room_requests dinleme hatası oluştu." });
        handleFirestoreError(err, OperationType.LIST, "room_requests");
      }
    );

    const applyExchangeRateDocData = (data: Record<string, unknown>) => {
      const loadedRateType: TcmbRateType =
        data.activeRateType === "FOREX_SELLING" ? "FOREX_SELLING" : "FOREX_BUYING";
      setActiveRateType(loadedRateType);

      let nextTcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> | null = null;
      if (
        data.tcmbRates &&
        typeof data.tcmbRates === "object" &&
        (data.tcmbRates as Record<string, unknown>).USD &&
        (data.tcmbRates as Record<string, unknown>).EUR &&
        (data.tcmbRates as Record<string, unknown>).GBP
      ) {
        const rawTbl = data.tcmbRates as Record<string, TcmbRateItem>;
        nextTcmbTable = {
          TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
          USD: {
            code: "USD",
            name: String(rawTbl.USD.name || "ABD DOLARI").slice(0, 64),
            forexBuying: Number(rawTbl.USD.forexBuying) || 34.821,
            forexSelling: Number(rawTbl.USD.forexSelling) || 34.8837,
          },
          EUR: {
            code: "EUR",
            name: String(rawTbl.EUR.name || "EURO").slice(0, 64),
            forexBuying: Number(rawTbl.EUR.forexBuying) || 37.452,
            forexSelling: Number(rawTbl.EUR.forexSelling) || 37.5194,
          },
          GBP: {
            code: "GBP",
            name: String(rawTbl.GBP.name || "İNGİLİZ STERLİNİ").slice(0, 64),
            forexBuying: Number(rawTbl.GBP.forexBuying) || 44.151,
            forexSelling: Number(rawTbl.GBP.forexSelling) || 44.3812,
          },
        };
        setTcmbRatesTable(nextTcmbTable);
      }

      if (
        data.exchangeRates &&
        typeof data.exchangeRates === "object" &&
        typeof (data.exchangeRates as Record<string, unknown>).EUR === "number" &&
        typeof (data.exchangeRates as Record<string, unknown>).USD === "number" &&
        typeof (data.exchangeRates as Record<string, unknown>).GBP === "number"
      ) {
        const rawRates = data.exchangeRates as Record<string, unknown>;
        const nextRates: ExchangeRatesMap = nextTcmbTable
          ? {
              TRY: 1,
              EUR:
                loadedRateType === "FOREX_BUYING"
                  ? nextTcmbTable.EUR.forexBuying
                  : nextTcmbTable.EUR.forexSelling,
              USD:
                loadedRateType === "FOREX_BUYING"
                  ? nextTcmbTable.USD.forexBuying
                  : nextTcmbTable.USD.forexSelling,
              GBP:
                loadedRateType === "FOREX_BUYING"
                  ? nextTcmbTable.GBP.forexBuying
                  : nextTcmbTable.GBP.forexSelling,
            }
          : {
              TRY: Number(rawRates.TRY) || 1,
              EUR: Number(rawRates.EUR),
              USD: Number(rawRates.USD),
              GBP: Number(rawRates.GBP),
            };

        if (!nextTcmbTable) {
          setTcmbRatesTable({
            TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
            USD: {
              code: "USD",
              name: "ABD DOLARI",
              forexBuying: nextRates.USD,
              forexSelling: nextRates.USD,
            },
            EUR: {
              code: "EUR",
              name: "EURO",
              forexBuying: nextRates.EUR,
              forexSelling: nextRates.EUR,
            },
            GBP: {
              code: "GBP",
              name: "İNGİLİZ STERLİNİ",
              forexBuying: nextRates.GBP,
              forexSelling: nextRates.GBP,
            },
          });
        }

        const rDate =
          typeof data.ratesDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.ratesDate)
            ? data.ratesDate
            : null;
        settingsRatesDateRef.current = rDate;
        setExchangeRates(nextRates);
        setRatesMeta({
          date: rDate || String(data.activeBusinessDate || realToday),
          bulletinDate:
            typeof data.ratesBulletinDate === "string" ? data.ratesBulletinDate : "—",
          source: typeof data.ratesSource === "string" ? data.ratesSource : "TCMB",
          updatedAt: typeof data.ratesUpdatedAt === "string" ? data.ratesUpdatedAt : "",
        });
      }
    };

    const unsubSettings = onSnapshot(
      doc(db, "pms_settings", settingsDocId),
      (snap) => {
        if (snap.exists()) {
          settingsDocExistsRef.current = true;
          const data = snap.data();
          if (typeof data.activeBusinessDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.activeBusinessDate)) {
            updateBusinessDate(data.activeBusinessDate);
          }

          if (!exchangeRatesDocExistsRef.current && data.exchangeRates) {
            applyExchangeRateDocData(data);
          }
        } else {
          settingsDocExistsRef.current = false;
        }
        setSettingsSyncedTick((prev) => prev + 1);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `pms_settings/${settingsDocId}`);
      }
    );

    const unsubExchangeRates = onSnapshot(
      doc(db, "pms_settings", "exchange_rates"),
      (snap) => {
        if (snap.exists()) {
          exchangeRatesDocExistsRef.current = true;
          applyExchangeRateDocData(snap.data());
        } else {
          exchangeRatesDocExistsRef.current = false;
          settingsRatesDateRef.current = null;
        }
        setExchangeRatesSyncedTick((prev) => prev + 1);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, "pms_settings/exchange_rates");
      }
    );

    const unsubEodLogs = onSnapshot(
      eodQ,
      (snapshot) => {
        const nextReports: EndOfDayReport[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              businessDate: String(data.businessDate || ""),
              nextBusinessDate: String(data.nextBusinessDate || ""),
              closedAt: String(data.closedAt || ""),
              closedBy: String(data.closedBy || ""),
              totalRooms: Number(data.totalRooms) || 20,
              occupiedRooms: Number(data.occupiedRooms) || 0,
              occupancyRate: Number(data.occupancyRate) || 0,
              availableRooms: Number(data.availableRooms) || 0,
              blockedRooms: Number(data.blockedRooms) || 0,
              cleanRooms: Number(data.cleanRooms) || 0,
              dirtyRooms: Number(data.dirtyRooms) || 0,
              arrivalsRealized: Number(data.arrivalsRealized) || 0,
              arrivalsPending: Number(data.arrivalsPending) || 0,
              departuresCompleted: Number(data.departuresCompleted) || 0,
              departuresPending: Number(data.departuresPending) || 0,
              roomRevenue: Number(data.roomRevenue) || 0,
              extraChargesRevenue: Number(data.extraChargesRevenue) || 0,
              collectedPayments: Number(data.collectedPayments) || 0,
              pendingBalance: Number(data.pendingBalance) || 0,
              adr: Number(data.adr) || 0,
              revPar: Number(data.revPar) || 0,
              categoryBreakdown: Array.isArray(data.categoryBreakdown) ? data.categoryBreakdown : [],
              guestSnapshots: Array.isArray(data.guestSnapshots) ? data.guestSnapshots : [],
            };
          })
          .sort((a, b) => {
            if (b.businessDate !== a.businessDate) {
              return b.businessDate.localeCompare(a.businessDate);
            }
            return b.id.localeCompare(a.id);
          });
        setEodReports(nextReports);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "end_of_day_logs");
      }
    );

    const docsQ = collection(db, "hotel_documents");
    const unsubDocs = onSnapshot(
      docsQ,
      (snapshot) => {
        const docs: HotelDocumentRecord[] = [];
        snapshot.forEach((docSnap) => {
          docs.push({ id: docSnap.id, ...docSnap.data() } as HotelDocumentRecord);
        });
        if (docs.length === 0) {
          void setDoc(doc(db, "hotel_documents", "reg-card-default"), {
            title: "Registration Card",
            category: "Misafir Belgeleri",
            content: "Standart Otel Misafir Kayıt ve Konaklama Formu",
            updatedAt: new Date().toISOString(),
          });
        } else {
          setHotelDocuments(docs);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, "hotel_documents");
      }
    );

    const unsubRoomChangeLogs = onSnapshot(
      roomChangeQ,
      (snapshot) => {
        const nextLogs: RoomChangeLogEntry[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              reservationId: String(data.reservationId || ""),
              resCode: String(data.resCode || ""),
              guestName: String(data.guestName || ""),
              fromRoomNumber: String(data.fromRoomNumber || ""),
              toRoomNumber: String(data.toRoomNumber || "HAVUZ"),
              fromCategoryId: String(data.fromCategoryId || ""),
              toCategoryId: String(data.toCategoryId || ""),
              reason: String(data.reason || "Operasyonel Oda Değişikliği"),
              source: String(data.source || "PMS"),
              lifecycle: String(data.lifecycle || "CONFIRMED"),
              businessDate: String(data.businessDate || ""),
              changedAt: String(data.changedAt || ""),
              changedBy: String(data.changedBy || "Sistem"),
              createdAtMs: Number(data.createdAtMs) || 0,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setRoomChangeLogs(nextLogs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "room_change_logs");
      }
    );

    const unsubArchivedRoomRequests = onSnapshot(
      archivedReqQ,
      (snapshot) => {
        const nextArchived: ArchivedRoomRequestRecord[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const fallbackTs =
              typeof data.archivedAtMs === "number" && Number.isFinite(data.archivedAtMs)
                ? data.archivedAtMs
                : Date.now();
            return {
              id: String(data.id || d.id),
              roomNumber: String(data.roomNumber || ""),
              reservationId: String(data.reservationId || ""),
              resCode: String(data.resCode || ""),
              guestName: String(data.guestName || ""),
              checkIn: String(data.checkIn || ""),
              checkOut: String(data.checkOut || ""),
              checkedOutAt: String(data.checkedOutAt || ""),
              businessDate: String(data.businessDate || ""),
              teknikNotes: parseRoomNoteList(data.teknikNotes, "", fallbackTs, "teknik"),
              hkNotes: parseRoomNoteList(data.hkNotes, "", fallbackTs, "hk"),
              resepsiyonNotes: parseRoomNoteList(
                data.resepsiyonNotes,
                "",
                fallbackTs,
                "resepsiyon"
              ),
              archivedAtMs: fallbackTs,
            };
          })
          .sort((a, b) => b.archivedAtMs - a.archivedAtMs);
        setArchivedRoomRequests(nextArchived);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "archived_room_requests");
      }
    );

    const unsubGuestProfiles = onSnapshot(
      collection(db, "guest_profiles"),
      (snapshot) => {
        const list: GuestProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            firstName: String(data.firstName || ""),
            lastName: String(data.lastName || ""),
            fullNameNormalized: String(data.fullNameNormalized || ""),
            phone: String(data.phone || ""),
            email: String(data.email || ""),
            passportOrId: String(data.passportOrId || ""),
            nationality: String(data.nationality || "TR"),
            vipTier: (data.vipTier as GuestProfile["vipTier"]) || "STANDARD",
            preferredRoom: String(data.preferredRoom || ""),
            preferredFloor: String(data.preferredFloor || ""),
            pillowPreference: String(data.pillowPreference || ""),
            allergiesOrNotes: String(data.allergiesOrNotes || ""),
            blacklistReason: String(data.blacklistReason || ""),
            updatedAtMs: Number(data.updatedAtMs) || 0,
          };
        });
        setGuestProfiles(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "guest_profiles")
    );

    const unsubLostFound = onSnapshot(
      collection(db, "lost_and_found"),
      (snapshot) => {
        const list: LostFoundItem[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              itemName: String(data.itemName || ""),
              category: (data.category as LostFoundItem["category"]) || "DİĞER",
              description: String(data.description || ""),
              roomNumber: String(data.roomNumber || ""),
              reservationId: String(data.reservationId || ""),
              resCode: String(data.resCode || ""),
              guestName: String(data.guestName || ""),
              foundDate: String(data.foundDate || ""),
              foundBy: String(data.foundBy || ""),
              storageLocation: String(data.storageLocation || ""),
              status: (data.status as LostFoundItem["status"]) || "FOUND",
              contactNotes: String(data.contactNotes || ""),
              resolvedAt: typeof data.resolvedAt === "string" ? data.resolvedAt : undefined,
              createdAtMs: Number(data.createdAtMs) || 0,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setLostFoundItems(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "lost_and_found")
    );

    const unsubPosCatalog = onSnapshot(
      collection(db, "pos_catalog"),
      (snapshot) => {
        if (snapshot.empty) {
          const defaults: PosCatalogItem[] = [
            { id: "POS-SU", name: "Su (0.5L)", category: "MİNİBAR", unitPriceEur: 2.5, unitPriceTl: 90, stockQty: 80, isActive: true },
            { id: "POS-KOLA", name: "Coca-Cola / Fanta (33cl)", category: "MİNİBAR", unitPriceEur: 4.5, unitPriceTl: 160, stockQty: 45, isActive: true },
            { id: "POS-RED", name: "Red Bull (25cl)", category: "MİNİBAR", unitPriceEur: 6.5, unitPriceTl: 240, stockQty: 24, isActive: true },
            { id: "POS-NUT", name: "Karışık Kuruyemiş (60g)", category: "MİNİBAR", unitPriceEur: 8, unitPriceTl: 290, stockQty: 20, isActive: true },
            { id: "POS-BRK", name: "Ekstra Kahvaltı", category: "F&B", unitPriceEur: 23, unitPriceTl: 850, stockQty: 99, isActive: true },
            { id: "POS-LND", name: "Gömlek Yıkama & Ütü", category: "LAUNDRY", unitPriceEur: 9.5, unitPriceTl: 350, stockQty: 99, isActive: true },
            { id: "POS-TRF", name: "Havalimanı VIP Transfer (IST)", category: "TRANSFER & SPA", unitPriceEur: 85, unitPriceTl: 3200, stockQty: 99, isActive: true },
            { id: "POS-LCO", name: "Geç Çıkış (Late C/O 16:00)", category: "GEÇ ÇIKIŞ / DİĞER", unitPriceEur: 50, unitPriceTl: 1800, stockQty: 99, isActive: true },
          ];
          defaults.forEach((item) => {
            void setDoc(doc(db, "pos_catalog", item.id), {
              ...item,
              ownerId: currentUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });
          setPosCatalog(defaults);
          return;
        }
        const list: PosCatalogItem[] = snapshot.docs.map((d) => {
          const data = d.data();
          const eur = Number(data.unitPriceEur) || (Number(data.unitPriceTl) ? Number(data.unitPriceTl) / 36.5 : 0);
          return {
            id: String(data.id || d.id),
            name: String(data.name || ""),
            category: (data.category as PosCatalogItem["category"]) || "MİNİBAR",
            unitPriceEur: eur,
            unitPriceTl: Number(data.unitPriceTl) || Math.round(eur * 36.5),
            stockQty: Number(data.stockQty) || 0,
            isActive: data.isActive !== false,
          };
        });
        setPosCatalog(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "pos_catalog")
    );

    const unsubMaintenance = onSnapshot(
      collection(db, "maintenance_tasks"),
      (snapshot) => {
        const list: MaintenanceTask[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              title: String(data.title || ""),
              assetType: (data.assetType as MaintenanceTask["assetType"]) || "GENEL BİNA",
              roomNumber: String(data.roomNumber || "GENEL"),
              scheduleType: (data.scheduleType as MaintenanceTask["scheduleType"]) || "RECURRING",
              frequencyDays: Number(data.frequencyDays) || 30,
              dueDate: String(data.dueDate || ""),
              lastCompletedDate:
                typeof data.lastCompletedDate === "string" ? data.lastCompletedDate : undefined,
              vendorName: String(data.vendorName || ""),
              estimatedCostTl: Number(data.estimatedCostTl) || 0,
              actualCostTl: Number(data.actualCostTl) || 0,
              status: (data.status as MaintenanceTask["status"]) || "SCHEDULED",
              notes: String(data.notes || ""),
              oooLostNights: Number(data.oooLostNights) || 0,
              completedBy: typeof data.completedBy === "string" ? data.completedBy : undefined,
              createdAtMs: Number(data.createdAtMs) || 0,
            };
          })
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setMaintenanceTasks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "maintenance_tasks")
    );

    const unsubRatePlans = onSnapshot(
      collection(db, "rate_plans"),
      (snapshot) => {
        const list: RatePlan[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            name: String(data.name || ""),
            code: String(data.code || ""),
            planType: (data.planType as RatePlan["planType"]) || "SEASONAL",
            channelName: (data.channelName as BookingChannel) || "DIRECT",
            categoryId: String(data.categoryId || "ALL"),
            startDate: String(data.startDate || ""),
            endDate: String(data.endDate || ""),
            adjustmentType:
              (data.adjustmentType as RatePlan["adjustmentType"]) || "PERCENT",
            adjustmentValue: Number(data.adjustmentValue) || 0,
            promoCode: String(data.promoCode || ""),
            commissionPercent: Number(data.commissionPercent) || 0,
            isActive: data.isActive !== false,
            notes: String(data.notes || ""),
          };
        });
        setRatePlans(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "rate_plans")
    );

    const unsubShiftRec = onSnapshot(
      collection(db, "shift_reconciliations"),
      (snapshot) => {
        const list: ShiftReconciliationRecord[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              businessDate: String(data.businessDate || ""),
              shiftName: String(data.shiftName || ""),
              operator: String(data.operator || ""),
              expectedTry: Number(data.expectedTry) || 0,
              countedTry: Number(data.countedTry) || 0,
              expectedEur: Number(data.expectedEur) || 0,
              countedEur: Number(data.countedEur) || 0,
              expectedUsd: Number(data.expectedUsd) || 0,
              countedUsd: Number(data.countedUsd) || 0,
              varianceNote: String(data.varianceNote || ""),
              savedAt: String(data.savedAt || ""),
              createdAtMs: Number(data.createdAtMs) || 0,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setShiftReconciliations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "shift_reconciliations")
    );

    const unsubAuditLogs = onSnapshot(
      collection(db, "audit_logs"),
      (snapshot) => {
        const list: AuditLogEntry[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              action: String(data.action || ""),
              module: String(data.module || ""),
              targetId: String(data.targetId || ""),
              details: String(data.details || ""),
              performedBy: String(data.performedBy || ""),
              performedByRole: String(data.performedByRole || ""),
              businessDate: String(data.businessDate || ""),
              timestamp: String(data.timestamp || ""),
              createdAtMs: Number(data.createdAtMs) || 0,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "audit_logs")
    );

    const unsubRoles = onSnapshot(doc(db, "settings", "roles"), (snap) => { const userEmail = (currentUser.email || "").trim().toLowerCase(); if (snap.exists()) { const data = snap.data() as { ownerEmail?: string; members?: StaffRoleAssignment[] }; const owner = (data.ownerEmail || userEmail).trim().toLowerCase(); const rawMembers = Array.isArray(data.members) ? data.members : []; const normRole = (r: string): UserRole => (r === "ADMIN" ? "MANAGER" : (r as UserRole)); const hasOwner = rawMembers.some((m) => m.email?.trim().toLowerCase() === owner); const normalizedMembers: StaffRoleAssignment[] = hasOwner ? rawMembers.map((m) => m.email.trim().toLowerCase() === owner ? { ...m, email: owner, role: "MANAGER" as UserRole } : { ...m, email: m.email.trim().toLowerCase(), role: normRole(String(m.role)) }) : [{ email: owner, name: currentUser.displayName || "Sistem Yoneticisi (Admin)", role: "MANAGER" as UserRole, addedAt: systemToday }, ...rawMembers.map((m) => ({ ...m, email: m.email.trim().toLowerCase(), role: normRole(String(m.role)) }))]; setStaffOwnerEmail(owner); setStaffAssignments(normalizedMembers); setRolesLoaded(true); } else { const initialMembers: StaffRoleAssignment[] = userEmail ? [{ email: userEmail, name: currentUser.displayName || "Sistem Yoneticisi (Admin)", role: "MANAGER" as UserRole, addedAt: systemToday }] : []; setStaffOwnerEmail(userEmail); setStaffAssignments(initialMembers); setRolesLoaded(true); if (userEmail) { void setDoc(doc(db, "settings", "roles"), { ownerEmail: userEmail, members: initialMembers, updatedAt: serverTimestamp() }, { merge: true }); } } }, () => { setRolesLoaded(true); }); const unsubWhatsappSettings = onSnapshot(doc(db, "settings", "whatsapp"), (snap) => { if (!snap.exists()) return; const data = snap.data() as Record<string, unknown>; setWaSettings({ teknikGroupId: typeof data.teknikGroupId === "string" ? data.teknikGroupId : "", hkGroupId: typeof data.hkGroupId === "string" ? data.hkGroupId : "", resepsiyonGroupId: typeof data.resepsiyonGroupId === "string" ? data.resepsiyonGroupId : "", bridgeEnabled: data.bridgeEnabled !== false }); }); const unsubWhatsappQueue = onSnapshot(collection(db, "whatsapp_queue"), (snapshot) => { let pending = 0; let sent = 0; let failed = 0; snapshot.docs.forEach((d) => { const st = String(d.data()?.status || "pending"); if (st === "sent") sent += 1; else if (st === "failed" || st === "error") failed += 1; else pending += 1; }); setWaQueueStats({ pending, sent, failed }); }); const unsubPermissions = onSnapshot(
      doc(db, "pms_settings", "permissions"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { matrix?: Partial<RolePermissionsMap> };
        if (data?.matrix) {
          setRolePermissions({
            MANAGER: { ...DEFAULT_ROLE_PERMISSIONS.MANAGER, ...(data.matrix.MANAGER || {}) },
            RECEPTION: { ...DEFAULT_ROLE_PERMISSIONS.RECEPTION, ...(data.matrix.RECEPTION || {}) },
            NIGHT_AUDITOR: {
              ...DEFAULT_ROLE_PERMISSIONS.NIGHT_AUDITOR,
              ...(data.matrix.NIGHT_AUDITOR || {}),
            },
            HOUSEKEEPING: {
              ...DEFAULT_ROLE_PERMISSIONS.HOUSEKEEPING,
              ...(data.matrix.HOUSEKEEPING || {}),
            },
            TECHNICIAN: {
              ...DEFAULT_ROLE_PERMISSIONS.TECHNICIAN,
              ...(data.matrix.TECHNICIAN || {}),
            },
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, "pms_settings/permissions")
    );

    return () => {
      cancelled = true;
      unsubRooms();
      unsubReservations();
      unsubRoomRequests();
      unsubSettings();
      unsubExchangeRates();
      unsubEodLogs();
      unsubDocs();
      unsubRoomChangeLogs();
      unsubArchivedRoomRequests();
      unsubGuestProfiles();
      unsubLostFound();
      unsubPosCatalog();
      unsubMaintenance();
      unsubRatePlans();
      unsubShiftRec();
      unsubAuditLogs();
      unsubPermissions(); unsubRoles(); unsubWhatsappSettings(); unsubWhatsappQueue();
    };
  }, [authReady, currentUser, realToday, seedYesterday, seedTomorrow, seedNext3Days]);

  const computeActiveRatesMap = (
    tbl: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>,
    rateType: TcmbRateType
  ): ExchangeRatesMap => ({
    TRY: 1,
    EUR: Number(
      (rateType === "FOREX_BUYING" ? tbl.EUR.forexBuying : tbl.EUR.forexSelling).toFixed(4)
    ),
    USD: Number(
      (rateType === "FOREX_BUYING" ? tbl.USD.forexBuying : tbl.USD.forexSelling).toFixed(4)
    ),
    GBP: Number(
      (rateType === "FOREX_BUYING" ? tbl.GBP.forexBuying : tbl.GBP.forexSelling).toFixed(4)
    ),
  });

  // TCMB Döviz Kuru Çekme ve Firestore'a Kaydetme Yardımcıları
  const fetchTcmbRatesFromApi = async (
    rateTypeOverride?: TcmbRateType
  ): Promise<{
    rates: ExchangeRatesMap;
    tcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
    bulletinDate: string;
    source: string;
    errorMessage?: undefined;
  } | { errorMessage: string }> => {
    try {
      const response = await fetch("/api/tcmb-rates", { cache: "no-store" });
      const data = (await response.json()) as {
        success?: boolean;
        error?: string;
        source?: string;
        bulletinDate?: string;
        rates?: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
      };
      if (!response.ok || data?.success === false || !data?.rates) {
        throw new Error(data?.error || `TCMB kur API hatası: HTTP ${response.status}`);
      }
      const { USD, EUR, GBP } = data.rates;
      if (
        !USD ||
        !EUR ||
        !GBP ||
        !Number.isFinite(USD.forexBuying) ||
        USD.forexBuying <= 0 ||
        !Number.isFinite(USD.forexSelling) ||
        USD.forexSelling <= 0 ||
        !Number.isFinite(EUR.forexBuying) ||
        EUR.forexBuying <= 0 ||
        !Number.isFinite(EUR.forexSelling) ||
        EUR.forexSelling <= 0 ||
        !Number.isFinite(GBP.forexBuying) ||
        GBP.forexBuying <= 0 ||
        !Number.isFinite(GBP.forexSelling) ||
        GBP.forexSelling <= 0
      ) {
        throw new Error("TCMB kur verileri geçersiz");
      }

      const cleanTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> = {
        TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
        USD: {
          code: "USD",
          name: String(USD.name || "ABD DOLARI").slice(0, 64),
          forexBuying: Number(Number(USD.forexBuying).toFixed(4)),
          forexSelling: Number(Number(USD.forexSelling).toFixed(4)),
        },
        EUR: {
          code: "EUR",
          name: String(EUR.name || "EURO").slice(0, 64),
          forexBuying: Number(Number(EUR.forexBuying).toFixed(4)),
          forexSelling: Number(Number(EUR.forexSelling).toFixed(4)),
        },
        GBP: {
          code: "GBP",
          name: String(GBP.name || "İNGİLİZ STERLİNİ").slice(0, 64),
          forexBuying: Number(Number(GBP.forexBuying).toFixed(4)),
          forexSelling: Number(Number(GBP.forexSelling).toFixed(4)),
        },
      };
      const effectiveType = rateTypeOverride ?? activeRateType;

      return {
        rates: computeActiveRatesMap(cleanTable, effectiveType),
        tcmbTable: cleanTable,
        bulletinDate: String(data.bulletinDate || formatTrDate(systemToday)).slice(0, 64),
        source: String(data.source || "TCMB").slice(0, 32),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Bilinmeyen TCMB bağlantı hatası";
      console.warn("TCMB kurları alınamadı:", msg);
      return { errorMessage: msg };
    }
  };

  const persistExchangeRatesToFirestore = async (params: {
    nextRates: ExchangeRatesMap;
    nextTcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
    rateType: TcmbRateType;
    targetDate: string;
    bulletinDate: string;
    source: string;
  }) => {
    if (!currentUser) return;
    const { nextRates, nextTcmbTable, rateType, targetDate, bulletinDate, source } = params;
    const sanitizedRates: ExchangeRatesMap = {
      TRY: 1,
      EUR: Math.min(10000, Math.max(0.0001, Number(nextRates.EUR.toFixed(4)))),
      USD: Math.min(10000, Math.max(0.0001, Number(nextRates.USD.toFixed(4)))),
      GBP: Math.min(10000, Math.max(0.0001, Number(nextRates.GBP.toFixed(4)))),
    };
    const updatedAtLabel = formatNowTimestamp(targetDate).slice(0, 64);
    const cleanBulletin = (bulletinDate || formatTrDate(targetDate)).slice(0, 64);
    const cleanSource = (source || "TCMB").slice(0, 32);

    settingsRatesDateRef.current = targetDate;
    setActiveRateType(rateType);
    setTcmbRatesTable(nextTcmbTable);
    setExchangeRates(sanitizedRates);
    setRatesMeta({
      date: targetDate,
      bulletinDate: cleanBulletin,
      source: cleanSource,
      updatedAt: updatedAtLabel,
    });

    const exchangeRatesRef = doc(db, "pms_settings", "exchange_rates");
    try {
      if (exchangeRatesDocExistsRef.current) {
        await updateDoc(exchangeRatesRef, {
          activeBusinessDate: targetDate,
          exchangeRates: sanitizedRates,
          activeRateType: rateType,
          tcmbRates: nextTcmbTable,
          ratesDate: targetDate,
          ratesBulletinDate: cleanBulletin,
          ratesSource: cleanSource,
          ratesUpdatedAt: updatedAtLabel,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(exchangeRatesRef, {
          id: "exchange_rates",
          activeBusinessDate: targetDate,
          rollback20261113Done: true,
          resetTo20261115Done: true,
          exchangeRates: sanitizedRates,
          activeRateType: rateType,
          tcmbRates: nextTcmbTable,
          ratesDate: targetDate,
          ratesBulletinDate: cleanBulletin,
          ratesSource: cleanSource,
          ratesUpdatedAt: updatedAtLabel,
          ownerId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        exchangeRatesDocExistsRef.current = true;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "pms_settings/exchange_rates");
    }
  };

  const handleRefreshTcmbRates = async (showBanner: boolean = true) => {
    if (!currentUser || isFetchingRates) return;
    setIsFetchingRates(true);
    try {
      const fetched = await fetchTcmbRatesFromApi();
      if ("rates" in fetched) {
        autoFetchedDateRef.current = systemToday;
        await persistExchangeRatesToFirestore({
          nextRates: fetched.rates,
          nextTcmbTable: fetched.tcmbTable,
          rateType: activeRateType,
          targetDate: systemToday,
          bulletinDate: fetched.bulletinDate,
          source: fetched.source,
        });
        if (showBanner) {
          setBannerMsg({
            type: "info",
            text: `TCMB (${fetched.bulletinDate}) kurları başarıyla aktarıldı: USD Alış ${fetched.tcmbTable.USD.forexBuying.toFixed(
              4
            )} / Satış ${fetched.tcmbTable.USD.forexSelling.toFixed(4)} • EUR Alış ${fetched.tcmbTable.EUR.forexBuying.toFixed(
              4
            )} / Satış ${fetched.tcmbTable.EUR.forexSelling.toFixed(4)}.`,
          });
        }
      } else if (showBanner) {
        setBannerMsg({
          type: "error",
          text: `TCMB XML bağlantısı sağlanamadı (${fetched.errorMessage}). Mevcut aktif kurlar korunuyor.`,
        });
      }
    } finally {
      setIsFetchingRates(false);
    }
  };

  const handleChangeActiveRateType = async (nextType: TcmbRateType) => {
    const nextRates = computeActiveRatesMap(tcmbRatesTable, nextType);
    await persistExchangeRatesToFirestore({
      nextRates,
      nextTcmbTable: tcmbRatesTable,
      rateType: nextType,
      targetDate: ratesMeta.date || systemToday,
      bulletinDate: ratesMeta.bulletinDate || formatTrDate(systemToday),
      source: ratesMeta.source || "TCMB",
    });
    setBannerMsg({
      type: "info",
      text: `Hesaplama baz kuru "${
        nextType === "FOREX_BUYING" ? "Döviz Alış (ForexBuying)" : "Döviz Satış (ForexSelling)"
      }" olarak güncellendi. Yeni Check-In işlemleri bu kur üzerinden sabitlenecektir.`,
    });
  };

  // Yeni bir güne başlandığında (veya aktif PMS günü için kur henüz çekilmemişse) otomatik TCMB kuru çek
  useEffect(() => {
    if (
      !authReady ||
      !currentUser ||
      !firestoreLoaded ||
      settingsSyncedTick === 0 ||
      exchangeRatesSyncedTick === 0
    ) {
      return;
    }
    if (settingsRatesDateRef.current === systemToday) return;
    if (autoFetchedDateRef.current === systemToday) return;

    autoFetchedDateRef.current = systemToday;
    let cancelled = false;

    const syncDailyTcmbRates = async () => {
      setIsFetchingRates(true);
      try {
        const fetched = await fetchTcmbRatesFromApi();
        if (!cancelled && "rates" in fetched) {
          await persistExchangeRatesToFirestore({
            nextRates: fetched.rates,
            nextTcmbTable: fetched.tcmbTable,
            rateType: activeRateType,
            targetDate: systemToday,
            bulletinDate: fetched.bulletinDate,
            source: fetched.source,
          });
        }
      } finally {
        if (!cancelled) {
          setIsFetchingRates(false);
        }
      }
    };

    void syncDailyTcmbRates();
    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    currentUser,
    firestoreLoaded,
    systemToday,
    settingsSyncedTick,
    exchangeRatesSyncedTick,
  ]);

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Google oturumu açılamadı.");
    } finally {
      setAuthBusy(false);
    }
  };

  // Modal State'leri
  const [resModal, setResModal] = useState<{
    isOpen: boolean;
    mode: "CREATE" | "EDIT";
    target: Reservation | null;
  }>({ isOpen: false, mode: "CREATE", target: null });

  const [rackModalRoomNumber, setRackModalRoomNumber] = useState<string | null>(null);
  const [rackModalMode, setRackModalMode] = useState<"INHOUSE" | "CHECKED_OUT">("INHOUSE");
  const [rackModalTargetResId, setRackModalTargetResId] = useState<string | null>(null);
  const [checkInCancelConfirmTarget, setCheckInCancelConfirmTarget] =
    useState<Reservation | null>(null);
  const [isCancellingCheckIn, setIsCancellingCheckIn] = useState(false);
  const [reinstateConfirmTarget, setReinstateConfirmTarget] =
    useState<Reservation | null>(null);
  const [isReinstatingCheckOut, setIsReinstatingCheckOut] = useState(false);
  const [initialOperationSnapshot, setInitialOperationSnapshot] = useState<{
    roomNumber: string;
    room: HotelRoom;
    guest: Reservation | null;
    roomNotes: {
      teknikNotes: RoomNoteEntry[];
      hkNotes: RoomNoteEntry[];
      resepsiyonNotes: RoomNoteEntry[];
    };
    hadRoomRequestDoc: boolean;
  } | null>(null);
  const [rackOperationDraft, setRackOperationDraft] = useState<{
    roomNumber: string;
    room: HotelRoom;
    guest: Reservation | null;
    roomNotes: {
      teknikNotes: RoomNoteEntry[];
      hkNotes: RoomNoteEntry[];
      resepsiyonNotes: RoomNoteEntry[];
    };
    pendingStatusLogs: RoomStatusLogEntry[];
    pendingAuditLogs: Array<{
      action: string;
      module: string;
      targetId: string;
      details: string;
    }>;
    pendingWhatsApps: Array<{
      group: WhatsAppTargetGroup;
      roomNumber?: string;
      title: string;
      message: string;
      resCode?: string;
      guestName?: string;
    }>;
    pendingExternalWhatsApps: Array<{
      phone: string;
      msg: string;
    }>;
  } | null>(null);
  const [isSavingRackOperation, setIsSavingRackOperation] = useState(false);
  const [isRevertingRackOperation, setIsRevertingRackOperation] = useState(false);
  const [rackCloseConfirm, setRackCloseConfirm] = useState<{
    open: boolean;
    openResCardAfter?: Reservation | null;
  }>({ open: false });
  const [historyStayModalRes, setHistoryStayModalRes] = useState<Reservation | null>(null);
  const [hotelDocuments, setHotelDocuments] = useState<HotelDocumentRecord[]>([]);
  const [historyPanelRoomNumber, setHistoryPanelRoomNumber] = useState<string | null>(null);
  const [guestHistoryOpen, setGuestHistoryOpen] = useState(false);
  const [guestHistoryQuery, setGuestHistoryQuery] = useState("");
  const [onlyDirtyRack, setOnlyDirtyRack] = useState(false);
  const [onlyLockedRack, setOnlyLockedRack] = useState(false);
  const [onlyOverdueTeknikRack, setOnlyOverdueTeknikRack] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const lastNotifiedTeknikAlertSigRef = useRef<string>("");
  const [dismissedTeknikAlertSig, setDismissedTeknikAlertSig] = useState<string>("");
  const [dismissedWakeupKeys, setDismissedWakeupKeys] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("stayflow_dismissed_wakeup_keys_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === "string");
        }
      }
    } catch {}
    return [];
  });
  const lastChimeWakeupSigRef = useRef<string>("");
  const [draftResepsiyonWakeupTime, setDraftResepsiyonWakeupTime] = useState("");
  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(() => new Set());
  const [receiptModalRes, setReceiptModalRes] = useState<Reservation | null>(null);
  const [roomGuestsModalResId, setRoomGuestsModalResId] = useState<string | null>(null);
  const [receiptFolioScope, setReceiptFolioScope] = useState<FolioPrintScope>("BOTH");
  const [receiptSplitTarget, setReceiptSplitTarget] = useState<FolioSplitTarget | null>(null);
  const [receiptHeaderMode, setReceiptHeaderMode] = useState<FolioHeaderMode>("AUTO");
  const [folioViewChoiceModal, setFolioViewChoiceModal] = useState<{
    reservation: Reservation;
    area: "UPPER" | "LOWER";
    colId: string;
    colLabel: string;
    splitTarget: FolioSplitTarget | null;
    remindEnterCompany?: boolean;
  } | null>(null);
  const [folioInfoChoiceModal, setFolioInfoChoiceModal] = useState<{
    reservationId: string;
    area: "UPPER" | "LOWER";
    colId: string;
    colLabel: string;
    folioKey: string;
  } | null>(null);
  const [companyFolioModal, setCompanyFolioModal] = useState<{
    entryType: FolioInfoEntryType;
    reservationId: string;
    area: "UPPER" | "LOWER";
    colId: string;
    colLabel: string;
    folioKey: string;
    companyName: string;
    companyAddress: string;
    taxNumber: string;
    companyPhone: string;
    companyEmail: string;
    fullName: string;
    passportOrIdNo: string;
    personAddress: string;
    personPhone: string;
    personEmail: string;
    error?: string | null;
  } | null>(null);
  const [companyFolioConfirmOpen, setCompanyFolioConfirmOpen] = useState(false);
  const [isSavingCompanyFolio, setIsSavingCompanyFolio] = useState(false);
  const [rackUpperPaymentDrafts, setRackUpperPaymentDrafts] = useState<
    Record<string, { amount: string; currency: PaymentCurrency }>
  >({});
  const [rackSplitPostDrafts, setRackSplitPostDrafts] = useState<
    Record<string, { note: string; amount: string }>
  >({});
  const [editingSplitPerson, setEditingSplitPerson] = useState<{
    area: "UPPER" | "LOWER";
    id: string;
    draft: string;
  } | null>(null);
  const [draggingFolioItem, setDraggingFolioItem] = useState<
    | { area: "UPPER"; kind: "NIGHT"; dateISO: string; fromSplitId: string }
    | { area: "UPPER"; kind: "CHECKIN_PAYMENT"; fromSplitId: string }
    | { area: "UPPER"; kind: "UPPER_PAYMENT"; paymentId: string; fromSplitId: string }
    | { area: "LOWER"; kind: "EXTRA_CHARGE"; chargeId: string; fromSplitId: string }
    | null
  >(null);
  const [dragOverFolioTarget, setDragOverFolioTarget] = useState<{
    area: "UPPER" | "LOWER";
    splitId: string;
  } | null>(null);
  const [selectedDueOutIds, setSelectedDueOutIds] = useState<Set<string>>(() => new Set());
  const [isSubmittingBulkCheckOut, setIsSubmittingBulkCheckOut] = useState(false);
  const [isRoomRequestModalOpen, setIsRoomRequestModalOpen] = useState(false);
  const [newReqDept, setNewReqDept] = useState<RoomRequestDepartment>("teknik");
  const [newReqText, setNewReqText] = useState("");
  const [newReqWakeupTime, setNewReqWakeupTime] = useState("");
  const [requestConfirmDialog, setRequestConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [roomStatusLogs, setRoomStatusLogs] = useState<RoomStatusLogEntry[]>(() => {
    const todayTr = formatTrDate("2026-11-15");
    return [
      {
        id: "LOG-INIT-5",
        roomNumber: "4301",
        changeType: "ROOM_LOCK",
        fromValue: "AÇIK",
        toValue: "KİLİTLİ",
        actionLabel: "Oda yetkili kullanıcı tarafından kilitlendi (Otel Müdürü)",
        timestamp: `${todayTr} · 10:20:00`,
        source: "Inhouse / Rack",
      },
      {
        id: "LOG-INIT-1",
        roomNumber: "4102",
        changeType: "CLEANLINESS",
        fromValue: "TEMİZ",
        toValue: "KİRLİ",
        actionLabel: "Check-Out sonrası oda kirli işaretlendi (BURAK ÖZKAN)",
        timestamp: `${todayTr} · 09:45:00`,
        source: "Due Outs Check-Out",
      },
      {
        id: "LOG-INIT-2",
        roomNumber: "4105",
        changeType: "PHYSICAL_STATUS",
        fromValue: "AVAILABLE",
        toValue: "OUT_OF_ORDER",
        actionLabel: "Fiziksel durum değiştirildi (Teknik bakım)",
        timestamp: `${todayTr} · 08:30:00`,
        source: "Oda Operasyon Kartı",
      },
      {
        id: "LOG-INIT-3",
        roomNumber: "4204",
        changeType: "PHYSICAL_STATUS",
        fromValue: "AVAILABLE",
        toValue: "CLOSED_TO_SALES",
        actionLabel: "Fiziksel durum değiştirildi (Satışa kapatıldı)",
        timestamp: `${todayTr} · 08:15:00`,
        source: "Oda Operasyon Kartı",
      },
      {
        id: "LOG-INIT-4",
        roomNumber: "4401",
        changeType: "PHYSICAL_STATUS",
        fromValue: "AVAILABLE",
        toValue: "OUT_OF_ORDER",
        actionLabel: "Fiziksel durum değiştirildi (Tesisat bakımı)",
        timestamp: `${todayTr} · 07:50:00`,
        source: "Oda Operasyon Kartı",
      },
    ];
  });
  const [dailyRateLogs, setDailyRateLogs] = useState<DailyRateLogEntry[]>(() => {
    const todayTr = formatTrDate("2026-11-15");
    const yesterdayTr = formatTrDate("2026-11-14");
    return [
      {
        id: "RATE-INIT-1",
        categoryId: "CAT-1",
        categoryName: "Sea View Deluxe King",
        oldRate: 4200,
        newRate: 4500,
        changedBy: "Otel Müdürü",
        changedByRole: "MANAGER",
        timestamp: `${todayTr} · 09:15:00`,
        source: "Dashboard Kategori Ayarları",
      },
      {
        id: "RATE-INIT-2",
        categoryId: "CAT-2",
        categoryName: "City View Deluxe King",
        oldRate: 3800,
        newRate: 4000,
        changedBy: "Otel Müdürü",
        changedByRole: "MANAGER",
        timestamp: `${yesterdayTr} · 16:40:00`,
        source: "Dashboard Kategori Ayarları",
      },
      {
        id: "RATE-INIT-3",
        categoryId: "CAT-5",
        categoryName: "Sea View Deluxe Twin",
        oldRate: 4000,
        newRate: 4300,
        changedBy: "Otel Müdürü",
        changedByRole: "MANAGER",
        timestamp: `${yesterdayTr} · 11:20:00`,
        source: "Rezervasyon Kartı Kategori Ayarları",
      },
    ];
  });
  const handleRecordRateChange = (
    categoryId: string,
    oldRate: number,
    newRate: number,
    source: string = "Dashboard Kategori Ayarları"
  ) => {
    if (oldRate === newRate) return;
    const catName = categories.find((c) => c.id === categoryId)?.name || "Tanımsız";
    const roleCfg = USER_ROLES[currentUserRole];
    setDailyRateLogs((prev) => [
      {
        id: `RATE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        categoryId,
        categoryName: catName,
        oldRate,
        newRate,
        changedBy: roleCfg.shortLabel,
        changedByRole: currentUserRole,
        timestamp: formatNowTimestamp(systemToday),
        source,
      },
      ...prev,
    ]);
  };

  const [errorPopup, setErrorPopup] = useState<{
    title: string;
    message: string;
    details?: string[];
  } | null>(null);
  const [draftTeknik, setDraftTeknik] = useState("");
  const [draftHk, setDraftHk] = useState("");
  const [draftResepsiyon, setDraftResepsiyon] = useState("");
  const [postServiceNote, setPostServiceNote] = useState("");
  const [postAmount, setPostAmount] = useState("");

  // Arama, Filtre, Sıralama State'leri
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState<"ALL" | PaymentStatus>("ALL");
  const [pastStatusFilter, setPastStatusFilter] = useState<"ALL" | "COMPLETED" | "CANCELLED" | "NO_SHOW">("ALL");
  const [onlyMultiRoom, setOnlyMultiRoom] = useState(false);
  const [sortField, setSortField] = useState<SortField>("checkIn");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [rackFilter, setRackFilter] = useState<RackDisplayStatus | "ALL">("ALL");
  const [rackSortBy, setRackSortBy] = useState<
    | "FLOOR_DESC"
    | "FLOOR_ASC"
    | "CLEANLINESS_DIRTY_FIRST"
    | "CLEANLINESS_CLEAN_FIRST"
    | "OCCUPANCY_STATE"
  >("FLOOR_DESC");
  const [rackSearchQuery, setRackSearchQuery] = useState("");

  const getCategoryName = (catId: string) => {
    const normalized = normalizeCategoryId(catId, categories);
    return categories.find((c) => c.id === normalized)?.name || "Tanımsız";
  };

  const getCategoryBadgeCode = (catId: string) => normalizeCategoryId(catId, categories);

  const getCategoryNameByCode = (catId: string) => {
    const code = getCategoryBadgeCode(catId);
    const cat = categories.find((c) => c.id === code);
    if (cat) return cat.name;
    const map: Record<string, string> = {
      PBAL: "Premier Bosphorus With Balcony",
      CBOS: "Classic Bosphorus View",
      DHAR: "Deluxe Bosphorus Harbour View",
      DGAL: "Deluxe Galata Tower View",
      DTWN: "Deluxe Twin",
      DCTY: "Deluxe City",
    };
    return map[code] || "Standart Oda";
  };

  const activeRolePerms = rolePermissions[currentUserRole] || DEFAULT_ROLE_PERMISSIONS.MANAGER;

  const recordAuditLog = async (params: {
    action: string;
    module: string;
    targetId: string;
    details: string;
  }) => {
    if (!currentUser) return;
    const id = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entry: AuditLogEntry = {
      id,
      action: params.action,
      module: params.module,
      targetId: params.targetId,
      details: params.details,
      performedBy: currentUser.email || USER_ROLES[currentUserRole].shortLabel,
      performedByRole: currentUserRole,
      businessDate: systemToday,
      timestamp: formatNowTimestamp(systemToday),
      createdAtMs: Date.now(),
    };
    try {
      await setDoc(doc(db, "audit_logs", id), {
        ...entry,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `audit_logs/${id}`);
    }
  };

  // END OF DAY -> AKTİF GÜNÜ KALICI OLARAK KAPAT, SNAPSHOT KAYDET, YENİ GÜNE GEÇ VE TCMB KURLARINI ÇEK
  const handleExecuteEndOfDay = async () => {
    if (!currentUser || isClosingDay) return;
    if (!activeRolePerms.canRunEndOfDay) {
      setErrorPopup({
        title: "YETKİ HATASI — END OF DAY ENGELLENDİ",
        message: `${USER_ROLES[currentUserRole].label} rolünün Gün Sonu (End of Day) çalıştırma yetkisi kapalıdır.`,
      });
      return;
    }
    setIsClosingDay(true);
    setEodSyncLog(null);
    setEodSyncError(null);

    const pendingDueOuts = reservations.filter(
      (r) => r.lifecycle === "INHOUSE" && r.checkOut <= systemToday
    );
    if (pendingDueOuts.length > 0) {
      setErrorPopup({
        title: "DUE OUT ODA BULUNUYOR — END OF DAY YAPILAMAZ",
        message: `Otelde çıkış tarihi gelmiş / geçmiş ancak henüz Check-Out yapılmamış ${pendingDueOuts.length} adet DUE OUT oda bulunuyor (Oda: ${pendingDueOuts.map(r => r.roomNumber || "—").join(", ")}). Gün sonu (End of Day) işlemi yapabilmek için öncelikle tüm DUE OUT odaların çıkış işlemlerini tamamlayın.`,
      });
      setIsClosingDay(false);
      return;
    }

    const pendingArrivals = reservations.filter(
      (r) => r.lifecycle === "CONFIRMED" && r.checkIn <= systemToday
    );
    if (pendingArrivals.length > 0) {
      setErrorPopup({
        title: "GİRİŞ YAPMAMIŞ REZERVASYON VAR — END OF DAY YAPILAMAZ",
        message: `Otelde giriş tarihi gelmiş / geçmiş ancak henüz Check-In, No-Show veya İptal yapılmamış ${pendingArrivals.length} adet bekleyen ARRIVAL bulunuyor (Rezervasyon: ${pendingArrivals.map(r => r.resCode).join(", ")}). Gün sonu (End of Day) işlemi yapabilmek için öncelikle bu rezervasyonların işlemlerini tamamlayın.`,
      });
      setIsClosingDay(false);
      return;
    }

    const closingDate = systemToday;
    const nextDay = addDaysISO(closingDate, 1);
    const reportId = `EOD-${closingDate}-${Date.now()}`;
    const settingsDocId = "stayflow_active";
    const closedByLabel = `${USER_ROLES[currentUserRole].shortLabel}${
      currentUser.email ? ` (${currentUser.email})` : ""
    }`.slice(0, 120);

    const snapshot = buildEndOfDaySnapshot({
      id: reportId,
      businessDate: closingDate,
      nextBusinessDate: nextDay,
      closedAt: formatNowTimestamp(closingDate),
      closedBy: closedByLabel,
      rooms,
      reservations,
      categories,
    });

    try {
      // 1. Önce TCMB kurlarını çek (Mevcut INHOUSE odaların Check-In kurları sabit kalır!)
      const fetched = await fetchTcmbRatesFromApi();
      const nextDayTable = "rates" in fetched ? fetched.tcmbTable : tcmbRatesTable;
      const nextDayRates = "rates" in fetched ? fetched.rates : exchangeRates;
      const nextDayBulletin = (
        "rates" in fetched ? fetched.bulletinDate : ratesMeta.bulletinDate || formatTrDate(nextDay)
      ).slice(0, 64);
      const nextDaySource = ("rates" in fetched ? fetched.source : ratesMeta.source || "VARSAYILAN").slice(
        0,
        32
      );
      const ratesUpdatedAtLabel = formatNowTimestamp(nextDay).slice(0, 64);

      const syncSuccessMsg =
        "rates" in fetched
          ? `TCMB (${nextDayBulletin}) kurları başarıyla aktarıldı: USD Alış ${nextDayTable.USD.forexBuying.toFixed(
              4
            )} / Satış ${nextDayTable.USD.forexSelling.toFixed(4)} • EUR Alış ${nextDayTable.EUR.forexBuying.toFixed(
              4
            )} / Satış ${nextDayTable.EUR.forexSelling.toFixed(4)}`
          : null;
      const syncErrMsg =
        "errorMessage" in fetched
          ? `TCMB XML bağlantısı sağlanamadı (${fetched.errorMessage}). Sistem güvenlik gereği bir önceki günün kurlarıyla devam edecektir.`
          : null;

      setEodSyncLog(syncSuccessMsg);
      setEodSyncError(syncErrMsg);

      const batch = writeBatch(db);
      batch.set(doc(db, "end_of_day_logs", reportId), {
        ...snapshot,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const nextSettingsRatesFields = {
        exchangeRates: nextDayRates,
        activeRateType,
        tcmbRates: nextDayTable,
        ratesDate: nextDay,
        ratesBulletinDate: nextDayBulletin,
        ratesSource: nextDaySource,
        ratesUpdatedAt: ratesUpdatedAtLabel,
      };

      batch.set(
        doc(db, "pms_settings", settingsDocId),
        {
          id: settingsDocId,
          activeBusinessDate: nextDay,
          lastClosedDate: closingDate,
          rollback20261113Done: true,
          resetTo20261115Done: true,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const exchangeRatesRef = doc(db, "pms_settings", "exchange_rates");
      batch.set(
        exchangeRatesRef,
        {
          id: "exchange_rates",
          activeBusinessDate: nextDay,
          ...nextSettingsRatesFields,
          rollback20261113Done: true,
          resetTo20261115Done: true,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      for (const r of reservations) {
        if (r.lifecycle === "CHECKED_OUT") {
          batch.update(doc(db, "reservations", r.id), {
            lifecycle: "PAST",
            updatedAt: serverTimestamp(),
          });
        }
        if (
          r.lifecycle === "INHOUSE" &&
          r.dailyRatesEUR &&
          Object.keys(r.dailyRatesEUR).some((k) => extractDailyRateDateISO(k) === closingDate)
        ) {
          const existingPosted = r.postedNights || [];
          if (!existingPosted.includes(closingDate)) {
            batch.update(doc(db, "reservations", r.id), {
              postedNights: [...existingPosted, closingDate],
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();

      void recordAuditLog({
        action: "EOD_COMPLETED",
        module: "END_OF_DAY",
        targetId: reportId,
        details: `Gün sonu kapaması tamamlandı: ${formatTrDate(closingDate)} -> ${formatTrDate(nextDay)}`,
      });

      settingsDocExistsRef.current = true;
      exchangeRatesDocExistsRef.current = true;
      settingsRatesDateRef.current = nextDay;
      autoFetchedDateRef.current = nextDay;
      setTcmbRatesTable(nextDayTable);
      setExchangeRates(nextDayRates);
      setRatesMeta({
        date: nextDay,
        bulletinDate: nextDayBulletin,
        source: nextDaySource,
        updatedAt: ratesUpdatedAtLabel,
      });
      updateBusinessDate(nextDay);
      setSelectedEodReportId(reportId);
      setIsEodModalOpen(false);
      setEodCompletedPopup({
        closedDate: closingDate,
        nextDate: nextDay,
        report: snapshot,
        newDayRates: nextDayRates,
        newDayTcmbTable: nextDayTable,
        newDayBulletinDate: nextDayBulletin,
        newDayRateSource: nextDaySource,
        syncLog: syncSuccessMsg,
        syncError: syncErrMsg,
      });
      setBannerMsg({
        type: "info",
        text: `${formatTrDate(closingDate)} gün sonu kapaması Firestore'a kaydedildi. Yeni aktif PMS günü: ${formatTrDate(
          nextDay
        )} · ${nextDaySource} kurları güncellendi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "End of Day gün kapama işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.WRITE, `end_of_day_logs/${reportId}`);
    } finally {
      setIsClosingDay(false);
    }
  };

  const handleRollbackEndOfDay = async () => {
    if (!currentUser || isRollingBackEod) return;
    if (eodReports.length === 0) {
      setErrorPopup({
        title: "GERİ ALINACAK GÜN YOK",
        message: "Sistemde geri alınabilecek daha önce kapatılmış bir End of Day (Günün Sonu) kaydı bulunmuyor.",
      });
      return;
    }

    const sortedReports = [...eodReports].sort((a, b) => b.businessDate.localeCompare(a.businessDate));
    const latestReport = sortedReports[0];
    if (!latestReport) return;

    const targetRollbackDate = latestReport.businessDate;
    const currentBusinessDate = systemToday;

    setIsRollingBackEod(true);
    try {
      const batch = writeBatch(db);

      // 1. En son EOD log raporunu sil (ve 16/17 Kas gibi daha sonraki raporları da temizle)
      eodReports.forEach((rep) => {
        if (rep.businessDate >= targetRollbackDate) {
          batch.delete(doc(db, "end_of_day_logs", rep.id));
        }
      });
      batch.delete(doc(db, "end_of_day_logs", latestReport.id));

      // 2. PMS ayarlarını bir önceki güne geri al
      const settingsDocId = "stayflow_active";
      const prevClosedReport = sortedReports[1];
      const newLastClosed = prevClosedReport ? prevClosedReport.businessDate : deleteField();

      const settingsRef = doc(db, "pms_settings", settingsDocId);
      batch.set(
        settingsRef,
        {
          id: settingsDocId,
          activeBusinessDate: targetRollbackDate,
          lastClosedDate: newLastClosed,
          rollback20261113Done: true,
          resetTo20261115Done: true,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      const exchangeRatesRef = doc(db, "pms_settings", "exchange_rates");
      batch.set(
        exchangeRatesRef,
        {
          id: "exchange_rates",
          activeBusinessDate: targetRollbackDate,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // 3. Rezervasyon durumlarını ve postedNights (kapatılan günün konaklaması) geri al
      for (const r of reservations) {
        const updates: any = {};
        let needsUpdate = false;

        if (r.postedNights && r.postedNights.some((d) => d >= targetRollbackDate)) {
          updates.postedNights = r.postedNights.filter((d) => d < targetRollbackDate);
          needsUpdate = true;
        }

        const matchingSnap = (latestReport.guestSnapshots || []).find((g) => g.resCode === r.resCode);
        if (matchingSnap && r.lifecycle === "PAST" && (matchingSnap.lifecycle === "CHECKED_OUT" || matchingSnap.lifecycle === "INHOUSE")) {
          updates.lifecycle = matchingSnap.lifecycle;
          needsUpdate = true;
        }

        if (needsUpdate) {
          updates.updatedAt = serverTimestamp();
          batch.update(doc(db, "reservations", r.id), updates);
        }
      }

      await batch.commit();

      updateBusinessDate(targetRollbackDate);
      settingsRatesDateRef.current = targetRollbackDate;
      setSelectedEodReportId(null);
      setIsEodModalOpen(false);
      setBannerMsg({
        type: "info",
        text: `Başarıyla ${formatTrDate(currentBusinessDate)} gününden ${formatTrDate(targetRollbackDate)} tarihine geri alındı (Rollback).`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "End of Day geri alma (rollback) işlemi başarısız oldu." });
      handleFirestoreError(err, OperationType.WRITE, `end_of_day_logs/${latestReport.id}`);
    } finally {
      setIsRollingBackEod(false);
    }
  };

  // ==========================================================================
  // İŞ KURALLARI (BUSINESS LOGIC)
  // ==========================================================================

  const inferRoomChangeReason = (
    fromRoomNumber: string,
    fromCategoryId: string,
    toCategoryId: string,
    toRoomNumber: string | null,
    explicitReason?: string
  ): string => {
    const trimmed = explicitReason?.trim();
    if (trimmed) return trimmed.slice(0, 500);
    const fromRoomObj = rooms.find((rm) => rm.roomNumber === fromRoomNumber);
    const teknikNote = (roomRequests[fromRoomNumber]?.teknik || "").trim();
    if (fromRoomObj?.physicalStatus === "OUT_OF_ORDER" || teknikNote) {
      return teknikNote
        ? `Teknik Arıza / Bakım: ${teknikNote}`.slice(0, 500)
        : "Teknik Arıza / Bakım (Out of Order)";
    }
    if (fromRoomObj?.physicalStatus === "CLOSED_TO_SALES") {
      return "Oda Satışa Kapalı (CTS)";
    }
    if (fromRoomObj?.isDirty) {
      return "Temizlik / Kirli Oda Nedeniyle Değişim";
    }
    if (!toRoomNumber) {
      return "Oda Ataması Kaldırıldı (Havuza Alındı)";
    }
    if (fromCategoryId && toCategoryId && fromCategoryId !== toCategoryId) {
      return `Oda Tipi Değişikliği (${getCategoryName(fromCategoryId)} → ${getCategoryName(toCategoryId)})`;
    }
    return "Operasyonel / Misafir Talebi ile Oda Değişikliği";
  };

  const appendRoomChangeDirtyStatusLog = (
    fromRoomNumber: string,
    toRoomNumber: string | null,
    wasAlreadyDirty: boolean,
    source: string
  ) => {
    setRoomStatusLogs((prev) => [
      {
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomNumber: fromRoomNumber,
        changeType: "CLEANLINESS",
        fromValue: wasAlreadyDirty ? "KİRLİ" : "TEMİZ",
        toValue: "KİRLİ",
        actionLabel: `Sebep: Oda Değişikliği (${fromRoomNumber} → ${toRoomNumber || "HAVUZ"})`,
        timestamp: formatNowTimestamp(systemToday),
        source,
      },
      ...prev,
    ]);
  };

  const validateRoomChangeTarget = (
    reservation: Pick<Reservation, "lifecycle" | "firstName" | "lastName" | "resCode">,
    fromRoomNumber: string | null | undefined,
    toRoomNumber: string | null | undefined
  ): { ok: boolean; title?: string; message?: string; details?: string[] } => {
    if (!toRoomNumber || fromRoomNumber === toRoomNumber) {
      return { ok: true };
    }
    const targetRm = rooms.find((rm) => rm.roomNumber === toRoomNumber);
    if (!targetRm) {
      return { ok: true };
    }
    if (targetRm.physicalStatus !== "AVAILABLE") {
      return {
        ok: false,
        title: "ODA DEĞİŞİKLİĞİ ENGELLENDİ — ODA SATIŞA KAPALI",
        message: `Oda ${toRoomNumber} şu anda "${
          targetRm.physicalStatus === "OUT_OF_ORDER" ? "OUT OF ORDER (OOO)" : "SATIŞA KAPALI (CTS)"
        }" durumunda olduğu için oda değişikliği yapılamaz.`,
        details: [
          `Hedef Oda: ${toRoomNumber}`,
          `Fiziksel Durum: ${targetRm.physicalStatus}`,
          `Misafir: ${reservation.firstName} ${reservation.lastName} (${reservation.resCode})`,
        ],
      };
    }
    const isRoomChangeOrInhouse =
      Boolean(fromRoomNumber) || reservation.lifecycle === "INHOUSE";
    if (isRoomChangeOrInhouse && targetRm.isDirty) {
      return {
        ok: false,
        title: "ODA DEĞİŞİKLİĞİ ENGELLENDİ — HEDEF ODA KİRLİ",
        message: `Oda ${toRoomNumber} şu anda KİRLİ (Housekeeping temizliği yapılmamış) durumdadır. Lütfen önce odanın temizlik durumunu güncelleyin veya temiz ve müsait bir oda seçin.`,
        details: [
          `Hedef Oda: ${toRoomNumber}`,
          `Temizlik Durumu: KİRLİ (Housekeeping)`,
          `Misafir: ${reservation.firstName} ${reservation.lastName} (${reservation.resCode})`,
        ],
      };
    }
    return { ok: true };
  };

  const appendRoomChangeToBatch = (
    batch: ReturnType<typeof writeBatch>,
    params: {
      reservation: Reservation;
      fromRoomNumber: string;
      toRoomNumber: string | null;
      fromCategoryId: string;
      toCategoryId: string;
      reason?: string;
      source: string;
    }
  ): { logged: boolean; markedDirty: boolean; wasDirty: boolean } => {
    if (!currentUser || !params.fromRoomNumber) {
      return { logged: false, markedDirty: false, wasDirty: false };
    }
    if (params.fromRoomNumber === (params.toRoomNumber || "")) {
      return { logged: false, markedDirty: false, wasDirty: false };
    }

    const logId = `RC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const resolvedReason = inferRoomChangeReason(
      params.fromRoomNumber,
      params.fromCategoryId,
      params.toCategoryId,
      params.toRoomNumber,
      params.reason
    );
    const roleLabel = USER_ROLES[currentUserRole].shortLabel;
    const nowTs = formatNowTimestamp(systemToday);

    batch.set(doc(db, "room_change_logs", logId), {
      id: logId,
      reservationId: params.reservation.id,
      resCode: params.reservation.resCode,
      guestName: `${params.reservation.firstName} ${params.reservation.lastName}`.slice(0, 160),
      fromRoomNumber: params.fromRoomNumber,
      toRoomNumber: params.toRoomNumber ? params.toRoomNumber : "HAVUZ",
      fromCategoryId: params.fromCategoryId,
      toCategoryId: params.toCategoryId,
      reason: resolvedReason,
      source: params.source.slice(0, 64),
      lifecycle: params.reservation.lifecycle,
      businessDate: systemToday,
      changedAt: nowTs.slice(0, 64),
      changedBy: roleLabel.slice(0, 120),
      createdAtMs: Date.now(),
      ownerId: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const fromRoomObj = rooms.find((rm) => rm.roomNumber === params.fromRoomNumber);
    const isGuestOccupied =
      params.reservation.lifecycle === "INHOUSE" ||
      Boolean(params.reservation.checkedInAt);

    if (isGuestOccupied && fromRoomObj) {
      batch.update(doc(db, "rooms", params.fromRoomNumber), {
        isDirty: true,
        hkInspected: false,
        updatedAt: serverTimestamp(),
      });
      return {
        logged: true,
        markedDirty: true,
        wasDirty: Boolean(fromRoomObj.isDirty),
      };
    }

    return {
      logged: true,
      markedDirty: false,
      wasDirty: Boolean(fromRoomObj?.isDirty),
    };
  };


  const handleUpdateRoomChangeReason = async (logId: string, nextReason: string) => {
    if (!currentUser) return;
    const trimmed = nextReason.trim().slice(0, 500);
    if (!trimmed) return;
    try {
      await updateDoc(doc(db, "room_change_logs", logId), {
        reason: trimmed,
        updatedAt: serverTimestamp(),
      });
      setBannerMsg({
        type: "info",
        text: "Oda değişikliği sebebi güncellendi.",
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `room_change_logs/${logId}`);
    }
  };

  const handleSaveReservation = async (
    saved: Reservation,
    isNew: boolean,
    roomChangeReason?: string
  ) => {
    if (!currentUser) return;

    const existingBeforeSave = !isNew
      ? reservations.find((r) => r.id === saved.id)
      : undefined;

    // 0. Kilitli oda koruması (Kilit açma yetkisi olmayan roller oda tipi, oda no ve misafir bilgisi değiştiremez)
    if (!activeRolePerms.canUnlockRooms) {
      const existingRes = !isNew ? reservations.find((r) => r.id === saved.id) : undefined;
      const origRoom = existingRes?.roomNumber
        ? rooms.find((rm) => rm.roomNumber === existingRes.roomNumber)
        : undefined;
      const targetRoom = saved.roomNumber
        ? rooms.find((rm) => rm.roomNumber === saved.roomNumber)
        : undefined;

      if (origRoom?.isLocked && existingRes) {
        const guestChanged =
          saved.firstName !== existingRes.firstName || saved.lastName !== existingRes.lastName;
        const categoryChanged = saved.categoryId !== existingRes.categoryId;
        const roomChanged = saved.roomNumber !== existingRes.roomNumber;

        if (guestChanged || categoryChanged || roomChanged) {
          setErrorPopup({
            title: "ODA KİLİTLİ — RESEPSİYON DÜZENLEMESİ ENGELLENDİ",
            message: `Oda ${origRoom.roomNumber} yetkili kullanıcı tarafından kilitlendiği için resepsiyon personeli tarafından oda tipi değişikliği, oda değişimi veya misafir bilgisi düzenlemesi yapılamaz.`,
            details: [
              `Kilitli Oda: ${origRoom.roomNumber}`,
              `Kilitleyen Yetkili: ${origRoom.lockedBy || "Otel Müdürü"}`,
              `Aktif Kullanıcı Rolü: ${USER_ROLES[currentUserRole].label}`,
            ],
          });
          return;
        }
      }

      if (targetRoom?.isLocked && saved.roomNumber !== existingRes?.roomNumber) {
        setErrorPopup({
          title: "ODA KİLİTLİ — ATAMA ENGELLENDİ",
          message: `Oda ${targetRoom.roomNumber} kilitli olduğu için resepsiyon personeli tarafından bu odaya rezervasyon ataması veya oda tipi düzenlemesi yapılamaz.`,
          details: [
            `Kilitli Oda: ${targetRoom.roomNumber}`,
            `Kilitleyen Yetkili: ${targetRoom.lockedBy || "Otel Müdürü"}`,
          ],
        });
        return;
      }
    }

    // 1. Giriş - Çıkış tarih tutarlılığı kontrolü
    const isDayUseSave = isDayUseAccommodation(saved.accommodationType);
    const invalidDateOrder = isDayUseSave
      ? saved.checkOut < saved.checkIn
      : saved.checkIn >= saved.checkOut;
    if (invalidDateOrder) {
      setErrorPopup({
        title: "GEÇERSİZ TARİH ARALIĞI",
        message: isDayUseSave
          ? "DAY USE konaklamada çıkış tarihi giriş tarihinden önce olamaz. Değişiklik kaydedilmedi."
          : "Çıkış tarihi giriş tarihinden en az 1 gün sonra olmalıdır. Değişiklik kaydedilmedi.",
        details: [
          `Giriş Tarihi: ${formatTrDate(saved.checkIn)}`,
          `Çıkış Tarihi: ${formatTrDate(saved.checkOut)}`,
        ],
      });
      return;
    }

    // 2. ODA BLOKAJ / ÇAKIŞMA KONTROLÜ (Tüm modüllerde aynı odaya mükerrer atama engellenir)
    if (saved.roomNumber) {
      const roomBlockConflict = reservations.find(
        (other) =>
          other.id !== saved.id &&
          (other.lifecycle === "INHOUSE") &&
          other.roomNumber === saved.roomNumber &&
          datesOverlapWithDayUse(saved.checkIn, saved.checkOut, other.checkIn, other.checkOut)
      );

      if (roomBlockConflict) {
        setErrorPopup({
          title: "BU ODA NUMARASI BAŞKA BİR REZERVASYON İÇİN BLOKE EDİLMİŞTİR",
          message: `Oda ${saved.roomNumber} seçtiğiniz tarih aralığında (${formatTrDate(saved.checkIn)} – ${formatTrDate(saved.checkOut)}) başka bir rezervasyon (${roomBlockConflict.firstName} ${roomBlockConflict.lastName}, ${roomBlockConflict.resCode}) için zaten atanmış / bloke edilmiştir.`,
          details: [
            `Bloke Edilen Oda: ${saved.roomNumber}`,
            `Çakışan Misafir: ${roomBlockConflict.firstName} ${roomBlockConflict.lastName} (${roomBlockConflict.resCode})`,
            `Tarih Aralığı: ${formatTrDate(roomBlockConflict.checkIn)} – ${formatTrDate(roomBlockConflict.checkOut)}`,
          ],
        });
        return;
      }

      const inhouseConflict = reservations.find(
        (other) =>
          other.id !== saved.id &&
          other.lifecycle === "INHOUSE" &&
          other.roomNumber === saved.roomNumber &&
          datesOverlapWithDayUse(saved.checkIn, saved.checkOut, other.checkIn, other.checkOut)
      );

      if (inhouseConflict) {
        setErrorPopup({
          title: "TARİH ÇAKIŞMASI — DEĞİŞİKLİK ENGELLENDİ",
          message: `Oda ${saved.roomNumber} için girilen tarihler (${formatTrDate(saved.checkIn)} – ${formatTrDate(saved.checkOut)}), INHOUSE modülündeki aktif konaklama tarihleri ile çakışıyor. Değişiklik yapılmasına izin verilmedi.`,
          details: [
            `Çakışan Oda: ${saved.roomNumber}`,
            `INHOUSE Misafir: ${inhouseConflict.firstName} ${inhouseConflict.lastName} (${inhouseConflict.resCode})`,
            `INHOUSE Tarihleri: ${formatTrDate(inhouseConflict.checkIn)} – ${formatTrDate(inhouseConflict.checkOut)}`,
          ],
        });
        return;
      }

      // INHOUSE kaydı düzenleniyorsa, mevcut CONFIRMED rezervasyonlarla tarih çakışmasını da engelle
      if (saved.lifecycle === "INHOUSE") {
        const resConflict = reservations.find(
          (other) =>
            other.id !== saved.id &&
            false &&
            other.roomNumber === saved.roomNumber &&
            saved.checkIn < other.checkOut &&
            other.checkIn < saved.checkOut
        );

        if (resConflict) {
          setErrorPopup({
            title: "TARİH ÇAKIŞMASI — DEĞİŞİKLİK ENGELLENDİ",
            message: `Oda ${saved.roomNumber} için güncellenen INHOUSE tarihleri (${formatTrDate(saved.checkIn)} – ${formatTrDate(saved.checkOut)}), RESERVATION modülündeki başka bir rezervasyon ile çakışıyor. Değişiklik kaydedilmedi.`,
            details: [
              `Çakışan Oda: ${saved.roomNumber}`,
              `Rezervasyon: ${resConflict.firstName} ${resConflict.lastName} (${resConflict.resCode})`,
              `Rezervasyon Tarihleri: ${formatTrDate(resConflict.checkIn)} – ${formatTrDate(resConflict.checkOut)}`,
            ],
          });
          return;
        }
      }
    }

    if (!isNew && existingBeforeSave) {
      const targetCheck = validateRoomChangeTarget(
        saved,
        existingBeforeSave.roomNumber,
        saved.roomNumber
      );
      if (!targetCheck.ok) {
        setErrorPopup({
          title: targetCheck.title || "ODA DEĞİŞİKLİĞİ ENGELLENDİ",
          message: targetCheck.message || "Hedef oda uygun değil.",
          details: targetCheck.details,
        });
        return;
      }
    }

    const syncedCategoryId = resolveRoomCategoryId(
      saved.roomNumber,
      rooms,
      saved.categoryId,
      categories
    );
    const syncedSaved: Reservation = {
      ...saved,
      categoryId: syncedCategoryId,
      lifecycle: isNew ? "CONFIRMED" : (saved.lifecycle || "CONFIRMED"),
    };

    const resPath = `reservations/${syncedSaved.id}`;
    try {
      let markedOldRoomDirty = false;
      const oldRoomNo = existingBeforeSave?.roomNumber || null;

      if (isNew) {
        await setDoc(
          doc(db, "reservations", syncedSaved.id),
          buildReservationCreatePayload(syncedSaved, currentUser.uid)
        );
      } else {
        const batch = writeBatch(db);
        batch.update(doc(db, "reservations", syncedSaved.id), {
          roomNumber: syncedSaved.roomNumber ?? null,
          firstName: syncedSaved.firstName,
          lastName: syncedSaved.lastName,
          phone: syncedSaved.phone ?? null,
          email: syncedSaved.email ?? null,
          checkIn: syncedSaved.checkIn,
          checkOut: syncedSaved.checkOut,
          nights: isDayUseAccommodation(syncedSaved.accommodationType)
            ? Math.max(0, Math.round(syncedSaved.nights))
            : Math.max(1, Math.round(syncedSaved.nights)),
          categoryId: syncedSaved.categoryId,
          accommodationType: normalizeAccommodationType(syncedSaved.accommodationType),
          dailyRatesEUR: syncedSaved.dailyRatesEUR ?? deleteField(),
          paymentStatus: syncedSaved.paymentStatus,
          paidAmount: Number(syncedSaved.paidAmount) || 0,
          totalAmount: Number(syncedSaved.totalAmount) || 0,
          notes: syncedSaved.notes || "",
          channelName: syncedSaved.channelName || "DIRECT",
          ratePlanId: syncedSaved.ratePlanId || null,
          promoCode: syncedSaved.promoCode || null,
          commissionPercent: syncedSaved.commissionPercent ?? 0,
          companyName: syncedSaved.companyName || null,
          companyTaxNo: syncedSaved.companyTaxNo || null,
          extraBed:
            typeof syncedSaved.extraBed === "number"
              ? syncedSaved.extraBed > 0
                ? syncedSaved.extraBed
                : deleteField()
              : syncedSaved.extraBed
                ? true
                : deleteField(),
          babyCot:
            typeof syncedSaved.babyCot === "number"
              ? syncedSaved.babyCot > 0
                ? syncedSaved.babyCot
                : deleteField()
              : syncedSaved.babyCot
                ? true
                : deleteField(),
          updatedAt: serverTimestamp(),
        });

        let rcResult = { logged: false, markedDirty: false, wasDirty: false };
        if (
          existingBeforeSave?.roomNumber &&
          existingBeforeSave.roomNumber !== (syncedSaved.roomNumber || null)
        ) {
          rcResult = appendRoomChangeToBatch(batch, {
            reservation: syncedSaved,
            fromRoomNumber: existingBeforeSave.roomNumber,
            toRoomNumber: syncedSaved.roomNumber,
            fromCategoryId: existingBeforeSave.categoryId,
            toCategoryId: syncedSaved.categoryId,
            reason: roomChangeReason,
            source: "Rezervasyon Kartı",
          });
        }

        await batch.commit();

        if (rcResult.markedDirty && existingBeforeSave?.roomNumber) {
          markedOldRoomDirty = true;
          appendRoomChangeDirtyStatusLog(
            existingBeforeSave.roomNumber,
            syncedSaved.roomNumber,
            rcResult.wasDirty,
            "Rezervasyon Kartı"
          );
        }

        await recordAuditLog({
          action: "RESERVATION_UPDATE",
          module: "RESERVATION",
          targetId: syncedSaved.resCode,
          details: `${syncedSaved.firstName} ${syncedSaved.lastName} · Oda ${syncedSaved.roomNumber || "Atanmadı"} (${syncedSaved.checkIn}→${syncedSaved.checkOut})${markedOldRoomDirty && oldRoomNo ? ` · Oda ${oldRoomNo} KİRLİ işaretlendi` : ""}`,
        });
      }
      setResModal({ isOpen: false, mode: "CREATE", target: null });
      setBannerMsg({
        type: "info",
        text: isNew
          ? `${saved.resCode} (${saved.firstName} ${saved.lastName}) rezervasyonu Firestore'a kaydedildi.`
          : markedOldRoomDirty && oldRoomNo
            ? `${saved.resCode} güncellendi (${oldRoomNo} → ${syncedSaved.roomNumber || "Havuz"}). Boşaltılan Oda ${oldRoomNo} otomatik KİRLİ işaretlendi.`
            : `${saved.resCode} rezervasyon kaydı Firestore'da güncellendi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Rezervasyon Firestore'a kaydedilemedi." });
      handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, resPath);
    }
  };

  // REZERVASYON KARTI -> AKTİF REZERVASYONU İPTAL ET (İPTAL NEDENİ İLE)
  const handleCancelReservation = async (
    res: Reservation,
    cancellationReason: string
  ) => {
    if (!currentUser) return;
    const trimmedReason = cancellationReason.trim().slice(0, 500);
    if (!trimmedReason) return;
    if ( res.lifecycle !== "INHOUSE") return;

    const roleCfg = USER_ROLES[currentUserRole];
    const nowTs = formatNowTimestamp(systemToday);
    const resPath = `reservations/${res.id}`;

    try {
      await updateDoc(doc(db, "reservations", res.id), {
        lifecycle: "CANCELLED",
        cancellationReason: trimmedReason,
        cancelledAt: nowTs.slice(0, 64),
        cancelledBy: roleCfg.shortLabel.slice(0, 64),
        updatedAt: serverTimestamp(),
      });

      setResModal({ isOpen: false, mode: "CREATE", target: null });
      setBannerMsg({
        type: "info",
        text: `${res.resCode} (${res.firstName} ${res.lastName}) rezervasyonu iptal edildi. Neden: "${trimmedReason}"`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Rezervasyon iptal işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  // ARRIVALS / RESERVATION -> CHECK IN
  const handleCheckIn = async (res: Reservation) => {
    if (!res.roomNumber) {
      setErrorPopup({
        title: "ODA ATANMAMIŞ — CHECK-IN YAPILAMAZ",
        message: `${res.firstName} ${res.lastName} (${res.resCode}) için henüz oda numarası atanmamış. Rezervasyon kartından oda seçip kaydedin.`,
      });
      setResModal({ isOpen: true, mode: "EDIT", target: res });
      return;
    }

    const roomObj = rooms.find((rm) => rm.roomNumber === res.roomNumber);
    if (!roomObj) {
      setErrorPopup({
        title: "GEÇERSİZ ODA NUMARASI",
        message: `${res.roomNumber} numaralı oda otel tanımlı odalar (4101–4405) arasında bulunamadı.`,
      });
      return;
    }

    // INHOUSE modülünde halen aktif olan bir oda için CHECK-IN engelle (POP-UP HATA)
    const occupiedByOther = reservations.find(
      (other) =>
        other.id !== res.id &&
        other.lifecycle === "INHOUSE" &&
        other.roomNumber === res.roomNumber
    );
    if (occupiedByOther) {
      setErrorPopup({
        title: "CHECK-IN ENGELLENDİ — ODA INHOUSE MODÜLÜNDE AKTİF",
        message: `Oda ${res.roomNumber} şu anda INHOUSE modülünde halen aktif konaklama durumunda olduğu için Check-In işlemine izin verilmiyor.`,
        details: [
          `Oda No: ${res.roomNumber}`,
          `Aktif INHOUSE Misafir: ${occupiedByOther.firstName} ${occupiedByOther.lastName} (${occupiedByOther.resCode})`,
          `Konaklama Tarihleri: ${formatTrDate(occupiedByOther.checkIn)} – ${formatTrDate(occupiedByOther.checkOut)}`,
        ],
      });
      return;
    }

    if (roomObj.isDirty) {
      setErrorPopup({
        title: "CHECK-IN ENGELLENDİ — ODA KİRLİ",
        message: `Oda ${res.roomNumber} şu anda KİRLİ durumdadır. Oda temizlenmeden Check-In yapılamaz!`,
        details: [
          `Oda No: ${res.roomNumber}`,
          `Misafir: ${res.firstName} ${res.lastName} (${res.resCode})`,
          `Temizlik Durumu: Kirli (Housekeeping)`,
        ],
      });
      return;
    }

    if (roomObj.physicalStatus !== "AVAILABLE") {
      setErrorPopup({
        title: "CHECK-IN ENGELLENDİ — ODA SATIŞA KAPALI",
        message: `Oda ${res.roomNumber} şu anda "${
          roomObj.physicalStatus === "OUT_OF_ORDER" ? "OUT OF ORDER" : "CLOSED TO SALES"
        }" durumunda olduğu için Check-In yapılamaz.`,
      });
      return;
    }

    if (res.checkIn !== systemToday) {
      setErrorPopup({
        title: "CHECK-IN ENGELLENDİ — GİRİŞ TARİHİ BUGÜN DEĞİL",
        message: `Bu rezervasyonun giriş tarihi (${formatTrDate(res.checkIn)}) bugünün iş tarihi (${formatTrDate(systemToday)}) olmadığı için Check-In yapılamaz. Check-In yalnızca giriş günü bugün olan rezervasyonlar için yapılabilir.`,
      });
      return;
    }

    const guestNorm = `${res.firstName} ${res.lastName}`.trim().toLocaleLowerCase("tr-TR");
    const crmMatch = guestProfiles.find((p) => p.fullNameNormalized === guestNorm);
    if (crmMatch?.vipTier === "BLACKLIST" && !activeRolePerms.canOverrideBlacklist) {
      setErrorPopup({
        title: "KARA LİSTE UYARISI — CHECK-IN ENGELLENDİ",
        message: `${res.firstName} ${res.lastName} Misafir CRM kayıtlarında KARA LİSTE (BLACKLIST) statüsündedir. Check-In için yetkili yönetici onayı gerekir.`,
        details: [
          `Sebep: ${crmMatch.blacklistReason || "Belirtilmedi"}`,
          `Aktif Rol: ${USER_ROLES[currentUserRole].label}`,
        ],
      });
      return;
    }

    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const resPath = `reservations/${res.id}`;
    const activeMapForCheckIn = computeActiveRatesMap(tcmbRatesTable, activeRateType);
    const rateBasisLabel = activeRateType === "FOREX_BUYING" ? "Alış" : "Satış";
    const sourceTag = `${ratesMeta.source === "MANUEL" ? "MANUEL" : "TCMB"} (${rateBasisLabel})`.slice(
      0,
      32
    );
    const lockedRates: LockedExchangeRates = {
      TRY: 1,
      EUR: Math.min(10000, Math.max(0.0001, Number(activeMapForCheckIn.EUR.toFixed(4)))),
      USD: Math.min(10000, Math.max(0.0001, Number(activeMapForCheckIn.USD.toFixed(4)))),
      GBP: Math.min(10000, Math.max(0.0001, Number(activeMapForCheckIn.GBP.toFixed(4)))),
      lockedDate: systemToday,
      bulletinDate: (ratesMeta.bulletinDate || formatTrDate(systemToday)).slice(0, 64),
      source: sourceTag,
    };

    try {
      await updateDoc(doc(db, "reservations", res.id), {
        lifecycle: "INHOUSE",
        checkedInAt: nowTime,
        checkedInBusinessDate: systemToday,
        checkInRates: lockedRates,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: "CHECK_IN",
        module: "ARRIVALS",
        targetId: res.resCode,
        details: `Oda ${res.roomNumber} · ${res.firstName} ${res.lastName}${crmMatch ? ` [${crmMatch.vipTier}]` : ""}`,
      });
      dispatchWhatsAppNotification({
        group: "HK_GRUBU",
        roomNumber: res.roomNumber || "?",
        title: "GİRİŞİ YAPILDI",
        message: "Misafir odaya giriş yaptı.",
        resCode: res.resCode,
        guestName: `${res.firstName} ${res.lastName}`,
      });
      const vipPrefix =
        crmMatch && crmMatch.vipTier !== "STANDARD"
          ? `[${crmMatch.vipTier}] `
          : "";
      setBannerMsg({
        type: "info",
        text: `${vipPrefix}Oda ${res.roomNumber} — ${res.firstName} ${res.lastName} Check-In tamamlandı (${nowTime}). Giriş kuru sabitlendi: EUR ${lockedRates.EUR.toFixed(
          4
        )} · USD ${lockedRates.USD.toFixed(4)} TL.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Check-In işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const handleUndoCheckIn = async (res: Reservation) => {
    const canCancelCheckInToday =
      res.lifecycle === "INHOUSE" &&
      (res.checkedInBusinessDate || res.checkIn) === systemToday;
    if (!canCancelCheckInToday) {
      setErrorPopup({
        title: "CHECK-IN İPTAL ENGELLENDİ — FARKLI İŞ GÜNÜ",
        message:
          "Check-In iptali yalnızca check-in işleminin yapıldığı aktif iş günü içinde yapılabilir.",
      });
      return;
    }
    const resPath = `reservations/${res.id}`;
    try {
      await updateDoc(doc(db, "reservations", res.id), {
        lifecycle: "CONFIRMED",
        checkedInAt: deleteField(),
        checkedInBusinessDate: deleteField(),
        checkInRates: deleteField(),
        updatedAt: serverTimestamp(),
      });
      setBannerMsg({
        type: "info",
        text: `${res.resCode} (${res.firstName} ${res.lastName}) Check-In geri alındı, statü CONFIRMED yapıldı.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Check-In geri alma işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const handleBulkCheckOut = async () => {
    if (selectedDueOutIds.size === 0 || isSubmittingBulkCheckOut) return;

    const selectedInhouse = filteredTableRows.filter(
      (r) =>
        selectedDueOutIds.has(r.id) &&
        r.lifecycle === "INHOUSE" &&
        Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
    );

    const blockedRows = selectedInhouse.filter((r) => isSameDayCheckOutBlocked(r, systemToday));
    const targetRows = selectedInhouse.filter((r) => !isSameDayCheckOutBlocked(r, systemToday));

    if (blockedRows.length > 0 && targetRows.length === 0) {
      setErrorPopup({
        title: "AYNI GÜN CHECK-OUT ENGELLENDİ",
        message: SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
        details: blockedRows.map(
          (r) => `Oda ${r.roomNumber || "—"} · ${r.firstName} ${r.lastName} (${getAccommodationTypeLabel(r.accommodationType)})`
        ),
      });
      return;
    }

    if (targetRows.length === 0) {
      setBannerMsg({
        type: "error",
        text: "Toplu Check-Out için bakiyesi 0 olan seçili oda bulunamadı.",
      });
      return;
    }

    if (blockedRows.length > 0) {
      setErrorPopup({
        title: "BAZI ODALAR AYNI GÜN CHECK-OUT DIŞI BIRAKILDI",
        message: SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
        details: blockedRows.map(
          (r) => `Oda ${r.roomNumber || "—"} · ${r.firstName} ${r.lastName} (${getAccommodationTypeLabel(r.accommodationType)})`
        ),
      });
    }

    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    setIsSubmittingBulkCheckOut(true);

    try {
      const batch = writeBatch(db);
      for (const res of targetRows) {
        batch.update(doc(db, "reservations", res.id), {
          paymentStatus: "ODENDI",
          lifecycle: "CHECKED_OUT",
          checkedOutAt: nowTime,
          checkedOutBusinessDate: systemToday,
          updatedAt: serverTimestamp(),
        });
        if (res.roomNumber) {
          batch.update(doc(db, "rooms", res.roomNumber), {
            isDirty: true,
            hkInspected: false,
            checkoutAlertPending: false,
            lastCheckedOutAt: nowTime,
            lastCheckedOutGuest: `${res.firstName} ${res.lastName}`.trim().slice(0, 120),
            updatedAt: serverTimestamp(),
          });
          appendArchiveRoomRequestToBatch(batch, res, nowTime);
        }
      }

      await batch.commit();

      for (const res of targetRows) {
        const snap = await getDoc(doc(db, "reservations", res.id));
        if (!snap.exists() || snap.data().lifecycle !== "CHECKED_OUT") {
          throw new Error(`Lifecycle transition for ${res.resCode} could not be verified.`);
        }
        if (res.roomNumber) {
          sendCheckoutWhatsAppNotification(res.roomNumber);
        }
      }

      setSelectedDueOutIds(new Set());
      setDueOutPaymentInputs((prev) => {
        const copy = { ...prev };
        for (const r of targetRows) {
          delete copy[r.id];
        }
        return copy;
      });

      setActiveModule("DUE_OUTS");
      setBannerMsg({
        type: "info",
        text: `${targetRows.length} oda için Toplu Check-Out başarıyla tamamlandı (${nowTime}). Odalar kirli olarak işaretlendi ve DUE OUTS modülüne yansıtıldı.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Toplu Check-Out işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.WRITE, "reservations/bulk_checkout");
    } finally {
      setIsSubmittingBulkCheckOut(false);
    }
  };

  // DUE OUTS -> ÖDEME AL NOTU İLE EŞLEŞEN CHECK OUT AKSİYONU (ATOMİK BATCH YAZIM)
  const handleCheckOut = async (res: Reservation, collectedNow: number = 0) => {
    if (isSameDayCheckOutBlocked(res, systemToday)) {
      setErrorPopup({
        title: "AYNI GÜN CHECK-OUT ENGELLENDİ",
        message: SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
        details: [
          `Oda ${res.roomNumber || "—"} · ${res.firstName} ${res.lastName}`,
          `Konaklama Tipi: ${getAccommodationTypeLabel(res.accommodationType)}`,
        ],
      });
      return;
    }

    const remainingBalance = Math.max(0, res.totalAmount - res.paidAmount);
    const updatedPaidAmount = res.paidAmount + collectedNow;

    // Toplam ödeme ile örtüşme kontrolü
    if (remainingBalance > 0 && updatedPaidAmount < res.totalAmount) {
      setBannerMsg({
        type: "error",
        text: `Oda ${res.roomNumber} için kalan ödeme (${remainingBalance.toLocaleString("tr-TR")} TL) tam olarak tahsil edilmeden Check-Out yapılamaz!`,
      });
      return;
    }

    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    const resPath = `reservations/${res.id}`;
    const targetRoom = res.roomNumber
      ? rooms.find((rm) => rm.roomNumber === res.roomNumber)
      : undefined;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", res.id), {
        paidAmount: updatedPaidAmount,
        paymentStatus: "ODENDI",
        lifecycle: "CHECKED_OUT",
        checkedOutAt: nowTime,
        checkedOutBusinessDate: systemToday,
        updatedAt: serverTimestamp(),
      });

      if (res.roomNumber && targetRoom) {
        batch.update(doc(db, "rooms", res.roomNumber), {
          isDirty: true,
          hkInspected: false,
          checkoutAlertPending: false,
          lastCheckedOutAt: nowTime,
          lastCheckedOutGuest: `${res.firstName} ${res.lastName}`.trim().slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }
      if (res.roomNumber) {
        appendArchiveRoomRequestToBatch(batch, res, nowTime);
      }

      await batch.commit();

      // Firestore batch commit sonrası lifecycle geçişinin CHECKED_OUT olduğunu doğrula
      const updatedSnap = await getDoc(doc(db, "reservations", res.id));
      if (!updatedSnap.exists() || updatedSnap.data().lifecycle !== "CHECKED_OUT") {
        throw new Error("Lifecycle transition to CHECKED_OUT could not be verified in Firestore.");
      }

      if (res.roomNumber) {
        sendCheckoutWhatsAppNotification(res.roomNumber);
      }

      // Ödeme giriş kutusunu temizle
      setDueOutPaymentInputs((prev) => {
        const copy = { ...prev };
        delete copy[res.id];
        return copy;
      });

      if (res.roomNumber && targetRoom && !targetRoom.isDirty) {
        setRoomStatusLogs((prev) => [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            roomNumber: res.roomNumber!,
            changeType: "CLEANLINESS",
            fromValue: "TEMİZ",
            toValue: "KİRLİ",
            actionLabel: `Check-Out sonrası oda kirli işaretlendi (${res.firstName} ${res.lastName})`,
            timestamp: formatNowTimestamp(systemToday),
            source: "Due Outs Check-Out",
          },
          ...prev,
        ]);
      }

      if (rackModalRoomNumber && res.roomNumber === rackModalRoomNumber) {
        setRackModalRoomNumber(null);
        setInitialOperationSnapshot(null);
        setRackOperationDraft(null);
      }
      setActiveModule("DUE_OUTS");
      setBannerMsg({
        type: "info",
        text: `Oda ${res.roomNumber} — ${res.firstName} ${res.lastName} Check-Out Firestore'a yazıldı (${nowTime}). Oda kirli olarak işaretlendi ve DUE OUTS modülüne yönlendirildi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Check-Out işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.WRITE, resPath);
    }
  };

  // ERKEN ÇIKIŞ ÖNİZLEME HESABI:
  // Yapılan ödeme (paidAmount) sabit kalır; günlük ADR değişmez; kalmadığı her gece FOLYO POST kalemi olarak işlenir.
  const computeEarlyCheckOutPreview = (res: Reservation) => {
    const originalTotalNights =
      res.nights > 0 ? res.nights : calculateNights(res.checkIn, res.checkOut);
    const startMs = parseISOLocal(res.checkIn).getTime();
    const todayMs = parseISOLocal(systemToday).getTime();
    const rawDiffDays = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24));
    const rawStayedNights = Math.max(0, rawDiffDays);
    const effectiveStayedNights = Math.min(
      originalTotalNights,
      Math.max(1, rawStayedNights)
    );
    const unusedNights = Math.max(0, originalTotalNights - effectiveStayedNights);

    const existingExtraSum = (res.extraCharges || [])
      .filter((c) => !c.isPayment && !c.voided && c.amount > 0)
      .reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
    const originalAccommodationTotal = Math.max(
      0,
      (Number(res.totalAmount) || 0) - existingExtraSum
    );
    const nightlyRate =
      originalTotalNights > 0
        ? Math.round(originalAccommodationTotal / originalTotalNights)
        : 0;
    const usedAccommodationTotal =
      originalTotalNights > 0
        ? Math.round(
            (originalAccommodationTotal * effectiveStayedNights) / originalTotalNights
          )
        : 0;
    const unusedAccommodationTotal = Math.max(
      0,
      originalAccommodationTotal - usedAccommodationTotal
    );

    const roleCfg = USER_ROLES[currentUserRole];
    const postedAt = formatNowTimestamp(systemToday);
    const unusedEntries: FolioPostEntry[] = [];
    if (unusedNights > 0 && unusedAccommodationTotal > 0) {
      let allocated = 0;
      for (let i = 0; i < unusedNights; i++) {
        const nightDate = addDaysISO(res.checkIn, effectiveStayedNights + i);
        const remainingToAllocate = Math.max(0, unusedAccommodationTotal - allocated);
        const amount =
          i === unusedNights - 1
            ? remainingToAllocate
            : Math.min(remainingToAllocate, Math.max(1, nightlyRate));
        if (amount > 0) {
          allocated += amount;
          unusedEntries.push({
            id: `EARLY-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            serviceNote: `ERKEN ÇIKIŞ ODA BEDELİ (${formatTrDate(nightDate)})`.slice(0, 120),
            amount,
            postedAt,
            postedBy: roleCfg.shortLabel.slice(0, 64),
          });
        }
      }
    }

    const unusedPostedSum = unusedEntries.reduce((s, e) => s + e.amount, 0);
    const totalAfterPost = usedAccommodationTotal + existingExtraSum + unusedPostedSum;
    const paidAmountFixed = Number(res.paidAmount) || 0;
    const balanceAfterPost = Math.max(0, totalAfterPost - paidAmountFixed);

    return {
      originalTotalNights,
      rawStayedNights,
      effectiveStayedNights,
      unusedNights,
      nightlyRate,
      existingExtraSum,
      usedAccommodationTotal,
      unusedAccommodationTotal: unusedPostedSum,
      unusedEntries,
      totalAfterPost,
      paidAmountFixed,
      balanceAfterPost,
    };
  };

  const openEarlyCheckOutModal = (res: Reservation) => {
    setEarlyCheckOutTarget(res);
    setEarlyCheckOutCollectionInput("");
  };

  // ERKEN ÇIKIŞ AŞAMA 1 (Action 8A): Ödemeyi (paidAmount) HİÇ DEĞİŞTİRMEDEN kalmadığı geceleri POST eder ve çıkışı bugüne çeker.
  const handlePostUnusedNightsOnly = async (res: Reservation) => {
    if (isSubmittingEarlyCheckOut) return;
    if (res.lifecycle !== "INHOUSE" || res.checkOut <= systemToday) return;
    if (isSameDayCheckOutBlocked(res, systemToday)) {
      setErrorPopup({
        title: "AYNI GÜN CHECK-OUT ENGELLENDİ",
        message: SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
      });
      return;
    }

    const preview = computeEarlyCheckOutPreview(res);
    const nextCharges = [...(res.extraCharges || []), ...preview.unusedEntries];
    if (nextCharges.length > 400) {
      setErrorPopup({
        title: "FOLYO LİMİTİ AŞILDI",
        message: "Bir rezervasyon folyosuna en fazla 400 POST kalemi eklenebilir.",
      });
      return;
    }

    const nextPaymentStatus: PaymentStatus =
      preview.paidAmountFixed >= preview.totalAfterPost && preview.totalAfterPost > 0
        ? "ODENDI"
        : preview.paidAmountFixed > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";

    setIsSubmittingEarlyCheckOut(true);
    const resPath = `reservations/${res.id}`;
    try {
      await updateDoc(doc(db, "reservations", res.id), {
        checkOut: systemToday,
        nights: preview.effectiveStayedNights,
        extraCharges: nextCharges,
        totalAmount: preview.totalAfterPost,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      setEarlyCheckOutTarget(null);
      setEarlyCheckOutCollectionInput("");
      setBannerMsg({
        type: "info",
        text: `Oda ${res.roomNumber} erken çıkış işlemi için kalmadığı ${preview.unusedNights} gecenin bedeli (+${preview.unusedAccommodationTotal.toLocaleString("tr-TR")} TL) POST edildi. Yapılan ödeme (${preview.paidAmountFixed.toLocaleString("tr-TR")} TL) sabit kaldı; kalan BALANCE: ${preview.balanceAfterPost.toLocaleString("tr-TR")} TL.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Erken çıkış geceleme POST işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    } finally {
      setIsSubmittingEarlyCheckOut(false);
    }
  };

  // ERKEN ÇIKIŞ AŞAMA 2 (Action 8B): Kalmadığı geceler POST edilir ve yalnızca BALANCE === 0 olduğunda Check-Out tamamlanır.
  const handleConfirmEarlyCheckOut = async (
    res: Reservation,
    extraCollectedRaw: number = 0
  ) => {
    if (isSubmittingEarlyCheckOut) return;
    if (res.lifecycle !== "INHOUSE") return;
    if (isSameDayCheckOutBlocked(res, systemToday)) {
      setErrorPopup({
        title: "AYNI GÜN CHECK-OUT ENGELLENDİ",
        message: SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
      });
      return;
    }

    const preview = computeEarlyCheckOutPreview(res);
    const extraCollected = Math.max(0, Number(extraCollectedRaw) || 0);
    const finalPaidAmount = Number((preview.paidAmountFixed + extraCollected).toFixed(2));
    const finalBalance = Math.max(0, preview.totalAfterPost - finalPaidAmount);

    if (finalBalance > 0) {
      setBannerMsg({
        type: "error",
        text: `Oda ${res.roomNumber} için BALANCE (${finalBalance.toLocaleString("tr-TR")} TL) sıfır olmadan Check-Out yapılamaz!`,
      });
      return;
    }

    const nextCharges = [...(res.extraCharges || []), ...preview.unusedEntries];
    if (nextCharges.length > 400) {
      setErrorPopup({
        title: "FOLYO LİMİTİ AŞILDI",
        message: "Bir rezervasyon folyosuna en fazla 400 POST kalemi eklenebilir.",
      });
      return;
    }

    const nowTime = new Date().toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const resPath = `reservations/${res.id}`;
    const targetRoom = res.roomNumber
      ? rooms.find((rm) => rm.roomNumber === res.roomNumber)
      : undefined;

    setIsSubmittingEarlyCheckOut(true);
    try {
      const batch = writeBatch(db);
      const updatePayload: Record<string, unknown> = {
        checkOut: systemToday,
        nights: preview.effectiveStayedNights,
        extraCharges: nextCharges,
        totalAmount: preview.totalAfterPost,
        paymentStatus: "ODENDI",
        lifecycle: "CHECKED_OUT",
        checkedOutAt: nowTime,
        checkedOutBusinessDate: systemToday,
        updatedAt: serverTimestamp(),
      };
      if (extraCollected > 0) {
        updatePayload.paidAmount = finalPaidAmount;
      }

      batch.update(doc(db, "reservations", res.id), updatePayload);

      if (res.roomNumber && targetRoom) {
        batch.update(doc(db, "rooms", res.roomNumber), {
          isDirty: true,
          hkInspected: false,
          checkoutAlertPending: false,
          lastCheckedOutAt: nowTime,
          lastCheckedOutGuest: `${res.firstName} ${res.lastName}`.trim().slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }
      if (res.roomNumber) {
        appendArchiveRoomRequestToBatch(batch, res, nowTime);
      }

      await batch.commit();

      if (res.roomNumber) {
        sendCheckoutWhatsAppNotification(res.roomNumber);
      }

      if (res.roomNumber && targetRoom && !targetRoom.isDirty) {
        setRoomStatusLogs((prev) => [
          {
            id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            roomNumber: res.roomNumber!,
            changeType: "CLEANLINESS",
            fromValue: "TEMİZ",
            toValue: "KİRLİ",
            actionLabel: `Erken Check-Out sonrası oda kirli işaretlendi (${res.firstName} ${res.lastName})`,
            timestamp: formatNowTimestamp(systemToday),
            source: "Erken Çıkış Check-Out",
          },
          ...prev,
        ]);
      }

      setEarlyCheckOutTarget(null);
      setEarlyCheckOutCollectionInput("");
      if (rackModalRoomNumber && res.roomNumber === rackModalRoomNumber) {
        setRackModalRoomNumber(null);
        setInitialOperationSnapshot(null);
        setRackOperationDraft(null);
      }
      setActiveModule("DUE_OUTS");
      setBannerMsg({
        type: "info",
        text: `Oda ${res.roomNumber} (${res.firstName} ${res.lastName}) Erken Check-Out tamamlandı (${nowTime}). ${
          preview.unusedNights > 0
            ? `Kalmadığı ${preview.unusedNights} gece POST edildi, `
            : ""
        }günlük ADR (${preview.nightlyRate.toLocaleString("tr-TR")} TL) korundu ve BALANCE: 0 TL ile çıkış verildi.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Erken Check-Out işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.WRITE, resPath);
    } finally {
      setIsSubmittingEarlyCheckOut(false);
    }
  };

  const handleUndoCheckOut = async (res: Reservation) => {
    const canReinstateToday =
      res.lifecycle === "CHECKED_OUT" &&
      (res.checkedOutBusinessDate || res.checkOut) === systemToday;
    if (!canReinstateToday) {
      setErrorPopup({
        title: "REINSTATE ENGELLENDİ",
        message: "Sadece check-out işleminin yapıldığı iş günü içinde REINSTATE edilebilir.",
      });
      return;
    }
    if (res.roomNumber) {
      const occupiedByOther = reservations.find(
        (other) =>
          other.id !== res.id &&
          other.lifecycle === "INHOUSE" &&
          other.roomNumber === res.roomNumber
      );
      if (occupiedByOther) {
        setErrorPopup({
          title: "REINSTATE ENGELLENDİ — ODA DOLU",
          message: `Oda ${res.roomNumber} şu anda başka bir misafire (${occupiedByOther.firstName} ${occupiedByOther.lastName} · ${occupiedByOther.resCode}) verilmiş durumda olduğu için REINSTATE yapılamaz.`,
        });
        return;
      }
      const rmObj = rooms.find((rm) => rm.roomNumber === res.roomNumber);
      if (rmObj?.physicalStatus === "OUT_OF_ORDER") {
        setErrorPopup({
          title: "REINSTATE ENGELLENDİ — OUT OF ORDER",
          message: `Oda ${res.roomNumber} şu anda OUT OF ORDER (OOO) durumunda olduğu için REINSTATE yapılamaz.`,
        });
        return;
      }
    }

    const resPath = `reservations/${res.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", res.id), {
        lifecycle: "INHOUSE",
        checkedOutAt: deleteField(),
        checkedOutBusinessDate: deleteField(),
        updatedAt: serverTimestamp(),
      });
      if (res.roomNumber && rooms.some((rm) => rm.roomNumber === res.roomNumber)) {
        batch.update(doc(db, "rooms", res.roomNumber), {
          checkoutAlertPending: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setBannerMsg({
        type: "info",
        text: `${res.resCode} (${res.firstName} ${res.lastName}) Check-Out geri alındı (REINSTATE) ve INHOUSE durumuna döndürüldü.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Check-Out geri alma işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  // INHOUSE / RACK -> ODA FİZİKSEL DURUMU DEĞİŞTİRME (OUT OF ORDER / CLOSED TO SALES / AVAILABLE - SOLVED)
  const handleSetRoomPhysicalStatus = async (
    roomNumber: string,
    newStatus: RoomPhysicalStatus,
    source: string = "Oda Operasyon Kartı",
    reason?: string
  ) => {
    const currentRoom = rooms.find((rm) => rm.roomNumber === roomNumber);
    if (!currentRoom || currentRoom.physicalStatus === newStatus) return;

    const prevStatus = currentRoom.physicalStatus;
    const cleanReason = (reason || "").trim().slice(0, 500);
    const roomPath = `rooms/${roomNumber}`;
    try {
      await updateDoc(doc(db, "rooms", roomNumber), {
        physicalStatus: newStatus,
        physicalStatusReason: newStatus === "AVAILABLE" ? "" : cleanReason,
        updatedAt: serverTimestamp(),
      });

      const reasonSuffix = cleanReason ? ` · Sebep: ${cleanReason}` : "";

      setRoomStatusLogs((prev) => [
        {
          id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber,
          changeType: "PHYSICAL_STATUS",
          fromValue: prevStatus,
          toValue: newStatus,
          reason: cleanReason || undefined,
          actionLabel:
            newStatus === "AVAILABLE" && prevStatus !== "AVAILABLE"
              ? `Oda satışa açıldı (AVAILABLE)${reasonSuffix}`
              : newStatus === "OUT_OF_ORDER"
                ? `Oda OUT OF ORDER (OOO) statüsüne alındı${reasonSuffix}`
                : `Fiziksel durum ${prevStatus} → ${newStatus} olarak değiştirildi${reasonSuffix}`,
          timestamp: formatNowTimestamp(systemToday),
          source,
        },
        ...prev,
      ]);

      setBannerMsg({
        type: "info",
        text:
          newStatus === "AVAILABLE" && prevStatus !== "AVAILABLE"
            ? `Oda ${roomNumber} satışa açıldı (AVAILABLE)${cleanReason ? ` — Sebep: ${cleanReason}` : ""}.`
            : newStatus === "OUT_OF_ORDER"
              ? `Oda ${roomNumber} OUT OF ORDER (OOO) statüsüne alındı${cleanReason ? ` — Sebep: ${cleanReason}` : ""}.`
              : `Oda ${roomNumber} durumu ${newStatus} olarak Firestore'a yazıldı.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Oda fiziksel durumu Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  };

  const openRoomPhysicalStatusModal = (
    roomNumber: string,
    targetStatus: RoomPhysicalStatus,
    source: string
  ) => {
    const rm =
      rackModalRoomNumber === roomNumber && rackOperationDraft?.roomNumber === roomNumber
        ? rackOperationDraft.room
        : rooms.find((r) => r.roomNumber === roomNumber);
    if (!rm || rm.physicalStatus === targetStatus) return;
    setPhysicalStatusReasonDraft("");
    setPhysicalStatusReasonError(null);
    setPhysicalStatusReasonModal({ roomNumber, targetStatus, source });
  };

  const handleConfirmPhysicalStatusReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!physicalStatusReasonModal || isSubmittingPhysicalStatus) return;
    const trimmed = physicalStatusReasonDraft.trim();
    if (!trimmed) {
      setPhysicalStatusReasonError("Lütfen devam etmek için sebep yazın.");
      return;
    }

    if (
      rackModalRoomNumber === physicalStatusReasonModal.roomNumber &&
      rackOperationDraft?.roomNumber === physicalStatusReasonModal.roomNumber
    ) {
      const targetStatus = physicalStatusReasonModal.targetStatus;
      const cleanReason = trimmed.slice(0, 500);
      const reasonSuffix = cleanReason ? ` · Sebep: ${cleanReason}` : "";
      const prevStatus = rackOperationDraft.room.physicalStatus;
      if (prevStatus !== targetStatus) {
        const logEntry: RoomStatusLogEntry = {
          id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber: rackOperationDraft.roomNumber,
          changeType: "PHYSICAL_STATUS",
          fromValue: prevStatus,
          toValue: targetStatus,
          reason: cleanReason || undefined,
          actionLabel:
            targetStatus === "AVAILABLE" && prevStatus !== "AVAILABLE"
              ? `Oda satışa açıldı (AVAILABLE)${reasonSuffix}`
              : targetStatus === "OUT_OF_ORDER"
                ? `Oda OUT OF ORDER (OOO) statüsüne alındı${reasonSuffix}`
                : `Fiziksel durum ${prevStatus} → ${targetStatus} olarak değiştirildi${reasonSuffix}`,
          timestamp: formatNowTimestamp(systemToday),
          source: physicalStatusReasonModal.source,
        };
        setRackOperationDraft((prev) =>
          prev
            ? {
                ...prev,
                room: {
                  ...prev.room,
                  physicalStatus: targetStatus,
                  physicalStatusReason: targetStatus === "AVAILABLE" ? "" : cleanReason,
                },
                pendingStatusLogs: [logEntry, ...prev.pendingStatusLogs],
              }
            : prev
        );
      }
      setPhysicalStatusReasonModal(null);
      setPhysicalStatusReasonDraft("");
      setPhysicalStatusReasonError(null);
      return;
    }

    setIsSubmittingPhysicalStatus(true);
    try {
      await handleSetRoomPhysicalStatus(
        physicalStatusReasonModal.roomNumber,
        physicalStatusReasonModal.targetStatus,
        physicalStatusReasonModal.source,
        trimmed
      );
      setPhysicalStatusReasonModal(null);
      setPhysicalStatusReasonDraft("");
      setPhysicalStatusReasonError(null);
    } finally {
      setIsSubmittingPhysicalStatus(false);
    }
  };

  const handleToggleRoomDirty = async (
    roomNumber: string,
    source: string = "Rack / Housekeeping"
  ) => {
    if (
      source === "Oda Operasyon Kartı" &&
      rackModalRoomNumber === roomNumber &&
      rackOperationDraft?.roomNumber === roomNumber
    ) {
      const wasDirty = Boolean(rackOperationDraft.room.isDirty);
      const nextDirty = !wasDirty;
      const logEntry: RoomStatusLogEntry = {
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomNumber,
        changeType: "CLEANLINESS",
        fromValue: wasDirty ? "KİRLİ" : "TEMİZ",
        toValue: nextDirty ? "KİRLİ" : "TEMİZ",
        actionLabel: nextDirty
          ? "Oda kirli olarak işaretlendi"
          : "Oda temizlendi (hazır)",
        timestamp: formatNowTimestamp(systemToday),
        source,
      };
      setRackOperationDraft((prev) =>
        prev
          ? {
              ...prev,
              room: {
                ...prev.room,
                isDirty: nextDirty,
                ...(nextDirty ? {} : { checkoutAlertPending: false }),
              },
              pendingStatusLogs: [logEntry, ...prev.pendingStatusLogs],
            }
          : prev
      );
      return;
    }

    const currentRoom = rooms.find((rm) => rm.roomNumber === roomNumber);
    if (!currentRoom) return;

    const wasDirty = Boolean(currentRoom.isDirty);
    const nextDirty = !wasDirty;
    const roomPath = `rooms/${roomNumber}`;

    try {
      await updateDoc(doc(db, "rooms", roomNumber), {
        isDirty: nextDirty,
        ...(nextDirty ? {} : { checkoutAlertPending: false }),
        updatedAt: serverTimestamp(),
      });

      setRoomStatusLogs((prev) => [
        {
          id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber,
          changeType: "CLEANLINESS",
          fromValue: wasDirty ? "KİRLİ" : "TEMİZ",
          toValue: nextDirty ? "KİRLİ" : "TEMİZ",
          actionLabel: nextDirty
            ? "Oda kirli olarak işaretlendi"
            : "Oda temizlendi (hazır)",
          timestamp: formatNowTimestamp(systemToday),
          source,
        },
        ...prev,
      ]);
    } catch (err) {
      setBannerMsg({ type: "error", text: "Oda temizlik durumu Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  };

  const handleUpdateHousekeepingChecklist = async (
    roomNumber: string,
    checklist: HousekeepingChecklist
  ) => {
    const roomPath = `rooms/${roomNumber}`;
    try {
      await updateDoc(doc(db, "rooms", roomNumber), {
        housekeepingChecklist: checklist,
        updatedAt: serverTimestamp(),
      });
      setBannerMsg({
        type: "info",
        text: `Oda ${roomNumber} housekeeping kontrol listesi güncellendi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Housekeeping kontrol listesi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  };

  const handleBulkMarkRoomsClean = async (
    roomNumbers: string[],
    options?: {
      clearOooToAvailable?: boolean;
      completeChecklist?: boolean;
    }
  ) => {
    const uniqueRoomNumbers = Array.from(new Set(roomNumbers)).filter(Boolean);
    if (uniqueRoomNumbers.length === 0) return;

    const clearOoo = options?.clearOooToAvailable ?? true;
    const completeChecklist = options?.completeChecklist ?? false;
    const nowTs = formatNowTimestamp(systemToday);
    const batch = writeBatch(db);
    const newLogs: RoomStatusLogEntry[] = [];
    let updatedCount = 0;

    uniqueRoomNumbers.forEach((rmNo) => {
      const currentRoom = rooms.find((rm) => rm.roomNumber === rmNo);
      if (!currentRoom) return;

      const wasDirty = Boolean(currentRoom.isDirty);
      const wasOoo = currentRoom.physicalStatus === "OUT_OF_ORDER";
      const shouldClearOoo = clearOoo && wasOoo;

      const updatePayload: Record<string, unknown> = {
        isDirty: false,
        checkoutAlertPending: false,
        updatedAt: serverTimestamp(),
      };
      if (shouldClearOoo) {
        updatePayload.physicalStatus = "AVAILABLE";
      }
      if (completeChecklist) {
        updatePayload.housekeepingChecklist = {
          freshTowels: true,
          beddingChanged: true,
          minibarRestocked: true,
        };
      }

      batch.update(doc(db, "rooms", rmNo), updatePayload);
      updatedCount += 1;

      if (wasDirty) {
        newLogs.push({
          id: `LOG-${Date.now()}-${rmNo}-CLN-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber: rmNo,
          changeType: "CLEANLINESS",
          fromValue: "KİRLİ",
          toValue: "TEMİZ",
          actionLabel: "Toplu CLEAN işlemi ile oda temizlendi (hazır)",
          timestamp: nowTs,
          source: "Housekeeping Dashboard (Toplu CLEAN)",
        });
      }

      if (shouldClearOoo) {
        newLogs.push({
          id: `LOG-${Date.now()}-${rmNo}-PHY-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber: rmNo,
          changeType: "PHYSICAL_STATUS",
          fromValue: "OUT_OF_ORDER",
          toValue: "AVAILABLE",
          actionLabel: "Housekeeping Dashboard ile OOO çözüldü → AVAILABLE",
          timestamp: nowTs,
          source: "Housekeeping Dashboard (Toplu CLEAN)",
        });
      }
    });

    if (updatedCount === 0) return;

    try {
      await batch.commit();
      if (newLogs.length > 0) {
        setRoomStatusLogs((prev) => [...newLogs, ...prev]);
      }
      setBannerMsg({
        type: "info",
        text: `${updatedCount} oda toplu olarak CLEAN (TEMİZ) durumuna güncellendi.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Toplu CLEAN güncellemesi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.UPDATE, "rooms/bulk_clean");
    }
  };

  // INHOUSE / RACK -> ODA KİLİTLEME / KİLİT AÇMA (YETKİ KONTROLLÜ)
  const handleToggleRoomLock = async (
    roomNumber: string,
    source: string = "Inhouse / Rack"
  ) => {
    const roleCfg = USER_ROLES[currentUserRole];
    if (!activeRolePerms.canUnlockRooms) {
      setErrorPopup({
        title: "YETKİ HATASI — ODA KİLİTLEME ENGELLENDİ",
        message: `Oda ${roomNumber} için kilitleme veya kilit açma işlemi yalnızca ilgili yetkiye sahip roller tarafından yapılabilir.`,
        details: [
          `Aktif Rol: ${roleCfg.label}`,
          "Gerekli Yetki: Oda Kilitleme / Açma Yetkisi",
        ],
      });
      return;
    }

    if (
      source === "Oda Operasyon Kartı" &&
      rackModalRoomNumber === roomNumber &&
      rackOperationDraft?.roomNumber === roomNumber
    ) {
      const wasLocked = Boolean(rackOperationDraft.room.isLocked);
      const nextLocked = !wasLocked;
      const nowTs = formatNowTimestamp(systemToday);
      const logEntry: RoomStatusLogEntry = {
        id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        roomNumber,
        changeType: "ROOM_LOCK",
        fromValue: wasLocked ? "KİLİTLİ" : "AÇIK",
        toValue: nextLocked ? "KİLİTLİ" : "AÇIK",
        actionLabel: nextLocked
          ? `Oda kilitlendi (${roleCfg.shortLabel}) — Resepsiyon oda tipi ve misafir düzenlemesi engellendi`
          : `Oda kilidi açıldı (${roleCfg.shortLabel})`,
        timestamp: nowTs,
        source,
      };
      setRackOperationDraft((prev) => {
        if (!prev) return prev;
        const nextRoom: HotelRoom = { ...prev.room, isLocked: nextLocked };
        if (nextLocked) {
          nextRoom.lockedBy = roleCfg.shortLabel;
          nextRoom.lockedAt = nowTs;
        } else {
          delete nextRoom.lockedBy;
          delete nextRoom.lockedAt;
        }
        return {
          ...prev,
          room: nextRoom,
          pendingStatusLogs: [logEntry, ...prev.pendingStatusLogs],
          pendingAuditLogs: [
            ...prev.pendingAuditLogs,
            {
              action: nextLocked ? "ROOM_LOCK" : "ROOM_UNLOCK",
              module: source,
              targetId: roomNumber,
              details: `Oda ${roomNumber} ${nextLocked ? "kilitlendi" : "kilidi açıldı"}`,
            },
          ],
        };
      });
      return;
    }

    const targetRoom = rooms.find((rm) => rm.roomNumber === roomNumber);
    if (!targetRoom) return;

    const wasLocked = Boolean(targetRoom.isLocked);
    const nextLocked = !wasLocked;
    const nowTs = formatNowTimestamp(systemToday);
    const roomPath = `rooms/${roomNumber}`;

    try {
      await updateDoc(
        doc(db, "rooms", roomNumber),
        nextLocked
          ? {
              isLocked: true,
              lockedBy: roleCfg.shortLabel,
              lockedAt: nowTs,
              updatedAt: serverTimestamp(),
            }
          : {
              isLocked: false,
              lockedBy: deleteField(),
              lockedAt: deleteField(),
              updatedAt: serverTimestamp(),
            }
      );

      setRoomStatusLogs((prev) => [
        {
          id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          roomNumber,
          changeType: "ROOM_LOCK",
          fromValue: wasLocked ? "KİLİTLİ" : "AÇIK",
          toValue: nextLocked ? "KİLİTLİ" : "AÇIK",
          actionLabel: nextLocked
            ? `Oda kilitlendi (${roleCfg.shortLabel}) — Resepsiyon oda tipi ve misafir düzenlemesi engellendi`
            : `Oda kilidi açıldı (${roleCfg.shortLabel})`,
          timestamp: nowTs,
          source,
        },
        ...prev,
      ]);

      await recordAuditLog({
        action: nextLocked ? "ROOM_LOCK" : "ROOM_UNLOCK",
        module: source,
        targetId: roomNumber,
        details: `Oda ${roomNumber} ${nextLocked ? "kilitlendi" : "kilidi açıldı"}`,
      });

      setBannerMsg({
        type: "info",
        text: nextLocked
          ? `Oda ${roomNumber} kilitlendi (${roleCfg.shortLabel}). Kilitli odada yetkisiz roller oda tipi ve misafir bilgisini değiştiremez.`
          : `Oda ${roomNumber} kilidi açıldı.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Oda kilit durumu Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, roomPath);
    }
  };

  // HOUSEKEEPING -> GÖREVLİ ATAMA, OTOMATİK DAĞITIM VE DENETÇİ ONAYI
  const handleAssignHkStaff = async (roomNumber: string, attendant: string) => {
    try {
      await updateDoc(doc(db, "rooms", roomNumber), {
        hkAssignedTo: attendant || deleteField(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomNumber}`);
    }
  };



  const handleInspectRooms = async (roomNumbers: string[]) => {
    if (roomNumbers.length === 0) return;
    const inspector = USER_ROLES[currentUserRole].shortLabel;
    const nowTs = formatNowTimestamp(systemToday);
    const batch = writeBatch(db);
    roomNumbers.forEach((rmNo) => {
      batch.update(doc(db, "rooms", rmNo), {
        hkInspected: true,
        hkInspectedBy: inspector,
        hkInspectedAt: nowTs,
        updatedAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
      setBannerMsg({
        type: "info",
        text: `${roomNumbers.length} oda denetçi onayından (Inspect) geçti.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, "rooms/hk_inspect");
    }
  };

  // EOD PRE-FLIGHT -> NO-SHOW VE +1 GECE UZATMA
  const handleMarkNoShow = async (resId: string) => {
    const target = resolvedReservations.find((r) => r.id === resId);
    if (!target || !currentUser) return;
    const nowTime = formatNowTimestamp(systemToday);
    const resPath = `reservations/${target.id}`;
    try {
      await updateDoc(doc(db, "reservations", target.id), {
        lifecycle: "NO_SHOW",
        cancelledAt: nowTime,
        cancelledBy: `${USER_ROLES[currentUserRole].shortLabel} (No-Show)`,
        cancellationReason: "Misafir gelmedi (No-Show)",
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: "RESERVATION_NO_SHOW",
        module: "ARRIVALS",
        targetId: target.resCode,
        details: `${target.firstName} ${target.lastName} No-Show olarak işaretlendi.`,
      });
      setBannerMsg({
        type: "info",
        text: `${target.resCode} (${target.firstName} ${target.lastName}) NO-SHOW olarak işaretlendi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "No-Show işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const handleExtendStayOneNight = async (resId: string) => {
    const target = resolvedReservations.find((r) => r.id === resId);
    if (!target || !currentUser) return;
    const nextOut = addDaysISO(target.checkOut, 1);
    if (target.roomNumber) {
      const conflict = resolvedReservations.find(
        (other) =>
          other.id !== target.id &&
          (other.lifecycle === "INHOUSE") &&
          other.roomNumber === target.roomNumber &&
          datesOverlapWithDayUse(target.checkIn, nextOut, other.checkIn, other.checkOut)
      );
      if (conflict) {
        setErrorPopup({
          title: "UZATMA ENGELLENDİ — ODA DOLU",
          message: `Oda ${target.roomNumber} yarın (${formatTrDate(nextOut)}) ${conflict.firstName} ${conflict.lastName} (${conflict.resCode}) tarafından rezerve edilmiş.`,
        });
        return;
      }
    }
    const ratesObj = { ...(target.dailyRatesEUR || {}) };
    const existingVals = Object.values(ratesObj).map((v) => Number(v) || 0).filter((n) => n > 0);
    const nightlyEur = isComplementaryAccommodation(target.accommodationType)
      ? 0
      : existingVals.length > 0
        ? existingVals[existingVals.length - 1]
        : Math.round(
            (categories.find((c) => c.id === target.categoryId)?.defaultRate || 4000) /
              (getEffectiveCheckInRatesForRes(target).EUR || 37.5)
          );
    let addedTl = 0;
    if (!ratesObj[target.checkOut]) {
      ratesObj[target.checkOut] = String(nightlyEur);
      addedTl = Math.round(nightlyEur * (getEffectiveCheckInRatesForRes(target).EUR || 37.5));
    }
    const nextTotal = target.totalAmount + addedTl;
    try {
      await updateDoc(doc(db, "reservations", target.id), {
        checkOut: nextOut,
        nights: calculateStayNights(target.checkIn, nextOut, target.accommodationType),
        dailyRatesEUR: ratesObj,
        totalAmount: nextTotal,
        paymentStatus: target.paidAmount >= nextTotal ? "ODENDI" : target.paidAmount > 0 ? "KISMI_ODENDI" : "ODENMEDI",
        updatedAt: serverTimestamp(),
      });
      setBannerMsg({
        type: "info",
        text: `Oda ${target.roomNumber || "—"} (${target.firstName} ${target.lastName}) konaklaması +1 gece uzatıldı (${formatTrDate(nextOut)}).`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${resId}`);
    }
  };

  // TAPE CHART -> ODA + TARİH TAŞIMA VE SÜRE UZATMA/KISALTMA
  const handleMoveReservationAndDates = async (
    resId: string,
    targetRoomId: string | null,
    nextCheckIn: string,
    nextCheckOut: string
  ): Promise<boolean> => {
    const targetRes = resolvedReservations.find((r) => r.id === resId);
    const isDayUseTarget = isDayUseAccommodation(targetRes?.accommodationType);
    const invalidDates = isDayUseTarget ? nextCheckOut < nextCheckIn : nextCheckOut <= nextCheckIn;
    if (!targetRes || invalidDates || !currentUser) return false;

    const targetCheck = validateRoomChangeTarget(
      targetRes,
      targetRes.roomNumber,
      targetRoomId
    );
    if (!targetCheck.ok) {
      setErrorPopup({
        title: targetCheck.title || "TAŞIMA ENGELLENDİ",
        message: targetCheck.message || "Hedef oda uygun değil.",
        details: targetCheck.details,
      });
      return false;
    }

    if (targetRoomId) {
      const conflict = resolvedReservations.find(
        (other) =>
          other.id !== resId &&
          other.lifecycle === "INHOUSE" &&
          other.roomNumber === targetRoomId &&
          datesOverlapWithDayUse(nextCheckIn, nextCheckOut, other.checkIn, other.checkOut)
      );
      if (conflict) {
        setErrorPopup({
          title: "TARİH ÇAKIŞMASI — TAPE CHART TAŞIMASI ENGELLENDİ",
          message: `Oda ${targetRoomId} üzerinde ${formatTrDate(nextCheckIn)}–${formatTrDate(nextCheckOut)} tarihleri ${conflict.firstName} ${conflict.lastName} ile çakışıyor.`,
        });
        return false;
      }
    }

    const targetRoomObj = targetRoomId
      ? rooms.find((rm) => rm.roomNumber === targetRoomId)
      : undefined;
    const nextCatId = targetRoomObj
      ? normalizeCategoryId(targetRoomObj.categoryId, categories)
      : targetRes.categoryId;
    const nights = calculateStayNights(nextCheckIn, nextCheckOut, targetRes.accommodationType);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", resId), {
        roomNumber: targetRoomId,
        categoryId: nextCatId,
        checkIn: nextCheckIn,
        checkOut: nextCheckOut,
        nights,
        updatedAt: serverTimestamp(),
      });

      let rcResult = { logged: false, markedDirty: false, wasDirty: false };
      if (targetRes.roomNumber && targetRes.roomNumber !== targetRoomId) {
        rcResult = appendRoomChangeToBatch(batch, {
          reservation: targetRes,
          fromRoomNumber: targetRes.roomNumber,
          toRoomNumber: targetRoomId,
          fromCategoryId: targetRes.categoryId,
          toCategoryId: nextCatId,
          source: "Tape Chart",
        });
      }

      await batch.commit();

      if (rcResult.markedDirty && targetRes.roomNumber) {
        appendRoomChangeDirtyStatusLog(
          targetRes.roomNumber,
          targetRoomId,
          rcResult.wasDirty,
          "Tape Chart"
        );
      }

      setBannerMsg({
        type: "info",
        text:
          rcResult.markedDirty && targetRes.roomNumber
            ? `${targetRes.resCode} → Oda ${targetRoomId || "Havuz"} (${formatTrDate(nextCheckIn)} – ${formatTrDate(nextCheckOut)}) taşındı. Boşaltılan Oda ${targetRes.roomNumber} KİRLİ işaretlendi.`
            : `${targetRes.resCode} → Oda ${targetRoomId || "Havuz"} (${formatTrDate(nextCheckIn)} – ${formatTrDate(nextCheckOut)}) güncellendi.`,
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${resId}`);
      return false;
    }
  };

  // ODA & TAKVİM (TAPE CHART) -> SADECE ODA DEĞİŞTİRME / HAVUZA ALMA (ATOMİK BATCH)
  const handleMoveReservationRoomOnly = async (
    resId: string,
    targetRoomId: string | null
  ): Promise<boolean> => {
    const targetRes = resolvedReservations.find((r) => r.id === resId);
    if (!targetRes || !currentUser) return false;
    if (targetRes.roomNumber === targetRoomId) return true;

    const targetCheck = validateRoomChangeTarget(
      targetRes,
      targetRes.roomNumber,
      targetRoomId
    );
    if (!targetCheck.ok) {
      setErrorPopup({
        title: targetCheck.title || "ODA DEĞİŞİKLİĞİ ENGELLENDİ",
        message: targetCheck.message || "Hedef oda uygun değil.",
        details: targetCheck.details,
      });
      return false;
    }

    if (targetRoomId) {
      const conflict = resolvedReservations.find(
        (other) =>
          other.id !== resId &&
          other.lifecycle === "INHOUSE" &&
          other.roomNumber === targetRoomId &&
          targetRes.checkIn < other.checkOut &&
          other.checkIn < targetRes.checkOut
      );
      if (conflict) {
        setErrorPopup({
          title: "TARİH ÇAKIŞMASI — ODA DEĞİŞİKLİĞİ ENGELLENDİ",
          message: `Oda ${targetRoomId} üzerinde ${formatTrDate(targetRes.checkIn)}–${formatTrDate(targetRes.checkOut)} tarihleri ${conflict.firstName} ${conflict.lastName} ile çakışıyor.`,
        });
        return false;
      }
    }

    const targetRoom = targetRoomId
      ? rooms.find((rm) => rm.roomNumber === targetRoomId)
      : undefined;
    const nextCatId = targetRoom
      ? normalizeCategoryId(targetRoom.categoryId, categories)
      : targetRes.categoryId;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", resId), {
        roomNumber: targetRoomId,
        categoryId: nextCatId,
        updatedAt: serverTimestamp(),
      });

      let rcResult = { logged: false, markedDirty: false, wasDirty: false };
      if (targetRes.roomNumber && targetRes.roomNumber !== targetRoomId) {
        rcResult = appendRoomChangeToBatch(batch, {
          reservation: targetRes,
          fromRoomNumber: targetRes.roomNumber,
          toRoomNumber: targetRoomId,
          fromCategoryId: targetRes.categoryId,
          toCategoryId: nextCatId,
          source: "Oda & Takvim",
        });
      }

      await batch.commit();

      if (rcResult.markedDirty && targetRes.roomNumber) {
        appendRoomChangeDirtyStatusLog(
          targetRes.roomNumber,
          targetRoomId,
          rcResult.wasDirty,
          "Oda & Takvim"
        );
      }

      setBannerMsg({
        type: "info",
        text: targetRoomId
          ? rcResult.markedDirty && targetRes.roomNumber
            ? `Oda Değişikliği: ${targetRes.resCode} (${targetRes.firstName} ${targetRes.lastName}) Oda ${targetRoomId} (${getCategoryName(nextCatId)}) konumuna taşındı. Boşaltılan Oda ${targetRes.roomNumber} KİRLİ işaretlendi.`
            : `Rezervasyon ${targetRes.resCode} (${targetRes.firstName} ${targetRes.lastName}) Oda ${targetRoomId} (${getCategoryName(nextCatId)}) olarak güncellendi.`
          : rcResult.markedDirty && targetRes.roomNumber
            ? `Rezervasyon ${targetRes.resCode} havuza alındı. Boşaltılan Oda ${targetRes.roomNumber} KİRLİ işaretlendi.`
            : `Rezervasyon ${targetRes.resCode} (${targetRes.firstName} ${targetRes.lastName}) havuza alındı.`,
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${resId}`);
      return false;
    }
  };

  // INHOUSE / RACK -> SÜRÜKLE-BIRAK ODA DEĞİŞİKLİĞİ (ATOMİK BATCH)
  const handleDropInhouseRackRoomChange = async (
    resId: string,
    targetRoomNumber: string
  ) => {
    if (!currentUser) return;
    const movingRes = reservations.find((r) => r.id === resId);
    const targetRoomObj = rooms.find((rm) => rm.roomNumber === targetRoomNumber);
    if (!movingRes || !targetRoomObj) return;
    if (movingRes.roomNumber === targetRoomNumber) return;

    const roomBlockConflict = reservations.find(
      (other) =>
        other.id !== movingRes.id &&
        other.lifecycle === "INHOUSE" &&
        other.roomNumber === targetRoomNumber &&
        movingRes.checkIn < other.checkOut &&
        other.checkIn < movingRes.checkOut
    );

    if (roomBlockConflict) {
      setErrorPopup({
        title: "ODA DEĞİŞİKLİĞİ ENGELLENDİ — ODA DOLU / BLOKE HEDEF",
        message: `Oda ${targetRoomNumber} seçtiğiniz tarih aralığında başka bir rezervasyon (${roomBlockConflict.firstName} ${roomBlockConflict.lastName}) için atanmıştır.`,
      });
      return;
    }

    const targetCheck = validateRoomChangeTarget(
      movingRes,
      movingRes.roomNumber,
      targetRoomNumber
    );
    if (!targetCheck.ok) {
      setErrorPopup({
        title: targetCheck.title || "ODA DEĞİŞİKLİĞİ ENGELLENDİ",
        message: targetCheck.message || "Hedef oda uygun değil.",
        details: targetCheck.details,
      });
      return;
    }

    try {
      const targetCategoryId = normalizeCategoryId(targetRoomObj.categoryId, categories);
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", resId), {
        roomNumber: targetRoomNumber,
        categoryId: targetCategoryId,
        updatedAt: serverTimestamp(),
      });

      let rcResult = { logged: false, markedDirty: false, wasDirty: false };
      if (movingRes.roomNumber) {
        rcResult = appendRoomChangeToBatch(batch, {
          reservation: movingRes,
          fromRoomNumber: movingRes.roomNumber,
          toRoomNumber: targetRoomNumber,
          fromCategoryId: movingRes.categoryId,
          toCategoryId: targetCategoryId,
          source: "Inhouse / Rack",
        });
      }

      await batch.commit();

      if (rcResult.markedDirty && movingRes.roomNumber) {
        appendRoomChangeDirtyStatusLog(
          movingRes.roomNumber,
          targetRoomNumber,
          rcResult.wasDirty,
          "Inhouse / Rack"
        );
      }

      setBannerMsg({
        type: "info",
        text:
          rcResult.markedDirty && movingRes.roomNumber
            ? `Oda Değişikliği (Room Change): ${movingRes.firstName} ${movingRes.lastName} (${movingRes.resCode}), Oda ${movingRes.roomNumber} → Oda ${targetRoomNumber} (${getCategoryName(targetCategoryId)}) taşındı. Boşaltılan Oda ${movingRes.roomNumber} otomatik KİRLİ işaretlendi.`
            : `Oda Değişikliği (Room Change): ${movingRes.firstName} ${movingRes.lastName} (${movingRes.resCode}), Oda ${movingRes.roomNumber} konumundan Oda ${targetRoomNumber} (${getCategoryName(targetCategoryId)}) konumuna taşındı.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${resId}`);
    }
  };

  const handleResizeReservationDates = async (
    resId: string,
    nextCheckIn: string,
    nextCheckOut: string
  ) => {
    const targetRes = resolvedReservations.find((r) => r.id === resId);
    if (!targetRes || nextCheckOut <= nextCheckIn) return;
    await handleMoveReservationAndDates(
      resId,
      targetRes.roomNumber,
      nextCheckIn,
      nextCheckOut
    );
  };

  // YENİ MODÜLLER CRUD HANDLER'LARI
  const handleSaveGuestProfile = async (
    profile: Omit<GuestProfile, "updatedAtMs">,
    isNew: boolean
  ) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "guest_profiles", profile.id),
        {
          ...profile,
          updatedAtMs: Date.now(),
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      await recordAuditLog({
        action: isNew ? "CRM_CREATE" : "CRM_UPDATE",
        module: "GUEST_CRM",
        targetId: profile.id,
        details: `${profile.firstName} ${profile.lastName} [${profile.vipTier}]`,
      });
      setBannerMsg({
        type: "info",
        text: `Misafir profili kaydedildi: ${profile.firstName} ${profile.lastName} (${profile.vipTier})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `guest_profiles/${profile.id}`);
    }
  };

  const handleDeleteGuestProfile = async (profileId: string) => {
    try {
      await deleteDoc(doc(db, "guest_profiles", profileId));
      setBannerMsg({ type: "info", text: "Misafir profili silindi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `guest_profiles/${profileId}`);
    }
  };

  const handleSaveLostFoundItem = async (
    item: Omit<LostFoundItem, "createdAtMs">,
    isNew: boolean
  ) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "lost_and_found", item.id),
        {
          ...item,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAtMs: Date.now(), createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      setBannerMsg({
        type: "info",
        text: `Kayıp eşya kaydı güncellendi: ${item.itemName} (${item.status})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `lost_and_found/${item.id}`);
    }
  };

  const handleDeleteLostFoundItem = async (itemId: string) => {
    try {
      await deleteDoc(doc(db, "lost_and_found", itemId));
      setBannerMsg({ type: "info", text: "Kayıp eşya kaydı silindi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `lost_and_found/${itemId}`);
    }
  };

  const handleSavePosCatalogItem = async (item: PosCatalogItem, isNew: boolean) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "pos_catalog", item.id),
        {
          ...item,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      setBannerMsg({ type: "info", text: `POS ürünü kaydedildi: ${item.name}` });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pos_catalog/${item.id}`);
    }
  };

  const handleDeletePosCatalogItem = async (itemId: string) => {
    try {
      await deleteDoc(doc(db, "pos_catalog", itemId));
      setBannerMsg({ type: "info", text: "POS ürünü silindi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `pos_catalog/${itemId}`);
    }
  };

  const handlePostPosOrderToRoom = async (params: {
    reservation: Reservation;
    items: { catalogItem: PosCatalogItem; qty: number }[];
    folioBucket: "GUEST" | "COMPANY";
  }) => {
    const { reservation, items, folioBucket } = params;
    if (!currentUser || items.length === 0) return;
    const roleCfg = USER_ROLES[currentUserRole];
    const nowTs = formatNowTimestamp(systemToday);
    const eurRate = reservation.checkInRates?.EUR || exchangeRates.EUR || 36.5;
    const newEntries: FolioPostEntry[] = items.map(({ catalogItem, qty }) => {
      const itemEur = getCatalogItemEurPrice(catalogItem);
      const itemTl = Math.round(itemEur * eurRate * qty);
      return {
        id: `POS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        serviceNote: `${catalogItem.category}: ${catalogItem.name} x${qty} (${itemEur.toFixed(2)} € / ${itemTl.toLocaleString("tr-TR")} TL)`.toLocaleUpperCase("tr-TR"),
        amount: itemTl,
        postedAt: nowTs,
        postedBy: roleCfg.shortLabel,
        folioBucket,
      };
    });
    const addedTl = newEntries.reduce((s, e) => s + e.amount, 0);
    const nextTotal = reservation.totalAmount + addedTl;
    const nextPaymentStatus: PaymentStatus =
      reservation.paidAmount >= nextTotal && nextTotal > 0
        ? "ODENDI"
        : reservation.paidAmount > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", reservation.id), {
        extraCharges: [...(reservation.extraCharges || []), ...newEntries],
        totalAmount: nextTotal,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });
      items.forEach(({ catalogItem, qty }) => {
        if (catalogItem.category === "MİNİBAR") {
          batch.update(doc(db, "pos_catalog", catalogItem.id), {
            stockQty: Math.max(0, catalogItem.stockQty - qty),
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();

      items.forEach(({ catalogItem, qty }) => {
        const catLower = catalogItem.category.toLocaleLowerCase("tr-TR");
        const nameLower = catalogItem.name.toLocaleLowerCase("tr-TR");
        const itemEur = getCatalogItemEurPrice(catalogItem);
        const itemTotal = Math.round(itemEur * eurRate * qty);
        const textDesc = `${catalogItem.category}: ${catalogItem.name} x${qty} (${itemEur.toFixed(2)} € / ${itemTotal.toLocaleString("tr-TR")} TL)`;
        const isLaundry = /(?:laundry|çamaşır|yıkama|ütü|kuru temizleme)/i.test(`${catLower} ${nameLower}`);
        const isFbOrMinibar = catLower === "minibar" || catLower === "f&b" || /(?:minibar|yemek|içecek|kahvaltı|restaurant|bar|su|kola|kahve|çay|f&b|oda servisi)/i.test(`${catLower} ${nameLower}`);

        if (isLaundry) {
          dispatchWhatsAppNotification({
            group: "HK_GRUBU",
            roomNumber: reservation.roomNumber || undefined,
            title: "ÇAMAŞIRHANE (LAUNDRY) HİZMETİ",
            message: textDesc,
            resCode: reservation.resCode,
            guestName: `${reservation.firstName} ${reservation.lastName}`,
          });
        } else if (isFbOrMinibar) {
          dispatchWhatsAppNotification({
            group: "FB_GRUBU",
            roomNumber: reservation.roomNumber || undefined,
            title: "F&B / MİNİBAR HİZMETİ",
            message: textDesc,
            resCode: reservation.resCode,
            guestName: `${reservation.firstName} ${reservation.lastName}`,
          });
        }
      });

      await recordAuditLog({
        action: "POS_BULK_POST",
        module: "MINIBAR_POS",
        targetId: reservation.roomNumber || reservation.resCode,
        details: `${items.length} kalem (${addedTl.toLocaleString("tr-TR")} TL) → ${folioBucket}`,
      });
      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) folyosuna ${addedTl.toLocaleString("tr-TR")} TL POS adisyonu işlendi.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservation.id}`);
    }
  };

  const handleSaveMaintenanceTask = async (
    task: Omit<MaintenanceTask, "createdAtMs">,
    isNew: boolean
  ) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "maintenance_tasks", task.id),
        {
          ...task,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAtMs: Date.now(), createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      setBannerMsg({ type: "info", text: `Bakım görevi kaydedildi: ${task.title}` });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `maintenance_tasks/${task.id}`);
    }
  };

  const handleDeleteMaintenanceTask = async (taskId: string) => {
    try {
      await deleteDoc(doc(db, "maintenance_tasks", taskId));
      setBannerMsg({ type: "info", text: "Bakım görevi silindi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `maintenance_tasks/${taskId}`);
    }
  };

  const handleSaveRatePlan = async (plan: RatePlan, isNew: boolean) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "rate_plans", plan.id),
        {
          ...plan,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
          ...(isNew ? { createdAt: serverTimestamp() } : {}),
        },
        { merge: true }
      );
      await recordAuditLog({
        action: isNew ? "RATE_PLAN_CREATE" : "RATE_PLAN_UPDATE",
        module: "RATE_PLANS",
        targetId: plan.code,
        details: `${plan.name} (${plan.adjustmentType}: ${plan.adjustmentValue})`,
      });
      setBannerMsg({ type: "info", text: `Fiyat planı kaydedildi: ${plan.name}` });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rate_plans/${plan.id}`);
    }
  };

  const handleDeleteRatePlan = async (planId: string) => {
    try {
      await deleteDoc(doc(db, "rate_plans", planId));
      setBannerMsg({ type: "info", text: "Fiyat planı silindi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rate_plans/${planId}`);
    }
  };

  const handleSaveChannelConfig = async (config: ChannelConnectionConfig) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "channel_configs", config.provider),
        {
          ...config,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setBannerMsg({ type: "info", text: `${config.name} kanal bağlantı ayarları kaydedildi.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `channel_configs/${config.provider}`);
    }
  };

  const handleSyncChannel = async (provider: OtaProvider) => {
    if (!currentUser) return;
    try {
      const nowTs = formatNowTimestamp(systemToday);
      await setDoc(
        doc(db, "channel_configs", provider),
        {
          syncStatus: "SYNCED",
          lastSyncedAt: nowTs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setBannerMsg({ type: "info", text: `${provider} kanalıyla müsaitlik ve fiyatlar başarıyla senkronize edildi!` });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `channel_configs/${provider}`);
    }
  };

  const handleSimulateWebhook = async (params: {
    provider: OtaProvider;
    eventAction: "NEW_RESERVATION" | "MODIFICATION" | "CANCELLATION";
    guestName: string;
    checkIn: string;
    checkOut: string;
    categoryId: string;
    totalAmount: number;
  }) => {
    if (!currentUser) return;
    const resId = `OTA-${Date.now()}`;
    const resCode = `OTA-${Math.floor(1000 + Math.random() * 9000)}`;
    const [firstName, ...rest] = params.guestName.split(" ");
    const lastName = rest.join(" ") || "Misafir";
    const nights = Math.max(1, calculateNights(params.checkIn, params.checkOut));
    const nowTs = formatNowTimestamp(systemToday);

    const newRes: Reservation = {
      id: resId,
      resCode,
      roomNumber: null,
      firstName: firstName.toLocaleUpperCase("tr-TR"),
      lastName: lastName.toLocaleUpperCase("tr-TR"),
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      nights,
      categoryId: params.categoryId,
      paymentStatus: "ODENDI",
      paidAmount: params.totalAmount,
      totalAmount: params.totalAmount,
      notes: `[${params.provider} Webhook] Otomatik OTA Rezervasyonu`,
      lifecycle: "INHOUSE",
    };

    const logId = `LOG-${Date.now()}`;
    const newLog: OtaWebhookEventLog = {
      id: logId,
      provider: params.provider,
      eventAction: params.eventAction,
      payloadSummary: `${params.guestName} · ${params.checkIn} / ${params.checkOut} · ${params.totalAmount.toLocaleString("tr-TR")} TL`,
      receivedAt: nowTs,
      status: "SUCCESS",
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, "reservations", resId), {
        ...newRes,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, "ota_webhook_logs", logId), {
        ...newLog,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      await recordAuditLog({
        action: "OTA_WEBHOOK_RECEIVED",
        module: "CHANNEL_MANAGER",
        targetId: resCode,
        details: `${params.provider} rezervasyonu alındı: ${params.guestName} (${params.totalAmount} TL)`,
      });

      setBannerMsg({
        type: "info",
        text: `[${params.provider}] Yeni OTA rezervasyonu başarıyla içeri aktarıldı: ${resCode} (${params.guestName})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reservations/${resId}`);
    }
  };

  const handleSaveShiftReconciliation = async (
    rec: Omit<ShiftReconciliationRecord, "createdAtMs">
  ) => {
    if (!currentUser) return;
    const payload: ShiftReconciliationRecord = {
      ...rec,
      createdAtMs: Date.now(),
    };
    try {
      await setDoc(doc(db, "shift_reconciliations", rec.id), {
        ...payload,
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: "SHIFT_CASH_CLOSE",
        module: "SHIFT_HANDOVER",
        targetId: rec.shiftName,
        details: `Sayılan TL: ${rec.countedTry} (Beklenen: ${rec.expectedTry})`,
      });
      setBannerMsg({
        type: "info",
        text: `${rec.shiftName} kasa mutabakatı kaydedildi.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shift_reconciliations/${rec.id}`);
    }
  };

  const handleSaveRolePermissions = async (nextMatrix: RolePermissionsMap) => {
    if (!currentUser) return;
    try {
      await setDoc(
        doc(db, "pms_settings", "permissions"),
        {
          id: "permissions",
          matrix: nextMatrix,
          ownerId: currentUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await recordAuditLog({
        action: "PERMISSIONS_UPDATE",
        module: "SETTINGS",
        targetId: "permissions",
        details: "Rol bazlı yetki matrisi güncellendi",
      });
      setBannerMsg({ type: "info", text: "Rol yetkileri kalıcı olarak kaydedildi." });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "pms_settings/permissions");
    }
  };

  const deepCloneRackData = <T,>(value: T): T =>
    JSON.parse(JSON.stringify(value)) as T;

  // INHOUSE / RACK Çift Tıklama Operasyon Kartı
  const handleOpenRackCard = (room: HotelRoom) => {
    const liveRoom = rooms.find((rm) => rm.roomNumber === room.roomNumber) || room;
    const liveGuest =
      resolvedReservations.find(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
      ) || null;
    const liveNotes = getRoomNoteListsForRoom(room.roomNumber);
    const hadRoomRequestDoc = roomRequestDocIdsRef.current.has(room.roomNumber);

    setRackModalMode("INHOUSE");
    setRackModalTargetResId(null);
    setInitialOperationSnapshot({
      roomNumber: room.roomNumber,
      room: deepCloneRackData(liveRoom),
      guest: liveGuest ? deepCloneRackData(liveGuest) : null,
      roomNotes: deepCloneRackData(liveNotes),
      hadRoomRequestDoc,
    });
    setRackOperationDraft({
      roomNumber: room.roomNumber,
      room: deepCloneRackData(liveRoom),
      guest: liveGuest ? deepCloneRackData(liveGuest) : null,
      roomNotes: deepCloneRackData(liveNotes),
      pendingStatusLogs: [],
      pendingAuditLogs: [],
      pendingWhatsApps: [],
      pendingExternalWhatsApps: [],
    });

    if (liveGuest) {
      setRackPaymentDrafts((prev) => ({
        ...prev,
        [liveGuest.id]: {
          amount: liveGuest.checkInPayment
            ? liveGuest.checkInPayment.amount.toFixed(2)
            : "",
          currency: liveGuest.checkInPayment?.currency ?? ("USD" as PaymentCurrency),
        },
      }));
    }

    setDraftTeknik("");
    setDraftHk("");
    setDraftResepsiyon("");
    setDraftResepsiyonWakeupTime("");
    setPostServiceNote("");
    setPostAmount("");
    setPostFolioBucket("GUEST");
    setEditingSplitPerson(null);
    setDraggingFolioItem(null);
    setDragOverFolioTarget(null);
    setRackCloseConfirm({ open: false });
    setRackModalRoomNumber(room.roomNumber);
  };

  // CHECKED OUT Modülü — Salt Okunur Operasyon Kartı & REINSTATE Açma
  const handleOpenCheckedOutOperationCard = (res: Reservation) => {
    const fallbackRoomNo = res.roomNumber || "0000";
    const matchedRoom =
      rooms.find((rm) => rm.roomNumber === fallbackRoomNo) || {
        roomNumber: fallbackRoomNo,
        floor: Number(fallbackRoomNo[0]) || 1,
        categoryId: res.categoryId,
        physicalStatus: "AVAILABLE" as RoomPhysicalStatus,
        isDirty: true,
        isLocked: false,
      };
    const liveNotes = getRoomNoteListsForRoom(matchedRoom.roomNumber);
    const hadRoomRequestDoc = roomRequestDocIdsRef.current.has(matchedRoom.roomNumber);

    setRackModalMode("CHECKED_OUT");
    setRackModalTargetResId(res.id);
    setInitialOperationSnapshot({
      roomNumber: matchedRoom.roomNumber,
      room: deepCloneRackData(matchedRoom),
      guest: deepCloneRackData(res),
      roomNotes: deepCloneRackData(liveNotes),
      hadRoomRequestDoc,
    });
    setRackOperationDraft({
      roomNumber: matchedRoom.roomNumber,
      room: deepCloneRackData(matchedRoom),
      guest: deepCloneRackData(res),
      roomNotes: deepCloneRackData(liveNotes),
      pendingStatusLogs: [],
      pendingAuditLogs: [],
      pendingWhatsApps: [],
      pendingExternalWhatsApps: [],
    });
    setDraftTeknik("");
    setDraftHk("");
    setDraftResepsiyon("");
    setDraftResepsiyonWakeupTime("");
    setPostServiceNote("");
    setPostAmount("");
    setPostFolioBucket("GUEST");
    setEditingSplitPerson(null);
    setDraggingFolioItem(null);
    setDragOverFolioTarget(null);
    setRackCloseConfirm({ open: false });
    setRackModalRoomNumber(matchedRoom.roomNumber);
  };

  const closeRackCardImmediately = (openResCardAfter?: Reservation | null) => {
    setRackCloseConfirm({ open: false });
    setRackModalRoomNumber(null);
    setRackModalMode("INHOUSE");
    setRackModalTargetResId(null);
    setInitialOperationSnapshot(null);
    setRackOperationDraft(null);
    setEditingSplitPerson(null);
    setDraggingFolioItem(null);
    setDragOverFolioTarget(null);
    if (openResCardAfter) {
      setResModal({ isOpen: true, mode: "EDIT", target: openResCardAfter });
    }
  };

  // INHOUSE Oda Operasyon Kartı -> CHECK IN İPTAL (writeBatch -> CONFIRMED / ARRIVALS)
  const handleConfirmCancelCheckIn = async () => {
    if (!currentUser || !checkInCancelConfirmTarget || isCancellingCheckIn) return;
    const targetRes =
      resolvedReservations.find((r) => r.id === checkInCancelConfirmTarget.id) ||
      checkInCancelConfirmTarget;

    const canCancelCheckInToday =
      targetRes.lifecycle === "INHOUSE" &&
      (targetRes.checkedInBusinessDate || targetRes.checkIn) === systemToday;

    if (!canCancelCheckInToday) {
      setCheckInCancelConfirmTarget(null);
      setErrorPopup({
        title: "CHECK-IN İPTAL ENGELLENDİ — FARKLI İŞ GÜNÜ",
        message:
          "Check-In iptali yalnızca check-in işleminin yapıldığı aktif iş günü içinde yapılabilir.",
      });
      return;
    }

    setIsCancellingCheckIn(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", targetRes.id), {
        lifecycle: "CONFIRMED",
        checkedInAt: deleteField(),
        checkedInBusinessDate: deleteField(),
        checkInRates: deleteField(),
        updatedAt: serverTimestamp(),
      });

      if (targetRes.roomNumber && rooms.some((rm) => rm.roomNumber === targetRes.roomNumber)) {
        batch.update(doc(db, "rooms", targetRes.roomNumber), {
          checkoutAlertPending: false,
          updatedAt: serverTimestamp(),
        });
      }

      const audId = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, "audit_logs", audId), {
        id: audId,
        action: "CHECK_IN_CANCELLED",
        module: "INHOUSE_RACK",
        targetId: targetRes.resCode,
        details: `Check-In İptal Edildi -> ARRIVALS'a döndürüldü (Oda ${targetRes.roomNumber || "-"} · ${targetRes.firstName} ${targetRes.lastName})`,
        performedBy: currentUser.email || USER_ROLES[currentUserRole].shortLabel,
        performedByRole: currentUserRole,
        businessDate: systemToday,
        timestamp: formatNowTimestamp(systemToday),
        createdAtMs: Date.now(),
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      setCheckInCancelConfirmTarget(null);
      closeRackCardImmediately();
      setBannerMsg({
        type: "info",
        text: `Oda ${targetRes.roomNumber || "-"} (${targetRes.firstName} ${targetRes.lastName} · ${targetRes.resCode}) Check-In İptal Edildi -> ARRIVALS'a döndürüldü.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Check-In iptal işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.WRITE, `reservations/${targetRes.id}`);
    } finally {
      setIsCancellingCheckIn(false);
    }
  };

  // CHECKED OUT -> REINSTATE (Aynı İş Günü Kontrolü + Çakışma Kontrolü + writeBatch)
  const handleConfirmReinstateCheckOut = async () => {
    if (!currentUser || !reinstateConfirmTarget || isReinstatingCheckOut) return;
    const targetRes =
      resolvedReservations.find((r) => r.id === reinstateConfirmTarget.id) ||
      reinstateConfirmTarget;

    const canReinstateToday =
      targetRes.lifecycle === "CHECKED_OUT" &&
      (targetRes.checkedOutBusinessDate || targetRes.checkOut) === systemToday;

    if (!canReinstateToday) {
      setReinstateConfirmTarget(null);
      setErrorPopup({
        title: "REINSTATE ENGELLENDİ — FARKLI İŞ GÜNÜ",
        message: "Sadece check-out işleminin yapıldığı iş günü içinde REINSTATE edilebilir.",
      });
      return;
    }

    if (targetRes.roomNumber) {
      const occupiedByOther = reservations.find(
        (other) =>
          other.id !== targetRes.id &&
          other.lifecycle === "INHOUSE" &&
          other.roomNumber === targetRes.roomNumber
      );
      if (occupiedByOther) {
        setReinstateConfirmTarget(null);
        setErrorPopup({
          title: "REINSTATE ENGELLENDİ — ODA BAŞKA MİSAFİRE VERİLMİŞ",
          message: `Oda ${targetRes.roomNumber} şu anda aktif olarak başka bir misafir (${occupiedByOther.firstName} ${occupiedByOther.lastName} · ${occupiedByOther.resCode}) tarafından kullanıldığı için REINSTATE işlemi yapılamaz.`,
          details: [
            `Oda No: ${targetRes.roomNumber}`,
            `Aktif Konaklayan: ${occupiedByOther.firstName} ${occupiedByOther.lastName}`,
            `Tarih: ${formatTrDate(occupiedByOther.checkIn)} – ${formatTrDate(occupiedByOther.checkOut)}`,
          ],
        });
        return;
      }

      const targetRoomObj = rooms.find((rm) => rm.roomNumber === targetRes.roomNumber);
      if (targetRoomObj?.physicalStatus === "OUT_OF_ORDER") {
        setReinstateConfirmTarget(null);
        setErrorPopup({
          title: "REINSTATE ENGELLENDİ — ODA OUT OF ORDER (OOO)",
          message: `Oda ${targetRes.roomNumber} şu anda OUT OF ORDER (OOO) durumunda olduğu için REINSTATE yapılamaz. Önce odayı satışa açın.`,
        });
        return;
      }
    }

    setIsReinstatingCheckOut(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "reservations", targetRes.id), {
        lifecycle: "INHOUSE",
        checkedOutAt: deleteField(),
        checkedOutBusinessDate: deleteField(),
        updatedAt: serverTimestamp(),
      });

      if (targetRes.roomNumber && rooms.some((rm) => rm.roomNumber === targetRes.roomNumber)) {
        batch.update(doc(db, "rooms", targetRes.roomNumber), {
          checkoutAlertPending: false,
          updatedAt: serverTimestamp(),
        });
      }

      const audId = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, "audit_logs", audId), {
        id: audId,
        action: "CHECKOUT_REINSTATE",
        module: "CHECKED_OUT",
        targetId: targetRes.resCode,
        details: `Check-Out Geri Alındı (REINSTATE) -> INHOUSE ve RACK'a döndürüldü (Oda ${targetRes.roomNumber || "-"} · ${targetRes.firstName} ${targetRes.lastName})`,
        performedBy: currentUser.email || USER_ROLES[currentUserRole].shortLabel,
        performedByRole: currentUserRole,
        businessDate: systemToday,
        timestamp: formatNowTimestamp(systemToday),
        createdAtMs: Date.now(),
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      setReinstateConfirmTarget(null);
      closeRackCardImmediately();
      setBannerMsg({
        type: "info",
        text: `Oda ${targetRes.roomNumber || "-"} (${targetRes.firstName} ${targetRes.lastName} · ${targetRes.resCode}) REINSTATE edildi -> INHOUSE ve RACK modülüne döndürüldü.`,
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "REINSTATE işlemi Firestore'a yazılamadı.",
      });
      handleFirestoreError(err, OperationType.WRITE, `reservations/${targetRes.id}`);
    } finally {
      setIsReinstatingCheckOut(false);
    }
  };

  const handleSaveRackOperationDraft = async () => {
    if (
      !currentUser ||
      !rackOperationDraft ||
      !initialOperationSnapshot ||
      isSavingRackOperation ||
      isRevertingRackOperation
    ) {
      return;
    }

    const rm = rackOperationDraft.room;
    const g = rackOperationDraft.guest;
    const cleanTeknik = sanitizeRoomNoteEntries(rackOperationDraft.roomNotes.teknikNotes);
    const cleanHk = sanitizeRoomNoteEntries(rackOperationDraft.roomNotes.hkNotes);
    const cleanResepsiyon = sanitizeRoomNoteEntries(
      rackOperationDraft.roomNotes.resepsiyonNotes
    );
    const totalNotesCount =
      cleanTeknik.length + cleanHk.length + cleanResepsiyon.length;

    setIsSavingRackOperation(true);
    try {
      const batch = writeBatch(db);

      batch.update(doc(db, "rooms", rm.roomNumber), {
        physicalStatus: rm.physicalStatus,
        physicalStatusReason:
          rm.physicalStatus === "AVAILABLE" ? "" : rm.physicalStatusReason || "",
        isDirty: Boolean(rm.isDirty),
        checkoutAlertPending: Boolean(rm.checkoutAlertPending),
        isLocked: Boolean(rm.isLocked),
        lockedBy: rm.isLocked && rm.lockedBy ? rm.lockedBy : deleteField(),
        lockedAt: rm.isLocked && rm.lockedAt ? rm.lockedAt : deleteField(),
        updatedAt: serverTimestamp(),
      });

      if (g) {
        batch.update(doc(db, "reservations", g.id), {
          accommodationType: normalizeAccommodationType(g.accommodationType),
          checkOut: g.checkOut,
          nights: isDayUseAccommodation(g.accommodationType)
            ? Math.max(0, Math.round(g.nights))
            : Math.max(1, Math.round(g.nights)),
          dailyRatesEUR: g.dailyRatesEUR || {},
          extraCharges: g.extraCharges || [],
          totalAmount: Number(g.totalAmount) || 0,
          paidAmount: Number(g.paidAmount) || 0,
          paymentStatus: g.paymentStatus,
          checkInRates: g.checkInRates ? g.checkInRates : deleteField(),
          checkInPayment: g.checkInPayment ? g.checkInPayment : deleteField(),
          upperFolioSplits:
            g.upperFolioSplits && g.upperFolioSplits.length > 0
              ? g.upperFolioSplits
              : deleteField(),
          lowerFolioSplits:
            g.lowerFolioSplits && g.lowerFolioSplits.length > 0
              ? g.lowerFolioSplits
              : deleteField(),
          upperNightSplits:
            g.upperNightSplits && Object.keys(g.upperNightSplits).length > 0
              ? g.upperNightSplits
              : deleteField(),
          checkInPaymentSplitKey: g.checkInPaymentSplitKey
            ? g.checkInPaymentSplitKey
            : deleteField(),
          upperPayments:
            g.upperPayments && g.upperPayments.length > 0
              ? g.upperPayments
              : deleteField(),
          companyFolios:
            g.companyFolios && Object.keys(g.companyFolios).length > 0
              ? g.companyFolios
              : deleteField(),
          guests: g.guests && g.guests.length > 0 ? g.guests : deleteField(),
          extraBed:
            typeof g.extraBed === "number"
              ? g.extraBed > 0
                ? g.extraBed
                : deleteField()
              : g.extraBed
                ? true
                : deleteField(),
          babyCot:
            typeof g.babyCot === "number"
              ? g.babyCot > 0
                ? g.babyCot
                : deleteField()
              : g.babyCot
                ? true
                : deleteField(),
          updatedAt: serverTimestamp(),
        });
      }

      const docExistsNow = roomRequestDocIdsRef.current.has(rm.roomNumber);
      if (totalNotesCount === 0) {
        if (docExistsNow) {
          batch.delete(doc(db, "room_requests", rm.roomNumber));
        }
      } else {
        const synced = buildSyncedRoomRequests(
          cleanTeknik,
          cleanHk,
          cleanResepsiyon
        );
        if (docExistsNow) {
          batch.update(doc(db, "room_requests", rm.roomNumber), {
            teknik: synced.teknik,
            hk: synced.hk,
            resepsiyon: synced.resepsiyon,
            teknikNotes: cleanTeknik,
            hkNotes: cleanHk,
            resepsiyonNotes: cleanResepsiyon,
            teknikCreatedAt:
              synced.teknikCreatedAt !== undefined
                ? synced.teknikCreatedAt
                : deleteField(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(doc(db, "room_requests", rm.roomNumber), {
            roomNumber: rm.roomNumber,
            teknik: synced.teknik,
            hk: synced.hk,
            resepsiyon: synced.resepsiyon,
            teknikNotes: cleanTeknik,
            hkNotes: cleanHk,
            resepsiyonNotes: cleanResepsiyon,
            ...(synced.teknikCreatedAt !== undefined
              ? { teknikCreatedAt: synced.teknikCreatedAt }
              : {}),
            ownerId: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      for (const aud of rackOperationDraft.pendingAuditLogs) {
        const audId = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        batch.set(doc(db, "audit_logs", audId), {
          id: audId,
          action: aud.action,
          module: aud.module,
          targetId: aud.targetId,
          details: aud.details,
          performedBy: currentUser.email || USER_ROLES[currentUserRole].shortLabel,
          performedByRole: currentUserRole,
          businessDate: systemToday,
          timestamp: formatNowTimestamp(systemToday),
          createdAtMs: Date.now(),
          ownerId: currentUser.uid,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();

      if (totalNotesCount === 0) {
        roomRequestDocIdsRef.current.delete(rm.roomNumber);
      } else {
        roomRequestDocIdsRef.current.add(rm.roomNumber);
      }

      if (rackOperationDraft.pendingStatusLogs.length > 0) {
        setRoomStatusLogs((prev) => [
          ...rackOperationDraft.pendingStatusLogs,
          ...prev,
        ]);
      }
      for (const wa of rackOperationDraft.pendingWhatsApps) {
        dispatchWhatsAppNotification(wa);
      }

      const savedRoomNotes = {
        teknikNotes: cleanTeknik,
        hkNotes: cleanHk,
        resepsiyonNotes: cleanResepsiyon,
      };
      setInitialOperationSnapshot({
        roomNumber: rm.roomNumber,
        room: deepCloneRackData(rm),
        guest: g ? deepCloneRackData(g) : null,
        roomNotes: deepCloneRackData(savedRoomNotes),
        hadRoomRequestDoc: totalNotesCount > 0,
      });
      setRackOperationDraft({
        roomNumber: rm.roomNumber,
        room: deepCloneRackData(rm),
        guest: g ? deepCloneRackData(g) : null,
        roomNotes: deepCloneRackData(savedRoomNotes),
        pendingStatusLogs: [],
        pendingAuditLogs: [],
        pendingWhatsApps: [],
        pendingExternalWhatsApps: [],
      });

      setBannerMsg({
        type: "info",
        text: "Değişiklikler ve işlemler başarıyla kaydedildi.",
      });
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Oda operasyon kartı değişiklikleri Firestore'a kaydedilemedi.",
      });
      handleFirestoreError(err, OperationType.WRITE, `rooms/${rm.roomNumber}`);
    } finally {
      setIsSavingRackOperation(false);
    }
  };

  const handleRevertRackOperationDraft = async (options?: { silent?: boolean }) => {
    if (
      !initialOperationSnapshot ||
      !rackOperationDraft ||
      isSavingRackOperation ||
      isRevertingRackOperation
    ) {
      return;
    }

    const snap = initialOperationSnapshot;
    setIsRevertingRackOperation(true);
    try {
      if (currentUser) {
        const batch = writeBatch(db);
        const rm = snap.room;
        batch.update(doc(db, "rooms", rm.roomNumber), {
          physicalStatus: rm.physicalStatus,
          physicalStatusReason:
            rm.physicalStatus === "AVAILABLE" ? "" : rm.physicalStatusReason || "",
          isDirty: Boolean(rm.isDirty),
          checkoutAlertPending: Boolean(rm.checkoutAlertPending),
          isLocked: Boolean(rm.isLocked),
          lockedBy: rm.isLocked && rm.lockedBy ? rm.lockedBy : deleteField(),
          lockedAt: rm.isLocked && rm.lockedAt ? rm.lockedAt : deleteField(),
          updatedAt: serverTimestamp(),
        });

        if (snap.guest) {
          const g = snap.guest;
          batch.update(doc(db, "reservations", g.id), {
            accommodationType: normalizeAccommodationType(g.accommodationType),
            checkOut: g.checkOut,
            nights: isDayUseAccommodation(g.accommodationType)
              ? Math.max(0, Math.round(g.nights))
              : Math.max(1, Math.round(g.nights)),
            dailyRatesEUR: g.dailyRatesEUR || {},
            extraCharges: g.extraCharges || [],
            totalAmount: Number(g.totalAmount) || 0,
            paidAmount: Number(g.paidAmount) || 0,
            paymentStatus: g.paymentStatus,
            checkInRates: g.checkInRates ? g.checkInRates : deleteField(),
            checkInPayment: g.checkInPayment ? g.checkInPayment : deleteField(),
            upperFolioSplits:
              g.upperFolioSplits && g.upperFolioSplits.length > 0
                ? g.upperFolioSplits
                : deleteField(),
            lowerFolioSplits:
              g.lowerFolioSplits && g.lowerFolioSplits.length > 0
                ? g.lowerFolioSplits
                : deleteField(),
            upperNightSplits:
              g.upperNightSplits && Object.keys(g.upperNightSplits).length > 0
                ? g.upperNightSplits
                : deleteField(),
            checkInPaymentSplitKey: g.checkInPaymentSplitKey
              ? g.checkInPaymentSplitKey
              : deleteField(),
            upperPayments:
              g.upperPayments && g.upperPayments.length > 0
                ? g.upperPayments
                : deleteField(),
            companyFolios:
              g.companyFolios && Object.keys(g.companyFolios).length > 0
                ? g.companyFolios
                : deleteField(),
            guests: g.guests && g.guests.length > 0 ? g.guests : deleteField(),
            extraBed:
              typeof g.extraBed === "number"
                ? g.extraBed > 0
                  ? g.extraBed
                  : deleteField()
                : g.extraBed
                  ? true
                  : deleteField(),
            babyCot:
              typeof g.babyCot === "number"
                ? g.babyCot > 0
                  ? g.babyCot
                  : deleteField()
                : g.babyCot
                  ? true
                  : deleteField(),
            updatedAt: serverTimestamp(),
          });
        }

        const cleanTeknik = sanitizeRoomNoteEntries(snap.roomNotes.teknikNotes);
        const cleanHk = sanitizeRoomNoteEntries(snap.roomNotes.hkNotes);
        const cleanResepsiyon = sanitizeRoomNoteEntries(
          snap.roomNotes.resepsiyonNotes
        );
        const totalNotes =
          cleanTeknik.length + cleanHk.length + cleanResepsiyon.length;
        const docExistsNow = roomRequestDocIdsRef.current.has(snap.roomNumber);

        if (totalNotes === 0 || !snap.hadRoomRequestDoc) {
          if (docExistsNow) {
            batch.delete(doc(db, "room_requests", snap.roomNumber));
          }
        } else {
          const synced = buildSyncedRoomRequests(
            cleanTeknik,
            cleanHk,
            cleanResepsiyon
          );
          if (docExistsNow) {
            batch.update(doc(db, "room_requests", snap.roomNumber), {
              teknik: synced.teknik,
              hk: synced.hk,
              resepsiyon: synced.resepsiyon,
              teknikNotes: cleanTeknik,
              hkNotes: cleanHk,
              resepsiyonNotes: cleanResepsiyon,
              teknikCreatedAt:
                synced.teknikCreatedAt !== undefined
                  ? synced.teknikCreatedAt
                  : deleteField(),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(doc(db, "room_requests", snap.roomNumber), {
              roomNumber: snap.roomNumber,
              teknik: synced.teknik,
              hk: synced.hk,
              resepsiyon: synced.resepsiyon,
              teknikNotes: cleanTeknik,
              hkNotes: cleanHk,
              resepsiyonNotes: cleanResepsiyon,
              ...(synced.teknikCreatedAt !== undefined
                ? { teknikCreatedAt: synced.teknikCreatedAt }
                : {}),
              ownerId: currentUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
      }

      setRackOperationDraft({
        roomNumber: snap.roomNumber,
        room: deepCloneRackData(snap.room),
        guest: snap.guest ? deepCloneRackData(snap.guest) : null,
        roomNotes: deepCloneRackData(snap.roomNotes),
        pendingStatusLogs: [],
        pendingAuditLogs: [],
        pendingWhatsApps: [],
        pendingExternalWhatsApps: [],
      });
      if (snap.guest) {
        const g = snap.guest;
        setRackPaymentDrafts((prev) => ({
          ...prev,
          [g.id]: {
            amount: g.checkInPayment ? g.checkInPayment.amount.toFixed(2) : "",
            currency: g.checkInPayment?.currency ?? ("USD" as PaymentCurrency),
          },
        }));
      }
      setPostServiceNote("");
      setPostAmount("");
      setPostFolioBucket("GUEST");
      setEditingSplitPerson(null);
      setDraggingFolioItem(null);
      setDragOverFolioTarget(null);
      setRackSplitPostDrafts({});
      setRackUpperPaymentDrafts({});
      setRackExtraPaymentDrafts({});

      if (!options?.silent) {
        setBannerMsg({
          type: "info",
          text: "Yapılan işlemler geri alındı.",
        });
      }
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Geri alma sırasında Firestore senkronizasyonu başarısız oldu.",
      });
      handleFirestoreError(err, OperationType.WRITE, `rooms/${snap.roomNumber}`);
    } finally {
      setIsRevertingRackOperation(false);
    }
  };

  const handleRequestCloseRackCard = (openResCardAfter?: Reservation | null) => {
    if (hasRackUnsavedChanges) {
      setRackCloseConfirm({ open: true, openResCardAfter: openResCardAfter || null });
      return;
    }
    closeRackCardImmediately(openResCardAfter);
  };

  const openFolioInfoChoiceModal = (
    res: Reservation,
    area: "UPPER" | "LOWER",
    colId: string,
    colLabel: string
  ) => {
    const folioKey = getCompanyFolioKey(area, colId);
    setFolioInfoChoiceModal({
      reservationId: res.id,
      area,
      colId,
      colLabel,
      folioKey,
    });
  };

  const openCompanyFolioModal = (
    res: Reservation,
    area: "UPPER" | "LOWER",
    colId: string,
    colLabel: string,
    entryType: FolioInfoEntryType = "COMPANY"
  ) => {
    const folioKey = getCompanyFolioKey(area, colId);
    const existing = res.companyFolios?.[folioKey];
    setCompanyFolioConfirmOpen(false);
    setCompanyFolioModal({
      entryType,
      reservationId: res.id,
      area,
      colId,
      colLabel,
      folioKey,
      companyName: existing?.companyName || "",
      companyAddress: existing?.companyAddress || "",
      taxNumber: existing?.taxNumber || "",
      companyPhone: existing?.companyPhone || "",
      companyEmail: existing?.companyEmail || "",
      fullName: existing?.fullName || "",
      passportOrIdNo: existing?.passportOrIdNo || "",
      personAddress: existing?.personAddress || "",
      personPhone: existing?.personPhone || "",
      personEmail: existing?.personEmail || "",
      error: null,
    });
  };

  const handleConfirmSaveCompanyFolio = async () => {
    if (!currentUser || !companyFolioModal || isSavingCompanyFolio) return;

    const liveRes =
      (rackOperationDraft?.guest?.id === companyFolioModal.reservationId
        ? rackOperationDraft.guest
        : undefined) ||
      resolvedReservations.find((r) => r.id === companyFolioModal.reservationId);

    if (!liveRes) {
      setCompanyFolioConfirmOpen(false);
      setCompanyFolioModal(null);
      return;
    }

    const prevEntry = liveRes.companyFolios?.[companyFolioModal.folioKey];
    const isPerson = companyFolioModal.entryType === "PERSON";
    const entry: CompanyFolioInfo = {
      entryType: companyFolioModal.entryType,
      companyName: isPerson
        ? prevEntry?.companyName || ""
        : companyFolioModal.companyName.trim(),
      companyAddress: isPerson
        ? prevEntry?.companyAddress || ""
        : companyFolioModal.companyAddress.trim(),
      taxNumber: isPerson
        ? prevEntry?.taxNumber || ""
        : companyFolioModal.taxNumber.trim(),
      companyPhone: isPerson
        ? prevEntry?.companyPhone || ""
        : companyFolioModal.companyPhone.trim(),
      companyEmail: isPerson
        ? prevEntry?.companyEmail || ""
        : companyFolioModal.companyEmail.trim(),
      fullName: isPerson
        ? companyFolioModal.fullName.trim()
        : prevEntry?.fullName || "",
      passportOrIdNo: isPerson
        ? companyFolioModal.passportOrIdNo.trim()
        : prevEntry?.passportOrIdNo || "",
      personAddress: isPerson
        ? companyFolioModal.personAddress.trim()
        : prevEntry?.personAddress || "",
      personPhone: isPerson
        ? companyFolioModal.personPhone.trim()
        : prevEntry?.personPhone || "",
      personEmail: isPerson
        ? companyFolioModal.personEmail.trim()
        : prevEntry?.personEmail || "",
      updatedAt: formatNowTimestamp(systemToday),
    };

    const nextCompanyFolios: Record<string, CompanyFolioInfo> = {
      ...(liveRes.companyFolios || {}),
      [companyFolioModal.folioKey]: entry,
    };

    const summaryTitle = isPerson ? entry.fullName || "" : entry.companyName;
    const auditAction = isPerson ? "PERSON_FOLIO_SAVED" : "COMPANY_FOLIO_SAVED";
    const auditDetails = isPerson
      ? `Gerçek kişi folyo bilgisi kaydedildi: ${summaryTitle} (${companyFolioModal.colLabel})`
      : `Şirket Folyosu kaydedildi: ${summaryTitle} (${companyFolioModal.colLabel})`;

    if (rackModalRoomNumber && rackOperationDraft?.guest?.id === liveRes.id) {
      setRackOperationDraft((prev) =>
        prev && prev.guest && prev.guest.id === liveRes.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                companyFolios: deepCloneRackData(nextCompanyFolios),
              },
              pendingAuditLogs: [
                ...prev.pendingAuditLogs,
                {
                  action: auditAction,
                  module: "INHOUSE_RACK",
                  targetId: `${liveRes.resCode} · ${companyFolioModal.folioKey}`,
                  details: auditDetails,
                },
              ],
            }
          : prev
      );
      setBannerMsg({
        type: "info",
        text: isPerson
          ? `${companyFolioModal.colLabel} için kişi bilgileri kaydedildi (${summaryTitle}). Geri almak için GERİ AL, kalıcı kaydetmek için alt bardaki KAYDET butonunu kullanabilirsiniz.`
          : `${companyFolioModal.colLabel} için şirket bilgileri kaydedildi (${summaryTitle}). Geri almak için GERİ AL, kalıcı kaydetmek için alt bardaki KAYDET butonunu kullanabilirsiniz.`,
      });
      setCompanyFolioConfirmOpen(false);
      setCompanyFolioModal(null);
      return;
    }

    setIsSavingCompanyFolio(true);
    try {
      await updateDoc(doc(db, "reservations", liveRes.id), {
        companyFolios: nextCompanyFolios,
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog({
        action: auditAction,
        module: "INHOUSE_RACK",
        targetId: `${liveRes.resCode} · ${companyFolioModal.folioKey}`,
        details: auditDetails,
      });

      setBannerMsg({
        type: "info",
        text: isPerson
          ? `${companyFolioModal.colLabel} için kişi bilgileri kaydedildi: ${summaryTitle}`
          : `${companyFolioModal.colLabel} için şirket folyosu bilgileri kaydedildi: ${summaryTitle}`,
      });
      setCompanyFolioConfirmOpen(false);
      setCompanyFolioModal(null);
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Folyo bilgileri Firestore'a kaydedilemedi.",
      });
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${liveRes.id}`);
    } finally {
      setIsSavingCompanyFolio(false);
    }
  };

  const handlePersistRoomGuests = async (
    reservationId: string,
    nextGuests: RoomGuestProfile[]
  ): Promise<boolean> => {
    if (!currentUser) return false;
    try {
      await updateDoc(doc(db, "reservations", reservationId), {
        guests: nextGuests.length > 0 ? nextGuests : deleteField(),
        updatedAt: serverTimestamp(),
      });

      const clonedGuests = deepCloneRackData(nextGuests);
      setInitialOperationSnapshot((prev) =>
        prev && prev.guest && prev.guest.id === reservationId
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                guests: nextGuests.length > 0 ? deepCloneRackData(clonedGuests) : undefined,
              },
            }
          : prev
      );
      setRackOperationDraft((prev) =>
        prev && prev.guest && prev.guest.id === reservationId
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                guests: nextGuests.length > 0 ? deepCloneRackData(clonedGuests) : undefined,
              },
            }
          : prev
      );
      return true;
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: "Misafir profil bilgileri Firestore'a kaydedilemedi.",
      });
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservationId}`);
      return false;
    }
  };

  const isDateLockedByEod = (dateISO: string): boolean => {
    if (!dateISO) return false;
    return eodReports.some(
      (rep) => rep.businessDate >= dateISO && rep.businessDate < systemToday
    );
  };

  // INHOUSE / RACK -> MİSAFİR FOLYOSUNA EKSTRA HİZMET & BEDEL POST ETME
  const handlePostRoomCharge = async (
    reservation: Reservation,
    serviceNoteInput: string,
    amountInput: string,
    folioBucketOverride?: "GUEST" | "COMPANY",
    splitOwnerOverride = "MAIN"
  ) => {
    if (isDateLockedByEod(reservation.checkIn)) {
      setErrorPopup({
        title: "GÜN SONU KİLİDİ — GEÇMİŞ TARİHLİ İŞLEM ENGELLENDİ",
        message: `Bu rezervasyonun ait olduğu dönem için Night Audit (End-of-Day) kapatılması yapılmıştır. Kilitli defterlere (Immutable Ledgers) yeni harcama eklenemez.`,
      });
      return;
    }

    const trimmedNote = serviceNoteInput.trim();
    const numericAmount = Math.round(Number(amountInput));

    if (!trimmedNote) {
      setErrorPopup({
        title: "HİZMET - PORT ALANI BOŞ BIRAKILAMAZ",
        message: "Lütfen POST edilecek hizmet veya harcama açıklamasını girin (örn: LAUNDRY HİZMETİ).",
      });
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorPopup({
        title: "GEÇERSİZ BEDEL",
        message: "Lütfen POST işlemi için 0 TL'den büyük geçerli bir bedel girin (örn: 2400 veya 3600).",
      });
      return;
    }

    const roleCfg = USER_ROLES[currentUserRole];
    const bucket = folioBucketOverride || postFolioBucket;
    const newEntry: FolioPostEntry = {
      id: `POST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serviceNote: trimmedNote.toLocaleUpperCase("tr-TR"),
      amount: numericAmount,
      postedAt: formatNowTimestamp(systemToday),
      postedBy: roleCfg.shortLabel,
      folioBucket: bucket,
      splitOwner: splitOwnerOverride,
    };

    const nextTotal = reservation.totalAmount + numericAmount;
    const nextPaymentStatus: PaymentStatus =
      reservation.paidAmount >= nextTotal && nextTotal > 0
        ? "ODENDI"
        : reservation.paidAmount > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";
    const nextRemaining = Math.max(0, nextTotal - reservation.paidAmount);
    const nextCharges = [...(reservation.extraCharges || []), newEntry];
    const resPath = `reservations/${reservation.id}`;

    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      let waPayload:
        | {
            group: WhatsAppTargetGroup;
            roomNumber?: string;
            title: string;
            message: string;
            resCode?: string;
            guestName?: string;
          }
        | undefined;
      const noteLower = trimmedNote.toLocaleLowerCase("tr-TR");
      const isLaundry = /(?:laundry|çamaşır|yıkama|ütü|kuru temizleme)/i.test(noteLower);
      const isFbOrMinibar = /(?:minibar|yemek|içecek|kahvaltı|restaurant|bar|su|kola|kahve|çay|f&b|oda servisi)/i.test(noteLower);
      if (isLaundry) {
        waPayload = {
          group: "HK_GRUBU",
          roomNumber: reservation.roomNumber || undefined,
          title: "ÇAMAŞIRHANE (LAUNDRY) HİZMETİ",
          message: `${trimmedNote} — Tutar: ${numericAmount.toLocaleString("tr-TR")} TL`,
          resCode: reservation.resCode,
          guestName: `${reservation.firstName} ${reservation.lastName}`,
        };
      } else if (isFbOrMinibar) {
        waPayload = {
          group: "FB_GRUBU",
          roomNumber: reservation.roomNumber || undefined,
          title: "F&B / MİNİBAR HİZMETİ",
          message: `${trimmedNote} — Tutar: ${numericAmount.toLocaleString("tr-TR")} TL`,
          resCode: reservation.resCode,
          guestName: `${reservation.firstName} ${reservation.lastName}`,
        };
      }

      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                extraCharges: nextCharges,
                totalAmount: nextTotal,
                paymentStatus: nextPaymentStatus,
              },
              pendingWhatsApps: waPayload
                ? [...prev.pendingWhatsApps, waPayload]
                : prev.pendingWhatsApps,
            }
          : prev
      );

      if (splitOwnerOverride === "MAIN") {
        setPostServiceNote("");
        setPostAmount("");
      } else {
        setRackSplitPostDrafts((prev) => ({
          ...prev,
          [`${reservation.id}:${splitOwnerOverride}`]: { note: "", amount: "" },
        }));
      }
      return;
    }

    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        extraCharges: nextCharges,
        totalAmount: nextTotal,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      if (splitOwnerOverride === "MAIN") {
        setPostServiceNote("");
        setPostAmount("");
      } else {
        setRackSplitPostDrafts((prev) => ({
          ...prev,
          [`${reservation.id}:${splitOwnerOverride}`]: { note: "", amount: "" },
        }));
      }

      const noteLower = trimmedNote.toLocaleLowerCase("tr-TR");
      const isLaundry = /(?:laundry|çamaşır|yıkama|ütü|kuru temizleme)/i.test(noteLower);
      const isFbOrMinibar = /(?:minibar|yemek|içecek|kahvaltı|restaurant|bar|su|kola|kahve|çay|f&b|oda servisi)/i.test(noteLower);

      if (isLaundry) {
        dispatchWhatsAppNotification({
          group: "HK_GRUBU",
          roomNumber: reservation.roomNumber || undefined,
          title: "ÇAMAŞIRHANE (LAUNDRY) HİZMETİ",
          message: `${trimmedNote} — Tutar: ${numericAmount.toLocaleString("tr-TR")} TL`,
          resCode: reservation.resCode,
          guestName: `${reservation.firstName} ${reservation.lastName}`,
        });
      } else if (isFbOrMinibar) {
        dispatchWhatsAppNotification({
          group: "FB_GRUBU",
          roomNumber: reservation.roomNumber || undefined,
          title: "F&B / MİNİBAR HİZMETİ",
          message: `${trimmedNote} — Tutar: ${numericAmount.toLocaleString("tr-TR")} TL`,
          resCode: reservation.resCode,
          guestName: `${reservation.firstName} ${reservation.lastName}`,
        });
      }

      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) [${bucket === "COMPANY" ? "ŞİRKET" : "MİSAFİR"}] folyosuna "${newEntry.serviceNote}" (+${numericAmount.toLocaleString("tr-TR")} TL) POST edildi. Çıkışta ödenecek kalan tutar: ${nextRemaining.toLocaleString("tr-TR")} TL.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "POST harcaması Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const getEffectiveCheckInRatesForRes = (res: Reservation): LockedExchangeRates => {
    if (res.checkInRates) return res.checkInRates;
    const activeMap = computeActiveRatesMap(tcmbRatesTable, activeRateType);
    const rateBasisLabel = activeRateType === "FOREX_BUYING" ? "Alış" : "Satış";
    return {
      TRY: 1,
      EUR: Math.min(10000, Math.max(0.0001, Number(activeMap.EUR.toFixed(4)))),
      USD: Math.min(10000, Math.max(0.0001, Number(activeMap.USD.toFixed(4)))),
      GBP: Math.min(10000, Math.max(0.0001, Number(activeMap.GBP.toFixed(4)))),
      lockedDate: res.checkIn,
      bulletinDate: (ratesMeta.bulletinDate || formatTrDate(res.checkIn)).slice(0, 64),
      source: `${ratesMeta.source === "MANUEL" ? "MANUEL" : "TCMB"} (${rateBasisLabel})`.slice(
        0,
        32
      ),
    };
  };

  // INHOUSE / RACK -> CHECK-IN GÜNÜ DÖVİZ / TL ÖDEMESİNİ KİLİTLİ KURLA FIRESTORE'A KAYDET
  const handleSaveRackCheckInPayment = async (reservation: Reservation) => {
    if (!currentUser || savingRackPaymentId) return;
    const draft = rackPaymentDrafts[reservation.id] ?? {
      amount: reservation.checkInPayment ? String(reservation.checkInPayment.amount) : "",
      currency: reservation.checkInPayment?.currency ?? ("USD" as PaymentCurrency),
    };
    const numericAmount = Number(Number(draft.amount).toFixed(2));
    if (!draft.amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorPopup({
        title: "GEÇERSİZ ÖDEME MİKTARI",
        message: `Oda ${reservation.roomNumber || "—"} için Check-In günü ödeme tutarını 0'dan büyük bir değer olarak girin (örn: 1200.00).`,
      });
      return;
    }

    const currency = draft.currency;
    const lockedRates = getEffectiveCheckInRatesForRes(reservation);
    const lockedRate =
      currency === "TRY"
        ? 1
        : Math.min(10000, Math.max(0.0001, Number(lockedRates[currency].toFixed(4))));
    const tlAmount = Number((numericAmount * lockedRate).toFixed(2));

    const prevCheckInTl = reservation.checkInPayment?.tlAmount ?? 0;
    const basePriorPaid = Math.max(0, Number((reservation.paidAmount - prevCheckInTl).toFixed(2)));
    const nextPaidAmount = Number((basePriorPaid + tlAmount).toFixed(2));
    const nextPaymentStatus: PaymentStatus =
      nextPaidAmount >= reservation.totalAmount && reservation.totalAmount > 0
        ? "ODENDI"
        : nextPaidAmount > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";

    const roleCfg = USER_ROLES[currentUserRole];
    const checkInPaymentPayload: CheckInPaymentEntry = {
      amount: numericAmount,
      currency,
      lockedRate,
      tlAmount,
      lockedDate: lockedRates.lockedDate,
      savedAt: formatNowTimestamp(systemToday).slice(0, 64),
      savedBy: roleCfg.shortLabel.slice(0, 64),
    };

    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                checkInPayment: checkInPaymentPayload,
                checkInRates: lockedRates,
                paidAmount: nextPaidAmount,
                paymentStatus: nextPaymentStatus,
              },
            }
          : prev
      );
      setRackPaymentDrafts((prev) => ({
        ...prev,
        [reservation.id]: {
          amount: numericAmount.toFixed(2),
          currency,
        },
      }));
      return;
    }

    const resPath = `reservations/${reservation.id}`;
    setSavingRackPaymentId(reservation.id);
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        checkInPayment: checkInPaymentPayload,
        checkInRates: lockedRates,
        paidAmount: nextPaidAmount,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      setRackPaymentDrafts((prev) => ({
        ...prev,
        [reservation.id]: {
          amount: numericAmount.toFixed(2),
          currency,
        },
      }));

      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) Check-In ödemesi kaydedildi: ${formatForeignCurrencyValue(
          numericAmount,
          currency
        )} = ${tlAmount.toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} TL (${formatTrDate(lockedRates.lockedDate)} kuru ${lockedRate.toFixed(4)} TL ile kilitlendi).`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Check-In ödemesi Firestore'a kaydedilemedi." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    } finally {
      setSavingRackPaymentId(null);
    }
  };

  const handleSaveRackExtraPayment = async (
    reservation: Reservation,
    splitOwner = "MAIN"
  ) => {
    if (!currentUser || savingExtraPaymentId) return;
    const draftKey = `${reservation.id}:${splitOwner}`;
    const draft = rackExtraPaymentDrafts[draftKey] ??
      (splitOwner === "MAIN" ? rackExtraPaymentDrafts[reservation.id] : undefined) ?? {
        amount: "",
        currency: "EUR" as PaymentCurrency,
      };
    const numericAmount = Number(Number(draft.amount).toFixed(2));
    if (!draft.amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorPopup({
        title: "GEÇERSİZ EK ÖDEME MİKTARI",
        message: `Oda ${reservation.roomNumber || "—"} için ek ödeme tutarını 0'dan büyük bir değer olarak girin (örn: 500.00).`,
      });
      return;
    }

    const currency = draft.currency;
    const lockedRates = getEffectiveCheckInRatesForRes(reservation);
    const lockedRate =
      currency === "TRY"
        ? 1
        : Math.min(10000, Math.max(0.0001, Number(lockedRates[currency].toFixed(4))));
    const tlAmount = Number((numericAmount * lockedRate).toFixed(2));

    const roleCfg = USER_ROLES[currentUserRole];
    const currencySymbol = currency === "EUR" ? "€" : currency === "USD" ? "$" : "TL";
    const paymentEntry: FolioPostEntry = {
      id: `POST-PAY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serviceNote: `EK ÖDEME (-${numericAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol})`.toLocaleUpperCase("tr-TR"),
      amount: -tlAmount,
      postedAt: formatNowTimestamp(systemToday),
      postedBy: roleCfg.shortLabel,
      isPayment: true,
      splitOwner,
    };

    const nextPaidAmount = Number((reservation.paidAmount + tlAmount).toFixed(2));
    const nextCharges = [...(reservation.extraCharges || []), paymentEntry];
    const nextPaymentStatus: PaymentStatus =
      nextPaidAmount >= reservation.totalAmount && reservation.totalAmount > 0
        ? "ODENDI"
        : nextPaidAmount > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";

    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                extraCharges: nextCharges,
                paidAmount: nextPaidAmount,
                paymentStatus: nextPaymentStatus,
              },
            }
          : prev
      );
      setRackExtraPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: {
          amount: "",
          currency: "EUR",
        },
        ...(splitOwner === "MAIN" ? { [reservation.id]: { amount: "", currency: "EUR" } } : {}),
      }));
      return;
    }

    const resPath = `reservations/${reservation.id}`;
    setSavingExtraPaymentId(reservation.id);
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        extraCharges: nextCharges,
        paidAmount: nextPaidAmount,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      setRackExtraPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: {
          amount: "",
          currency: "EUR",
        },
        ...(splitOwner === "MAIN" ? { [reservation.id]: { amount: "", currency: "EUR" } } : {}),
      }));

      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) için ek ödeme alındı: -${numericAmount.toLocaleString(
          "tr-TR",
          { minimumFractionDigits: 2 }
        )} ${currencySymbol} = -${tlAmount.toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} TL.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Ek ödeme Firestore'a kaydedilemedi." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    } finally {
      setSavingExtraPaymentId(null);
    }
  };

  // SPLIT FOLIO (HESAP BÖLME) İŞLEMLERİ
  const handleAddSplitPerson = async (
    reservation: Reservation,
    area: "UPPER" | "LOWER"
  ) => {
    if (!currentUser) return;
    const field = area === "UPPER" ? "upperFolioSplits" : "lowerFolioSplits";
    const currentList = (area === "UPPER" ? reservation.upperFolioSplits : reservation.lowerFolioSplits) || [];
    const existingNums = new Set(
      currentList.map((s) => {
        const m = s.id.match(/^P(\d+)$/);
        return m ? Number(m[1]) : 0;
      })
    );
    let nextNum = 2;
    while (existingNums.has(nextNum)) {
      nextNum += 1;
    }
    const newPerson: FolioSplitPerson = {
      id: `P${nextNum}`,
      label: `${nextNum}. KİŞİ`,
    };
    const nextList = [...currentList, newPerson];
    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                [field]: nextList,
              },
            }
          : prev
      );
      return;
    }
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        [field]: nextList,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Yeni kişi folyo sütunu oluşturulamadı." });
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservation.id}`);
    }
  };

  const handleRenameSplitPerson = async (
    reservation: Reservation,
    area: "UPPER" | "LOWER",
    splitId: string,
    nextLabel: string
  ) => {
    if (!currentUser) return;
    const trimmed = nextLabel.trim().slice(0, 40);
    if (!trimmed) {
      setEditingSplitPerson(null);
      return;
    }
    const field = area === "UPPER" ? "upperFolioSplits" : "lowerFolioSplits";
    const currentList = (area === "UPPER" ? reservation.upperFolioSplits : reservation.lowerFolioSplits) || [];
    const nextList = currentList.map((s) =>
      s.id === splitId ? { ...s, label: trimmed.toLocaleUpperCase("tr-TR") } : s
    );
    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                [field]: nextList,
              },
            }
          : prev
      );
      setEditingSplitPerson(null);
      return;
    }
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        [field]: nextList,
        updatedAt: serverTimestamp(),
      });
      setEditingSplitPerson(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservation.id}`);
    }
  };

  const handleRemoveSplitPerson = async (
    reservation: Reservation,
    area: "UPPER" | "LOWER",
    splitId: string
  ) => {
    if (!currentUser) return;
    const field = area === "UPPER" ? "upperFolioSplits" : "lowerFolioSplits";
    const currentList = (area === "UPPER" ? reservation.upperFolioSplits : reservation.lowerFolioSplits) || [];
    const nextList = currentList.filter((s) => s.id !== splitId);
    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                [field]: nextList,
              },
            }
          : prev
      );
      return;
    }
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        [field]: nextList,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservation.id}`);
    }
  };

  const handleMoveFolioItemSplit = async (
    reservation: Reservation,
    payload: NonNullable<typeof draggingFolioItem>,
    targetSplitId: string
  ) => {
    if (!currentUser || payload.fromSplitId === targetSplitId) return;
    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) => {
        if (!prev || prev.guest?.id !== reservation.id) return prev;
        const g = prev.guest;
        if (payload.area === "UPPER" && payload.kind === "NIGHT") {
          return {
            ...prev,
            guest: {
              ...g,
              upperNightSplits: {
                ...(g.upperNightSplits || {}),
                [payload.dateISO]: targetSplitId,
              },
            },
          };
        }
        if (payload.area === "UPPER" && payload.kind === "CHECKIN_PAYMENT") {
          return {
            ...prev,
            guest: {
              ...g,
              checkInPaymentSplitKey: targetSplitId,
            },
          };
        }
        if (payload.area === "UPPER" && payload.kind === "UPPER_PAYMENT") {
          return {
            ...prev,
            guest: {
              ...g,
              upperPayments: (g.upperPayments || []).map((p) =>
                p.id === payload.paymentId ? { ...p, splitOwner: targetSplitId } : p
              ),
            },
          };
        }
        if (payload.area === "LOWER" && payload.kind === "EXTRA_CHARGE") {
          return {
            ...prev,
            guest: {
              ...g,
              extraCharges: (g.extraCharges || []).map((entry) =>
                entry.id === payload.chargeId ? { ...entry, splitOwner: targetSplitId } : entry
              ),
            },
          };
        }
        return prev;
      });
      return;
    }

    const resPath = `reservations/${reservation.id}`;
    try {
      if (payload.area === "UPPER" && payload.kind === "NIGHT") {
        const nextNightSplits: Record<string, string> = {
          ...(reservation.upperNightSplits || {}),
          [payload.dateISO]: targetSplitId,
        };
        await updateDoc(doc(db, "reservations", reservation.id), {
          upperNightSplits: nextNightSplits,
          updatedAt: serverTimestamp(),
        });
      } else if (payload.area === "UPPER" && payload.kind === "CHECKIN_PAYMENT") {
        await updateDoc(doc(db, "reservations", reservation.id), {
          checkInPaymentSplitKey: targetSplitId,
          updatedAt: serverTimestamp(),
        });
      } else if (payload.area === "UPPER" && payload.kind === "UPPER_PAYMENT") {
        const nextUpperPayments = (reservation.upperPayments || []).map((p) =>
          p.id === payload.paymentId ? { ...p, splitOwner: targetSplitId } : p
        );
        await updateDoc(doc(db, "reservations", reservation.id), {
          upperPayments: nextUpperPayments,
          updatedAt: serverTimestamp(),
        });
      } else if (payload.area === "LOWER" && payload.kind === "EXTRA_CHARGE") {
        const nextExtraCharges = (reservation.extraCharges || []).map((entry) =>
          entry.id === payload.chargeId ? { ...entry, splitOwner: targetSplitId } : entry
        );
        await updateDoc(doc(db, "reservations", reservation.id), {
          extraCharges: nextExtraCharges,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      setBannerMsg({ type: "error", text: "Folyo kalemi taşınamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const handleSaveRackUpperSplitPayment = async (
    reservation: Reservation,
    splitId: string
  ) => {
    if (!currentUser || savingRackPaymentId) return;
    const draftKey = `${reservation.id}:${splitId}`;
    const draft = rackUpperPaymentDrafts[draftKey] ?? {
      amount: "",
      currency: "EUR" as PaymentCurrency,
    };
    const numericAmount = Number(Number(draft.amount).toFixed(2));
    if (!draft.amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorPopup({
        title: "GEÇERSİZ ÖDEME MİKTARI",
        message: `Oda ${reservation.roomNumber || "—"} için ödeme tutarını 0'dan büyük bir değer olarak girin.`,
      });
      return;
    }

    const currency = draft.currency;
    const lockedRates = getEffectiveCheckInRatesForRes(reservation);
    const lockedRate =
      currency === "TRY"
        ? 1
        : Math.min(10000, Math.max(0.0001, Number(lockedRates[currency].toFixed(4))));
    const tlAmount = Number((numericAmount * lockedRate).toFixed(2));

    const roleCfg = USER_ROLES[currentUserRole];
    const newUpperPay: UpperFolioPaymentEntry = {
      id: `UPAY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amount: numericAmount,
      currency,
      lockedRate,
      tlAmount,
      lockedDate: lockedRates.lockedDate,
      savedAt: formatNowTimestamp(systemToday).slice(0, 64),
      savedBy: roleCfg.shortLabel.slice(0, 64),
      splitOwner: splitId,
    };

    const nextUpperPayments = [...(reservation.upperPayments || []), newUpperPay];
    const nextPaidAmount = Number((reservation.paidAmount + tlAmount).toFixed(2));
    const nextPaymentStatus: PaymentStatus =
      nextPaidAmount >= reservation.totalAmount && reservation.totalAmount > 0
        ? "ODENDI"
        : nextPaidAmount > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";

    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                upperPayments: nextUpperPayments,
                checkInRates: lockedRates,
                paidAmount: nextPaidAmount,
                paymentStatus: nextPaymentStatus,
              },
            }
          : prev
      );
      setRackUpperPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: { amount: "", currency },
      }));
      return;
    }

    const resPath = `reservations/${reservation.id}`;
    setSavingRackPaymentId(reservation.id);
    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        upperPayments: nextUpperPayments,
        checkInRates: lockedRates,
        paidAmount: nextPaidAmount,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });

      setRackUpperPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: { amount: "", currency },
      }));

      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} Üst Folyo ödemesi kaydedildi: ${formatForeignCurrencyValue(
          numericAmount,
          currency
        )} (-${tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL).`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Üst folyo ödemesi Firestore'a kaydedilemedi." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    } finally {
      setSavingRackPaymentId(null);
    }
  };

  const handleVoidRoomCharge = async (
    reservation: Reservation,
    chargeId: string,
    reason: string
  ) => {
    if (!activeRolePerms.canVoidFolioPost) {
      setErrorPopup({
        title: "YETKİ HATASI — FOLYO VOID ENGELLENDİ",
        message: `${USER_ROLES[currentUserRole].label} rolünün POST / Tahsilat kaydı VOID etme yetkisi bulunmuyor.`,
      });
      return;
    }
    const target = (reservation.extraCharges || []).find((c) => c.id === chargeId);
    if (!target || target.voided) return;
    const roleCfg = USER_ROLES[currentUserRole];
    const nowTs = formatNowTimestamp(systemToday);

    const nextCharges = (reservation.extraCharges || []).map((c) =>
      c.id === chargeId
        ? {
            ...c,
            voided: true,
            voidReason: reason.trim() || "Operasyonel İptal",
            voidedAt: nowTs,
            voidedBy: roleCfg.shortLabel,
          }
        : c
    );
    const nextTotal = target.isPayment
      ? reservation.totalAmount
      : Math.max(0, reservation.totalAmount - target.amount);
    const nextPaid = target.isPayment
      ? Math.max(0, reservation.paidAmount - Math.abs(target.amount))
      : reservation.paidAmount;
    const nextPaymentStatus: PaymentStatus =
      nextPaid >= nextTotal && nextTotal > 0
        ? "ODENDI"
        : nextPaid > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";

    if (
      rackModalRoomNumber &&
      rackOperationDraft?.guest?.id === reservation.id
    ) {
      setRackOperationDraft((prev) =>
        prev && prev.guest?.id === reservation.id
          ? {
              ...prev,
              guest: {
                ...prev.guest,
                extraCharges: nextCharges,
                totalAmount: nextTotal,
                paidAmount: nextPaid,
                paymentStatus: nextPaymentStatus,
              },
              pendingAuditLogs: [
                ...prev.pendingAuditLogs,
                {
                  action: "FOLIO_VOID",
                  module: "ALT_FOLYO",
                  targetId: reservation.roomNumber || reservation.resCode,
                  details: `${target.serviceNote} (${target.amount} TL) VOID — Sebep: ${reason.trim() || "Operasyonel İptal"}`,
                },
              ],
            }
          : prev
      );
      setVoidModalTarget(null);
      setVoidReasonDraft("");
      return;
    }

    const resPath = `reservations/${reservation.id}`;

    try {
      await updateDoc(doc(db, "reservations", reservation.id), {
        extraCharges: nextCharges,
        totalAmount: nextTotal,
        paidAmount: nextPaid,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: "FOLIO_VOID",
        module: "ALT_FOLYO",
        targetId: reservation.roomNumber || reservation.resCode,
        details: `${target.serviceNote} (${target.amount} TL) VOID — Sebep: ${reason.trim() || "Operasyonel İptal"}`,
      });
      setVoidModalTarget(null);
      setVoidReasonDraft("");
      setBannerMsg({
        type: "info",
        text: `Oda ${reservation.roomNumber} "${target.serviceNote}" kaydı VOID edildi (Audit Log kaydedildi).`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "VOID işlemi Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.UPDATE, resPath);
    }
  };

  const sanitizeRoomNoteEntries = (entries: RoomNoteEntry[]): RoomNoteEntry[] =>
    entries.map((entry) => ({
      id: entry.id,
      text: entry.text,
      createdAt: entry.createdAt,
      solved: Boolean(entry.solved),
      ...(entry.solved && typeof entry.solvedAt === "number"
        ? { solvedAt: entry.solvedAt }
        : {}),
      ...(typeof entry.wakeupTime === "string" &&
      /^([01]\d|2[0-3]):([0-5]\d)$/.test(entry.wakeupTime)
        ? { wakeupTime: entry.wakeupTime }
        : {}),
      ...(typeof entry.wakeupAcknowledgedAt === "number" &&
      Number.isFinite(entry.wakeupAcknowledgedAt)
        ? { wakeupAcknowledgedAt: entry.wakeupAcknowledgedAt }
        : {}),
    }));

  const persistRoomNotesLists = async (
    roomNumber: string,
    teknikNotes: RoomNoteEntry[],
    hkNotes: RoomNoteEntry[],
    resepsiyonNotes: RoomNoteEntry[]
  ) => {
    if (!currentUser) return;
    const cleanTeknik = sanitizeRoomNoteEntries(teknikNotes);
    const cleanHk = sanitizeRoomNoteEntries(hkNotes);
    const cleanResepsiyon = sanitizeRoomNoteEntries(resepsiyonNotes);
    const totalCount =
      cleanTeknik.length + cleanHk.length + cleanResepsiyon.length;

    if (totalCount === 0) {
      if (roomRequestDocIdsRef.current.has(roomNumber)) {
        await deleteDoc(doc(db, "room_requests", roomNumber));
      }
      return;
    }

    const synced = buildSyncedRoomRequests(
      cleanTeknik,
      cleanHk,
      cleanResepsiyon
    );

    if (roomRequestDocIdsRef.current.has(roomNumber)) {
      await updateDoc(doc(db, "room_requests", roomNumber), {
        teknik: synced.teknik,
        hk: synced.hk,
        resepsiyon: synced.resepsiyon,
        teknikNotes: cleanTeknik,
        hkNotes: cleanHk,
        resepsiyonNotes: cleanResepsiyon,
        teknikCreatedAt:
          synced.teknikCreatedAt !== undefined
            ? synced.teknikCreatedAt
            : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, "room_requests", roomNumber), {
        roomNumber,
        teknik: synced.teknik,
        hk: synced.hk,
        resepsiyon: synced.resepsiyon,
        teknikNotes: cleanTeknik,
        hkNotes: cleanHk,
        resepsiyonNotes: cleanResepsiyon,
        ...(synced.teknikCreatedAt !== undefined
          ? { teknikCreatedAt: synced.teknikCreatedAt }
          : {}),
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const getRoomNoteListsForRoom = (roomNumber: string) => {
    const current = roomRequests[roomNumber] || {
      teknik: "",
      hk: "",
      resepsiyon: "",
    };
    const now = Date.now();
    return {
      teknikNotes:
        current.teknikNotes ??
        parseRoomNoteList(
          undefined,
          current.teknik,
          current.teknikCreatedAt || now,
          "teknik"
        ),
      hkNotes:
        current.hkNotes ??
        parseRoomNoteList(undefined, current.hk, now, "hk"),
      resepsiyonNotes:
        current.resepsiyonNotes ??
        parseRoomNoteList(undefined, current.resepsiyon, now, "resepsiyon"),
    };
  };

  const appendArchiveRoomRequestToBatch = (
    batch: ReturnType<typeof writeBatch>,
    res: Reservation,
    checkedOutAtTime: string
  ) => {
    if (!currentUser || !res.roomNumber) return;
    const rmNo = res.roomNumber;
    const lists = getRoomNoteListsForRoom(rmNo);
    const hasNotes =
      lists.teknikNotes.length > 0 ||
      lists.hkNotes.length > 0 ||
      lists.resepsiyonNotes.length > 0;
    const hasDoc = roomRequestDocIdsRef.current.has(rmNo);

    if (hasNotes) {
      const archiveId = `REQ-ARCH-${rmNo}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      batch.set(doc(db, "archived_room_requests", archiveId), {
        id: archiveId,
        roomNumber: rmNo,
        reservationId: res.id,
        resCode: res.resCode,
        guestName: `${res.firstName} ${res.lastName}`.trim().slice(0, 120),
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        checkedOutAt: checkedOutAtTime,
        businessDate: systemToday,
        teknikNotes: sanitizeRoomNoteEntries(lists.teknikNotes),
        hkNotes: sanitizeRoomNoteEntries(lists.hkNotes),
        resepsiyonNotes: sanitizeRoomNoteEntries(lists.resepsiyonNotes),
        archivedAtMs: Date.now(),
        ownerId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (hasDoc || hasNotes) {
      batch.delete(doc(db, "room_requests", rmNo));
    }
  };

  const saveRoomNoteForRoom = async (
    roomNumber: string,
    type: RoomRequestDepartment,
    val: string,
    explicitWakeupTime?: string,
    options?: { immediateWhatsApp?: boolean }
  ): Promise<boolean> => {
    if (!roomNumber || !currentUser) return false;
    const isInRackDraft =
      rackModalRoomNumber === roomNumber &&
      rackOperationDraft?.roomNumber === roomNumber;
    const hasInhouseGuest = isInRackDraft
      ? Boolean(rackOperationDraft.guest)
      : reservations.some(
          (r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber
        );
    if (!hasInhouseGuest) {
      setBannerMsg({
        type: "error",
        text: `Oda ${roomNumber} şu anda aktif olarak konaklamıyor (Boş / Check-Out). Talepler yalnızca konaklayan odalar için oluşturulabilir.`,
      });
      return false;
    }
    const reqPath = `room_requests/${roomNumber}`;
    let trimmedVal = val.trim();
    const cleanExplicitTime = (explicitWakeupTime || "").trim();
    const validExplicitTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(cleanExplicitTime)
      ? cleanExplicitTime
      : "";
    if (!trimmedVal && validExplicitTime) {
      trimmedVal = `${validExplicitTime} uyandırma servisi talebi`;
    }
    if (!trimmedVal) return false;
    if (
      validExplicitTime &&
      !trimmedVal.includes(validExplicitTime) &&
      !/(?:uyand[ıi]r|wake[\s-]?up|wakeup)/i.test(trimmedVal)
    ) {
      trimmedVal = `${trimmedVal} (${validExplicitTime} uyandırma)`;
    } else if (validExplicitTime && !trimmedVal.includes(validExplicitTime)) {
      trimmedVal = `${validExplicitTime} — ${trimmedVal}`;
    }

    const detectedWakeupTime =
      validExplicitTime || extractWakeupTimeFromNote(trimmedVal) || undefined;

    const lists = isInRackDraft
      ? rackOperationDraft.roomNotes
      : getRoomNoteListsForRoom(roomNumber);
    const noteField = getDeptNotesField(type);
    const newEntry: RoomNoteEntry = {
      id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmedVal.slice(0, 500),
      createdAt: Date.now(),
      solved: false,
      ...(detectedWakeupTime ? { wakeupTime: detectedWakeupTime } : {}),
    };

    const nextLists = {
      ...lists,
      [noteField]: [...lists[noteField], newEntry],
    };

    const targetGrp: WhatsAppTargetGroup =
      type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
    const noteTitle =
      type === "hk"
        ? "HK TALEP / NOTU"
        : type === "teknik"
          ? "TEKNİK TALEP"
          : "RESEPSİYON NOTU / TALEBİ";
    const targetPhone =
      type === "teknik"
        ? whatsappTechPhone || whatsappGroupPhone
        : whatsappGroupPhone;
    const queueGroupId = type === "teknik" ? waSettings.teknikGroupId : type === "hk" ? waSettings.hkGroupId : waSettings.resepsiyonGroupId;
    const queueGuest = reservations.find((r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber);
    const queueMessage = "*[" + noteTitle + "]*\nOda: " + roomNumber + (queueGuest ? " (" + queueGuest.firstName + " " + queueGuest.lastName + " - " + queueGuest.resCode + ")" : "") + "\nNot: " + trimmedVal;
    void setDoc(doc(collection(db, "whatsapp_queue")), { roomNumber, department: type, groupId: (queueGroupId || "").trim(), note: trimmedVal.slice(0, 500), message: queueMessage, guestName: queueGuest ? queueGuest.firstName + " " + queueGuest.lastName : "", resCode: queueGuest?.resCode || "", status: "pending", createdBy: currentUser.email || "", createdAt: serverTimestamp() }).catch((err) => console.warn("whatsapp_queue hatasi:", err));

    if (isInRackDraft) {
      const draftGuest = rackOperationDraft.guest;
      setRackOperationDraft((prev) =>
        prev && prev.roomNumber === roomNumber
          ? {
              ...prev,
              roomNotes: {
                teknikNotes: nextLists.teknikNotes,
                hkNotes: nextLists.hkNotes,
                resepsiyonNotes: nextLists.resepsiyonNotes,
              },
              pendingWhatsApps:
                trimmedVal && !options?.immediateWhatsApp
                  ? [
                      ...prev.pendingWhatsApps,
                      {
                        group: targetGrp,
                        roomNumber,
                        title: noteTitle,
                        message: trimmedVal,
                        resCode: draftGuest?.resCode,
                        guestName: draftGuest
                          ? `${draftGuest.firstName} ${draftGuest.lastName}`
                          : undefined,
                      },
                    ]
                  : prev.pendingWhatsApps,
            }
          : prev
      );
      if (trimmedVal && options?.immediateWhatsApp) {
        dispatchWhatsAppNotification({
          group: targetGrp,
          roomNumber,
          title: noteTitle,
          message: trimmedVal,
          resCode: draftGuest?.resCode,
          guestName: draftGuest
            ? `${draftGuest.firstName} ${draftGuest.lastName}`
            : undefined,
          phoneOverride: targetPhone,
        });
      }
      return true;
    }

    try {
      await persistRoomNotesLists(
        roomNumber,
        nextLists.teknikNotes,
        nextLists.hkNotes,
        nextLists.resepsiyonNotes
      );

      setBannerMsg({
        type: "info",
        text: detectedWakeupTime
          ? `Oda ${roomNumber} uyandırma talebi (${detectedWakeupTime}) kaydedildi. Belirtilen saatte pop-up uyarı verilecektir.`
          : `Oda ${roomNumber} departman notu eklendi ve kaydedildi.`,
      });

      if (trimmedVal) {
        const inhouseRes = reservations.find((r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber);
        dispatchWhatsAppNotification({
          group: targetGrp,
          roomNumber,
          title: noteTitle,
          message: trimmedVal,
          resCode: inhouseRes?.resCode,
          guestName: inhouseRes ? `${inhouseRes.firstName} ${inhouseRes.lastName}` : undefined,
          phoneOverride: targetPhone,
        });
      }
      return true;
    } catch (err) {
      setBannerMsg({ type: "error", text: "Departman notu Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.WRITE, reqPath);
      return false;
    }
  };

  const handleSaveRoomReq = async (
    type: RoomRequestDepartment,
    val: string,
    explicitWakeupTime?: string
  ) => {
    if (!rackModalRoomNumber) return;
    const ok = await saveRoomNoteForRoom(
      rackModalRoomNumber,
      type,
      val,
      explicitWakeupTime
    );
    if (ok) {
      if (type === "teknik") setDraftTeknik("");
      if (type === "hk") setDraftHk("");
      if (type === "resepsiyon") {
        setDraftResepsiyon("");
        setDraftResepsiyonWakeupTime("");
      }
    }
  };

  const toggleRoomNoteSolvedForRoom = async (
    roomNumber: string,
    type: RoomRequestDepartment,
    noteId: string
  ) => {
    if (!roomNumber || !currentUser) return;
    const isInRackDraft =
      rackModalRoomNumber === roomNumber &&
      rackOperationDraft?.roomNumber === roomNumber;
    const reqPath = `room_requests/${roomNumber}`;
    const lists = isInRackDraft
      ? rackOperationDraft.roomNotes
      : getRoomNoteListsForRoom(roomNumber);
    const noteField = getDeptNotesField(type);

    let nextSolvedState = false;
    const updatedList: RoomNoteEntry[] = lists[noteField].map((item) => {
      if (item.id !== noteId) return item;
      nextSolvedState = !item.solved;
      return {
        id: item.id,
        text: item.text,
        createdAt: item.createdAt,
        solved: nextSolvedState,
        ...(nextSolvedState ? { solvedAt: Date.now() } : {}),
        ...(item.wakeupTime ? { wakeupTime: item.wakeupTime } : {}),
        ...(item.wakeupAcknowledgedAt !== undefined
          ? { wakeupAcknowledgedAt: item.wakeupAcknowledgedAt }
          : {}),
      };
    });

    const nextLists = {
      ...lists,
      [noteField]: updatedList,
    };

    if (isInRackDraft) {
      const targetGrp: WhatsAppTargetGroup =
        type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
      const matchingNote = updatedList.find((i) => i.id === noteId);
      const draftGuest = rackOperationDraft.guest;
      setRackOperationDraft((prev) =>
        prev && prev.roomNumber === roomNumber
          ? {
              ...prev,
              roomNotes: {
                teknikNotes: nextLists.teknikNotes,
                hkNotes: nextLists.hkNotes,
                resepsiyonNotes: nextLists.resepsiyonNotes,
              },
              pendingWhatsApps: nextSolvedState
                ? [
                    ...prev.pendingWhatsApps,
                    {
                      group: targetGrp,
                      roomNumber,
                      title: "TALEP ÇÖZÜLDÜ (SOLVED)",
                      message: `${matchingNote?.text || "Not"} — Çözüldü`,
                      resCode: draftGuest?.resCode,
                      guestName: draftGuest
                        ? `${draftGuest.firstName} ${draftGuest.lastName}`
                        : undefined,
                    },
                  ]
                : prev.pendingWhatsApps,
            }
          : prev
      );
      return;
    }

    try {
      await persistRoomNotesLists(
        roomNumber,
        nextLists.teknikNotes,
        nextLists.hkNotes,
        nextLists.resepsiyonNotes
      );
      if (nextSolvedState) {
        const targetGrp = type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
        const matchingNote = updatedList.find((i) => i.id === noteId);
        const inhouseRes = reservations.find((r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber);
        dispatchWhatsAppNotification({
          group: targetGrp,
          roomNumber,
          title: "TALEP ÇÖZÜLDÜ (SOLVED)",
          message: `${matchingNote?.text || "Not"} — Çözüldü`,
          resCode: inhouseRes?.resCode,
          guestName: inhouseRes ? `${inhouseRes.firstName} ${inhouseRes.lastName}` : undefined,
        });
      }
      setBannerMsg({
        type: "info",
        text: nextSolvedState
          ? `Oda ${roomNumber} notu SOLVED (çözüldü) olarak işaretlendi.`
          : `Oda ${roomNumber} notu tekrar açık duruma alındı.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Not durumu güncellenemedi." });
      handleFirestoreError(err, OperationType.UPDATE, reqPath);
    }
  };

  const handleToggleRoomNoteSolved = async (
    type: RoomRequestDepartment,
    noteId: string
  ) => {
    if (!rackModalRoomNumber) return;
    await toggleRoomNoteSolvedForRoom(rackModalRoomNumber, type, noteId);
  };

  const deleteSingleRoomNoteForRoom = async (
    roomNumber: string,
    type: RoomRequestDepartment,
    noteId: string
  ) => {
    if (!roomNumber || !currentUser) return;
    const isInRackDraft =
      rackModalRoomNumber === roomNumber &&
      rackOperationDraft?.roomNumber === roomNumber;
    const reqPath = `room_requests/${roomNumber}`;
    const lists = isInRackDraft
      ? rackOperationDraft.roomNotes
      : getRoomNoteListsForRoom(roomNumber);
    const noteField = getDeptNotesField(type);
    const nextLists = {
      ...lists,
      [noteField]: lists[noteField].filter((item) => item.id !== noteId),
    };

    if (isInRackDraft) {
      setRackOperationDraft((prev) =>
        prev && prev.roomNumber === roomNumber
          ? {
              ...prev,
              roomNotes: {
                teknikNotes: nextLists.teknikNotes,
                hkNotes: nextLists.hkNotes,
                resepsiyonNotes: nextLists.resepsiyonNotes,
              },
            }
          : prev
      );
      return;
    }

    try {
      await persistRoomNotesLists(
        roomNumber,
        nextLists.teknikNotes,
        nextLists.hkNotes,
        nextLists.resepsiyonNotes
      );
      setBannerMsg({
        type: "info",
        text: `Oda ${roomNumber} seçili departman notu silindi.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: "Departman notu Firestore'dan silinemedi." });
      handleFirestoreError(err, OperationType.DELETE, reqPath);
    }
  };

  const handleDeleteSingleRoomNote = async (
    type: RoomRequestDepartment,
    noteId: string
  ) => {
    if (!rackModalRoomNumber) return;
    await deleteSingleRoomNoteForRoom(rackModalRoomNumber, type, noteId);
  };

  const handleDeleteRoomReq = async (
    type: RoomRequestDepartment,
    solvedLabel: boolean = false
  ) => {
    if (!rackModalRoomNumber || !currentUser) return;
    const isInRackDraft =
      rackOperationDraft?.roomNumber === rackModalRoomNumber;
    const reqPath = `room_requests/${rackModalRoomNumber}`;
    const lists = isInRackDraft
      ? rackOperationDraft.roomNotes
      : getRoomNoteListsForRoom(rackModalRoomNumber);
    const noteField = getDeptNotesField(type);

    if (isInRackDraft) {
      if (solvedLabel) {
        const now = Date.now();
        const updatedList = lists[noteField].map((item) =>
          item.solved ? item : { ...item, solved: true, solvedAt: now }
        );
        const targetGrp: WhatsAppTargetGroup =
          type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
        const draftGuest = rackOperationDraft.guest;
        const addedWa = lists[noteField]
          .filter((item) => !item.solved)
          .map((item) => ({
            group: targetGrp,
            roomNumber: rackModalRoomNumber,
            title: "TALEP ÇÖZÜLDÜ (SOLVED)",
            message: `${item.text} — Çözüldü`,
            resCode: draftGuest?.resCode,
            guestName: draftGuest
              ? `${draftGuest.firstName} ${draftGuest.lastName}`
              : undefined,
          }));
        setRackOperationDraft((prev) =>
          prev && prev.roomNumber === rackModalRoomNumber
            ? {
                ...prev,
                roomNotes: {
                  ...prev.roomNotes,
                  [noteField]: updatedList,
                },
                pendingWhatsApps: [...prev.pendingWhatsApps, ...addedWa],
              }
            : prev
        );
      } else {
        setRackOperationDraft((prev) =>
          prev && prev.roomNumber === rackModalRoomNumber
            ? {
                ...prev,
                roomNotes: {
                  ...prev.roomNotes,
                  [noteField]: [],
                },
              }
            : prev
        );
        if (type === "teknik") setDraftTeknik("");
        if (type === "hk") setDraftHk("");
        if (type === "resepsiyon") setDraftResepsiyon("");
      }
      return;
    }

    try {
      if (solvedLabel) {
        const now = Date.now();
        const updatedList = lists[noteField].map((item) =>
          item.solved ? item : { ...item, solved: true, solvedAt: now }
        );
        const nextLists = { ...lists, [noteField]: updatedList };
        await persistRoomNotesLists(
          rackModalRoomNumber,
          nextLists.teknikNotes,
          nextLists.hkNotes,
          nextLists.resepsiyonNotes
        );
        const targetGrp = type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
        const inhouseRes = reservations.find((r) => r.lifecycle === "INHOUSE" && r.roomNumber === rackModalRoomNumber);
        for (const item of lists[noteField]) {
          if (!item.solved) {
            dispatchWhatsAppNotification({
              group: targetGrp,
              roomNumber: rackModalRoomNumber,
              title: "TALEP ÇÖZÜLDÜ (SOLVED)",
              message: `${item.text} — Çözüldü`,
              resCode: inhouseRes?.resCode,
              guestName: inhouseRes ? `${inhouseRes.firstName} ${inhouseRes.lastName}` : undefined,
            });
          }
        }
        setBannerMsg({
          type: "info",
          text: `Oda ${rackModalRoomNumber} bölümündeki tüm açık notlar SOLVED (çözüldü) olarak işaretlendi.`,
        });
      } else {
        const nextLists = { ...lists, [noteField]: [] as RoomNoteEntry[] };
        await persistRoomNotesLists(
          rackModalRoomNumber,
          nextLists.teknikNotes,
          nextLists.hkNotes,
          nextLists.resepsiyonNotes
        );
        if (type === "teknik") setDraftTeknik("");
        if (type === "hk") setDraftHk("");
        if (type === "resepsiyon") setDraftResepsiyon("");
        setBannerMsg({
          type: "info",
          text: `Oda ${rackModalRoomNumber} bölümündeki departman notları silindi.`,
        });
      }
    } catch (err) {
      setBannerMsg({
        type: "error",
        text: solvedLabel
          ? "Notlar çözüldü olarak güncellenemedi."
          : "Departman notu Firestore'dan silinemedi.",
      });
      handleFirestoreError(
        err,
        solvedLabel ? OperationType.UPDATE : OperationType.DELETE,
        reqPath
      );
    }
  };

  // ==========================================================================
  // 6. HESAPLANMIŞ VERİLER VE FİLTRELEME / SIRALAMA
  // ==========================================================================
  const getRackDisplayStatus = (room: HotelRoom): RackDisplayStatus => {
    if (room.physicalStatus === "OUT_OF_ORDER") return "OUT_OF_ORDER";
    if (room.physicalStatus === "CLOSED_TO_SALES") return "CLOSED_TO_SALES";
    const activeGuest = reservations.find(
      (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
    );
    if (activeGuest) {
      return activeGuest.checkOut <= systemToday ? "DUE_OUT" : "INHOUSE";
    }
    return "BOS";
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return sortDirection === "asc" ? (
      <ArrowUp className="w-3 h-3 text-sky-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-sky-600" />
    );
  };

  const resolvedReservations = useMemo(() => {
    return reservations.map((r) => {
      const syncedCatId = resolveRoomCategoryId(r.roomNumber, rooms, r.categoryId, categories);
      return syncedCatId === r.categoryId ? r : { ...r, categoryId: syncedCatId };
    });
  }, [reservations, rooms, categories]);

  const moduleCounts = useMemo(() => {
    const arrivalsPending = resolvedReservations.filter(
      (r) => r.lifecycle === "CONFIRMED" && r.checkIn === systemToday
    ).length;
    const inhouseActive = resolvedReservations.filter((r) => r.lifecycle === "INHOUSE").length;
    const dueOutsPending = resolvedReservations.filter(
      (r) => r.lifecycle === "INHOUSE" && r.checkOut <= systemToday
    ).length;
    const totalRes = resolvedReservations.filter(
      (r) => r.lifecycle === "CONFIRMED" && r.checkIn >= systemToday
    ).length;
    const stayGuestProfileCount = extractStayGuestProfileRows(resolvedReservations).length;
    return {
      totalRes,
      arrivalsPending,
      inhouseActive,
      dueOutsPending,
      stayGuestProfileCount,
    };
  }, [resolvedReservations, systemToday]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeInhouseRoomNumberSet = useMemo(() => {
    const set = new Set<string>();
    reservations.forEach((r) => {
      if (r.lifecycle === "INHOUSE" && r.roomNumber) {
        set.add(r.roomNumber);
      }
    });
    return set;
  }, [reservations]);

  const activeInhouseRoomRequests = useMemo(() => {
    const filtered: Record<string, RoomRequests> = {};
    Object.entries(roomRequests).forEach(([rmNo, req]) => {
      if (activeInhouseRoomNumberSet.has(rmNo)) {
        filtered[rmNo] = req;
      }
    });
    return filtered;
  }, [roomRequests, activeInhouseRoomNumberSet]);

  const overdueTeknikAlerts = useMemo(() => {
    return Object.entries(activeInhouseRoomRequests)
      .map(([roomNumber, req]) => {
        const note = (req?.teknik || "").trim();
        if (!note || typeof req?.teknikCreatedAt !== "number") return null;
        const elapsedMs = nowMs - req.teknikCreatedAt;
        if (elapsedMs < TEKNIK_PENDING_ALERT_MS) return null;
        return {
          roomNumber,
          note,
          createdAtMs: req.teknikCreatedAt,
          elapsedMs,
          elapsedLabel: formatPendingDuration(elapsedMs),
          room: rooms.find((r) => r.roomNumber === roomNumber) || null,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.elapsedMs - a.elapsedMs);
  }, [activeInhouseRoomRequests, rooms, nowMs]);

  const dueWakeupAlerts = useMemo(() => {
    const dismissedSet = new Set(dismissedWakeupKeys);
    const items: Array<{
      key: string;
      roomNumber: string;
      department: RoomRequestDepartment;
      noteId: string;
      text: string;
      wakeupTime: string;
      targetMs: number;
      guestName: string | null;
      categoryName: string;
    }> = [];

    Object.entries(activeInhouseRoomRequests).forEach(([roomNumber]) => {
      const lists = getRoomNoteListsForRoom(roomNumber);
      const guest = reservations.find(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber
      );
      const roomObj = rooms.find((r) => r.roomNumber === roomNumber);
      const categoryName = roomObj
        ? categories.find((c) => c.id === roomObj.categoryId)?.name || roomObj.categoryId
        : "Standart";
      const guestName = guest ? `${guest.firstName} ${guest.lastName}` : null;

      const checkList = (dept: RoomRequestDepartment, entries: RoomNoteEntry[]) => {
        entries.forEach((entry) => {
          if (entry.solved) return;
          if (typeof entry.wakeupAcknowledgedAt === "number") return;
          const wakeupTime = extractWakeupTimeFromNote(entry.text, entry.wakeupTime);
          if (!wakeupTime) return;
          const targetMs = computeWakeupTargetTimestamp(entry.createdAt, wakeupTime);
          if (nowMs < targetMs) return;
          const key = `${roomNumber}:${dept}:${entry.id}:${wakeupTime}`;
          if (dismissedSet.has(key)) return;
          items.push({
            key,
            roomNumber,
            department: dept,
            noteId: entry.id,
            text: entry.text,
            wakeupTime,
            targetMs,
            guestName,
            categoryName,
          });
        });
      };

      checkList("resepsiyon", lists.resepsiyonNotes);
      checkList("teknik", lists.teknikNotes);
      checkList("hk", lists.hkNotes);
    });

    return items.sort((a, b) => a.targetMs - b.targetMs);
  }, [activeInhouseRoomRequests, reservations, rooms, categories, nowMs, dismissedWakeupKeys]);

  const dueWakeupSig = useMemo(
    () => dueWakeupAlerts.map((w) => w.key).join("|"),
    [dueWakeupAlerts]
  );

  useEffect(() => {
    if (!dueWakeupSig) {
      lastChimeWakeupSigRef.current = "";
      return;
    }
    if (lastChimeWakeupSigRef.current !== dueWakeupSig) {
      lastChimeWakeupSigRef.current = dueWakeupSig;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const now = ctx.currentTime;
          [880, 1174.66, 880, 1174.66].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now + i * 0.18);
            gain.gain.setValueAtTime(0.08, now + i * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.15);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.18);
            osc.stop(now + i * 0.18 + 0.16);
          });
        }
      } catch {}
    }
  }, [dueWakeupSig]);

  const handleAcknowledgeDueWakeups = async () => {
    if (dueWakeupAlerts.length === 0) return;
    const keysToDismiss = dueWakeupAlerts.map((w) => w.key);
    setDismissedWakeupKeys((prev) => {
      const merged = Array.from(new Set([...prev, ...keysToDismiss]));
      try {
        localStorage.setItem(
          "stayflow_dismissed_wakeup_keys_v1",
          JSON.stringify(merged.slice(-200))
        );
      } catch {}
      return merged;
    });

    const ackTs = Date.now();
    const byRoom = new Map<
      string,
      Array<{ dept: RoomRequestDepartment; noteId: string }>
    >();
    dueWakeupAlerts.forEach((item) => {
      const arr = byRoom.get(item.roomNumber) || [];
      arr.push({ dept: item.department, noteId: item.noteId });
      byRoom.set(item.roomNumber, arr);
    });

    for (const [roomNumber, targets] of byRoom.entries()) {
      try {
        const lists = getRoomNoteListsForRoom(roomNumber);
        const markAck = (dept: RoomRequestDepartment, entries: RoomNoteEntry[]) =>
          entries.map((e) => {
            const hit = targets.some(
              (t) => t.dept === dept && t.noteId === e.id
            );
            return hit ? { ...e, wakeupAcknowledgedAt: ackTs } : e;
          });
        await persistRoomNotesLists(
          roomNumber,
          markAck("teknik", lists.teknikNotes),
          markAck("hk", lists.hkNotes),
          markAck("resepsiyon", lists.resepsiyonNotes)
        );
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `room_requests/${roomNumber}`
        );
      }
    }
  };

  const openRequestsTotalCount = useMemo(() => {
    let count = 0;
    Object.values(activeInhouseRoomRequests).forEach((req) => {
      count += req.teknikNotes
        ? req.teknikNotes.filter((n) => !n.solved).length
        : req.teknik?.trim()
          ? 1
          : 0;
      count += req.hkNotes
        ? req.hkNotes.filter((n) => !n.solved).length
        : req.hk?.trim()
          ? 1
          : 0;
      count += req.resepsiyonNotes
        ? req.resepsiyonNotes.filter((n) => !n.solved).length
        : req.resepsiyon?.trim()
          ? 1
          : 0;
    });
    return count;
  }, [activeInhouseRoomRequests]);

  const hkActionableCount = useMemo(
    () =>
      rooms.filter(
        (r) => Boolean(r.isDirty) || r.physicalStatus === "OUT_OF_ORDER"
      ).length,
    [rooms]
  );

  const overdueTeknikRoomsMap = useMemo(() => {
    const map = new Map<string, (typeof overdueTeknikAlerts)[number]>();
    overdueTeknikAlerts.forEach((item) => map.set(item.roomNumber, item));
    return map;
  }, [overdueTeknikAlerts]);

  const overdueTeknikSig = useMemo(
    () => overdueTeknikAlerts.map((a) => `${a.roomNumber}:${a.note}`).join("|"),
    [overdueTeknikAlerts]
  );

  useEffect(() => {
    if (overdueTeknikAlerts.length === 0) {
      lastNotifiedTeknikAlertSigRef.current = "";
      if (onlyOverdueTeknikRack) setOnlyOverdueTeknikRack(false);
      return;
    }
    if (activeModule === "INHOUSE_RACK" && lastNotifiedTeknikAlertSigRef.current !== overdueTeknikSig) {
      lastNotifiedTeknikAlertSigRef.current = overdueTeknikSig;
      const roomList = overdueTeknikAlerts
        .map((a) => `Oda ${a.roomNumber} (${a.elapsedLabel})`)
        .join(", ");
      setBannerMsg({
        type: "error",
        text: `OTOMATİK TEKNİK UYARISI: 24 saatten uzun süredir bekleyen 'Teknik' talebi var — ${roomList}.`,
      });
    }
  }, [activeModule, overdueTeknikAlerts, overdueTeknikSig, onlyOverdueTeknikRack]);

  const rackStats = useMemo(() => {
    const counts: Record<RackDisplayStatus, number> = {
      INHOUSE: 0,
      BOS: 0,
      DUE_OUT: 0,
      OUT_OF_ORDER: 0,
      CLOSED_TO_SALES: 0,
    };
    let dirtyCount = 0;
    let lockedCount = 0;
    rooms.forEach((rm) => {
      const st = getRackDisplayStatus(rm);
      counts[st] += 1;
      if (rm.isDirty) dirtyCount += 1;
      if (rm.isLocked) lockedCount += 1;
    });
    return { counts, dirtyCount, lockedCount };
  }, [rooms, resolvedReservations, systemToday]);

  const filteredTableRows = useMemo(() => {
    let base: Reservation[] = [];

    if (activeModule === "RESERVATION") {
      base = resolvedReservations.filter(
        (r) => r.lifecycle === "CONFIRMED" && r.checkIn >= systemToday
      );
    } else if (activeModule === "ARRIVALS") {
      base = resolvedReservations.filter(
        (r) => r.lifecycle === "CONFIRMED" && r.checkIn === systemToday
      );
    } else if (activeModule === "DUE_OUTS") {
      base = resolvedReservations.filter(
        (r) => r.lifecycle === "INHOUSE" && r.checkOut <= systemToday
      );
    } else if (activeModule === "CHECKED_OUT") {
      base = resolvedReservations.filter(
        (r) => r.lifecycle === "CHECKED_OUT"
      );
    } else if (activeModule === "PAST_RESERVATIONS") {
      base = resolvedReservations.filter((r) => {
        const isPastOrCheckedOut = r.lifecycle === "PAST" || r.lifecycle === "CHECKED_OUT";
        const isCancelled = r.lifecycle === "CANCELLED";
        const isNoShow = r.lifecycle === "NO_SHOW";
        if (!["PAST", "CHECKED_OUT", "CANCELLED", "NO_SHOW"].includes(r.lifecycle)) return false;
        if (pastStatusFilter === "COMPLETED" && !isPastOrCheckedOut) return false;
        if (pastStatusFilter === "CANCELLED" && !isCancelled) return false;
        if (pastStatusFilter === "NO_SHOW" && !isNoShow) return false;
        return true;
      });
    }

    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const filtered = base.filter((row) => {
      if (q) {
        const fullName = `${row.firstName} ${row.lastName}`.toLocaleLowerCase("tr-TR");
        const roomStr = (row.roomNumber || "").toLocaleLowerCase("tr-TR");
        const codeStr = row.resCode.toLocaleLowerCase("tr-TR");
        const catStr = getCategoryName(row.categoryId).toLocaleLowerCase("tr-TR");
        if (
          !fullName.includes(q) &&
          !roomStr.includes(q) &&
          !codeStr.includes(q) &&
          !catStr.includes(q)
        ) {
          return false;
        }
      }

      if (activeModule === "RESERVATION" && dateFilter !== "ALL") {
        if (dateFilter === "TODAY_IN" && row.checkIn !== systemToday) return false;
        if (dateFilter === "TODAY_OUT" && row.checkOut !== systemToday) return false;
        if (dateFilter === "TOMORROW_IN" && row.checkIn !== nextBusinessDate) return false;
      }

      if (paymentFilter !== "ALL" && row.paymentStatus !== paymentFilter) return false;
      if (onlyMultiRoom && !row.groupId) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === "resCode") cmp = a.resCode.localeCompare(b.resCode);
      else if (sortField === "roomNumber")
        cmp = (a.roomNumber || "9999").localeCompare(b.roomNumber || "9999");
      else if (sortField === "guestName")
        cmp = `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`, "tr-TR");
      else if (sortField === "checkIn") cmp = a.checkIn.localeCompare(b.checkIn);
      else if (sortField === "category")
        cmp = getCategoryName(a.categoryId).localeCompare(getCategoryName(b.categoryId), "tr-TR");
      else if (sortField === "paidAmount") cmp = a.paidAmount - b.paidAmount;

      return sortDirection === "asc" ? cmp : -cmp;
    });
  }, [
    activeModule,
    resolvedReservations,
    systemToday,
    nextBusinessDate,
    searchQuery,
    dateFilter,
    paymentFilter,
    pastStatusFilter,
    onlyMultiRoom,
    sortField,
    sortDirection,
    categories,
  ]);

  const financialSummary = useMemo(() => {
    const totalExpected = resolvedReservations.reduce((acc, r) => acc + r.totalAmount, 0);
    const totalCollected = resolvedReservations.reduce((acc, r) => acc + r.paidAmount, 0);
    const totalRemaining = Math.max(0, totalExpected - totalCollected);
    const dirtyRooms = rooms.filter((rm) => rm.isDirty).map((rm) => rm.roomNumber);
    return { totalExpected, totalCollected, totalRemaining, dirtyRooms };
  }, [resolvedReservations, rooms]);

  const groupReservationsList = useMemo(() => {
    const map = new Map<string, {
      groupId: string;
      reservations: Reservation[];
      totalRooms: number;
      totalAmount: number;
      totalPaid: number;
      totalBalance: number;
      inhouseCount: number;
      checkedOutCount: number;
      confirmedCount: number;
      cancelledCount: number;
    }>();

    for (const res of resolvedReservations) {
      if (!res.groupId || res.groupId.trim() === "") continue;
      if (res.lifecycle === "CHECKED_OUT" || res.lifecycle === "PAST") continue;
      const gId = res.groupId.trim();
      let group = map.get(gId);
      if (!group) {
        group = {
          groupId: gId,
          reservations: [],
          totalRooms: 0,
          totalAmount: 0,
          totalPaid: 0,
          totalBalance: 0,
          inhouseCount: 0,
          checkedOutCount: 0,
          confirmedCount: 0,
          cancelledCount: 0,
        };
        map.set(gId, group);
      }
      group.reservations.push(res);
      group.totalRooms += 1;
      group.totalAmount += res.totalAmount || 0;
      group.totalPaid += res.paidAmount || 0;
      const bal = (res.totalAmount || 0) - (res.paidAmount || 0);
      group.totalBalance += bal > 0 ? bal : 0;
      if (res.lifecycle === "INHOUSE") group.inhouseCount += 1;
      
      else if (res.lifecycle === "CANCELLED") group.cancelledCount += 1;
    }

    return Array.from(map.values()).sort((a, b) => b.totalRooms - a.totalRooms);
  }, [resolvedReservations]);

  const liveRackRoom = useMemo(
    () => rooms.find((rm) => rm.roomNumber === rackModalRoomNumber) || null,
    [rooms, rackModalRoomNumber]
  );

  const liveRackGuest = useMemo(() => {
    if (!rackModalRoomNumber) return null;
    if (rackModalMode === "CHECKED_OUT" && rackModalTargetResId) {
      return (
        resolvedReservations.find((r) => r.id === rackModalTargetResId) || null
      );
    }
    return (
      resolvedReservations.find(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === rackModalRoomNumber
      ) || null
    );
  }, [resolvedReservations, rackModalRoomNumber, rackModalMode, rackModalTargetResId]);

  const hasRackUnsavedChanges = useMemo(() => {
    if (!rackModalRoomNumber || !initialOperationSnapshot || !rackOperationDraft) {
      return false;
    }
    if (
      initialOperationSnapshot.roomNumber !== rackModalRoomNumber ||
      rackOperationDraft.roomNumber !== rackModalRoomNumber
    ) {
      return false;
    }
    return (
      JSON.stringify({
        room: initialOperationSnapshot.room,
        guest: initialOperationSnapshot.guest,
        roomNotes: initialOperationSnapshot.roomNotes,
      }) !==
      JSON.stringify({
        room: rackOperationDraft.room,
        guest: rackOperationDraft.guest,
        roomNotes: rackOperationDraft.roomNotes,
      })
    );
  }, [rackModalRoomNumber, initialOperationSnapshot, rackOperationDraft]);

  useEffect(() => {
    if (
      !rackModalRoomNumber ||
      hasRackUnsavedChanges ||
      isSavingRackOperation ||
      isRevertingRackOperation ||
      !liveRackRoom
    ) {
      return;
    }
    const liveNotes = getRoomNoteListsForRoom(rackModalRoomNumber);
    const hadDoc = roomRequestDocIdsRef.current.has(rackModalRoomNumber);
    const nextSnap = {
      roomNumber: rackModalRoomNumber,
      room: deepCloneRackData(liveRackRoom),
      guest: liveRackGuest ? deepCloneRackData(liveRackGuest) : null,
      roomNotes: deepCloneRackData(liveNotes),
      hadRoomRequestDoc: hadDoc,
    };
    setInitialOperationSnapshot((prev) =>
      prev && JSON.stringify(prev) === JSON.stringify(nextSnap) ? prev : nextSnap
    );
    setRackOperationDraft((prev) => {
      if (
        prev &&
        prev.roomNumber === rackModalRoomNumber &&
        JSON.stringify({
          room: prev.room,
          guest: prev.guest,
          roomNotes: prev.roomNotes,
        }) ===
          JSON.stringify({
            room: nextSnap.room,
            guest: nextSnap.guest,
            roomNotes: nextSnap.roomNotes,
          })
      ) {
        return prev;
      }
      return {
        roomNumber: rackModalRoomNumber,
        room: deepCloneRackData(liveRackRoom),
        guest: liveRackGuest ? deepCloneRackData(liveRackGuest) : null,
        roomNotes: deepCloneRackData(liveNotes),
        pendingStatusLogs: [],
        pendingAuditLogs: [],
        pendingWhatsApps: [],
        pendingExternalWhatsApps: [],
      };
    });
  }, [
    rackModalRoomNumber,
    hasRackUnsavedChanges,
    isSavingRackOperation,
    isRevertingRackOperation,
    liveRackRoom,
    liveRackGuest,
    roomRequests,
  ]);

  const activeRackRoom = useMemo(() => {
    if (
      rackModalRoomNumber &&
      rackOperationDraft &&
      rackOperationDraft.roomNumber === rackModalRoomNumber
    ) {
      return rackOperationDraft.room;
    }
    return liveRackRoom;
  }, [rackModalRoomNumber, rackOperationDraft, liveRackRoom]);

  const activeRackGuest = useMemo(() => {
    if (
      rackModalRoomNumber &&
      rackOperationDraft &&
      rackOperationDraft.roomNumber === rackModalRoomNumber
    ) {
      return rackOperationDraft.guest;
    }
    return liveRackGuest;
  }, [rackModalRoomNumber, rackOperationDraft, liveRackGuest]);

  // ==========================================================================
  // 7. ARAYÜZ (UI RENDER)
  // ==========================================================================
  const currentUserEmailNorm = (currentUser?.email || "").trim().toLowerCase();
  const matchedStaffMember = staffAssignments.find((m) => m.email.trim().toLowerCase() === currentUserEmailNorm);
  const isPrimaryAdmin = Boolean(currentUserEmailNorm) && (currentUserEmailNorm === staffOwnerEmail.toLowerCase() || matchedStaffMember?.role === "MANAGER");
  const isAuthorizedStaff = !rolesLoaded || !staffOwnerEmail || isPrimaryAdmin || Boolean(matchedStaffMember);
  const enforcedStaffRole: UserRole | null = isPrimaryAdmin ? null : (matchedStaffMember?.role || null);
  useEffect(() => {
    if (!currentUser || !rolesLoaded || !isAuthorizedStaff) return;
    if (enforcedStaffRole && currentUserRole !== enforcedStaffRole) setCurrentUserRole(enforcedStaffRole);
    if (enforcedStaffRole === "HOUSEKEEPING" && activeModule !== "HOUSEKEEPING" && activeModule !== "TALEPLER") setActiveModule("HOUSEKEEPING");
  }, [currentUser, rolesLoaded, isAuthorizedStaff, enforcedStaffRole, currentUserRole, activeModule]);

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

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[var(--pms-surface-bg)] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-300 rounded-lg shadow-xl max-w-md w-full overflow-hidden">
          <div className="bg-[var(--pms-header-bg)] text-[var(--pms-header-text)] px-5 py-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <BedDouble className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="font-extrabold text-base tracking-tight flex items-center gap-2"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-7 w-auto object-contain bg-white rounded px-1.5 py-0.5 shrink-0" /></h1>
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
          </div>
        </div>
      </div>
    );
  }

  if (rolesLoaded && !isAuthorizedStaff) {
    return (<div className="min-h-screen bg-slate-100 flex items-center justify-center p-6"><div className="bg-white border border-rose-300 rounded-xl shadow-xl max-w-md w-full overflow-hidden"><div className="bg-rose-700 text-white px-5 py-4 flex items-center gap-3"><Lock className="w-5 h-5 text-rose-200 shrink-0" /><div><h1 className="font-extrabold text-sm uppercase">Yetkisiz Kullanici</h1><p className="text-[11px] text-rose-100">DeCamondo Bosphorus Hotel PMS Erişim Kontrolü</p></div></div><div className="p-5 flex flex-col gap-4 text-xs text-slate-700"><p className="font-semibold leading-relaxed">Oturum actiginiz <strong className="font-mono text-slate-900">{currentUser.email}</strong> hesabi henuz sistemde yetkilendirilmemis. Yoneticinizden e-posta adresinizi <strong>Ayarlar &gt; Personel &amp; Yetki Yonetimi</strong> bolumunden tanimlamasini isteyin.</p><button type="button" onClick={() => signOut(auth)} className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-slate-900 text-white font-extrabold text-xs cursor-pointer"><LogOut className="w-4 h-4" /><span>Cikis Yap / Farkli Google Hesabi Sec</span></button></div></div></div>);
  }
  return (
    <div className="min-h-screen bg-[var(--pms-surface-bg)] text-slate-900 flex flex-col transition-colors relative overflow-x-hidden">
      {/* Modül Geçiş İlerleme Çizgisi */}
      {isModuleTransitioning && (
        <div key={moduleProgressKey} className="absolute top-0 left-0 h-[2px] bg-[var(--pms-accent)] z-[200] animate-pms-progress pointer-events-none" />
      )}
      {/* ÜST GEZİNTİ ÇUBUĞU — TEK BİRLEŞİK SÜRÜKLE-BIRAK ÇUBUĞU */}
      <header className="bg-[var(--pms-header-bg)] text-[var(--pms-header-text)] border-b border-white/10 px-4 lg:px-6 py-3 no-print transition-colors">
        <div className="w-full max-w-none mx-auto flex flex-col gap-3">
          {/* Üst Satır: Marka ve Sistem Bilgileri */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[var(--pms-radius)] bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
                  <BedDouble className="w-4 h-4 text-sky-400" />
                </div>
                <span className="font-extrabold text-base tracking-tight whitespace-nowrap flex items-center gap-2"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-7 w-auto object-contain bg-white rounded px-1.5 py-0.5 shrink-0" /></span>
              </div>
              <span className="text-slate-600 hidden sm:inline">|</span>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-300 font-medium">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                <span>{formatTrDate(systemToday)}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-slate-400">20 Oda / 4 Kat</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-md px-2 py-1">
                <UserCog className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                {isPrimaryAdmin ? (<select value={currentUserRole} onChange={(e) => setCurrentUserRole(e.target.value as UserRole)} className="bg-slate-800 text-xs font-bold text-slate-100 focus:outline-none cursor-pointer"><option value="MANAGER">ADMIN (Otel Muduru - Tam Yetki)</option><option value="RECEPTION">{USER_ROLES.RECEPTION.label}</option><option value="NIGHT_AUDITOR">{USER_ROLES.NIGHT_AUDITOR.label}</option><option value="HOUSEKEEPING">{USER_ROLES.HOUSEKEEPING.label}</option><option value="TECHNICIAN">{USER_ROLES.TECHNICIAN.label}</option></select>) : (<span className="text-xs font-extrabold text-amber-300">{USER_ROLES[currentUserRole]?.label || currentUserRole}</span>)}
              </div>
            </div>
          </div>

          {/* 6 Kategorize Sütunlu Üst Çubuk - Sürükle Bırak ve Dikey Dizilim */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 rounded-[var(--pms-radius)] border border-black overflow-hidden bg-black">
            {(
              [
                { key: "col1", title: "Siyah", bg: "bg-black" },
                { key: "col2", title: "Koyu Slate", bg: "bg-[#1e293b]" },
                { key: "col3", title: "Gri", bg: "bg-[#4a4a4a]" },
                { key: "col4", title: "Antrasit", bg: "bg-[#1e2229]" },
                { key: "col5", title: "Koyu Çelik", bg: "bg-[#2b3440]" },
                { key: "col6", title: "Koyu Bej", bg: "bg-[#4a4036]" },
              ] as const
            ).map((colMeta, cIdx, arr) => {
              const colItems = headerCols[colMeta.key].filter((id) => { if (currentUserRole === "HOUSEKEEPING") return ["HOUSEKEEPING", "TALEPLER", "THEME", "LOGOUT"].includes(id); if (!isPrimaryAdmin && id === "SETTINGS") return false; if (!activeRolePerms.canRunEndOfDay && id === "END_OF_DAY") return false; return true; });
              return (
                <div
                  key={colMeta.key}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnColumn(colMeta.key)}
                  className={`flex flex-col gap-1.5 p-2 ${colMeta.bg} ${
                    cIdx < arr.length - 1 ? "border-b lg:border-b-0 border-r border-black" : ""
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
                      "PAST_RESERVATIONS",
                      "ROOM_CHANGE",
                      "GROUP_RESERVATIONS",
                      "OCCUPANCY_REPORT",
                      "END_OF_DAY",
                      "SETTINGS",
                      "SHIFT_HANDOVER",
                      "RAPORLAR",
                      "TALEPLER",
                      "HOUSEKEEPING",
                      "GUEST_CRM",
                      "LOST_AND_FOUND",
                      "MINIBAR_POS",
                      "PREVENTIVE_MAINTENANCE",
                      "RATE_PLANS",
                      "CHANNEL_MANAGER",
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
                        PAST_RESERVATIONS: { label: "PAST RESERVATIONS", icon: <FileText className="w-3.5 h-3.5 text-indigo-300" />, count: reservations.filter((r) => ["PAST", "CHECKED_OUT", "CANCELLED", "NO_SHOW"].includes(r.lifecycle)).length },
                        ROOM_CHANGE: { label: "ODA & TAKVİM", icon: <CalendarDays className="w-3.5 h-3.5 text-sky-400" /> },
                        GROUP_RESERVATIONS: { label: "GROUP RES", icon: <Layers className="w-3.5 h-3.5" />, count: groupReservationsList.length },
                        OCCUPANCY_REPORT: { label: "OCCUPANCY REPORT", icon: <BarChart3 className="w-3.5 h-3.5" /> },
                        END_OF_DAY: { label: "END OF DAY", icon: <Moon className="w-3.5 h-3.5" /> },
                        SETTINGS: { label: "AYARLAR (SETTINGS)", icon: <UserCog className="w-3.5 h-3.5 text-amber-300" /> },
                        SHIFT_HANDOVER: { label: "SHIFT HANDOVER", icon: <ClipboardList className="w-3.5 h-3.5 text-indigo-400" /> },
                        RAPORLAR: { label: "RAPORLAR", icon: <FileText className="w-3.5 h-3.5 text-sky-300" /> },
                        TALEPLER: { label: "TALEPLER", icon: <StickyNote className="w-3.5 h-3.5 text-amber-300" />, count: openRequestsTotalCount },
                        HOUSEKEEPING: { label: "HOUSEKEEPING", icon: <ClipboardCheck className="w-3.5 h-3.5 text-emerald-300" />, count: hkActionableCount },
                        GUEST_CRM: { label: "MİSAFİR PROFİLLERİ", icon: <UserSquare2 className="w-3.5 h-3.5 text-sky-300" />, count: moduleCounts.stayGuestProfileCount },
                        LOST_AND_FOUND: { label: "KAYIP EŞYA", icon: <PackageSearch className="w-3.5 h-3.5 text-amber-300" />, count: lostFoundItems.filter((i) => i.status === "FOUND" || i.status === "CONTACTED").length },
                        MINIBAR_POS: { label: "MİNİBAR & POS", icon: <ShoppingBag className="w-3.5 h-3.5 text-emerald-300" /> },
                        PREVENTIVE_MAINTENANCE: { label: "TEKNİK BAKIM", icon: <HardHat className="w-3.5 h-3.5 text-rose-300" />, count: maintenanceTasks.filter((t) => t.status !== "COMPLETED").length },
                        RATE_PLANS: { label: "FİYAT & KAMPANYA", icon: <Percent className="w-3.5 h-3.5 text-violet-300" />, count: ratePlans.filter((p) => p.isActive).length },
                        CHANNEL_MANAGER: { label: "KANAL YÖNETİCİSİ", icon: <Globe className="w-3.5 h-3.5 text-indigo-300" />, count: channelConfigs.filter((c) => c.isActive).length },
                      };
                      const item = cfg[modKey];
                      if (!item) return null;
                      const isActive = activeModule === modKey;
                      return (
                        <div key={itemId} {...itemWrapperProps}>
                          <button
                            type="button"
                            onClick={() => handleModuleChange(modKey)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[var(--pms-radius)] text-xs font-bold whitespace-nowrap transition-all duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                              isActive
                                ? "bg-[var(--pms-accent)] text-white shadow-xs"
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
                                setActiveModule("END_OF_DAY");
                                setEodSyncLog(null);
                                setEodSyncError(null);
                                setIsEodModalOpen(true);
                              }}
                              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold tracking-wide shadow-xs cursor-pointer transition whitespace-nowrap ${
                                activeModule === "END_OF_DAY" ? "ring-2 ring-amber-300" : ""
                              }`}
                            >
                              <Moon className="w-3.5 h-3.5" />
                              <span>GÜNÜ KAPAT (END OF DAY)</span>
                            </button>
                          </div>
                        );
                      case "THEME":
                        return (
                          <div key={itemId} {...itemWrapperProps} className="w-full">
                            <div className="w-full [&>button]:w-full [&>button]:justify-center">
                              <ThemeCustomizerDrawer />
                            </div>
                          </div>
                        );
                      case "GUEST_HISTORY":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => {
                                setGuestHistoryQuery("");
                                setGuestHistoryOpen(true);
                              }}
                              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                                guestHistoryOpen
                                  ? "bg-[var(--pms-accent)] border-sky-400 text-white"
                                  : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700"
                              }`}
                            >
                              <Users className="w-3.5 h-3.5" />
                              <span>Guest History</span>
                            </button>
                          </div>
                        );
                      case "WHATSAPP_GROUP":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => setIsWhatsappFeedOpen(true)}
                              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold tracking-wide whitespace-nowrap shadow-xs cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp Grubu (HK)</span>
                            </button>
                          </div>
                        );


                      case "NEW_RESERVATION":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => setResModal({ isOpen: true, mode: "CREATE", target: null })}
                              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold tracking-wide whitespace-nowrap shadow-xs cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>YENİ REZERVASYON</span>
                            </button>
                          </div>
                        );
                      case "LOGOUT":
                        return (
                          <div key={itemId} {...itemWrapperProps}>
                            <button
                              type="button"
                              onClick={() => signOut(auth)}
                              title={`Oturumu Kapat (${currentUser.email || ""})`}
                              className="w-full flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-rose-700 border border-slate-700 text-[11px] font-bold text-slate-300 hover:text-white whitespace-nowrap cursor-pointer truncate"
                            >
                              <LogOut className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{currentUser.email || "Çıkış"}</span>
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
        </div>
      </header>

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
      <main key={activeModule} className={`flex-1 w-full max-w-none mx-auto px-2 sm:px-3 lg:px-4 py-4 flex flex-col gap-3 animate-pms-page ${receiptModalRes ? "no-print" : ""}`}>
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
          <>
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

            {/* SON 7 GÜN ODA DOLULUK TRENDLERİ (RECHARTS) — SADECE DASHBOARD */}
            <RoomOccupancyTrends
              reservations={resolvedReservations}
              rooms={rooms}
              categories={categories}
              systemToday={systemToday}
            />
          </>
        )}

        {/* ================================================================ */}
        {/* MODÜL 1, 2, 4: TABLO GÖRÜNÜMÜ (RESERVATION / ARRIVALS / DUE OUTS) */}
        {/* ================================================================ */}
        {["RESERVATION", "ARRIVALS", "DUE_OUTS", "CHECKED_OUT", "PAST_RESERVATIONS"].includes(
          activeModule
        ) && (
          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 shadow-xs flex flex-col overflow-hidden">
            {/* ARRIVALS — ÖZET KARTI (BEKLEYEN CHECK-İN VE TOPLAM BEKLENEN MİSAFİR) */}
            {activeModule === "ARRIVALS" && (() => {
              const totalExpected = resolvedReservations.filter(
                (r) => r.checkIn === systemToday && (r.lifecycle === "CONFIRMED" || r.lifecycle === "INHOUSE")
              ).length;
              const pendingCheckIns = moduleCounts.arrivalsPending;
              const checkedInToday = resolvedReservations.filter(
                (r) => r.checkIn === systemToday && r.lifecycle === "INHOUSE"
              ).length;

              return (
                <div className="px-4 py-3 bg-gradient-to-r from-sky-50 via-indigo-50/50 to-white border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-4 no-print">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shadow-xs shrink-0">
                      <LogIn className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-xs font-extrabold text-sky-950 uppercase tracking-wide">
                        Giriş Operasyon Özeti ({formatTrDate(systemToday)})
                      </h2>
                      <p className="text-[11px] text-slate-600 font-medium">
                        Bugün toplam <b>{totalExpected}</b> beklenen rezervasyon/misafir var.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1.5 bg-white border border-amber-200 rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                      <span className="text-xs font-bold text-amber-900">
                        Bekleyen Check-In: <b className="font-mono text-sm">{pendingCheckIns}</b>
                      </span>
                    </div>
                    <div className="px-3 py-1.5 bg-white border border-emerald-200 rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span className="text-xs font-bold text-emerald-900">
                        Giriş Yapan: <b className="font-mono text-sm">{checkedInToday}</b>
                      </span>
                    </div>
                    <div className="px-3 py-1.5 bg-sky-600 text-white rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="text-xs font-bold">
                        Toplam Beklenen: <b className="font-mono text-sm">{totalExpected}</b>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Araç Çubuğu: Arama ve Filtreler */}
            <div className="p-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
                  {activeModule === "RESERVATION" && "TÜM REZERVASYONLAR"}
                  {activeModule === "ARRIVALS" && "BUGÜN GİRİŞ YAPACAKLAR (ARRIVALS)"}
                  {activeModule === "DUE_OUTS" && "BUGÜN ÇIKIŞ YAPACAKLAR (DUE OUTS)"}
                  {activeModule === "CHECKED_OUT" && "ÇIKIŞ YAPMIŞ ODALAR (CHECKED OUT)"}
                  {activeModule === "PAST_RESERVATIONS" && "GEÇMİŞ REZERVASYONLAR (PAST RESERVATIONS)"}
                </h1>
                <span className="text-xs text-slate-500 font-medium">
                  · {filteredTableRows.length} kayıt listeleniyor
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Arama */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      activeModule === "PAST_RESERVATIONS"
                        ? "Oda No, İsim, PNR veya Tip ara..."
                        : "İsim, Oda No, PNR veya Tip..."
                    }
                    className="pl-8 pr-3 py-1.5 w-56 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
                  />
                </div>

                {/* Tarih Filtresi (Sadece Reservation modülünde) */}
                {activeModule === "RESERVATION" && (
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-md px-2 py-1">
                    <Filter className="w-3 h-3 text-slate-500" />
                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none"
                    >
                      <option value="ALL">Tüm Tarihler</option>
                      <option value="TODAY_IN">Bugün Giriş</option>
                      <option value="TODAY_OUT">Bugün Çıkış</option>
                      <option value="TOMORROW_IN">Yarın Giriş</option>
                    </select>
                  </div>
                )}

                {/* Arşiv Durum Filtresi (Sadece Past Reservations modülünde) */}
                {activeModule === "PAST_RESERVATIONS" && (
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-md px-2 py-1">
                    <Filter className="w-3 h-3 text-slate-500" />
                    <select
                      value={pastStatusFilter}
                      onChange={(e) => setPastStatusFilter(e.target.value as any)}
                      className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none"
                    >
                      <option value="ALL">Tüm Arşiv (Tümü)</option>
                      <option value="COMPLETED">Tamamlananlar (Geçmiş/Çıkış)</option>
                      <option value="CANCELLED">İptal Edilenler</option>
                      <option value="NO_SHOW">No-Show (Gelmedi)</option>
                    </select>
                  </div>
                )}

                {/* Ödeme Durumu Filtresi */}
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as "ALL" | PaymentStatus)}
                  className="text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-sky-600"
                >
                  <option value="ALL">Tüm Ödemeler</option>
                  <option value="ODENDI">Ödendi</option>
                  <option value="KISMI_ODENDI">Kısmi Ödendi</option>
                  <option value="ODENMEDI">Ödenmedi</option>
                </select>

                {/* Çoklu Oda Filtresi */}
                <button
                  type="button"
                  onClick={() => setOnlyMultiRoom((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                    onlyMultiRoom
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Grup / Çoklu Oda</span>
                </button>
              </div>
            </div>

            {/* DUE OUTS — CHECK-OUT ÖNCESİ BAKİYE (0 TL) KONTROL UYARISI */}
            {activeModule === "DUE_OUTS" && (() => {
              const pendingRows = filteredTableRows.filter(
                (r) =>
                  r.lifecycle === "INHOUSE" &&
                  Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) > 0
              );
              if (pendingRows.length === 0) return null;
              const pendingTotalSum = pendingRows.reduce(
                (sum, r) =>
                  sum +
                  Math.max(
                    0,
                    r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)
                  ),
                0
              );
              return (
                <div className="px-3 py-2 border-b border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Check-Out Bakiye Kontrolü: <b>{pendingRows.length}</b> çıkış odasında{" "}
                      <b className="font-mono tabular-nums">
                        {pendingTotalSum.toLocaleString("tr-TR")} TL
                      </b>{" "}
                      ödenmemiş bakiye var. Bakiyesi <b>0 TL</b> olmayan odalarda Check-Out işlemi
                      kilitlidir.
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* BULK CHECK-OUT ACTION BAR (SADECE DUE OUTS) */}
            {activeModule === "DUE_OUTS" && (
              <div className="px-3 py-2 border-b border-sky-200 bg-sky-50 flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
                  <Layers className="w-4 h-4 text-sky-600" />
                  <span>
                    Toplu İşlem: {selectedDueOutIds.size} oda seçildi (Yalnızca bakiyesi 0 TL olanlar toplu check-out yapılabilir).
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedDueOutIds.size === 0 || isSubmittingBulkCheckOut}
                    onClick={() => void handleBulkCheckOut()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs tracking-wide cursor-pointer transition shadow-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSubmittingBulkCheckOut ? "İŞLENİYOR..." : `SEÇİLENLERİ TOPLU CHECK-OUT YAP (${selectedDueOutIds.size})`}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Veri Tablosu */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    {activeModule === "DUE_OUTS" && (
                      <th className="py-2.5 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          aria-label="Tümünü Seç"
                          onChange={(e) => {
                            if (e.target.checked) {
                              const eligibleIds = filteredTableRows
                                .filter(
                                  (r) =>
                                    r.lifecycle === "INHOUSE" &&
                                    Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                                )
                                .map((r) => r.id);
                              setSelectedDueOutIds(new Set(eligibleIds));
                            } else {
                              setSelectedDueOutIds(new Set());
                            }
                          }}
                          checked={
                            filteredTableRows.filter(
                              (r) =>
                                r.lifecycle === "INHOUSE" &&
                                Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                            ).length > 0 &&
                            filteredTableRows
                              .filter(
                                (r) =>
                                  r.lifecycle === "INHOUSE" &&
                                  Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                              )
                              .every((r) => selectedDueOutIds.has(r.id))
                          }
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </th>
                    )}
                    {activeModule !== "DUE_OUTS" && (
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort("resCode")}
                          className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>REZ. KODU</span>
                          {renderSortIcon("resCode")}
                        </button>
                      </th>
                    )}
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("roomNumber")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ODA</span>
                        {renderSortIcon("roomNumber")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("guestName")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>MİSAFİR</span>
                        {renderSortIcon("guestName")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("category")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ODA TİPİ</span>
                        {renderSortIcon("category")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("checkIn")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>KONAKLAMA TARİHİ</span>
                        {renderSortIcon("checkIn")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("paidAmount")}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ÖDEME / BAKİYE</span>
                        {renderSortIcon("paidAmount")}
                      </button>
                    </th>
                    {activeModule === "DUE_OUTS" && (
                      <th className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-50/80 text-amber-950">
                        ÖDENECEK TOPLAM
                      </th>
                    )}
                    {activeModule === "CHECKED_OUT" && (
                      <th className="py-2.5 px-3 whitespace-nowrap bg-emerald-50/80 text-emerald-950">
                        ÇIKIŞ ZAMANI
                      </th>
                    )}
                    <th className="py-2.5 px-3">DURUM</th>
                    <th className="py-2.5 px-3 text-right no-print">İŞLEM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTableRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeModule === "DUE_OUTS" ? 9 : activeModule === "CHECKED_OUT" ? 9 : 8}
                        className="py-10 text-center text-slate-500"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <BedDouble className="w-7 h-7 text-slate-300" />
                          <p className="text-xs font-semibold">
                            Seçili filtrelere uygun kayıt bulunamadı.
                          </p>
                          {(searchQuery || paymentFilter !== "ALL" || onlyMultiRoom || dateFilter !== "ALL" || pastStatusFilter !== "ALL") && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery("");
                                setPaymentFilter("ALL");
                                setOnlyMultiRoom(false);
                                setDateFilter("ALL");
                                setPastStatusFilter("ALL");
                              }}
                              className="px-3 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
                            >
                              Filtreleri Temizle
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTableRows.map((row) => {
                      const remaining = Math.max(0, row.totalAmount - row.paidAmount);
                      const payStyle = PAYMENT_BADGE_STYLES[row.paymentStatus];
                      const dueInputVal = dueOutPaymentInputs[row.id] ?? "";
                      const collectedNow = Number(dueInputVal) || 0;
                      const isCancelledOrNoShow = row.lifecycle === "CANCELLED" || row.lifecycle === "NO_SHOW";

                      return (
                        <tr
                          key={row.id}
                          onClick={
                            activeModule === "CHECKED_OUT"
                              ? () => handleOpenCheckedOutOperationCard(row)
                              : undefined
                          }
                          title={
                            activeModule === "CHECKED_OUT"
                              ? "Oda kartını ve REINSTATE işlemini açmak için tıklayın"
                              : undefined
                          }
                          className={
                            isCancelledOrNoShow
                              ? "bg-rose-50 hover:bg-rose-100/80 border-l-4 border-l-rose-600 text-rose-950 transition-colors"
                              : activeModule === "CHECKED_OUT"
                                ? "hover:bg-emerald-50/70 transition-colors cursor-pointer"
                                : "hover:bg-sky-50/40 transition-colors"
                          }
                        >
                          {activeModule === "DUE_OUTS" && (
                            <td className="py-2.5 px-3 text-center">
                              {row.lifecycle === "INHOUSE" ? (() => {
                                const bal = Math.max(0, row.totalAmount - row.paidAmount - (Number(dueOutPaymentInputs[row.id]) || 0));
                                const isZeroBal = bal <= 0;
                                return (
                                  <input
                                    type="checkbox"
                                    disabled={!isZeroBal}
                                    aria-label={`Oda ${row.roomNumber} Seç`}
                                    checked={selectedDueOutIds.has(row.id)}
                                    onChange={(e) => {
                                      const next = new Set(selectedDueOutIds);
                                      if (e.target.checked) next.add(row.id);
                                      else next.delete(row.id);
                                      setSelectedDueOutIds(next);
                                    }}
                                    title={isZeroBal ? "Toplu check-out için seç" : "Bakiyesi 0 olmayan odalar toplu check-out yapılamaz"}
                                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                  />
                                );
                              })() : null}
                            </td>
                          )}

                          {activeModule !== "DUE_OUTS" && (
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{row.resCode}</span>
                                {row.groupId && (
                                  <span
                                    title={`Grup Kodu: ${row.groupId}`}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                                  >
                                    <Layers className="w-2.5 h-2.5" />
                                    GRP
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {/* Oda No */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.roomNumber ? (() => {
                              const assignedRoom = rooms.find((rm) => rm.roomNumber === row.roomNumber);
                              return (
                                <div className="inline-flex items-center gap-1">
                                  <span className="font-mono font-extrabold text-sm text-slate-900 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded">
                                    {row.roomNumber}
                                  </span>
                                  {assignedRoom?.physicalStatus === "OUT_OF_ORDER" && (
                                    <span
                                      title={
                                        assignedRoom.physicalStatusReason
                                          ? `Out Of Order (OOO) · Sebep: ${assignedRoom.physicalStatusReason}`
                                          : "Out Of Order (OOO)"
                                      }
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-extrabold"
                                    >
                                      <Wrench className="w-2.5 h-2.5" />
                                      <span>OOO</span>
                                    </span>
                                  )}
                                  {assignedRoom?.physicalStatus === "CLOSED_TO_SALES" && (
                                    <span
                                      title={
                                        assignedRoom.physicalStatusReason
                                          ? `Satışa Kapalı · Sebep: ${assignedRoom.physicalStatusReason}`
                                          : "Satışa Kapalı (CTS)"
                                      }
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-700 text-white text-[10px] font-extrabold"
                                    >
                                      <span>CTS</span>
                                    </span>
                                  )}
                                  {assignedRoom?.isLocked && (
                                    <span
                                      title="Bu oda yetkili kullanıcı tarafından kilitlenmiştir"
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-extrabold"
                                    >
                                      <Lock className="w-2.5 h-2.5" />
                                      <span>KİLİTLİ</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })() : (
                              <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                ATANMADI
                              </span>
                            )}
                          </td>

                          {/* Misafir */}
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setGuestHistoryQuery(`${row.firstName} ${row.lastName}`);
                                setGuestHistoryOpen(true);
                              }}
                              title="Misafir geçmişini ve önceki ziyaret notlarını görüntüle"
                              className="font-bold text-slate-900 hover:text-sky-700 hover:underline text-left cursor-pointer"
                            >
                              {row.firstName} {row.lastName}
                            </button>
                            {row.notes && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                                <StickyNote className="w-3 h-3 text-amber-500 shrink-0" />
                                <span className="truncate">{row.notes}</span>
                              </div>
                            )}
                          </td>

                          {/* Oda Tipi */}
                          <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {getCategoryName(row.categoryId)}
                          </td>

                          {/* Konaklama Tarihi */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">
                              {formatTrDate(row.checkIn)} — {formatTrDate(row.checkOut)}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1.5 mt-0.5">
                              <span>{formatStayNightsLabel(row.nights, row.accommodationType)}</span>
                              {renderAccommodationTypeBadge(row.accommodationType)}
                            </div>
                          </td>

                          {/* Ödeme & Kalan Bakiye */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {(() => {
                              const extraList = (row.extraCharges || []).filter((c) => !c.isPayment && !c.voided && c.amount > 0);
                              const extraSum = extraList.reduce((acc, c) => acc + c.amount, 0);
                              const baseRoomTotal = Math.max(0, row.totalAmount - extraSum);
                              const baseRoomRemaining = Math.max(0, baseRoomTotal - row.paidAmount);
                              const effectiveLockedRates: LockedExchangeRates | null =
                                row.lifecycle === "INHOUSE" || row.lifecycle === "CHECKED_OUT"
                                  ? row.checkInRates ?? {
                                      ...DEFAULT_EXCHANGE_RATES,
                                      lockedDate: row.checkIn,
                                      bulletinDate: formatTrDate(row.checkIn),
                                      source: "GİRİŞ SABİT",
                                    }
                                  : null;
                              const rateDiffersFromToday =
                                effectiveLockedRates !== null &&
                                (Math.abs(exchangeRates.EUR - effectiveLockedRates.EUR) > 0.0001 ||
                                  Math.abs(exchangeRates.USD - effectiveLockedRates.USD) > 0.0001 ||
                                  Math.abs(exchangeRates.GBP - effectiveLockedRates.GBP) > 0.0001);
                              return (
                                <>
                                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                                    {row.paidAmount.toLocaleString("tr-TR")} /{" "}
                                    {row.totalAmount.toLocaleString("tr-TR")} TL
                                  </div>
                                  <div className="mt-0.5 flex items-center justify-end gap-1.5">
                                    {remaining > 0 && (
                                      <span className="text-[11px] font-bold text-rose-700 font-mono tabular-nums">
                                        Kalan: {remaining.toLocaleString("tr-TR")} TL
                                      </span>
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${payStyle.bg} ${payStyle.text} ${payStyle.border}`}
                                    >
                                      {payStyle.label}
                                    </span>
                                  </div>
                                  {extraList.length > 0 && (
                                    <div className="mt-1.5 pt-1.5 border-t border-indigo-200/80 bg-indigo-50/80 border border-indigo-200 rounded px-2 py-1 text-left">
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-indigo-900">
                                        <span className="inline-flex items-center gap-1">
                                          <Receipt className="w-2.5 h-2.5 text-indigo-600" />
                                          <span>POST HİZMETLER</span>
                                        </span>
                                        <span className="font-mono tabular-nums">
                                          +{extraSum.toLocaleString("tr-TR")} TL
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex flex-col gap-0.5">
                                        {extraList.map((item) => (
                                          <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-2 text-[10px] text-indigo-800"
                                          >
                                            <span className="truncate max-w-[145px] font-semibold">
                                              {item.serviceNote}
                                            </span>
                                            <span className="font-mono font-bold tabular-nums shrink-0">
                                              +{item.amount.toLocaleString("tr-TR")} TL
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                      {remaining > 0 && (
                                        <div className="mt-1 pt-1 border-t border-indigo-200 flex items-center justify-between gap-2 text-[10px] font-extrabold text-rose-800">
                                          <span>
                                            Çıkışta Ödenecek
                                            {baseRoomRemaining > 0
                                              ? ` (Oda ${baseRoomRemaining.toLocaleString("tr-TR")} + POST ${extraSum.toLocaleString("tr-TR")})`
                                              : ""}
                                            :
                                          </span>
                                          <span className="font-mono tabular-nums shrink-0">
                                            {remaining.toLocaleString("tr-TR")} TL
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  {row.checkInPayment && (
                                    <div
                                      className="mt-1.5 bg-teal-50/90 border border-teal-200 rounded px-2 py-1 text-left"
                                      title="INHOUSE Rack kartından girilen ve Check-In günü kurundan kilitlenen ödeme"
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-teal-950">
                                        <span className="inline-flex items-center gap-1">
                                          <CheckCircle2 className="w-2.5 h-2.5 text-teal-700" />
                                          <span>
                                            Check-In Ödeme ({formatTrDate(row.checkInPayment.lockedDate)})
                                          </span>
                                        </span>
                                        <span className="text-[9px] px-1 rounded bg-teal-100 text-teal-900">
                                          KUR KİLİTLİ
                                        </span>
                                      </div>
                                      <div className="mt-0.5 font-mono text-[10px] font-bold text-teal-900 tabular-nums">
                                        {formatForeignCurrencyValue(
                                          row.checkInPayment.amount,
                                          row.checkInPayment.currency
                                        )}{" "}
                                        ={" "}
                                        {row.checkInPayment.tlAmount.toLocaleString("tr-TR", {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}{" "}
                                        TL
                                      </div>
                                      <div className="text-[9px] font-mono text-teal-800 tabular-nums">
                                        1 {PAYMENT_CURRENCY_LABELS[row.checkInPayment.currency]} ={" "}
                                        {row.checkInPayment.lockedRate.toFixed(4)} TL
                                      </div>
                                    </div>
                                  )}
                                  {effectiveLockedRates ? (
                                    <div
                                      className="mt-1.5 bg-emerald-50/80 border border-emerald-200 rounded px-2 py-1 text-left"
                                      title="Check-In tarihinde sabitlenen oda kuru (Check-Out sırasında kur farkı oluşmaz)"
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-emerald-900">
                                        <span className="inline-flex items-center gap-1">
                                          <Lock className="w-2.5 h-2.5 text-emerald-700" />
                                          <span>
                                            Giriş Kuru ({formatTrDate(effectiveLockedRates.lockedDate)})
                                          </span>
                                        </span>
                                        <span className="text-[9px] px-1 rounded bg-emerald-100 text-emerald-800">
                                          KUR FARKI YOK
                                        </span>
                                      </div>
                                      <div className="mt-0.5 font-mono text-[10px] text-emerald-800 tabular-nums">
                                        EUR {effectiveLockedRates.EUR.toFixed(4)} · USD{" "}
                                        {effectiveLockedRates.USD.toFixed(4)} · GBP{" "}
                                        {effectiveLockedRates.GBP.toFixed(4)}
                                      </div>
                                      {remaining > 0 && (
                                        <div className="mt-0.5 font-mono text-[10px] font-bold text-slate-800 tabular-nums">
                                          Kalan: {(remaining / effectiveLockedRates.EUR).toFixed(2)} € ·{" "}
                                          {(remaining / effectiveLockedRates.USD).toFixed(2)} $ ·{" "}
                                          {(remaining / effectiveLockedRates.GBP).toFixed(2)} £
                                        </div>
                                      )}
                                      {rateDiffersFromToday && (
                                        <div className="mt-0.5 text-[9px] font-semibold text-emerald-700">
                                          Güncel kur ({exchangeRates.EUR.toFixed(4)} /{" "}
                                          {exchangeRates.USD.toFixed(4)}) yerine Check-In kuru sabitlendi.
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div
                                      className="mt-1.5 bg-sky-50/70 border border-sky-200 rounded px-2 py-1 text-left"
                                      title="Aktif TCMB kuru üzerinden dinamik döviz karşılığı (Check-In anında sabitlenir)"
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-sky-900">
                                        <span>
                                          TCMB {activeRateType === "FOREX_BUYING" ? "Alış" : "Satış"} (
                                          {ratesMeta.bulletinDate || formatTrDate(systemToday)})
                                        </span>
                                        <span className="text-[9px] px-1 rounded bg-sky-100 text-sky-800">
                                          GÜNCEL KUR
                                        </span>
                                      </div>
                                      <div className="mt-0.5 font-mono text-[10px] text-sky-900 tabular-nums">
                                        {remaining > 0 ? "Kalan: " : "Total: "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.EUR
                                        ).toFixed(2)}{" "}
                                        € ·{" "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.USD
                                        ).toFixed(2)}{" "}
                                        $ ·{" "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.GBP
                                        ).toFixed(2)}{" "}
                                        £
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </td>

                          {/* DUE OUTS: Check-Out Sırasında Ödenecek Toplam Tutar */}
                          {activeModule === "DUE_OUTS" && (
                            <td className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-50/35">
                              {(() => {
                                const postPayRemaining = Math.max(0, remaining - collectedNow);
                                const effectiveLocked =
                                  row.checkInRates ?? {
                                    ...DEFAULT_EXCHANGE_RATES,
                                    lockedDate: row.checkIn,
                                    bulletinDate: formatTrDate(row.checkIn),
                                    source: "GİRİŞ SABİT",
                                  };
                                if (row.lifecycle === "CHECKED_OUT") {
                                  return (
                                    <div className="flex flex-col items-end">
                                      <span className="font-mono font-extrabold text-sm text-emerald-700 tabular-nums">
                                        0 TL
                                      </span>
                                      <span className="text-[10px] font-bold text-emerald-700">
                                        Çıkış Hesabı Kapandı
                                      </span>
                                    </div>
                                  );
                                }
                                return (
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span
                                      className={`font-mono font-extrabold text-sm tabular-nums ${
                                        remaining > 0 ? "text-rose-700" : "text-emerald-700"
                                      }`}
                                    >
                                      {remaining.toLocaleString("tr-TR")} TL
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                      Toplam: {row.totalAmount.toLocaleString("tr-TR")} TL
                                    </span>
                                    {remaining > 0 && collectedNow > 0 && (
                                      <span
                                        className={`text-[10px] font-mono font-extrabold tabular-nums ${
                                          postPayRemaining === 0
                                            ? "text-emerald-700"
                                            : "text-amber-800"
                                        }`}
                                      >
                                        Tahsilat Sonrası: {postPayRemaining.toLocaleString("tr-TR")} TL
                                      </span>
                                    )}
                                    {remaining > 0 && (
                                      <span className="text-[10px] font-mono text-slate-600 tabular-nums">
                                        {(remaining / effectiveLocked.EUR).toFixed(2)} € ·{" "}
                                        {(remaining / effectiveLocked.USD).toFixed(2)} $
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          )}

                          {/* CHECKED OUT: Çıkış Zamanı & İş Günü */}
                          {activeModule === "CHECKED_OUT" && (
                            <td className="py-2.5 px-3 whitespace-nowrap bg-emerald-50/35">
                              <div className="font-mono font-bold text-emerald-900">
                                {row.checkedOutAt || "—"}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {formatTrDate(row.checkedOutBusinessDate || row.checkOut)}
                              </div>
                            </td>
                          )}

                          {/* Konaklama Durumu */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.lifecycle === "CONFIRMED" && (() => {
                              const assignedRoom = row.roomNumber ? rooms.find(r => r.roomNumber === row.roomNumber) : null;
                              const isDirty = assignedRoom?.isDirty ? true : false;
                              return assignedRoom ? (
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold text-[11px] ${
                                  isDirty ? "bg-amber-100 border-amber-300 text-amber-900" : "bg-emerald-100 border-emerald-300 text-emerald-900"
                                }`}>
                                  {isDirty ? <AlertCircle className="w-3 h-3 text-amber-700" /> : <CheckCircle2 className="w-3 h-3 text-emerald-700" />}
                                  {isDirty ? "KİRLİ" : "TEMİZ"}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px]">
                                  ODA ATANMADI
                                </span>
                              );
                            })()}
                            {row.lifecycle === "INHOUSE" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 border border-sky-300 text-sky-900 font-bold text-[11px]">
                                <BedDouble className="w-3 h-3 text-sky-700" />
                                INHOUSE {row.checkedInAt ? `(${row.checkedInAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "CHECKED_OUT" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                CHECKED OUT {row.checkedOutAt ? `(${row.checkedOutAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "PAST" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-[11px]">
                                <History className="w-3 h-3 text-indigo-700" />
                                PAST {row.checkedOutAt ? `(${row.checkedOutAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "CANCELLED" && (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[11px] w-fit">
                                  <Ban className="w-3 h-3 text-rose-700" />
                                  İPTAL EDİLDİ {row.cancelledAt ? `(${row.cancelledAt})` : ""}
                                </span>
                                {row.cancellationReason && (
                                  <span
                                    title={row.cancellationReason}
                                    className="text-[10px] text-rose-700 font-medium max-w-[180px] truncate"
                                  >
                                    Neden: {row.cancellationReason}
                                  </span>
                                )}
                              </div>
                            )}
                            {row.lifecycle === "NO_SHOW" && (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-rose-600 text-white font-black text-[11px] w-fit shadow-xs">
                                  <Ban className="w-3 h-3 text-white" />
                                  NO-SHOW {row.cancelledAt ? `(${row.cancelledAt})` : ""}
                                </span>
                                {row.cancellationReason && (
                                  <span
                                    title={row.cancellationReason}
                                    className="text-[10px] text-rose-800 font-semibold max-w-[180px] truncate"
                                  >
                                    Neden: {row.cancellationReason}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* İşlem Butonları */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1.5">
                              {/* DUE OUTS Ödeme Al & Check-Out */}
                              {activeModule === "DUE_OUTS" && row.lifecycle === "INHOUSE" && (
                                <>
                                  {remaining > 0 && (
                                    <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-300 rounded px-1.5 py-0.5">
                                      <input
                                        type="number"
                                        min={0}
                                        max={remaining}
                                        value={dueInputVal}
                                        onChange={(e) =>
                                          setDueOutPaymentInputs((prev) => ({
                                            ...prev,
                                            [row.id]: e.target.value,
                                          }))
                                        }
                                        placeholder={`${remaining} TL`}
                                        className="w-20 px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-amber-300 rounded focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDueOutPaymentInputs((prev) => ({
                                            ...prev,
                                            [row.id]: String(remaining),
                                          }))
                                        }
                                        className="text-[10px] font-extrabold text-amber-900 hover:underline px-1 cursor-pointer"
                                        title="Kalan bakiyeyi otomatik doldur"
                                      >
                                        TAM
                                      </button>
                                    </div>
                                  )}
                                  {(() => {
                                    const netBalance = Math.max(0, remaining - collectedNow);
                                    const hasOpenBalance = netBalance > 0;
                                    return (
                                      <>
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-extrabold ${
                                            hasOpenBalance
                                              ? "bg-rose-50 border-rose-300 text-rose-800"
                                              : "bg-emerald-50 border-emerald-300 text-emerald-800"
                                          }`}
                                          title={
                                            hasOpenBalance
                                              ? `Check-Out öncesinde kalan ${netBalance.toLocaleString("tr-TR")} TL tahsil edilerek bakiye 0 TL yapılmalıdır`
                                              : "Bakiye 0 TL — Check-Out için hazır"
                                          }
                                        >
                                          {hasOpenBalance ? (
                                            <>
                                              <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                                              <span>
                                                Bakiye 0 değil ({netBalance.toLocaleString("tr-TR")} TL)
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                              <span>Bakiye: 0 TL</span>
                                            </>
                                          )}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={hasOpenBalance}
                                          onClick={() => handleCheckOut(row, collectedNow)}
                                          title={
                                            hasOpenBalance
                                              ? `BALANCE (${netBalance.toLocaleString("tr-TR")} TL) sıfır olmadan Check-Out yapılamaz`
                                              : "BALANCE: 0 TL — Check-Out Yap"
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-extrabold text-[11px] ${
                                            hasOpenBalance
                                              ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                                              : "bg-amber-500 hover:bg-amber-600 text-amber-950 cursor-pointer"
                                          }`}
                                        >
                                          <LogOut className="w-3 h-3" />
                                          <span>CHECK-OUT</span>
                                        </button>
                                      </>
                                    );
                                  })()}
                                </>
                              )}

                              {activeModule === "DUE_OUTS" &&
                                row.lifecycle === "CHECKED_OUT" &&
                                (row.checkedOutBusinessDate || row.checkOut) === systemToday && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoCheckOut(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                                >
                                  <Undo2 className="w-3 h-3" />
                                  <span>GERİ AL</span>
                                </button>
                              )}

                              {/* ARRIVALS & RESERVATION (Bugün Giriş) Check-In / Undo */}
                              {((activeModule === "ARRIVALS" || (activeModule === "RESERVATION" && row.checkIn === systemToday)) && row.lifecycle === "CONFIRMED") && (
                                <button
                                  type="button"
                                  onClick={() => handleCheckIn(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] tracking-wide shadow-xs cursor-pointer"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>CHECK-IN</span>
                                </button>
                              )}

                              {activeModule === "RESERVATION" &&
                                row.lifecycle === "INHOUSE" &&
                                row.checkOut > systemToday && (
                                  <button
                                    type="button"
                                    onClick={() => openEarlyCheckOutModal(row)}
                                    title="Kalmadığı geceleri POST ederek erken çıkış işlemi başlat"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold text-[11px] cursor-pointer"
                                  >
                                    <LogOut className="w-3 h-3" />
                                    <span>ERKEN ÇIKIŞ</span>
                                  </button>
                                )}

                              {activeModule === "ARRIVALS" &&
                                row.lifecycle === "INHOUSE" &&
                                (row.checkedInBusinessDate || row.checkIn) === systemToday && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoCheckIn(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                                >
                                  <Undo2 className="w-3 h-3" />
                                  <span>GERİ AL</span>
                                </button>
                              )}

                              {(activeModule === "PAST_RESERVATIONS" || row.lifecycle === "PAST") && (
                                <button
                                  type="button"
                                  onClick={() => setHistoryStayModalRes(row)}
                                  title="Bu odanın konaklama sırasındaki tüm işlemlerini deaktive Operasyon Kartında görüntüle"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5 text-sky-300" />
                                  <span>HISTORY</span>
                                </button>
                              )}

                              {activeModule === "RESERVATION" &&
                                row.roomNumber &&
                                (() => {
                                  const assignedRoom = rooms.find(
                                    (rm) => rm.roomNumber === row.roomNumber
                                  );
                                  if (!assignedRoom) return null;
                                  const isBlocked =
                                    assignedRoom.physicalStatus === "OUT_OF_ORDER" ||
                                    assignedRoom.physicalStatus === "CLOSED_TO_SALES";
                                  return isBlocked ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRoomPhysicalStatusModal(
                                          assignedRoom.roomNumber,
                                          "AVAILABLE",
                                          "Reservation Modülü"
                                        )
                                      }
                                      title={`Oda ${assignedRoom.roomNumber} satışa aç`}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>SATIŞA AÇ</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRoomPhysicalStatusModal(
                                          assignedRoom.roomNumber,
                                          "OUT_OF_ORDER",
                                          "Reservation Modülü"
                                        )
                                      }
                                      title={`Oda ${assignedRoom.roomNumber} Out Of Order (OOO) yap`}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-slate-700 hover:bg-slate-800 text-white font-extrabold text-[11px] cursor-pointer"
                                    >
                                      <Wrench className="w-3 h-3" />
                                      <span>OOO</span>
                                    </button>
                                  );
                                })()}

                              {activeModule === "CHECKED_OUT" && (() => {
                                const canReinstateRowToday =
                                  row.lifecycle === "CHECKED_OUT" &&
                                  (row.checkedOutBusinessDate || row.checkOut) === systemToday;
                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenCheckedOutOperationCard(row);
                                    }}
                                    title={
                                      canReinstateRowToday
                                        ? "Check-Out oda kartını ve REINSTATE seçeneğini aç"
                                        : "Check-Out oda kartını salt okunur görüntüle"
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-extrabold text-[11px] cursor-pointer shadow-2xs ${
                                      canReinstateRowToday
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                        : "bg-slate-700 hover:bg-slate-800 text-white"
                                    }`}
                                  >
                                    {canReinstateRowToday ? (
                                      <>
                                        <Undo2 className="w-3.5 h-3.5" />
                                        <span>ODA KARTI / REINSTATE</span>
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>ODA KARTI</span>
                                      </>
                                    )}
                                  </button>
                                );
                              })()}

                              {/* Ortak Kart Görüntüle / Düzenle */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setResModal({ isOpen: true, mode: "EDIT", target: row });
                                }}
                                title="Rezervasyon Kartını Aç"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>KART</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* MODÜL 3: INHOUSE / RACK (4 KAT x 5 ODA GÖRSEL ODA RACK'İ)        */}
        {/* ================================================================ */}
        {activeModule === "INHOUSE_RACK" && (
          <div className="flex flex-col gap-3">
            {/* Rack Filtre & Durum Özeti Çubuğu */}
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <Grid className="w-4 h-4 text-sky-600" />
                <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
                  ODA RACK & HOUSEKEEPING DURUMU
                </h1>
                <span className="text-xs text-slate-500">
                  · RACK KART (Operasyon ve Oda Detayı) açmak için karta çift tıklayın
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rackSearchQuery}
                    onChange={(e) => setRackSearchQuery(e.target.value)}
                    placeholder="Oda No veya Misafir Ara..."
                    className="pl-8 pr-3 py-1 w-48 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setRackFilter("ALL")}
                  className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                    rackFilter === "ALL"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  TÜMÜ ({rooms.length})
                </button>
                {(
                  ["INHOUSE", "BOS", "DUE_OUT", "OUT_OF_ORDER", "CLOSED_TO_SALES"] as RackDisplayStatus[]
                ).map((st) => {
                  const cfg = RACK_STATUS_STYLES[st];
                  const active = rackFilter === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setRackFilter(st)}
                      className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer transition-colors ${
                        active
                          ? "ring-2 ring-slate-900 ring-offset-1 " + cfg.badgeBg + " " + cfg.badgeText
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {cfg.label} ({rackStats.counts[st]})
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setOnlyDirtyRack((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                    onlyDirtyRack
                      ? "bg-amber-400 border-amber-500 text-amber-950"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Sadece Kirli ({rackStats.dirtyCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyLockedRack((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                    onlyLockedRack
                      ? "bg-rose-600 border-rose-700 text-white"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>Sadece Kilitli ({rackStats.lockedCount})</span>
                </button>
                {overdueTeknikAlerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyOverdueTeknikRack((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-extrabold border cursor-pointer transition ${
                      onlyOverdueTeknikRack
                        ? "bg-rose-700 border-rose-800 text-white ring-2 ring-rose-300"
                        : "bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100"
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                    <span>24s+ Teknik ({overdueTeknikAlerts.length})</span>
                  </button>
                )}

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-bold text-slate-700">
                  <ArrowUpDown className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <label
                    htmlFor="rack-sort-select"
                    className="text-[11px] font-semibold text-slate-500 whitespace-nowrap"
                  >
                    Sırala:
                  </label>
                  <select
                    id="rack-sort-select"
                    aria-label="Oda Rack Sıralaması"
                    value={rackSortBy}
                    onChange={(e) =>
                      setRackSortBy(
                        e.target.value as
                          | "FLOOR_DESC"
                          | "FLOOR_ASC"
                          | "CLEANLINESS_DIRTY_FIRST"
                          | "CLEANLINESS_CLEAN_FIRST"
                          | "OCCUPANCY_STATE"
                      )
                    }
                    className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer pr-1"
                  >
                    <option value="FLOOR_DESC">Kat (4. Kat → 1. Kat)</option>
                    <option value="FLOOR_ASC">Kat (1. Kat → 4. Kat)</option>
                    <option value="CLEANLINESS_DIRTY_FIRST">Temizlik (Kirli Önce)</option>
                    <option value="CLEANLINESS_CLEAN_FIRST">Temizlik (Temiz Önce)</option>
                    <option value="OCCUPANCY_STATE">Doluluk Durumu (Due Out → Boş → Inhouse)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 24 Saatten Uzun Süredir Bekleyen 'Teknik' Talep Otomatik Uyarı Paneli */}
            {overdueTeknikAlerts.length > 0 && dismissedTeknikAlertSig !== overdueTeknikSig && (
              <div
                role="alert"
                className="rounded-[var(--pms-radius)] border-2 border-rose-400 bg-rose-50/95 p-3.5 shadow-sm flex flex-col gap-2.5 no-print"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-md bg-rose-600 text-white animate-pulse shrink-0">
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-xs font-extrabold text-rose-950 tracking-wide uppercase">
                        OTOMATİK TEKNİK UYARISI — 24 SAATTEN UZUN SÜREDİR BEKLEYEN TALEP ({overdueTeknikAlerts.length} ODA)
                      </h2>
                      <p className="text-[11px] font-medium text-rose-800">
                        Aşağıdaki odalardaki Teknik arıza/bakım talepleri 24 saatlik SLA süresini aşmıştır. İlgili oda kartını açıp SOLVED olarak kapatabilirsiniz.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedTeknikAlertSig(overdueTeknikSig)}
                    title="Uyarı panelini şimdilik gizle"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-300 bg-white hover:bg-rose-100 text-rose-800 text-[11px] font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Gizle</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {overdueTeknikAlerts.map((alert) => (
                    <div
                      key={alert.roomNumber}
                      className="flex items-center justify-between gap-2 bg-white rounded-md border border-rose-300 px-3 py-2 shadow-2xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-extrabold text-xs text-rose-950">
                            Oda {alert.roomNumber}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-extrabold">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{alert.elapsedLabel}</span>
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 font-medium truncate mt-0.5" title={alert.note}>
                          {alert.note}
                        </p>
                      </div>
                      {alert.room && (
                        <button
                          type="button"
                          onClick={() => handleOpenRackCard(alert.room!)}
                          className="shrink-0 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold cursor-pointer transition"
                        >
                          Oda Kartı
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Katlı veya Sıralamalı Oda Gridi */}
            <div className="flex flex-col gap-3">
              {(() => {
                const matchingRackRooms = rooms.filter((rm) => {
                  if (rackFilter !== "ALL" && getRackDisplayStatus(rm) !== rackFilter) return false;
                  if (onlyDirtyRack && !rm.isDirty) return false;
                  if (onlyLockedRack && !rm.isLocked) return false;
                  if (onlyOverdueTeknikRack && !overdueTeknikRoomsMap.has(rm.roomNumber)) return false;
                  if (rackSearchQuery.trim()) {
                    const q = rackSearchQuery.trim().toLocaleLowerCase("tr-TR");
                    const roomNoMatch = rm.roomNumber.toLocaleLowerCase("tr-TR").includes(q);
                    const activeGuest = reservations.find(
                      (r) => r.lifecycle === "INHOUSE" && r.roomNumber === rm.roomNumber
                    );
                    const guestNameMatch = activeGuest
                      ? `${activeGuest.firstName} ${activeGuest.lastName}`.toLocaleLowerCase("tr-TR").includes(q)
                      : false;
                    if (!roomNoMatch && !guestNameMatch) return false;
                  }
                  return true;
                });

                const occupancyRank: Record<RackDisplayStatus, number> = {
                  DUE_OUT: 0,
                  BOS: 1,
                  INHOUSE: 2,
                  OUT_OF_ORDER: 3,
                  CLOSED_TO_SALES: 4,
                };

                const sections: Array<{ key: string; title: string; rooms: HotelRoom[] }> =
                  rackSortBy === "FLOOR_DESC" || rackSortBy === "FLOOR_ASC"
                    ? (rackSortBy === "FLOOR_ASC" ? [1, 2, 3, 4] : [4, 3, 2, 1])
                        .map((floorNum) => ({
                          key: `floor-${floorNum}`,
                          title: `${floorNum}. KAT ODALARI`,
                          rooms: matchingRackRooms
                            .filter((rm) => rm.floor === floorNum)
                            .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber)),
                        }))
                        .filter((sec) => sec.rooms.length > 0)
                    : [
                        {
                          key: `sorted-${rackSortBy}`,
                          title:
                            rackSortBy === "CLEANLINESS_DIRTY_FIRST"
                              ? "TÜM ODALAR — TEMİZLİK SIRASI (KİRLİ ÖNCE)"
                              : rackSortBy === "CLEANLINESS_CLEAN_FIRST"
                                ? "TÜM ODALAR — TEMİZLİK SIRASI (TEMİZ ÖNCE)"
                                : "TÜM ODALAR — DOLULUK DURUMUNA GÖRE SIRALI",
                          rooms: [...matchingRackRooms].sort((a, b) => {
                            if (rackSortBy === "CLEANLINESS_DIRTY_FIRST") {
                              const dirtyCmp = (b.isDirty ? 1 : 0) - (a.isDirty ? 1 : 0);
                              if (dirtyCmp !== 0) return dirtyCmp;
                              return a.roomNumber.localeCompare(b.roomNumber);
                            }
                            if (rackSortBy === "CLEANLINESS_CLEAN_FIRST") {
                              const cleanCmp = (a.isDirty ? 1 : 0) - (b.isDirty ? 1 : 0);
                              if (cleanCmp !== 0) return cleanCmp;
                              return a.roomNumber.localeCompare(b.roomNumber);
                            }
                            // OCCUPANCY_STATE: DUE_OUT -> BOS -> INHOUSE -> OUT_OF_ORDER -> CLOSED_TO_SALES
                            const stA = getRackDisplayStatus(a);
                            const stB = getRackDisplayStatus(b);
                            const rankCmp = occupancyRank[stA] - occupancyRank[stB];
                            if (rankCmp !== 0) return rankCmp;
                            const dirtyCmp = (b.isDirty ? 1 : 0) - (a.isDirty ? 1 : 0);
                            if (dirtyCmp !== 0) return dirtyCmp;
                            return a.roomNumber.localeCompare(b.roomNumber);
                          }),
                        },
                      ].filter((sec) => sec.rooms.length > 0);

                if (sections.length === 0) {
                  return (
                    <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-8 text-center text-xs font-semibold text-slate-500">
                      Seçili filtrelere uygun oda bulunmuyor.
                    </div>
                  );
                }

                return sections.map((section) => (
                  <div
                    key={section.key}
                    className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-xs font-extrabold text-slate-700 tracking-wide">
                        {section.title}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {section.rooms.length} Oda
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                      {section.rooms.map((room) => {
                        const rackSt = getRackDisplayStatus(room);
                        const style = RACK_STATUS_STYLES[rackSt];
                        const guest = reservations.find(
                          (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
                        );
                        const reqs = activeInhouseRoomRequests[room.roomNumber];
                        const openTeknikCount = reqs?.teknikNotes
                          ? reqs.teknikNotes.filter((n) => !n.solved).length
                          : reqs?.teknik
                            ? 1
                            : 0;
                        const openHkCount = reqs?.hkNotes
                          ? reqs.hkNotes.filter((n) => !n.solved).length
                          : reqs?.hk
                            ? 1
                            : 0;
                        const openResepsiyonCount = reqs?.resepsiyonNotes
                          ? reqs.resepsiyonNotes.filter((n) => !n.solved).length
                          : reqs?.resepsiyon
                            ? 1
                            : 0;
                        const hasTeknik = openTeknikCount > 0;
                        const overdueTeknikInfo = overdueTeknikRoomsMap.get(room.roomNumber);
                        const hasHk = openHkCount > 0;
                        const hasResepsiyon = openResepsiyonCount > 0;

                        const isDragActive = Boolean(draggedInhouseResId);
                        const movingRes = isDragActive ? reservations.find(r => r.id === draggedInhouseResId) : null;
                        const isSameRoom = movingRes?.roomNumber === room.roomNumber;
                        const roomBlockConflict = movingRes ? reservations.find(
                          (other) =>
                            other.id !== movingRes.id &&
                            (other.lifecycle === "INHOUSE") &&
                            other.roomNumber === room.roomNumber &&
                            movingRes.checkIn < other.checkOut &&
                            other.checkIn < movingRes.checkOut
                        ) : null;
                        const isOutOfOrderOrClosed = room.physicalStatus === "OUT_OF_ORDER" || room.physicalStatus === "CLOSED_TO_SALES";
                        const isDirtyRoom = Boolean(room.isDirty);
                        const isInvalidTarget = isDragActive && (isSameRoom || Boolean(roomBlockConflict) || isOutOfOrderOrClosed || isDirtyRoom);
                        const isValidTarget = isDragActive && !isInvalidTarget;
                        const isHovered = dragOverRoomNumber === room.roomNumber;
                        const guestNorm = guest
                          ? `${guest.firstName} ${guest.lastName}`.trim().toLocaleLowerCase("tr-TR")
                          : "";
                        const guestCrmProfile = guestNorm
                          ? guestProfiles.find((p) => p.fullNameNormalized === guestNorm) || null
                          : null;
                        const guestRepeatStays = guestNorm
                          ? reservations.filter(
                              (r) =>
                                r.lifecycle !== "CANCELLED" &&
                                `${r.firstName} ${r.lastName}`.trim().toLocaleLowerCase("tr-TR") ===
                                  guestNorm
                            ).length
                          : 0;
                        const guestVipTier = guest
                          ? guestCrmProfile?.vipTier ||
                            (guestRepeatStays >= 3 ? "VIP" : "STANDARD")
                          : null;
                        const guestNationality = guest
                          ? guestCrmProfile?.nationality?.trim() || "Belirtilmedi"
                          : null;
                        const guestRemainingNights = guest
                          ? Math.round(
                              (new Date(`${guest.checkOut}T00:00:00Z`).getTime() -
                                new Date(`${systemToday}T00:00:00Z`).getTime()) /
                                86400000
                            )
                          : null;

                        return (
                          <div
                            key={room.roomNumber}
                            draggable={Boolean(guest)}
                            onDragStart={(e) => {
                              if (guest) {
                                setDraggedInhouseResId(guest.id);
                                e.dataTransfer.setData("text/plain", guest.id);
                              }
                            }}
                            onDragEnd={() => {
                              setDraggedInhouseResId(null);
                              setDragOverRoomNumber(null);
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverRoomNumber !== room.roomNumber) {
                                setDragOverRoomNumber(room.roomNumber);
                              }
                            }}
                            onDragLeave={() => {
                              if (dragOverRoomNumber === room.roomNumber) {
                                setDragOverRoomNumber(null);
                              }
                            }}
                            onDrop={async (e) => {
                              e.preventDefault();
                              setDraggedInhouseResId(null);
                              setDragOverRoomNumber(null);
                              const resId = e.dataTransfer.getData("text/plain");
                              if (!resId) return;
                              await handleDropInhouseRackRoomChange(resId, room.roomNumber);
                            }}
                            onDoubleClick={() => handleOpenRackCard(room)}
                            className={`group relative hover:z-30 focus-within:z-30 rounded-[var(--pms-radius)] border transition-all select-none cursor-pointer flex flex-col justify-between ${
                              tokens.density === "COMPACT" ? "p-3 gap-2" : "p-4 gap-3"
                            } ${isDirtyRoom ? "bg-red-50/95" : style.cardBg} ${
                              isDirtyRoom
                                ? "border-red-500 ring-2 ring-red-400/75 shadow-sm shadow-red-100"
                                : room.isLocked
                                  ? "border-rose-500 ring-2 ring-rose-400/50"
                                  : overdueTeknikInfo
                                    ? "border-rose-500 ring-2 ring-rose-400/60"
                                    : style.cardBorder
                            } ${
                              isDragActive
                                ? isHovered
                                  ? isValidTarget
                                    ? "ring-4 ring-emerald-500 bg-emerald-100/95 shadow-2xl scale-[1.03] z-20"
                                    : "ring-4 ring-rose-500 bg-rose-100/95 shadow-2xl opacity-80 z-20"
                                  : isValidTarget
                                    ? "ring-2 ring-dashed ring-emerald-500 bg-emerald-50/50"
                                    : "opacity-75"
                                : "hover:-translate-y-0.5"
                            }`}
                          >
                            {/* Bilgilendirici Hover Tooltip (Uyruk, VIP Durumu, Kalan Gece) */}
                            {!isDragActive && (
                              <div
                                role="tooltip"
                                className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute bottom-full left-0 mb-2 w-64 z-50 bg-slate-900 text-white rounded-lg shadow-xl border border-slate-700 p-3 text-[11px]"
                              >
                                {guest ? (
                                  <div className="flex flex-col gap-1.5">
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-1.5">
                                      <span className="font-bold text-white truncate">
                                        {guest.firstName} {guest.lastName}
                                      </span>
                                      <span className="font-mono text-[10px] text-sky-300 shrink-0">
                                        {guest.resCode}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                                        <Globe className="w-3 h-3 text-sky-400 shrink-0" />
                                        <span>Uyruk:</span>
                                      </span>
                                      <span className="font-semibold text-white truncate">
                                        {guestNationality}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                                        <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                                        <span>VIP Durumu:</span>
                                      </span>
                                      <span
                                        className={`font-bold ${
                                          guestVipTier === "VVIP" || guestVipTier === "VIP"
                                            ? "text-amber-300"
                                            : guestVipTier === "BLACKLIST"
                                              ? "text-rose-300"
                                              : "text-slate-200"
                                        }`}
                                      >
                                        {guestVipTier === "VVIP"
                                          ? "VVIP"
                                          : guestVipTier === "VIP"
                                            ? "VIP"
                                            : guestVipTier === "BLACKLIST"
                                              ? "BLACKLIST"
                                              : "Standart"}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                                        <Moon className="w-3 h-3 text-indigo-300 shrink-0" />
                                        <span>Kalan Gece:</span>
                                      </span>
                                      <span
                                        className={`font-mono tabular-nums font-bold ${
                                          (guestRemainingNights ?? 0) <= 0
                                            ? "text-amber-300"
                                            : "text-emerald-300"
                                        }`}
                                      >
                                        {guestRemainingNights === null
                                          ? "—"
                                          : guestRemainingNights < 0
                                            ? `${Math.abs(guestRemainingNights)} Gece Gecikme`
                                            : guestRemainingNights === 0
                                              ? "0 Gece (Bugün Çıkış)"
                                              : `${guestRemainingNights} Gece / ${guest.nights} Gece`}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 border-t border-slate-700/80 pt-1 text-[10px] text-slate-400 font-mono">
                                      <span>Çıkış: {formatTrDate(guest.checkOut)}</span>
                                      <span>{room.isDirty ? "KİRLİ" : "TEMİZ"}</span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-1">
                                      <span className="font-bold text-white font-mono">
                                        Oda {room.roomNumber}
                                      </span>
                                      <span className="text-[10px] font-semibold text-slate-300">
                                        {style.label}
                                      </span>
                                    </div>
                                    <div className="text-slate-300">
                                      {getCategoryName(room.categoryId)} ·{" "}
                                      <span
                                        className={
                                          room.isDirty
                                            ? "text-amber-300 font-bold"
                                            : "text-emerald-300 font-bold"
                                        }
                                      >
                                        {room.isDirty ? "KİRLİ" : "TEMİZ"}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {room.physicalStatusReason || "Mevcut konaklayan misafir yok"}
                                    </div>
                                  </div>
                                )}
                                <div className="w-2.5 h-2.5 bg-slate-900 border-r border-b border-slate-700 rotate-45 absolute -bottom-1.5 left-6" />
                              </div>
                            )}

                            {isDragActive && isHovered && (
                              <div className="absolute top-2 right-2 z-35 px-2 py-1 rounded shadow-lg text-[10px] font-extrabold flex items-center gap-1 animate-pulse">
                                {isValidTarget ? (
                                  <span className="bg-emerald-600 text-white px-2 py-0.5 rounded shadow flex items-center gap-1">
                                    <Check className="w-3 h-3" /> Bırakılabilir (Geçerli Oda)
                                  </span>
                                ) : (
                                  <span className="bg-rose-600 text-white px-2 py-0.5 rounded shadow flex items-center gap-1">
                                    <Ban className="w-3 h-3" /> {isSameRoom ? "Mevcut Oda" : "Geçersiz / Blokeli Oda"}
                                  </span>
                                )}
                              </div>
                            )}
                            {/* Üst satır: Oda no + Durum rozeti */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <div className="font-mono font-extrabold text-lg text-slate-900 leading-none">
                                    {room.roomNumber}
                                  </div>
                                  <span className="font-extrabold font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-800">
                                                                         {getCategoryBadgeCode(room.categoryId)}
                                  </span>
                                  {room.isLocked && (
                                    <span
                                      title={`Kilitli (${room.lockedBy || "Otel Müdürü"})`}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold tracking-wide"
                                    >
                                      <Lock className="w-2.5 h-2.5" />
                                      <span>KİLİTLİ</span>
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-semibold text-slate-700 mt-1">
                                  {getCategoryName(room.categoryId)}
                                </div>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wide whitespace-nowrap ${style.badgeBg} ${style.badgeText}`}
                              >
                                {style.label}
                              </span>
                            </div>

                            {/* Orta alan: Misafir bilgisi veya boş/kapalı açıklaması */}
                            <div className="min-h-[38px] text-xs flex flex-col gap-1.5">
                              {guest ? (
                                <>
                                  <div className="bg-white/75 rounded p-2 border border-black/5">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="font-extrabold text-slate-900 truncate">
                                        {guest.firstName} {guest.lastName}
                                      </div>
                                      {renderAccommodationTypeBadge(guest.accommodationType)}
                                    </div>
                                    <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                                      Giriş: {formatTrDate(guest.checkIn)} · Çıkış: {formatTrDate(guest.checkOut)}
                                      {isDayUseAccommodation(guest.accommodationType) && guest.nights === 0 ? " (Aynı Gün)" : ""}
                                    </div>
                                    {guest.extraCharges && guest.extraCharges.filter((c) => !c.voided).length > 0 && (
                                      <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-[10px] font-extrabold text-indigo-900 font-mono tabular-nums">
                                        <Receipt className="w-2.5 h-2.5 text-indigo-700" />
                                        <span>
                                          POST: +
                                          {guest.extraCharges
                                            .filter((c) => !c.voided && !c.isPayment)
                                            .reduce((s, c) => s + c.amount, 0)
                                            .toLocaleString("tr-TR")}{" "}
                                          TL ({guest.extraCharges.filter((c) => !c.voided).length})
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                                                     {/* ÖDEME KISMI KALDIRILDI */}
                                                                     {null /*
                                     if (!guest) return null;
                                    const roomLockedRates = getEffectiveCheckInRatesForRes(guest);
                                    const savedPayment = guest.checkInPayment;
                                    const draft = rackPaymentDrafts[guest.id] ?? {
                                      amount: savedPayment ? savedPayment.amount.toFixed(2) : "",
                                      currency: savedPayment?.currency ?? ("USD" as PaymentCurrency),
                                    };
                                    const draftNum = Number(draft.amount) || 0;
                                    const selectedRate =
                                      draft.currency === "TRY"
                                        ? 1
                                        : roomLockedRates[draft.currency];
                                    const previewTl = Number((draftNum * selectedRate).toFixed(2));
                                    const isSavingThis = savingRackPaymentId === guest.id;
                                    const hasUnsavedChanges =
                                      Boolean(rackPaymentDrafts[guest.id]) &&
                                      (!savedPayment ||
                                        Math.abs(draftNum - savedPayment.amount) > 0.001 ||
                                        draft.currency !== savedPayment.currency);

                                    return (
                                      <div
                                        onClick={(e) => e.stopPropagation()}
                                        onDoubleClick={(e) => e.stopPropagation()}
                                        className="bg-white/95 rounded p-2 border border-emerald-300 shadow-2xs flex flex-col gap-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="text-[10px] font-extrabold text-emerald-950 tracking-wide">
                                            ÖDEME (CHECK-IN)
                                          </span>
                                          {savedPayment && !hasUnsavedChanges ? (
                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[9px] font-extrabold">
                                              <Lock className="w-2.5 h-2.5" />
                                              <span>KAYITLI</span>
                                            </span>
                                          ) : (
                                            <span className="text-[9px] font-mono font-bold text-slate-500">
                                              {formatTrDate(roomLockedRates.lockedDate)}
                                            </span>
                                          )}
                                        </div>

                                        <div className="flex items-center gap-1">
                                          <input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={draft.amount}
                                            onChange={(e) =>
                                              setRackPaymentDrafts((prev) => ({
                                                ...prev,
                                                [guest.id]: {
                                                  amount: e.target.value,
                                                  currency: draft.currency,
                                                },
                                              }))
                                            }
                                            placeholder="1200.00"
                                            aria-label={`Oda ${room.roomNumber} Check-In Ödeme Tutarı`}
                                            className="min-w-0 flex-1 border border-slate-300 rounded px-1.5 py-1 text-[11px] font-mono font-bold bg-white text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                                          />
                                          <select
                                            value={draft.currency}
                                            onChange={(e) =>
                                              setRackPaymentDrafts((prev) => ({
                                                ...prev,
                                                [guest.id]: {
                                                  amount: draft.amount,
                                                  currency: e.target.value as PaymentCurrency,
                                                },
                                              }))
                                            }
                                            aria-label={`Oda ${room.roomNumber} Ödeme Döviz Birimi`}
                                            className="w-[66px] shrink-0 border border-slate-300 rounded px-1 py-1 text-[11px] font-extrabold bg-white text-slate-900 focus:outline-none focus:border-emerald-600 cursor-pointer"
                                          >
                                            <option value="USD">USD$</option>
                                            <option value="EUR">Euro€</option>
                                            <option value="TRY">TL</option>
                                          </select>
                                          <button
                                            type="button"
                                            disabled={isSavingThis}
                                            onClick={() => void handleSaveRackCheckInPayment(guest)}
                                            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-extrabold tracking-wide shrink-0 cursor-pointer"
                                          >
                                            {isSavingThis ? "..." : "KAYDET"}
                                          </button>
                                        </div>

                                        <div className="text-[10px] font-mono text-slate-600 tabular-nums">
                                          Giriş Kuru ({formatTrDate(roomLockedRates.lockedDate)}):{" "}
                                          <strong>
                                            1 {PAYMENT_CURRENCY_LABELS[draft.currency]} ={" "}
                                            {selectedRate.toFixed(4)} TL
                                          </strong>
                                        </div>

                                        {draftNum > 0 && (
                                          <div className="rounded bg-sky-50 border border-sky-200 px-1.5 py-1 text-[10px] font-mono text-sky-950 tabular-nums flex flex-col gap-0.5">
                                            <div className="flex items-center justify-between gap-1">
                                              <span>Alınan:</span>
                                              <strong>
                                                {formatForeignCurrencyValue(
                                                  draftNum,
                                                  draft.currency
                                                )}
                                              </strong>
                                            </div>
                                            <div className="flex items-center justify-between gap-1 text-emerald-900">
                                              <span>TL Karşılığı:</span>
                                              <strong>
                                                {previewTl.toLocaleString("tr-TR", {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}{" "}
                                                TL
                                              </strong>
                                            </div>
                                          </div>
                                        )}

                                        {savedPayment && (
                                          <div className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-1 text-[10px] text-emerald-950 flex flex-col gap-0.5">
                                            <div className="flex items-center justify-between gap-1 font-extrabold">
                                              <span className="inline-flex items-center gap-0.5">
                                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-700" />
                                                <span>Kilitli Ödeme:</span>
                                              </span>
                                              <span className="font-mono tabular-nums">
                                                {formatForeignCurrencyValue(
                                                  savedPayment.amount,
                                                  savedPayment.currency
                                                )}
                                              </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-1 font-mono tabular-nums text-emerald-900">
                                              <span>Check-In TL:</span>
                                              <strong>
                                                {savedPayment.tlAmount.toLocaleString("tr-TR", {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}{" "}
                                                TL
                                              </strong>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    );
                                                                     */}

                                  {room.physicalStatus === "OUT_OF_ORDER" && (
                                    <div className="rounded bg-slate-800 text-white px-2 py-1 text-[10px] font-semibold">
                                      <span className="font-extrabold">OOO:</span>{" "}
                                      {room.physicalStatusReason || "Teknik bakım / arıza"}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="text-[11px] text-slate-600 italic pt-1">
                                  {rackSt === "OUT_OF_ORDER" &&
                                    (room.physicalStatusReason
                                      ? `OOO Sebebi: ${room.physicalStatusReason}`
                                      : "Teknik bakım / arıza nedeniyle kapalı.")}
                                  {rackSt === "CLOSED_TO_SALES" &&
                                    (room.physicalStatusReason
                                      ? `Kapalı Sebebi: ${room.physicalStatusReason}`
                                      : "Satışa geçici olarak kapalı.")}
                                  {rackSt === "BOS" && "Misafir girişine hazır."}
                                </div>
                              )}
                            </div>

                            {/* Alt satır: Kirli/Temiz + Departman not ikonları + İşlem butonu */}
                            <div className="flex items-center justify-between pt-1.5 border-t border-black/10">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleRoomDirty(room.roomNumber);
                                  }}
                                  title="Temiz / Kirli durumunu değiştir"
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                                    room.isDirty
                                      ? "bg-red-600 border-red-700 text-white shadow-2xs"
                                      : "bg-white/80 border-slate-300 text-emerald-800"
                                  }`}
                                >
                                  <Sparkles className="w-2.5 h-2.5" />
                                  <span>{room.isDirty ? "KİRLİ" : "TEMİZ"}</span>
                                </button>

                                {hasTeknik && (
                                  <span
                                    title={
                                      overdueTeknikInfo
                                        ? `24 SAATTEN UZUN BEKLEYEN TEKNİK (${overdueTeknikInfo.elapsedLabel}): ${reqs?.teknik}`
                                        : `Teknik (${openTeknikCount}): ${reqs?.teknik}`
                                    }
                                    className={`inline-flex items-center gap-1 rounded bg-rose-600 text-white ${
                                      overdueTeknikInfo || openTeknikCount > 1
                                        ? "px-1.5 py-0.5 text-[9px] font-extrabold"
                                        : "p-1"
                                    } ${overdueTeknikInfo ? "ring-2 ring-rose-300 animate-pulse" : ""}`}
                                  >
                                    <Wrench className="w-3 h-3" />
                                    {overdueTeknikInfo ? (
                                      <span>
                                        24s+ ({overdueTeknikInfo.elapsedLabel})
                                        {openTeknikCount > 1 ? ` · ${openTeknikCount}` : ""}
                                      </span>
                                    ) : openTeknikCount > 1 ? (
                                      <span>{openTeknikCount}</span>
                                    ) : null}
                                  </span>
                                )}
                                {hasHk && (
                                  <span
                                    title={`HK (${openHkCount}): ${reqs?.hk}`}
                                    className={`inline-flex items-center gap-0.5 rounded bg-amber-500 text-amber-950 ${
                                      openHkCount > 1 ? "px-1.5 py-0.5 text-[9px] font-extrabold" : "p-1"
                                    }`}
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    {openHkCount > 1 && <span>{openHkCount}</span>}
                                  </span>
                                )}
                                {hasResepsiyon && (
                                  <span
                                    title={`Resepsiyon (${openResepsiyonCount}): ${reqs?.resepsiyon}`}
                                    className={`inline-flex items-center gap-0.5 rounded bg-sky-600 text-white ${
                                      openResepsiyonCount > 1 ? "px-1.5 py-0.5 text-[9px] font-extrabold" : "p-1"
                                    }`}
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    {openResepsiyonCount > 1 && <span>{openResepsiyonCount}</span>}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                {room.physicalStatus === "OUT_OF_ORDER" ||
                                room.physicalStatus === "CLOSED_TO_SALES" ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openRoomPhysicalStatusModal(
                                        room.roomNumber,
                                        "AVAILABLE",
                                        "Inhouse / Rack Kartı"
                                      );
                                    }}
                                    title="Odayı satışa aç (AVAILABLE)"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    <ShieldCheck className="w-2.5 h-2.5" />
                                    <span>SATIŞA AÇ</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openRoomPhysicalStatusModal(
                                        room.roomNumber,
                                        "OUT_OF_ORDER",
                                        "Inhouse / Rack Kartı"
                                      );
                                    }}
                                    title="Odayı Out Of Order (OOO) statüsüne al"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 bg-white/80 hover:bg-slate-800 hover:text-white hover:border-slate-800 text-slate-700 text-[10px] font-extrabold cursor-pointer"
                                  >
                                    <Wrench className="w-2.5 h-2.5" />
                                    <span>OOO</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleToggleRoomLock(room.roomNumber, "Inhouse / Rack Kartı");
                                  }}
                                  title={
                                    room.isLocked
                                      ? "Oda kilidini aç (Yetkili Kullanıcı)"
                                      : "Odayı kilitle (Yetkili Kullanıcı)"
                                  }
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-extrabold cursor-pointer ${
                                    room.isLocked
                                      ? "bg-rose-600 border-rose-700 text-white hover:bg-rose-700"
                                      : "bg-white/80 border-slate-300 text-slate-700 hover:bg-white"
                                  }`}
                                >
                                  {room.isLocked ? (
                                    <>
                                      <Unlock className="w-2.5 h-2.5" />
                                      <span>Kilidi Aç</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="w-2.5 h-2.5" />
                                      <span>Kilitle</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setHistoryPanelRoomNumber(room.roomNumber);
                                  }}
                                  title="Room Status History"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 hover:bg-white border border-slate-300 text-[10px] font-bold text-slate-700 cursor-pointer"
                                >
                                  <History className="w-3 h-3 text-sky-700" />
                                  <span>
                                    (
                                    {
                                      roomStatusLogs.filter(
                                        (l) => l.roomNumber === room.roomNumber
                                      ).length
                                    }
                                    )
                                  </span>
                                </button>

                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        )}

        {activeModule === "SHIFT_HANDOVER" && (
          <ShiftHandoverModule
            systemToday={systemToday}
            currentUser={currentUser}
            currentUserRole={currentUserRole}
            rooms={rooms}
            reservations={resolvedReservations}
            categories={categories}
            roomRequests={activeInhouseRoomRequests}
            formatTrDate={formatTrDate}
            reconciliations={shiftReconciliations}
            onSaveReconciliation={handleSaveShiftReconciliation}
          />
        )}

        {/* ================================================================ */}
        {/* MODÜL 5: OCCUPANCY REPORT (AYLIK DOLULUK, GELİR & ADR ÖZETİ)     */}
        {/* ================================================================ */}
        {activeModule === "OCCUPANCY_REPORT" && (
          <OccupancyReport
            reservations={resolvedReservations}
            rooms={rooms}
            categories={categories}
            systemToday={systemToday}
          />
        )}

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

        {activeModule === "HOUSEKEEPING" && (
          <HousekeepingDashboard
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
          />
        )}

        {activeModule === "GUEST_CRM" && (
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
          />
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

        {activeModule === "PREVENTIVE_MAINTENANCE" && (
          <PreventiveMaintenanceModule
            tasks={maintenanceTasks}
            rooms={rooms}
            systemToday={systemToday}
            formatTrDate={formatTrDate}
            onSaveTask={handleSaveMaintenanceTask}
            onDeleteTask={handleDeleteMaintenanceTask}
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
                    WhatsApp bildirim ve entegrasyon ayarları (Oda numaraları ve oda tipleri sistem genelinde otomatik bağlıdır)
                  </p>
                </div>
              </div>
            </div>

            {/* WHATSAPP ENTEGRASYONU */}
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 shadow-xs flex flex-col gap-5"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3"><div className="flex items-center gap-3"><div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-700 border border-emerald-300"><MessageSquare className="w-5 h-5" /></div><div><h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">WhatsApp Grup ID Ayarlari &amp; Otomatik Kuyruk (settings/whatsapp)</h2><p className="text-[11px] text-slate-500">Talep / Not kaydedildiginde mesajlar Firestore <strong>whatsapp_queue</strong> koleksiyonuna yazilir.</p></div></div><div className="flex items-center gap-2 font-mono text-[11px]"><span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-bold">Bekleyen: {waQueueStats.pending}</span><span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">Gonderilen: {waQueueStats.sent}</span></div></div><div className="grid grid-cols-1 md:grid-cols-3 gap-4"><div className="flex flex-col gap-1.5"><label className="text-xs font-bold text-slate-700">Teknik Servis WhatsApp Grup ID</label><input type="text" value={waSettings.teknikGroupId} onChange={(e) => setWaSettings((prev) => ({ ...prev, teknikGroupId: e.target.value }))} placeholder="120363000000000001@g.us" className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md" /></div><div className="flex flex-col gap-1.5"><label className="text-xs font-bold text-slate-700">Housekeeping (HK) WhatsApp Grup ID</label><input type="text" value={waSettings.hkGroupId} onChange={(e) => setWaSettings((prev) => ({ ...prev, hkGroupId: e.target.value }))} placeholder="120363000000000002@g.us" className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md" /></div><div className="flex flex-col gap-1.5"><label className="text-xs font-bold text-slate-700">Resepsiyon WhatsApp Grup ID</label><input type="text" value={waSettings.resepsiyonGroupId} onChange={(e) => setWaSettings((prev) => ({ ...prev, resepsiyonGroupId: e.target.value }))} placeholder="120363000000000003@g.us" className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md" /></div></div><div className="flex items-center gap-3 p-3 rounded-md bg-emerald-50 border border-emerald-200"><input type="checkbox" id="bridgeEnabled" checked={waSettings.bridgeEnabled} onChange={(e) => setWaSettings((prev) => ({ ...prev, bridgeEnabled: e.target.checked }))} className="w-4 h-4 text-emerald-600 rounded cursor-pointer" /><label htmlFor="bridgeEnabled" className="text-xs font-bold text-emerald-900 cursor-pointer">Node.js WhatsApp Koprusu Aktif (Dogrudan whatsapp_queue uzerinden gruba mesaj at)</label></div><div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200"><button type="button" onClick={async () => { await setDoc(doc(collection(db, "whatsapp_queue")), { roomNumber: "4301", department: "hk", groupId: (waSettings.hkGroupId || "").trim(), note: "StayFlow PMS Test Mesaji", message: "*[StayFlow PMS Test]*\nOda: 4301\nWhatsApp kopru baglanti testi.", status: "pending", createdBy: currentUser.email || "", createdAt: serverTimestamp() }); setBannerMsg({ type: "info", text: "Test mesaji whatsapp_queue kuyruguna eklendi." }); }} className="px-3.5 py-2 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold text-xs cursor-pointer">Test Mesajini Kuyruga Ekle</button><button type="button" disabled={isSavingWaSettings} onClick={async () => { setIsSavingWaSettings(true); try { await setDoc(doc(db, "settings", "whatsapp"), { teknikGroupId: waSettings.teknikGroupId.trim(), hkGroupId: waSettings.hkGroupId.trim(), resepsiyonGroupId: waSettings.resepsiyonGroupId.trim(), bridgeEnabled: waSettings.bridgeEnabled, updatedAt: serverTimestamp() }, { merge: true }); setBannerMsg({ type: "info", text: "WhatsApp Grup ID ayarlari kaydedildi." }); } finally { setIsSavingWaSettings(false); } }} className="px-4 py-2 rounded-md bg-emerald-600 text-white font-extrabold text-xs cursor-pointer flex items-center gap-1.5"><Save className="w-4 h-4" /><span>WhatsApp Grup ID Ayarlarini Kaydet</span></button></div></div><SettingsPermissionsPanel permissions={rolePermissions} currentUserRole={currentUserRole} canManage={isPrimaryAdmin} auditLogs={auditLogs} onSavePermissions={handleSaveRolePermissions} staffAssignments={staffAssignments} ownerEmail={staffOwnerEmail} onSaveStaffAssignments={async (nextList) => { await setDoc(doc(db, "settings", "roles"), { ownerEmail: staffOwnerEmail, members: nextList, updatedAt: serverTimestamp() }, { merge: true }); setBannerMsg({ type: "info", text: "Personel Google e-posta yetki listesi guncellendi." }); }} />
          </div>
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

      {/* ================================================================== */}
      {/* INHOUSE / RACK ODA OPERASYON KARTI MODALI                         */}
      {/* ================================================================== */}
      {activeRackRoom && (() => {
        const isCheckedOutCardMode =
          rackModalMode === "CHECKED_OUT" || activeRackGuest?.lifecycle === "CHECKED_OUT";
        const isCheckInCancelEligibleToday = Boolean(
          activeRackGuest &&
            activeRackGuest.lifecycle === "INHOUSE" &&
            (activeRackGuest.checkedInBusinessDate || activeRackGuest.checkIn) === systemToday
        );
        const isReinstateEligibleToday = Boolean(
          activeRackGuest &&
            activeRackGuest.lifecycle === "CHECKED_OUT" &&
            (activeRackGuest.checkedOutBusinessDate || activeRackGuest.checkOut) === systemToday
        );
        const upperSplits = activeRackGuest?.upperFolioSplits || [];
        const lowerSplits = activeRackGuest?.lowerFolioSplits || [];
        const hasSplitColumns = upperSplits.length > 0 || lowerSplits.length > 0;
        const upperColumns = [
          {
            id: "MAIN",
            label: upperSplits.length > 0 ? "1. KİŞİ (ANA)" : "ÜST FOLYO",
            isMain: true,
          },
          ...upperSplits.map((s) => ({ id: s.id, label: s.label, isMain: false })),
        ];
        const lowerColumns = [
          {
            id: "MAIN",
            label: lowerSplits.length > 0 ? "1. KİŞİ (ANA)" : "ALT FOLYO",
            isMain: true,
          },
          ...lowerSplits.map((s) => ({ id: s.id, label: s.label, isMain: false })),
        ];

        return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 no-print">
          <div
            className={`bg-white rounded-xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden transition-all duration-200 max-h-[94vh] ${
              hasSplitColumns ? "w-fit max-w-[97vw]" : "w-full max-w-7xl"
            }`}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white shrink-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <BedDouble className="w-4 h-4 text-sky-400" />
                <h2 className="font-bold text-sm tracking-wide">
                  ODA {activeRackRoom.roomNumber} OPERASYON KARTI —{" "}
                  {getCategoryName(activeRackRoom.categoryId)}
                </h2>
                {activeRackGuest && renderAccommodationTypeBadge(activeRackGuest.accommodationType)}
                {isCheckedOutCardMode && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-extrabold tracking-wide">
                    <Lock className="w-3 h-3" />
                    <span>
                      {isReinstateEligibleToday
                        ? "CHECKED OUT · SALT OKUNUR (YALNIZCA REINSTATE)"
                        : "CHECKED OUT · SALT OKUNUR"}
                    </span>
                  </span>
                )}
                {hasRackUnsavedChanges && !isCheckedOutCardMode && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400 text-amber-950 text-[10px] font-extrabold tracking-wide">
                    <AlertCircle className="w-3 h-3" />
                    <span>Kaydedilmemiş değişiklikler var</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={isCancellingCheckIn || isReinstatingCheckOut}
                onClick={() => handleRequestCloseRackCard()}
                className="text-slate-400 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`p-5 flex-1 overflow-y-auto overflow-x-auto bg-slate-50/70 text-xs ${
                hasSplitColumns
                  ? "flex flex-col lg:flex-row lg:items-start gap-4"
                  : "grid grid-cols-1 lg:grid-cols-12 gap-5"
              }`}
            >
              {/* Sütun 1: Misafir Bilgileri & Oda Kontrolleri */}
              <div
                className={
                  hasSplitColumns
                    ? "w-full lg:w-[340px] lg:shrink-0 flex flex-col gap-4"
                    : "lg:col-span-4 flex flex-col gap-4"
                }
              >
                {activeRackGuest ? (
                  <div className="p-3 rounded-md bg-sky-50 border border-sky-200 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold text-sky-700">
                          {isCheckedOutCardMode ? "CHECKED-OUT MİSAFİR" : "KONAKLAYAN MİSAFİR"}
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {activeRackGuest.firstName} {activeRackGuest.lastName} (
                          {activeRackGuest.resCode})
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {formatTrDate(activeRackGuest.checkIn)} —{" "}
                          {formatTrDate(activeRackGuest.checkOut)} ({formatStayNightsLabel(activeRackGuest.nights, activeRackGuest.accommodationType)})
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCheckedOutCardMode}
                        onClick={() => handleRequestCloseRackCard(activeRackGuest)}
                        className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Rezervasyon Kartı
                      </button>
                    </div>

                    {/* KONAKLAMA TİPİ SEÇİCİ */}
                    <div className="pt-2 border-t border-sky-200 flex items-center justify-between gap-2">
                      <label className="text-[11px] font-extrabold text-sky-900 shrink-0">
                        KONAKLAMA TİPİ:
                      </label>
                      <select
                        value={normalizeAccommodationType(activeRackGuest.accommodationType)}
                        disabled={isCheckedOutCardMode}
                        onChange={(e) => {
                          if (isCheckedOutCardMode) return;
                          const nextAcc = e.target.value as AccommodationType;
                          const nextIsDayUse = isDayUseAccommodation(nextAcc);
                          const nextIsComp = isComplementaryAccommodation(nextAcc);
                          const wasComp = isComplementaryAccommodation(activeRackGuest.accommodationType);
                          const roomLockedRates = getEffectiveCheckInRatesForRes(activeRackGuest);
                          const eurRate = roomLockedRates.EUR || 37.5;
                          const cat = categories.find((c) => c.id === activeRackGuest.categoryId) || categories[0];
                          const defaultEur = nextIsComp ? 0 : Math.round((cat?.defaultRate || 4000) / eurRate);

                          setRackOperationDraft((prev) => {
                            if (!prev || prev.guest?.id !== activeRackGuest.id) return prev;
                            const g = prev.guest;
                            const nextCheckOut = nextIsDayUse
                              ? g.checkIn
                              : g.checkOut <= g.checkIn
                                ? addDaysISO(g.checkIn, 1)
                                : g.checkOut;
                            const nextNights = calculateStayNights(g.checkIn, nextCheckOut, nextAcc);
                            const nextDaily: Record<string, string> = {};
                            const prevDaily = g.dailyRatesEUR || {};

                            if (nextIsDayUse) {
                              Object.entries(prevDaily).forEach(([k, v]) => {
                                if (extractDailyRateDateISO(k) === g.checkIn) {
                                  nextDaily[k] = nextIsComp ? "0" : v;
                                }
                              });
                              if (!nextDaily[g.checkIn]) {
                                nextDaily[g.checkIn] = String(defaultEur);
                              }
                            } else {
                              for (let i = 0; i < nextNights; i++) {
                                const dISO = addDaysISO(g.checkIn, i);
                                if (nextIsComp) {
                                  nextDaily[dISO] = "0";
                                } else if (wasComp && (!prevDaily[dISO] || Number(prevDaily[dISO]) === 0)) {
                                  nextDaily[dISO] = String(defaultEur);
                                } else {
                                  nextDaily[dISO] = prevDaily[dISO] !== undefined ? prevDaily[dISO] : String(defaultEur);
                                }
                              }
                            }

                            const fin = recalcRackGuestAccommodationFinancials(g, nextDaily, eurRate);
                            return {
                              ...prev,
                              guest: {
                                ...g,
                                accommodationType: nextAcc,
                                checkOut: nextCheckOut,
                                nights: nextNights,
                                ...fin,
                              },
                            };
                          });
                        }}
                        className="flex-1 max-w-[205px] border border-sky-300 rounded px-2 py-1 text-[11px] font-bold bg-white text-slate-900 focus:border-sky-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      >
                        {ACCOMMODATION_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* EK YATAK & BABY COT SEÇİCİ */}
                    {(() => {
                      const curExtraBed =
                        typeof activeRackGuest.extraBed === "number"
                          ? Math.max(0, Math.floor(activeRackGuest.extraBed))
                          : activeRackGuest.extraBed
                            ? 1
                            : 0;
                      const curBabyCot =
                        typeof activeRackGuest.babyCot === "number"
                          ? Math.max(0, Math.floor(activeRackGuest.babyCot))
                          : activeRackGuest.babyCot
                            ? 1
                            : 0;
                      const updateRackBedCounts = (nextExtra: number, nextCot: number) => {
                        if (isCheckedOutCardMode) return;
                        setRackOperationDraft((prev) => {
                          if (!prev || prev.guest?.id !== activeRackGuest.id) return prev;
                          return {
                            ...prev,
                            guest: {
                              ...prev.guest,
                              extraBed: nextExtra > 0 ? nextExtra : undefined,
                              babyCot: nextCot > 0 ? nextCot : undefined,
                            },
                          };
                        });
                      };
                      return (
                        <div className="pt-2 border-t border-sky-200 grid grid-cols-2 gap-2">
                          <div className="flex items-center justify-between gap-1.5 bg-white/90 border border-sky-200 rounded px-2 py-1">
                            <span className="text-[11px] font-bold text-slate-800">Ek Yatak</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode || curExtraBed <= 0}
                                onClick={() => updateRackBedCounts(Math.max(0, curExtraBed - 1), curBabyCot)}
                                className="w-5 h-5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                -
                              </button>
                              <span className="w-4 text-center font-mono font-extrabold text-xs text-slate-900">
                                {curExtraBed}
                              </span>
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode || curExtraBed >= 4}
                                onClick={() => updateRackBedCounts(Math.min(4, curExtraBed + 1), curBabyCot)}
                                className="w-5 h-5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1.5 bg-white/90 border border-sky-200 rounded px-2 py-1">
                            <span className="text-[11px] font-bold text-slate-800">Baby Cot</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode || curBabyCot <= 0}
                                onClick={() => updateRackBedCounts(curExtraBed, Math.max(0, curBabyCot - 1))}
                                className="w-5 h-5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                -
                              </button>
                              <span className="w-4 text-center font-mono font-extrabold text-xs text-slate-900">
                                {curBabyCot}
                              </span>
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode || curBabyCot >= 4}
                                onClick={() => updateRackBedCounts(curExtraBed, Math.min(4, curBabyCot + 1))}
                                className="w-5 h-5 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {(() => {
                      const guestCount = Array.isArray(activeRackGuest.guests)
                        ? activeRackGuest.guests.length
                        : 0;
                      const canOpenGuests = !isCheckedOutCardMode || guestCount > 0;
                      return (
                        <div className="pt-2 border-t border-sky-200 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={!canOpenGuests}
                            onClick={() => setRoomGuestsModalResId(activeRackGuest.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] tracking-wide cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>
                              {guestCount > 0 ? `GUESTS (${guestCount})` : "GUESTS"}
                            </span>
                          </button>

                          {!isCheckedOutCardMode && isCheckInCancelEligibleToday && (
                            <button
                              type="button"
                              disabled={isCancellingCheckIn}
                              onClick={() => setCheckInCancelConfirmTarget(activeRackGuest)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[11px] tracking-wide cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>CHECK IN İPTAL</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {isCheckedOutCardMode && isReinstateEligibleToday && (
                      <div className="pt-2 border-t border-sky-200 flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={isReinstatingCheckOut}
                          onClick={() => setReinstateConfirmTarget(activeRackGuest)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wide cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{isReinstatingCheckOut ? "REINSTATE İŞLENİYOR..." : "REINSTATE"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 font-medium">
                    Bu odada şu anda konaklayan misafir bulunmuyor.
                  </div>
                )}

                {/* Oda Kilidi (Room Lock) Kontrolü */}
                <div
                  className={`p-3 rounded-md border flex flex-wrap items-center justify-between gap-2 ${
                    activeRackRoom.isLocked
                      ? "bg-rose-50 border-rose-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {activeRackRoom.isLocked ? (
                      <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <Unlock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-extrabold text-slate-900">
                        ODA KİLİDİ:{" "}
                        <span className={activeRackRoom.isLocked ? "text-rose-700" : "text-slate-700"}>
                          {activeRackRoom.isLocked ? "KİLİTLİ" : "AÇIK"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {activeRackRoom.isLocked
                          ? `Kilitleyen: ${activeRackRoom.lockedBy || "Otel Müdürü"}`
                          : "Odayı kilitleyerek değişiklikleri engelleyin."}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isCheckedOutCardMode}
                    onClick={() =>
                      handleToggleRoomLock(activeRackRoom.roomNumber, "Oda Operasyon Kartı")
                    }
                    className={`px-2.5 py-1 rounded font-extrabold text-[11px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      activeRackRoom.isLocked
                        ? "bg-slate-900 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {activeRackRoom.isLocked ? "KİLİDİ AÇ" : "KİLİTLE"}
                  </button>
                </div>

                {/* Fiziksel Durum ve Housekeeping Kontrolleri */}
                <div className="flex flex-col gap-2 pb-3 border-b border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isCheckedOutCardMode}
                        onClick={() => {
                          if (activeRackRoom.physicalStatus !== "AVAILABLE") {
                            openRoomPhysicalStatusModal(
                              activeRackRoom.roomNumber,
                              "AVAILABLE",
                              "Oda Operasyon Kartı"
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          activeRackRoom.physicalStatus === "AVAILABLE"
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-emerald-50 text-emerald-900 border-emerald-400 hover:bg-emerald-100"
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {activeRackRoom.physicalStatus !== "AVAILABLE"
                            ? "SATIŞA AÇ"
                            : "AVAILABLE"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isCheckedOutCardMode}
                        onClick={() => {
                          if (activeRackRoom.physicalStatus !== "OUT_OF_ORDER") {
                            openRoomPhysicalStatusModal(
                              activeRackRoom.roomNumber,
                              "OUT_OF_ORDER",
                              "Oda Operasyon Kartı"
                            );
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          activeRackRoom.physicalStatus === "OUT_OF_ORDER"
                            ? "bg-slate-700 text-white border-slate-700"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>OOO</span>
                      </button>

                      <button
                        type="button"
                        disabled={isCheckedOutCardMode || !activeRackGuest}
                        onClick={() => {
                          if (!activeRackGuest) {
                            setBannerMsg({
                              type: "error",
                              text: `Oda ${activeRackRoom.roomNumber} şu anda konaklamıyor. Talepler yalnızca inhouse odalar için oluşturulabilir.`,
                            });
                            return;
                          }
                          setNewReqDept("teknik");
                          setNewReqText("");
                          setNewReqWakeupTime("");
                          setIsRoomRequestModalOpen(true);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-extrabold text-xs shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          activeRackGuest && !isCheckedOutCardMode
                            ? "bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                            : "bg-sky-600/50 text-white opacity-50 cursor-not-allowed"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+ TALEP OLUŞTUR</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isCheckedOutCardMode}
                      onClick={() =>
                        void handleToggleRoomDirty(
                          activeRackRoom.roomNumber,
                          "Oda Operasyon Kartı"
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-extrabold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        activeRackRoom.isDirty
                          ? "bg-amber-400 border-amber-500 text-amber-950"
                          : "bg-emerald-50 border-emerald-300 text-emerald-800"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{activeRackRoom.isDirty ? "KİRLİ" : "TEMİZ"}</span>
                    </button>
                  </div>

                  {activeRackRoom.physicalStatus !== "AVAILABLE" &&
                    activeRackRoom.physicalStatusReason && (
                      <div className="px-2.5 py-1.5 rounded bg-slate-100 border border-slate-300 text-[11px] text-slate-800">
                        <span className="font-extrabold text-slate-600">SEBEP: </span>
                        <span className="font-semibold">
                          {activeRackRoom.physicalStatusReason}
                        </span>
                      </div>
                    )}
                </div>

                {/* Erken Çıkış / Aynı Gün veya Çıkış Günü Check-Out */}
                {!isCheckedOutCardMode && activeRackGuest && activeRackGuest.checkOut > systemToday && (() => {
                  const earlyPreview = computeEarlyCheckOutPreview(activeRackGuest);
                  return (
                    <div className="p-2.5 rounded-md bg-amber-50 border border-amber-300 flex flex-col gap-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-amber-950">
                        <LogOut className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>ERKEN ÇIKIŞ (EARLY CHECK-OUT)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEarlyCheckOutModal(activeRackGuest)}
                        className="w-full px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-amber-950 font-extrabold text-xs tracking-wide cursor-pointer"
                      >
                        ERKEN ÇIKIŞ İŞLEMİ ({earlyPreview.unusedNights} Gece)
                      </button>
                    </div>
                  );
                })()}

                {!isCheckedOutCardMode && activeRackGuest && activeRackGuest.checkOut <= systemToday && (() => {
                  const roomLockedRates = getEffectiveCheckInRatesForRes(activeRackGuest);
                  const eurRate = roomLockedRates.EUR || 37.5;
                  const validEntries = Object.entries(activeRackGuest.dailyRatesEUR || {})
                    .filter(([d]) => extractDailyRateDateISO(d) <= systemToday);
                  const totalAccommTl = Math.round(
                    validEntries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0) * eurRate
                  );
                  const activeExtraPosts = (activeRackGuest.extraCharges || [])
                    .filter((e) => !e.isPayment && !e.voided)
                    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
                  const totalUpperPaid =
                    (activeRackGuest.checkInPayment?.tlAmount || 0) +
                    (activeRackGuest.upperPayments || []).reduce(
                      (s, p) => s + (Number(p.tlAmount) || 0),
                      0
                    );
                  const totalLowerPaid = (activeRackGuest.extraCharges || [])
                    .filter((e) => e.isPayment && !e.voided)
                    .reduce((s, e) => s + Math.abs(Number(e.amount) || 0), 0);
                  const netRoomBal = Math.max(
                    0,
                    Number((totalAccommTl + activeExtraPosts - (totalUpperPaid + totalLowerPaid)).toFixed(2))
                  );
                  const sameDayBlocked = isSameDayCheckOutBlocked(activeRackGuest, systemToday);
                  return (
                    <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-300 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 font-extrabold text-emerald-950">
                        <span className="inline-flex items-center gap-1.5">
                          <LogOut className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>
                            {isDayUseAccommodation(activeRackGuest.accommodationType)
                              ? "DAY USE CHECK-OUT"
                              : "BUGÜN ÇIKIŞ (DUE OUT)"}
                          </span>
                        </span>
                        <span className="font-mono text-[11px]">
                          Bakiye: {netRoomBal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={netRoomBal > 0}
                        onClick={() => {
                          if (hasRackUnsavedChanges) {
                            setBannerMsg({
                              type: "error",
                              text: "Önce Oda Operasyon Kartındaki değişiklikleri KAYDET butonuna basarak kaydedin.",
                            });
                            return;
                          }
                          void handleCheckOut(activeRackGuest, 0);
                        }}
                        className={`w-full px-3 py-1.5 rounded font-extrabold text-xs tracking-wide ${
                          netRoomBal > 0
                            ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                            : sameDayBlocked
                              ? "bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 cursor-pointer"
                              : "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        }`}
                      >
                        {netRoomBal > 0
                          ? `CHECK-OUT İÇİN BAKİYE SIFIRLANMALI (${netRoomBal.toLocaleString("tr-TR")} TL)`
                          : "CHECK-OUT YAP"}
                      </button>
                    </div>
                  );
                })()}

                {/* 3 Departman Talep Notu (Yalnızca aktif konaklayan / INHOUSE odalar için) */}
                {!activeRackGuest ? (
                  <div className="p-3 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
                    Talepler yalnızca aktif olarak konaklayan (Inhouse) odalar içindir. Check-Out eden odaların talepleri arşivlenir ve aktif ekranlarda gösterilmez.
                  </div>
                ) : (() => {
                  const roomNoteLists =
                    rackModalRoomNumber &&
                    rackOperationDraft?.roomNumber === rackModalRoomNumber
                      ? rackOperationDraft.roomNotes
                      : rackModalRoomNumber
                        ? getRoomNoteListsForRoom(rackModalRoomNumber)
                        : { teknikNotes: [], hkNotes: [], resepsiyonNotes: [] };

                  const renderSavedNotesList = (
                    dept: RoomRequestDepartment,
                    notes: RoomNoteEntry[]
                  ) => {
                    if (notes.length === 0) return null;
                    return (
                      <div className="flex flex-col gap-1.5 mt-1 pt-1.5 border-t border-slate-200/80">
                        {notes.map((entry, idx) => {
                          const isOver24hOpen =
                            dept === "teknik" &&
                            !entry.solved &&
                            nowMs - entry.createdAt >= TEKNIK_PENDING_ALERT_MS;
                          return (
                            <div
                              key={entry.id}
                              className={`rounded-md border px-2 py-1.5 flex flex-col gap-1 transition-colors ${
                                entry.solved
                                  ? "bg-emerald-50 border-emerald-400 text-emerald-950 shadow-xs"
                                  : isOver24hOpen
                                    ? "bg-rose-50 border-rose-300 text-slate-900"
                                    : "bg-white border-slate-200 text-slate-800"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                  {entry.solved ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  ) : (
                                    <span className="text-[10px] font-mono font-extrabold text-slate-400 shrink-0 mt-0.5">
                                      #{idx + 1}
                                    </span>
                                  )}
                                  <span
                                    className={`text-xs font-semibold leading-snug break-words ${
                                      entry.solved ? "text-emerald-950" : "text-slate-800"
                                    }`}
                                  >
                                    {entry.text}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={isCheckedOutCardMode}
                                    onClick={() => void handleToggleRoomNoteSolved(dept, entry.id)}
                                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                                      entry.solved
                                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                        : "bg-sky-100 text-sky-900 hover:bg-emerald-600 hover:text-white"
                                    }`}
                                  >
                                    {entry.solved ? "✓ SOLVED" : "SOLVED"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isCheckedOutCardMode}
                                    onClick={() => void handleDeleteSingleRoomNote(dept, entry.id)}
                                    className="px-1.5 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[10px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    Sil
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                                <div className="flex items-center gap-2 text-[10px] font-mono">
                                  <span
                                    className={
                                      entry.solved ? "text-emerald-800 font-semibold" : "text-slate-500"
                                    }
                                  >
                                    {formatNoteDateTimeTr(entry.createdAt)}
                                    {entry.solved && entry.solvedAt
                                      ? ` · Çözüldü: ${formatNoteDateTimeTr(entry.solvedAt)}`
                                      : ""}
                                  </span>
                                  {entry.wakeupTime && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-extrabold text-[9px]">
                                      <Clock className="w-2.5 h-2.5" />
                                      <span>Uyandırma: {entry.wakeupTime}</span>
                                    </span>
                                  )}
                                </div>
                                {isOver24hOpen && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-extrabold text-[9px]">
                                    24s+ ({formatPendingDuration(nowMs - entry.createdAt)})
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  };

                  return (
                    <div className="flex flex-col gap-2">
                      {/* Teknik Servis */}
                      <div className="p-2 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                            <Wrench className="w-3 h-3 text-rose-600" />
                            <span>TEKNİK NOTU</span>
                            {roomNoteLists.teknikNotes.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[10px] font-extrabold">
                                {roomNoteLists.teknikNotes.length}
                              </span>
                            )}
                            {(() => {
                              const openTeknik = roomNoteLists.teknikNotes.filter(
                                (n) => !n.solved
                              );
                              if (openTeknik.length === 0) {
                                return null;
                              }
                              const earliestCreatedAt = Math.min(
                                ...openTeknik.map((n) => n.createdAt)
                              );
                              const elapsedMs = nowMs - earliestCreatedAt;
                              const isOver24h = elapsedMs >= TEKNIK_PENDING_ALERT_MS;
                              return (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold ${
                                    isOver24h
                                      ? "bg-rose-600 text-white animate-pulse"
                                      : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>
                                    {isOver24h
                                      ? `24s+ AŞILDI (${formatPendingDuration(elapsedMs)})`
                                      : `Bekleme: ${formatPendingDuration(elapsedMs)}`}
                                  </span>
                                </span>
                              );
                            })()}
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("teknik", true)}
                              className="px-2 py-0.5 rounded bg-sky-100 hover:bg-emerald-600 hover:text-white text-sky-900 font-bold text-[10px] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              SOLVED
                            </button>
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("teknik")}
                              className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[10px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Sil
                            </button>
                          </div>
                        </div>
                        {renderSavedNotesList("teknik", roomNoteLists.teknikNotes)}
                      </div>

                      {/* Housekeeping */}
                      <div className="p-2 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Sparkles className="w-3 h-3 text-amber-600" />
                            <span>HK NOTU</span>
                            {roomNoteLists.hkNotes.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[10px] font-extrabold">
                                {roomNoteLists.hkNotes.length}
                              </span>
                            )}
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("hk", true)}
                              className="px-2 py-0.5 rounded bg-sky-100 hover:bg-emerald-600 hover:text-white text-sky-900 font-bold text-[10px] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              SOLVED
                            </button>
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("hk")}
                              className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[10px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Sil
                            </button>
                          </div>
                        </div>
                        {renderSavedNotesList("hk", roomNoteLists.hkNotes)}
                      </div>

                      {/* Resepsiyon */}
                      <div className="p-2 rounded-md bg-slate-50 border border-slate-200 flex flex-col gap-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-slate-800 flex items-center gap-1.5">
                            <MessageSquare className="w-3 h-3 text-sky-600" />
                            <span>RESEPSİYON NOTU</span>
                            {roomNoteLists.resepsiyonNotes.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[10px] font-extrabold">
                                {roomNoteLists.resepsiyonNotes.length}
                              </span>
                            )}
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("resepsiyon", true)}
                              className="px-2 py-0.5 rounded bg-sky-100 hover:bg-emerald-600 hover:text-white text-sky-900 font-bold text-[10px] cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              SOLVED
                            </button>
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() => void handleDeleteRoomReq("resepsiyon")}
                              className="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[10px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Sil
                            </button>
                          </div>
                        </div>
                        {renderSavedNotesList("resepsiyon", roomNoteLists.resepsiyonNotes)}
                      </div>
                    </div>
                  );
                })()}

                {/* Audit Trail / Oda İşlem Geçmişi Bölümü */}
                <div className="flex flex-col gap-2 pt-3 mt-3 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-xs text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Oda İşlem Geçmişi (Audit Trail)</span>
                    </span>
                    {(() => {
                      const roomLogs = activeRackGuest
                        ? roomChangeLogs.filter(
                            (log) =>
                              log.reservationId === activeRackGuest.id &&
                              log.toRoomNumber === activeRackRoom.roomNumber
                          )
                        : [];
                      return (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-mono text-[10px] font-extrabold">
                          {roomLogs.length} İşlem
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                    {(() => {
                      const roomLogs = activeRackGuest
                        ? roomChangeLogs.filter(
                            (log) =>
                              log.reservationId === activeRackGuest.id &&
                              log.toRoomNumber === activeRackRoom.roomNumber
                          ).sort((a, b) => b.createdAtMs - a.createdAtMs)
                        : [];

                      if (roomLogs.length === 0) {
                        return (
                          <div className="p-3 rounded-md bg-white border border-slate-200 text-slate-500 text-[11px] italic text-center">
                            Bu oda için henüz kayıtlı oda veya kategori değişim geçmişi (Audit Trail) bulunmuyor.
                          </div>
                        );
                      }

                      return roomLogs.map((log) => {
                        const isRoomChange = log.fromRoomNumber !== log.toRoomNumber;
                        const isCatChange = log.fromCategoryId !== log.toCategoryId;
                        return (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-md bg-white border border-slate-200 shadow-2xs flex flex-col gap-1 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-slate-900 truncate">
                                {log.guestName} <span className="font-mono text-[10px] text-slate-500">({log.resCode})</span>
                              </span>
                              <span className="font-mono text-[10px] text-indigo-700 font-bold shrink-0">
                                {log.changedAt || log.businessDate}
                              </span>
                            </div>
                            <div className="text-slate-700 flex flex-wrap items-center gap-1.5 font-medium">
                              {isRoomChange && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200 text-[10px] font-bold">
                                  Oda: {log.fromRoomNumber || "Yok"} → {log.toRoomNumber || "Yok"}
                                </span>
                              )}
                              {isCatChange && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200 text-[10px] font-bold">
                                  Kategori: {getCategoryName(log.fromCategoryId)} → {getCategoryName(log.toCategoryId)}
                                </span>
                              )}
                            </div>
                            {log.reason && (
                              <div className="text-[10px] text-slate-600 bg-slate-50 p-1 rounded border border-slate-200/80">
                                <b>Sebep/Not:</b> {log.reason}
                              </div>
                            )}
                            <div className="text-[9px] font-mono text-slate-400 text-right">
                              İşlemi Yapan: {log.changedBy || "Resepsiyon"} ({log.source})
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>

              {/* Sütun 2+: ÜST FOLYO (Ana + Bölünen Kişi Sütunları) */}
              {currentUserRole !== "HOUSEKEEPING" && upperColumns.map((col) => {
                const roomLockedRates = activeRackGuest
                  ? getEffectiveCheckInRatesForRes(activeRackGuest)
                  : null;
                const eurRate = roomLockedRates?.EUR || 37.5;
                const allSortedNights = activeRackGuest?.dailyRatesEUR
                  ? Object.entries(activeRackGuest.dailyRatesEUR).sort(([a], [b]) => {
                      const da = extractDailyRateDateISO(a);
                      const db = extractDailyRateDateISO(b);
                      if (da !== db) return da.localeCompare(db);
                      const aHash = a.includes("#");
                      const bHash = b.includes("#");
                      if (!aHash && bHash) return -1;
                      if (aHash && !bHash) return 1;
                      return a.localeCompare(b, undefined, { numeric: true });
                    })
                  : [];
                const validAllNights = allSortedNights.filter(
                  ([dateISO]) => extractDailyRateDateISO(dateISO) <= systemToday
                );
                const colNights = validAllNights.filter(
                  ([dateISO]) =>
                    (activeRackGuest?.upperNightSplits?.[dateISO] || "MAIN") === col.id
                );
                const colTotalEur = colNights.reduce(
                  (acc, [, v]) => acc + (Number(v) || 0),
                  0
                );
                const colTotalAccommTl =
                  colTotalEur > 0 ? Math.round(colTotalEur * eurRate) : 0;

                const checkInPay =
                  activeRackGuest?.checkInPayment &&
                  (activeRackGuest.checkInPaymentSplitKey || "MAIN") === col.id
                    ? activeRackGuest.checkInPayment
                    : null;
                const colUpperPayments = (activeRackGuest?.upperPayments || []).filter(
                  (p) => (p.splitOwner || "MAIN") === col.id
                );
                const colPaidTl = Number(
                  (
                    (checkInPay?.tlAmount || 0) +
                    colUpperPayments.reduce((s, p) => s + (Number(p.tlAmount) || 0), 0)
                  ).toFixed(2)
                );
                const colBalance = Math.max(
                  0,
                  Number((colTotalAccommTl - colPaidTl).toFixed(2))
                );
                const colItemCount =
                  colNights.length +
                  (checkInPay ? 1 : 0) +
                  colUpperPayments.length;

                const canDropHere =
                  !isCheckedOutCardMode &&
                  Boolean(activeRackGuest) &&
                  draggingFolioItem?.area === "UPPER" &&
                  draggingFolioItem.fromSplitId !== col.id;
                const isHoveredDrop =
                  canDropHere &&
                  dragOverFolioTarget?.area === "UPPER" &&
                  dragOverFolioTarget.splitId === col.id;

                const isEditingName =
                  !col.isMain &&
                  editingSplitPerson?.area === "UPPER" &&
                  editingSplitPerson.id === col.id;

                return (
                  <div
                    key={`upper-col-${col.id}`}
                    onDragOver={(e) => {
                      if (!canDropHere) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (
                        dragOverFolioTarget?.area !== "UPPER" ||
                        dragOverFolioTarget.splitId !== col.id
                      ) {
                        setDragOverFolioTarget({ area: "UPPER", splitId: col.id });
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverFolioTarget((prev) =>
                          prev?.area === "UPPER" && prev.splitId === col.id ? null : prev
                        );
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (activeRackGuest && canDropHere && draggingFolioItem) {
                        void handleMoveFolioItemSplit(
                          activeRackGuest,
                          draggingFolioItem,
                          col.id
                        );
                      }
                      setDragOverFolioTarget(null);
                      setDraggingFolioItem(null);
                    }}
                    className={`${
                      hasSplitColumns
                        ? "w-full lg:w-[350px] lg:shrink-0"
                        : "lg:col-span-4"
                    } flex flex-col gap-3 rounded-lg transition-all ${
                      isHoveredDrop
                        ? "border-2 border-dashed border-emerald-600 bg-emerald-50/90 p-2 ring-2 ring-emerald-300"
                        : canDropHere
                          ? "border-2 border-dashed border-emerald-400 bg-emerald-50/40 p-2"
                          : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 rounded-md bg-emerald-900 text-white font-extrabold text-xs uppercase tracking-wider shadow-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                        {isEditingName && activeRackGuest ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editingSplitPerson.draft}
                              onChange={(e) =>
                                setEditingSplitPerson({
                                  area: "UPPER",
                                  id: col.id,
                                  draft: e.target.value,
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  void handleRenameSplitPerson(
                                    activeRackGuest,
                                    "UPPER",
                                    col.id,
                                    editingSplitPerson.draft
                                  );
                                } else if (e.key === "Escape") {
                                  setEditingSplitPerson(null);
                                }
                              }}
                              className="w-24 px-1.5 py-0.5 rounded bg-white text-slate-900 text-[11px] font-bold focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleRenameSplitPerson(
                                  activeRackGuest,
                                  "UPPER",
                                  col.id,
                                  editingSplitPerson.draft
                                )
                              }
                              className="p-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="truncate max-w-[130px]" title={col.label}>
                              {col.isMain
                                ? upperSplits.length > 0
                                  ? "ÜST · 1. KİŞİ"
                                  : "ÜST FOLYO"
                                : `ÜST · ${col.label}`}
                            </span>
                            {!col.isMain && activeRackGuest && (
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode}
                                onClick={() =>
                                  setEditingSplitPerson({
                                    area: "UPPER",
                                    id: col.id,
                                    draft: col.label,
                                  })
                                }
                                title="Kişi Adını Düzenle"
                                className="p-0.5 rounded hover:bg-white/15 text-emerald-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {activeRackGuest && (
                        <div className="flex flex-wrap items-center gap-1">
                          {col.isMain && (
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() =>
                                void handleAddSplitPerson(activeRackGuest, "UPPER")
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-300/50 text-emerald-100 text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <UserPlus className="w-3 h-3 text-emerald-200" />
                              <span>FOLYO BÖL</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isCheckedOutCardMode}
                            onClick={() =>
                              setFolioViewChoiceModal({
                                reservation: activeRackGuest,
                                area: "UPPER",
                                colId: col.id,
                                colLabel: col.isMain
                                  ? upperSplits.length > 0
                                    ? "ÜST · 1. KİŞİ"
                                    : "ÜST FOLYO"
                                  : `ÜST · ${col.label}`,
                                splitTarget:
                                  upperSplits.length > 0 || !col.isMain
                                    ? {
                                        area: "UPPER",
                                        splitId: col.id,
                                        splitLabel: col.isMain
                                          ? "1. KİŞİ (Ana Folyo)"
                                          : col.label,
                                      }
                                    : null,
                                remindEnterCompany: false,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 border border-emerald-400/40 text-white text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Eye className="w-3 h-3 text-emerald-300" />
                            <span>FOLYO GÖRÜNTÜLE</span>
                          </button>
                          <button
                            type="button"
                            disabled={isCheckedOutCardMode}
                            onClick={() =>
                              openFolioInfoChoiceModal(
                                activeRackGuest,
                                "UPPER",
                                col.id,
                                col.isMain
                                  ? upperSplits.length > 0
                                    ? "ÜST · 1. KİŞİ"
                                    : "ÜST FOLYO"
                                  : `ÜST · ${col.label}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-amber-100 text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <FileText className="w-3 h-3 text-amber-200" />
                            <span>FOLYO BİLGİ GİRİŞ</span>
                          </button>
                          {!col.isMain && colItemCount === 0 && (
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() =>
                                void handleRemoveSplitPerson(
                                  activeRackGuest,
                                  "UPPER",
                                  col.id
                                )
                              }
                              title="Boş Kişi Sütununu Kapat"
                              className="p-1 rounded bg-rose-500/30 hover:bg-rose-500/50 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {activeRackGuest && (() => {
                      const colInfo =
                        activeRackGuest.companyFolios?.[getCompanyFolioKey("UPPER", col.id)];
                      const infoKind = getFolioInfoKind(colInfo);
                      if (!infoKind || !colInfo) return null;
                      if (infoKind === "PERSON") {
                        return (
                          <div className="w-full px-2.5 py-1.5 rounded-md bg-sky-50 border border-sky-300 flex items-center justify-between gap-2 text-[11px] font-bold text-sky-950 text-left">
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                              <UserIcon className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                              <span className="truncate">
                                Kişi: {colInfo.fullName}
                                {colInfo.passportOrIdNo
                                  ? ` · Pasaport/ID: ${colInfo.passportOrIdNo}`
                                  : ""}
                              </span>
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="w-full px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-300 flex items-center justify-between gap-2 text-[11px] font-bold text-amber-950 text-left">
                          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                            <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span className="truncate">
                              Şirket: {colInfo.companyName}
                              {colInfo.taxNumber ? ` · VKN: ${colInfo.taxNumber}` : ""}
                            </span>
                          </span>
                        </div>
                      );
                    })()}

                    {canDropHere && (
                      <div className="px-2.5 py-1.5 rounded bg-emerald-600 text-white text-[11px] font-extrabold text-center shadow-xs">
                        Buraya Bırakın → {col.label}
                      </div>
                    )}

                    {activeRackGuest && roomLockedRates ? (
                      <>
                        {/* Sabit Check-In Kuru */}
                        {col.isMain ? (
                          <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 flex flex-col gap-1.5 text-[11px] text-emerald-900">
                            <div className="flex items-center justify-between font-bold">
                              <span className="inline-flex items-center gap-1">
                                <Lock className="w-3 h-3 text-emerald-700" />
                                <span>
                                  Sabit Check-In Kuru ({formatTrDate(roomLockedRates.lockedDate)})
                                </span>
                              </span>
                            </div>
                            <div className="font-mono font-bold tabular-nums">
                              EUR {roomLockedRates.EUR.toFixed(4)} · USD{" "}
                              {roomLockedRates.USD.toFixed(4)} · GBP{" "}
                              {roomLockedRates.GBP.toFixed(4)}
                            </div>
                          </div>
                        ) : (
                          <div className="px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-between text-[10px] font-mono font-bold text-emerald-900">
                            <span>Bölünmüş Üst Folyo</span>
                            <span>1 EUR = {eurRate.toFixed(4)} TL</span>
                          </div>
                        )}

                        {/* POST / Konaklama Ücretleri (Sürüklenebilir) */}
                        <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200 flex flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-emerald-950 text-[11px] uppercase tracking-wide">
                              POST / KONAKLAMA (EURO €)
                            </span>
                            <div className="flex items-center gap-1.5">
                              {col.isMain &&
                                !isCheckedOutCardMode &&
                                isDayUseAccommodation(activeRackGuest.accommodationType) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const baseDay = activeRackGuest.checkIn || systemToday;
                                      const existingKeys = Object.keys(
                                        activeRackGuest.dailyRatesEUR || {}
                                      ).filter((k) => extractDailyRateDateISO(k) === baseDay);
                                      let nextIdx = 2;
                                      while (existingKeys.includes(`${baseDay}#${nextIdx}`)) {
                                        nextIdx += 1;
                                      }
                                      const newKey = `${baseDay}#${nextIdx}`;
                                      const cat =
                                        categories.find(
                                          (c) => c.id === activeRackGuest.categoryId
                                        ) || categories[0];
                                      const defaultEur = isComplementaryAccommodation(
                                        activeRackGuest.accommodationType
                                      )
                                        ? 0
                                        : Math.round((cat?.defaultRate || 4000) / eurRate);
                                      const nextDaily = {
                                        ...(activeRackGuest.dailyRatesEUR || {}),
                                        [newKey]: String(defaultEur),
                                      };
                                      setRackOperationDraft((prev) => {
                                        if (!prev || prev.guest?.id !== activeRackGuest.id)
                                          return prev;
                                        const fin = recalcRackGuestAccommodationFinancials(
                                          prev.guest,
                                          nextDaily,
                                          eurRate
                                        );
                                        return {
                                          ...prev,
                                          guest: {
                                            ...prev.guest,
                                            ...fin,
                                          },
                                        };
                                      });
                                    }}
                                    className="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-700 text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    + Ücret Kalemi Ekle
                                  </button>
                                )}
                              <span className="text-[10px] font-mono text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded font-bold shrink-0">
                                Toplam: <strong className="text-emerald-700">{colTotalEur.toLocaleString("tr-TR")} €</strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto">
                            {colNights.length === 0 ? (
                              <div className="text-[11px] text-slate-500 italic py-3 px-2 text-center bg-white rounded border border-dashed border-emerald-300">
                                {col.isMain && validAllNights.length === 0
                                  ? "Konaklama geceleri burada görüntülenecektir."
                                  : "Konaklama gecesini sürükleyip buraya bırakabilirsiniz."}
                              </div>
                            ) : (
                              colNights.map(([dateISO, rateVal]) => {
                                const dayIndex = validAllNights.findIndex(
                                  ([d]) => d === dateISO
                                );
                                const baseDateISO = extractDailyRateDateISO(dateISO);
                                const isExtraRateRow = dateISO.includes("#");
                                const entryLabel = getDailyRateEntryOrderLabel(
                                  dateISO,
                                  Math.max(0, dayIndex),
                                  isDayUseAccommodation(activeRackGuest.accommodationType)
                                );
                                const isBeingDragged =
                                  draggingFolioItem?.area === "UPPER" &&
                                  draggingFolioItem.kind === "NIGHT" &&
                                  draggingFolioItem.dateISO === dateISO;
                                return (
                                  <div
                                    key={dateISO}
                                    draggable={!isCheckedOutCardMode}
                                    onDragStart={(e) => {
                                      if (isCheckedOutCardMode) return;
                                      e.dataTransfer.effectAllowed = "move";
                                      e.dataTransfer.setData("text/plain", dateISO);
                                      setDraggingFolioItem({
                                        area: "UPPER",
                                        kind: "NIGHT",
                                        dateISO,
                                        fromSplitId: col.id,
                                      });
                                    }}
                                    onDragEnd={() => {
                                      setDraggingFolioItem(null);
                                      setDragOverFolioTarget(null);
                                    }}
                                    className={`flex items-center justify-between gap-2 bg-white p-2 rounded border border-emerald-200 shadow-2xs transition ${
                                      isBeingDragged ? "opacity-50 ring-2 ring-emerald-400" : ""
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span title="Diğer kişi folyosuna sürükleyin" className="shrink-0 flex items-center">
                                        <GripVertical className="w-3.5 h-3.5 text-emerald-600/70 cursor-grab active:cursor-grabbing" />
                                      </span>
                                      <div className="flex flex-col min-w-0">
                                        <span className="font-bold text-slate-800 text-[11px] truncate">
                                          {entryLabel} ({formatTrDate(baseDateISO)})
                                        </span>
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          {baseDateISO}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        disabled={isCheckedOutCardMode}
                                        value={rateVal ?? ""}
                                        onChange={(e) => {
                                          if (isCheckedOutCardMode) return;
                                          const newRate = e.target.value;
                                          const nextDaily = {
                                            ...(activeRackGuest.dailyRatesEUR || {}),
                                            [dateISO]: newRate,
                                          };
                                          setRackOperationDraft((prev) => {
                                            if (!prev || prev.guest?.id !== activeRackGuest.id)
                                              return prev;
                                            const fin = recalcRackGuestAccommodationFinancials(
                                              prev.guest,
                                              nextDaily,
                                              eurRate
                                            );
                                            return {
                                              ...prev,
                                              guest: {
                                                ...prev.guest,
                                                ...fin,
                                              },
                                            };
                                          });
                                        }}
                                        className="w-20 px-2 py-1 text-xs font-mono font-bold text-right bg-white border border-emerald-300 rounded focus:border-emerald-600 focus:outline-none tabular-nums disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                      />
                                      <span className="text-xs font-extrabold text-emerald-800">€</span>
                                      {isExtraRateRow && !isCheckedOutCardMode && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextDaily = {
                                              ...(activeRackGuest.dailyRatesEUR || {}),
                                            };
                                            delete nextDaily[dateISO];
                                            const nextSplits = activeRackGuest.upperNightSplits
                                              ? { ...activeRackGuest.upperNightSplits }
                                              : undefined;
                                            if (nextSplits) delete nextSplits[dateISO];
                                            setRackOperationDraft((prev) => {
                                              if (!prev || prev.guest?.id !== activeRackGuest.id)
                                                return prev;
                                              const fin = recalcRackGuestAccommodationFinancials(
                                                prev.guest,
                                                nextDaily,
                                                eurRate
                                              );
                                              return {
                                                ...prev,
                                                guest: {
                                                  ...prev.guest,
                                                  ...fin,
                                                  upperNightSplits: nextSplits,
                                                },
                                              };
                                            });
                                          }}
                                          title="Kalemi Kaldır"
                                          className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer"
                                        >
                                          ×
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Alınan Ödemeler & Ödeme Al */}
                        {(() => {
                          const canUseCheckInForm =
                            col.isMain &&
                            (!activeRackGuest.checkInPayment ||
                              (activeRackGuest.checkInPaymentSplitKey || "MAIN") === "MAIN");
                          const mainDraft = rackPaymentDrafts[activeRackGuest.id] ?? {
                            amount: activeRackGuest.checkInPayment
                              ? activeRackGuest.checkInPayment.amount.toFixed(2)
                              : "",
                            currency:
                              activeRackGuest.checkInPayment?.currency ??
                              ("USD" as PaymentCurrency),
                          };
                          const splitDraftKey = `${activeRackGuest.id}:${col.id}`;
                          const splitUpperDraft = rackUpperPaymentDrafts[splitDraftKey] ?? {
                            amount: "",
                            currency: "EUR" as PaymentCurrency,
                          };
                          const isSavingThis = savingRackPaymentId === activeRackGuest.id;

                          return (
                            <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-extrabold text-emerald-950 text-[11px]">
                                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>
                                    {canUseCheckInForm
                                      ? "CHECK-IN GÜNÜ ÖDEME (ÖDEME AL)"
                                      : "ÖDEME AL (ÜST FOLYO)"}
                                  </span>
                                </div>
                                {(checkInPay || colUpperPayments.length > 0) && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>KAYITLI</span>
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-end gap-2">
                                <div className="flex-1 min-w-[100px]">
                                  <label className="block text-[10px] font-bold text-emerald-950 mb-1">
                                    ÖDEME MİKTARI
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    disabled={isCheckedOutCardMode}
                                    value={canUseCheckInForm ? mainDraft.amount : splitUpperDraft.amount}
                                    onChange={(e) => {
                                      if (canUseCheckInForm) {
                                        setRackPaymentDrafts((prev) => ({
                                          ...prev,
                                          [activeRackGuest.id]: {
                                            amount: e.target.value,
                                            currency: mainDraft.currency,
                                          },
                                        }));
                                      } else {
                                        setRackUpperPaymentDrafts((prev) => ({
                                          ...prev,
                                          [splitDraftKey]: {
                                            amount: e.target.value,
                                            currency: splitUpperDraft.currency,
                                          },
                                        }));
                                      }
                                    }}
                                    placeholder="Örn: 500.00"
                                    className="w-full border border-emerald-300 rounded px-2 py-1.5 text-xs font-mono font-bold bg-white text-slate-900 tabular-nums disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                  />
                                </div>

                                <div className="w-20">
                                  <label className="block text-[10px] font-bold text-emerald-950 mb-1">
                                    DÖVİZ
                                  </label>
                                  <select
                                    disabled={isCheckedOutCardMode}
                                    value={canUseCheckInForm ? mainDraft.currency : splitUpperDraft.currency}
                                    onChange={(e) => {
                                      const nextCur = e.target.value as PaymentCurrency;
                                      if (canUseCheckInForm) {
                                        setRackPaymentDrafts((prev) => ({
                                          ...prev,
                                          [activeRackGuest.id]: {
                                            amount: mainDraft.amount,
                                            currency: nextCur,
                                          },
                                        }));
                                      } else {
                                        setRackUpperPaymentDrafts((prev) => ({
                                          ...prev,
                                          [splitDraftKey]: {
                                            amount: splitUpperDraft.amount,
                                            currency: nextCur,
                                          },
                                        }));
                                      }
                                    }}
                                    className="w-full border border-emerald-300 rounded px-1.5 py-1.5 text-xs font-extrabold bg-white text-slate-900 cursor-pointer disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                  >
                                    <option value="USD">USD$</option>
                                    <option value="EUR">Euro€</option>
                                    <option value="TRY">TL</option>
                                  </select>
                                </div>

                                <button
                                  type="button"
                                  disabled={isCheckedOutCardMode || isSavingThis}
                                  onClick={() => {
                                    if (canUseCheckInForm) {
                                      void handleSaveRackCheckInPayment(activeRackGuest);
                                    } else {
                                      void handleSaveRackUpperSplitPayment(
                                        activeRackGuest,
                                        col.id
                                      );
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {isSavingThis ? "..." : canUseCheckInForm ? "KAYDET" : "ÖDEME AL"}
                                </button>
                              </div>

                              {/* Alınan Ödemeler (Sürüklenebilir Satırlar) */}
                              <div className="pt-1.5 border-t border-emerald-200 flex flex-col gap-1">
                                <div className="text-[10px] font-extrabold text-emerald-900 uppercase">
                                  ALINAN ÖDEMELER ({(checkInPay ? 1 : 0) + colUpperPayments.length})
                                </div>
                                {!checkInPay && colUpperPayments.length === 0 ? (
                                  <div className="text-[11px] text-slate-500 italic py-1.5 px-2 bg-white rounded border border-dashed border-emerald-200 text-center">
                                    Alınan ödeme bulunmuyor.
                                  </div>
                                ) : (
                                  <>
                                    {checkInPay && (
                                      <div
                                        draggable={!isCheckedOutCardMode}
                                        onDragStart={(e) => {
                                          if (isCheckedOutCardMode) return;
                                          e.dataTransfer.effectAllowed = "move";
                                          e.dataTransfer.setData("text/plain", "CHECKIN_PAYMENT");
                                          setDraggingFolioItem({
                                            area: "UPPER",
                                            kind: "CHECKIN_PAYMENT",
                                            fromSplitId: col.id,
                                          });
                                        }}
                                        onDragEnd={() => {
                                          setDraggingFolioItem(null);
                                          setDragOverFolioTarget(null);
                                        }}
                                        className={`flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded px-2 py-1.5 text-[11px] ${
                                          draggingFolioItem?.area === "UPPER" &&
                                          draggingFolioItem.kind === "CHECKIN_PAYMENT"
                                            ? "opacity-50 ring-2 ring-emerald-400"
                                            : ""
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span title="Diğer kişi folyosuna sürükleyin" className="shrink-0 flex items-center">
                                            <GripVertical className="w-3.5 h-3.5 text-emerald-600/70 cursor-grab active:cursor-grabbing" />
                                          </span>
                                          <div className="min-w-0">
                                            <div className="font-bold text-emerald-950 truncate">
                                              Check-In Ödemesi ({formatForeignCurrencyValue(checkInPay.amount, checkInPay.currency)})
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                              {checkInPay.savedAt || formatTrDate(checkInPay.lockedDate)}
                                            </div>
                                          </div>
                                        </div>
                                        <span className="font-mono font-extrabold text-emerald-700 shrink-0">
                                          -{checkInPay.tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                                        </span>
                                      </div>
                                    )}

                                    {colUpperPayments.map((upay) => (
                                      <div
                                        key={upay.id}
                                        draggable={!isCheckedOutCardMode}
                                        onDragStart={(e) => {
                                          if (isCheckedOutCardMode) return;
                                          e.dataTransfer.effectAllowed = "move";
                                          e.dataTransfer.setData("text/plain", upay.id);
                                          setDraggingFolioItem({
                                            area: "UPPER",
                                            kind: "UPPER_PAYMENT",
                                            paymentId: upay.id,
                                            fromSplitId: col.id,
                                          });
                                        }}
                                        onDragEnd={() => {
                                          setDraggingFolioItem(null);
                                          setDragOverFolioTarget(null);
                                        }}
                                        className={`flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded px-2 py-1.5 text-[11px] ${
                                          draggingFolioItem?.area === "UPPER" &&
                                          draggingFolioItem.kind === "UPPER_PAYMENT" &&
                                          draggingFolioItem.paymentId === upay.id
                                            ? "opacity-50 ring-2 ring-emerald-400"
                                            : ""
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span title="Diğer kişi folyosuna sürükleyin" className="shrink-0 flex items-center">
                                            <GripVertical className="w-3.5 h-3.5 text-emerald-600/70 cursor-grab active:cursor-grabbing" />
                                          </span>
                                          <div className="min-w-0">
                                            <div className="font-bold text-emerald-950 truncate">
                                              Tahsilat ({formatForeignCurrencyValue(upay.amount, upay.currency)})
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                              {upay.savedAt || formatTrDate(upay.lockedDate)} · {upay.savedBy}
                                            </div>
                                          </div>
                                        </div>
                                        <span className="font-mono font-extrabold text-emerald-700 shrink-0">
                                          -{upay.tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                                        </span>
                                      </div>
                                    ))}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Üst Folyo Sütun Özeti */}
                        <div className="p-3 rounded-md bg-emerald-100/70 border border-emerald-300 flex flex-col gap-1.5 font-mono text-xs shadow-xs">
                          <div className="flex justify-between font-bold text-slate-700">
                            <span>Toplam Borç:</span>
                            <span className="font-extrabold text-slate-900">
                              {colTotalAccommTl.toLocaleString("tr-TR")} TL{" "}
                              {colTotalEur > 0 ? `(${colTotalEur.toLocaleString("tr-TR")} €)` : ""}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-slate-700">
                            <span>Alınan Ödeme:</span>
                            <span className="font-extrabold text-emerald-700">
                              -{colPaidTl.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-emerald-300 pt-1.5 text-sm font-black text-emerald-950">
                            <span>KALAN BAKİYE:</span>
                            <span>{colBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-slate-500 italic">
                        Misafir bulunmuyor.
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Sütun 3+: ALT FOLYO (Ana + Bölünen Kişi Sütunları) */}
              {currentUserRole !== "HOUSEKEEPING" && lowerColumns.map((col) => {
                const roomLockedRates = activeRackGuest
                  ? getEffectiveCheckInRatesForRes(activeRackGuest)
                  : null;
                const allCharges = activeRackGuest?.extraCharges || [];
                const colCharges = allCharges.filter(
                  (entry) => (entry.splitOwner || "MAIN") === col.id
                );
                const colPostEntries = colCharges.filter((entry) => !entry.isPayment);
                const colPaymentEntries = colCharges.filter((entry) => Boolean(entry.isPayment));
                const colPostsTotal = colPostEntries
                  .filter((e) => !e.voided)
                  .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
                const colPaymentsTotal = colPaymentEntries
                  .filter((e) => !e.voided)
                  .reduce((sum, e) => sum + Math.abs(Number(e.amount) || 0), 0);
                const colBalance = colPostsTotal - colPaymentsTotal;

                const extraDraftKey = activeRackGuest ? `${activeRackGuest.id}:${col.id}` : "";
                const extraDraft =
                  (activeRackGuest && rackExtraPaymentDrafts[extraDraftKey]) ??
                  (col.isMain && activeRackGuest
                    ? rackExtraPaymentDrafts[activeRackGuest.id]
                    : undefined) ?? {
                    amount: "",
                    currency: "EUR" as PaymentCurrency,
                  };
                const isSavingExtra =
                  Boolean(activeRackGuest) && savingExtraPaymentId === activeRackGuest?.id;

                const splitPostDraft =
                  (activeRackGuest && rackSplitPostDrafts[extraDraftKey]) ?? {
                    note: "",
                    amount: "",
                  };

                const canDropHere =
                  !isCheckedOutCardMode &&
                  Boolean(activeRackGuest) &&
                  draggingFolioItem?.area === "LOWER" &&
                  draggingFolioItem.fromSplitId !== col.id;
                const isHoveredDrop =
                  canDropHere &&
                  dragOverFolioTarget?.area === "LOWER" &&
                  dragOverFolioTarget.splitId === col.id;

                const isEditingName =
                  !col.isMain &&
                  editingSplitPerson?.area === "LOWER" &&
                  editingSplitPerson.id === col.id;

                return (
                  <div
                    key={`lower-col-${col.id}`}
                    onDragOver={(e) => {
                      if (!canDropHere) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (
                        dragOverFolioTarget?.area !== "LOWER" ||
                        dragOverFolioTarget.splitId !== col.id
                      ) {
                        setDragOverFolioTarget({ area: "LOWER", splitId: col.id });
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverFolioTarget((prev) =>
                          prev?.area === "LOWER" && prev.splitId === col.id ? null : prev
                        );
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (activeRackGuest && canDropHere && draggingFolioItem) {
                        void handleMoveFolioItemSplit(
                          activeRackGuest,
                          draggingFolioItem,
                          col.id
                        );
                      }
                      setDragOverFolioTarget(null);
                      setDraggingFolioItem(null);
                    }}
                    className={`${
                      hasSplitColumns
                        ? "w-full lg:w-[350px] lg:shrink-0"
                        : "lg:col-span-4"
                    } flex flex-col gap-3 rounded-lg transition-all ${
                      isHoveredDrop
                        ? "border-2 border-dashed border-indigo-600 bg-indigo-50/90 p-2 ring-2 ring-indigo-300"
                        : canDropHere
                          ? "border-2 border-dashed border-indigo-400 bg-indigo-50/40 p-2"
                          : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-2 rounded-md bg-indigo-900 text-white font-extrabold text-xs uppercase tracking-wider shadow-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Receipt className="w-4 h-4 text-indigo-400 shrink-0" />
                        {isEditingName && activeRackGuest ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editingSplitPerson.draft}
                              onChange={(e) =>
                                setEditingSplitPerson({
                                  area: "LOWER",
                                  id: col.id,
                                  draft: e.target.value,
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  void handleRenameSplitPerson(
                                    activeRackGuest,
                                    "LOWER",
                                    col.id,
                                    editingSplitPerson.draft
                                  );
                                } else if (e.key === "Escape") {
                                  setEditingSplitPerson(null);
                                }
                              }}
                              className="w-24 px-1.5 py-0.5 rounded bg-white text-slate-900 text-[11px] font-bold focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleRenameSplitPerson(
                                  activeRackGuest,
                                  "LOWER",
                                  col.id,
                                  editingSplitPerson.draft
                                )
                              }
                              className="p-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="truncate max-w-[120px]" title={col.label}>
                              {col.isMain
                                ? lowerSplits.length > 0
                                  ? "ALT · 1. KİŞİ"
                                  : "ALT FOLYO"
                                : `ALT · ${col.label}`}
                            </span>
                            {!col.isMain && activeRackGuest && (
                              <button
                                type="button"
                                disabled={isCheckedOutCardMode}
                                onClick={() =>
                                  setEditingSplitPerson({
                                    area: "LOWER",
                                    id: col.id,
                                    draft: col.label,
                                  })
                                }
                                title="Kişi Adını Düzenle"
                                className="p-0.5 rounded hover:bg-white/15 text-indigo-300 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {activeRackGuest && (
                        <div className="flex flex-wrap items-center gap-1">
                          {col.isMain && (
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() =>
                                void handleAddSplitPerson(activeRackGuest, "LOWER")
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-500/35 hover:bg-indigo-500/50 border border-indigo-300/50 text-indigo-100 text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <UserPlus className="w-3 h-3 text-indigo-200" />
                              <span>FOLYO BÖL</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isCheckedOutCardMode}
                            onClick={() =>
                              setFolioViewChoiceModal({
                                reservation: activeRackGuest,
                                area: "LOWER",
                                colId: col.id,
                                colLabel: col.isMain
                                  ? lowerSplits.length > 0
                                    ? "ALT · 1. KİŞİ"
                                    : "ALT FOLYO"
                                  : `ALT · ${col.label}`,
                                splitTarget:
                                  lowerSplits.length > 0 || !col.isMain
                                    ? {
                                        area: "LOWER",
                                        splitId: col.id,
                                        splitLabel: col.isMain
                                          ? "1. KİŞİ (Ana Folyo)"
                                          : col.label,
                                      }
                                    : null,
                                remindEnterCompany: false,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/15 hover:bg-white/25 border border-indigo-400/40 text-white text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Eye className="w-3 h-3 text-indigo-300" />
                            <span>FOLYO GÖRÜNTÜLE</span>
                          </button>
                          <button
                            type="button"
                            disabled={isCheckedOutCardMode}
                            onClick={() =>
                              openFolioInfoChoiceModal(
                                activeRackGuest,
                                "LOWER",
                                col.id,
                                col.isMain
                                  ? lowerSplits.length > 0
                                    ? "ALT · 1. KİŞİ"
                                    : "ALT FOLYO"
                                  : `ALT · ${col.label}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-300/40 text-amber-100 text-[10px] font-extrabold tracking-wide cursor-pointer transition whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <FileText className="w-3 h-3 text-amber-200" />
                            <span>FOLYO BİLGİ GİRİŞ</span>
                          </button>
                          {!col.isMain && colCharges.length === 0 && (
                            <button
                              type="button"
                              disabled={isCheckedOutCardMode}
                              onClick={() =>
                                void handleRemoveSplitPerson(
                                  activeRackGuest,
                                  "LOWER",
                                  col.id
                                )
                              }
                              title="Boş Kişi Sütununu Kapat"
                              className="p-1 rounded bg-rose-500/30 hover:bg-rose-500/50 text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {activeRackGuest && (() => {
                      const colInfo =
                        activeRackGuest.companyFolios?.[getCompanyFolioKey("LOWER", col.id)];
                      const infoKind = getFolioInfoKind(colInfo);
                      if (!infoKind || !colInfo) return null;
                      if (infoKind === "PERSON") {
                        return (
                          <div className="w-full px-2.5 py-1.5 rounded-md bg-sky-50 border border-sky-300 flex items-center justify-between gap-2 text-[11px] font-bold text-sky-950 text-left">
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                              <UserIcon className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                              <span className="truncate">
                                Kişi: {colInfo.fullName}
                                {colInfo.passportOrIdNo
                                  ? ` · Pasaport/ID: ${colInfo.passportOrIdNo}`
                                  : ""}
                              </span>
                            </span>
                          </div>
                        );
                      }
                      return (
                        <div className="w-full px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-300 flex items-center justify-between gap-2 text-[11px] font-bold text-amber-950 text-left">
                          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                            <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span className="truncate">
                              Şirket: {colInfo.companyName}
                              {colInfo.taxNumber ? ` · VKN: ${colInfo.taxNumber}` : ""}
                            </span>
                          </span>
                        </div>
                      );
                    })()}

                    {canDropHere && (
                      <div className="px-2.5 py-1.5 rounded bg-indigo-600 text-white text-[11px] font-extrabold text-center shadow-xs">
                        Buraya Bırakın → {col.label}
                      </div>
                    )}

                    {activeRackGuest && roomLockedRates ? (
                      <>
                        {/* EK ÖDEME (TAHSİLAT / ÖDEME AL) */}
                        <div className="p-3 rounded-md bg-sky-50/70 border border-sky-300 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2 font-extrabold text-sky-950">
                            <span className="flex items-center gap-1.5 text-[11px]">
                              <Plus className="w-3.5 h-3.5 text-sky-600" />
                              <span>ÖDEME AL (TAHSİLAT)</span>
                            </span>
                            <span className="text-[10px] font-mono text-sky-800 bg-sky-100 px-2 py-0.5 rounded font-bold">
                              {roomLockedRates[
                                extraDraft.currency === "TRY" ? "EUR" : extraDraft.currency
                              ]?.toFixed(2)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-end gap-2">
                            <div className="flex-1 min-w-[100px]">
                              <label className="block text-[10px] font-bold text-sky-950 mb-1">
                                MİKTAR
                              </label>
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                disabled={isCheckedOutCardMode}
                                value={extraDraft.amount}
                                onChange={(e) =>
                                  setRackExtraPaymentDrafts((prev) => ({
                                    ...prev,
                                    [extraDraftKey]: {
                                      amount: e.target.value,
                                      currency: extraDraft.currency,
                                    },
                                  }))
                                }
                                placeholder="Örn: 205.00"
                                className="w-full border border-sky-300 rounded px-2 py-1.5 text-xs font-mono font-bold bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                              />
                            </div>

                            <div className="w-20">
                              <label className="block text-[10px] font-bold text-sky-950 mb-1">
                                DÖVİZ
                              </label>
                              <select
                                disabled={isCheckedOutCardMode}
                                value={extraDraft.currency}
                                onChange={(e) =>
                                  setRackExtraPaymentDrafts((prev) => ({
                                    ...prev,
                                    [extraDraftKey]: {
                                      amount: extraDraft.amount,
                                      currency: e.target.value as PaymentCurrency,
                                    },
                                  }))
                                }
                                className="w-full border border-sky-300 rounded px-1.5 py-1.5 text-xs font-extrabold bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                              >
                                <option value="EUR">Euro€</option>
                                <option value="USD">Dolar$</option>
                                <option value="TRY">TL</option>
                              </select>
                            </div>

                            <button
                              type="button"
                              disabled={isCheckedOutCardMode || isSavingExtra}
                              onClick={() =>
                                void handleSaveRackExtraPayment(activeRackGuest, col.id)
                              }
                              className="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {isSavingExtra ? "..." : col.isMain ? "KAYDET" : "ÖDEME AL"}
                            </button>
                          </div>
                        </div>

                        {/* POST — HİZMET & BEDEL İŞLE */}
                        <div className="p-3 rounded-md bg-indigo-50/70 border border-indigo-200 flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2 font-extrabold text-indigo-950">
                            <span className="flex items-center gap-1.5 text-[11px]">
                              <Receipt className="w-3.5 h-3.5 text-indigo-600" />
                              <span>POST (HİZMET &amp; HARCAMA)</span>
                            </span>
                            {col.isMain && (
                              <select
                                aria-label="Folyo Hedefi"
                                disabled={isCheckedOutCardMode}
                                value={postFolioBucket}
                                onChange={(e) =>
                                  setPostFolioBucket(e.target.value as "GUEST" | "COMPANY")
                                }
                                className="border border-indigo-300 rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-white text-indigo-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                              >
                                <option value="GUEST">Misafir Alt Folyo</option>
                                <option value="COMPANY">Şirket / Acenta</option>
                              </select>
                            )}
                          </div>

                          {col.isMain && activeRackGuest.companyName && (
                            <div className="text-[10px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                              Kurumsal Fatura: <b>{activeRackGuest.companyName}</b>
                              {activeRackGuest.companyTaxNo
                                ? ` (VKN: ${activeRackGuest.companyTaxNo})`
                                : ""}
                            </div>
                          )}

                          {posCatalog.filter((p) => p.isActive).length > 0 && (
                            <select
                              aria-label="POS Katalog Hızlı Seçim"
                              disabled={isCheckedOutCardMode}
                              value=""
                              onChange={(e) => {
                                const picked = posCatalog.find(
                                  (p) => p.id === e.target.value
                                );
                                if (picked) {
                                  const itemEur = getCatalogItemEurPrice(picked);
                                  const eurRate =
                                    activeRackGuest.checkInRates?.EUR ||
                                    exchangeRates.EUR ||
                                    36.5;
                                  const itemTl = Math.round(itemEur * eurRate);
                                  const noteStr = `${picked.category}: ${picked.name} (${itemEur.toFixed(2)} €)`;
                                  if (col.isMain) {
                                    setPostServiceNote(noteStr);
                                    setPostAmount(String(itemTl));
                                  } else {
                                    setRackSplitPostDrafts((prev) => ({
                                      ...prev,
                                      [extraDraftKey]: {
                                        note: noteStr,
                                        amount: String(itemTl),
                                      },
                                    }));
                                  }
                                }
                              }}
                              className="w-full border border-indigo-200 rounded px-2 py-1 text-[11px] font-semibold bg-white text-slate-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            >
                              <option value="">POS / Minibar Katalogdan Hızlı Doldur...</option>
                              {posCatalog
                                .filter((p) => p.isActive)
                                .map((item) => {
                                  const itemEur = getCatalogItemEurPrice(item);
                                  const eurRate =
                                    activeRackGuest.checkInRates?.EUR ||
                                    exchangeRates.EUR ||
                                    36.5;
                                  const itemTl = Math.round(itemEur * eurRate);
                                  return (
                                    <option key={item.id} value={item.id}>
                                      [{item.category}] {item.name} — {itemEur.toFixed(2)} € (
                                      {itemTl.toLocaleString("tr-TR")} TL)
                                    </option>
                                  );
                                })}
                            </select>
                          )}

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (isCheckedOutCardMode) return;
                              if (col.isMain) {
                                void handlePostRoomCharge(
                                  activeRackGuest,
                                  postServiceNote,
                                  postAmount,
                                  postFolioBucket,
                                  "MAIN"
                                );
                              } else {
                                void handlePostRoomCharge(
                                  activeRackGuest,
                                  splitPostDraft.note,
                                  splitPostDraft.amount,
                                  "GUEST",
                                  col.id
                                );
                              }
                            }}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              disabled={isCheckedOutCardMode}
                              value={col.isMain ? postServiceNote : splitPostDraft.note}
                              onChange={(e) => {
                                if (col.isMain) {
                                  setPostServiceNote(e.target.value);
                                } else {
                                  setRackSplitPostDrafts((prev) => ({
                                    ...prev,
                                    [extraDraftKey]: {
                                      note: e.target.value,
                                      amount: splitPostDraft.amount,
                                    },
                                  }));
                                }
                              }}
                              placeholder="Açıklama (Minibar, Laundry...)"
                              className="flex-1 min-w-0 border border-indigo-300 rounded px-2 py-1 text-xs bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                            <input
                              type="number"
                              min={1}
                              step={1}
                              disabled={isCheckedOutCardMode}
                              value={col.isMain ? postAmount : splitPostDraft.amount}
                              onChange={(e) => {
                                if (col.isMain) {
                                  setPostAmount(e.target.value);
                                } else {
                                  setRackSplitPostDrafts((prev) => ({
                                    ...prev,
                                    [extraDraftKey]: {
                                      note: splitPostDraft.note,
                                      amount: e.target.value,
                                    },
                                  }));
                                }
                              }}
                              placeholder="TL"
                              className="w-16 border border-indigo-300 rounded px-2 py-1 text-xs font-mono font-bold bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                            />
                            <button
                              type="submit"
                              disabled={isCheckedOutCardMode}
                              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              POST
                            </button>
                          </form>

                          {/* POST / Harcamalar Listesi (Sürüklenebilir) */}
                          <div className="pt-2 border-t border-indigo-200 flex flex-col gap-1">
                            <div className="text-[10px] font-extrabold text-indigo-900 uppercase">
                              POST / HARCAMALAR ({colPostEntries.filter((e) => !e.voided).length})
                            </div>
                            <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                              {colPostEntries.length === 0 ? (
                                <div className="text-[11px] text-slate-500 italic py-2 px-2 bg-white rounded border border-dashed border-indigo-200 text-center">
                                  POST kalemi sürükleyip buraya bırakabilirsiniz.
                                </div>
                              ) : (
                                colPostEntries.map((entry) => {
                                  const isDraggingThis =
                                    draggingFolioItem?.area === "LOWER" &&
                                    draggingFolioItem.kind === "EXTRA_CHARGE" &&
                                    draggingFolioItem.chargeId === entry.id;
                                  return (
                                    <div
                                      key={entry.id}
                                      draggable={!entry.voided}
                                      onDragStart={(e) => {
                                        if (entry.voided) return;
                                        e.dataTransfer.effectAllowed = "move";
                                        e.dataTransfer.setData("text/plain", entry.id);
                                        setDraggingFolioItem({
                                          area: "LOWER",
                                          kind: "EXTRA_CHARGE",
                                          chargeId: entry.id,
                                          fromSplitId: col.id,
                                        });
                                      }}
                                      onDragEnd={() => {
                                        setDraggingFolioItem(null);
                                        setDragOverFolioTarget(null);
                                      }}
                                      className={`flex items-center justify-between gap-2 border rounded px-2 py-1 transition ${
                                        entry.voided
                                          ? "bg-slate-100 border-slate-200 opacity-70"
                                          : "bg-white border-indigo-200"
                                      } ${isDraggingThis ? "opacity-50 ring-2 ring-indigo-400" : ""}`}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {!entry.voided && (
                                          <span title="Diğer kişi folyosuna sürükleyin" className="shrink-0 flex items-center">
                                            <GripVertical className="w-3.5 h-3.5 text-indigo-500/70 cursor-grab active:cursor-grabbing" />
                                          </span>
                                        )}
                                        <div className="min-w-0">
                                          <div
                                            className={`font-bold truncate flex items-center gap-1 ${
                                              entry.voided
                                                ? "line-through text-slate-500"
                                                : "text-slate-900"
                                            }`}
                                          >
                                            <span>{entry.serviceNote}</span>
                                            {entry.folioBucket === "COMPANY" && (
                                              <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-extrabold">
                                                ŞİRKET
                                              </span>
                                            )}
                                            {entry.voided && (
                                              <span className="px-1 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold">
                                                VOID
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10px] text-slate-500">
                                            {entry.postedAt}
                                            {entry.voided && entry.voidReason
                                              ? ` · İptal: ${entry.voidReason}`
                                              : ""}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                          className={`font-mono font-extrabold ${
                                            entry.voided
                                              ? "line-through text-slate-400"
                                              : "text-indigo-800"
                                          }`}
                                        >
                                          +{entry.amount.toLocaleString("tr-TR")} TL
                                        </span>
                                        {!entry.voided && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (!activeRolePerms.canVoidFolioPost) {
                                                setErrorPopup({
                                                  title: "YETKİ HATASI — FOLYO VOID ENGELLENDİ",
                                                  message: `${USER_ROLES[currentUserRole].label} rolünün POST / Tahsilat kaydı VOID etme yetkisi bulunmuyor.`,
                                                });
                                                return;
                                              }
                                              setVoidReasonDraft("");
                                              setVoidModalTarget({
                                                reservation: activeRackGuest,
                                                chargeId: entry.id,
                                                serviceNote: entry.serviceNote,
                                                amount: entry.amount,
                                              });
                                            }}
                                            title="VOID (Sebep ile iptal et)"
                                            className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          {/* Alınan Ödemeler Listesi (Sürüklenebilir) */}
                          <div className="pt-2 border-t border-indigo-200 flex flex-col gap-1">
                            <div className="text-[10px] font-extrabold text-sky-900 uppercase">
                              ALINAN ÖDEMELER ({colPaymentEntries.filter((e) => !e.voided).length})
                            </div>
                            <div className="max-h-28 overflow-y-auto flex flex-col gap-1">
                              {colPaymentEntries.length === 0 ? (
                                <div className="text-[11px] text-slate-500 italic py-1.5 px-2 bg-white rounded border border-dashed border-sky-200 text-center">
                                  Ödeme satırı bulunmuyor.
                                </div>
                              ) : (
                                colPaymentEntries.map((entry) => {
                                  const isDraggingThis =
                                    draggingFolioItem?.area === "LOWER" &&
                                    draggingFolioItem.kind === "EXTRA_CHARGE" &&
                                    draggingFolioItem.chargeId === entry.id;
                                  return (
                                    <div
                                      key={entry.id}
                                      draggable={!entry.voided}
                                      onDragStart={(e) => {
                                        if (entry.voided) return;
                                        e.dataTransfer.effectAllowed = "move";
                                        e.dataTransfer.setData("text/plain", entry.id);
                                        setDraggingFolioItem({
                                          area: "LOWER",
                                          kind: "EXTRA_CHARGE",
                                          chargeId: entry.id,
                                          fromSplitId: col.id,
                                        });
                                      }}
                                      onDragEnd={() => {
                                        setDraggingFolioItem(null);
                                        setDragOverFolioTarget(null);
                                      }}
                                      className={`flex items-center justify-between gap-2 border rounded px-2 py-1 transition ${
                                        entry.voided
                                          ? "bg-slate-100 border-slate-200 opacity-70"
                                          : "bg-white border-sky-200"
                                      } ${isDraggingThis ? "opacity-50 ring-2 ring-indigo-400" : ""}`}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        {!entry.voided && (
                                          <span title="Diğer kişi folyosuna sürükleyin" className="shrink-0 flex items-center">
                                            <GripVertical className="w-3.5 h-3.5 text-sky-600/70 cursor-grab active:cursor-grabbing" />
                                          </span>
                                        )}
                                        <div className="min-w-0">
                                          <div
                                            className={`font-bold truncate flex items-center gap-1 ${
                                              entry.voided
                                                ? "line-through text-slate-500"
                                                : "text-slate-900"
                                            }`}
                                          >
                                            <span>{entry.serviceNote}</span>
                                            {entry.voided && (
                                              <span className="px-1 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold">
                                                VOID
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10px] text-slate-500">
                                            {entry.postedAt}
                                            {entry.voided && entry.voidReason
                                              ? ` · İptal: ${entry.voidReason}`
                                              : ""}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                          className={`font-mono font-extrabold ${
                                            entry.voided
                                              ? "line-through text-slate-400"
                                              : "text-rose-700"
                                          }`}
                                        >
                                          {entry.amount.toLocaleString("tr-TR")} TL
                                        </span>
                                        {!entry.voided && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (!activeRolePerms.canVoidFolioPost) {
                                                setErrorPopup({
                                                  title: "YETKİ HATASI — FOLYO VOID ENGELLENDİ",
                                                  message: `${USER_ROLES[currentUserRole].label} rolünün POST / Tahsilat kaydı VOID etme yetkisi bulunmuyor.`,
                                                });
                                                return;
                                              }
                                              setVoidReasonDraft("");
                                              setVoidModalTarget({
                                                reservation: activeRackGuest,
                                                chargeId: entry.id,
                                                serviceNote: entry.serviceNote,
                                                amount: entry.amount,
                                              });
                                            }}
                                            title="VOID (Sebep ile iptal et)"
                                            className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Alt Folyo Sütun Özeti */}
                        <div className="p-3 rounded-md bg-indigo-100/70 border border-indigo-300 flex flex-col gap-1.5 font-mono text-xs shadow-xs">
                          <div className="flex justify-between font-bold text-slate-700">
                            <span>Toplam Harcama (POST):</span>
                            <span className="font-extrabold text-indigo-900">
                              +{colPostsTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-slate-700">
                            <span>Alınan Ödemeler:</span>
                            <span className="font-extrabold text-rose-700">
                              -{colPaymentsTotal.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-indigo-300 pt-1.5 text-sm font-black text-indigo-950">
                            <span>KALAN BAKİYE:</span>
                            <span>{colBalance.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-slate-500 italic">
                        Misafir bulunmuyor.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 bg-white border-t border-slate-200 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                {activeRackGuest ? (() => {
                  const roomLockedRates = getEffectiveCheckInRatesForRes(activeRackGuest);
                  const eurRate = roomLockedRates.EUR || 37.5;
                  const validEntries = Object.entries(activeRackGuest.dailyRatesEUR || {})
                    .filter(([d]) => extractDailyRateDateISO(d) <= systemToday);
                  const totalAccommTl = Math.round(
                    validEntries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0) * eurRate
                  );
                  const activeExtraPosts = (activeRackGuest.extraCharges || [])
                    .filter((e) => !e.isPayment && !e.voided)
                    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
                  const totalUpperPaid =
                    (activeRackGuest.checkInPayment?.tlAmount || 0) +
                    (activeRackGuest.upperPayments || []).reduce(
                      (s, p) => s + (Number(p.tlAmount) || 0),
                      0
                    );
                  const totalLowerPaid = (activeRackGuest.extraCharges || [])
                    .filter((e) => e.isPayment && !e.voided)
                    .reduce((s, e) => s + Math.abs(Number(e.amount) || 0), 0);
                  const overallBalance =
                    totalAccommTl + activeExtraPosts - (totalUpperPaid + totalLowerPaid);
                  return (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                      <span className="text-slate-600">
                        Oda Genel Borç:{" "}
                        <strong className="text-slate-900">
                          {(totalAccommTl + activeExtraPosts).toLocaleString("tr-TR")} TL
                        </strong>
                      </span>
                      <span className="text-emerald-700">
                        Toplam Ödenen:{" "}
                        <strong>
                          {(totalUpperPaid + totalLowerPaid).toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                          })}{" "}
                          TL
                        </strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 font-black text-slate-900">
                        Oda Kalan Bakiye:{" "}
                        {overallBalance.toLocaleString("tr-TR", {
                          minimumFractionDigits: 2,
                        })}{" "}
                        TL
                      </span>
                    </div>
                  );
                })() : (
                  <div />
                )}
                {hasRackUnsavedChanges && !isCheckedOutCardMode && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                    <AlertCircle className="w-3 h-3 text-amber-700" />
                    <span>Kaydedilmemiş değişiklikler var</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  disabled={
                    isCheckedOutCardMode ||
                    !hasRackUnsavedChanges ||
                    isSavingRackOperation ||
                    isRevertingRackOperation
                  }
                  onClick={() => void handleRevertRackOperationDraft()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-xs cursor-pointer shadow-xs shrink-0 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{isRevertingRackOperation ? "GERİ ALINIYOR..." : "GERİ AL"}</span>
                </button>
                <button
                  type="button"
                  disabled={
                    isCheckedOutCardMode ||
                    !hasRackUnsavedChanges ||
                    isSavingRackOperation ||
                    isRevertingRackOperation
                  }
                  onClick={() => void handleSaveRackOperationDraft()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer shadow-xs shrink-0 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSavingRackOperation ? "KAYDEDİLİYOR..." : "KAYDET"}</span>
                </button>
                <button
                  type="button"
                  disabled={
                    isSavingRackOperation ||
                    isRevertingRackOperation ||
                    isCancellingCheckIn ||
                    isReinstatingCheckOut
                  }
                  onClick={() => handleRequestCloseRackCard()}
                  className="px-6 py-2 rounded bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer shadow-xs shrink-0 disabled:opacity-50"
                >
                  KAPAT
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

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

      {/* ================================================================== */}
      {/* GUEST HISTORY YAN PANELİ                                           */}
      {/* ================================================================== */}
      <GuestHistoryPanel
        isOpen={guestHistoryOpen}
        initialQuery={guestHistoryQuery}
        reservations={resolvedReservations}
        categories={categories}
        onClose={() => setGuestHistoryOpen(false)}
        onOpenReservationCard={(res) =>
          setResModal({ isOpen: true, mode: "EDIT", target: res })
        }
      />

      {/* ================================================================== */}
      {/* HATA / ENGELLEME POP-UP MODALI                                     */}
      {/* ================================================================== */}
      {errorPopup && (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-[70] p-4"
          onClick={() => setErrorPopup(null)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl border border-rose-300 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-rose-600 text-white">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-white shrink-0" />
                <h2 className="font-extrabold text-xs tracking-wide uppercase">
                  {errorPopup.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setErrorPopup(null)}
                className="text-rose-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3 text-xs">
              <p className="text-slate-800 font-semibold leading-relaxed text-sm">
                {errorPopup.message}
              </p>

              {errorPopup.details && errorPopup.details.length > 0 && (
                <div className="p-3 rounded-md bg-rose-50 border border-rose-200 flex flex-col gap-1 text-rose-950 font-medium">
                  {errorPopup.details.map((line, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setErrorPopup(null)}
                  className="px-5 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white font-extrabold tracking-wide cursor-pointer"
                >
                  TAMAM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* END OF DAY (GÜNÜ KAPAT) ONAY VE TCMB KUR AKTARIM MODALI            */}
      {/* ================================================================== */}
      {isEodModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-[70] p-4"
          onClick={() => !isClosingDay && setIsEodModalOpen(false)}
        >
          <div
            className="bg-white rounded-[var(--pms-radius)] shadow-2xl border border-slate-300 w-full max-w-lg overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-indigo-950 text-white">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-amber-400" />
                <h3 className="font-extrabold text-sm tracking-wide">
                  GÜN SONU İŞLEMİ (END OF DAY) &amp; TCMB KUR AKTARIMI
                </h3>
              </div>
              <button
                type="button"
                disabled={isClosingDay}
                onClick={() => setIsEodModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              <div className="p-3 rounded bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-slate-500 block">Kapatılacak Sistem Tarihi:</span>
                  <span className="font-extrabold text-sm text-slate-900 font-mono">
                    {formatTrDate(systemToday)}
                  </span>
                </div>
                <CalendarArrowUp className="w-5 h-5 text-indigo-600" />
                <div className="text-right">
                  <span className="text-slate-500 block">Yeni Sistem Tarihi:</span>
                  <span className="font-extrabold text-sm text-emerald-700 font-mono">
                    {formatTrDate(nextBusinessDate)}
                  </span>
                </div>
              </div>

              {/* Gün Sonu Operasyon Kontrol Özeti */}
              {(moduleCounts.arrivalsPending > 0 || moduleCounts.dueOutsPending > 0) && (
                <div className="p-2.5 rounded bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Açık Gün Sonu Kalemleri Mevcut:</p>
                    <ul className="list-disc list-inside mt-0.5 text-[11px]">
                      {moduleCounts.arrivalsPending > 0 && (
                        <li>
                          Giriş yapmamış (No-Show adayı) {moduleCounts.arrivalsPending} rezervasyon var.
                        </li>
                      )}
                      {moduleCounts.dueOutsPending > 0 && (
                        <li>
                          Çıkış işlemi tamamlanmamış {moduleCounts.dueOutsPending} oda var.
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              )}

              <p className="text-slate-600 leading-relaxed">
                <b>GÜNÜ KAPAT</b> onaylandığında sistem{" "}
                <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">
                  https://www.tcmb.gov.tr/kurlar/today.xml
                </code>{" "}
                adresinden güncel <b>USD, EUR ve GBP</b> alış/satış kurlarını otomatik çekerek PMS
                veritabanına kaydedecek ve yeni günün işlemlerini bu kurlar üzerinden hesaplayacaktır.{" "}
                <b className="text-emerald-800">
                  Halihazırda INHOUSE olan odaların Check-In kurları sabit kalmaya devam eder.
                </b>
              </p>

              {/* TCMB Aktarım Sonuç Bildirimi */}
              {eodSyncLog && (
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{eodSyncLog}</span>
                </div>
              )}

              {eodSyncError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{eodSyncError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={isClosingDay}
                  onClick={() => {
                    setActiveModule("END_OF_DAY");
                    setIsEodModalOpen(false);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 font-bold text-indigo-900 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Gün Özeti &amp; Geçmiş Raporlar ({eodReports.length})</span>
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={isClosingDay}
                    onClick={() => setIsEodModalOpen(false)}
                    className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                  >
                    KAPAT
                  </button>
                  <button
                    type="button"
                    disabled={isClosingDay}
                    onClick={() => void handleExecuteEndOfDay()}
                    className="flex items-center gap-1.5 px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold tracking-wide shadow-xs cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isClosingDay ? "animate-spin" : ""}`} />
                    <span>
                      {isClosingDay ? "TCMB KURLARI ÇEKİLİYOR..." : "GÜNÜ KAPAT VE KURLARI AKTAR"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* END OF DAY — GÜN KAPAMASI TAMAMLANDI POP-UP MODALI                 */}
      {/* ================================================================== */}
      {eodCompletedPopup && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-[70] p-4"
          onClick={() => setEodCompletedPopup(null)}
        >
          <div
            className="bg-white rounded-[var(--pms-radius)] shadow-2xl border border-emerald-300 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-emerald-600 text-white">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
                <h2 className="font-extrabold text-xs tracking-wide uppercase">
                  GÜN KAPAMASI TAMAMLANDI
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEodCompletedPopup(null)}
                className="text-emerald-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3 text-xs">
              <p className="text-slate-800 font-semibold leading-relaxed text-sm">
                <b>{formatTrDate(eodCompletedPopup.closedDate)}</b> tarihine ait tüm gün sonu verileri kalıcı olarak kaydedildi.
              </p>

              <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 flex flex-col gap-1.5 text-emerald-950">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Kapatılan Gün:</span>
                  <span className="font-mono font-bold">{formatTrDate(eodCompletedPopup.closedDate)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">Yeni Aktif PMS Günü:</span>
                  <span className="font-mono font-extrabold text-emerald-700">
                    {formatTrDate(eodCompletedPopup.nextDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-emerald-200/70">
                  <span className="text-slate-600 font-semibold">Doluluk / Gelir:</span>
                  <span className="font-mono font-bold">
                    {eodCompletedPopup.report.occupiedRooms}/{eodCompletedPopup.report.totalRooms} Oda (%
                    {eodCompletedPopup.report.occupancyRate}) ·{" "}
                    {(
                      eodCompletedPopup.report.roomRevenue +
                      eodCompletedPopup.report.extraChargesRevenue
                    ).toLocaleString("tr-TR")}{" "}
                    TL
                  </span>
                </div>
                {eodCompletedPopup.newDayTcmbTable && (
                  <div className="pt-1.5 border-t border-emerald-200/70 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-semibold">
                        Yeni Gün Kuru ({eodCompletedPopup.newDayRateSource || "TCMB"}):
                      </span>
                      <span className="text-[10px] font-mono text-emerald-800">
                        Bülten: {eodCompletedPopup.newDayBulletinDate || "—"}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-emerald-900 tabular-nums">
                      USD {eodCompletedPopup.newDayTcmbTable.USD.forexBuying.toFixed(4)} /{" "}
                      {eodCompletedPopup.newDayTcmbTable.USD.forexSelling.toFixed(4)} · EUR{" "}
                      {eodCompletedPopup.newDayTcmbTable.EUR.forexBuying.toFixed(4)} /{" "}
                      {eodCompletedPopup.newDayTcmbTable.EUR.forexSelling.toFixed(4)}
                    </div>
                    <div className="text-[10px] text-emerald-800 font-medium">
                      Mevcut INHOUSE odalar kendi Check-In kurlarında sabit tutulur.
                    </div>
                  </div>
                )}
              </div>

              {eodCompletedPopup.syncLog && (
                <div className="p-2.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-start gap-2 text-[11px]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{eodCompletedPopup.syncLog}</span>
                </div>
              )}

              {eodCompletedPopup.syncError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-start gap-2 text-[11px]">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{eodCompletedPopup.syncError}</span>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-200">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setEodCompletedPopup(null)}
                  className="px-5 py-2 rounded-[var(--pms-radius)] bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold tracking-wide cursor-pointer"
                >
                  TAMAM
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* ODA OOO / SATIŞA AÇ SEBEP POP-UP MODALI                            */}
      {/* ================================================================== */}
      {physicalStatusReasonModal && (() => {
        const targetRoomObj =
          rackModalRoomNumber === physicalStatusReasonModal.roomNumber &&
          rackOperationDraft?.roomNumber === physicalStatusReasonModal.roomNumber
            ? rackOperationDraft.room
            : rooms.find(
                (rm) => rm.roomNumber === physicalStatusReasonModal.roomNumber
              );
        const isOpeningForSale = physicalStatusReasonModal.targetStatus === "AVAILABLE";
        const inhouseGuestInRoom = resolvedReservations.find(
          (r) =>
            r.lifecycle === "INHOUSE" &&
            r.roomNumber === physicalStatusReasonModal.roomNumber
        );

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="physical-status-reason-title"
            className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 no-print"
            onClick={() => {
              if (!isSubmittingPhysicalStatus) setPhysicalStatusReasonModal(null);
            }}
          >
            <div
              className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`px-4 py-3 text-white flex items-center justify-between ${
                  isOpeningForSale ? "bg-emerald-700" : "bg-slate-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  {isOpeningForSale ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
                  ) : (
                    <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <h2
                    id="physical-status-reason-title"
                    className="font-extrabold text-xs tracking-wide uppercase"
                  >
                    {isOpeningForSale
                      ? `ODA ${physicalStatusReasonModal.roomNumber} — SATIŞA AÇ (AVAILABLE)`
                      : `ODA ${physicalStatusReasonModal.roomNumber} — OUT OF ORDER (OOO)`}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={isSubmittingPhysicalStatus}
                  onClick={() => setPhysicalStatusReasonModal(null)}
                  className="text-white/75 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmPhysicalStatusReason} className="p-4 flex flex-col gap-3 text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-slate-50 border border-slate-200">
                  <span className="font-semibold text-slate-600">
                    Oda {physicalStatusReasonModal.roomNumber}
                    {targetRoomObj ? ` · ${getCategoryName(targetRoomObj.categoryId)}` : ""}
                  </span>
                  <span className="font-mono font-bold text-slate-800">
                    {targetRoomObj?.physicalStatus === "OUT_OF_ORDER"
                      ? "OOO"
                      : targetRoomObj?.physicalStatus === "CLOSED_TO_SALES"
                        ? "CTS"
                        : "AVAILABLE"}{" "}
                    → {isOpeningForSale ? "AVAILABLE" : "OUT OF ORDER"}
                  </span>
                </div>

                {!isOpeningForSale && inhouseGuestInRoom && (
                  <div className="px-3 py-2 rounded bg-amber-50 border border-amber-300 text-amber-950 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Bu odada şu anda{" "}
                      <b>
                        {inhouseGuestInRoom.firstName} {inhouseGuestInRoom.lastName}
                      </b>{" "}
                      konaklamaktadır (INHOUSE).
                    </span>
                  </div>
                )}

                {isOpeningForSale && targetRoomObj?.physicalStatusReason && (
                  <div className="px-3 py-2 rounded bg-slate-100 border border-slate-200 text-slate-700">
                    <span className="font-extrabold text-slate-600">Önceki OOO Sebebi: </span>
                    <span className="font-medium">{targetRoomObj.physicalStatusReason}</span>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="physical-status-reason-input"
                    className="font-extrabold text-slate-900 tracking-wide text-xs"
                  >
                    SEBEP:
                  </label>
                  <textarea
                    id="physical-status-reason-input"
                    rows={3}
                    autoFocus
                    maxLength={500}
                    value={physicalStatusReasonDraft}
                    onChange={(e) => {
                      setPhysicalStatusReasonDraft(e.target.value);
                      if (physicalStatusReasonError) setPhysicalStatusReasonError(null);
                    }}
                    placeholder={
                      isOpeningForSale
                        ? "Örn: Teknik ekip arızayı giderdi, oda satışa hazır..."
                        : "Örn: Klima arızası / tesisat bakımı nedeniyle OOO..."
                    }
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs font-medium text-slate-900 bg-white focus:outline-none focus:border-sky-600 focus:ring-1 focus:ring-sky-600 resize-y"
                  />
                  {physicalStatusReasonError && (
                    <span className="text-[11px] font-bold text-rose-600">
                      {physicalStatusReasonError}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={isSubmittingPhysicalStatus}
                    onClick={() => setPhysicalStatusReasonModal(null)}
                    className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    İPTAL
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingPhysicalStatus}
                    className={`px-5 py-2 rounded text-white font-extrabold text-xs tracking-wide cursor-pointer disabled:opacity-50 ${
                      isOpeningForSale
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-slate-900 hover:bg-slate-800"
                    }`}
                  >
                    {isSubmittingPhysicalStatus ? "KAYDEDİLİYOR..." : "OK"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ================================================================== */}
      {/* ERKEN ÇIKIŞ (EARLY CHECK-OUT & GECELEME POST) MODALI               */}
      {/* ================================================================== */}
      {earlyCheckOutTarget && (() => {
        const currentTarget =
          reservations.find((r) => r.id === earlyCheckOutTarget.id) || earlyCheckOutTarget;
        const sameDayBlocked = isSameDayCheckOutBlocked(currentTarget, systemToday);
        const preview = computeEarlyCheckOutPreview(currentTarget);
        const extraCollectNum = Math.max(0, Number(earlyCheckOutCollectionInput) || 0);
        const simulatedPaid = Number((preview.paidAmountFixed + extraCollectNum).toFixed(2));
        const simulatedBalance = Math.max(0, preview.totalAfterPost - simulatedPaid);
        const canCompleteCheckout = simulatedBalance <= 0 && !sameDayBlocked;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 no-print">
            <div className="bg-white border border-amber-400 rounded-lg shadow-2xl w-full max-w-xl overflow-hidden">
              <div className="bg-amber-500 text-amber-950 px-5 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 font-extrabold tracking-wide text-sm">
                  <LogOut className="w-4 h-4" />
                  <span>
                    ERKEN ÇIKIŞ — ODA {currentTarget.roomNumber || "Atanmadı"} (
                    {currentTarget.firstName} {currentTarget.lastName})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEarlyCheckOutTarget(null);
                    setEarlyCheckOutCollectionInput("");
                  }}
                  className="text-amber-950 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 flex flex-col gap-3.5 text-xs">
                {sameDayBlocked && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-300 text-rose-900 font-bold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{SAME_DAY_CHECKOUT_BLOCK_MESSAGE}</span>
                  </div>
                )}
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500">
                      KONAKLAMA DEĞİŞİKLİĞİ
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {formatTrDate(currentTarget.checkIn)} →{" "}
                      <span className="line-through text-slate-400">
                        {formatTrDate(currentTarget.checkOut)}
                      </span>{" "}
                      <span className="text-amber-700 font-extrabold">
                        {formatTrDate(systemToday)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-[11px] text-slate-500">
                      Konaklanan: <b>{preview.effectiveStayedNights}</b> /{" "}
                      {preview.originalTotalNights} gece
                    </div>
                    <div className="text-[11px] font-extrabold text-amber-800">
                      Kalmadığı: {preview.unusedNights} gece
                    </div>
                  </div>
                </div>

                {/* ÖDEME, ADR VE BALANCE ÖZETİ */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded border border-slate-200 bg-white">
                    <div className="text-[10px] font-bold text-slate-500">
                      GÜNLÜK ODA (ADR)
                    </div>
                    <div className="font-mono font-extrabold text-slate-900 mt-0.5 tabular-nums">
                      {preview.nightlyRate.toLocaleString("tr-TR")} TL
                    </div>
                    <div className="text-[9px] text-emerald-700 font-bold">Sabit Kalır</div>
                  </div>

                  <div className="p-2.5 rounded border border-emerald-200 bg-emerald-50/70">
                    <div className="text-[10px] font-bold text-emerald-800">
                      YAPILAN ÖDEME
                    </div>
                    <div className="font-mono font-extrabold text-emerald-950 mt-0.5 tabular-nums">
                      {preview.paidAmountFixed.toLocaleString("tr-TR")} TL
                    </div>
                    <div className="text-[9px] text-emerald-700 font-bold flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" />
                      <span>Değişmez</span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded border border-indigo-200 bg-indigo-50/70">
                    <div className="text-[10px] font-bold text-indigo-800">
                      TOPLAM FOLYO
                    </div>
                    <div className="font-mono font-extrabold text-indigo-950 mt-0.5 tabular-nums">
                      {preview.totalAfterPost.toLocaleString("tr-TR")} TL
                    </div>
                    <div className="text-[9px] text-indigo-700 font-bold">
                      Oda + POST
                    </div>
                  </div>

                  <div
                    className={`p-2.5 rounded border ${
                      canCompleteCheckout
                        ? "border-emerald-300 bg-emerald-50"
                        : "border-rose-300 bg-rose-50"
                    }`}
                  >
                    <div
                      className={`text-[10px] font-bold ${
                        canCompleteCheckout ? "text-emerald-800" : "text-rose-800"
                      }`}
                    >
                      BALANCE
                    </div>
                    <div
                      className={`font-mono font-extrabold mt-0.5 tabular-nums ${
                        canCompleteCheckout ? "text-emerald-900" : "text-rose-900"
                      }`}
                    >
                      {simulatedBalance.toLocaleString("tr-TR")} TL
                    </div>
                    <div
                      className={`text-[9px] font-extrabold ${
                        canCompleteCheckout ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {canCompleteCheckout ? "Check-Out Açık" : "Check-Out Kilitli"}
                    </div>
                  </div>
                </div>

                {/* KALMADIĞI GECELERİN POST LİSTESİ */}
                {preview.unusedEntries.length > 0 ? (
                  <div className="p-3 rounded-md bg-indigo-50/60 border border-indigo-200 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-indigo-950">
                      <span>
                        POST EDİLECEK KULLANILMAMIŞ GECELER ({preview.unusedEntries.length} gece)
                      </span>
                      <span className="font-mono tabular-nums">
                        +{preview.unusedAccommodationTotal.toLocaleString("tr-TR")} TL
                      </span>
                    </div>
                    <div className="max-h-32 overflow-y-auto flex flex-col gap-1">
                      {preview.unusedEntries.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between bg-white border border-indigo-200 rounded px-2.5 py-1 text-[11px]"
                        >
                          <span className="font-bold text-slate-800">{entry.serviceNote}</span>
                          <span className="font-mono font-extrabold text-indigo-800 tabular-nums">
                            +{entry.amount.toLocaleString("tr-TR")} TL
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-700 font-semibold">
                    Ekstra kullanılmayan gece POST kalemi oluşmuyor; Check-Out için BALANCE kontrolü uygulanır.
                  </div>
                )}

                {/* BALANCE > 0 İSE KİLİT UYARISI VE İSTEĞE BAĞLI TAHSİLAT */}
                {preview.balanceAfterPost > 0 && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 flex flex-col gap-2">
                    <div className="flex items-start gap-2 text-rose-900 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        Yapılan ödeme sabit tutulduğu için{" "}
                        <strong className="font-mono">
                          {preview.balanceAfterPost.toLocaleString("tr-TR")} TL
                        </strong>{" "}
                        BALANCE bulunmaktadır. <b>BALANCE sıfır olmadan Check-Out izni verilmez.</b>{" "}
                        İsterseniz önce kalmadığı geceleri POST edip ödemeyi DUE OUTS üzerinden alabilir
                        veya aşağıdan kalan bakiyeyi tahsil ederek çıkışı tamamlayabilirsiniz.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="text-[11px] font-bold text-rose-950">
                        Kalan Bakiye Tahsilatı (TL):
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={preview.balanceAfterPost}
                        value={earlyCheckOutCollectionInput}
                        onChange={(e) => setEarlyCheckOutCollectionInput(e.target.value)}
                        placeholder={`Örn: ${preview.balanceAfterPost}`}
                        className="w-32 px-2.5 py-1 text-xs font-mono font-bold bg-white border border-rose-300 rounded focus:outline-none focus:border-rose-600"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEarlyCheckOutCollectionInput(String(preview.balanceAfterPost))
                        }
                        className="px-2 py-1 rounded bg-rose-200 hover:bg-rose-300 text-rose-950 text-[10px] font-extrabold cursor-pointer"
                      >
                        TAM ({preview.balanceAfterPost.toLocaleString("tr-TR")} TL)
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={isSubmittingEarlyCheckOut}
                    onClick={() => {
                      setEarlyCheckOutTarget(null);
                      setEarlyCheckOutCollectionInput("");
                    }}
                    className="px-3.5 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                  >
                    VAZGEÇ
                  </button>

                  {preview.unusedNights > 0 && currentTarget.checkOut > systemToday && !sameDayBlocked && (
                    <button
                      type="button"
                      disabled={isSubmittingEarlyCheckOut}
                      onClick={() => void handlePostUnusedNightsOnly(currentTarget)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>KALMADIĞI GECELERİ POST ET (ÖDEME SABİT)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!canCompleteCheckout || isSubmittingEarlyCheckOut}
                    onClick={() =>
                      void handleConfirmEarlyCheckOut(currentTarget, extraCollectNum)
                    }
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded font-extrabold tracking-wide ${
                      canCompleteCheckout && !isSubmittingEarlyCheckOut
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>
                      {isSubmittingEarlyCheckOut
                        ? "İŞLENİYOR..."
                        : canCompleteCheckout
                          ? "POST ET & CHECK-OUT YAP"
                          : "BALANCE SIFIR OLMALI"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {voidModalTarget && (
        <div className="fixed inset-0 z-[85] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border border-rose-300 shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
            <div className="bg-rose-600 text-white px-5 py-3.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider">
                  FOLYO KAYDI VOID (İPTAL) ONAYI
                </h2>
                <p className="text-[11px] font-semibold text-rose-100">
                  Oda {voidModalTarget.reservation.roomNumber || "—"} ·{" "}
                  {voidModalTarget.reservation.firstName} {voidModalTarget.reservation.lastName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoidModalTarget(null)}
                className="p-1 rounded hover:bg-rose-700 text-white cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!voidReasonDraft.trim()) return;
                void handleVoidRoomCharge(
                  voidModalTarget.reservation,
                  voidModalTarget.chargeId,
                  voidReasonDraft
                );
              }}
              className="p-5 flex flex-col gap-3.5 text-xs"
            >
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase text-rose-700">
                    İptal Edilecek Kalem
                  </div>
                  <div className="font-extrabold text-slate-900 truncate">
                    {voidModalTarget.serviceNote}
                  </div>
                </div>
                <div className="font-mono font-black text-sm text-rose-700 shrink-0">
                  {voidModalTarget.amount.toLocaleString("tr-TR")} TL
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  "Yanlış odaya işlendi",
                  "Hatalı tutar girişi",
                  "Misafir itirazı / İade",
                  "Yönetici ikramı (Comp)",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVoidReasonDraft(preset)}
                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  VOID Sebebi (Zorunlu — Denetim Kaydına İşlenir)
                </label>
                <textarea
                  rows={2}
                  required
                  value={voidReasonDraft}
                  onChange={(e) => setVoidReasonDraft(e.target.value)}
                  placeholder="İptal / Void sebebini yazınız..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVoidModalTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  VAZGEÇ
                </button>
                <button
                  type="submit"
                  disabled={!voidReasonDraft.trim()}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black tracking-wide uppercase cursor-pointer"
                >
                  KAYDI VOID ET
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GuestReceiptModal
        isOpen={Boolean(receiptModalRes)}
        reservation={
          receiptModalRes
            ? rackOperationDraft?.guest?.id === receiptModalRes.id
              ? rackOperationDraft.guest
              : resolvedReservations.find((r) => r.id === receiptModalRes.id) || receiptModalRes
            : null
        }
        categories={categories}
        systemToday={systemToday}
        folioScope={receiptFolioScope}
        splitTarget={receiptSplitTarget}
        headerMode={receiptHeaderMode}
        defaultEurRate={computeActiveRatesMap(tcmbRatesTable, activeRateType).EUR}
        onClose={() => {
          setReceiptModalRes(null);
          setReceiptSplitTarget(null);
          setReceiptHeaderMode("AUTO");
        }}
      />

      {/* ================================================================== */}
      {/* GENEL ARAYÜZ ÜZERİ UYANDIRMA TALEBİ (WAKE-UP CALL) POP-UP UYARISI   */}
      {/* ================================================================== */}
      {dueWakeupAlerts.length > 0 && (
        <div className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border-2 border-amber-500 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-amber-500 text-amber-950 px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-950 text-amber-300 flex items-center justify-center shrink-0 animate-bounce">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    UYANDIRMA TALEBİ UYARISI
                  </h2>
                  <p className="text-xs font-bold text-amber-900">
                    Belirlenen uyandırma saati geldi ({dueWakeupAlerts.length} oda)
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-3 max-h-[60vh] overflow-y-auto bg-amber-50/40">
              {dueWakeupAlerts.map((alert) => (
                <div
                  key={alert.key}
                  className="rounded-xl border border-amber-300 bg-white p-3.5 shadow-xs flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xl font-black font-mono text-sky-700 tracking-tight">
                      ODA {alert.roomNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-950 font-mono font-extrabold text-xs">
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>SAAT {alert.wakeupTime}</span>
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-700">
                    {alert.guestName
                      ? `Misafir: ${alert.guestName}`
                      : "Konaklayan misafir kaydı yok"}{" "}
                    · <span className="text-slate-500">{alert.categoryName}</span>
                  </div>
                  <div className="rounded-md bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900">
                    {alert.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleAcknowledgeDueWakeups()}
                className="w-full sm:w-auto min-w-[140px] px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm tracking-wider uppercase shadow-sm cursor-pointer transition"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP GRUP BİLDİRİM MERKEZİ MODALI (DeCamondo Bosphorus HK & FO & FB) */}
      {isWhatsappFeedOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0 font-black">
                  💬
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    WhatsApp Grubu: DeCamondo Bosphorus HK &amp; FO &amp; FB
                  </h2>
                  <p className="text-xs font-semibold text-emerald-100">
                    Oda check-in ve check-out bildirimlerinin gruba iletilen canlı akışı
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWhatsappFeedOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3 overflow-y-auto bg-slate-50 flex-1">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-950">
                <b>Bilgi:</b> Sistem, otelde yapılan her <b>Check-In</b> ve <b>Check-Out</b> işleminde otomatik olarak bu gruba Housekeeping ve ön büro personeli için oda boşaltıldı/yerleşti bildirimi gönderir.
              </div>

              {whatsappGroupFeed.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black font-mono bg-emerald-100 text-emerald-900">
                      {item.type === "CHECK_OUT" ? "🧹 ODA ÇIKIŞI (CHECK-OUT)" : "🛎️ YENİ GİRİŞ (CHECK-IN)"}
                    </span>
                    <span className="font-mono text-xs text-slate-500 font-semibold">
                      {item.timestamp}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap font-mono text-xs bg-slate-900 text-emerald-300 p-3 rounded-lg border border-slate-800">
                    {item.text}
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        window.open(`https://wa.me/${whatsappGroupPhone}?text=${encodeURIComponent(item.text)}`, "_blank");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      WhatsApp Web / wa.me ile Paylaş
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsWhatsappFeedOpen(false)}
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-black text-xs tracking-wider uppercase cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* "Talep Oluştur" Modal Penceresi (z-[70]) */}
      {isRoomRequestModalOpen && activeRackRoom && (
        <div className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border-2 border-sky-500 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-sky-600 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white text-sky-700 flex items-center justify-center shrink-0 font-black">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    Oda {activeRackRoom.roomNumber} — Yeni Talep / Not Oluştur
                  </h2>
                  <p className="text-xs font-semibold text-sky-100">
                    {activeRackGuest ? `Konuk: ${activeRackGuest.firstName} ${activeRackGuest.lastName}` : "Inhouse Konuk"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRoomRequestModalOpen(false)}
                className="text-sky-200 hover:text-white cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4 bg-slate-50">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                  Departman Seçimi
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewReqDept("teknik")}
                    className={`py-2 px-3 rounded-lg border font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      newReqDept === "teknik"
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Teknik</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewReqDept("hk")}
                    className={`py-2 px-3 rounded-lg border font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      newReqDept === "hk"
                        ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Housekeeping</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewReqDept("resepsiyon")}
                    className={`py-2 px-3 rounded-lg border font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      newReqDept === "resepsiyon"
                        ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Resepsiyon</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                  Not / Talep Açıklaması
                </label>
                <textarea
                  rows={3}
                  value={newReqText}
                  onChange={(e) => setNewReqText(e.target.value)}
                  placeholder={
                    newReqDept === "teknik"
                      ? "Örn: Klima soğutmuyor, duş başlığı akıtıyor..."
                      : newReqDept === "hk"
                      ? "Örn: Ekstra yastık, havlu değişimi, VIP setup..."
                      : "Örn: 07:30 uyandırma servisi, havalimanı transferi..."
                  }
                  className="w-full border border-slate-300 rounded-lg p-2.5 text-xs bg-white text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              {newReqDept === "resepsiyon" && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-sky-600" />
                    <span>Uyandırma Saati (Opsiyonel)</span>
                  </label>
                  <input
                    type="time"
                    value={newReqWakeupTime}
                    onChange={(e) => setNewReqWakeupTime(e.target.value)}
                    className="w-full sm:w-48 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono font-bold bg-white text-slate-900"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRoomRequestModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={!newReqText.trim() && !newReqWakeupTime.trim()}
                onClick={() => {
                  if (!newReqText.trim() && !newReqWakeupTime.trim()) return;
                  setRequestConfirmDialog({
                    isOpen: true,
                    title: "TALEBİ KAYDETMEK İSTER MİSİN?",
                    description: `Oda ${activeRackRoom.roomNumber} için ${newReqDept.toUpperCase()} departmanına yeni talep/not kaydedilecek ve ilgili WhatsApp grubuna otomatik bildirilecektir.`,
                    onConfirm: async () => {
                      const ok = await saveRoomNoteForRoom(
                        activeRackRoom.roomNumber,
                        newReqDept,
                        newReqText,
                        newReqDept === "resepsiyon" ? newReqWakeupTime : undefined,
                        { immediateWhatsApp: true }
                      );
                      if (ok) {
                        setIsRoomRequestModalOpen(false);
                        setNewReqText("");
                        setNewReqWakeupTime("");
                      }
                      setRequestConfirmDialog(null);
                    },
                  });
                }}
                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-black text-xs tracking-wider uppercase shadow-sm cursor-pointer transition"
              >
                Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Merkezi Onay Pop-Up Penceresi ("SAVE CHANGES ?") (z-[80]) */}
      {requestConfirmDialog && requestConfirmDialog.isOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0 font-black">
                  💾
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    SAVE CHANGES ?
                  </h2>
                  <p className="text-xs font-semibold text-emerald-100">
                    İşlem Onayı
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-3 bg-slate-50">
              <div className="text-sm font-bold text-slate-900">
                {requestConfirmDialog.title}
              </div>
              {requestConfirmDialog.description && (
                <div className="text-xs text-slate-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                  {requestConfirmDialog.description}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestConfirmDialog(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                CANCEL
              </button>
              <button
                type="button"
                onClick={async () => {
                  await requestConfirmDialog.onConfirm();
                }}
                className="px-6 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs tracking-wider uppercase shadow-sm cursor-pointer transition"
              >
                SAVE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Oda Operasyon Kartı — Kaydedilmemiş Değişiklik Kapatma Güvenlik Onayı (z-[95]) */}
      {rackCloseConfirm.open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
        >
          <div className="bg-white rounded-2xl border-2 border-amber-400 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-amber-500 text-amber-950 px-5 py-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-950 text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider">
                  KAYDEDİLMEMİŞ DEĞİŞİKLİKLER
                </h2>
                <p className="text-[11px] font-bold text-amber-900">
                  Oda {rackModalRoomNumber} Operasyon Kartı
                </p>
              </div>
            </div>

            <div className="p-5 bg-slate-50 text-xs font-semibold text-slate-800 leading-relaxed">
              Kaydedilmemiş işlemleriniz var. Değişiklikleri kaydetmeden kartı kapatmak istediğinize emin misiniz?
            </div>

            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isRevertingRackOperation}
                onClick={() => setRackCloseConfirm({ open: false })}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                VAZGEÇ
              </button>
              <button
                type="button"
                disabled={isRevertingRackOperation}
                onClick={async () => {
                  const afterTarget = rackCloseConfirm.openResCardAfter;
                  await handleRevertRackOperationDraft({ silent: true });
                  closeRackCardImmediately(afterTarget);
                }}
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-black text-xs tracking-wider uppercase shadow-sm cursor-pointer transition"
              >
                {isRevertingRackOperation ? "KAPATILIYOR..." : "KAYDETMEDEN KAPAT"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Folyo Bilgi Girişi Türü Seçim Pop-Up Penceresi (z-[90]) */}
      {folioInfoChoiceModal && (() => {
        const liveRes =
          (rackOperationDraft?.guest?.id === folioInfoChoiceModal.reservationId
            ? rackOperationDraft.guest
            : undefined) ||
          resolvedReservations.find((r) => r.id === folioInfoChoiceModal.reservationId);
        if (!liveRes) return null;
        const existingInfo = liveRes.companyFolios?.[folioInfoChoiceModal.folioKey];
        const hasSavedCompany = Boolean(existingInfo?.companyName?.trim());
        const hasSavedPerson = Boolean(existingInfo?.fullName?.trim());

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
            onClick={() => setFolioInfoChoiceModal(null)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black tracking-wide truncate">
                      Folyo Bilgi Girişi Türü Seçin
                    </h2>
                    <p className="text-[11px] font-semibold text-amber-200 truncate">
                      {folioInfoChoiceModal.colLabel} · {liveRes.resCode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFolioInfoChoiceModal(null)}
                  aria-label="Kapat"
                  className="text-slate-300 hover:text-white hover:bg-white/15 rounded-lg p-1 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 bg-slate-50 flex flex-col gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const choice = folioInfoChoiceModal;
                    setFolioInfoChoiceModal(null);
                    openCompanyFolioModal(
                      liveRes,
                      choice.area,
                      choice.colId,
                      choice.colLabel,
                      "COMPANY"
                    );
                  }}
                  className="w-full p-3.5 rounded-xl border-2 border-amber-300 bg-white hover:bg-amber-50 hover:border-amber-500 text-left flex items-center gap-3 cursor-pointer transition shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 group-hover:bg-amber-600 group-hover:text-white transition">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-slate-900 text-sm">
                      Şirket Bilgisi
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      Tüzel kişi / firma fatura bilgileri girişi
                    </div>
                    {hasSavedCompany && existingInfo && (
                      <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                        <span>Kayıtlı: {existingInfo.companyName}</span>
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const choice = folioInfoChoiceModal;
                    setFolioInfoChoiceModal(null);
                    openCompanyFolioModal(
                      liveRes,
                      choice.area,
                      choice.colId,
                      choice.colLabel,
                      "PERSON"
                    );
                  }}
                  className="w-full p-3.5 rounded-xl border-2 border-sky-300 bg-white hover:bg-sky-50 hover:border-sky-500 text-left flex items-center gap-3 cursor-pointer transition shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-lg bg-sky-100 text-sky-800 flex items-center justify-center shrink-0 group-hover:bg-sky-600 group-hover:text-white transition">
                    <UserIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-slate-900 text-sm">
                      Kişi Bilgisi — Gerçek Kişi
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      Odada konaklayan ek kişi veya bireysel folyo sahibi bilgileri girişi
                    </div>
                    {hasSavedPerson && existingInfo && (
                      <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-extrabold">
                        <span>Kayıtlı: {existingInfo.fullName}</span>
                      </div>
                    )}
                  </div>
                </button>
              </div>

              <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setFolioInfoChoiceModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  KAPAT
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Folyo Bilgi Girişi (Şirket Bilgisi / Gerçek Kişi Bilgisi) Veri Giriş Modalı (z-[90]) */}
      {companyFolioModal && (() => {
        const isPersonForm = companyFolioModal.entryType === "PERSON";
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
            onClick={() => !isSavingCompanyFolio && setCompanyFolioModal(null)}
          >
            <div
              className="bg-white rounded-2xl border-2 border-amber-400 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
                    {isPersonForm ? (
                      <UserIcon className="w-4 h-4" />
                    ) : (
                      <Building2 className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black uppercase tracking-wider truncate">
                      {isPersonForm ? "Kişi Bilgisi — Gerçek Kişi" : "Şirket Bilgisi"}
                    </h2>
                    <p className="text-[11px] font-semibold text-amber-200 truncate">
                      {companyFolioModal.colLabel} ·{" "}
                      {isPersonForm
                        ? "Ek Kişi / Bireysel Folyo Sahibi Tanımı"
                        : "Fatura / Cari Ünvan Tanımı"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSavingCompanyFolio}
                  onClick={() => setCompanyFolioModal(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (isPersonForm) {
                    if (!companyFolioModal.fullName.trim()) {
                      setCompanyFolioModal((prev) =>
                        prev ? { ...prev, error: "Lütfen isim soyisim bilgisini girin." } : prev
                      );
                      return;
                    }
                  } else if (!companyFolioModal.companyName.trim()) {
                    setCompanyFolioModal((prev) =>
                      prev ? { ...prev, error: "Lütfen şirket adını girin." } : prev
                    );
                    return;
                  }
                  setCompanyFolioModal((prev) => (prev ? { ...prev, error: null } : prev));
                  setCompanyFolioConfirmOpen(true);
                }}
                className="p-5 bg-slate-50 flex flex-col gap-3.5 text-xs"
              >
                {isPersonForm ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        İSİM SOYİSİM <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        autoFocus
                        value={companyFolioModal.fullName}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, fullName: e.target.value, error: null } : prev
                          )
                        }
                        placeholder="Örn: Ahmet Yılmaz"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        PASAPORT / ID NO
                      </label>
                      <input
                        type="text"
                        value={companyFolioModal.passportOrIdNo}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, passportOrIdNo: e.target.value } : prev
                          )
                        }
                        placeholder="Örn: U12345678 veya T.C. Kimlik No"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        Adres
                      </label>
                      <textarea
                        rows={2}
                        value={companyFolioModal.personAddress}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, personAddress: e.target.value } : prev
                          )
                        }
                        placeholder="Kişi ikamet / fatura adresi..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:border-amber-500 resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                          Telefon Numarası
                        </label>
                        <input
                          type="tel"
                          value={companyFolioModal.personPhone}
                          onChange={(e) =>
                            setCompanyFolioModal((prev) =>
                              prev ? { ...prev, personPhone: e.target.value } : prev
                            )
                          }
                          placeholder="Örn: +90 532 555 00 00"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono font-semibold focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                          E-Mail Adresi
                        </label>
                        <input
                          type="email"
                          value={companyFolioModal.personEmail}
                          onChange={(e) =>
                            setCompanyFolioModal((prev) =>
                              prev ? { ...prev, personEmail: e.target.value } : prev
                            )
                          }
                          placeholder="Örn: misafir@ornek.com"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        Şirket Adı <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        autoFocus
                        value={companyFolioModal.companyName}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, companyName: e.target.value, error: null } : prev
                          )
                        }
                        placeholder="Örn: ABC Turizm ve Otelcilik A.Ş."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        Adres
                      </label>
                      <textarea
                        rows={2}
                        value={companyFolioModal.companyAddress}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, companyAddress: e.target.value } : prev
                          )
                        }
                        placeholder="Şirket resmi fatura adresi..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:border-amber-500 resize-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                          Vergi Numarası
                        </label>
                        <input
                          type="text"
                          value={companyFolioModal.taxNumber}
                          onChange={(e) =>
                            setCompanyFolioModal((prev) =>
                              prev ? { ...prev, taxNumber: e.target.value } : prev
                            )
                          }
                          placeholder="Örn: 1234567890"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono font-semibold focus:outline-none focus:border-amber-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                          Telefon Numarası
                        </label>
                        <input
                          type="tel"
                          value={companyFolioModal.companyPhone}
                          onChange={(e) =>
                            setCompanyFolioModal((prev) =>
                              prev ? { ...prev, companyPhone: e.target.value } : prev
                            )
                          }
                          placeholder="Örn: +90 212 555 00 00"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-mono font-semibold focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wide mb-1">
                        E-Mail Adresi
                      </label>
                      <input
                        type="email"
                        value={companyFolioModal.companyEmail}
                        onChange={(e) =>
                          setCompanyFolioModal((prev) =>
                            prev ? { ...prev, companyEmail: e.target.value } : prev
                          )
                        }
                        placeholder="Örn: muhasebe@sirket.com"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </>
                )}

                {companyFolioModal.error && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 font-bold text-[11px] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                    <span>{companyFolioModal.error}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isSavingCompanyFolio}
                    onClick={() => setCompanyFolioModal(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider cursor-pointer"
                  >
                    KAPAT
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingCompanyFolio}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider shadow-sm cursor-pointer transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>KAYDET</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Folyo Bilgileri Kaydetme Onay Pop-Up Penceresi (z-[95]) */}
      {companyFolioConfirmOpen && companyFolioModal && (() => {
        const isPersonForm = companyFolioModal.entryType === "PERSON";
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          >
            <div className="bg-white rounded-2xl border-2 border-emerald-500 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0">
                  {isPersonForm ? (
                    <UserIcon className="w-5 h-5" />
                  ) : (
                    <Building2 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    {isPersonForm ? "Kişi Bilgilerini Kaydet" : "Şirket Bilgilerini Kaydet"}
                  </h2>
                  <p className="text-[11px] font-semibold text-emerald-100">
                    {companyFolioModal.colLabel}
                  </p>
                </div>
              </div>

              <div className="p-5 bg-slate-50 flex flex-col gap-2.5 text-xs">
                <p className="font-bold text-slate-900 text-sm">
                  {isPersonForm
                    ? "Girilen gerçek kişi bilgilerini kaydetmek istediğinize emin misiniz?"
                    : "Girilen şirket bilgilerini kaydetmek istediğinize emin misiniz?"}
                </p>
                <div className="p-3 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 flex flex-col gap-1">
                  {isPersonForm ? (
                    <>
                      <div>
                        <span className="font-bold text-slate-900">İsim Soyisim:</span>{" "}
                        {companyFolioModal.fullName.trim()}
                      </div>
                      {companyFolioModal.passportOrIdNo.trim() && (
                        <div>
                          <span className="font-bold text-slate-900">Pasaport / ID No:</span>{" "}
                          <span className="font-mono">
                            {companyFolioModal.passportOrIdNo.trim()}
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div>
                        <span className="font-bold text-slate-900">Şirket Adı:</span>{" "}
                        {companyFolioModal.companyName.trim()}
                      </div>
                      {companyFolioModal.taxNumber.trim() && (
                        <div>
                          <span className="font-bold text-slate-900">Vergi No:</span>{" "}
                          <span className="font-mono">{companyFolioModal.taxNumber.trim()}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingCompanyFolio}
                  onClick={() => setCompanyFolioConfirmOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  Hayır
                </button>
                <button
                  type="button"
                  disabled={isSavingCompanyFolio}
                  onClick={() => void handleConfirmSaveCompanyFolio()}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-xs tracking-wider uppercase shadow-sm cursor-pointer transition"
                >
                  {isSavingCompanyFolio ? "Kaydediliyor..." : "Evet, Kaydet"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Folyo Görüntüleme Seçimi Pop-Up Penceresi (z-[90]) */}
      {folioViewChoiceModal && (() => {
        const liveRes =
          (rackOperationDraft?.guest?.id === folioViewChoiceModal.reservation.id
            ? rackOperationDraft.guest
            : undefined) ||
          resolvedReservations.find((r) => r.id === folioViewChoiceModal.reservation.id) ||
          folioViewChoiceModal.reservation;
        const folioKey = getCompanyFolioKey(
          folioViewChoiceModal.area,
          folioViewChoiceModal.colId
        );
        const savedInfo = liveRes.companyFolios?.[folioKey];
        const savedKind = getFolioInfoKind(savedInfo);
        const hasCompanyInfo = savedKind === "COMPANY";
        const hasPersonInfo = savedKind === "PERSON";
        const hasAnyFolioInfo = hasCompanyInfo || hasPersonInfo;

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
            onClick={() => setFolioViewChoiceModal(null)}
          >
            <div
              className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-md overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-300 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black tracking-wide truncate">
                      Folyo Görüntüleme Seçimi
                    </h2>
                    <p className="text-[11px] font-semibold text-sky-200 truncate">
                      {folioViewChoiceModal.colLabel} · {liveRes.resCode}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFolioViewChoiceModal(null)}
                  aria-label="Kapat"
                  className="text-slate-300 hover:text-white hover:bg-white/15 rounded-lg p-1 cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 bg-slate-50 flex flex-col gap-3 text-xs">
                <p className="text-sm font-bold text-slate-800">
                  Hangi folyo raporunu görüntülemek istiyorsunuz?
                </p>

                {/* Seçenek 1: Ait Olduğu Folyoyu Görüntüle */}
                <button
                  type="button"
                  onClick={() => {
                    setReceiptFolioScope(folioViewChoiceModal.area);
                    setReceiptSplitTarget(folioViewChoiceModal.splitTarget);
                    setReceiptHeaderMode("GUEST_ONLY");
                    setReceiptModalRes(liveRes);
                    setFolioViewChoiceModal(null);
                  }}
                  className="w-full p-3.5 rounded-xl border-2 border-emerald-300 bg-white hover:bg-emerald-50 hover:border-emerald-500 text-left flex items-center gap-3 cursor-pointer transition shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition">
                    <Receipt className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-slate-900 text-sm">
                      Ait Olduğu Folyoyu Görüntüle
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      Misafir / Oda Folyosu ({folioViewChoiceModal.colLabel})
                    </div>
                  </div>
                </button>

                {/* Seçenek 2: Kayıtlı Şirket veya Gerçek Kişi Folyosunu Görüntüle */}
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasAnyFolioInfo) {
                        setFolioViewChoiceModal((prev) =>
                          prev ? { ...prev, remindEnterCompany: true } : prev
                        );
                        return;
                      }
                      setReceiptFolioScope(folioViewChoiceModal.area);
                      setReceiptSplitTarget(folioViewChoiceModal.splitTarget);
                      setReceiptHeaderMode(hasPersonInfo ? "PERSON_HEADER" : "COMPANY_HEADER");
                      setReceiptModalRes(liveRes);
                      setFolioViewChoiceModal(null);
                    }}
                    className={`w-full p-3.5 rounded-xl border-2 text-left flex items-center gap-3 cursor-pointer transition shadow-2xs group ${
                      hasPersonInfo
                        ? "border-sky-300 bg-white hover:bg-sky-50 hover:border-sky-500"
                        : hasCompanyInfo
                          ? "border-amber-300 bg-white hover:bg-amber-50 hover:border-amber-500"
                          : "border-slate-300 bg-white/80 hover:border-amber-400"
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition ${
                        hasPersonInfo
                          ? "bg-sky-100 text-sky-800 group-hover:bg-sky-600 group-hover:text-white"
                          : hasCompanyInfo
                            ? "bg-amber-100 text-amber-800 group-hover:bg-amber-600 group-hover:text-white"
                            : "bg-slate-200 text-slate-500"
                      }`}
                    >
                      {hasPersonInfo ? (
                        <UserIcon className="w-5 h-5" />
                      ) : (
                        <Building2 className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-black text-slate-900 text-sm">
                        {hasPersonInfo
                          ? "Kişi Folyosunu Görüntüle"
                          : hasCompanyInfo
                            ? "Şirket Folyosunu Görüntüle"
                            : "Şirket / Kişi Folyosunu Görüntüle"}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                        {hasPersonInfo
                          ? "Kayıtlı Gerçek Kişi Bilgileri Başlıklı Folyo"
                          : hasCompanyInfo
                            ? "Kayıtlı Şirket Bilgileri Başlıklı Folyo"
                            : "Kayıtlı Şirket veya Gerçek Kişi Bilgileri Başlıklı Folyo"}
                      </div>
                      {hasPersonInfo && savedInfo ? (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-extrabold">
                          <span>
                            Kişi: {savedInfo.fullName}
                            {savedInfo.passportOrIdNo
                              ? ` · Pasaport/ID: ${savedInfo.passportOrIdNo}`
                              : ""}
                          </span>
                        </div>
                      ) : hasCompanyInfo && savedInfo ? (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                          <span>
                            Şirket: {savedInfo.companyName}
                            {savedInfo.taxNumber ? ` · VKN: ${savedInfo.taxNumber}` : ""}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] font-bold text-rose-600">
                          Şirket veya kişi bilgisi girilmemiş
                        </div>
                      )}
                    </div>
                  </button>

                  {folioViewChoiceModal.remindEnterCompany && !hasAnyFolioInfo && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex flex-col gap-2">
                      <div className="flex items-start gap-2 text-[11px] font-bold">
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          Bu folyo sütunu için henüz şirket veya gerçek kişi bilgisi girilmemiş.
                          Görüntülemeden önce lütfen folyo bilgilerini girin.
                        </span>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const choice = folioViewChoiceModal;
                            setFolioViewChoiceModal(null);
                            openFolioInfoChoiceModal(
                              liveRes,
                              choice.area,
                              choice.colId,
                              choice.colLabel
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[11px] cursor-pointer transition"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Şimdi Folyo Bilgisi Gir</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setFolioViewChoiceModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  KAPAT
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================================== */}
      {/* CHECK-IN İPTAL ONAY MODALI (INHOUSE -> ARRIVALS)                   */}
      {/* ================================================================== */}
      {checkInCancelConfirmTarget && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-[96] p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl border border-rose-300 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-rose-900 text-white">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-300" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider">
                  Check-In İptal Onayı
                </h3>
              </div>
              <button
                type="button"
                disabled={isCancellingCheckIn}
                onClick={() => setCheckInCancelConfirmTarget(null)}
                className="text-rose-200 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3 text-xs text-slate-700 bg-slate-50/70">
              <p className="font-bold text-slate-900 leading-relaxed">
                Bu odanın Check-In işlemini iptal etmek istediğinize emin misiniz? Rezervasyon INHOUSE durumundan çıkarılarak ARRIVALS modülüne geri alınacaktır.
              </p>
              <div className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col gap-1 text-[11px]">
                <div className="font-extrabold text-slate-900">
                  {checkInCancelConfirmTarget.firstName} {checkInCancelConfirmTarget.lastName}{" "}
                  <span className="font-mono text-slate-500">({checkInCancelConfirmTarget.resCode})</span>
                </div>
                <div className="text-slate-600">
                  Oda: <strong>{checkInCancelConfirmTarget.roomNumber || "-"}</strong> ·{" "}
                  {formatTrDate(checkInCancelConfirmTarget.checkIn)} —{" "}
                  {formatTrDate(checkInCancelConfirmTarget.checkOut)}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isCancellingCheckIn}
                onClick={() => setCheckInCancelConfirmTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={isCancellingCheckIn}
                onClick={() => void handleConfirmCancelCheckIn()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{isCancellingCheckIn ? "İPTAL EDİLİYOR..." : "EVET, CHECK IN İPTAL ET"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* CHECK-OUT REINSTATE ONAY MODALI (CHECKED OUT -> INHOUSE / RACK)    */}
      {/* ================================================================== */}
      {reinstateConfirmTarget && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-[96] p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl border border-emerald-300 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-emerald-900 text-white">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-emerald-300" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider">
                  Check-Out Geri Alma (REINSTATE) Onayı
                </h3>
              </div>
              <button
                type="button"
                disabled={isReinstatingCheckOut}
                onClick={() => setReinstateConfirmTarget(null)}
                className="text-emerald-200 hover:text-white cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3 text-xs text-slate-700 bg-slate-50/70">
              <p className="font-bold text-slate-900 leading-relaxed">
                Bu odanın Check-Out işlemini geri almak (REINSTATE) istediğinize emin misiniz? Rezervasyon CHECKED OUT listesinden çıkarılarak yeniden INHOUSE ve RACK modüllerine aktif konaklama olarak alınacaktır.
              </p>
              <div className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col gap-1 text-[11px]">
                <div className="font-extrabold text-slate-900">
                  {reinstateConfirmTarget.firstName} {reinstateConfirmTarget.lastName}{" "}
                  <span className="font-mono text-slate-500">({reinstateConfirmTarget.resCode})</span>
                </div>
                <div className="text-slate-600">
                  Oda: <strong>{reinstateConfirmTarget.roomNumber || "-"}</strong> ·{" "}
                  {formatTrDate(reinstateConfirmTarget.checkIn)} —{" "}
                  {formatTrDate(reinstateConfirmTarget.checkOut)}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isReinstatingCheckOut}
                onClick={() => setReinstateConfirmTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={isReinstatingCheckOut}
                onClick={() => void handleConfirmReinstateCheckOut()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isReinstatingCheckOut ? "REINSTATE YAPILIYOR..." : "EVET, REINSTATE YAP"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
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
    </div>
  );
}

export default function DecamondoBosphorusPmsApp() {
  return (
    <PmsThemeProvider>
      <DecamondoBosphorusPmsInner />
    </PmsThemeProvider>
  );
}

