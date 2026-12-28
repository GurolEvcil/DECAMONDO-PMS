import React, { useMemo, useState } from "react";
import type { MobileRoomItem } from "./MobileBottomSheets";
import { isRoomBlockedForSale } from "../../utils/triDeptOps";

interface MobileRoomsScreenProps {
  rooms: MobileRoomItem[];
  isHousekeeping: boolean;
  onOpenStatus: (room: MobileRoomItem) => void;
  onOpenCrossTicket: (roomNumber: string, targetType: "TECH" | "HK") => void;
}

export default function MobileRoomsScreen({
  rooms,
  isHousekeeping,
  onOpenStatus,
  onOpenCrossTicket,
}: MobileRoomsScreenProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => (!q ? true : r.roomNumber.toLowerCase().includes(q)));
  }, [rooms, search]);

  return (
    <div className="space-y-3.5">
      <input
        type="search"
        placeholder="Oda ara (örn. 4105)..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full h-12 px-4 rounded-2xl bg-white border border-slate-300 text-base font-medium shadow-sm"
      />

      <div className="space-y-3.5">
        {filtered.map((room) => {
          const blocked = isRoomBlockedForSale(room.physicalStatus);
          const badge = blocked ? (
            <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#e11d48] text-white">
              {room.physicalStatus === "OUT_OF_SERVICE" ? "OOS" : "OOO"}
            </span>
          ) : room.isDirty ? (
            <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#fbbf24] text-[#0f172a]">
              KİRLİ
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#16a34a] text-white">
              TEMİZ
            </span>
          );

          const noteText = blocked
            ? "Satışa kapalı · Teknik / Bakım blokajı"
            : room.isDirty
              ? "Temizlik bekliyor"
              : "Satışa hazır";

          return (
            <div
              key={room.roomNumber}
              className="bg-white rounded-[20px] p-4 border border-slate-200 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[28px] leading-none font-black tracking-tight text-[#0f172a]">
                  Oda {room.roomNumber}
                </div>
                {badge}
              </div>

              <div className="mt-2 text-[16px] font-semibold text-slate-600">{noteText}</div>

              <div className="grid grid-cols-2 gap-2.5 mt-3.5">
                <button
                  type="button"
                  onClick={() => onOpenStatus(room)}
                  className="min-h-[54px] rounded-[14px] bg-[#0f172a] text-white text-[16px] font-extrabold flex items-center justify-center active:scale-[0.98] transition cursor-pointer"
                >
                  Oda Durumu
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCrossTicket(room.roomNumber, isHousekeeping ? "TECH" : "HK")}
                  className={`min-h-[54px] rounded-[14px] text-[#0f172a] text-[16px] font-extrabold flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer ${
                    isHousekeeping ? "bg-[#B7E6EC]" : "bg-[#90B780]"
                  }`}
                >
                  {isHousekeeping ? "🔧 Arıza Bildir" : "🧹 Temizlik İste"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
