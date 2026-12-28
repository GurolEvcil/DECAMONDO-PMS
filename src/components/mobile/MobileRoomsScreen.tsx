import React, { useMemo, useState } from "react";
import { Search, Wrench, Sparkles, SlidersHorizontal } from "lucide-react";
import type { MobileRoomItem } from "./MobileBottomSheets";
import { isRoomBlockedForSale } from "../../utils/triDeptOps";

interface MobileRoomsScreenProps {
  rooms: MobileRoomItem[];
  isHousekeeping: boolean;
  onOpenStatus: (room: MobileRoomItem) => void;
  onOpenCrossTicket: (roomNumber: string, targetType: "TECH" | "HK") => void;
}

type FilterKey = "ALL" | "DIRTY" | "CLEAN" | "BLOCKED";

export default function MobileRoomsScreen({
  rooms,
  isHousekeeping,
  onOpenStatus,
  onOpenCrossTicket,
}: MobileRoomsScreenProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (q && !r.roomNumber.toLowerCase().includes(q)) return false;
      const blocked = isRoomBlockedForSale(r.physicalStatus);
      if (filter === "DIRTY") return Boolean(r.isDirty);
      if (filter === "CLEAN") return !r.isDirty && !blocked;
      if (filter === "BLOCKED") return blocked;
      return true;
    });
  }, [rooms, search, filter]);

  const filters: Array<{ id: FilterKey; label: string }> = [
    { id: "ALL", label: `Tümü (${rooms.length})` },
    { id: "DIRTY", label: `Kirli (${rooms.filter((r) => r.isDirty).length})` },
    { id: "CLEAN", label: `Temiz (${rooms.filter((r) => !r.isDirty && !isRoomBlockedForSale(r.physicalStatus)).length})` },
    { id: "BLOCKED", label: `OOO / OOS (${rooms.filter((r) => isRoomBlockedForSale(r.physicalStatus)).length})` },
  ];

  return (
    <div className="space-y-4">
      {/* Oda Arama */}
      <div className="relative">
        <Search className="w-5 h-5 text-slate-400 absolute left-4 top-3.5" />
        <input
          type="search"
          placeholder="Oda numarası ara (örn. 4101)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-12 pl-12 pr-4 rounded-2xl bg-white border-2 border-slate-200 text-base font-medium shadow-sm"
        />
      </div>

      {/* Kaydırılabilir Filtre Çipleri */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`shrink-0 h-10 px-4 rounded-full text-sm font-bold border transition cursor-pointer ${
              filter === f.id
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Tek Sütun Ferah Oda Kartları */}
      <div className="space-y-3">
        {filtered.map((room) => {
          const blocked = isRoomBlockedForSale(room.physicalStatus);
          return (
            <div
              key={room.roomNumber}
              className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/90"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[26px] leading-none font-black tracking-tight text-slate-900 font-mono">
                  Oda {room.roomNumber}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 justify-end">
                  {blocked ? (
                    <span className="px-3 py-1 rounded-full text-sm font-extrabold bg-rose-600 text-white">
                      {room.physicalStatus === "OUT_OF_SERVICE" ? "OOS" : "OOO"}
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-sm font-extrabold bg-sky-100 text-sky-900">
                      SATIŞA AÇIK
                    </span>
                  )}
                  <span
                    className={`px-3 py-1 rounded-full text-sm font-extrabold ${
                      room.isDirty
                        ? "bg-amber-400 text-slate-950"
                        : "bg-emerald-600 text-white"
                    }`}
                  >
                    {room.isDirty ? "KİRLİ" : "TEMİZ"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => onOpenStatus(room)}
                  className="min-h-[52px] px-3 rounded-xl bg-slate-900 text-white text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                >
                  <SlidersHorizontal className="w-5 h-5 text-amber-300 shrink-0" />
                  <span>Oda Durumu</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCrossTicket(room.roomNumber, isHousekeeping ? "TECH" : "HK")}
                  className={`min-h-[52px] px-3 rounded-xl text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer ${
                    isHousekeeping
                      ? "bg-[#B7E6EC] text-slate-950"
                      : "bg-[#90B780] text-slate-950"
                  }`}
                >
                  {isHousekeeping ? (
                    <>
                      <Wrench className="w-5 h-5 shrink-0" />
                      <span>Arıza Bildir</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 shrink-0" />
                      <span>Temizlik İste</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
