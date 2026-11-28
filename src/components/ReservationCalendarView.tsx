import React, { useState, useMemo } from "react";
import { ArrowDown } from "lucide-react";
import type { Reservation, RoomCategory } from "../App";

interface ReservationCalendarViewProps {
  reservations: Reservation[];
  categories: RoomCategory[];
  systemToday: string;
  onDropReservation: (resId: string, newCheckInISO: string) => void;
  onOpenEditModal: (res: Reservation) => void;
  formatTrDate: (iso: string) => string;
}

export function ReservationCalendarView({
  reservations,
  categories,
  systemToday,
  onDropReservation,
  onOpenEditModal,
  formatTrDate,
}: ReservationCalendarViewProps) {
  const [calYear, setCalYear] = useState(() => Number(systemToday.split("-")[0]));
  const [calMonth, setCalMonth] = useState(() => Number(systemToday.split("-")[1]));

  const handlePrevMonth = () => {
    if (calMonth === 1) {
      setCalYear((y) => y - 1);
      setCalMonth(12);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 12) {
      setCalYear((y) => y + 1);
      setCalMonth(1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const daysInMonth = useMemo(() => {
    const list: { dateISO: string; dayNum: number; dayOfWeek: number }[] = [];
    const dt = new Date(calYear, calMonth - 1, 1);
    while (dt.getMonth() === calMonth - 1) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      list.push({
        dateISO: `${y}-${m}-${d}`,
        dayNum: dt.getDate(),
        dayOfWeek: dt.getDay(),
      });
      dt.setDate(dt.getDate() + 1);
    }
    return list;
  }, [calYear, calMonth]);

  return (
    <div className="p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-300 shadow-2xs">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-extrabold text-slate-900">
            {calYear} Yılı {["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"][calMonth - 1]} Takvimi
          </h2>
          <span className="text-xs text-sky-700 font-semibold bg-sky-50 px-2.5 py-1 rounded border border-sky-200">
            💡 Rezervasyon kartlarını istediğiniz güne sürükleyip bırakarak güncelleyebilirsiniz (Drag &amp; Drop).
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const [y, m] = systemToday.split("-").map(Number);
              setCalYear(y);
              setCalMonth(m);
            }}
            className="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Bugün
          </button>
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <ArrowDown className="w-4 h-4 -rotate-90" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <ArrowDown className="w-4 h-4 rotate-90" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-300 shadow-xs overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-900 text-white text-xs font-extrabold text-center py-2 border-b border-slate-300">
          <span>Pazartesi</span>
          <span>Salı</span>
          <span>Çarşamba</span>
          <span>Perşembe</span>
          <span>Cuma</span>
          <span>Cumartesi</span>
          <span>Pazar</span>
        </div>
        <div className="grid grid-cols-7 auto-rows-[minmax(110px,_1fr)] divide-x divide-y divide-slate-200 bg-slate-50">
          {(() => {
            const firstDt = new Date(calYear, calMonth - 1, 1);
            const jsDay = firstDt.getDay();
            const offset = jsDay === 0 ? 6 : jsDay - 1;
            const blanks = [];
            for (let i = 0; i < offset; i++) {
              blanks.push(<div key={`blank-${i}`} className="bg-slate-100/50 min-h-[110px]" />);
            }
            return blanks;
          })()}

          {daysInMonth.map((day) => {
            const dayResList = reservations.filter(
              (r) =>
                r.lifecycle !== "CANCELLED" &&
                r.lifecycle !== "PAST" &&
                r.checkIn <= day.dateISO &&
                day.dateISO < r.checkOut
            );
            const isTodayCell = day.dateISO === systemToday;
            return (
              <div
                key={day.dateISO}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const resId = e.dataTransfer.getData("text/plain");
                  if (resId) onDropReservation(resId, day.dateISO);
                }}
                className={`p-1.5 flex flex-col gap-1 min-h-[110px] transition-colors ${
                  isTodayCell ? "bg-sky-50/70 border-2 border-sky-400" : "bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                      isTodayCell
                        ? "bg-sky-600 text-white"
                        : "text-slate-700 bg-slate-100"
                    }`}
                  >
                    {day.dayNum}
                  </span>
                  {dayResList.length > 0 && (
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      {dayResList.length} rez.
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1 overflow-y-auto max-h-[85px]">
                  {dayResList.map((res) => {
                    const isCheckInDay = res.checkIn === day.dateISO;
                    const cat = categories.find((c) => c.id === res.categoryId);
                    return (
                      <div
                        key={res.id}
                        draggable={true}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", res.id);
                        }}
                        onClick={() => onOpenEditModal(res)}
                        className={`p-1 rounded text-[10px] font-medium cursor-grab active:cursor-grabbing border shadow-2xs transition hover:scale-[1.01] ${
                          isCheckInDay
                            ? "bg-sky-600 text-white border-sky-700 font-bold"
                            : "bg-sky-50 text-sky-950 border-sky-200"
                        }`}
                        title={`${res.firstName} ${res.lastName} (${res.resCode}) - Sürükleyip bırakarak taşıyın`}
                      >
                        <div className="flex items-center justify-between gap-1 truncate">
                          <span className="truncate font-bold">
                            {res.firstName} {res.lastName}
                          </span>
                          <span className="font-mono text-[9px] shrink-0">
                            {res.roomNumber ? `Oda:${res.roomNumber}` : "Atanmadı"}
                          </span>
                        </div>
                        <div className="text-[9px] opacity-90 truncate">
                          {cat ? cat.name : "Oda"} · {res.nights}G ({formatTrDate(res.checkIn)} - {formatTrDate(res.checkOut)})
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
