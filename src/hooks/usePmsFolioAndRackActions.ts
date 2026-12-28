
import {
  USER_ROLES
} from "../utils/pmsBootstrap";
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  deleteField
} from "firebase/firestore";
import {
  db,
  OperationType,
  handleFirestoreError
} from "../firebase";
import {
  Check
} from "lucide-react";






import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import { syncRoomNoteToTechTicket } from "../services/ticketMessagingService";
import { syncRoomNoteToHkTicket } from "../services/hkMessagingService";
import {
  normalizeAccommodationType,
  isDayUseAccommodation,
  type RoomGuestProfile
} from "../types/pms";
import {
  bridgeLegacyEntryToKasa,
  bridgeLegacyVoidToKasa,
  ensureGuestFolioForReservation,
} from "../services/kasaService";
import { resolveKasaRole, type KasaCurrency } from "../types/kasa";


// ============================================================================


import {
  type PaymentStatus,
  type RoomPhysicalStatus,
  type RoomRequestDepartment,
  type RoomNoteEntry,
  extractWakeupTimeFromNote,
  getDeptNotesField,
  parseRoomNoteList,
  buildSyncedRoomRequests,
  type HotelRoom,
  type FolioPostEntry,
  type FolioSplitPerson,
  type UpperFolioPaymentEntry,
  type LockedExchangeRates,
  type PaymentCurrency,
  formatForeignCurrencyValue,
  type CheckInPaymentEntry,
  type FolioInfoEntryType,
  type CompanyFolioInfo,
  getCompanyFolioKey,
  type Reservation,
  formatTrDate,
  formatNowTimestamp
} from "../App";


export function usePmsFolioAndRackActions(base: any) {
  const getHasRackUnsavedChanges = () => typeof base?.getHasRackUnsavedChanges === "function" ? Boolean(base.getHasRackUnsavedChanges()) : Boolean(base?.hasRackUnsavedChanges);
  const getResolvedReservations = () => typeof base.getResolvedReservations === "function" ? base.getResolvedReservations() : (base.getResolvedReservations() || []);
  const {
    activeRateType,
    activeRolePerms,
    checkInCancelConfirmTarget,
    companyFolioModal,
    computeActiveRatesMap,
    currentUser,
    currentUserRole,
    draggingFolioItem,
    eodReports,
    exchangeRates,
    initialOperationSnapshot,
    isCancellingCheckIn,
    isReinstatingCheckOut,
    isRevertingRackOperation,
    isSavingCompanyFolio,
    isSavingRackOperation,
    postFolioBucket,
    rackExtraPaymentDrafts,
    rackModalRoomNumber,
    rackOperationDraft,
    rackPaymentDrafts,
    rackUpperPaymentDrafts,
    ratesMeta,
    recordAuditLog,
    reinstateConfirmTarget,
    reservations,
    roomRequestDocIdsRef,
    roomRequests,
    rooms,
    savingExtraPaymentId,
    savingRackPaymentId,
    setBannerMsg,
    setCheckInCancelConfirmTarget,
    setCompanyFolioConfirmOpen,
    setCompanyFolioModal,
    setDragOverFolioTarget,
    setDraggingFolioItem,
    setEditingSplitPerson,
    setErrorPopup,
    setFolioInfoChoiceModal,
    setInitialOperationSnapshot,
    setIsCancellingCheckIn,
    setIsReinstatingCheckOut,
    setIsRevertingRackOperation,
    setIsSavingCompanyFolio,
    setIsSavingRackOperation,
    setPostAmount,
    setPostFolioBucket,
    setPostServiceNote,
    setRackCloseConfirm,
    setRackExtraPaymentDrafts,
    setRackModalMode,
    setRackModalRoomNumber,
    setRackModalTargetResId,
    setRackOperationDraft,
    setRackPaymentDrafts,
    setRackSplitPostDrafts,
    setRackUpperPaymentDrafts,
    setReinstateConfirmTarget,
    setResModal,
    setRoomStatusLogs,
    setSavingExtraPaymentId,
    setSavingRackPaymentId,
    setVoidModalTarget,
    setVoidReasonDraft,
    systemToday,
    tcmbRatesTable,
  } = base;

  const deepCloneRackData = <T,>(value: T): T =>
    JSON.parse(JSON.stringify(value)) as T;

  // INHOUSE / RACK Çift Tıklama Operasyon Kartı
  const handleOpenRackCard = (room: HotelRoom) => {
    const liveRoom = rooms.find((rm) => rm.roomNumber === room.roomNumber) || room;
    const liveGuest =
      getResolvedReservations().find(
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
    setPostServiceNote("");
    setPostAmount("");
    setPostFolioBucket("GUEST");
    setEditingSplitPerson(null);
    setDraggingFolioItem(null);
    setDragOverFolioTarget(null);
    setRackCloseConfirm({ open: false });
    setRackModalRoomNumber(room.roomNumber);

    if (liveGuest && currentUser) {
      void ensureGuestFolioForReservation({
        reservationId: liveGuest.id,
        resCode: liveGuest.resCode,
        roomNumber: liveGuest.roomNumber || room.roomNumber,
        guestName: `${liveGuest.firstName} ${liveGuest.lastName}`.trim(),
        accommodationType: liveGuest.accommodationType,
        channelName: liveGuest.channelName,
      }).catch((err) => {
        console.warn("Silent ensureGuestFolioForReservation skipped:", err);
      });
    }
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
    });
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
      getResolvedReservations().find((r) => r.id === checkInCancelConfirmTarget.id) ||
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
      getResolvedReservations().find((r) => r.id === reinstateConfirmTarget.id) ||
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

      const occLabelForTicket = g ? "Dolu" : rm.physicalStatus === "OUT_OF_ORDER" ? "Arızalı (OOO)" : "Boş";
      const creatorLabel = currentUser?.displayName || currentUser?.email?.split("@")[0] || "Resepsiyon";
      for (const n of cleanTeknik) {
        void syncRoomNoteToTechTicket({
          roomNumber: rm.roomNumber,
          noteId: n.id,
          text: n.text,
          solved: Boolean(n.solved),
          occupancyLabel: occLabelForTicket,
          creatorName: creatorLabel,
        }).catch(() => {});
      }
      for (const n of cleanHk) {
        void syncRoomNoteToHkTicket({
          roomNumber: rm.roomNumber,
          noteId: n.id,
          text: n.text,
          solved: Boolean(n.solved),
          occupancyLabel: occLabelForTicket,
          creatorName: creatorLabel,
        }).catch(() => {});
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
    if (getHasRackUnsavedChanges()) {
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
      getResolvedReservations().find((r) => r.id === companyFolioModal.reservationId);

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
    const eurAmount = Number(Number(amountInput).toFixed(2));
    const latestEodEurRate = Number(exchangeRates?.EUR) > 0 ? Number(exchangeRates.EUR) : 36.5;
    const numericAmount = Math.round(eurAmount * latestEodEurRate);

    if (!trimmedNote) {
      setErrorPopup({
        title: "HİZMET - PORT ALANI BOŞ BIRAKILAMAZ",
        message: "Lütfen POST edilecek hizmet veya harcama açıklamasını girin (örn: LAUNDRY HİZMETİ).",
      });
      return;
    }

    if (!Number.isFinite(eurAmount) || eurAmount <= 0 || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorPopup({
        title: "GEÇERSİZ BEDEL",
        message: "Lütfen POST işlemi için 0 €'dan büyük geçerli bir Euro bedeli girin (örn: 15 veya 24.50).",
      });
      return;
    }

    const roleCfg = USER_ROLES[currentUserRole];
    const bucket = folioBucketOverride || postFolioBucket;
    const newEntry: FolioPostEntry = {
      id: `POST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      serviceNote: trimmedNote.toLocaleUpperCase("tr-TR"),
      amount: numericAmount,
      eurAmount,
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

      if (currentUser) {
        const noteLowerBridge = trimmedNote.toLocaleLowerCase("tr-TR");
        const kasaCode = noteLowerBridge.includes("minibar")
          ? "MINIBAR"
          : /(?:yemek|içecek|kahvaltı|restaurant|bar|f&b|oda servisi)/i.test(noteLowerBridge)
            ? "FB_FOOD"
            : noteLowerBridge.includes("spa")
              ? "SPA_WELLNESS"
              : noteLowerBridge.includes("transfer")
                ? "TRANSFER"
                : "MINIBAR";
        try {
          await bridgeLegacyEntryToKasa({
            businessDate: systemToday,
            reservationId: reservation.id,
            idempotencyKey: `rack_chg_${newEntry.id}`,
            entryType: "CHARGE",
            code: kasaCode,
            windowNo: bucket === "COMPANY" ? 3 : 2,
            amount: eurAmount,
            currency: "EUR",
            description: newEntry.serviceNote,
            fallbackFxRates: { EUR: latestEodEurRate },
            actor: {
              uid: currentUser.uid,
              email: currentUser.email || "",
              name: currentUser.displayName || roleCfg.shortLabel,
              role: resolveKasaRole(currentUserRole),
            },
          });
        } catch (kasaErr) {
          console.warn("KASA Rack charge bridge skipped:", kasaErr);
        }
      }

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
      } else if (isFbOrMinibar) {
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

      let kasaShiftWarning = "";
      try {
        const resBridge = await bridgeLegacyEntryToKasa({
          businessDate: systemToday,
          reservationId: reservation.id,
          idempotencyKey: `rack_ci_pay_${reservation.id}_${lockedRates.lockedDate}_${currency}_${Math.round(numericAmount * 100)}`,
          entryType: "PAYMENT",
          code: "CASH_IN",
          windowNo: 1,
          amount: numericAmount,
          currency: currency as KasaCurrency,
          paymentChannel: "CASH",
          description: `Check-In Tahsilatı (${reservation.resCode})`,
          fallbackFxRates: { EUR: lockedRates.EUR, USD: lockedRates.USD, GBP: lockedRates.GBP },
          actor: {
            uid: currentUser.uid,
            email: currentUser.email || "",
            name: currentUser.displayName || roleCfg.shortLabel,
            role: resolveKasaRole(currentUserRole),
          },
        });
        if (resBridge.shiftWarning) kasaShiftWarning = ` (${resBridge.shiftWarning})`;
      } catch (kasaErr) {
        console.warn("KASA Check-In payment bridge skipped:", kasaErr);
      }

      setRackPaymentDrafts((prev) => ({
        ...prev,
        [reservation.id]: {
          amount: numericAmount.toFixed(2),
          currency,
        },
      }));

      setBannerMsg({
        type: kasaShiftWarning ? "error" : "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) Check-In ödemesi kaydedildi: ${formatForeignCurrencyValue(
          numericAmount,
          currency
        )} = ${tlAmount.toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} TL (${formatTrDate(lockedRates.lockedDate)} kuru ${lockedRate.toFixed(4)} TL ile kilitlendi).${kasaShiftWarning}`,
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

      let kasaShiftWarning = "";
      try {
        const resBridge = await bridgeLegacyEntryToKasa({
          businessDate: systemToday,
          reservationId: reservation.id,
          idempotencyKey: `rack_ext_pay_${paymentEntry.id}`,
          entryType: "PAYMENT",
          code: "CASH_IN",
          windowNo: 2,
          amount: numericAmount,
          currency: currency as KasaCurrency,
          paymentChannel: "CASH",
          description: paymentEntry.serviceNote,
          fallbackFxRates: { EUR: lockedRates.EUR, USD: lockedRates.USD, GBP: lockedRates.GBP },
          actor: {
            uid: currentUser.uid,
            email: currentUser.email || "",
            name: currentUser.displayName || roleCfg.shortLabel,
            role: resolveKasaRole(currentUserRole),
          },
        });
        if (resBridge.shiftWarning) kasaShiftWarning = ` (${resBridge.shiftWarning})`;
      } catch (kasaErr) {
        console.warn("KASA Extra payment bridge skipped:", kasaErr);
      }

      setRackExtraPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: {
          amount: "",
          currency: "EUR",
        },
        ...(splitOwner === "MAIN" ? { [reservation.id]: { amount: "", currency: "EUR" } } : {}),
      }));

      setBannerMsg({
        type: kasaShiftWarning ? "error" : "info",
        text: `Oda ${reservation.roomNumber} (${reservation.firstName} ${reservation.lastName}) için ek ödeme alındı: -${numericAmount.toLocaleString(
          "tr-TR",
          { minimumFractionDigits: 2 }
        )} ${currencySymbol} = -${tlAmount.toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} TL.${kasaShiftWarning}`,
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

      let kasaShiftWarning = "";
      try {
        const resBridge = await bridgeLegacyEntryToKasa({
          businessDate: systemToday,
          reservationId: reservation.id,
          idempotencyKey: `rack_upay_${newUpperPay.id}`,
          entryType: "PAYMENT",
          code: "CASH_IN",
          windowNo: 1,
          amount: numericAmount,
          currency: currency as KasaCurrency,
          paymentChannel: "CASH",
          description: `Üst Folyo Tahsilatı (${splitId})`,
          fallbackFxRates: { EUR: lockedRates.EUR, USD: lockedRates.USD, GBP: lockedRates.GBP },
          actor: {
            uid: currentUser.uid,
            email: currentUser.email || "",
            name: currentUser.displayName || roleCfg.shortLabel,
            role: resolveKasaRole(currentUserRole),
          },
        });
        if (resBridge.shiftWarning) kasaShiftWarning = ` (${resBridge.shiftWarning})`;
      } catch (kasaErr) {
        console.warn("KASA Upper payment bridge skipped:", kasaErr);
      }

      setRackUpperPaymentDrafts((prev) => ({
        ...prev,
        [draftKey]: { amount: "", currency },
      }));

      setBannerMsg({
        type: kasaShiftWarning ? "error" : "info",
        text: `Oda ${reservation.roomNumber} Üst Folyo ödemesi kaydedildi: ${formatForeignCurrencyValue(
          numericAmount,
          currency
        )} (-${tlAmount.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} TL).${kasaShiftWarning}`,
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
      if (currentUser) {
        const candidateKeys = [
          `rack_chg_${chargeId}`,
          `rack_ext_pay_${chargeId}`,
          `pos_${chargeId}`,
        ];
        for (const refEntryId of candidateKeys) {
          try {
            const vb = await bridgeLegacyVoidToKasa({
              businessDate: systemToday,
              refEntryId,
              reason,
              actor: {
                uid: currentUser.uid,
                email: currentUser.email || "",
                name: currentUser.displayName || roleCfg.shortLabel,
                role: resolveKasaRole(currentUserRole),
              },
            });
            if (vb.bridged) break;
          } catch (kasaVoidErr) {
            console.warn("KASA VOID bridge skipped:", kasaVoidErr);
          }
        }
      }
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

    const creatorLabel = currentUser?.displayName || currentUser?.email?.split("@")[0] || "Resepsiyon";
    const isOccupied = reservations.some((r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber);
    const occLabelForTicket = isOccupied ? "Dolu" : "Boş";
    for (const n of cleanTeknik) {
      void syncRoomNoteToTechTicket({
        roomNumber,
        noteId: n.id,
        text: n.text,
        solved: Boolean(n.solved),
        occupancyLabel: occLabelForTicket,
        creatorName: creatorLabel,
      }).catch(() => {});
    }
    for (const n of cleanHk) {
      void syncRoomNoteToHkTicket({
        roomNumber,
        noteId: n.id,
        text: n.text,
        solved: Boolean(n.solved),
        occupancyLabel: occLabelForTicket,
        creatorName: creatorLabel,
      }).catch(() => {});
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
    explicitWakeupTime?: string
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
      }
      return true;
    } catch (err) {
      setBannerMsg({ type: "error", text: "Departman notu Firestore'a yazılamadı." });
      handleFirestoreError(err, OperationType.WRITE, reqPath);
      return false;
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
      if (nextSolvedState) {
        const targetGrp = type === "resepsiyon" ? "RESEPSIYON_GRUBU" : "HK_GRUBU";
        const matchingNote = updatedList.find((i) => i.id === noteId);
        const inhouseRes = reservations.find((r) => r.lifecycle === "INHOUSE" && r.roomNumber === roomNumber);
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
        setRackOperationDraft((prev) =>
          prev && prev.roomNumber === rackModalRoomNumber
            ? {
                ...prev,
                roomNotes: {
                  ...prev.roomNotes,
                  [noteField]: updatedList,
                },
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


  return {
    appendArchiveRoomRequestToBatch,
    closeRackCardImmediately,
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
  };
}
