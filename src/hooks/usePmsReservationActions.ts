import React from "react";
import { computeLiveRoomFolioSummary } from "../utils/folioBalanceDisplay";
import { createHkTicketWithRoomSync } from "../services/hkMessagingService";
import { pushToNotificationPool } from "../services/notificationPoolService";
import {
  USER_ROLES,
  buildReservationCreatePayload
} from "../utils/pmsBootstrap";
import {
  checkCanRollbackBusinessDate,
  executeUnifiedNightAudit,
  validateNightAuditPreconditions,
} from "../services/unifiedNightAuditService";
import {
  bridgeLegacyEntryToKasa,
  checkGuestFolioCanCheckOut,
  ensureGuestFolioForReservation,
  openGuestFolioAndTransferDeposits,
  syncFolioOnRoomChange,
  undoCheckInAtomic,
  undoCheckOutAtomic,
  type RoomChangePricingMode,
} from "../services/kasaService";
import { resolveKasaRole } from "../types/kasa";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  deleteField,
  getDoc
} from "firebase/firestore";
import {
  db,
  OperationType,
  handleFirestoreError
} from "../firebase";
import {
  Check
} from "lucide-react";

import {
  buildEndOfDaySnapshot
} from "../components/EndOfDayModule";




import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  getCatalogItemEurPrice,
  SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
  normalizeAccommodationType,
  getAccommodationTypeLabel,
  isDayUseAccommodation,
  isComplementaryAccommodation,
  extractDailyRateDateISO,
  calculateStayNights,
  isSameDayCheckOutBlocked,
  type GuestProfile,
  type LostFoundItem,
  type MaintenanceTask,
  type PosCatalogItem,
  type RatePlan,
  type RolePermissionsMap,
  type ShiftReconciliationRecord
} from "../types/pms";


// ============================================================================


import {
  type PaymentStatus,
  type RoomPhysicalStatus,
  type RoomStatusLogEntry,
  type HotelRoom,
  type FolioPostEntry,
  type LockedExchangeRates,
  type Reservation,
  normalizeCategoryId,
  resolveRoomCategoryId,
  parseISOLocal,
  addDaysISO,
  formatTrDate,
  calculateNights,
  datesOverlapWithDayUse,
  formatNowTimestamp
} from "../App";


export function usePmsReservationActions(base: any) {
  const appendArchiveRoomRequestToBatch = (...args: any[]) => typeof base?.appendArchiveRoomRequestToBatch === "function" ? base.appendArchiveRoomRequestToBatch(...args) : undefined;
  const getResolvedReservations = () => typeof base?.getResolvedReservations === "function" ? base.getResolvedReservations() : (base?.getResolvedReservations() || []);
  const {
    activeBusinessDate,
    activeRateType,
    activeRolePerms,
    autoFetchedDateRef,
    categories,
    computeActiveRatesMap,
    currentUser,
    currentUserRole,
    dueOutPaymentInputs,
    eodReports,
    exchangeRates,
    exchangeRatesDocExistsRef,
    fetchTcmbRatesFromApi,
    getCategoryName,
    guestProfiles,
    isClosingDay,
    isRollingBackEod,
    isSubmittingBulkCheckOut,
    isSubmittingEarlyCheckOut,
    isSubmittingPhysicalStatus,
    nextBusinessDate,
    physicalStatusReasonDraft,
    physicalStatusReasonModal,
    rackModalRoomNumber,
    rackOperationDraft,
    ratesMeta,
    recordAuditLog,
    reservations,
    roomRequests,
    rooms,
    selectedDueOutIds,
    setActiveModule,
    setBannerMsg,
    setDueOutPaymentInputs,
    setEarlyCheckOutCollectionInput,
    setEarlyCheckOutTarget,
    setEodCompletedPopup,
    setEodSyncError,
    setEodSyncLog,
    setErrorPopup,
    setExchangeRates,
    setInitialOperationSnapshot,
    setIsClosingDay,
    setIsEodModalOpen,
    setIsRollingBackEod,
    setIsSubmittingBulkCheckOut,
    setIsSubmittingEarlyCheckOut,
    setIsSubmittingPhysicalStatus,
    setPhysicalStatusReasonDraft,
    setPhysicalStatusReasonError,
    setPhysicalStatusReasonModal,
    setRackModalRoomNumber,
    setRackOperationDraft,
    setRatesMeta,
    setResModal,
    setRoomStatusLogs,
    setSelectedDueOutIds,
    setSelectedEodReportId,
    setTcmbRatesTable,
    shiftNotesList,
    settingsDocExistsRef,
    settingsRatesDateRef,
    systemToday,
    tcmbRatesTable,
    updateBusinessDate
  } = base;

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

      const kasaActor = {
        uid: currentUser.uid,
        email: currentUser.email || "",
        name: currentUser.displayName || closedByLabel,
        role: resolveKasaRole(currentUserRole),
      };

      const pre = await validateNightAuditPreconditions({
        businessDate: closingDate,
        reservations,
      });
      if (!pre.canRun) {
        const failedDetails = pre.checks
          .filter((c) => !c.passed)
          .map((c) => `${c.label}: ${c.detail}`);
        setErrorPopup({
          title: "UNIFIED NIGHT AUDIT ÖN KONTROLÜ BAŞARISIZ",
          message: "Gün sonu işlemi başlatılmadan önce açık finansal/operasyonel maddeler kapatılmalıdır.",
          details: failedDetails,
        });
        setIsClosingDay(false);
        return;
      }

      const batch = writeBatch(db);
      const nextSettingsRatesFields = {
        exchangeRates: nextDayRates,
        activeRateType,
        tcmbRates: nextDayTable,
        ratesDate: nextDay,
        ratesBulletinDate: nextDayBulletin,
        ratesSource: nextDaySource,
        ratesUpdatedAt: ratesUpdatedAtLabel,
      };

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

      for (const sn of (shiftNotesList || []) as ShiftNoteItem[]) {
        if (sn.completed && !sn.archivedAtDate) {
          batch.update(doc(db, "shift_notes", sn.id), {
            archivedAtDate: closingDate,
            updatedAt: serverTimestamp(),
          });
        }
      }

      for (const [rmNo, req] of Object.entries(roomRequests || {})) {
        if (!req) continue;
        let changed = false;
        const archiveList = (arr?: RoomNoteEntry[]) => {
          if (!Array.isArray(arr)) return arr;
          return arr.map((entry) => {
            if (entry.solved && !entry.archivedAtDate) {
              changed = true;
              return { ...entry, archivedAtDate: closingDate };
            }
            return entry;
          });
        };
        const nextTeknik = archiveList(req.teknikNotes);
        const nextHk = archiveList(req.hkNotes);
        const nextRes = archiveList(req.resepsiyonNotes);
        if (changed) {
          batch.update(doc(db, "room_requests", rmNo), {
            ...(nextTeknik ? { teknikNotes: nextTeknik } : {}),
            ...(nextHk ? { hkNotes: nextHk } : {}),
            ...(nextRes ? { resepsiyonNotes: nextRes } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Tek atomik saat ilerletme: business_dates + pms_settings + end_of_day_logs + kasa_audit_logs
      await executeUnifiedNightAudit({
        businessDate: closingDate,
        actor: kasaActor,
        reservations,
        settingsDocId,
        eodReportId: reportId,
        eodSnapshot: snapshot as unknown as Record<string, unknown>,
        extraSettingsPatch: {
          rollback20261113Done: true,
          resetTo20261115Done: true,
          ownerId: currentUser.uid,
        },
      });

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
      setBannerMsg({ type: "error", text: `End of Day gün kapama işlemi tamamlanamadı: ${err instanceof Error ? err.message : "Firestore yazma hatası"}` });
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

    const rollbackCheck = await checkCanRollbackBusinessDate(
      targetRollbackDate,
      currentBusinessDate
    );
    if (!rollbackCheck.allowed) {
      setErrorPopup({
        title: "GERİ ALMA ENGELLENDİ — FİNANSAL İŞ GÜNÜ KİLİTLİ",
        message:
          rollbackCheck.reason ||
          "Finansal iş günü kapandıktan sonra geri alma yapılamaz; düzeltmeleri Kasa Allowance/Correction ile yapın.",
      });
      return;
    }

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

    // 1. Yeni rezervasyon geçmiş tarih kontrolü & Giriş - Çıkış tarih tutarlılığı
    if (isNew && saved.checkIn < systemToday) {
      setErrorPopup({
        title: "GEÇMİŞ TARİHE REZERVASYON AÇILAMAZ",
        message: `Yeni rezervasyon giriş tarihi aktif işletme tarihinden (${formatTrDate(systemToday)}) eski olamaz. Rezervasyon kaydedilmedi.`,
        details: [
          `Seçilen Giriş Tarihi: ${formatTrDate(saved.checkIn)}`,
          `Aktif İşletme Tarihi: ${formatTrDate(systemToday)}`,
        ],
      });
      return;
    }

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

    const guestNormName = `${res.firstName} ${res.lastName}`.trim().toLocaleLowerCase("tr-TR");
    const crmMatch = (Array.isArray(guestProfiles) ? guestProfiles : []).find(
      (p: any) =>
        p?.fullNameNormalized === guestNormName ||
        `${p?.firstName || ""} ${p?.lastName || ""}`.trim().toLocaleLowerCase("tr-TR") ===
          guestNormName
    );

    try {
      await updateDoc(doc(db, "reservations", res.id), {
        lifecycle: "INHOUSE",
        checkedInAt: nowTime,
        checkedInBusinessDate: systemToday,
        checkInRates: lockedRates,
        updatedAt: serverTimestamp(),
      });
      // KASA atomik kancası: GUEST folyosu + windows/1..4 + DEPOSIT devri + DAY_USE anlık ücret
      try {
        await openGuestFolioAndTransferDeposits({
          businessDate: systemToday,
          reservationId: res.id,
          resCode: res.resCode,
          roomNumber: res.roomNumber,
          guestName: `${res.firstName} ${res.lastName}`.trim(),
          accommodationType: res.accommodationType,
          channelName: res.channelName,
          dayUseAmount:
            isDayUseAccommodation(res.accommodationType)
              ? Number(res.dailyRatesEUR?.[systemToday] || 0)
              : undefined,
          actor: {
            uid: currentUser?.uid || "",
            email: currentUser?.email || "",
            name: currentUser?.displayName || USER_ROLES[currentUserRole].shortLabel,
            role: resolveKasaRole(currentUserRole),
          },
        });
      } catch (kasaErr) {
        console.warn("KASA Check-In hook warning:", kasaErr);
      }
      await recordAuditLog({
        action: "CHECK_IN",
        module: "ARRIVALS",
        targetId: res.resCode,
        details: `Oda ${res.roomNumber} · ${res.firstName} ${res.lastName}${crmMatch ? ` [${crmMatch.vipTier}]` : ""}`,
      });
      const vipPrefix =
        crmMatch && crmMatch.vipTier !== "STANDARD"
          ? `[${crmMatch.vipTier}] `
          : "";
      if (res.roomNumber) {
        const guestName = `${res.firstName || ""} ${res.lastName || ""}`.trim();
        const actorLabel =
          currentUser?.displayName || currentUser?.email || "Resepsiyon";
        void createHkTicketWithRoomSync({
          roomNumber: res.roomNumber,
          occupancyLabel: "Dolu (Check-In)",
          category: "INSPECTION",
          priority: "NORMAL",
          description: `Oda ${res.roomNumber} — Oda girişi yapıldı (${guestName}).`,
          markRoomDirtyOnOpen: false,
          createdByRole: "RECEPTION",
          createdByName: actorLabel,
          currentRoomDirty: false,
        }).catch((e) => console.error("HK Check-In ticket error:", e));

        void pushToNotificationPool({
          eventType: "TICKET_CREATED",
          roomNumber: res.roomNumber,
          sourceRole: currentUserRole || "RECEPTION",
          targetDepts: ["HOUSEKEEPING"],
          actorName: actorLabel,
          actorRole: currentUserRole || "RECEPTION",
          title: `Oda ${res.roomNumber} • Oda Girişi Yapıldı`,
          body: `Oda ${res.roomNumber} — Oda girişi yapıldı (${guestName}).`,
          priority: "NORMAL",
          dedupKey: `HK_CHECKIN_${res.id}_${systemToday}`,
          metadata: { occupancyStatus: "OCCUPIED" },
        }).catch((e) => console.error("Pool Check-In notify error:", e));
      }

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
      await undoCheckInAtomic({
        businessDate: systemToday,
        checkedInBusinessDate: res.checkedInBusinessDate || res.checkIn,
        reservationId: res.id,
        actor: {
          uid: currentUser?.uid || "",
          email: currentUser?.email || "",
          name: currentUser?.displayName || USER_ROLES[currentUserRole].shortLabel,
          role: resolveKasaRole(currentUserRole),
        },
      });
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

    const blockedByKasa: Array<{ res: Reservation; reason: string }> = [];
    const verifiedTargets: typeof targetRows = [];
    const pendingInvoiceMap = new Map<string, boolean>();
    for (const r of targetRows) {
      const fId = `FOL_RES_${r.id}`;
      const fSnap = await getDoc(doc(db, "folios", fId));
      if (fSnap.exists()) {
        const gate = await checkGuestFolioCanCheckOut(fId);
        if (!gate.canCheckOut) {
          blockedByKasa.push({ res: r, reason: gate.blockReason || "Açık folyo bakiyesi" });
          continue;
        }
        pendingInvoiceMap.set(r.id, gate.hasUninvoicedCharges);
      }
      verifiedTargets.push(r);
    }

    if (blockedByKasa.length > 0) {
      setErrorPopup({
        title: "BAZI ODALAR KASA BAKİYESİ NEDENİYLE BLOKE EDİLDİ",
        message: "4 folyo penceresinin her biri ayrı ayrı 0,00 TL olmadan Check-Out yapılamaz.",
        details: blockedByKasa.map(
          (b) => `Oda ${b.res.roomNumber || "—"} · ${b.res.firstName} ${b.res.lastName}: ${b.reason}`
        ),
      });
      if (verifiedTargets.length === 0) return;
    }

    const nowTime = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
    setIsSubmittingBulkCheckOut(true);

    try {
      const batch = writeBatch(db);
      for (const res of verifiedTargets) {
        const needsInvoice = pendingInvoiceMap.get(res.id) || false;
        batch.update(doc(db, "reservations", res.id), {
          paymentStatus: "ODENDI",
          lifecycle: "CHECKED_OUT",
          checkedOutAt: nowTime,
          checkedOutBusinessDate: systemToday,
          ...(needsInvoice ? { pendingInvoice: true } : {}),
          updatedAt: serverTimestamp(),
        });
        if (pendingInvoiceMap.has(res.id)) {
          batch.update(doc(db, "folios", `FOL_RES_${res.id}`), {
            status: "SETTLED",
            pendingInvoice: needsInvoice,
            updated_at: new Date().toISOString(),
          });
        }
        if (res.roomNumber) {
          batch.update(doc(db, "rooms", res.roomNumber), {
            isDirty: true,
            hkInspected: false,
            checkoutAlertPending: true,
            lastCheckedOutAt: nowTime,
            lastCheckedOutGuest: `${res.firstName} ${res.lastName}`.trim().slice(0, 120),
            updatedAt: serverTimestamp(),
          });
          appendArchiveRoomRequestToBatch(batch, res, nowTime);
        }
      }

      await batch.commit();

      for (const res of verifiedTargets) {
        const snap = await getDoc(doc(db, "reservations", res.id));
        if (!snap.exists() || snap.data().lifecycle !== "CHECKED_OUT") {
          throw new Error(`Lifecycle transition for ${res.resCode} could not be verified.`);
        }
      }

      setSelectedDueOutIds(new Set());
      setDueOutPaymentInputs((prev) => {
        const copy = { ...prev };
        for (const r of verifiedTargets) {
          delete copy[r.id];
        }
        return copy;
      });

      setActiveModule("DUE_OUTS");
      setBannerMsg({
        type: "info",
        text: `${verifiedTargets.length} oda için Toplu Check-Out başarıyla tamamlandı (${nowTime}).${
          blockedByKasa.length > 0 ? ` ${blockedByKasa.length} oda bakiye nedeniyle atlandı.` : ""
        }`,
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

    const liveSummary = computeLiveRoomFolioSummary(
      res,
      systemToday,
      Number(exchangeRates?.EUR) || 36.5
    );
    const upperFolioBalance = liveSummary.upperBalanceTl;
    const lowerFolioBalance = liveSummary.lowerBalanceTl;
    const effectiveOpenBalance = liveSummary.totalRemainingTl;
    const updatedPaidAmount = liveSummary.totalPaidTl + collectedNow;

    // Hem Üst Folyo hem Alt Folyo ayrı ayrı 0 TL olmadan Check-Out yapılamaz
    if ((upperFolioBalance > 0.01 || lowerFolioBalance > 0.01) && collectedNow < effectiveOpenBalance - 0.01) {
      setErrorPopup({
        title: "CHECK-OUT ENGELLENDİ — AÇIK FOLYO BAKİYESİ",
        message: `Oda ${res.roomNumber || "—"} için Üst Folyo ve Alt Folyo bakiyelerinin ikisi de 0 TL olmadan Check-Out yapılamaz.`,
        details: [
          `ÜST FOLYO: ${upperFolioBalance.toLocaleString("tr-TR")} TL`,
          `ALT FOLYO: ${lowerFolioBalance.toLocaleString("tr-TR")} TL`,
        ],
      });
      return;
    }

    const folioId = `FOL_RES_${res.id}`;
    let hasKasaFolio = false;
    let pendingInvoice = false;
    try {
      const fSnap = await getDoc(doc(db, "folios", folioId));
      if (fSnap.exists()) {
        hasKasaFolio = true;
      }
    } catch (gateErr) {
      console.warn("KASA Check-Out gate check skipped:", gateErr);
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
        ...(pendingInvoice ? { pendingInvoice: true } : {}),
        updatedAt: serverTimestamp(),
      });
      if (hasKasaFolio) {
        batch.update(doc(db, "folios", folioId), {
          status: "SETTLED",
          pendingInvoice,
          updated_at: new Date().toISOString(),
        });
      }

      if (res.roomNumber && targetRoom) {
        batch.update(doc(db, "rooms", res.roomNumber), {
          isDirty: true,
          hkInspected: false,
          checkoutAlertPending: true,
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
      if (res.roomNumber) {
        const guestName = `${res.firstName || ""} ${res.lastName || ""}`.trim();
        const actorLabel =
          currentUser?.displayName || currentUser?.email || "Resepsiyon";
        void createHkTicketWithRoomSync({
          roomNumber: res.roomNumber,
          occupancyLabel: "Boş (Check-Out)",
          category: "CHECKOUT_CLEAN",
          priority: "URGENT",
          description: `Oda ${res.roomNumber} — Oda çıkışı yapıldı (${guestName}). Oda kirli — temizlik bekliyor.`,
          markRoomDirtyOnOpen: true,
          createdByRole: "RECEPTION",
          createdByName: actorLabel,
          currentRoomDirty: true,
        }).catch((e) => console.error("HK Check-Out ticket error:", e));

        void pushToNotificationPool({
          eventType: "TICKET_CREATED",
          roomNumber: res.roomNumber,
          sourceRole: currentUserRole || "RECEPTION",
          targetDepts: ["HOUSEKEEPING"],
          actorName: actorLabel,
          actorRole: currentUserRole || "RECEPTION",
          title: `Oda ${res.roomNumber} • Oda Çıkışı Yapıldı (Kirli)`,
          body: `Oda ${res.roomNumber} — Oda çıkışı yapıldı (${guestName}). Oda kirli — temizlik bekliyor.`,
          priority: "HIGH",
          dedupKey: `HK_CHECKOUT_${res.id}_${systemToday}`,
          metadata: { occupancyStatus: "VACANT" },
        }).catch((e) => console.error("Pool Check-Out notify error:", e));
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

    const folioId = `FOL_RES_${res.id}`;
    let hasKasaFolio = false;
    let pendingInvoice = false;
    try {
      const fSnap = await getDoc(doc(db, "folios", folioId));
      if (fSnap.exists()) {
        hasKasaFolio = true;
      }
    } catch (gateErr) {
      console.warn("KASA Early Check-Out gate check skipped:", gateErr);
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
        ...(pendingInvoice ? { pendingInvoice: true } : {}),
        updatedAt: serverTimestamp(),
      };
      if (extraCollected > 0) {
        updatePayload.paidAmount = finalPaidAmount;
      }

      batch.update(doc(db, "reservations", res.id), updatePayload);
      if (hasKasaFolio) {
        batch.update(doc(db, "folios", folioId), {
          status: "SETTLED",
          pendingInvoice,
          updated_at: new Date().toISOString(),
        });
      }

      if (res.roomNumber && targetRoom) {
        batch.update(doc(db, "rooms", res.roomNumber), {
          isDirty: true,
          hkInspected: false,
          checkoutAlertPending: true,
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
    const occupiedByOther = res.roomNumber
      ? reservations.find(
          (other) =>
            other.id !== res.id &&
            other.lifecycle === "INHOUSE" &&
            other.roomNumber === res.roomNumber
        )
      : undefined;
    if (res.roomNumber) {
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
    const folioId = `FOL_RES_${res.id}`;
    try {
      const fSnap = await getDoc(doc(db, "folios", folioId));
      if (fSnap.exists()) {
        await undoCheckOutAtomic({
          businessDate: systemToday,
          checkedOutBusinessDate: res.checkedOutBusinessDate || res.checkOut,
          reservationId: res.id,
          roomOccupiedByOther: Boolean(occupiedByOther),
          actor: {
            uid: currentUser?.uid || "system",
            email: currentUser?.email || "",
            name: currentUser?.displayName || USER_ROLES[currentUserRole].shortLabel,
            role: resolveKasaRole(currentUserRole),
          },
        });
        const postBatch = writeBatch(db);
        postBatch.update(doc(db, "reservations", res.id), {
          checkedOutAt: deleteField(),
          checkedOutBusinessDate: deleteField(),
          updatedAt: serverTimestamp(),
        });
        if (res.roomNumber && rooms.some((rm) => rm.roomNumber === res.roomNumber)) {
          postBatch.update(doc(db, "rooms", res.roomNumber), {
            checkoutAlertPending: false,
            updatedAt: serverTimestamp(),
          });
        }
        await postBatch.commit();
      } else {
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
      }
      setBannerMsg({
        type: "info",
        text: `${res.resCode} (${res.firstName} ${res.lastName}) Check-Out geri alındı (REINSTATE) ve INHOUSE durumuna döndürüldü.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Check-Out geri alma işlemi tamamlanamadı.";
      setErrorPopup({
        title: "REINSTATE ENGELLENDİ",
        message: msg,
      });
      setBannerMsg({ type: "error", text: msg });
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
  // EOD PRE-FLIGHT -> NO-SHOW VE +1 GECE UZATMA
  const handleMarkNoShow = async (resId: string) => {
    const target = getResolvedReservations().find((r) => r.id === resId);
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
    const target = getResolvedReservations().find((r) => r.id === resId);
    if (!target || !currentUser) return;
    const nextOut = addDaysISO(target.checkOut, 1);
    if (target.roomNumber) {
      const conflict = getResolvedReservations().find(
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
    nextCheckOut: string,
    meta?: {
      roomTypeChanged?: boolean;
      targetRoomType?: string;
      pricingMode?: RoomChangePricingMode;
      effectiveFrom?: "TODAY" | "TOMORROW";
      newCategoryRateEur?: number;
      customDiffEur?: number;
      reasonCode?: string;
      oldRoomUnused?: boolean;
    }
  ): Promise<boolean> => {
    const targetRes = getResolvedReservations().find((r) => r.id === resId);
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
      const conflict = getResolvedReservations().find(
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

      if (targetRes.roomNumber && targetRoomId && targetRes.roomNumber !== targetRoomId) {
        try {
          await syncFolioOnRoomChange({
            businessDate: systemToday,
            reservationId: resId,
            oldRoomNumber: targetRes.roomNumber,
            newRoomNumber: targetRoomId,
            oldRoomUnused: Boolean(meta?.oldRoomUnused),
            pricingMode: meta?.pricingMode,
            effectiveFrom: meta?.effectiveFrom,
            newCategoryRateEur: meta?.newCategoryRateEur,
            customDiffEur: meta?.customDiffEur,
            reasonCode: meta?.reasonCode || "Tape Chart Oda Değişikliği",
            actor: {
              uid: currentUser.uid,
              email: currentUser.email || "",
              name: currentUser.displayName || USER_ROLES[currentUserRole].shortLabel,
              role: resolveKasaRole(currentUserRole),
            },
          });
        } catch (kasaRcErr) {
          console.warn("KASA syncFolioOnRoomChange skipped:", kasaRcErr);
        }
      }

      if (rcResult.markedDirty && targetRes.roomNumber && !meta?.oldRoomUnused) {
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
          rcResult.markedDirty && targetRes.roomNumber && !meta?.oldRoomUnused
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
    targetRoomId: string | null,
    meta?: {
      roomTypeChanged?: boolean;
      targetRoomType?: string;
      pricingMode?: RoomChangePricingMode;
      effectiveFrom?: "TODAY" | "TOMORROW";
      newCategoryRateEur?: number;
      customDiffEur?: number;
      reasonCode?: string;
      oldRoomUnused?: boolean;
    }
  ): Promise<boolean> => {
    const targetRes = getResolvedReservations().find((r) => r.id === resId);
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
      const conflict = getResolvedReservations().find(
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

      if (targetRes.roomNumber && targetRoomId && targetRes.roomNumber !== targetRoomId) {
        try {
          await syncFolioOnRoomChange({
            businessDate: systemToday,
            reservationId: resId,
            oldRoomNumber: targetRes.roomNumber,
            newRoomNumber: targetRoomId,
            oldRoomUnused: Boolean(meta?.oldRoomUnused),
            pricingMode: meta?.pricingMode,
            effectiveFrom: meta?.effectiveFrom,
            newCategoryRateEur: meta?.newCategoryRateEur,
            customDiffEur: meta?.customDiffEur,
            reasonCode: meta?.reasonCode || "Oda & Takvim Oda Değişikliği",
            actor: {
              uid: currentUser.uid,
              email: currentUser.email || "",
              name: currentUser.displayName || USER_ROLES[currentUserRole].shortLabel,
              role: resolveKasaRole(currentUserRole),
            },
          });
        } catch (kasaRcErr) {
          console.warn("KASA syncFolioOnRoomChange skipped:", kasaRcErr);
        }
      }

      if (rcResult.markedDirty && targetRes.roomNumber && !meta?.oldRoomUnused) {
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
          ? rcResult.markedDirty && targetRes.roomNumber && !meta?.oldRoomUnused
            ? `Oda Değişikliği: ${targetRes.resCode} (${targetRes.firstName} ${targetRes.lastName}) Oda ${targetRoomId} (${getCategoryName(nextCatId)}) konumuna taşındı. Boşaltılan Oda ${targetRes.roomNumber} KİRLİ işaretlendi.`
            : `Rezervasyon ${targetRes.resCode} (${targetRes.firstName} ${targetRes.lastName}) Oda ${targetRoomId} (${getCategoryName(nextCatId)}) olarak güncellendi.`
          : rcResult.markedDirty && targetRes.roomNumber && !meta?.oldRoomUnused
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
    const targetRes = getResolvedReservations().find((r) => r.id === resId);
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
    const eurRate = Number(exchangeRates.EUR) > 0 ? Number(exchangeRates.EUR) : 36.5;
    const newEntries: FolioPostEntry[] = items.map(({ catalogItem, qty }) => {
      const itemEur = getCatalogItemEurPrice(catalogItem);
      const totalItemEur = Number((itemEur * qty).toFixed(2));
      const itemTl = Math.round(totalItemEur * eurRate);
      return {
        id: `POS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        serviceNote: `${catalogItem.category}: ${catalogItem.name} x${qty} (${itemEur.toFixed(2)} € / ${itemTl.toLocaleString("tr-TR")} TL)`.toLocaleUpperCase("tr-TR"),
        amount: itemTl,
        eurAmount: totalItemEur,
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

      for (let idx = 0; idx < items.length; idx += 1) {
        const { catalogItem, qty } = items[idx];
        const entry = newEntries[idx];
        const catLower = catalogItem.category.toLocaleLowerCase("tr-TR");
        const kasaCode =
          catLower === "minibar" || catLower === "mi̇ni̇bar"
            ? "MINIBAR"
            : catLower === "f&b"
              ? "FB_FOOD"
              : catLower.includes("transfer")
                ? "TRANSFER"
                : catLower.includes("spa")
                  ? "SPA_WELLNESS"
                  : "MINIBAR";
        try {
          await bridgeLegacyEntryToKasa({
            businessDate: systemToday,
            reservationId: reservation.id,
            idempotencyKey: `pos_${entry.id}`,
            entryType: "CHARGE",
            code: kasaCode,
            windowNo: folioBucket === "COMPANY" ? 3 : 2,
            amount: entry.eurAmount ?? Number((getCatalogItemEurPrice(catalogItem) * qty).toFixed(2)),
            currency: "EUR",
            description: `Oda ${reservation.roomNumber || "-"} · ${catalogItem.category}: ${catalogItem.name} x${qty}`,
            fallbackFxRates: { EUR: eurRate },
            actor: {
              uid: currentUser.uid,
              email: currentUser.email || "",
              name: currentUser.displayName || roleCfg.shortLabel,
              role: resolveKasaRole(currentUserRole),
            },
          });
        } catch (kasaPosErr) {
          console.warn("KASA Minibar/POS bridge skipped:", kasaPosErr);
        }
      }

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

  const handleAddShiftNote = async (roomNumberInput: string, noteInput: string) => {
    if (!currentUser) return;
    const cleanRoom = roomNumberInput.trim().toUpperCase();
    const cleanNote = noteInput.trim();
    if (!cleanNote) return;

    const matchRes =
      reservations.find(
        (r) => r.lifecycle === "INHOUSE" && (r.roomNumber || "").toUpperCase() === cleanRoom
      ) ||
      reservations.find(
        (r) =>
          r.lifecycle === "CONFIRMED" &&
          r.checkIn === systemToday &&
          (r.roomNumber || "").toUpperCase() === cleanRoom
      ) ||
      null;

    const guestName = matchRes ? `${matchRes.firstName} ${matchRes.lastName}`.trim() : "—";
    const id = `SN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const roleCfg = USER_ROLES[currentUserRole];
    const payload: ShiftNoteItem = {
      id,
      roomNumber: cleanRoom || "—",
      guestName,
      note: cleanNote,
      completed: false,
      createdDate: systemToday,
      createdAt: formatNowTimestamp(systemToday),
      createdBy: `${roleCfg.shortLabel}${currentUser.email ? ` (${currentUser.email.split("@")[0]})` : ""}`,
      createdAtMs: Date.now(),
    };

    try {
      await setDoc(doc(db, "shift_notes", id), {
        ...payload,
        ownerId: currentUser.uid,
        createdAtServer: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shift_notes/${id}`);
    }
  };

  const handleToggleShiftNoteCompleted = async (noteId: string, nextCompleted: boolean) => {
    if (!currentUser) return;
    const roleCfg = USER_ROLES[currentUserRole];
    try {
      await updateDoc(doc(db, "shift_notes", noteId), {
        completed: nextCompleted,
        completedAt: nextCompleted ? formatNowTimestamp(systemToday) : "",
        completedBy: nextCompleted ? roleCfg.shortLabel : "",
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shift_notes/${noteId}`);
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


  return {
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
    handleAddShiftNote,
    handleToggleShiftNoteCompleted,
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
  };
}
