import {
  useState,
  useMemo,
  useEffect,
  useRef
} from "react";
import {
  USER_ROLES,
  INITIAL_CATEGORIES,
  INITIAL_ROOMS,
  INITIAL_ROOM_REQUESTS,
  buildInitialReservations,
  buildReservationCreatePayload,
  buildRoomCreatePayload
} from "../utils/pmsBootstrap";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  deleteField,
  getDocs,
  getDoc
} from "firebase/firestore";
import {
  db,
  auth,
  googleProvider,
  signInWithPopup,
  onAuthStateChanged,
  OperationType,
  handleFirestoreError,
  type User
} from "../firebase";
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check
} from "lucide-react";
import {
  type ExchangeRatesMap,
  type ExchangeRatesMeta,
  type TcmbRateItem,
  type TcmbRateType
} from "../components/DashboardModule";
import {
  type EndOfDayReport
} from "../components/EndOfDayModule";
import {
  usePmsTheme
} from "../components/ThemeContext";
import {
  type FolioHeaderMode,
  type FolioPrintScope,
  type FolioSplitTarget
} from "../components/GuestReceiptModal";
import {
  type ArchivedRoomRequestRecord
} from "../components/PastStayOperationCardModal";
import {
  type StaffRoleAssignment
} from "../components/SettingsPermissionsPanel";
import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  DEFAULT_ROLE_PERMISSIONS,
  normalizeAccommodationType,
  isDayUseAccommodation,
  calculateStayNights,
  extractStayGuestProfileRows,
  type AuditLogEntry,
  type BookingChannel,
  type GuestProfile,
  type LostFoundItem,
  type MaintenanceTask,
  type PosCatalogItem,
  type RatePlan,
  type RolePermissionsMap,
  type RoomGuestProfile,
  type ShiftReconciliationRecord
} from "../types/pms";


// ============================================================================


import {
  type MainModule,
  type TopBarItemId,
  type SortField,
  type SortDirection,
  type PaymentStatus,
  type ResLifecycle,
  type RoomPhysicalStatus,
  type RackDisplayStatus,
  type RoomCategory,
  type RoomRequestDepartment,
  type WhatsAppTargetGroup,
  type RoomNoteEntry,
  extractWakeupTimeFromNote,
  computeWakeupTargetTimestamp,
  type RoomRequests,
  parseRoomNoteList,
  buildSyncedRoomRequests,
  TEKNIK_PENDING_ALERT_MS,
  formatPendingDuration,
  type UserRole,
  type RoomStatusLogEntry,
  type RoomChangeLogEntry,
  type DailyRateLogEntry,
  type HotelRoom,
  type FolioPostEntry,
  type FolioSplitPerson,
  type UpperFolioPaymentEntry,
  type LockedExchangeRates,
  DEFAULT_EXCHANGE_RATES,
  type PaymentCurrency,
  type CheckInPaymentEntry,
  type HotelDocumentRecord,
  type FolioInfoEntryType,
  type CompanyFolioInfo,
  type Reservation,
  normalizeCategoryId,
  resolveRoomCategoryId,
  addDaysISO,
  formatTrDate,
  generateDefaultDailyRates,
  formatNowTimestamp,
  getLocalTodayISO
} from "../App";

import {
  usePmsReservationActions
} from "./usePmsReservationActions";
import {
  usePmsFolioAndRackActions
} from "./usePmsFolioAndRackActions";

export function useDecamondoPmsController() {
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
          if (!allItems.includes("PROFILES")) cleaned.col4.push("PROFILES");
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
        "PROFILES",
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
  const [channelConfigs] = useState<ChannelConnectionConfig[]>([
    { provider: "BOOKING_COM", name: "Booking.com Extranet / Connectivity API", isActive: true, apiKey: "bk_live_99a81827376a", apiSecret: "secret_bk_***771", hotelId: "TR_IST_99182", webhookUrl: "https://pms.cloud/api/webhooks/booking", syncStatus: "SYNCED", lastSyncedAt: "Bugün 10:45", autoAcceptReservations: true, defaultChannelCommission: 18 },
    { provider: "EXPEDIA", name: "Expedia Partner Central (EPS API)", isActive: true, apiKey: "exp_live_447182930", apiSecret: "secret_exp_***882", hotelId: "EXP_881920", webhookUrl: "https://pms.cloud/api/webhooks/expedia", syncStatus: "SYNCED", lastSyncedAt: "Bugün 11:12", autoAcceptReservations: true, defaultChannelCommission: 17 },
    { provider: "AIRBNB", name: "Airbnb API (Host Connectivity)", isActive: false, apiKey: "", apiSecret: "", hotelId: "", webhookUrl: "https://pms.cloud/api/webhooks/airbnb", syncStatus: "IDLE", autoAcceptReservations: false, defaultChannelCommission: 15 },
    { provider: "HOTELRUNNER", name: "HotelRunner Channel Manager Gateway", isActive: true, apiKey: "hr_live_token_77182", apiSecret: "secret_hr_***331", hotelId: "HR_HOTEL_441", webhookUrl: "https://pms.cloud/api/webhooks/hotelrunner", syncStatus: "SYNCED", lastSyncedAt: "Bugün 09:30", autoAcceptReservations: true, defaultChannelCommission: 12 },
    { provider: "SITEMINDER", name: "SiteMinder (iGMS / YieldPlanet)", isActive: false, apiKey: "", apiSecret: "", hotelId: "", webhookUrl: "https://pms.cloud/api/webhooks/siteminder", syncStatus: "IDLE", autoAcceptReservations: false, defaultChannelCommission: 12 },
  ]);
  const [otaWebhookLogs] = useState<OtaWebhookEventLog[]>([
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

  const [showExtraModules] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: "error" | "info"; text: string } | null>(null);
  const [whatsappGroupPhone] = useState<string>("905352107659");
  const [whatsappTechPhone] = useState<string>("905352107659");
  const [autoWhatsappShare] = useState<boolean>(true); const [staffOwnerEmail, setStaffOwnerEmail] = useState<string>(""); const [staffAssignments, setStaffAssignments] = useState<StaffRoleAssignment[]>([]); const [rolesLoaded, setRolesLoaded] = useState<boolean>(false); const [waSettings, setWaSettings] = useState({ teknikGroupId: "", hkGroupId: "", resepsiyonGroupId: "", bridgeEnabled: true }); const [waQueueStats, setWaQueueStats] = useState({ pending: 0, sent: 0, failed: 0 }); const [isSavingWaSettings, setIsSavingWaSettings] = useState<boolean>(false);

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
  const [, setHotelDocuments] = useState<HotelDocumentRecord[]>([]);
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

  const baseCtx = {
    DEFAULT_TCMB_RATES,
    activeBusinessDate,
    activeModule,
    activeRateType,
    activeRolePerms,
    archivedRoomRequests,
    auditLogs,
    authBusy,
    authError,
    authReady,
    autoFetchedDateRef,
    autoWhatsappShare,
    bannerMsg,
    categories,
    channelConfigs,
    checkInCancelConfirmTarget,
    companyFolioConfirmOpen,
    companyFolioModal,
    computeActiveRatesMap,
    currentUser,
    currentUserRole,
    dailyRateLogs,
    dateFilter,
    dismissedTeknikAlertSig,
    dismissedWakeupKeys,
    dispatchWhatsAppNotification,
    dragOverFolioTarget,
    dragOverRoomNumber,
    draggedHeaderItem,
    draggedInhouseResId,
    draggingFolioItem,
    dueOutPaymentInputs,
    earlyCheckOutCollectionInput,
    earlyCheckOutTarget,
    editingSplitPerson,
    eodCompletedPopup,
    eodReports,
    eodSyncError,
    eodSyncLog,
    errorPopup,
    exchangeRates,
    exchangeRatesDocExistsRef,
    exchangeRatesSyncedTick,
    expandedGroupIds,
    fetchTcmbRatesFromApi,
    firestoreLoaded,
    folioInfoChoiceModal,
    folioViewChoiceModal,
    getCategoryBadgeCode,
    getCategoryName,
    guestHistoryOpen,
    guestHistoryQuery,
    guestProfiles,
    handleChangeActiveRateType,
    handleDropOnColumn,
    handleDropOnItem,
    handleGoogleLogin,
    handleModuleChange,
    handleRecordRateChange,
    handleRefreshTcmbRates,
    headerCols,
    historyPanelRoomNumber,
    historyStayModalRes,
    initialOperationSnapshot,
    isCancellingCheckIn,
    isClosingDay,
    isEodModalOpen,
    isFetchingRates,
    isModuleTransitioning,
    isReinstatingCheckOut,
    isRevertingRackOperation,
    isRollingBackEod,
    isRoomRequestModalOpen,
    isSavingCompanyFolio,
    isSavingRackOperation,
    isSavingWaSettings,
    isSubmittingBulkCheckOut,
    isSubmittingEarlyCheckOut,
    isSubmittingPhysicalStatus,
    isWhatsappFeedOpen,
    lastChimeWakeupSigRef,
    lastNotifiedTeknikAlertSigRef,
    lostFoundItems,
    maintenanceTasks,
    moduleProgressKey,
    newReqDept,
    newReqText,
    newReqWakeupTime,
    nextBusinessDate,
    nowMs,
    onlyDirtyRack,
    onlyLockedRack,
    onlyMultiRoom,
    onlyOverdueTeknikRack,
    otaWebhookLogs,
    pastStatusFilter,
    paymentFilter,
    persistExchangeRatesToFirestore,
    physicalStatusReasonDraft,
    physicalStatusReasonError,
    physicalStatusReasonModal,
    posCatalog,
    postAmount,
    postFolioBucket,
    postServiceNote,
    rackCloseConfirm,
    rackExtraPaymentDrafts,
    rackFilter,
    rackModalMode,
    rackModalRoomNumber,
    rackModalTargetResId,
    rackOperationDraft,
    rackPaymentDrafts,
    rackSearchQuery,
    rackSortBy,
    rackSplitPostDrafts,
    rackUpperPaymentDrafts,
    ratePlans,
    ratesMeta,
    realToday,
    receiptFolioScope,
    receiptHeaderMode,
    receiptModalRes,
    receiptSplitTarget,
    recordAuditLog,
    reinstateConfirmTarget,
    requestConfirmDialog,
    resModal,
    reservations,
    rolePermissions,
    rolesLoaded,
    roomChangeLogs,
    roomGuestsModalResId,
    roomRequestDocIdsRef,
    roomRequests,
    roomStatusLogs,
    rooms,
    savingExtraPaymentId,
    savingRackPaymentId,
    searchQuery,
    seedNext3Days,
    seedTomorrow,
    seedYesterday,
    seededUidRef,
    selectedDueOutIds,
    selectedEodReportId,
    sendCheckoutWhatsAppNotification,
    setActiveBusinessDate,
    setActiveModule,
    setActiveRateType,
    setArchivedRoomRequests,
    setAuditLogs,
    setAuthBusy,
    setAuthError,
    setAuthReady,
    setBannerMsg,
    setCategories,
    setCheckInCancelConfirmTarget,
    setCompanyFolioConfirmOpen,
    setCompanyFolioModal,
    setCurrentUser,
    setCurrentUserRole,
    setDailyRateLogs,
    setDateFilter,
    setDismissedTeknikAlertSig,
    setDismissedWakeupKeys,
    setDragOverFolioTarget,
    setDragOverRoomNumber,
    setDraggedHeaderItem,
    setDraggedInhouseResId,
    setDraggingFolioItem,
    setDueOutPaymentInputs,
    setEarlyCheckOutCollectionInput,
    setEarlyCheckOutTarget,
    setEditingSplitPerson,
    setEodCompletedPopup,
    setEodReports,
    setEodSyncError,
    setEodSyncLog,
    setErrorPopup,
    setExchangeRates,
    setExchangeRatesSyncedTick,
    setExpandedGroupIds,
    setFirestoreLoaded,
    setFolioInfoChoiceModal,
    setFolioViewChoiceModal,
    setGuestHistoryOpen,
    setGuestHistoryQuery,
    setGuestProfiles,
    setHeaderCols,
    setHistoryPanelRoomNumber,
    setHistoryStayModalRes,
    setHotelDocuments,
    setInitialOperationSnapshot,
    setIsCancellingCheckIn,
    setIsClosingDay,
    setIsEodModalOpen,
    setIsFetchingRates,
    setIsModuleTransitioning,
    setIsReinstatingCheckOut,
    setIsRevertingRackOperation,
    setIsRollingBackEod,
    setIsRoomRequestModalOpen,
    setIsSavingCompanyFolio,
    setIsSavingRackOperation,
    setIsSavingWaSettings,
    setIsSubmittingBulkCheckOut,
    setIsSubmittingEarlyCheckOut,
    setIsSubmittingPhysicalStatus,
    setIsWhatsappFeedOpen,
    setLostFoundItems,
    setMaintenanceTasks,
    setModuleProgressKey,
    setNewReqDept,
    setNewReqText,
    setNewReqWakeupTime,
    setNowMs,
    setOnlyDirtyRack,
    setOnlyLockedRack,
    setOnlyMultiRoom,
    setOnlyOverdueTeknikRack,
    setPastStatusFilter,
    setPaymentFilter,
    setPhysicalStatusReasonDraft,
    setPhysicalStatusReasonError,
    setPhysicalStatusReasonModal,
    setPosCatalog,
    setPostAmount,
    setPostFolioBucket,
    setPostServiceNote,
    setRackCloseConfirm,
    setRackExtraPaymentDrafts,
    setRackFilter,
    setRackModalMode,
    setRackModalRoomNumber,
    setRackModalTargetResId,
    setRackOperationDraft,
    setRackPaymentDrafts,
    setRackSearchQuery,
    setRackSortBy,
    setRackSplitPostDrafts,
    setRackUpperPaymentDrafts,
    setRatePlans,
    setRatesMeta,
    setReceiptFolioScope,
    setReceiptHeaderMode,
    setReceiptModalRes,
    setReceiptSplitTarget,
    setReinstateConfirmTarget,
    setRequestConfirmDialog,
    setResModal,
    setReservations,
    setRolePermissions,
    setRolesLoaded,
    setRoomChangeLogs,
    setRoomGuestsModalResId,
    setRoomRequests,
    setRoomStatusLogs,
    setRooms,
    setSavingExtraPaymentId,
    setSavingRackPaymentId,
    setSearchQuery,
    setSelectedDueOutIds,
    setSelectedEodReportId,
    setSettingsSyncedTick,
    setShiftReconciliations,
    setSortDirection,
    setSortField,
    setStaffAssignments,
    setStaffOwnerEmail,
    setTcmbRatesTable,
    setVoidModalTarget,
    setVoidReasonDraft,
    setWaQueueStats,
    setWaSettings,
    setWhatsappGroupFeed,
    settingsDocExistsRef,
    settingsRatesDateRef,
    settingsSyncedTick,
    shiftReconciliations,
    showExtraModules,
    sortDirection,
    sortField,
    staffAssignments,
    staffOwnerEmail,
    systemToday,
    tcmbRatesTable,
    updateBusinessDate,
    voidModalTarget,
    voidReasonDraft,
    waQueueStats,
    waSettings,
    whatsappGroupFeed,
    whatsappGroupPhone,
    whatsappTechPhone
  };
  const {
    appendRoomChangeDirtyStatusLog,
    appendRoomChangeToBatch,
    computeEarlyCheckOutPreview,
    handleBulkCheckOut,
    handleBulkMarkRoomsClean,
    handleCancelReservation,
    handleCheckIn,
    handleCheckOut,
    handleConfirmEarlyCheckOut,
    handleConfirmPhysicalStatusReason,
    handleDeleteGuestProfile,
    handleDeleteLostFoundItem,
    handleDeleteMaintenanceTask,
    handleDeletePosCatalogItem,
    handleDeleteRatePlan,
    handleDropInhouseRackRoomChange,
    handleExecuteEndOfDay,
    handleExtendStayOneNight,
    handleMarkNoShow,
    handleMoveReservationAndDates,
    handleMoveReservationRoomOnly,
    handlePostPosOrderToRoom,
    handlePostUnusedNightsOnly,
    handleResizeReservationDates,
    handleRollbackEndOfDay,
    handleSaveChannelConfig,
    handleSaveGuestProfile,
    handleSaveLostFoundItem,
    handleSaveMaintenanceTask,
    handleSavePosCatalogItem,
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
    inferRoomChangeReason,
    openEarlyCheckOutModal,
    openRoomPhysicalStatusModal,
    validateRoomChangeTarget
  } = usePmsReservationActions({ ...baseCtx, getResolvedReservations: () => resolvedReservations });
  const {    closeRackCardImmediately,
    deepCloneRackData,
    deleteSingleRoomNoteForRoom,
    getEffectiveCheckInRatesForRes,
    getRoomNoteListsForRoom,
    handleAddSplitPerson,
    handleConfirmCancelCheckIn,
    handleConfirmReinstateCheckOut,
    handleConfirmSaveCompanyFolio,
    handleDeleteRoomReq,
    handleDeleteSingleRoomNote,
    handleMoveFolioItemSplit,
    handleOpenCheckedOutOperationCard,
    handleOpenRackCard,
    handlePersistRoomGuests,
    handlePostRoomCharge,
    handleRemoveSplitPerson,
    handleRenameSplitPerson,
    handleRequestCloseRackCard,
    handleRevertRackOperationDraft,
    handleSaveRackCheckInPayment,
    handleSaveRackExtraPayment,
    handleSaveRackOperationDraft,
    handleSaveRackUpperSplitPayment,
    handleToggleRoomNoteSolved,
    handleVoidRoomCharge,
    isDateLockedByEod,
    openCompanyFolioModal,
    openFolioInfoChoiceModal,
    persistRoomNotesLists,
    sanitizeRoomNoteEntries,
    saveRoomNoteForRoom,
    toggleRoomNoteSolvedForRoom
  } = usePmsFolioAndRackActions({ ...baseCtx, getResolvedReservations: () => resolvedReservations, getHasRackUnsavedChanges: () => hasRackUnsavedChanges });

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

  return {
    DEFAULT_TCMB_RATES,
    activeBusinessDate,
    activeInhouseRoomNumberSet,
    activeInhouseRoomRequests,
    activeModule,
    activeRackGuest,
    activeRackRoom,
    activeRateType,
    activeRolePerms,
    appendRoomChangeDirtyStatusLog,
    appendRoomChangeToBatch,
    archivedRoomRequests,
    auditLogs,
    authBusy,
    authError,
    authReady,
    autoFetchedDateRef,
    autoWhatsappShare,
    bannerMsg,
    categories,
    channelConfigs,
    checkInCancelConfirmTarget,
    closeRackCardImmediately,
    companyFolioConfirmOpen,
    companyFolioModal,
    computeActiveRatesMap,
    computeEarlyCheckOutPreview,
    currentUser,
    currentUserEmailNorm,
    currentUserRole,
    dailyRateLogs,
    dateFilter,
    deepCloneRackData,
    deleteSingleRoomNoteForRoom,
    dismissedTeknikAlertSig,
    dismissedWakeupKeys,
    dispatchWhatsAppNotification,
    dragOverFolioTarget,
    dragOverRoomNumber,
    draggedHeaderItem,
    draggedInhouseResId,
    draggingFolioItem,
    dueOutPaymentInputs,
    dueWakeupAlerts,
    dueWakeupSig,
    earlyCheckOutCollectionInput,
    earlyCheckOutTarget,
    editingSplitPerson,
    enforcedStaffRole,
    eodCompletedPopup,
    eodReports,
    eodSyncError,
    eodSyncLog,
    errorPopup,
    exchangeRates,
    exchangeRatesDocExistsRef,
    exchangeRatesSyncedTick,
    expandedGroupIds,
    fetchTcmbRatesFromApi,
    filteredTableRows,
    financialSummary,
    firestoreLoaded,
    folioInfoChoiceModal,
    folioViewChoiceModal,
    getCategoryBadgeCode,
    getCategoryName,
    getEffectiveCheckInRatesForRes,
    getRackDisplayStatus,
    getRoomNoteListsForRoom,
    groupReservationsList,
    guestHistoryOpen,
    guestHistoryQuery,
    guestProfiles,
    handleAcknowledgeDueWakeups,
    handleAddSplitPerson,
    handleBulkCheckOut,
    handleBulkMarkRoomsClean,
    handleCancelReservation,
    handleChangeActiveRateType,
    handleCheckIn,
    handleCheckOut,
    handleConfirmCancelCheckIn,
    handleConfirmEarlyCheckOut,
    handleConfirmPhysicalStatusReason,
    handleConfirmReinstateCheckOut,
    handleConfirmSaveCompanyFolio,
    handleDeleteGuestProfile,
    handleDeleteLostFoundItem,
    handleDeleteMaintenanceTask,
    handleDeletePosCatalogItem,
    handleDeleteRatePlan,
    handleDeleteRoomReq,
    handleDeleteSingleRoomNote,
    handleDropInhouseRackRoomChange,
    handleDropOnColumn,
    handleDropOnItem,
    handleExecuteEndOfDay,
    handleExtendStayOneNight,
    handleGoogleLogin,
    handleMarkNoShow,
    handleModuleChange,
    handleMoveFolioItemSplit,
    handleMoveReservationAndDates,
    handleMoveReservationRoomOnly,
    handleOpenCheckedOutOperationCard,
    handleOpenRackCard,
    handlePersistRoomGuests,
    handlePostPosOrderToRoom,
    handlePostRoomCharge,
    handlePostUnusedNightsOnly,
    handleRecordRateChange,
    handleRefreshTcmbRates,
    handleRemoveSplitPerson,
    handleRenameSplitPerson,
    handleRequestCloseRackCard,
    handleResizeReservationDates,
    handleRevertRackOperationDraft,
    handleRollbackEndOfDay,
    handleSaveChannelConfig,
    handleSaveGuestProfile,
    handleSaveLostFoundItem,
    handleSaveMaintenanceTask,
    handleSavePosCatalogItem,
    handleSaveRackCheckInPayment,
    handleSaveRackExtraPayment,
    handleSaveRackOperationDraft,
    handleSaveRackUpperSplitPayment,
    handleSaveRatePlan,
    handleSaveReservation,
    handleSaveRolePermissions,
    handleSaveShiftReconciliation,
    handleSetRoomPhysicalStatus,
    handleSimulateWebhook,
    handleSyncChannel,
    handleToggleRoomDirty,
    handleToggleRoomLock,
    handleToggleRoomNoteSolved,
    handleUndoCheckIn,
    handleUndoCheckOut,
    handleUpdateRoomChangeReason,
    handleVoidRoomCharge,
    hasRackUnsavedChanges,
    headerCols,
    historyPanelRoomNumber,
    historyStayModalRes,
    hkActionableCount,
    inferRoomChangeReason,
    initialOperationSnapshot,
    isAuthorizedStaff,
    isCancellingCheckIn,
    isClosingDay,
    isDateLockedByEod,
    isEodModalOpen,
    isFetchingRates,
    isModuleTransitioning,
    isPrimaryAdmin,
    isReinstatingCheckOut,
    isRevertingRackOperation,
    isRollingBackEod,
    isRoomRequestModalOpen,
    isSavingCompanyFolio,
    isSavingRackOperation,
    isSavingWaSettings,
    isSubmittingBulkCheckOut,
    isSubmittingEarlyCheckOut,
    isSubmittingPhysicalStatus,
    isWhatsappFeedOpen,
    lastChimeWakeupSigRef,
    lastNotifiedTeknikAlertSigRef,
    liveRackGuest,
    liveRackRoom,
    lostFoundItems,
    maintenanceTasks,
    matchedStaffMember,
    moduleCounts,
    moduleProgressKey,
    newReqDept,
    newReqText,
    newReqWakeupTime,
    nextBusinessDate,
    nowMs,
    onlyDirtyRack,
    onlyLockedRack,
    onlyMultiRoom,
    onlyOverdueTeknikRack,
    openCompanyFolioModal,
    openEarlyCheckOutModal,
    openFolioInfoChoiceModal,
    openRequestsTotalCount,
    openRoomPhysicalStatusModal,
    otaWebhookLogs,
    overdueTeknikAlerts,
    overdueTeknikRoomsMap,
    overdueTeknikSig,
    pastStatusFilter,
    paymentFilter,
    persistExchangeRatesToFirestore,
    persistRoomNotesLists,
    physicalStatusReasonDraft,
    physicalStatusReasonError,
    physicalStatusReasonModal,
    posCatalog,
    postAmount,
    postFolioBucket,
    postServiceNote,
    rackCloseConfirm,
    rackExtraPaymentDrafts,
    rackFilter,
    rackModalMode,
    rackModalRoomNumber,
    rackModalTargetResId,
    rackOperationDraft,
    rackPaymentDrafts,
    rackSearchQuery,
    rackSortBy,
    rackSplitPostDrafts,
    rackStats,
    rackUpperPaymentDrafts,
    ratePlans,
    ratesMeta,
    realToday,
    receiptFolioScope,
    receiptHeaderMode,
    receiptModalRes,
    receiptSplitTarget,
    recordAuditLog,
    reinstateConfirmTarget,
    renderSortIcon,
    requestConfirmDialog,
    resModal,
    reservations,
    resolvedReservations,
    rolePermissions,
    rolesLoaded,
    roomChangeLogs,
    roomGuestsModalResId,
    roomRequestDocIdsRef,
    roomRequests,
    roomStatusLogs,
    rooms,
    sanitizeRoomNoteEntries,
    saveRoomNoteForRoom,
    savingExtraPaymentId,
    savingRackPaymentId,
    searchQuery,
    seedNext3Days,
    seedTomorrow,
    seedYesterday,
    seededUidRef,
    selectedDueOutIds,
    selectedEodReportId,
    sendCheckoutWhatsAppNotification,
    setActiveBusinessDate,
    setActiveModule,
    setActiveRateType,
    setArchivedRoomRequests,
    setAuditLogs,
    setAuthBusy,
    setAuthError,
    setAuthReady,
    setBannerMsg,
    setCategories,
    setCheckInCancelConfirmTarget,
    setCompanyFolioConfirmOpen,
    setCompanyFolioModal,
    setCurrentUser,
    setCurrentUserRole,
    setDailyRateLogs,
    setDateFilter,
    setDismissedTeknikAlertSig,
    setDismissedWakeupKeys,
    setDragOverFolioTarget,
    setDragOverRoomNumber,
    setDraggedHeaderItem,
    setDraggedInhouseResId,
    setDraggingFolioItem,
    setDueOutPaymentInputs,
    setEarlyCheckOutCollectionInput,
    setEarlyCheckOutTarget,
    setEditingSplitPerson,
    setEodCompletedPopup,
    setEodReports,
    setEodSyncError,
    setEodSyncLog,
    setErrorPopup,
    setExchangeRates,
    setExchangeRatesSyncedTick,
    setExpandedGroupIds,
    setFirestoreLoaded,
    setFolioInfoChoiceModal,
    setFolioViewChoiceModal,
    setGuestHistoryOpen,
    setGuestHistoryQuery,
    setGuestProfiles,
    setHeaderCols,
    setHistoryPanelRoomNumber,
    setHistoryStayModalRes,
    setHotelDocuments,
    setInitialOperationSnapshot,
    setIsCancellingCheckIn,
    setIsClosingDay,
    setIsEodModalOpen,
    setIsFetchingRates,
    setIsModuleTransitioning,
    setIsReinstatingCheckOut,
    setIsRevertingRackOperation,
    setIsRollingBackEod,
    setIsRoomRequestModalOpen,
    setIsSavingCompanyFolio,
    setIsSavingRackOperation,
    setIsSavingWaSettings,
    setIsSubmittingBulkCheckOut,
    setIsSubmittingEarlyCheckOut,
    setIsSubmittingPhysicalStatus,
    setIsWhatsappFeedOpen,
    setLostFoundItems,
    setMaintenanceTasks,
    setModuleProgressKey,
    setNewReqDept,
    setNewReqText,
    setNewReqWakeupTime,
    setNowMs,
    setOnlyDirtyRack,
    setOnlyLockedRack,
    setOnlyMultiRoom,
    setOnlyOverdueTeknikRack,
    setPastStatusFilter,
    setPaymentFilter,
    setPhysicalStatusReasonDraft,
    setPhysicalStatusReasonError,
    setPhysicalStatusReasonModal,
    setPosCatalog,
    setPostAmount,
    setPostFolioBucket,
    setPostServiceNote,
    setRackCloseConfirm,
    setRackExtraPaymentDrafts,
    setRackFilter,
    setRackModalMode,
    setRackModalRoomNumber,
    setRackModalTargetResId,
    setRackOperationDraft,
    setRackPaymentDrafts,
    setRackSearchQuery,
    setRackSortBy,
    setRackSplitPostDrafts,
    setRackUpperPaymentDrafts,
    setRatePlans,
    setRatesMeta,
    setReceiptFolioScope,
    setReceiptHeaderMode,
    setReceiptModalRes,
    setReceiptSplitTarget,
    setReinstateConfirmTarget,
    setRequestConfirmDialog,
    setResModal,
    setReservations,
    setRolePermissions,
    setRolesLoaded,
    setRoomChangeLogs,
    setRoomGuestsModalResId,
    setRoomRequests,
    setRoomStatusLogs,
    setRooms,
    setSavingExtraPaymentId,
    setSavingRackPaymentId,
    setSearchQuery,
    setSelectedDueOutIds,
    setSelectedEodReportId,
    setSettingsSyncedTick,
    setShiftReconciliations,
    setSortDirection,
    setSortField,
    setStaffAssignments,
    setStaffOwnerEmail,
    setTcmbRatesTable,
    setVoidModalTarget,
    setVoidReasonDraft,
    setWaQueueStats,
    setWaSettings,
    setWhatsappGroupFeed,
    settingsDocExistsRef,
    settingsRatesDateRef,
    settingsSyncedTick,
    shiftReconciliations,
    showExtraModules,
    sortDirection,
    sortField,
    staffAssignments,
    staffOwnerEmail,
    systemToday,
    tcmbRatesTable,
    toggleRoomNoteSolvedForRoom,
    toggleSort,
    updateBusinessDate,
    validateRoomChangeTarget,
    voidModalTarget,
    voidReasonDraft,
    waQueueStats,
    waSettings,
    whatsappGroupFeed,
    whatsappGroupPhone,
    whatsappTechPhone
  };
}

export type PmsControllerCtx = ReturnType<typeof useDecamondoPmsController>;
