import { useState } from "react";
import type { PmsControllerCtx } from "../hooks/useDecamondoPmsController";
import {
  USER_ROLES
} from "../utils/pmsBootstrap";
import RoomPaidOutModal from "./kasa/RoomPaidOutModal";


import {
  db,
  type User
} from "../firebase";
import {
  ArrowUpRight,
  Eye,
  Pencil,
  Plus,
  Layers,
  X,
  Check,
  LogOut,
  BedDouble,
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
  Ban,
  ShieldCheck,
  History,
  Users,
  Lock,
  Unlock,
  Receipt,
  RefreshCw,
  UserPlus,
  GripVertical,
  Building2,
  User as UserIcon
} from "lucide-react";






import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  getCatalogItemEurPrice,
  ACCOMMODATION_TYPE_OPTIONS,
  normalizeAccommodationType,
  isDayUseAccommodation,
  isComplementaryAccommodation,
  extractDailyRateDateISO,
  getDailyRateEntryOrderLabel,
  calculateStayNights,
  formatStayNightsLabel,
  isSameDayCheckOutBlocked,
  type AccommodationType
} from "../types/pms";


// ============================================================================
import {
  type RoomRequestDepartment,
  type RoomNoteEntry,
  formatNoteDateTimeTr,
  TEKNIK_PENDING_ALERT_MS,
  formatPendingDuration,
  type PaymentCurrency,
  formatForeignCurrencyValue,
  getFolioInfoKind,
  getCompanyFolioKey,
  addDaysISO,
  formatTrDate,
  recalcRackGuestAccommodationFinancials,
  renderAccommodationTypeBadge
} from "../App";

export function RackRoomOperationModal({ ctx }: { ctx: PmsControllerCtx }) {
  const {
    activeRackGuest,
    activeRackRoom,
    activeRolePerms,
    categories,
    computeEarlyCheckOutPreview,
    currentUserRole,
    dragOverFolioTarget,
    draggingFolioItem,
    editingSplitPerson,
    exchangeRates,
    getCategoryName,
    getEffectiveCheckInRatesForRes,
    getRoomNoteListsForRoom,
    handleAddSplitPerson,
    handleCheckOut,
    handleDeleteRoomReq,
    handleDeleteSingleRoomNote,
    handleMoveFolioItemSplit,
    handlePostRoomCharge,
    handleRemoveSplitPerson,
    handleRenameSplitPerson,
    handleRequestCloseRackCard,
    handleRevertRackOperationDraft,
    handleSaveRackCheckInPayment,
    handleSaveRackExtraPayment,
    handleSaveRackOperationDraft,
    handleSaveRackUpperSplitPayment,
    handleToggleRoomDirty,
    handleToggleRoomLock,
    handleToggleRoomNoteSolved,
    hasRackUnsavedChanges,
    isCancellingCheckIn,
    isReinstatingCheckOut,
    isRevertingRackOperation,
    isSavingRackOperation,
    nowMs,
    openEarlyCheckOutModal,
    initialOperationSnapshot,
    openFolioInfoChoiceModal,
    openRoomPhysicalStatusModal,
    posCatalog,
    postAmount,
    postFolioBucket,
    postServiceNote,
    rackExtraPaymentDrafts,
    rackModalMode,
    rackModalRoomNumber,
    rackOperationDraft,
    rackPaymentDrafts,
    rackSplitPostDrafts,
    rackUpperPaymentDrafts,
    roomChangeLogs,
    savingExtraPaymentId,
    savingRackPaymentId,
    setBannerMsg,
    setCheckInCancelConfirmTarget,
    setDragOverFolioTarget,
    setDraggingFolioItem,
    setEditingSplitPerson,
    setErrorPopup,
    setFolioViewChoiceModal,
    setIsRoomRequestModalOpen,
    setNewReqDept,
    setNewReqText,
    setNewReqWakeupTime,
    setPostAmount,
    setPostFolioBucket,
    setPostServiceNote,
    setRackExtraPaymentDrafts,
    setRackOperationDraft,
    setRackPaymentDrafts,
    setRackSplitPostDrafts,
    setRackUpperPaymentDrafts,
    setReinstateConfirmTarget,
    setRoomGuestsModalResId,
    setVoidModalTarget,
    setVoidReasonDraft,
    systemToday
  } = ctx;
  const [isPaidOutModalOpen, setIsPaidOutModalOpen] = useState(false);
  const [upperPostDrafts, setUpperPostDrafts] = useState<
    Record<string, { note: string; amount: string }>
  >({});
  const [upperPostFolioBucket, setUpperPostFolioBucket] = useState<
    "GUEST" | "COMPANY"
  >("GUEST");
  return (
    <>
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
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isCheckedOutCardMode}
                          onClick={() => handleRequestCloseRackCard(activeRackGuest)}
                          className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Rezervasyon Kartı
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleRequestCloseRackCard();
                            ctx.handleModuleChange("KASA");
                          }}
                          className="px-3 py-1.5 rounded bg-cyan-700 hover:bg-cyan-800 text-white font-bold cursor-pointer shrink-0 inline-flex items-center justify-center gap-1"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Detaylı Kasa Folyosunu Aç</span>
                        </button>
                      </div>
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

                {/* Check-Out işlemleri DUE OUTS modülünden, manuel harcama/konaklama girişleri POSTING modülünden yapılır */}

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
                      const aManual = a.includes("|");
                      const bManual = b.includes("|");
                      if (!aManual && bManual) return -1;
                      if (aManual && !bManual) return 1;
                      if (aManual && bManual) {
                        return a.localeCompare(b, undefined, { numeric: true });
                      }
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
                const isDayUse = isDayUseAccommodation(activeRackGuest?.accommodationType);
                const postedSet = new Set(activeRackGuest?.postedNights || []);
                const validAllNights = allSortedNights.filter(([dateISO]) => {
                  if (dateISO.includes("|")) return true;
                  const d = extractDailyRateDateISO(dateISO);
                  if (isDayUse) return d <= systemToday;
                  // DAY_USE dışındaki konaklamalarda oda ücreti yalnızca End of Day yapıldıkça (d < systemToday veya postedNights) Üst Folyo'ya yansır
                  return d < systemToday || postedSet.has(d);
                });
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
                                const customUpperPostNote = dateISO.includes("|")
                                  ? dateISO.split("|").slice(1).join("|").trim()
                                  : "";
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
                                          {customUpperPostNote
                                            ? customUpperPostNote
                                            : `${entryLabel} (${formatTrDate(baseDateISO)})`}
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

                        {/* ÜST FOLYO — POST (HİZMET & HARCAMA / KONAKLAMA) */}
                        {(() => {
                          const upperPostKey = `${activeRackGuest.id}:${col.id}`;
                          const upperPostDraft = upperPostDrafts[upperPostKey] ?? {
                            note: "",
                            amount: "",
                          };
                          const latestEodEurRate =
                            Number(exchangeRates?.EUR) > 0
                              ? Number(exchangeRates.EUR)
                              : eurRate;

                          const accommodationCatalog = posCatalog.filter(
                            (p) => p.isActive && p.category === "KONAKLAMA BEDELİ"
                          );

                          return (
                            <div className="p-3 rounded-md bg-emerald-50/60 border border-emerald-200 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-extrabold text-emerald-950 text-[11px]">
                                  <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>POST (KONAKLAMA BEDELİ)</span>
                                </div>
                                {col.isMain ? (
                                  <select
                                    aria-label="Üst Folyo Hedefi"
                                    disabled={isCheckedOutCardMode}
                                    value={upperPostFolioBucket}
                                    onChange={(e) => {
                                      const nextBucket = e.target.value as
                                        | "GUEST"
                                        | "COMPANY";
                                      setUpperPostFolioBucket(nextBucket);
                                      if (
                                        nextBucket === "COMPANY" &&
                                        upperSplits.length === 0
                                      ) {
                                        void handleAddSplitPerson(
                                          activeRackGuest,
                                          "UPPER"
                                        );
                                      }
                                    }}
                                    className="border border-emerald-300 rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-white text-emerald-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                  >
                                    <option value="GUEST">Misafir Üst Folyo</option>
                                    <option value="COMPANY">Şirket / Acenta</option>
                                  </select>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-bold text-emerald-900">
                                    {col.label}
                                  </span>
                                )}
                              </div>

                              {accommodationCatalog.length > 0 && (
                                <select
                                  disabled={isCheckedOutCardMode}
                                  value=""
                                  onChange={(e) => {
                                    const picked = accommodationCatalog.find(
                                      (p) => p.id === e.target.value
                                    );
                                    if (picked) {
                                      const itemEur = getCatalogItemEurPrice(picked);
                                      const isManualAcc = itemEur <= 0;
                                      const noteStr = isManualAcc
                                        ? `KONAKLAMA BEDELİ: ${picked.name}`
                                        : `KONAKLAMA BEDELİ: ${picked.name} (${itemEur.toFixed(2)} €)`;
                                      setUpperPostDrafts((prev) => ({
                                        ...prev,
                                        [upperPostKey]: {
                                          note: noteStr,
                                          amount: isManualAcc ? "" : itemEur.toFixed(2),
                                        },
                                      }));
                                    }
                                  }}
                                  className="w-full border border-emerald-200 rounded px-2 py-1 text-[11px] font-semibold bg-white text-slate-700 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                >
                                  <option value="">Konaklama Bedeli Katalogdan Seç...</option>
                                  {accommodationCatalog.map((item) => {
                                    const itemEur = getCatalogItemEurPrice(item);
                                    const itemTl = Math.round(itemEur * latestEodEurRate);
                                    const isManualAcc = itemEur <= 0;
                                    return (
                                      <option key={item.id} value={item.id}>
                                        [KONAKLAMA BEDELİ] {item.name} —{" "}
                                        {isManualAcc
                                          ? "Manuel Fiyat"
                                          : `${itemEur.toFixed(2)} € (${itemTl.toLocaleString("tr-TR")} TL)`}
                                      </option>
                                    );
                                  })}
                                </select>
                              )}

                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (isCheckedOutCardMode) return;
                                  const cleanNote = upperPostDraft.note.trim();
                                  const eurVal = Number(upperPostDraft.amount);
                                  if (!cleanNote || !Number.isFinite(eurVal) || eurVal <= 0) {
                                    return;
                                  }
                                  const safeNote = cleanNote.replace(/\|/g, "-");
                                  const newKey = `${systemToday}#${Date.now().toString(36)}|${safeNote}`;
                                  setRackOperationDraft((prev) => {
                                    if (!prev || prev.guest?.id !== activeRackGuest.id) {
                                      return prev;
                                    }
                                    const nextDaily = {
                                      ...(prev.guest.dailyRatesEUR || {}),
                                      [newKey]: eurVal,
                                    };
                                    const fin = recalcRackGuestAccommodationFinancials(
                                      prev.guest,
                                      nextDaily,
                                      eurRate
                                    );
                                    const targetSplitId = !col.isMain
                                      ? col.id
                                      : upperPostFolioBucket === "COMPANY" &&
                                          (prev.guest.upperFolioSplits || []).length > 0
                                        ? prev.guest.upperFolioSplits![0].id
                                        : null;
                                    const nextSplits = {
                                      ...(prev.guest.upperNightSplits || {}),
                                      ...(targetSplitId ? { [newKey]: targetSplitId } : {}),
                                    };
                                    return {
                                      ...prev,
                                      guest: {
                                        ...prev.guest,
                                        ...fin,
                                        upperNightSplits: nextSplits,
                                      },
                                    };
                                  });
                                  setUpperPostDrafts((prev) => ({
                                    ...prev,
                                    [upperPostKey]: { note: "", amount: "" },
                                  }));
                                }}
                                className="flex gap-1.5"
                              >
                                <input
                                  type="text"
                                  disabled={isCheckedOutCardMode}
                                  value={upperPostDraft.note}
                                  onChange={(e) =>
                                    setUpperPostDrafts((prev) => ({
                                      ...prev,
                                      [upperPostKey]: {
                                        note: e.target.value,
                                        amount: upperPostDraft.amount,
                                      },
                                    }))
                                  }
                                  placeholder="Açıklama (Konaklama, Ek Gece...)"
                                  className="flex-1 min-w-0 border border-emerald-300 rounded px-2 py-1 text-xs bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                                <input
                                  type="number"
                                  min={0.01}
                                  step="0.01"
                                  disabled={isCheckedOutCardMode}
                                  value={upperPostDraft.amount}
                                  onChange={(e) =>
                                    setUpperPostDrafts((prev) => ({
                                      ...prev,
                                      [upperPostKey]: {
                                        note: upperPostDraft.note,
                                        amount: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="€"
                                  className="w-20 border border-emerald-300 rounded px-2 py-1 text-xs font-mono bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    isCheckedOutCardMode ||
                                    !upperPostDraft.note.trim() ||
                                    !(Number(upperPostDraft.amount) > 0)
                                  }
                                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs cursor-pointer shrink-0"
                                >
                                  POST
                                </button>
                              </form>
                            </div>
                          );
                        })()}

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
                          const isInhouseRoom = activeRackGuest.lifecycle === "INHOUSE";
                          const isCheckInPaymentLocked = Boolean(activeRackGuest.checkInPayment);
                          const hasAnyUpperPayments = Boolean(checkInPay) || colUpperPayments.length > 0;
                          const isCheckInDayForm =
                            canUseCheckInForm &&
                            (!isInhouseRoom ||
                              (!isCheckInPaymentLocked && activeRackGuest.checkIn === systemToday));
                          const isStayExtended = Boolean(
                            initialOperationSnapshot?.guest?.checkOut &&
                              activeRackGuest.checkOut > initialOperationSnapshot.guest.checkOut
                          );
                          const isEkOdemeForm =
                            isInhouseRoom &&
                            col.isMain &&
                            !isCheckInDayForm &&
                            (colBalance > 0 || isStayExtended);
                          const showPaymentForm = isCheckInDayForm || isEkOdemeForm || !col.isMain;
                          const useMainCheckInDraft = isCheckInDayForm;

                          if (!showPaymentForm && !hasAnyUpperPayments) {
                            return null;
                          }

                          return (
                            <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200 flex flex-col gap-2">
                              {showPaymentForm && (
                                <>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-extrabold text-emerald-950 text-[11px]">
                                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>
                                    {isCheckInDayForm
                                      ? "CHECK-IN GÜNÜ ÖDEME (ÖDEME AL)"
                                      : isEkOdemeForm
                                        ? "EK ÖDEME AL (UZATMA / ÜST FOLYO)"
                                        : "ÖDEME AL (ÜST FOLYO)"}
                                  </span>
                                </div>
                                {hasAnyUpperPayments && (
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
                                    value={useMainCheckInDraft ? mainDraft.amount : splitUpperDraft.amount}
                                    onChange={(e) => {
                                      if (useMainCheckInDraft) {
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
                                    value={useMainCheckInDraft ? mainDraft.currency : splitUpperDraft.currency}
                                    onChange={(e) => {
                                      const nextCur = e.target.value as PaymentCurrency;
                                      if (useMainCheckInDraft) {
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
                                    if (useMainCheckInDraft) {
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
                                  {isSavingThis ? "..." : isCheckInDayForm ? "KAYDET" : isEkOdemeForm ? "EK ÖDEME AL" : "ÖDEME AL"}
                                </button>
                              </div>
                                </>
                              )}

                              {/* Alınan Ödemeler (Sürüklenebilir Satırlar) */}
                              <div className={`${!showPaymentForm ? "" : "pt-1.5 border-t border-emerald-200 "}flex flex-col gap-1`}>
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
                const latestEodEurRate =
                  Number(exchangeRates?.EUR) > 0 ? Number(exchangeRates.EUR) : 36.5;
                const getLowerPostEurAmount = (entry: FolioPostEntry): number => {
                  if (typeof entry.eurAmount === "number" && entry.eurAmount > 0) {
                    return entry.eurAmount;
                  }
                  const match = entry.serviceNote.match(/\((\d+(?:[.,]\d+)?)\s*€\)/i);
                  return match ? Number(match[1].replace(",", ".")) || 0 : 0;
                };
                const getLowerPostTlAmount = (entry: FolioPostEntry): number => {
                  const eurVal = getLowerPostEurAmount(entry);
                  if (eurVal > 0 && !isCheckedOutCardMode) {
                    return Math.round(eurVal * latestEodEurRate);
                  }
                  return Number(entry.amount) || 0;
                };
                const colPostEntries = colCharges.filter((entry) => !entry.isPayment);
                const colPaymentEntries = colCharges.filter((entry) => Boolean(entry.isPayment));
                const colPostsTotal = colPostEntries
                  .filter((e) => !e.voided)
                  .reduce((sum, e) => sum + getLowerPostTlAmount(e), 0);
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
                                onChange={(e) => {
                                  const nextBucket = e.target.value as
                                    | "GUEST"
                                    | "COMPANY";
                                  setPostFolioBucket(nextBucket);
                                  if (
                                    nextBucket === "COMPANY" &&
                                    lowerSplits.length === 0
                                  ) {
                                    void handleAddSplitPerson(
                                      activeRackGuest,
                                      "LOWER"
                                    );
                                  }
                                }}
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
                                  const noteStr = `${picked.category}: ${picked.name} (${itemEur.toFixed(2)} €)`;
                                  if (col.isMain) {
                                    setPostServiceNote(noteStr);
                                    setPostAmount(itemEur.toFixed(2));
                                  } else {
                                    setRackSplitPostDrafts((prev) => ({
                                      ...prev,
                                      [extraDraftKey]: {
                                        note: noteStr,
                                        amount: itemEur.toFixed(2),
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
                                  const itemTl = Math.round(itemEur * latestEodEurRate);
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
                                const targetSplitId =
                                  postFolioBucket === "COMPANY" &&
                                  lowerSplits.length > 0
                                    ? lowerSplits[0].id
                                    : "MAIN";
                                void handlePostRoomCharge(
                                  activeRackGuest,
                                  postServiceNote,
                                  postAmount,
                                  postFolioBucket,
                                  targetSplitId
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
                              min={0.01}
                              step="0.01"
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
                              placeholder="€"
                              title={`Euro (€) tutarı girin · Güncel EOD kuru: 1 € = ${latestEodEurRate.toFixed(4)} TL`}
                              className="w-20 border border-indigo-300 rounded px-2 py-1 text-xs font-mono font-bold bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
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
                                          className={`font-mono font-extrabold text-right ${
                                            entry.voided
                                              ? "line-through text-slate-400"
                                              : "text-indigo-800"
                                          }`}
                                        >
                                          {(() => {
                                            const eurVal = getLowerPostEurAmount(entry);
                                            const tlVal = getLowerPostTlAmount(entry);
                                            return eurVal > 0
                                              ? `${eurVal.toFixed(2)} € (+${tlVal.toLocaleString("tr-TR")} TL)`
                                              : `+${tlVal.toLocaleString("tr-TR")} TL`;
                                          })()}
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
                {activeRackGuest && !isCheckedOutCardMode && activeRackGuest.lifecycle === "INHOUSE" && (
                  <button
                    type="button"
                    onClick={() => setIsPaidOutModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer shadow-xs shrink-0 transition"
                    title="Misafir adına kasadan nakit öde ve odaya borç işle"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Paid Out</span>
                  </button>
                )}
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

      {activeRackRoom && activeRackGuest && (
        <RoomPaidOutModal
          open={isPaidOutModalOpen}
          onClose={() => setIsPaidOutModalOpen(false)}
          reservation={activeRackGuest}
          roomNumber={activeRackRoom.roomNumber}
          businessDate={systemToday}
          exchangeRates={exchangeRates}
          currentUserRole={currentUserRole}
          onPostedExtraCharge={(charge) => {
            setRackOperationDraft((prev) => {
              if (!prev || prev.guest?.id !== activeRackGuest.id) return prev;
              const existing = Array.isArray(prev.guest.extraCharges)
                ? prev.guest.extraCharges
                : [];
              if (existing.some((c) => c.id === charge.id)) return prev;
              return {
                ...prev,
                guest: {
                  ...prev.guest,
                  extraCharges: [...existing, charge],
                },
              };
            });
          }}
        />
      )}

    </>
  );
}
