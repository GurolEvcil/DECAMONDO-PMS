import type { PmsControllerCtx } from "../hooks/useDecamondoPmsController";



import {
  type User
} from "../firebase";
import {
  Eye,
  Plus,
  X,
  Check,
  LogOut,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
  FileText,
  Wrench,
  MessageSquare,
  Save,
  Ban,
  ShieldCheck,
  History,
  Lock,
  Receipt,
  Moon,
  RefreshCw,
  AlertTriangle,
  CalendarArrowUp,
  Building2,
  User as UserIcon
} from "lucide-react";



import GuestReceiptModal from "../components/GuestReceiptModal";


import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  SAME_DAY_CHECKOUT_BLOCK_MESSAGE,
  isSameDayCheckOutBlocked
} from "../types/pms";


// ============================================================================
import {
  getFolioInfoKind,
  getCompanyFolioKey,
  formatTrDate
} from "../App";

export function PmsSecondaryModals({ ctx }: { ctx: PmsControllerCtx }) {
  const {
    activeRackGuest,
    activeRackRoom,
    activeRateType,
    categories,
    checkInCancelConfirmTarget,
    closeRackCardImmediately,
    companyFolioConfirmOpen,
    companyFolioModal,
    computeActiveRatesMap,
    computeEarlyCheckOutPreview,
    dueWakeupAlerts,
    earlyCheckOutCollectionInput,
    earlyCheckOutTarget,
    eodCompletedPopup,
    eodReports,
    eodSyncError,
    eodSyncLog,
    errorPopup,
    folioInfoChoiceModal,
    folioViewChoiceModal,
    getCategoryName,
    handleAcknowledgeDueWakeups,
    handleConfirmCancelCheckIn,
    handleConfirmEarlyCheckOut,
    handleConfirmPhysicalStatusReason,
    handleConfirmReinstateCheckOut,
    handleConfirmSaveCompanyFolio,
    handleExecuteEndOfDay,
    handlePostUnusedNightsOnly,
    handleRevertRackOperationDraft,
    handleVoidRoomCharge,
    isCancellingCheckIn,
    isClosingDay,
    isEodModalOpen,
    isReinstatingCheckOut,
    isRevertingRackOperation,
    isRoomRequestModalOpen,
    isSavingCompanyFolio,
    isSubmittingEarlyCheckOut,
    isSubmittingPhysicalStatus,
    isWhatsappFeedOpen,
    moduleCounts,
    newReqDept,
    newReqText,
    newReqWakeupTime,
    nextBusinessDate,
    openCompanyFolioModal,
    openFolioInfoChoiceModal,
    physicalStatusReasonDraft,
    physicalStatusReasonError,
    physicalStatusReasonModal,
    rackCloseConfirm,
    rackModalRoomNumber,
    rackOperationDraft,
    receiptFolioScope,
    receiptHeaderMode,
    receiptModalRes,
    receiptSplitTarget,
    reinstateConfirmTarget,
    requestConfirmDialog,
    reservations,
    resolvedReservations,
    rooms,
    saveRoomNoteForRoom,
    setActiveModule,
    setCheckInCancelConfirmTarget,
    setCompanyFolioConfirmOpen,
    setCompanyFolioModal,
    setEarlyCheckOutCollectionInput,
    setEarlyCheckOutTarget,
    setEodCompletedPopup,
    setErrorPopup,
    setFolioInfoChoiceModal,
    setFolioViewChoiceModal,
    setIsEodModalOpen,
    setIsRoomRequestModalOpen,
    setIsWhatsappFeedOpen,
    setNewReqDept,
    setNewReqText,
    setNewReqWakeupTime,
    setPhysicalStatusReasonDraft,
    setPhysicalStatusReasonError,
    setPhysicalStatusReasonModal,
    setRackCloseConfirm,
    setReceiptFolioScope,
    setReceiptHeaderMode,
    setReceiptModalRes,
    setReceiptSplitTarget,
    setReinstateConfirmTarget,
    setRequestConfirmDialog,
    setVoidModalTarget,
    setVoidReasonDraft,
    systemToday,
    tcmbRatesTable,
    voidModalTarget,
    voidReasonDraft,
    whatsappGroupFeed,
    whatsappGroupPhone
  } = ctx;
  return (
    <>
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
    </>
  );
}
