import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import type { ProfileRecord } from "./ProfilesModule";
import React, { useState, useMemo } from "react";
import {
  CalendarPlus,
  X,
  Ban,
  Lock,
  ShieldCheck,
  CheckCircle2,
  Wrench,
  StickyNote,
  FileText,
  Eye,
  Printer,
} from "lucide-react";
import {
  GuestProfile,
  BookingChannel,
  RatePlan,
  AccommodationType,
  ACCOMMODATION_TYPE_OPTIONS,
  normalizeAccommodationType,
  getAccommodationTypeLabel,
  isDayUseAccommodation,
  isComplementaryAccommodation,
  isAgencyDiscountedAccommodation,
  extractDailyRateDateISO,
  getDailyRateEntryOrderLabel,
  calculateStayNights,
  formatStayNightsLabel,
} from "../types/pms";
import { ExchangeRatesMap } from "../components/DashboardModule";
import {
  Reservation,
  HotelRoom,
  RoomCategory,
  PaymentStatus,  DailyRateLogEntry,
  RoomPhysicalStatus,
  UserRole,
  addDaysISO,  normalizeCategoryId,
  resolveRoomCategoryId,
  formatTrDate,
  formatForeignCurrencyValue,
} from "../App";

const escapeHtml = (str: string) => {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

export interface ReservationCardModalProps {
  isOpen: boolean;
  mode: "CREATE" | "EDIT";
  initialData: Reservation | null;
  categories: RoomCategory[];
  rooms: HotelRoom[];
  reservations: Reservation[];
  currentUserRole: UserRole;
  dailyRateLogs: DailyRateLogEntry[];
  onRecordRateChange: (catId: string, oldRate: number, newRate: number, reason: string) => void;
  onUpdateCategories: (categories: RoomCategory[]) => void;
  defaultCheckInDate: string;
  exchangeRates: ExchangeRatesMap;
  activeRateType: "FOREX_BUYING" | "FOREX_SELLING";
  ratesBulletinDate: string;
  onClose: () => void;
  onSave: (savedRow: Reservation, isNew: boolean, roomChangeReason?: string) => void;
  onCancel?: (res: Reservation, reason: string) => Promise<void>;
  onRequestRoomPhysicalStatus?: (roomNumber: string, status: RoomPhysicalStatus, source: string) => void;
  guestProfiles?: GuestProfile[];
  ratePlans?: RatePlan[];
  canUnlockRooms?: boolean;
}

export function ReservationCardModal({
  isOpen,
  mode,
  initialData,
  categories,
  rooms,
  reservations,
  currentUserRole,
  dailyRateLogs: _dailyRateLogs,
  onRecordRateChange: _onRecordRateChange,
  onUpdateCategories: _onUpdateCategories,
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
    initialData?.categoryId || categories[0]?.id || "CAT-1"
  );
  const initialCatObj =
    categories.find((c) => c.id === initialResolvedCatId) || categories[0] || { id: "CAT-1", name: "Standard", defaultRate: 4000 };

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

  // PROFILES (Firestore) entegrasyonu
  const [pmsProfiles, setPmsProfiles] = useState<ProfileRecord[]>([]);
  const [profileSearch, setProfileSearch] = useState("");
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);

  React.useEffect(() => {
    const unsub = onSnapshot(collection(db, "pms_profiles"), (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as ProfileRecord), id: d.id }));
      setPmsProfiles(list);
    });
    return () => unsub();
  }, []);

  const filteredPmsProfiles = pmsProfiles.filter((p) => {
    if (!profileSearch.trim()) return true;
    const q = profileSearch.toLowerCase();
    return (
      (p.profileCode || "").toLowerCase().includes(q) ||
      (p.isim || "").toLowerCase().includes(q) ||
      (p.soyIsim || "").toLowerCase().includes(q) ||
      (p.acenta || "").toLowerCase().includes(q) ||
      (p.gsmNo || "").toLowerCase().includes(q) ||
      (p.tcKimlikNo || "").toLowerCase().includes(q) ||
      (p.vergiKimlikNo || "").toLowerCase().includes(q)
    );
  });

  const handleSelectPmsProfile = (p: ProfileRecord) => {
    if (p.isim) setFirstName(p.isim);
    if (p.soyIsim) setLastName(p.soyIsim);
    if (p.gsmNo) setPhone(p.gsmNo);
    if (p.email) setEmail(p.email);
    if (p.acenta) setCompanyName(p.acenta);
    if (p.vergiKimlikNo) setCompanyTaxNo(p.vergiKimlikNo);
    const label = [p.profileCode, [p.isim, p.soyIsim].filter(Boolean).join(" "), p.acenta]
      .filter(Boolean)
      .join(" - ");
    setProfileSearch(label);
    setShowProfileDropdown(false);
  };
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
    const safeFirstName = escapeHtml(firstName);
    const safeLastName = escapeHtml(lastName);
    const safePhone = escapeHtml(phone || "-");
    const safeEmail = escapeHtml(email || "-");
    const safeResCode = escapeHtml(initialData?.resCode || "YENİ-REZ");
    const safeRoomNo = escapeHtml(roomNumber || "Atanmadı");
    const safeCatName = escapeHtml(catName);

    return `
      <!DOCTYPE html>
      <html lang="tr">
      <head>
        <meta charset="UTF-8">
        <title>Registration Card - ${safeFirstName} ${safeLastName}</title>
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
              <div class="value">${safeFirstName} ${safeLastName}</div>
            </div>
            <div class="field">
              <span class="label">Telefon (Phone)</span>
              <div class="value">${safePhone}</div>
            </div>
            <div class="field">
              <span class="label">E-Posta (Email)</span>
              <div class="value">${safeEmail}</div>
            </div>
            <div class="field">
              <span class="label">Rezervasyon Kodu (PNR)</span>
              <div class="value">${safeResCode}</div>
            </div>
          </div>

          <div class="section-title">Konaklama Detayları (Stay Details)</div>
          <div class="grid">
            <div class="field">
              <span class="label">Oda Numarası (Room No)</span>
              <div class="value">Oda ${safeRoomNo}</div>
            </div>
            <div class="field">
              <span class="label">Oda Tipi / Konaklama Tipi</span>
              <div class="value">${safeCatName} · ${escapeHtml(accTypeLabel)}</div>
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
              <div class="value">${escapeHtml(staysLabel)}</div>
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
    const combined = [...baseDates, ...extraKeys];
    return combined.sort((a, b) => {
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
    .filter((c: { isPayment?: boolean; voided?: boolean; amount?: number }) => !c.isPayment && !c.voided && (c.amount || 0) > 0)
    .reduce((sum: number, item: { amount?: number }) => sum + (item.amount || 0), 0);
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
    const cat = categories.find((c) => c.id === effectiveCatId) || categories[0] || { defaultRate: 4000 };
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
    const cat = categories.find((c) => c.id === selectedCategoryId) || categories[0] || { defaultRate: 4000 };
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
        {/* PROFILES (Firestore) Hizli Profil Secici */}
        <div className="relative bg-emerald-950/30 border border-emerald-500/30 rounded-lg p-2.5">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold text-emerald-300 uppercase tracking-wide">
              PROFILES Kayıtlı Profilden Doldur ({pmsProfiles.length} Kayıt)
            </label>
            {profileSearch && (
              <button
                type="button"
                onClick={() => {
                  setProfileSearch("");
                  setShowProfileDropdown(false);
                }}
                className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
              >
                Temizle
              </button>
            )}
          </div>
          <input
            type="text"
            value={profileSearch}
            onFocus={() => setShowProfileDropdown(true)}
            onChange={(e) => {
              setProfileSearch(e.target.value);
              setShowProfileDropdown(true);
            }}
            placeholder="Profil kodu (PRF-1001), isim, acenta, GSM veya VKN ile ara..."
            className="w-full px-2.5 py-1.5 text-xs bg-slate-900 border border-slate-700 rounded text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
          />
          {showProfileDropdown && (
            <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-slate-900 border border-emerald-500/40 rounded-lg shadow-2xl z-50 divide-y divide-slate-800">
              {filteredPmsProfiles.length === 0 ? (
                <div className="p-2.5 text-slate-400 text-center">Eşleşen profil bulunamadı.</div>
              ) : (
                filteredPmsProfiles.slice(0, 15).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPmsProfile(p)}
                    className="w-full text-left px-3 py-2 hover:bg-emerald-600/20 flex items-center justify-between gap-2 cursor-pointer transition"
                  >
                    <div>
                      <span className="font-mono font-bold text-emerald-400 mr-2">{p.profileCode}</span>
                      <span className="font-semibold text-white">
                        {[p.isim, p.soyIsim].filter(Boolean).join(" ") || p.acenta || "İsimsiz"}
                      </span>
                      {p.acenta && (p.isim || p.soyIsim) && (
                        <span className="text-slate-400 ml-1">({p.acenta})</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 whitespace-nowrap">
                      {p.gsmNo || p.vergiKimlikNo || p.email || ""}
                    </div>
                  </button>
                ))
              )}
              <button
                type="button"
                onClick={() => setShowProfileDropdown(false)}
                className="w-full py-1 text-[10px] text-center text-slate-400 hover:text-white bg-slate-950 cursor-pointer"
              >
                Listeyi Kapat
              </button>
            </div>
          )}
        </div>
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
                    <span className="font-semibold text-slate-600 truncate">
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
                      categories.find((c) => c.id === selectedCategoryId) || categories[0] || { defaultRate: 4000 };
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
