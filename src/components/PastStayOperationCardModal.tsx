import React, { useMemo } from "react";
import {
  ArrowRightLeft,
  BedDouble,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Layers,
  Lock,
  MessageSquare,
  Printer,
  Receipt,
  Sparkles,
  StickyNote,
  Wrench,
  X,
} from "lucide-react";
import type {
  HotelRoom,
  Reservation,
  RoomCategory,
  RoomChangeLogEntry,
  RoomNoteEntry,
  RoomRequestDepartment,
  RoomStatusLogEntry,
} from "../App";
import type { FolioPrintScope } from "./GuestReceiptModal";
import {
  extractDailyRateDateISO,
  formatStayNightsLabel,
  getAccommodationTypeLabel,
  getDailyRateEntryOrderLabel,
  isDayUseAccommodation,
  normalizeAccommodationType,
} from "../types/pms";

export interface ArchivedRoomRequestRecord {
  id: string;
  roomNumber: string;
  reservationId: string;
  resCode: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  checkedOutAt: string;
  businessDate: string;
  teknikNotes: RoomNoteEntry[];
  hkNotes: RoomNoteEntry[];
  resepsiyonNotes: RoomNoteEntry[];
  archivedAtMs: number;
}

export interface PastStayOperationCardModalProps {
  reservation: Reservation | null;
  allPastStaysForRoom: Reservation[];
  rooms: HotelRoom[];
  categories: RoomCategory[];
  archivedRoomRequests: ArchivedRoomRequestRecord[];
  roomChangeLogs: RoomChangeLogEntry[];
  roomStatusLogs: RoomStatusLogEntry[];
  formatTrDate: (iso: string) => string;
  onSelectReservation: (res: Reservation) => void;
  onPrintFolio: (res: Reservation, scope: FolioPrintScope) => void;
  onOpenReservationCard: (res: Reservation) => void;
  onClose: () => void;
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

export default function PastStayOperationCardModal({
  reservation,
  allPastStaysForRoom,
  rooms,
  categories,
  archivedRoomRequests,
  roomChangeLogs,
  roomStatusLogs,
  formatTrDate,
  onSelectReservation,
  onPrintFolio,
  onOpenReservationCard,
  onClose,
}: PastStayOperationCardModalProps) {
  const categoryName = useMemo(() => {
    if (!reservation) return "";
    const rm = rooms.find((r) => r.roomNumber === reservation.roomNumber);
    const catId = rm?.categoryId || reservation.categoryId;
    return categories.find((c) => c.id === catId)?.name || catId || "Standart";
  }, [reservation, rooms, categories]);

  const stayArchivedRequests = useMemo(() => {
    if (!reservation) return [];
    const exact = archivedRoomRequests.filter(
      (a) =>
        (a.reservationId && a.reservationId === reservation.id) ||
        (a.resCode && a.resCode === reservation.resCode)
    );
    if (exact.length > 0) return exact;
    if (!reservation.roomNumber) return [];
    return archivedRoomRequests.filter(
      (a) =>
        a.roomNumber === reservation.roomNumber &&
        a.checkIn === reservation.checkIn &&
        a.checkOut === reservation.checkOut
    );
  }, [reservation, archivedRoomRequests]);

  const mergedNotes = useMemo(() => {
    const teknik: RoomNoteEntry[] = [];
    const hk: RoomNoteEntry[] = [];
    const resepsiyon: RoomNoteEntry[] = [];
    stayArchivedRequests.forEach((rec) => {
      teknik.push(...(rec.teknikNotes || []));
      hk.push(...(rec.hkNotes || []));
      resepsiyon.push(...(rec.resepsiyonNotes || []));
    });
    return {
      teknik: teknik.sort((a, b) => a.createdAt - b.createdAt),
      hk: hk.sort((a, b) => a.createdAt - b.createdAt),
      resepsiyon: resepsiyon.sort((a, b) => a.createdAt - b.createdAt),
    };
  }, [stayArchivedRequests]);

  const stayRoomChanges = useMemo(() => {
    if (!reservation) return [];
    return roomChangeLogs.filter(
      (l) => l.reservationId === reservation.id || l.resCode === reservation.resCode
    );
  }, [reservation, roomChangeLogs]);

  const stayRoomStatusLogs = useMemo(() => {
    if (!reservation?.roomNumber) return [];
    return roomStatusLogs
      .filter((l) => l.roomNumber === reservation.roomNumber)
      .slice(0, 12);
  }, [reservation, roomStatusLogs]);

  if (!reservation) return null;

  const extraEntries = reservation.extraCharges || [];
  const servicePosts = extraEntries.filter((c) => !c.isPayment && c.amount > 0);
  const paymentPosts = extraEntries.filter((c) => c.isPayment || c.amount < 0);
  const servicePostSum = servicePosts.reduce((sum, c) => sum + c.amount, 0);
  const remainingBalance = Math.max(
    0,
    reservation.totalAmount - reservation.paidAmount
  );

  const isDayUseStay = isDayUseAccommodation(reservation.accommodationType);
  const sortDailyEntries = <T,>(entries: [string, T][]): [string, T][] =>
    entries.sort(([a], [b]) => {
      const baseA = extractDailyRateDateISO(a);
      const baseB = extractDailyRateDateISO(b);
      if (baseA !== baseB) return baseA.localeCompare(baseB);
      const numA = a.includes("#") ? Number(a.split("#")[1]) || 1 : 1;
      const numB = b.includes("#") ? Number(b.split("#")[1]) || 1 : 1;
      return numA - numB;
    });
  const dailyRateEntries = sortDailyEntries(
    Object.entries(reservation.dailyRatesEUR || {}).filter(([dateISO]) => {
      const baseDate = extractDailyRateDateISO(dateISO);
      return (
        baseDate >= reservation.checkIn &&
        (isDayUseStay ? baseDate <= reservation.checkOut : baseDate < reservation.checkOut)
      );
    })
  );
  const fallbackDailyEntries =
    dailyRateEntries.length > 0
      ? dailyRateEntries
      : sortDailyEntries(Object.entries(reservation.dailyRatesEUR || {}));
  const totalEur = fallbackDailyEntries.reduce(
    (sum, [, val]) => sum + (Number(val) || 0),
    0
  );

  const renderArchivedNotesGroup = (
    title: string,
    dept: RoomRequestDepartment,
    icon: React.ReactNode,
    entries: RoomNoteEntry[]
  ) => {
    return (
      <div className="p-2.5 rounded-md bg-slate-100/90 border border-slate-200 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            {icon}
            <span>{title}</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-mono tabular-nums text-[10px] font-bold">
              {entries.length}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-slate-400">
            Salt Okunur
          </span>
        </div>

        {entries.length === 0 ? (
          <div className="text-[11px] text-slate-400 italic py-1">
            Bu departmana ait kayıtlı talep yok.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {entries.map((entry, idx) => (
              <div
                key={`${dept}-${entry.id}-${idx}`}
                className={`rounded-md border px-2 py-1.5 flex flex-col gap-1 ${
                  entry.solved
                    ? "bg-emerald-50/80 border-emerald-300 text-emerald-950"
                    : "bg-white/90 border-slate-200 text-slate-800"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0 flex-1">
                    {entry.solved ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0 mt-0.5">
                        #{idx + 1}
                      </span>
                    )}
                    <span className="text-xs font-semibold leading-snug break-words">
                      {entry.text}
                    </span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      entry.solved
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {entry.solved ? "SOLVED" : "ARŞİVLENDİ"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500">
                  <span>{formatNoteDateTimeTr(entry.createdAt)}</span>
                  {entry.solved && entry.solvedAt && (
                    <span className="text-emerald-700 font-semibold">
                      · Çözüldü: {formatNoteDateTimeTr(entry.solvedAt)}
                    </span>
                  )}
                  {entry.wakeupTime && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-bold text-[9px]">
                      <Clock className="w-2.5 h-2.5" />
                      <span>Uyandırma: {entry.wakeupTime}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Oda ${reservation.roomNumber || "—"} Deaktive Operasyon Kartı`}
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 no-print"
      onClick={onClose}
    >
      <div
        className="bg-slate-100 rounded-xl shadow-2xl border border-slate-300 w-full max-w-7xl max-h-[95vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — Deactivated Read-Only Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-800 text-white shrink-0 border-b border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-4 h-4 text-slate-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-bold text-sm tracking-wide truncate">
                ODA {reservation.roomNumber || "ATANMADI"} DEAKTİVE OPERASYON KARTI (HISTORY) —{" "}
                {categoryName}
              </h2>
              <p className="text-[11px] text-slate-300">
                Geçmiş Konaklama Kaydı · Salt Okunur Arşiv (Deaktive Edilmiş Kart)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold">
              <Lock className="w-3 h-3" />
              <span>DEAKTİVE / SALT OKUNUR</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-1 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* If room has multiple PAST stays, allow quick switching */}
        {allPastStaysForRoom.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-200/80 border-b border-slate-300 flex flex-wrap items-center gap-2 text-xs shrink-0">
            <span className="font-bold text-slate-700">
              Oda {reservation.roomNumber} Tüm Geçmiş Konaklamaları ({allPastStaysForRoom.length}):
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {allPastStaysForRoom.map((stay) => {
                const active = stay.id === reservation.id;
                return (
                  <button
                    key={stay.id}
                    type="button"
                    onClick={() => onSelectReservation(stay)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-slate-800 border-slate-900 text-white"
                        : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {stay.resCode} · {stay.firstName} {stay.lastName} ({formatTrDate(stay.checkIn)})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Body — 3-Column Deactivated Operation Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 flex-1 overflow-y-auto bg-slate-50 text-xs">
          {/* Sütun 1: Misafir, Oda Değişikliği, Arşivlenmiş Talepler & Oda Geçmişi */}
          <div className="lg:col-span-4 flex flex-col gap-3.5">
            {/* Misafir Bilgileri */}
            <div className="p-3.5 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-slate-500">
                    GEÇMİŞ KONAKLAYAN MİSAFİR (PAST)
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                    {reservation.firstName} {reservation.lastName} ({reservation.resCode})
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                    {formatTrDate(reservation.checkIn)} — {formatTrDate(reservation.checkOut)} (
                    {formatStayNightsLabel(reservation.nights, reservation.accommodationType)})
                    {normalizeAccommodationType(reservation.accommodationType) !== "NORMAL" && (
                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                        {getAccommodationTypeLabel(reservation.accommodationType)}
                      </span>
                    )}
                  </div>
                  {(reservation.checkedInAt || reservation.checkedOutAt) && (
                    <div className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                      {reservation.checkedInAt ? `Check-In: ${reservation.checkedInAt}` : ""}
                      {reservation.checkedInAt && reservation.checkedOutAt ? " · " : ""}
                      {reservation.checkedOutAt ? `Check-Out: ${reservation.checkedOutAt}` : ""}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenReservationCard(reservation)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] cursor-pointer shrink-0"
                >
                  <Eye className="w-3 h-3" />
                  <span>Rez. Kartı</span>
                </button>
              </div>

              {reservation.notes && (
                <div className="pt-2 border-t border-slate-100 flex items-start gap-1.5 text-[11px] text-slate-700">
                  <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-slate-900">Konaklama Notu:</strong>{" "}
                    {reservation.notes}
                  </span>
                </div>
              )}
            </div>

            {/* Oda Değişiklikleri */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <ArrowRightLeft className="w-3.5 h-3.5 text-slate-600" />
                  <span>ODA DEĞİŞİKLİKLERİ</span>
                </div>
                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-500">
                  {stayRoomChanges.length}
                </span>
              </div>
              {stayRoomChanges.length === 0 ? (
                <div className="text-[11px] text-slate-400 italic">
                  Bu konaklama sırasında oda değişikliği yapılmadı.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {stayRoomChanges.map((chg) => (
                    <div
                      key={chg.id}
                      className="p-2 rounded bg-slate-50 border border-slate-200 text-[11px] flex flex-col gap-0.5"
                    >
                      <div className="font-bold text-slate-900 font-mono tabular-nums">
                        Oda {chg.fromRoomNumber || "Havuz"} → Oda {chg.toRoomNumber}
                      </div>
                      <div className="text-slate-700">Neden: {chg.reason}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {chg.changedAt} · {chg.changedBy} ({chg.source})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Arşivlenmiş Departman Talepleri (TEKNİK, HK, RESEPSİYON) */}
            {renderArchivedNotesGroup(
              "TEKNİK NOTLARI (ARŞİV)",
              "teknik",
              <Wrench className="w-3.5 h-3.5 text-rose-600" />,
              mergedNotes.teknik
            )}
            {renderArchivedNotesGroup(
              "HK NOTLARI (ARŞİV)",
              "hk",
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />,
              mergedNotes.hk
            )}
            {renderArchivedNotesGroup(
              "RESEPSİYON NOTLARI (ARŞİV)",
              "resepsiyon",
              <MessageSquare className="w-3.5 h-3.5 text-sky-600" />,
              mergedNotes.resepsiyon
            )}

            {/* Oda Durum Değişiklik Geçmişi */}
            {stayRoomStatusLogs.length > 0 && (
              <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <BedDouble className="w-3.5 h-3.5 text-slate-600" />
                    <span>ODA DURUM LOGLARI (Oda {reservation.roomNumber})</span>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] font-bold text-slate-500">
                    {stayRoomStatusLogs.length}
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto flex flex-col gap-1">
                  {stayRoomStatusLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-2 py-1 rounded bg-slate-50 border border-slate-200 text-[11px] flex flex-col"
                    >
                      <span className="font-semibold text-slate-800">
                        {log.fromValue} → {log.toValue} · {log.actionLabel}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {log.timestamp} · {log.source}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Sütun 2: ÜST FOLYO (Deaktive / Salt Okunur) */}
          <div className="lg:col-span-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-slate-700 text-white font-extrabold text-xs uppercase tracking-wider">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-300" />
                <span>ÜST FOLYO (DEAKTİVE)</span>
              </div>
              <button
                type="button"
                onClick={() => onPrintFolio(reservation, "UPPER")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[10px] font-extrabold tracking-wide cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-slate-200" />
                <span>FOLYO YAZDIR</span>
              </button>
            </div>

            {/* Sabit Check-In Kuru */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-1.5 text-[11px] text-slate-700">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span>
                    Sabit Check-In Kuru (
                    {formatTrDate(
                      reservation.checkInRates?.lockedDate || reservation.checkIn
                    )}
                    )
                  </span>
                </span>
              </div>
              {reservation.checkInRates ? (
                <div className="font-mono font-bold tabular-nums text-slate-900">
                  EUR {reservation.checkInRates.EUR.toFixed(4)} · USD{" "}
                  {reservation.checkInRates.USD.toFixed(4)} · GBP{" "}
                  {reservation.checkInRates.GBP.toFixed(4)}
                </div>
              ) : (
                <div className="text-slate-500 italic">
                  Arşiv kaydında sabit kur detayı bulunmuyor.
                </div>
              )}
            </div>

            {/* Günlük Konaklama Ücretleri (Salt Okunur) */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800 text-xs">
                  GÜNLÜK KONAKLAMA ÜCRETLERİ (EURO €)
                </span>
                <span className="text-[11px] font-mono tabular-nums font-bold text-slate-700">
                  Toplam: {totalEur.toLocaleString("tr-TR")} €
                </span>
              </div>
              {fallbackDailyEntries.length === 0 ? (
                <div className="text-[11px] text-slate-400 italic py-2 text-center">
                  Günlük oda ücreti kaydı bulunmuyor.
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                  {fallbackDailyEntries.map(([dateISO, val], idx) => {
                    const displayDate = extractDailyRateDateISO(dateISO);
                    const entryLabel = getDailyRateEntryOrderLabel(
                      dateISO,
                      idx,
                      isDayUseStay
                    );
                    return (
                      <div
                        key={dateISO}
                        className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200"
                      >
                        <div className="flex flex-col">
                          <span className="font-semibold text-slate-800 text-[11px]">
                            {entryLabel} ({formatTrDate(displayDate)})
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {dateISO}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-900 text-xs">
                          {(Number(val) || 0).toLocaleString("tr-TR")} €
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Check-In Günü Ön Ödeme (Salt Okunur) */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-1.5">
              <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>CHECK-IN GÜNÜ ÖN ÖDEME</span>
              </div>
              {reservation.checkInPayment ? (
                <div className="text-xs text-slate-700 flex flex-col gap-0.5 font-mono tabular-nums">
                  <span className="font-bold text-slate-900">
                    {reservation.checkInPayment.amount.toLocaleString("tr-TR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    {reservation.checkInPayment.currency} ={" "}
                    {reservation.checkInPayment.tlAmount.toLocaleString("tr-TR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    TL
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Kur: {reservation.checkInPayment.lockedRate.toFixed(4)} ·{" "}
                    {reservation.checkInPayment.savedAt} ({reservation.checkInPayment.savedBy})
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 italic">
                  Check-In günü ön ödeme kaydı bulunmuyor.
                </div>
              )}
            </div>
          </div>

          {/* Sütun 3: ALT FOLYO (Deaktive / Salt Okunur) */}
          <div className="lg:col-span-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-slate-700 text-white font-extrabold text-xs uppercase tracking-wider">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-slate-300" />
                <span>ALT FOLYO (DEAKTİVE)</span>
              </div>
              <button
                type="button"
                onClick={() => onPrintFolio(reservation, "LOWER")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[10px] font-extrabold tracking-wide cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-slate-200" />
                <span>FOLYO YAZDIR</span>
              </button>
            </div>

            {/* Finansal Özet */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="font-extrabold text-slate-800">
                KONAKLAMA FİNANSAL ÖZETİ
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-500 font-semibold">
                    TOPLAM TUTAR
                  </div>
                  <div className="font-mono tabular-nums font-bold text-slate-900 mt-0.5">
                    {reservation.totalAmount.toLocaleString("tr-TR")} TL
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-500 font-semibold">
                    TAHSİL EDİLEN
                  </div>
                  <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                    {reservation.paidAmount.toLocaleString("tr-TR")} TL
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[10px] text-slate-500 font-semibold">
                    KALAN BAKİYE
                  </div>
                  <div
                    className={`font-mono tabular-nums font-bold mt-0.5 ${
                      remainingBalance > 0 ? "text-rose-700" : "text-slate-900"
                    }`}
                  >
                    {remainingBalance.toLocaleString("tr-TR")} TL
                  </div>
                </div>
              </div>
            </div>

            {/* İşlenmiş Postlar (Hizmet & Harcama) */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800">
                  POSTLAR (HİZMET &amp; HARCAMA) ({servicePosts.length})
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-700">
                  +{servicePostSum.toLocaleString("tr-TR")} TL
                </span>
              </div>
              {servicePosts.length === 0 ? (
                <div className="text-[11px] text-slate-400 italic py-2 text-center">
                  Konaklama boyunca ekstra hizmet/harcama post edilmedi.
                </div>
              ) : (
                <div className="max-h-52 overflow-y-auto flex flex-col gap-1.5">
                  {servicePosts.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {entry.serviceNote}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {entry.postedAt} · {entry.postedBy}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-extrabold text-slate-900 shrink-0">
                        +{entry.amount.toLocaleString("tr-TR")} TL
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ek Tahsilat Kayıtları */}
            <div className="p-3 rounded-md bg-white border border-slate-200 flex flex-col gap-2">
              <div className="font-extrabold text-slate-800">
                EK ÖDEME / TAHSİLAT KAYITLARI ({paymentPosts.length})
              </div>
              {paymentPosts.length === 0 ? (
                <div className="text-[11px] text-slate-400 italic">
                  Alt folyo ek ödeme hareketi bulunmuyor.
                </div>
              ) : (
                <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5">
                  {paymentPosts.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {entry.serviceNote}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {entry.postedAt} · {entry.postedBy}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                        {entry.amount.toLocaleString("tr-TR")} TL
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-white border-t border-slate-200 shrink-0">
          <span className="text-[11px] font-medium text-slate-500">
            Bu operasyon kartı geçmiş konaklama kaydıdır (Deaktive). Tüm alanlar salt okunur moddadır.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer"
          >
            KAPAT
          </button>
        </div>
      </div>
    </div>
  );
}
