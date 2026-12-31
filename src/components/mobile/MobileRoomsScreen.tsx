import React from "react";
import { Plus } from "lucide-react";
import type { MobileRoomItem } from "./MobileBottomSheets";
import { isRoomBlockedForSale } from "../../utils/triDeptOps";

interface MobileRoomsScreenProps {
  rooms: MobileRoomItem[];
  inhouseRoomNumbers: Set<string>;
  activeTicketRoomNumbers: Set<string>;
  isHousekeeping: boolean;
  onOpenStatus: (room: MobileRoomItem) => void;
  onOpenCrossTicket: (roomNumber: string, targetType: "TECH" | "HK") => void;
}

export default function MobileRoomsScreen({
  rooms,
  inhouseRoomNumbers,
  activeTicketRoomNumbers,
  isHousekeeping,
  onOpenStatus,
  onOpenCrossTicket,
}: MobileRoomsScreenProps) {
  // Yalnızca işlem açılmış (kirli, OOO/OOS/kapalı veya açık talebi olan) odaları listele
  const actionedRooms = rooms.filter(
    (r) =>
      Boolean(r.isDirty) ||
      isRoomBlockedForSale(r.physicalStatus) ||
      activeTicketRoomNumbers.has(r.roomNumber)
  );

  return (
    <div className="space-y-3.5">
      <button
        type="button"
        onClick={() => onOpenCrossTicket(rooms[0]?.roomNumber || "", isHousekeeping ? "TECH" : "HK")}
        className="w-full min-h-[54px] rounded-[14px] bg-[#0f172a] text-[#fde047] text-[16px] font-extrabold flex items-center justify-center gap-2 shadow cursor-pointer"
      >
        <Plus className="w-5 h-5" />
        <span>{isHousekeeping ? "Oda Seç & Arıza Bildir" : "Oda Seç & Temizlik İste"}</span>
      </button>

      {actionedRooms.length === 0 ? (
        <div className="bg-white rounded-[20px] p-6 text-center text-[16px] font-semibold text-slate-500 border border-slate-200">
          Şu an işlem bekleyen (kirli, hizmet dışı veya açık talepli) oda bulunmuyor.
        </div>
      ) : (
        <div className="space-y-3.5">
          {actionedRooms.map((room) => {
            const isInhouse = inhouseRoomNumbers.has(room.roomNumber);
            const isOoo = room.physicalStatus === "OUT_OF_ORDER";
            const isOos = room.physicalStatus === "OUT_OF_SERVICE";
            const isClosed = room.physicalStatus === "CLOSED_TO_SALES";
            const hasTicket = activeTicketRoomNumbers.has(room.roomNumber);

            const statusBadge = isOoo ? (
              <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#e11d48] text-white">
                HİZMET DIŞI (OOO)
              </span>
            ) : isOos ? (
              <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-[#ea580c] text-white">
                BAKIMDA (OOS)
              </span>
            ) : isClosed ? (
              <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-rose-700 text-white">
                KAPALI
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

            const noteParts: string[] = [];
            noteParts.push(isInhouse ? "INHOUSE (Dolu)" : "BOŞ");
            if (isOoo) noteParts.push("Hizmet Dışı (Out of Order)");
            else if (isOos) noteParts.push("Bakımda (Out of Service)");
            else if (room.isDirty) noteParts.push("Temizlik bekliyor");
            if (hasTicket) noteParts.push("Açık talep mevcut");

            return (
              <div
                key={room.roomNumber}
                className="bg-white rounded-[20px] p-4 border border-slate-200 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-[28px] leading-none font-black tracking-tight text-[#0f172a]">
                    Oda {room.roomNumber}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {isInhouse && (
                      <span className="px-3 py-1 rounded-full text-[13px] font-extrabold bg-indigo-600 text-white">
                        INHOUSE
                      </span>
                    )}
                    {statusBadge}
                  </div>
                </div>

                <div className="mt-2 text-[16px] font-semibold text-slate-600">
                  {noteParts.join(" · ")}
                </div>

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
      )}
    </div>
  );
}
