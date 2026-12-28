import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  Search,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import type {
  HotelRoom,
  HousekeepingChecklist,
  Reservation,
  RoomCategory,
  RoomChangeLogEntry,
  RoomRequests,
} from "../App";
import HousekeepingReportsPanel from "./HousekeepingReportsPanel";

export interface HousekeepingDashboardProps {
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, RoomRequests>;
  roomChangeLogs?: RoomChangeLogEntry[];
  onUpdateRoomChangeReason?: (logId: string, nextReason: string) => Promise<void> | void;
  onOpenRoomOperationCard?: (roomNumber: string) => void;
  systemToday: string;
  formatTrDate?: (iso: string) => string;
  onBulkMarkClean: (
    roomNumbers: string[],
    options?: {
      clearOooToAvailable?: boolean;
      completeChecklist?: boolean;
    }
  ) => Promise<void>;
  onOpenRoomCard?: (room: HotelRoom) => void;
  onOpenStatusHistory?: (roomNumber: string) => void;
  onNavigateToRack?: () => void;
}

type GroupFilter = "ALL" | "DIRTY" | "OOO";

interface EnrichedHkRoom {
  room: HotelRoom;
  categoryName: string;
  isDirty: boolean;
  isOoo: boolean;
  isInhouse: boolean;
  occupancyLabel: string;
  occupancyPriority: number;
  guestName: string | null;
  openHkNotes: string[];
  openTeknikNotes: string[];
  checklist: HousekeepingChecklist;
  creditWeight: number;
  needsLinenChange: boolean;
  isCleanAwaitingInspection: boolean;
}

export default function HousekeepingDashboard({
  rooms,
  reservations,
  categories,
  roomRequests,
  roomChangeLogs = [],
  onUpdateRoomChangeReason,
  onOpenRoomOperationCard,
  systemToday,
  formatTrDate,
  onBulkMarkClean,
  onOpenRoomCard,
  onNavigateToRack,
}: HousekeepingDashboardProps) {
  const [activeMainTab, setActiveMainTab] = useState<"RACK" | "REPORTS">("RACK");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("ALL");
  const [floorFilter, setFloorFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [busySingleRoom, setBusySingleRoom] = useState<string | null>(null);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const enrichedRooms = useMemo<EnrichedHkRoom[]>(() => {
    return rooms
      .map((room) => {
        const isDirty = Boolean(room.isDirty);
        const isOoo = room.physicalStatus === "OUT_OF_ORDER";
        const categoryName =
          categoryNameById.get(room.categoryId) || room.categoryId || "Standart";

        const inhouseRes = reservations.find(
          (r) => r.lifecycle === "INHOUSE" && r.roomNumber === room.roomNumber
        );
        const isInhouse = Boolean(inhouseRes);

        let occupancyLabel = "Boş Oda";
        let occupancyPriority = 2;
        let creditWeight = 1;
        let needsLinenChange = false;
        let guestName = "";

        if (inhouseRes) {
          guestName = `${inhouseRes.firstName} ${inhouseRes.lastName}`.trim();
          const stayedMs =
            new Date(`${systemToday}T00:00:00Z`).getTime() -
            new Date(`${inhouseRes.checkIn}T00:00:00Z`).getTime();
          const stayedDays = Math.round(stayedMs / 86400000);
          if (stayedDays >= 2) {
            needsLinenChange = true;
          }
          occupancyLabel = "Inhouse (Dolu)";
          occupancyPriority = inhouseRes.checkOut <= systemToday ? 0 : 1;
          creditWeight = inhouseRes.checkOut <= systemToday || needsLinenChange ? 2 : 1;
        } else if (isOoo) {
          occupancyLabel = "Boş / Arızalı Oda";
          creditWeight = 2;
        }

        const isCleanAwaitingInspection =
          !isDirty &&
          !isOoo &&
          room.physicalStatus === "AVAILABLE" &&
          !room.hkInspected;

        const req = roomRequests[room.roomNumber];
        const openHkNotes = req?.hkNotes
          ? req.hkNotes.filter((n) => !n.solved).map((n) => n.text)
          : req?.hk?.trim()
            ? [req.hk.trim()]
            : [];
        const openTeknikNotes = req?.teknikNotes
          ? req.teknikNotes.filter((n) => !n.solved).map((n) => n.text)
          : req?.teknik?.trim()
            ? [req.teknik.trim()]
            : [];

        const checklist: HousekeepingChecklist = {
          freshTowels: Boolean(room.housekeepingChecklist?.freshTowels),
          beddingChanged: Boolean(room.housekeepingChecklist?.beddingChanged),
          minibarRestocked: Boolean(room.housekeepingChecklist?.minibarRestocked),
        };

        return {
          room,
          categoryName,
          isDirty,
          isOoo,
          isInhouse,
          occupancyLabel,
          occupancyPriority,
          guestName,
          openHkNotes,
          openTeknikNotes,
          checklist,
          creditWeight,
          needsLinenChange,
          isCleanAwaitingInspection,
        };
      })
      .sort((a, b) => a.room.roomNumber.localeCompare(b.room.roomNumber));
  }, [rooms, reservations, categoryNameById, systemToday, roomRequests]);

  const floors = useMemo(() => {
    const unique = Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b);
    return unique;
  }, [rooms]);

  const allActionableRooms = useMemo(
    () => enrichedRooms.filter((item) => item.isDirty || item.isOoo),
    [enrichedRooms]
  );

  const cleanAvailableCount = useMemo(
    () =>
      enrichedRooms.filter(
        (item) =>
          !item.isDirty && item.room.physicalStatus === "AVAILABLE"
      ).length,
    [enrichedRooms]
  );

  const dirtyTotalCount = useMemo(
    () => enrichedRooms.filter((item) => item.isDirty).length,
    [enrichedRooms]
  );

  const oooTotalCount = useMemo(
    () => enrichedRooms.filter((item) => item.isOoo).length,
    [enrichedRooms]
  );

  const filteredActionable = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return allActionableRooms.filter((item) => {
      if (floorFilter !== "ALL" && String(item.room.floor) !== floorFilter) {
        return false;
      }
      if (groupFilter === "DIRTY" && !item.isDirty) return false;
      if (groupFilter === "OOO" && !item.isOoo) return false;
      if (!q) return true;
      const haystack = [
        item.room.roomNumber,
        item.room.categoryId,
        item.categoryName,
        item.guestName || "",
        item.occupancyLabel,
        `${item.room.floor}. kat`,
        ...item.openHkNotes,
        ...item.openTeknikNotes,
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [allActionableRooms, floorFilter, groupFilter, searchQuery]);

  const handleSingleMarkClean = async (item: EnrichedHkRoom) => {
    if (busySingleRoom) return;
    setBusySingleRoom(item.room.roomNumber);
    try {
      await onBulkMarkClean([item.room.roomNumber], {
        clearOooToAvailable: true,
        completeChecklist: true,
      });
    } finally {
      setBusySingleRoom(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Bar */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-[#90B780]/70 p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 bg-[#90B780]/30 border-[#6d945e]/50">
            <ClipboardCheck className="w-5 h-5 text-[#1f3a18]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-bold text-slate-900 tracking-tight truncate">
                Housekeeping Dashboard
              </h1>
            </div>
            <p className="text-xs text-slate-500">
              Kirli ve arızalı odaları kompakt rack kartları ile yönetin · {rooms.length} toplam oda
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onNavigateToRack && (
            <button
              type="button"
              onClick={onNavigateToRack}
              className="px-3 py-2 rounded-md border border-[#6d945e]/60 bg-[#90B780]/20 hover:bg-[#90B780]/35 text-xs font-semibold text-[#1f3a18] transition-colors cursor-pointer whitespace-nowrap"
            >
              Inhouse / Rack
            </button>
          )}
        </div>
      </div>

      {/* Üst Ana Görünüm Sekmeleri */}
      <div className="flex flex-wrap items-center gap-2 bg-[#90B780]/15 border border-[#90B780]/50 rounded-xl p-1.5 no-print">
        <button
          type="button"
          onClick={() => setActiveMainTab("RACK")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
            activeMainTab === "RACK"
              ? "bg-[#90B780] text-slate-950 border border-[#6d945e] shadow-xs"
              : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Kirli Odalar &amp; Hızlı Temizlik (Rack Kartları)</span>
          <span
            className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
              activeMainTab === "RACK" ? "bg-[#1f3a18] text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            {allActionableRooms.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMainTab("REPORTS")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
            activeMainTab === "REPORTS"
              ? "bg-[#90B780] text-slate-950 border border-[#6d945e] shadow-xs"
              : "bg-white text-slate-700 hover:bg-slate-50 border border-slate-200"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Housekeeping Raporları (6 Rapor)</span>
        </button>
      </div>

      {activeMainTab === "RACK" && (
        <>
          {/* Summary Metrics Strip */}
          <div className="grid grid-cols-3 gap-3 no-print">
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
              <span>KİRLİ Odalar</span>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
              {dirtyTotalCount}
            </div>
          </div>
          <Sparkles className="w-5 h-5 text-amber-500" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">
              OOO (Arızalı) Odalar
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">
              {oooTotalCount}
            </div>
          </div>
          <Wrench className="w-5 h-5 text-rose-500" />
        </div>

        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Temiz (CLEAN) &amp; Hazır
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {cleanAvailableCount}
              <span className="text-xs font-normal text-slate-400">
                {" "}
                / {rooms.length}
              </span>
            </div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        {/* Segmented Status Filter */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              {
                id: "ALL",
                label: `Tümü (${allActionableRooms.length})`,
              },
              { id: "DIRTY", label: `Sadece KİRLİ (${dirtyTotalCount})` },
              { id: "OOO", label: `Sadece OOO (${oooTotalCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGroupFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                groupFilter === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Floor + Search */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Kat filtresi"
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-sky-600"
          >
            <option value="ALL">Tüm Katlar</option>
            {floors.map((fl) => (
              <option key={fl} value={String(fl)}>
                {fl}. Kat
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Oda no, kategori veya misafir..."
              className="pl-8 pr-7 py-1.5 w-60 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grid of Compact Rack Cards */}
      {filteredActionable.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center flex flex-col items-center gap-3 no-print">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
          </div>
          <div className="max-w-md">
            <h2 className="text-sm font-bold text-slate-900">
              Filtreye Uyan Kirli veya Arızalı Oda Bulunmuyor
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Seçilen kriterlere uygun temizlenmesi gereken oda kalmadı.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 no-print">
          {filteredActionable.map((item) => {
            const rmNo = item.room.roomNumber;
            const isSingleBusy = busySingleRoom === rmNo;

            return (
              <div
                key={`hk-rack-card-${rmNo}`}
                className={`bg-white rounded-xl border p-3 flex flex-col justify-between gap-2.5 shadow-xs transition-all hover:shadow-md ${
                  item.isDirty
                    ? "border-amber-400 bg-amber-50/20"
                    : "border-slate-400 bg-slate-100/60"
                }`}
              >
                {/* Üst Satır */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-base font-black text-slate-900 tracking-tight">
                      {rmNo}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold shrink-0 truncate max-w-[75px]">
                      {item.room.categoryId}
                    </span>
                  </div>
                  <div>
                    {item.isDirty ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-amber-950 text-[10px] font-black shrink-0">
                        <Sparkles className="w-3 h-3" />
                        KİRLİ
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-700 text-white text-[10px] font-bold shrink-0">
                        <Wrench className="w-3 h-3" />
                        OOO
                      </span>
                    )}
                  </div>
                </div>

                {/* Orta Kısım */}
                <div className="flex flex-col gap-1 text-[11px] text-slate-600">
                  <div className="font-bold text-slate-800 truncate">
                    {item.categoryName} · {item.room.floor}. Kat
                  </div>
                  <div
                    className={`truncate ${
                      item.isInhouse
                        ? "text-slate-900 font-semibold"
                        : "text-slate-500 italic"
                    }`}
                  >
                    {item.isInhouse
                      ? "Inhouse (Dolu)"
                      : item.isOoo
                        ? "Boş / Arızalı Oda"
                        : "Boş Oda"}
                  </div>

                  {item.openHkNotes.length > 0 && (
                    <div className="mt-0.5 p-1.5 rounded bg-amber-100/70 border border-amber-300 text-amber-950 text-[10px] font-semibold flex items-start gap-1">
                      <span className="font-extrabold shrink-0">HK Notu:</span>
                      <span className="truncate flex-1" title={item.openHkNotes[0]}>
                        {item.openHkNotes[0]}
                      </span>
                    </div>
                  )}
                </div>

                {/* Alt Kısım: Tek Tıkla Temizle */}
                <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                  {onOpenRoomCard && (
                    <button
                      type="button"
                      onClick={() => onOpenRoomCard(item.room)}
                      className="px-2 py-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[10px] cursor-pointer"
                      title="Oda Operasyon Kartı"
                    >
                      Kart
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSingleBusy}
                    onClick={() => void handleSingleMarkClean(item)}
                    className="flex-1 py-1.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-[11px] tracking-wide uppercase shadow-xs cursor-pointer transition flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSingleBusy ? "..." : "TEMİZLE (CLEAN)"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Ortak 5 Housekeeping & Operasyon Raporu Paneli (Varsayılan görünümde Rack kartlarının hemen altında, Raporlar sekmesinde ise odak görünümde) */}
      <HousekeepingReportsPanel
        rooms={rooms}
        reservations={reservations}
        categories={categories}
        roomRequests={roomRequests}
        roomChangeLogs={roomChangeLogs}
        onUpdateRoomChangeReason={onUpdateRoomChangeReason}
        onOpenRoomOperationCard={
          onOpenRoomOperationCard ||
          (onOpenRoomCard
            ? (rmNo) => {
                const rm = rooms.find((r) => r.roomNumber === rmNo);
                if (rm) onOpenRoomCard(rm);
              }
            : undefined)
        }
        systemToday={systemToday}
        formatTrDate={formatTrDate}
      />
    </div>
  );
}
