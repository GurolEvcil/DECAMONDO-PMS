import React, { useEffect, useState } from "react";
import { collection, onSnapshot, doc, updateDoc } from "firebase/firestore";
import { DoorOpen, Wrench, Sparkles, LogOut, Plus, CheckCircle2 } from "lucide-react";
import { db } from "../../firebase";
import MobileRoomsScreen from "./MobileRoomsScreen";
import {
  MobileCrossTicketSheet,
  MobileRoomStatusSheet,
  type MobileRoomItem,
} from "./MobileBottomSheets";
import CrossDeptAlertOverlay from "../CrossDeptAlertOverlay";
import { normalizeDepartment } from "../../utils/departmentRole";
import { isRoomBlockedForSale } from "../../utils/triDeptOps";

interface MobileFieldAppProps {
  staffName: string;
  staffPhone: string;
  staffRole: string;
  channels: Array<"TECH" | "HK">;
  rooms: MobileRoomItem[];
  onLogout: () => void;
}

interface SimpleTicket {
  id: string;
  ticketCode?: string;
  roomNumber?: string;
  description?: string;
  category?: string;
  status?: string;
  isArchived?: boolean;
  createdByName?: string;
  createdAt?: string;
}

export default function MobileFieldApp({
  staffName,
  staffPhone,
  staffRole,
  channels,
  rooms,
  onLogout,
}: MobileFieldAppProps) {
  const dept = normalizeDepartment(staffRole);
  const isHk = dept === "HOUSEKEEPING";

  const [tab, setTab] = useState<"ROOMS" | "HK" | "TECH">(isHk ? "ROOMS" : "TECH");
  const [statusRoom, setStatusRoom] = useState<MobileRoomItem | null>(null);
  const [ticketSheet, setTicketSheet] = useState<{ open: boolean; target: "TECH" | "HK"; room?: string }>({
    open: false,
    target: isHk ? "TECH" : "HK",
  });
  const [toast, setToast] = useState("");
  const [techTickets, setTechTickets] = useState<SimpleTicket[]>([]);
  const [hkTickets, setHkTickets] = useState<SimpleTicket[]>([]);

  useEffect(() => {
    const u1 = onSnapshot(collection(db, "tickets"), (snap) => {
      setTechTickets(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SimpleTicket, "id">) }))
          .filter((t) => !t.isArchived)
      );
    });
    const u2 = onSnapshot(collection(db, "hk_tickets"), (snap) => {
      setHkTickets(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SimpleTicket, "id">) }))
          .filter((t) => !t.isArchived)
      );
    });
    return () => {
      u1();
      u2();
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const resolveTicket = async (colName: "tickets" | "hk_tickets", t: SimpleTicket) => {
    try {
      await updateDoc(doc(db, colName, t.id), {
        status: "RESOLVED",
        updatedAt: new Date().toISOString(),
      });
      showToast(`${t.ticketCode || t.id} tamamlandı.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Talep güncellenemedi.");
    }
  };

  const dirtyCount = rooms.filter((r) => r.isDirty).length;
  const blockedCount = rooms.filter((r) => isRoomBlockedForSale(r.physicalStatus)).length;
  const openTechCount = techTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED").length;
  const openHkCount = hkTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED").length;

  const activeList = tab === "TECH" ? techTickets : hkTickets;

  return (
    <div className="min-h-[100dvh] w-full bg-slate-100 text-slate-900 flex flex-col">
      {/* 60px Sabit Üst Bar */}
      <header className={`sticky top-0 z-30 h-[64px] pt-[env(safe-area-inset-top)] px-4 flex items-center justify-between shadow-md ${isHk ? "bg-[#90B780] text-slate-950" : "bg-slate-900 text-white border-b-2 border-[#B7E6EC]"}`}>
        <div className="min-w-0">
          <div className="text-lg font-extrabold leading-tight truncate">
            {isHk ? "Housekeeping" : "Teknik Servis"}
          </div>
          <div className={`text-sm font-bold truncate ${isHk ? "text-slate-900/80" : "text-[#B7E6EC]"}`}>
            ● {staffName} · {staffPhone}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label="Çıkış"
          className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <LogOut className="w-5 h-5 text-slate-200" />
        </button>
      </header>

      {/* Kaydırılabilir Büyük KPI Özet Şeridi */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex gap-2 overflow-x-auto no-scrollbar">
        <span className="shrink-0 px-3.5 py-2 rounded-full text-sm font-bold bg-amber-100 text-amber-950">
          Kirli: {dirtyCount}
        </span>
        <span className="shrink-0 px-3.5 py-2 rounded-full text-sm font-bold bg-rose-100 text-rose-950">
          OOO/OOS: {blockedCount}
        </span>
        <span className="shrink-0 px-3.5 py-2 rounded-full text-sm font-bold bg-sky-100 text-sky-950">
          Açık Arıza: {openTechCount}
        </span>
        <span className="shrink-0 px-3.5 py-2 rounded-full text-sm font-bold bg-emerald-100 text-emerald-950">
          HK Talep: {openHkCount}
        </span>
      </div>

      {toast && (
        <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-emerald-600 text-white text-base font-bold shadow">
          {toast}
        </div>
      )}

      {/* Ana İçerik */}
      <main className="flex-1 p-4 pb-28">
        {tab === "ROOMS" ? (
          <MobileRoomsScreen
            rooms={rooms}
            isHousekeeping={isHk}
            onOpenStatus={(r) => setStatusRoom(r)}
            onOpenCrossTicket={(roomNumber, target) =>
              setTicketSheet({ open: true, target, room: roomNumber })
            }
          />
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setTicketSheet({ open: true, target: tab })}
              className="w-full h-14 rounded-2xl bg-slate-900 text-amber-300 text-base font-extrabold flex items-center justify-center gap-2 shadow cursor-pointer"
            >
              <Plus className="w-6 h-6" />
              <span>{tab === "TECH" ? "Yeni Teknik Arıza Aç" : "Yeni HK Talebi Aç"}</span>
            </button>

            {activeList.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 text-center text-base font-semibold text-slate-500 border border-slate-200">
                Aktif kayıt bulunmuyor.
              </div>
            ) : (
              activeList.map((t) => {
                const isDone = t.status === "RESOLVED" || t.status === "CLOSED";
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xl font-black text-slate-900 font-mono">
                        Oda {t.roomNumber || "-"}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-extrabold ${
                          isDone ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
                        }`}
                      >
                        {isDone ? "ÇÖZÜLDÜ" : "AÇIK"}
                      </span>
                    </div>
                    <div className="text-base leading-snug text-slate-800 font-medium">
                      {t.description || t.category || "Talep"}
                    </div>
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => void resolveTicket(tab === "TECH" ? "tickets" : "hk_tickets", t)}
                        className="w-full min-h-[52px] rounded-xl bg-emerald-600 text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Tamamlandı İşaretle</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* 68px Sabit Alt Navigasyon Çubuğu */}
      <nav className="fixed bottom-0 inset-x-0 z-40 h-[68px] pb-[env(safe-area-inset-bottom)] bg-white border-t border-slate-200 shadow-2xl px-2">
        <div className="grid grid-cols-3 h-full gap-1.5 py-1.5">
          <button
            type="button"
            onClick={() => setTab("ROOMS")}
            className={`rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm font-extrabold cursor-pointer ${
              tab === "ROOMS" ? "bg-slate-900 text-amber-300" : "text-slate-600"
            }`}
          >
            <DoorOpen className="w-6 h-6" />
            <span>Odalar</span>
          </button>
          {channels.includes("HK") && (
            <button
              type="button"
              onClick={() => setTab("HK")}
              className={`rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm font-extrabold cursor-pointer ${
                tab === "HK" ? "bg-[#90B780] text-slate-950" : "text-slate-600"
              }`}
            >
              <Sparkles className="w-6 h-6" />
              <span>HK ({openHkCount})</span>
            </button>
          )}
          {channels.includes("TECH") && (
            <button
              type="button"
              onClick={() => setTab("TECH")}
              className={`rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm font-extrabold cursor-pointer ${
                tab === "TECH" ? "bg-[#B7E6EC] text-slate-950" : "text-slate-600"
              }`}
            >
              <Wrench className="w-6 h-6" />
              <span>Teknik ({openTechCount})</span>
            </button>
          )}
        </div>
      </nav>

      <MobileRoomStatusSheet
        room={statusRoom}
        actorRole={staffRole}
        actorName={staffName}
        onClose={() => setStatusRoom(null)}
        onSuccess={showToast}
      />

      <MobileCrossTicketSheet
        open={ticketSheet.open}
        targetType={ticketSheet.target}
        defaultRoomNumber={ticketSheet.room}
        rooms={rooms}
        actorRole={staffRole}
        actorName={staffName}
        onClose={() => setTicketSheet((p) => ({ ...p, open: false }))}
        onSuccess={showToast}
      />

      <CrossDeptAlertOverlay
        currentUserRole={staffRole}
        onSelectChannel={(d) => setTab(d)}
      />
    </div>
  );
}
