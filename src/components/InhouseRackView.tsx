import { usePmsTheme } from "./ThemeContext";
import { RACK_STATUS_STYLES } from "../utils/pmsBootstrap";
import type { PmsControllerCtx } from "../hooks/useDecamondoPmsController";


import {
  Search,
  ArrowUpDown,
  X,
  Check,
  Grid,
  CheckCircle2,
  Clock,
  Sparkles,
  Wrench,
  MessageSquare,
  Ban,
  ShieldCheck,
  History,
  Lock,
  Unlock,
  Receipt,
  Moon,
  AlertTriangle
} from "lucide-react";



import ShiftHandoverModule from "../components/ShiftHandoverModule";
import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  isDayUseAccommodation
} from "../types/pms";
import {
  Globe,
  Crown
} from "lucide-react";

// ============================================================================


import {
  useDecamondoPmsController
} from "../hooks/useDecamondoPmsController";
import {
  type RackDisplayStatus,
  type HotelRoom,
  type PaymentCurrency,
  PAYMENT_CURRENCY_LABELS,
  formatForeignCurrencyValue,
  formatTrDate,
  renderAccommodationTypeBadge
} from "../App";

export function InhouseRackView({ ctx }: { ctx: PmsControllerCtx }) {
  const { tokens } = usePmsTheme();
  const {
    activeInhouseRoomRequests,
    activeModule,
    categories,
    currentUser,
    currentUserRole,
    dismissedTeknikAlertSig,
    dragOverRoomNumber,
    draggedInhouseResId,
    getCategoryBadgeCode,
    getCategoryName,
    getEffectiveCheckInRatesForRes,
    getRackDisplayStatus,
    guestProfiles,
    handleDropInhouseRackRoomChange,
    handleOpenRackCard,
    handleSaveRackCheckInPayment,
    handleSaveShiftReconciliation,
    handleAddShiftNote,
    handleToggleShiftNoteCompleted,
    shiftNotesList,
    handleToggleRoomDirty,
    handleToggleRoomLock,
    onlyDirtyRack,
    onlyLockedRack,
    onlyOverdueTeknikRack,
    openRoomPhysicalStatusModal,
    overdueTeknikAlerts,
    overdueTeknikRoomsMap,
    overdueTeknikSig,
    rackFilter,
    rackPaymentDrafts,
    rackSearchQuery,
    rackSortBy,
    rackStats,
    reservations,
    resolvedReservations,
    roomRequests,
    roomStatusLogs,
    rooms,
    savingRackPaymentId,
    setDismissedTeknikAlertSig,
    setDragOverRoomNumber,
    setDraggedInhouseResId,
    setHistoryPanelRoomNumber,
    setOnlyDirtyRack,
    setOnlyLockedRack,
    setOnlyOverdueTeknikRack,
    setRackFilter,
    setRackPaymentDrafts,
    setRackSearchQuery,
    setRackSortBy,
    shiftReconciliations,
    systemToday
  } = ctx;
  return (
    <>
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
                        const isOutOfOrderOrClosed = room.physicalStatus === "OUT_OF_ORDER" || room.physicalStatus === "OUT_OF_SERVICE" || room.physicalStatus === "CLOSED_TO_SALES" || Boolean(room.isDirty);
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
            shiftNotesList={shiftNotesList}
            onAddShiftNote={handleAddShiftNote}
            onToggleShiftNoteCompleted={handleToggleShiftNoteCompleted}
          />
        )}

    </>
  );
}
