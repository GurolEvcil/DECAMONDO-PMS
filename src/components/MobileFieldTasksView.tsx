import React, { useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, Wrench, Sparkles, ArrowLeft } from "lucide-react";
import type {
  HotelRoom,
  RoomNoteEntry,
  RoomRequestDepartment,
  RoomRequests,
} from "../App";
import type { PreventiveMaintenanceTask } from "../types/pms";

interface MobileFieldTasksViewProps {
  rooms: HotelRoom[];
  roomRequests: Record<string, RoomRequests>;
  maintenanceTasks: PreventiveMaintenanceTask[];
  onToggleNoteSolved: (
    roomNumber: string,
    dept: RoomRequestDepartment,
    noteId: string
  ) => void | Promise<void>;
  onToggleRoomClean: (room: HotelRoom) => void | Promise<void>;
  onCompleteMaintenanceTask: (task: PreventiveMaintenanceTask) => void | Promise<void>;
  onExitMobileView: () => void;
}

export default function MobileFieldTasksView({
  rooms,
  roomRequests,
  maintenanceTasks,
  onToggleNoteSolved,
  onToggleRoomClean,
  onCompleteMaintenanceTask,
  onExitMobileView,
}: MobileFieldTasksViewProps) {
  const [selectedDept, setSelectedDept] = useState<"hk" | "teknik">("hk");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const hkRoomNoteItems = useMemo(() => {
    const list: Array<{
      key: string;
      roomNumber: string;
      note: RoomNoteEntry;
    }> = [];

    Object.entries(roomRequests || {}).forEach(([roomNumber, req]) => {
      const notes = req?.hkNotes || [];
      notes
        .filter((n) => !n.solved)
        .forEach((n) => {
          list.push({
            key: `hk-note-${roomNumber}-${n.id}`,
            roomNumber,
            note: n,
          });
        });
    });

    return list.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
  }, [roomRequests]);

  const dirtyRooms = useMemo(() => {
    return (rooms || [])
      .filter((r) => Boolean(r.isDirty))
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
  }, [rooms]);

  const teknikRoomNoteItems = useMemo(() => {
    const list: Array<{
      key: string;
      roomNumber: string;
      note: RoomNoteEntry;
    }> = [];

    Object.entries(roomRequests || {}).forEach(([roomNumber, req]) => {
      const notes = req?.teknikNotes || [];
      notes
        .filter((n) => !n.solved)
        .forEach((n) => {
          list.push({
            key: `teknik-note-${roomNumber}-${n.id}`,
            roomNumber,
            note: n,
          });
        });
    });

    return list.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
  }, [roomRequests]);

  const openMaintenanceTasks = useMemo(() => {
    return (maintenanceTasks || []).filter((t) => t.status !== "COMPLETED");
  }, [maintenanceTasks]);

  async function runAction(key: string, fn: () => void | Promise<void>) {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Üst Mobil Başlık */}
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-20">
        <div>
          <div className="text-sm font-extrabold tracking-wide">DeCamondo Saha</div>
          <div className="text-[11px] text-slate-300">İş Bitince Tamamlandı İşaretle</div>
        </div>
        <button
          type="button"
          onClick={onExitMobileView}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Ana PMS</span>
        </button>
      </div>

      {/* Departman Seçim Butonları (HK / Teknik) */}
      <div className="p-3 grid grid-cols-2 gap-2 bg-white border-b border-slate-200 sticky top-[58px] z-10">
        <button
          type="button"
          onClick={() => setSelectedDept("hk")}
          className={`py-3 px-3 rounded-lg font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition ${
            selectedDept === "hk"
              ? "bg-emerald-600 text-white shadow"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>HK ({hkRoomNoteItems.length + dirtyRooms.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedDept("teknik")}
          className={`py-3 px-3 rounded-lg font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition ${
            selectedDept === "teknik"
              ? "bg-amber-600 text-white shadow"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>TEKNİK ({teknikRoomNoteItems.length + openMaintenanceTasks.length})</span>
        </button>
      </div>

      {/* Görev Listesi */}
      <div className="p-3 flex flex-col gap-3 max-w-xl w-full mx-auto">
        {selectedDept === "hk" ? (
          <>
            {/* HK Oda Notları / İstekleri */}
            {hkRoomNoteItems.map((item) => (
              <div
                key={item.key}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-emerald-700">
                    ODA {item.roomNumber} · HK İSTEĞİ
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                    {item.note.text}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === item.key}
                  onClick={() =>
                    runAction(item.key, () =>
                      onToggleNoteSolved(item.roomNumber, "hk", item.note.id)
                    )
                  }
                  className="shrink-0 px-3.5 py-2.5 rounded-lg bg-emerald-600 active:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{busyKey === item.key ? "..." : "Tamamlandı"}</span>
                </button>
              </div>
            ))}

            {/* Kirli Odalar */}
            {dirtyRooms.map((rm) => {
              const key = `dirty-room-${rm.roomNumber}`;
              return (
                <div
                  key={key}
                  className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-extrabold text-sky-700">
                      ODA {rm.roomNumber} · KAT {rm.floor}
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      Oda Temizliği Bekliyor
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() => runAction(key, () => onToggleRoomClean(rm))}
                    className="shrink-0 px-3.5 py-2.5 rounded-lg bg-emerald-600 active:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{busyKey === key ? "..." : "Temizlendi"}</span>
                  </button>
                </div>
              );
            })}

            {hkRoomNoteItems.length === 0 && dirtyRooms.length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm font-bold text-slate-500">
                Şu an bekleyen HK işi yok.
              </div>
            )}
          </>
        ) : (
          <>
            {/* Teknik Oda Notları / Arızaları */}
            {teknikRoomNoteItems.map((item) => (
              <div
                key={item.key}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-amber-700">
                    ODA {item.roomNumber} · TEKNİK NOT
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                    {item.note.text}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === item.key}
                  onClick={() =>
                    runAction(item.key, () =>
                      onToggleNoteSolved(item.roomNumber, "teknik", item.note.id)
                    )
                  }
                  className="shrink-0 px-3.5 py-2.5 rounded-lg bg-amber-600 active:bg-amber-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{busyKey === item.key ? "..." : "Tamamlandı"}</span>
                </button>
              </div>
            ))}

            {/* Teknik Bakım / Arıza Görevleri */}
            {openMaintenanceTasks.map((task) => {
              const key = `maint-task-${task.id}`;
              return (
                <div
                  key={key}
                  className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-700">
                      {task.roomNumber ? `ODA ${task.roomNumber}` : "GENEL ALAN"} · TEKNİK GÖREV
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                      {task.title || task.description || "Teknik İş"}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === key}
                    onClick={() => runAction(key, () => onCompleteMaintenanceTask(task))}
                    className="shrink-0 px-3.5 py-2.5 rounded-lg bg-amber-600 active:bg-amber-700 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span>{busyKey === key ? "..." : "Tamamlandı"}</span>
                  </button>
                </div>
              );
            })}

            {teknikRoomNoteItems.length === 0 && openMaintenanceTasks.length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm font-bold text-slate-500">
                Şu an bekleyen Teknik işi yok.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}