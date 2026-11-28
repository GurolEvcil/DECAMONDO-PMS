import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  BedDouble,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Pencil,
  Printer,
  Search,
  Sparkles,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  normalizeCategoryId,
  type HotelRoom,
  type Reservation,
  type RoomCategory,
  type RoomChangeLogEntry,
  type RoomRequests,
} from "../App";

export type SharedHkReportKey =
  | "HOUSEKEEPING"
  | "VACANT_ROOMS"
  | "DIRTY_ROOMS"
  | "INHOUSE_ROOMS"
  | "ROOM_CHANGES"
  | "OOO";

export type InhouseRoomQuickFilter = "ALL" | "DIRTY" | "CLEAN" | "WITH_NOTES";

export interface SharedReportDefinition {
  key: SharedHkReportKey;
  label: string;
  title: string;
}

export const SHARED_HK_REPORT_DEFINITIONS: SharedReportDefinition[] = [
  {
    key: "HOUSEKEEPING",
    label: "Housekeeping · Oda Durumu",
    title: "Housekeeping · Oda Durumu",
  },
  {
    key: "VACANT_ROOMS",
    label: "Boş Oda Listesi",
    title: "Boş Oda Listesi",
  },
  {
    key: "DIRTY_ROOMS",
    label: "Kirli Oda Listesi",
    title: "Kirli Oda Listesi",
  },
  {
    key: "INHOUSE_ROOMS",
    label: "Aktif Konaklayan Odalar (In-House)",
    title: "Aktif Konaklayan Odalar (In-House)",
  },
  {
    key: "ROOM_CHANGES",
    label: "Room Changes · Oda Değişikliği Raporu",
    title: "Room Changes · Oda Değişikliği Raporu",
  },
  {
    key: "OOO",
    label: "Out of Order · Arızalı / Satışa Kapalı Odalar",
    title: "Out of Order · Arızalı / Satışa Kapalı Odalar",
  },
];

export function defaultFormatTrDate(iso: string): string {
  if (!iso || !iso.includes("-")) return iso || "—";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

export function resolveRoomChangeIsoDate(item: RoomChangeLogEntry): string | null {
  const rawBusiness = (item.businessDate || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawBusiness)) {
    return rawBusiness;
  }
  const isoBizMatch = rawBusiness.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoBizMatch) return isoBizMatch[1];
  const trBizMatch = rawBusiness.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
  if (trBizMatch) return `${trBizMatch[3]}-${trBizMatch[2]}-${trBizMatch[1]}`;

  const rawChangedAt = (item.changedAt || "").trim();
  const isoChangedMatch = rawChangedAt.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoChangedMatch) return isoChangedMatch[1];
  const trChangedMatch = rawChangedAt.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
  if (trChangedMatch) return `${trChangedMatch[3]}-${trChangedMatch[2]}-${trChangedMatch[1]}`;

  return null;
}

export function escapeReportHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface HousekeepingDataRow {
  roomNumber: string;
  floor: number;
  categoryName: string;
  status: string;
  guestName: string;
  notes: string;
}

export interface VacantRoomReportRow {
  roomNumber: string;
  floor: number;
  categoryCode: string;
  categoryName: string;
  isDirty: boolean;
  cleanlinessLabel: "TEMİZ" | "KİRLİ";
  nextArrivalDate: string | null;
  nextArrivalGuest: string | null;
  nextArrivalResCode: string | null;
  nextArrivalIsToday: boolean;
  nextArrivalDisplay: string;
  openHkNote: string;
}

export interface DirtyRoomReportRow {
  roomNumber: string;
  floor: number;
  categoryCode: string;
  categoryName: string;
  occupancyStatus:
    | "BOŞ - Check-Out Sonrası"
    | "INHOUSE (Dolu Oda)"
    | "DUE OUT"
    | "OOO";
  isStayover: boolean;
  priorityType: "URGENT_ARRIVAL" | "NORMAL";
  priorityLabel: string;
  isUrgent: boolean;
  hasTodayArrival: boolean;
  guestPrimary: string;
  timeOrDateDetail: string;
  guestAndTimeInfo: string;
  openHkNote: string;
}

export interface OooReportRow {
  roomNumber: string;
  floor: number;
  categoryName: string;
  physicalStatus: string;
  technicalNote: string;
  notes: string;
}

export interface InhouseRoomHkNoteItem {
  id: string;
  text: string;
  createdAt?: number;
  timeLabel: string;
}

export interface InhouseRoomReportRow {
  roomNumber: string;
  floor: number;
  categoryCode: string;
  categoryName: string;
  isDirty: boolean;
  cleanlinessLabel: "KİRLİ" | "TEMİZ";
  guestCount: number;
  guestCountLabel: string;
  extraBedCount: number;
  babyCotCount: number;
  bedSetupSummary: string;
  checkIn: string;
  checkOut: string;
  isDueOutToday: boolean;
  openHkNotes: InhouseRoomHkNoteItem[];
  openHkNotesText: string;
}

function parseBedSettingCount(value: number | boolean | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  }
  if (value === true) return 1;
  return 0;
}

function formatNoteTimeLabel(createdAt?: number): string {
  if (typeof createdAt !== "number" || !Number.isFinite(createdAt) || createdAt <= 0) {
    return "";
  }
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(createdAt));
  } catch {
    return "";
  }
}

export function filterInhouseRoomsRows(
  rows: InhouseRoomReportRow[],
  filter: InhouseRoomQuickFilter = "ALL"
): InhouseRoomReportRow[] {
  if (filter === "DIRTY") return rows.filter((r) => r.isDirty);
  if (filter === "CLEAN") return rows.filter((r) => !r.isDirty);
  if (filter === "WITH_NOTES") return rows.filter((r) => r.openHkNotes.length > 0);
  return rows;
}

export interface UseSharedHkReportsParams {
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, RoomRequests>;
  roomChangeLogs?: RoomChangeLogEntry[];
  systemToday: string;
  selectedDate: string;
  formatTrDate?: (iso: string) => string;
  roomChangeSearch: string;
}

export function useSharedHkReportsData({
  rooms,
  reservations,
  categories,
  roomRequests,
  roomChangeLogs = [],
  systemToday,
  selectedDate,
  formatTrDate = defaultFormatTrDate,
  roomChangeSearch,
}: UseSharedHkReportsParams) {
  const getCategoryName = useMemo(() => {
    return (catId: string) => {
      const normalized = normalizeCategoryId(catId, categories);
      return categories.find((c) => c.id === normalized)?.name || catId;
    };
  }, [categories]);

  const getActiveHkNote = useMemo(() => {
    return (roomNumber: string): string => {
      const reqs = roomRequests[roomNumber];
      if (!reqs) return "";
      if (Array.isArray(reqs.hkNotes)) {
        return reqs.hkNotes
          .filter((n) => !n.solved && n.text.trim())
          .map((n) => n.text.trim())
          .join(" · ");
      }
      return (reqs.hk || "").trim();
    };
  }, [roomRequests]);

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.lifecycle !== "PAST"),
    [reservations]
  );

  const pastReservationIds = useMemo(
    () => new Set(reservations.filter((r) => r.lifecycle === "PAST").map((r) => r.id)),
    [reservations]
  );

  // 1. Housekeeping · Oda Durumu
  const housekeepingData = useMemo<HousekeepingDataRow[]>(() => {
    return rooms.map((room) => {
      const activeRes = activeReservations.find(
        (r) => r.roomNumber === room.roomNumber && r.lifecycle === "INHOUSE"
      );
      const reqs = roomRequests[room.roomNumber];
      let hkStatus = "Boş Temiz";
      if (
        room.physicalStatus === "OUT_OF_ORDER" ||
        room.physicalStatus === "CLOSED_TO_SALES"
      ) {
        hkStatus = "Arızalı / Kapalı";
      } else if (activeRes) {
        hkStatus = "Dolu";
      } else if (room.isDirty) {
        hkStatus = "Boş Kirli";
      } else {
        hkStatus = "Kontrol Edildi / Boş Temiz";
      }
      return {
        roomNumber: room.roomNumber,
        floor: room.floor,
        categoryName: getCategoryName(room.categoryId),
        status: hkStatus,
        guestName: activeRes ? `${activeRes.firstName} ${activeRes.lastName}` : "—",
        notes: reqs?.hk || reqs?.resepsiyon || activeRes?.notes || "—",
      };
    });
  }, [rooms, activeReservations, roomRequests, getCategoryName]);

  // 2. Boş Oda Listesi
  const vacantRoomsData = useMemo<VacantRoomReportRow[]>(() => {
    return [...rooms]
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true }))
      .filter((room) => {
        if (room.physicalStatus !== "AVAILABLE") return false;
        const hasInhouse = activeReservations.some(
          (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
        );
        return !hasInhouse;
      })
      .map((room) => {
        const categoryCode = normalizeCategoryId(room.categoryId, categories);
        const categoryName = getCategoryName(room.categoryId);
        const isDirty = Boolean(room.isDirty);

        const upcomingArrivals = activeReservations
          .filter(
            (r) =>
              r.lifecycle === "CONFIRMED" &&
              r.roomNumber === room.roomNumber &&
              r.checkIn >= systemToday
          )
          .sort((a, b) => a.checkIn.localeCompare(b.checkIn));

        const nextArrival = upcomingArrivals[0] || null;
        const nextArrivalGuest = nextArrival
          ? `${nextArrival.firstName} ${nextArrival.lastName}`.trim()
          : null;
        const openHkNote = getActiveHkNote(room.roomNumber);

        return {
          roomNumber: room.roomNumber,
          floor: room.floor,
          categoryCode,
          categoryName,
          isDirty,
          cleanlinessLabel: isDirty ? "KİRLİ" : "TEMİZ",
          nextArrivalDate: nextArrival ? nextArrival.checkIn : null,
          nextArrivalGuest,
          nextArrivalResCode: nextArrival ? nextArrival.resCode : null,
          nextArrivalIsToday: Boolean(nextArrival && nextArrival.checkIn === systemToday),
          nextArrivalDisplay: nextArrival
            ? `${formatTrDate(nextArrival.checkIn)} · ${nextArrivalGuest}`
            : "Müsait",
          openHkNote: openHkNote || "—",
        };
      });
  }, [
    rooms,
    activeReservations,
    categories,
    getCategoryName,
    getActiveHkNote,
    systemToday,
    formatTrDate,
  ]);

  const vacantRoomsStats = useMemo(() => {
    const total = vacantRoomsData.length;
    const cleanReady = vacantRoomsData.filter((r) => !r.isDirty).length;
    const dirty = vacantRoomsData.filter((r) => r.isDirty).length;
    return { total, cleanReady, dirty };
  }, [vacantRoomsData]);

  // 3. Kirli Oda Listesi
  const dirtyRoomsData = useMemo<DirtyRoomReportRow[]>(() => {
    return [...rooms]
      .filter((room) => Boolean(room.isDirty))
      .map((room) => {
        const categoryCode = normalizeCategoryId(room.categoryId, categories);
        const categoryName = getCategoryName(room.categoryId);

        const inhouseRes = activeReservations.find(
          (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
        );
        const todayArrivalRes = activeReservations.find(
          (r) =>
            r.lifecycle === "CONFIRMED" &&
            r.roomNumber === room.roomNumber &&
            r.checkIn === systemToday
        );
        const todayCheckedOutRes = !inhouseRes
          ? activeReservations.find(
              (r) =>
                r.lifecycle === "CHECKED_OUT" &&
                r.roomNumber === room.roomNumber &&
                r.checkOut === systemToday
            )
          : undefined;

        const isOoo =
          room.physicalStatus === "OUT_OF_ORDER" ||
          room.physicalStatus === "CLOSED_TO_SALES";

        let occupancyStatus: DirtyRoomReportRow["occupancyStatus"] =
          "BOŞ - Check-Out Sonrası";

        if (isOoo) {
          occupancyStatus = "OOO";
        } else if (inhouseRes) {
          occupancyStatus =
            inhouseRes.checkOut <= systemToday ? "DUE OUT" : "INHOUSE (Dolu Oda)";
        }

        const hasTodayArrival = Boolean(todayArrivalRes);
        const isUrgent = hasTodayArrival;

        let priorityType: DirtyRoomReportRow["priorityType"] = "NORMAL";
        let priorityLabel = "Normal";
        if (hasTodayArrival) {
          priorityType = "URGENT_ARRIVAL";
          priorityLabel = "ACİL - Giriş Bekliyor";
        }

        const checkedOutAt = room.lastCheckedOutAt || todayCheckedOutRes?.checkedOutAt || "";
        const checkedOutGuest =
          room.lastCheckedOutGuest ||
          (todayCheckedOutRes
            ? `${todayCheckedOutRes.firstName} ${todayCheckedOutRes.lastName}`.trim()
            : "");

        let guestPrimary = "—";
        let timeOrDateDetail = "";

        if (inhouseRes) {
          guestPrimary = `${inhouseRes.firstName} ${inhouseRes.lastName}`.trim();
          timeOrDateDetail = `Çıkış: ${formatTrDate(inhouseRes.checkOut)}${
            inhouseRes.checkOut <= systemToday ? " (Bugün Due Out)" : ""
          }`;
        } else if (todayArrivalRes) {
          const arrivalName = `${todayArrivalRes.firstName} ${todayArrivalRes.lastName}`.trim();
          guestPrimary = `Gelen: ${arrivalName}`;
          timeOrDateDetail =
            checkedOutAt || checkedOutGuest
              ? `Bugün Giriş · Çıkan: ${checkedOutGuest || "—"} (${checkedOutAt || "Check-Out"})`
              : `Bugün Giriş Bekliyor (${formatTrDate(todayArrivalRes.checkIn)})`;
        } else if (checkedOutGuest || checkedOutAt) {
          guestPrimary = checkedOutGuest || "Check-Out Yapıldı";
          timeOrDateDetail = checkedOutAt ? `Çıkış Saati: ${checkedOutAt}` : "Bugün Check-Out";
        } else if (isOoo && room.physicalStatusReason) {
          guestPrimary = "Teknik / Bakım";
          timeOrDateDetail = room.physicalStatusReason;
        }

        const guestAndTimeInfo = timeOrDateDetail
          ? `${guestPrimary} (${timeOrDateDetail})`
          : guestPrimary;

        const openHkNote = getActiveHkNote(room.roomNumber) || "—";

        return {
          roomNumber: room.roomNumber,
          floor: room.floor,
          categoryCode,
          categoryName,
          occupancyStatus,
          isStayover: Boolean(inhouseRes) && inhouseRes!.checkOut > systemToday,
          priorityType,
          priorityLabel,
          isUrgent,
          hasTodayArrival,
          guestPrimary,
          timeOrDateDetail,
          guestAndTimeInfo,
          openHkNote,
        };
      })
      .sort((a, b) => {
        if (a.isUrgent !== b.isUrgent) return a.isUrgent ? -1 : 1;
        if (a.hasTodayArrival !== b.hasTodayArrival) return a.hasTodayArrival ? -1 : 1;
        return a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true });
      });
  }, [
    rooms,
    activeReservations,
    categories,
    getCategoryName,
    getActiveHkNote,
    systemToday,
    formatTrDate,
  ]);

  const dirtyRoomsStats = useMemo(() => {
    const total = dirtyRoomsData.length;
    const urgent = dirtyRoomsData.filter((r) => r.isUrgent).length;
    const stayover = dirtyRoomsData.filter((r) => r.isStayover).length;
    return { total, urgent, stayover };
  }, [dirtyRoomsData]);

  // 4. Out of Order / Arızalı Odalar
  const oooData = useMemo<OooReportRow[]>(() => {
    return rooms
      .filter((room) => {
        const reqs = roomRequests[room.roomNumber];
        return (
          room.physicalStatus === "OUT_OF_ORDER" ||
          room.physicalStatus === "CLOSED_TO_SALES" ||
          Boolean(reqs?.teknik)
        );
      })
      .map((room) => {
        const reqs = roomRequests[room.roomNumber];
        return {
          roomNumber: room.roomNumber,
          floor: room.floor,
          categoryName: getCategoryName(room.categoryId),
          physicalStatus: room.physicalStatus,
          technicalNote:
            reqs?.teknik ||
            room.physicalStatusReason ||
            "Teknik arıza / bakım bildirimi bulunmuyor.",
          notes: reqs?.resepsiyon || "—",
        };
      });
  }, [rooms, roomRequests, getCategoryName]);

  // 5. Room Changes (Aktif günde PAST hariç, yalnızca seçili tarihe göre)
  const roomChangesFilteredData = useMemo(() => {
    const q = roomChangeSearch.trim().toLocaleLowerCase("tr-TR");
    const targetDate = selectedDate || systemToday;
    return [...roomChangeLogs]
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .filter((item) => {
        if (
          targetDate === systemToday &&
          (item.lifecycle === "PAST" || pastReservationIds.has(item.reservationId))
        ) {
          return false;
        }
        if (resolveRoomChangeIsoDate(item) !== targetDate) {
          return false;
        }
        if (q) {
          const hay = [
            item.reservationId,
            item.resCode,
            item.guestName,
            item.fromRoomNumber,
            item.toRoomNumber,
            item.reason,
            item.source,
            item.changedBy,
          ]
            .join(" ")
            .toLocaleLowerCase("tr-TR");
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [roomChangeLogs, pastReservationIds, selectedDate, systemToday, roomChangeSearch]);

  const roomChangesStats = useMemo(() => {
    const total = roomChangesFilteredData.length;
    const categoryChanged = roomChangesFilteredData.filter(
      (i) => i.fromCategoryId && i.toCategoryId && i.fromCategoryId !== i.toCategoryId
    ).length;
    const techOrHk = roomChangesFilteredData.filter((i) => {
      const r = i.reason.toLocaleLowerCase("tr-TR");
      return (
        r.includes("teknik") ||
        r.includes("arıza") ||
        r.includes("kirli") ||
        r.includes("temizlik") ||
        r.includes("ooo")
      );
    }).length;
    return { total, categoryChanged, techOrHk };
  }, [roomChangesFilteredData]);

  // 6. Aktif Konaklayan Odalar (In-House)
  const inhouseRoomsData = useMemo<InhouseRoomReportRow[]>(() => {
    const roomByNumber = new Map<string, HotelRoom>();
    rooms.forEach((rm) => {
      roomByNumber.set(rm.roomNumber, rm);
    });

    return activeReservations
      .filter((r) => r.lifecycle === "INHOUSE" && Boolean(r.roomNumber))
      .map((res) => {
        const roomNumber = res.roomNumber as string;
        const room = roomByNumber.get(roomNumber);
        const rawCategoryId = room?.categoryId || res.categoryId || "";
        const categoryCode = normalizeCategoryId(rawCategoryId, categories);
        const categoryName = getCategoryName(rawCategoryId);
        const isDirty = Boolean(room?.isDirty);
        const guestCount = Array.isArray(res.guests) ? res.guests.length : 0;
        const extraBedCount = Math.max(
          parseBedSettingCount(res.extraBed),
          parseBedSettingCount(room?.extraBed)
        );
        const babyCotCount = Math.max(
          parseBedSettingCount(res.babyCot),
          parseBedSettingCount(room?.babyCot)
        );

        let bedSetupSummary = "—";
        if (extraBedCount > 0 && babyCotCount > 0) {
          bedSetupSummary =
            extraBedCount === 1 && babyCotCount === 1
              ? "Ek Yatak + Baby Cot"
              : `Ek Yatak (${extraBedCount}) + Baby Cot (${babyCotCount})`;
        } else if (extraBedCount > 0) {
          bedSetupSummary = `Ek Yatak (${extraBedCount})`;
        } else if (babyCotCount > 0) {
          bedSetupSummary = `Baby Cot (${babyCotCount})`;
        }

        const reqs = roomRequests[roomNumber];
        const openHkNotes: InhouseRoomHkNoteItem[] = [];
        if (reqs && Array.isArray(reqs.hkNotes)) {
          reqs.hkNotes.forEach((n) => {
            const noteStatus = (n as { status?: string }).status;
            if (
              !n.solved &&
              noteStatus !== "RESOLVED" &&
              noteStatus !== "SOLVED" &&
              n.text &&
              n.text.trim()
            ) {
              openHkNotes.push({
                id: n.id,
                text: n.text.trim(),
                createdAt: n.createdAt,
                timeLabel: formatNoteTimeLabel(n.createdAt),
              });
            }
          });
        } else if (reqs && (reqs.hk || "").trim()) {
          openHkNotes.push({
            id: `legacy-hk-${roomNumber}`,
            text: reqs.hk.trim(),
            timeLabel: "",
          });
        }

        const openHkNotesText =
          openHkNotes.length > 0
            ? openHkNotes
                .map((n) => (n.timeLabel ? `[${n.timeLabel}] ${n.text}` : n.text))
                .join(" | ")
            : "—";

        const cleanlinessLabel: InhouseRoomReportRow["cleanlinessLabel"] = isDirty
          ? "KİRLİ"
          : "TEMİZ";

        return {
          roomNumber,
          floor: room?.floor ?? 1,
          categoryCode,
          categoryName,
          isDirty,
          cleanlinessLabel,
          guestCount,
          guestCountLabel: `${guestCount} konaklayan`,
          extraBedCount,
          babyCotCount,
          bedSetupSummary,
          checkIn: res.checkIn,
          checkOut: res.checkOut,
          isDueOutToday: Boolean(res.checkOut && res.checkOut <= systemToday),
          openHkNotes,
          openHkNotesText,
        };
      })
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true }));
  }, [rooms, activeReservations, categories, getCategoryName, roomRequests, systemToday]);

  const inhouseRoomsStats = useMemo(() => {
    const total = inhouseRoomsData.length;
    const clean = inhouseRoomsData.filter((r) => !r.isDirty).length;
    const dirty = inhouseRoomsData.filter((r) => r.isDirty).length;
    const withNotes = inhouseRoomsData.filter((r) => r.openHkNotes.length > 0).length;
    const totalGuests = inhouseRoomsData.reduce((sum, r) => sum + r.guestCount, 0);
    const extraBedTotal = inhouseRoomsData.reduce((sum, r) => sum + r.extraBedCount, 0);
    const babyCotTotal = inhouseRoomsData.reduce((sum, r) => sum + r.babyCotCount, 0);
    const extraBedOrCotTotal = extraBedTotal + babyCotTotal;
    return {
      total,
      clean,
      dirty,
      withNotes,
      totalGuests,
      extraBedTotal,
      babyCotTotal,
      extraBedOrCotTotal,
    };
  }, [inhouseRoomsData]);

  return {
    getCategoryName,
    activeReservations,
    pastReservationIds,
    housekeepingData,
    vacantRoomsData,
    vacantRoomsStats,
    dirtyRoomsData,
    dirtyRoomsStats,
    inhouseRoomsData,
    inhouseRoomsStats,
    oooData,
    roomChangesFilteredData,
    roomChangesStats,
  };
}

export type SharedHkReportsDataBundle = ReturnType<typeof useSharedHkReportsData>;

export function buildSharedReportPrintSection(params: {
  reportKey: SharedHkReportKey;
  data: SharedHkReportsDataBundle;
  selectedDate: string;
  systemToday?: string;
  formatTrDate: (iso: string) => string;
  inhouseFilter?: InhouseRoomQuickFilter;
}): {
  title: string;
  summaryHtml: string;
  customTheadHtml: string;
  rowsHtml: string;
} {
  const { reportKey, data, selectedDate, systemToday, formatTrDate, inhouseFilter = "ALL" } = params;
  const def = SHARED_HK_REPORT_DEFINITIONS.find((d) => d.key === reportKey);
  const title = def?.title || reportKey;

  if (reportKey === "HOUSEKEEPING") {
    return {
      title,
      summaryHtml: "",
      customTheadHtml: `
        <tr>
          <th>#</th>
          <th>Oda</th>
          <th>Kategori</th>
          <th>Durum</th>
          <th>Konaklayan Misafir</th>
          <th>Notlar</th>
        </tr>
      `,
      rowsHtml: data.housekeepingData
        .map(
          (item, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>Oda ${escapeReportHtml(item.roomNumber)}</strong> (${item.floor}. Kat)</td>
            <td>${escapeReportHtml(item.categoryName)}</td>
            <td><span style="font-weight:bold; color: ${
              item.status.includes("Dolu")
                ? "#0284c7"
                : item.status.includes("Arızalı")
                  ? "#dc2626"
                  : "#16a34a"
            };">${escapeReportHtml(item.status)}</span></td>
            <td>${escapeReportHtml(item.guestName)}</td>
            <td>${escapeReportHtml(item.notes)}</td>
          </tr>
        `
        )
        .join(""),
    };
  }

  if (reportKey === "VACANT_ROOMS") {
    return {
      title,
      summaryHtml: `
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:14px;">
          <div style="border:1px solid #cbd5e1; background:#f8fafc; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#64748b; font-weight:bold; text-transform:uppercase;">Toplam Boş Oda</div>
            <div style="font-size:16px; font-weight:bold; color:#0f172a; margin-top:4px;">${data.vacantRoomsStats.total}</div>
          </div>
          <div style="border:1px solid #a7f3d0; background:#ecfdf5; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#047857; font-weight:bold; text-transform:uppercase;">Boş &amp; Temiz (Satışa Hazır)</div>
            <div style="font-size:16px; font-weight:bold; color:#047857; margin-top:4px;">${data.vacantRoomsStats.cleanReady}</div>
          </div>
          <div style="border:1px solid #fecaca; background:#fef2f2; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#b91c1c; font-weight:bold; text-transform:uppercase;">Boş &amp; Kirli</div>
            <div style="font-size:16px; font-weight:bold; color:#b91c1c; margin-top:4px;">${data.vacantRoomsStats.dirty}</div>
          </div>
        </div>
      `,
      customTheadHtml: `
        <tr>
          <th>#</th>
          <th>Oda No &amp; Kat</th>
          <th>Oda Tipi / Kategori</th>
          <th>Temizlik Durumu</th>
          <th>Gelecek İlk Giriş (Next Arrival)</th>
          <th>Açık HK Notu</th>
        </tr>
      `,
      rowsHtml:
        data.vacantRoomsData.length === 0
          ? `<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">Şu anda satışa uygun boş oda bulunmuyor.</td></tr>`
          : data.vacantRoomsData
              .map(
                (item, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>Oda ${escapeReportHtml(item.roomNumber)}</strong><br/><span style="font-size:11px; color:#64748b;">${item.floor}. Kat</span></td>
            <td><strong>${escapeReportHtml(item.categoryCode)}</strong><br/><span style="font-size:11px; color:#475569;">${escapeReportHtml(item.categoryName)}</span></td>
            <td><span style="font-weight:bold; color:${item.isDirty ? "#dc2626" : "#059669"};">${item.cleanlinessLabel}</span></td>
            <td>${
              item.nextArrivalDate
                ? `<strong>${escapeReportHtml(formatTrDate(item.nextArrivalDate))}</strong><br/><span style="font-size:11px; color:#334155;">${escapeReportHtml(item.nextArrivalGuest || "")}</span>`
                : `<span style="color:#059669; font-weight:bold;">Müsait</span>`
            }</td>
            <td>${escapeReportHtml(item.openHkNote)}</td>
          </tr>
        `
              )
              .join(""),
    };
  }

  if (reportKey === "DIRTY_ROOMS") {
    return {
      title,
      summaryHtml: `
        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:14px;">
          <div style="border:1px solid #fecaca; background:#fef2f2; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#b91c1c; font-weight:bold; text-transform:uppercase;">Toplam Kirli Oda</div>
            <div style="font-size:16px; font-weight:bold; color:#b91c1c; margin-top:4px;">${data.dirtyRoomsStats.total}</div>
          </div>
          <div style="border:1px solid #fca5a5; background:#fff1f2; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#be123c; font-weight:bold; text-transform:uppercase;">Acil Temizlik Bekleyen</div>
            <div style="font-size:16px; font-weight:bold; color:#be123c; margin-top:4px;">${data.dirtyRoomsStats.urgent}</div>
          </div>
          <div style="border:1px solid #bae6fd; background:#f0f9ff; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#0369a1; font-weight:bold; text-transform:uppercase;">Konaklayan (Stayover) Kirli</div>
            <div style="font-size:16px; font-weight:bold; color:#0369a1; margin-top:4px;">${data.dirtyRoomsStats.stayover}</div>
          </div>
        </div>
      `,
      customTheadHtml: `
        <tr>
          <th>#</th>
          <th>Oda No &amp; Kat</th>
          <th>Oda Tipi / Kategori</th>
          <th>Konaklama Durumu</th>
          <th>Öncelik Durumu</th>
          <th>Çıkış Saati / Misafir Bilgisi</th>
          <th>Açık HK Talebi / Notu</th>
        </tr>
      `,
      rowsHtml:
        data.dirtyRoomsData.length === 0
          ? `<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Şu anda kirli statüsünde oda bulunmuyor.</td></tr>`
          : data.dirtyRoomsData
              .map(
                (item, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>Oda ${escapeReportHtml(item.roomNumber)}</strong><br/><span style="font-size:11px; color:#64748b;">${item.floor}. Kat</span></td>
            <td><strong>${escapeReportHtml(item.categoryCode)}</strong><br/><span style="font-size:11px; color:#475569;">${escapeReportHtml(item.categoryName)}</span></td>
            <td><span style="font-weight:bold;">${escapeReportHtml(item.occupancyStatus)}</span></td>
            <td><span style="font-weight:bold; color:${item.isUrgent ? "#dc2626" : "#475569"};">${escapeReportHtml(item.priorityLabel)}</span></td>
            <td><strong>${escapeReportHtml(item.guestPrimary)}</strong>${
              item.timeOrDateDetail
                ? `<br/><span style="font-size:11px; color:#475569;">${escapeReportHtml(item.timeOrDateDetail)}</span>`
                : ""
            }</td>
            <td>${escapeReportHtml(item.openHkNote)}</td>
          </tr>
        `
              )
              .join(""),
    };
  }

  if (reportKey === "INHOUSE_ROOMS") {
    const filteredRows = filterInhouseRoomsRows(data.inhouseRoomsData, inhouseFilter);
    const filterLabel =
      inhouseFilter === "DIRTY"
        ? "Sadece Kirli"
        : inhouseFilter === "CLEAN"
          ? "Sadece Temiz"
          : inhouseFilter === "WITH_NOTES"
            ? "Notu / Talebi Olanlar"
            : "Tümü";

    return {
      title,
      summaryHtml: `
        <div style="display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:14px;">
          <div style="border:1px solid #cbd5e1; background:#f8fafc; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#475569; font-weight:bold; text-transform:uppercase;">Toplam Aktif Konaklayan Oda</div>
            <div style="font-size:16px; font-weight:bold; color:#0f172a; margin-top:4px;">${data.inhouseRoomsStats.total}</div>
          </div>
          <div style="border:1px solid #a7f3d0; background:#ecfdf5; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#047857; font-weight:bold; text-transform:uppercase;">Temiz Oda (TEMİZ)</div>
            <div style="font-size:16px; font-weight:bold; color:#047857; margin-top:4px;">${data.inhouseRoomsStats.clean}</div>
          </div>
          <div style="border:1px solid #fcd34d; background:#fffbeb; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#b45309; font-weight:bold; text-transform:uppercase;">Kirli Oda (KİRLİ)</div>
            <div style="font-size:16px; font-weight:bold; color:#b45309; margin-top:4px;">${data.inhouseRoomsStats.dirty}</div>
          </div>
          <div style="border:1px solid #bae6fd; background:#f0f9ff; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#0369a1; font-weight:bold; text-transform:uppercase;">Toplam Konaklayan Kişi</div>
            <div style="font-size:16px; font-weight:bold; color:#0369a1; margin-top:4px;">${data.inhouseRoomsStats.totalGuests}</div>
          </div>
          <div style="border:1px solid #ddd6fe; background:#f5f3ff; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#6d28d9; font-weight:bold; text-transform:uppercase;">Ek Yatak / Baby Cot</div>
            <div style="font-size:16px; font-weight:bold; color:#6d28d9; margin-top:4px;">${data.inhouseRoomsStats.extraBedOrCotTotal}</div>
          </div>
        </div>
        <div style="font-size:11px; color:#475569; margin-bottom:10px;"><strong>Filtre:</strong> ${escapeReportHtml(filterLabel)} (${filteredRows.length} oda listelendi)</div>
      `,
      customTheadHtml: `
        <tr>
          <th>#</th>
          <th>Oda No &amp; Kat / Oda Tipi</th>
          <th>Temizlik Durumu</th>
          <th>Konaklayan Misafir Sayısı</th>
          <th>Ek Yatak / Baby Cot Bilgisi</th>
          <th>Giriş – Çıkış Tarihi</th>
          <th>Notlar (Açık HK Talepleri)</th>
        </tr>
      `,
      rowsHtml:
        filteredRows.length === 0
          ? `<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Seçili filtreye uygun aktif konaklayan oda bulunmuyor.</td></tr>`
          : filteredRows
              .map((item, i) => {
                const notesHtml =
                  item.openHkNotes.length === 0
                    ? `<span style="color:#94a3b8;">—</span>`
                    : item.openHkNotes
                        .map(
                          (n) =>
                            `<div style="margin-bottom:3px;">${
                              n.timeLabel
                                ? `<strong style="color:#475569; font-family:monospace;">[${escapeReportHtml(n.timeLabel)}]</strong> `
                                : ""
                            }${escapeReportHtml(n.text)}</div>`
                        )
                        .join("");
                return `
                  <tr>
                    <td>${i + 1}</td>
                    <td><strong>Oda ${escapeReportHtml(item.roomNumber)}</strong> (${item.floor}. Kat)<br/><span style="font-size:11px; color:#475569;">${escapeReportHtml(item.categoryCode)} · ${escapeReportHtml(item.categoryName)}</span></td>
                    <td><span style="font-weight:bold; color:${item.isDirty ? "#b45309" : "#059669"};">${item.cleanlinessLabel}</span></td>
                    <td><strong>${escapeReportHtml(item.guestCountLabel)}</strong></td>
                    <td><strong>${escapeReportHtml(item.bedSetupSummary)}</strong></td>
                    <td>${escapeReportHtml(formatTrDate(item.checkIn))} – ${escapeReportHtml(formatTrDate(item.checkOut))}${
                      item.isDueOutToday
                        ? ` <span style="font-size:10px; font-weight:bold; color:#b45309;">[DUE OUT]</span>`
                        : ""
                    }</td>
                    <td>${notesHtml}</td>
                  </tr>
                `;
              })
              .join(""),
    };
  }

  if (reportKey === "ROOM_CHANGES") {
    return {
      title,
      summaryHtml: `
        <div style="font-size:12px; margin-bottom:12px; padding:8px 12px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px;">
          <strong>Tarih Filtresi:</strong> Seçili Tarih (${escapeReportHtml(formatTrDate(selectedDate))})${
            systemToday && selectedDate === systemToday ? " (Aktif İş Günü)" : ""
          } ·
          <strong>Toplam Değişim:</strong> ${data.roomChangesStats.total} ·
          <strong>Kategori Değişen:</strong> ${data.roomChangesStats.categoryChanged} ·
          <strong>Teknik / HK Kaynaklı:</strong> ${data.roomChangesStats.techOrHk}
        </div>
      `,
      customTheadHtml: `
        <tr>
          <th>#</th>
          <th>Zaman Damgası</th>
          <th>Rezervasyon ID</th>
          <th>Misafir Adı</th>
          <th>Eski Oda → Yeni Oda</th>
          <th>Değişiklik Sebebi</th>
          <th>Kaynak / İşleyen</th>
        </tr>
      `,
      rowsHtml:
        data.roomChangesFilteredData.length === 0
          ? `<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Seçili tarihte (${escapeReportHtml(formatTrDate(selectedDate))}) kayıtlı oda değişikliği bulunmuyor.</td></tr>`
          : data.roomChangesFilteredData
              .map(
                (item, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeReportHtml(item.changedAt)}</strong><br/><span style="font-size:10px; color:#64748b;">İşletme Günü: ${escapeReportHtml(formatTrDate(item.businessDate))}</span></td>
            <td style="font-family:monospace;"><strong>${escapeReportHtml(item.resCode)}</strong><br/><span style="font-size:10px; color:#64748b;">ID: ${escapeReportHtml(item.reservationId || "—")}</span></td>
            <td><strong>${escapeReportHtml(item.guestName)}</strong><br/><span style="font-size:10px; color:#64748b;">${escapeReportHtml(item.lifecycle)}</span></td>
            <td><strong>Oda ${escapeReportHtml(item.fromRoomNumber)}</strong> (${escapeReportHtml(data.getCategoryName(item.fromCategoryId))}) &rarr; <strong>${
                  item.toRoomNumber === "HAVUZ"
                    ? "Havuz (Atanmadı)"
                    : `Oda ${escapeReportHtml(item.toRoomNumber)}`
                }</strong> (${escapeReportHtml(data.getCategoryName(item.toCategoryId))})</td>
            <td>${escapeReportHtml(item.reason)}</td>
            <td>${escapeReportHtml(item.source)}<br/><span style="font-size:10px; color:#64748b;">${escapeReportHtml(item.changedBy)}</span></td>
          </tr>
        `
              )
              .join(""),
    };
  }

  // OOO
  return {
    title,
    summaryHtml: "",
    customTheadHtml: `
      <tr>
        <th>#</th>
        <th>Oda</th>
        <th>Durum</th>
        <th>Açık Arıza / Teknik Bildirim</th>
        <th>Notlar</th>
      </tr>
    `,
    rowsHtml:
      data.oooData.length === 0
        ? `<tr><td colspan="5" style="text-align:center; padding:20px; color:#64748b;">Arızalı veya satışa kapalı oda bulunmuyor.</td></tr>`
        : data.oooData
            .map(
              (item, i) => `
        <tr>
          <td>${i + 1}</td>
          <td><strong>Oda ${escapeReportHtml(item.roomNumber)}</strong> (${item.floor}. Kat)</td>
          <td><span style="color:#dc2626; font-weight:bold;">${escapeReportHtml(item.physicalStatus)}</span></td>
          <td>${escapeReportHtml(item.technicalNote)}</td>
          <td>${escapeReportHtml(item.notes)}</td>
        </tr>
      `
            )
            .join(""),
  };
}

export function getSharedReportCsvPayload(params: {
  reportKey: SharedHkReportKey;
  data: SharedHkReportsDataBundle;
  formatTrDate: (iso: string) => string;
  inhouseFilter?: InhouseRoomQuickFilter;
}): {
  fileSlug: string;
  headers: string[];
  rows: (string | number)[][];
} {
  const { reportKey, data, formatTrDate, inhouseFilter = "ALL" } = params;

  if (reportKey === "HOUSEKEEPING") {
    return {
      fileSlug: "housekeeping-oda-durumu",
      headers: [
        "Oda No",
        "Kat",
        "Kategori",
        "Housekeeping Durumu",
        "Konaklayan Misafir",
        "Notlar",
      ],
      rows: data.housekeepingData.map((item) => [
        item.roomNumber,
        `${item.floor}. Kat`,
        item.categoryName,
        item.status,
        item.guestName,
        item.notes,
      ]),
    };
  }

  if (reportKey === "VACANT_ROOMS") {
    return {
      fileSlug: "bos-oda-listesi",
      headers: [
        "Oda No",
        "Kat",
        "Kategori Kodu",
        "Oda Tipi / Kategori",
        "Temizlik Durumu",
        "Gelecek İlk Giriş",
        "Açık HK Notu",
      ],
      rows: data.vacantRoomsData.map((item) => [
        item.roomNumber,
        `${item.floor}. Kat`,
        item.categoryCode,
        item.categoryName,
        item.cleanlinessLabel,
        item.nextArrivalDisplay,
        item.openHkNote,
      ]),
    };
  }

  if (reportKey === "DIRTY_ROOMS") {
    return {
      fileSlug: "kirli-oda-listesi",
      headers: [
        "Oda No",
        "Kat",
        "Kategori Kodu",
        "Oda Tipi / Kategori",
        "Konaklama Durumu",
        "Öncelik Durumu",
        "Çıkış Saati / Misafir Bilgisi",
        "Açık HK Talebi / Notu",
      ],
      rows: data.dirtyRoomsData.map((item) => [
        item.roomNumber,
        `${item.floor}. Kat`,
        item.categoryCode,
        item.categoryName,
        item.occupancyStatus,
        item.priorityLabel,
        item.guestAndTimeInfo,
        item.openHkNote,
      ]),
    };
  }

  if (reportKey === "INHOUSE_ROOMS") {
    const filteredRows = filterInhouseRoomsRows(data.inhouseRoomsData, inhouseFilter);
    return {
      fileSlug: "aktif-konaklayan-odalar",
      headers: [
        "Oda No",
        "Kat",
        "Oda Tipi / Kategori",
        "Temizlik Durumu",
        "Konaklayan Misafir Sayısı",
        "Ek Yatak / Baby Cot Bilgisi",
        "Giriş Tarihi",
        "Çıkış Tarihi",
        "Due Out",
        "Açık Housekeeping Talepleri / Notlar",
      ],
      rows: filteredRows.map((item) => [
        item.roomNumber,
        `${item.floor}. Kat`,
        `${item.categoryCode} · ${item.categoryName}`,
        item.cleanlinessLabel,
        item.guestCountLabel,
        item.bedSetupSummary,
        formatTrDate(item.checkIn),
        formatTrDate(item.checkOut),
        item.isDueOutToday ? "DUE OUT" : "—",
        item.openHkNotesText,
      ]),
    };
  }

  if (reportKey === "ROOM_CHANGES") {
    return {
      fileSlug: "room-changes",
      headers: [
        "Zaman Damgası",
        "İşletme Günü",
        "PNR",
        "Rezervasyon ID",
        "Misafir",
        "Eski Oda",
        "Yeni Oda",
        "Sebep",
        "Kaynak / İşleyen",
      ],
      rows: data.roomChangesFilteredData.map((item) => [
        item.changedAt,
        formatTrDate(item.businessDate),
        item.resCode,
        item.reservationId,
        item.guestName,
        item.fromRoomNumber,
        item.toRoomNumber,
        item.reason,
        `${item.source} (${item.changedBy})`,
      ]),
    };
  }

  // OOO
  return {
    fileSlug: "out-of-order",
    headers: [
      "Oda No",
      "Kat",
      "Kategori",
      "Fiziksel Durum",
      "Açık Arıza / Teknik Bildirim",
      "Notlar",
    ],
    rows: data.oooData.map((item) => [
      item.roomNumber,
      `${item.floor}. Kat`,
      item.categoryName,
      item.physicalStatus,
      item.technicalNote,
      item.notes,
    ]),
  };
}

export function downloadCsvFile(
  fileName: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const escapeCsvCell = (val: string | number | null | undefined) => {
    const str = String(val ?? "").replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvLines = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((r) => r.map(escapeCsvCell).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function openPrintableReportWindow(params: {
  title: string;
  selectedDate: string;
  formatTrDate: (iso: string) => string;
  summaryHtml: string;
  customTheadHtml: string;
  rowsHtml: string;
}) {
  const { title, selectedDate, formatTrDate, summaryHtml, customTheadHtml, rowsHtml } = params;
  const html = `
    <!DOCTYPE html>
    <html lang="tr">
    <head>
      <meta charset="UTF-8">
      <title>DeCamondo Bosphorus Hotel PMS Raporu - ${escapeReportHtml(title)}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 0; padding: 20px; color: #1e293b; background: #fff; }
        .no-print { margin-bottom: 20px; }
        .print-btn { background: #0284c7; color: white; border: none; padding: 10px 20px; font-size: 14px; font-weight: bold; border-radius: 6px; cursor: pointer; }
        .print-btn:hover { background: #0369a1; }
        .header { text-align: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 15px; margin-bottom: 20px; }
        .header h1 { margin: 0; font-size: 20px; color: #0f172a; text-transform: uppercase; }
        .header p { margin: 5px 0 0; font-size: 13px; color: #64748b; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
        th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
        th { background: #f1f5f9; color: #0f172a; font-weight: bold; }
        tr:nth-child(even) { background: #f8fafc; }
        @media print { .no-print { display: none; } }
      </style>
    </head>
    <body>
      <div class="no-print">
        <button class="print-btn" onclick="window.print()">YAZDIR</button>
      </div>
      <div class="header">
        <h1>StayFlow Luxury Hotel &amp; Suites — ${escapeReportHtml(title)}</h1>
        <p>Rapor Tarihi: <strong>${escapeReportHtml(selectedDate)}</strong> (${escapeReportHtml(formatTrDate(selectedDate))})</p>
      </div>
      ${summaryHtml}
      <table>
        <thead>
          ${customTheadHtml}
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <script>
        window.addEventListener("load", function () {
          setTimeout(function () { window.print(); }, 250);
        });
      </script>
    </body>
    </html>
  `;
  const win = window.open("", "_blank");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
  } else {
    window.print();
  }
}

export interface SharedHkReportContentProps {
  reportKey: SharedHkReportKey;
  data: SharedHkReportsDataBundle;
  selectedDate: string;
  systemToday: string;
  onChangeSelectedDate: (iso: string) => void;
  formatTrDate: (iso: string) => string;
  roomChangeSearch: string;
  onChangeRoomChangeSearch: (val: string) => void;
  onUpdateRoomChangeReason?: (logId: string, nextReason: string) => Promise<void> | void;
  onOpenRoomOperationCard?: (roomNumber: string) => void;
  inhouseFilter?: InhouseRoomQuickFilter;
  onChangeInhouseFilter?: (filter: InhouseRoomQuickFilter) => void;
}

export function SharedHkReportContent({
  reportKey,
  data,
  selectedDate,
  systemToday,
  onChangeSelectedDate,
  formatTrDate,
  roomChangeSearch,
  onChangeRoomChangeSearch,
  onUpdateRoomChangeReason,
  onOpenRoomOperationCard,
  inhouseFilter = "ALL",
  onChangeInhouseFilter,
}: SharedHkReportContentProps) {
  const [editingReasonId, setEditingReasonId] = useState<string | null>(null);
  const [editingReasonDraft, setEditingReasonDraft] = useState<string>("");

  if (reportKey === "HOUSEKEEPING") {
    return (
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
            <th className="p-3">Oda No</th>
            <th className="p-3">Kat / Tip</th>
            <th className="p-3">Housekeeping Oda Durumu</th>
            <th className="p-3">Konaklayan Misafir</th>
            <th className="p-3">Notlar</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
          {data.housekeepingData.map((item) => (
            <tr
              key={item.roomNumber}
              onDoubleClick={() => onOpenRoomOperationCard?.(item.roomNumber)}
              title={`Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın`}
              className="hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <td className="p-3 font-mono font-extrabold text-sky-900">
                Oda {item.roomNumber}
              </td>
              <td className="p-3 font-mono">
                {item.floor}. Kat · {item.categoryName}
              </td>
              <td className="p-3 font-bold">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                    item.status.includes("Dolu")
                      ? "bg-sky-100 text-sky-800"
                      : item.status.includes("Arızalı")
                        ? "bg-rose-100 text-rose-800"
                        : item.status.includes("Kirli")
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {item.status}
                </span>
              </td>
              <td className="p-3 font-semibold text-slate-800">{item.guestName}</td>
              <td className="p-3 text-slate-600">{item.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (reportKey === "VACANT_ROOMS") {
    return (
      <div className="flex flex-col">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
              Toplam Boş Oda Sayısı
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-1 tabular-nums">
              {data.vacantRoomsStats.total}
            </div>
          </div>
          <div className="bg-emerald-50/70 rounded-lg border border-emerald-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Boş &amp; Temiz (Satışa Hazır)</span>
            </div>
            <div className="text-lg font-black font-mono text-emerald-700 mt-1 tabular-nums">
              {data.vacantRoomsStats.cleanReady}
            </div>
          </div>
          <div className="bg-red-50/70 rounded-lg border border-red-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-red-800 uppercase tracking-wider flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 text-red-600" />
              <span>Boş &amp; Kirli Oda Sayısı</span>
            </div>
            <div className="text-lg font-black font-mono text-red-700 mt-1 tabular-nums">
              {data.vacantRoomsStats.dirty}
            </div>
          </div>
        </div>

        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
              <th className="p-3">Oda No &amp; Kat</th>
              <th className="p-3">Oda Tipi / Kategori</th>
              <th className="p-3">Temizlik Durumu</th>
              <th className="p-3">Gelecek İlk Giriş (Next Arrival)</th>
              <th className="p-3">Açık HK Notu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
            {data.vacantRoomsData.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-400 italic">
                  Şu anda satışa uygun boş oda bulunmuyor.
                </td>
              </tr>
            ) : (
              data.vacantRoomsData.map((item) => (
                <tr
                  key={item.roomNumber}
                  onDoubleClick={() => onOpenRoomOperationCard?.(item.roomNumber)}
                  title={`Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın`}
                  className="hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-mono font-extrabold text-sky-900">
                      Oda {item.roomNumber}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      {item.floor}. Kat
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono font-extrabold text-[10px]">
                        {item.categoryCode}
                      </span>
                      <span className="font-semibold text-slate-800">{item.categoryName}</span>
                    </div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                        item.isDirty
                          ? "bg-red-600 border-red-700 text-white"
                          : "bg-emerald-100 border-emerald-300 text-emerald-800"
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>{item.cleanlinessLabel}</span>
                    </span>
                  </td>
                  <td className="p-3">
                    {item.nextArrivalDate ? (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">
                            {formatTrDate(item.nextArrivalDate)}
                          </span>
                          {item.nextArrivalIsToday && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-extrabold">
                              BUGÜN
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-700">
                          {item.nextArrivalGuest}
                          {item.nextArrivalResCode ? (
                            <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                              ({item.nextArrivalResCode})
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                        Müsait
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-slate-600">{item.openHkNote}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportKey === "DIRTY_ROOMS") {
    return (
      <div className="flex flex-col">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-red-50/70 rounded-lg border border-red-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-red-800 uppercase tracking-wider">
              Toplam Kirli Oda Sayısı
            </div>
            <div className="text-lg font-black font-mono text-red-700 mt-1 tabular-nums">
              {data.dirtyRoomsStats.total}
            </div>
          </div>
          <div className="bg-rose-50/80 rounded-lg border border-rose-300 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-rose-900 uppercase tracking-wider flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              <span>Acil Temizlik Bekleyen Oda Sayısı</span>
            </div>
            <div className="text-lg font-black font-mono text-rose-700 mt-1 tabular-nums">
              {data.dirtyRoomsStats.urgent}
            </div>
          </div>
          <div className="bg-sky-50/70 rounded-lg border border-sky-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-sky-900 uppercase tracking-wider flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span>Konaklayan (Stayover) Kirli Oda</span>
            </div>
            <div className="text-lg font-black font-mono text-sky-700 mt-1 tabular-nums">
              {data.dirtyRoomsStats.stayover}
            </div>
          </div>
        </div>

        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
              <th className="p-3">Oda No &amp; Kat</th>
              <th className="p-3">Oda Tipi / Kategori</th>
              <th className="p-3">Konaklama Durumu</th>
              <th className="p-3">Öncelik Durumu</th>
              <th className="p-3">Çıkış Saati / Misafir Bilgisi</th>
              <th className="p-3">Açık HK Talebi / Notu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
            {data.dirtyRoomsData.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                  Şu anda kirli (isDirty) statüsünde oda bulunmuyor.
                </td>
              </tr>
            ) : (
              data.dirtyRoomsData.map((item) => (
                <tr
                  key={item.roomNumber}
                  onDoubleClick={() => onOpenRoomOperationCard?.(item.roomNumber)}
                  title={`Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın`}
                  className={`transition-colors cursor-pointer ${
                    item.isUrgent ? "bg-rose-50/40 hover:bg-rose-50/80" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-mono font-extrabold text-red-900">
                      Oda {item.roomNumber}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      {item.floor}. Kat
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 font-mono font-extrabold text-[10px]">
                        {item.categoryCode}
                      </span>
                      <span className="font-semibold text-slate-800">{item.categoryName}</span>
                    </div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                        item.occupancyStatus === "INHOUSE (Dolu Oda)"
                          ? "bg-sky-100 text-sky-800"
                          : item.occupancyStatus === "DUE OUT"
                            ? "bg-amber-100 text-amber-900"
                            : item.occupancyStatus === "OOO"
                              ? "bg-slate-800 text-white"
                              : "bg-red-100 text-red-900"
                      }`}
                    >
                      {item.occupancyStatus}
                    </span>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          item.priorityType === "URGENT_ARRIVAL"
                            ? "bg-red-600 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {item.isUrgent && <AlertTriangle className="w-2.5 h-2.5" />}
                        <span>{item.priorityLabel}</span>
                      </span>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{item.guestPrimary}</div>
                    {item.timeOrDateDetail && (
                      <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                        {item.timeOrDateDetail}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-slate-600">{item.openHkNote}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportKey === "INHOUSE_ROOMS") {
    const filteredRows = filterInhouseRoomsRows(data.inhouseRoomsData, inhouseFilter);
    const filterButtons: { key: InhouseRoomQuickFilter; label: string; count: number }[] = [
      { key: "ALL", label: "Tümü", count: data.inhouseRoomsStats.total },
      { key: "DIRTY", label: "Sadece Kirli", count: data.inhouseRoomsStats.dirty },
      { key: "CLEAN", label: "Sadece Temiz", count: data.inhouseRoomsStats.clean },
      { key: "WITH_NOTES", label: "Notu / Talebi Olanlar", count: data.inhouseRoomsStats.withNotes },
    ];

    return (
      <div className="flex flex-col">
        {/* 5 Özet Sayaç Kartı */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 bg-slate-50 border-b border-slate-200">
          <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1">
              <BedDouble className="w-3.5 h-3.5 text-sky-600" />
              <span>Toplam Aktif Konaklayan Oda</span>
            </div>
            <div className="text-lg font-black font-mono text-slate-900 mt-1 tabular-nums">
              {data.inhouseRoomsStats.total}
            </div>
          </div>

          <div className="bg-emerald-50/70 rounded-lg border border-emerald-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Temiz Oda Sayısı (TEMİZ)</span>
            </div>
            <div className="text-lg font-black font-mono text-emerald-700 mt-1 tabular-nums">
              {data.inhouseRoomsStats.clean}
            </div>
          </div>

          <div className="bg-amber-50/80 rounded-lg border border-amber-300 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Kirli Oda Sayısı (KİRLİ)</span>
            </div>
            <div className="text-lg font-black font-mono text-amber-700 mt-1 tabular-nums">
              {data.inhouseRoomsStats.dirty}
            </div>
          </div>

          <div className="bg-sky-50/70 rounded-lg border border-sky-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-sky-900 uppercase tracking-wider flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span>Toplam Konaklayan Kişi</span>
            </div>
            <div className="text-lg font-black font-mono text-sky-700 mt-1 tabular-nums">
              {data.inhouseRoomsStats.totalGuests}
            </div>
          </div>

          <div className="bg-violet-50/70 rounded-lg border border-violet-200 p-3 shadow-2xs">
            <div className="text-[10px] font-extrabold text-violet-900 uppercase tracking-wider">
              Ek Yatak / Baby Cot Sayısı
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-lg font-black font-mono text-violet-700 tabular-nums">
                {data.inhouseRoomsStats.extraBedOrCotTotal}
              </span>
              <span className="text-[10px] font-semibold text-violet-700/80">
                (EY: {data.inhouseRoomsStats.extraBedTotal} · BC: {data.inhouseRoomsStats.babyCotTotal})
              </span>
            </div>
          </div>
        </div>

        {/* Hızlı Filtre Çubuğu */}
        <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => {
              const active = inhouseFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => onChangeInhouseFilter?.(btn.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                  }`}
                >
                  <span>{btn.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                      active ? "bg-slate-800 text-white" : "bg-white text-slate-600"
                    }`}
                  >
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Gösterilen: <strong className="font-mono text-slate-800">{filteredRows.length}</strong> /{" "}
            <strong className="font-mono text-slate-800">{data.inhouseRoomsStats.total}</strong> oda
          </span>
        </div>

        {/* 6 Sütunlu Tablo */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                <th className="p-3">Oda No &amp; Kat / Oda Tipi</th>
                <th className="p-3">Temizlik Durumu</th>
                <th className="p-3">Konaklayan Misafir Sayısı</th>
                <th className="p-3">Ek Yatak / Baby Cot Bilgisi</th>
                <th className="p-3">Giriş – Çıkış Tarihi</th>
                <th className="p-3">Notlar (Açık Housekeeping Talepleri)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                    Seçili filtreye uygun aktif konaklayan (In-House) oda bulunmuyor.
                  </td>
                </tr>
              ) : (
                filteredRows.map((item) => (
                  <tr
                    key={item.roomNumber}
                    onDoubleClick={() => onOpenRoomOperationCard?.(item.roomNumber)}
                    title={`Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın`}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-mono font-extrabold text-sky-900">
                        Oda {item.roomNumber}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <span>{item.floor}. Kat</span>
                        <span>·</span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-800 font-mono font-extrabold text-[10px]">
                          {item.categoryCode}
                        </span>
                        <span className="text-slate-700">{item.categoryName}</span>
                      </div>
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-extrabold border ${
                          item.isDirty
                            ? "bg-amber-100 border-amber-300 text-amber-900"
                            : "bg-emerald-100 border-emerald-300 text-emerald-800"
                        }`}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{item.cleanlinessLabel}</span>
                      </span>
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-extrabold border ${
                          item.guestCount > 0
                            ? "bg-sky-50 border-sky-200 text-sky-900"
                            : "bg-slate-100 border-slate-200 text-slate-500"
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        <span>{item.guestCountLabel}</span>
                      </span>
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      {item.extraBedCount === 0 && item.babyCotCount === 0 ? (
                        <span className="text-slate-400 font-semibold">—</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.extraBedCount > 0 && item.babyCotCount > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-100 border border-violet-300 text-violet-900 text-[10px] font-extrabold">
                              {item.extraBedCount === 1 && item.babyCotCount === 1
                                ? "Ek Yatak + Baby Cot"
                                : `Ek Yatak (${item.extraBedCount}) + Baby Cot (${item.babyCotCount})`}
                            </span>
                          ) : (
                            <>
                              {item.extraBedCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-900 text-[10px] font-extrabold">
                                  Ek Yatak ({item.extraBedCount})
                                </span>
                              )}
                              {item.babyCotCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-pink-100 border border-pink-300 text-pink-900 text-[10px] font-extrabold">
                                  Baby Cot ({item.babyCotCount})
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-900">
                          {formatTrDate(item.checkIn)} – {formatTrDate(item.checkOut)}
                        </span>
                        {item.isDueOutToday && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[9px] font-extrabold">
                            DUE OUT
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-3 min-w-[220px]">
                      {item.openHkNotes.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {item.openHkNotes.map((note) => (
                            <div
                              key={note.id}
                              className="flex items-start gap-1.5 px-2 py-1 rounded bg-amber-50/70 border border-amber-200/80 text-[11px] text-slate-800"
                            >
                              {note.timeLabel && (
                                <span className="font-mono font-bold text-amber-900 shrink-0">
                                  {note.timeLabel}
                                </span>
                              )}
                              <span className="font-medium leading-snug">{note.text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (reportKey === "ROOM_CHANGES") {
    return (
      <div className="flex flex-col">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-md border border-slate-300">
              <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => onChangeSelectedDate(e.target.value || systemToday)}
                aria-label="Room Changes Rapor Tarihi"
                className="text-xs font-mono font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onChangeSelectedDate(systemToday)}
                disabled={selectedDate === systemToday}
                className={`px-2 py-0.5 rounded text-[11px] font-bold transition-colors ${
                  selectedDate === systemToday
                    ? "bg-sky-100 text-sky-800 cursor-default"
                    : "bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                }`}
              >
                Bugün (Aktif Gün)
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={roomChangeSearch}
                onChange={(e) => onChangeRoomChangeSearch(e.target.value)}
                placeholder="Rezervasyon ID, Misafir, PNR, Oda veya Sebep..."
                className="pl-8 pr-3 py-1 w-72 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-800">
              Toplam Değişim:{" "}
              <strong className="font-mono tabular-nums">{data.roomChangesStats.total}</strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900">
              Kategori Değişimi:{" "}
              <strong className="font-mono tabular-nums">
                {data.roomChangesStats.categoryChanged}
              </strong>
            </span>
            <span className="px-2.5 py-1 rounded bg-rose-50 border border-rose-200 text-rose-900">
              Teknik / HK:{" "}
              <strong className="font-mono tabular-nums">
                {data.roomChangesStats.techOrHk}
              </strong>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                <th className="p-3">Zaman Damgası</th>
                <th className="p-3">Rezervasyon ID</th>
                <th className="p-3">Misafir Adı</th>
                <th className="p-3">Eski Oda</th>
                <th className="p-3">Yeni Oda</th>
                <th className="p-3">Değişiklik Sebebi</th>
                <th className="p-3">Kaynak / İşleyen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
              {data.roomChangesFilteredData.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400 italic">
                    {`Seçili tarihte (${formatTrDate(selectedDate)}) kayıtlı oda değişikliği bulunmuyor.`}
                  </td>
                </tr>
              ) : (
                data.roomChangesFilteredData.map((item) => {
                  const isCatChanged =
                    Boolean(item.fromCategoryId && item.toCategoryId) &&
                    item.fromCategoryId !== item.toCategoryId;
                  const isEditing = editingReasonId === item.id;
                  const targetRoom =
                    item.toRoomNumber && item.toRoomNumber !== "HAVUZ"
                      ? item.toRoomNumber
                      : item.fromRoomNumber;
                  return (
                    <tr
                      key={item.id}
                      onDoubleClick={() => targetRoom && onOpenRoomOperationCard?.(targetRoom)}
                      title={
                        targetRoom
                          ? `Oda ${targetRoom} Operasyon Kartını açmak için çift tıklayın`
                          : undefined
                      }
                      className={`hover:bg-slate-50 transition-colors ${targetRoom ? "cursor-pointer" : ""}`}
                    >
                      <td className="p-3 font-mono tabular-nums text-[11px] whitespace-nowrap">
                        <div className="font-bold text-slate-900">{item.changedAt}</div>
                        <div className="text-[10px] text-slate-500">
                          İşletme Günü: {formatTrDate(item.businessDate)}
                        </div>
                      </td>
                      <td className="p-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-slate-900">{item.resCode}</div>
                        <div className="text-[10px] text-slate-500" title={item.reservationId}>
                          ID: {item.reservationId || "—"}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{item.guestName}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {item.lifecycle}
                        </div>
                      </td>
                      <td className="p-3 font-mono tabular-nums whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-900 font-extrabold">
                          Oda {item.fromRoomNumber}
                        </span>
                        <div className="text-[10px] font-sans text-slate-500 mt-0.5">
                          {data.getCategoryName(item.fromCategoryId)}
                        </div>
                      </td>
                      <td className="p-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-extrabold">
                            {item.toRoomNumber === "HAVUZ"
                              ? "Havuz (Atanmadı)"
                              : `Oda ${item.toRoomNumber}`}
                          </span>
                          {isCatChanged && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-sans text-[9px] font-extrabold">
                              Kategori Değişti
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-sans text-slate-500 mt-0.5">
                          {data.getCategoryName(item.toCategoryId)}
                        </div>
                      </td>
                      <td className="p-3 min-w-[240px]">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingReasonDraft}
                              onChange={(e) => setEditingReasonDraft(e.target.value)}
                              maxLength={500}
                              className="flex-1 px-2 py-1 text-xs border border-sky-500 rounded bg-white focus:outline-none"
                              placeholder="Değişiklik sebebini yazın..."
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const trimmed = editingReasonDraft.trim();
                                if (trimmed && onUpdateRoomChangeReason) {
                                  await onUpdateRoomChangeReason(item.id, trimmed);
                                }
                                setEditingReasonId(null);
                              }}
                              className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                              title="Kaydet"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingReasonId(null)}
                              className="p-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                              title="Vazgeç"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-slate-800">{item.reason}</span>
                            {onUpdateRoomChangeReason && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReasonId(item.id);
                                  setEditingReasonDraft(item.reason);
                                }}
                                title="Sebebi Düzenle"
                                className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0 no-print"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-[11px] whitespace-nowrap">
                        <div className="font-bold text-slate-800">{item.source}</div>
                        <div className="text-[10px] text-slate-500">{item.changedBy}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // OOO
  return (
    <table className="w-full text-left text-xs border-collapse">
      <thead>
        <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
          <th className="p-3">Oda No</th>
          <th className="p-3">Kat / Kategori</th>
          <th className="p-3">Fiziksel Durum (OOO / CTS)</th>
          <th className="p-3">Açık Arıza / Teknik Bildirim</th>
          <th className="p-3">Notlar</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
        {data.oooData.length === 0 ? (
          <tr>
            <td colSpan={5} className="p-6 text-center text-slate-400 italic">
              Şu anda arızalı veya satışa kapalı (Out of Order / CTS) oda bulunmuyor.
            </td>
          </tr>
        ) : (
          data.oooData.map((item) => (
            <tr
              key={item.roomNumber}
              onDoubleClick={() => onOpenRoomOperationCard?.(item.roomNumber)}
              title={`Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın`}
              className="hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <td className="p-3 font-mono font-extrabold text-sky-900">
                Oda {item.roomNumber}
              </td>
              <td className="p-3 font-mono">
                {item.floor}. Kat · {item.categoryName}
              </td>
              <td className="p-3">
                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-extrabold text-[10px]">
                  {item.physicalStatus}
                </span>
              </td>
              <td className="p-3 font-bold text-rose-700">{item.technicalNote}</td>
              <td className="p-3 text-slate-600">{item.notes}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export interface HousekeepingReportsPanelProps {
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, RoomRequests>;
  roomChangeLogs?: RoomChangeLogEntry[];
  onUpdateRoomChangeReason?: (logId: string, nextReason: string) => Promise<void> | void;
  onOpenRoomOperationCard?: (roomNumber: string) => void;
  systemToday: string;
  formatTrDate?: (iso: string) => string;
  defaultReport?: SharedHkReportKey;
}

export default function HousekeepingReportsPanel({
  rooms,
  reservations,
  categories,
  roomRequests,
  roomChangeLogs = [],
  onUpdateRoomChangeReason,
  onOpenRoomOperationCard,
  systemToday,
  formatTrDate = defaultFormatTrDate,
  defaultReport = "HOUSEKEEPING",
}: HousekeepingReportsPanelProps) {
  const [activeReport, setActiveReport] = useState<SharedHkReportKey>(defaultReport);
  const [selectedDate, setSelectedDate] = useState<string>(systemToday);
  const [roomChangeSearch, setRoomChangeSearch] = useState<string>("");
  const [inhouseFilter, setInhouseFilter] = useState<InhouseRoomQuickFilter>("ALL");

  useEffect(() => {
    setSelectedDate(systemToday);
  }, [systemToday]);

  const data = useSharedHkReportsData({
    rooms,
    reservations,
    categories,
    roomRequests,
    roomChangeLogs,
    systemToday,
    selectedDate,
    formatTrDate,
    roomChangeSearch,
  });

  const reportMeta: Record<SharedHkReportKey, { count: number; icon: React.ReactNode }> = {
    HOUSEKEEPING: {
      count: rooms.length,
      icon: <Sparkles className="w-3.5 h-3.5 text-indigo-600" />,
    },
    VACANT_ROOMS: {
      count: data.vacantRoomsData.length,
      icon: <BedDouble className="w-3.5 h-3.5 text-emerald-600" />,
    },
    DIRTY_ROOMS: {
      count: data.dirtyRoomsData.length,
      icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />,
    },
    INHOUSE_ROOMS: {
      count: data.inhouseRoomsData.length,
      icon: <Users className="w-3.5 h-3.5 text-sky-600" />,
    },
    ROOM_CHANGES: {
      count: data.roomChangesFilteredData.length,
      icon: <ArrowRightLeft className="w-3.5 h-3.5 text-orange-600" />,
    },
    OOO: {
      count: data.oooData.length,
      icon: <Wrench className="w-3.5 h-3.5 text-rose-600" />,
    },
  };

  const activeDef = SHARED_HK_REPORT_DEFINITIONS.find((d) => d.key === activeReport);

  const handleCsvExport = () => {
    const payload = getSharedReportCsvPayload({
      reportKey: activeReport,
      data,
      formatTrDate,
      inhouseFilter,
    });
    downloadCsvFile(
      `decamondo-pms-${payload.fileSlug}-${selectedDate}.csv`,
      payload.headers,
      payload.rows
    );
  };

  const handleOpenPrintWindow = () => {
    const section = buildSharedReportPrintSection({
      reportKey: activeReport,
      data,
      selectedDate,
      systemToday,
      formatTrDate,
      inhouseFilter,
    });
    openPrintableReportWindow({
      ...section,
      selectedDate,
      formatTrDate,
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Üst Başlık & Çıktı Aksiyonları */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs no-print">
        <div>
          <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
            Housekeeping &amp; Operasyon Raporları
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Raporlar modülü ile birebir senkronize çalışan 6 canlı rapor görünümü
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-md border border-slate-200">
            <span className="text-[11px] font-bold text-slate-600 px-1.5">Rapor Tarihi:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || systemToday)}
              className="text-xs font-mono font-bold px-2 py-1 bg-white border border-slate-300 rounded focus:outline-none focus:border-sky-600"
            />
          </div>

          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV / Excel İndir</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPrintWindow}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer transition"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>YAZDIR</span>
          </button>
        </div>
      </div>

      {/* 6 Rapor Seçim Butonu */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {SHARED_HK_REPORT_DEFINITIONS.map((tab) => {
          const isActive = activeReport === tab.key;
          const meta = reportMeta[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveReport(tab.key)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              {meta.icon}
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                  isActive ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {meta.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Aktif Rapor Tablosu & Özet Kartları */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        <div className="p-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold tracking-wide">
            {activeDef?.title} ({selectedDate})
          </span>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
            <span className="font-sans text-slate-400 no-print">
              Oda Operasyon Kartı için satıra çift tıklayın
            </span>
            <span>{formatTrDate(selectedDate)}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <SharedHkReportContent
            reportKey={activeReport}
            data={data}
            selectedDate={selectedDate}
            systemToday={systemToday}
            onChangeSelectedDate={setSelectedDate}
            formatTrDate={formatTrDate}
            roomChangeSearch={roomChangeSearch}
            onChangeRoomChangeSearch={setRoomChangeSearch}
            onUpdateRoomChangeReason={onUpdateRoomChangeReason}
            onOpenRoomOperationCard={onOpenRoomOperationCard}
            inhouseFilter={inhouseFilter}
            onChangeInhouseFilter={setInhouseFilter}
          />
        </div>
      </div>
    </div>
  );
}
