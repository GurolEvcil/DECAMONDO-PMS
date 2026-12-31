import { pushToNotificationPool } from "../../services/notificationPoolService";
import React, { useEffect, useState } from "react";
import { collection, onSnapshot, doc, getDoc, setDoc, updateDoc, serverTimestamp, query, where } from "firebase/firestore";
import { LogOut, Plus, CheckCircle2 } from "lucide-react";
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
import { registerFcmTokenForDept } from "../../services/fcmPushService";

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
}

export default function MobileFieldApp({
  staffName,
  staffRole,
  channels,
  rooms,
  onLogout,
}: MobileFieldAppProps) {
  const dept = normalizeDepartment(staffRole);
  const isHk = dept === "HOUSEKEEPING";

  const [tab, setTab] = useState<"ROOMS" | "HK" | "TECH">("ROOMS");
  const [statusRoom, setStatusRoom] = useState<MobileRoomItem | null>(null);
  const [ticketSheet, setTicketSheet] = useState<{ open: boolean; target: "TECH" | "HK"; room?: string }>({
    open: false,
    target: isHk ? "TECH" : "HK",
  });
  const [toast, setToast] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [desktopSiteZoom, setDesktopSiteZoom] = useState(1);

  useEffect(() => {
    const calcZoom = () => {
      if (typeof window === "undefined") return;
      const isTouch = (navigator.maxTouchPoints || 0) > 0;
      const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
      if (isTouch && minScreen <= 540 && window.innerWidth >= 700) {
        setDesktopSiteZoom(Number(Math.min(2.5, Math.max(1, window.innerWidth / 390)).toFixed(2)));
      } else {
        setDesktopSiteZoom(1);
      }
    };
    calcZoom();
    window.addEventListener("resize", calcZoom);
    return () => window.removeEventListener("resize", calcZoom);
  }, []);
  const [techTickets, setTechTickets] = useState<SimpleTicket[]>([]);
  const [hkTickets, setHkTickets] = useState<SimpleTicket[]>([]);
  const [inhouseRoomNumbers, setInhouseRoomNumbers] = useState<Set<string>>(new Set());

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
    const u3 = onSnapshot(
      query(collection(db, "reservations"), where("lifecycle", "==", "INHOUSE")),
      (snap) => {
        const set = new Set<string>();
        snap.docs.forEach((d) => {
          const rn = String((d.data() as { roomNumber?: string }).roomNumber || "").trim();
          if (rn) set.add(rn);
        });
        setInhouseRoomNumbers(set);
      },
      () => {}
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  // Ekran koruyucuya geçmeyi önle (Screen Wake Lock API) + kilit ekranı bildirim izni
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && document.visibilityState === "visible") {
          wakeLock = await nav.wakeLock.request("screen");
        }
      } catch {
        // Desteklenmeyen veya pil tasarruf modundaki cihazlarda sessizce yoksay
      }
    };
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, []);

  // İzin zaten verilmişse arka plan FCM Push token'ını otomatik kaydet
  useEffect(() => {
    void registerFcmTokenForDept({ role: staffRole, staffName });
  }, [staffRole, staffName]);

  const handleToggleSoundAndNotifications = () => {
    setSoundEnabled((v) => !v);
    try {
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "default") {
          void Notification.requestPermission().then((perm) => {
            if (perm === "granted") {
              void registerFcmTokenForDept({ role: staffRole, staffName });
            }
          });
        } else if (Notification.permission === "granted") {
          void registerFcmTokenForDept({ role: staffRole, staffName });
        }
      }
    } catch {
      // Sessizce yoksay
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const resolveTicket = async (colName: "tickets" | "hk_tickets", t: SimpleTicket) => {
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, colName, t.id), {
        status: "RESOLVED",
        updatedAt: nowIso,
      });

      // TALEPLER modülü (room_requests/{roomNumber}) içinde çözülen notu kapat ve listeden düşür
      if (t.roomNumber) {
        const reqRef = doc(db, "room_requests", String(t.roomNumber));
        const reqSnap = await getDoc(reqRef);
        if (reqSnap.exists()) {
          const data = reqSnap.data() as Record<string, unknown>;
          const field = colName === "tickets" ? "teknikNotes" : "hkNotes";
          const flagField = colName === "tickets" ? "teknik" : "hk";
          const notes = Array.isArray(data[field]) ? (data[field] as Array<Record<string, unknown>>) : [];
          let changed = false;
          const nextNotes = notes.map((n) => {
            const noteText = typeof n.text === "string" ? n.text.toLowerCase() : "";
            const ticketDesc = (t.description || "").toLowerCase();
            const matches =
              n.id === t.id ||
              n.ticketId === t.id ||
              (t.ticketCode && n.ticketCode === t.ticketCode) ||
              (ticketDesc && noteText.includes(ticketDesc)) ||
              (noteText && ticketDesc.includes(noteText));
            if (matches && !n.solved) {
              changed = true;
              return { ...n, solved: true, solvedAt: nowIso, solvedBy: staffName };
            }
            return n;
          });
          // Resepsiyondan açılan talepte metin birebir örtüşmese bile ilgili odadaki açık notu ÇÖZÜLDÜ (SOLVED) yap
          const finalNotes = changed
            ? nextNotes
            : nextNotes.map((n) => {
                if (!n.solved) {
                  changed = true;
                  return { ...n, solved: true, solvedAt: nowIso, solvedBy: staffName };
                }
                return n;
              });
          if (changed) {
            const hasRemainingOpen = finalNotes.some((n) => !n.solved);
            await setDoc(
              reqRef,
              {
                [field]: finalNotes,
                [flagField]: hasRemainingOpen,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        }
      }

      await pushToNotificationPool({
        dedupKey: `resolve_${t.id}`,
        eventType: "TICKET_STATUS_CHANGED",
        roomNumber: t.roomNumber || "-",
        actorRole: staffRole,
        actorName: staffName,
        title: `Oda ${t.roomNumber || "-"} • ${t.ticketCode || "Talep"} Tamamlandı`,
        body: `${staffName} talebi çözüldü olarak işaretledi.`,
        metadata: { ticketId: t.id, ticketCode: t.ticketCode },
        priority: "NORMAL",
      });
      showToast(`${t.ticketCode || t.id} tamamlandı.`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Talep güncellenemedi.");
    }
  };

  const dirtyCount = rooms.filter((r) => r.isDirty).length;
  const cleanCount = rooms.filter((r) => !r.isDirty && !isRoomBlockedForSale(r.physicalStatus)).length;
  const blockedCount = rooms.filter((r) => isRoomBlockedForSale(r.physicalStatus)).length;
  const openTechCount = techTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED").length;
  const openHkCount = hkTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED").length;
  const activeList = (tab === "TECH" ? techTickets : hkTickets).filter(
    (t) => t.status !== "RESOLVED" && t.status !== "CLOSED"
  );
  const activeTicketRoomNumbers = new Set<string>([
    ...techTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED" && t.roomNumber).map((t) => String(t.roomNumber)),
    ...hkTickets.filter((t) => t.status !== "RESOLVED" && t.status !== "CLOSED" && t.roomNumber).map((t) => String(t.roomNumber)),
  ]);

  return (
    <div style={desktopSiteZoom > 1 ? { zoom: desktopSiteZoom } : undefined} className="min-h-[100dvh] w-full bg-[#f1f5f9] text-[#0f172a] flex flex-col">
      {/* Koyu #0f172a Üst Bar (mobile_field_preview ile birebir) */}
      <header className="sticky top-0 z-30 bg-[#0f172a] text-white px-4 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] flex items-center justify-between gap-2 shadow-md">
        <div className="min-w-0">
          <div className="text-[20px] font-black leading-tight truncate">
            {isHk ? "Housekeeping" : "Teknik Servis"}
          </div>
          <div className="text-[13px] font-semibold text-[#86efac] mt-0.5 truncate">
            ● Çevrimiçi · {staffName}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleSoundAndNotifications}
            className="px-3 py-2 rounded-xl border border-slate-600 bg-slate-900 text-white text-[13px] font-bold cursor-pointer"
          >
            {soundEnabled ? "🔔 Ses Açık" : "🔕 Sessiz"}
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Çıkış"
            className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-5 h-5 text-slate-200" />
          </button>
        </div>
      </header>

      {/* KPI Hapları Şeridi (Kirli / Temiz / OOO/OOS) */}
      <div className="bg-white border-b border-slate-200 px-3.5 py-2.5 flex gap-2 overflow-x-auto no-scrollbar">
        <span className="shrink-0 px-3 py-1.5 rounded-full text-[13px] font-extrabold bg-[#fef3c7] text-[#78350f]">
          Kirli: {dirtyCount}
        </span>
        <span className="shrink-0 px-3 py-1.5 rounded-full text-[13px] font-extrabold bg-[#dcfce7] text-[#14532d]">
          Temiz: {cleanCount}
        </span>
        <span className="shrink-0 px-3 py-1.5 rounded-full text-[13px] font-extrabold bg-[#ffe4e6] text-[#881337]">
          OOO/OOS: {blockedCount}
        </span>
      </div>

      {toast && (
        <div className="mx-3.5 mt-3 p-3.5 rounded-2xl bg-[#16a34a] text-white text-[15px] font-bold shadow">
          {toast}
        </div>
      )}

      {/* Ana İçerik */}
      <main className="flex-1 overflow-y-auto p-3.5 pb-[96px]">
        {tab === "ROOMS" ? (
          <MobileRoomsScreen
            rooms={rooms}
            inhouseRoomNumbers={inhouseRoomNumbers}
            activeTicketRoomNumbers={activeTicketRoomNumbers}
            isHousekeeping={isHk}
            onOpenStatus={(r) => setStatusRoom(r)}
            onOpenCrossTicket={(roomNumber, target) =>
              setTicketSheet({ open: true, target, room: roomNumber })
            }
          />
        ) : (
          <div className="space-y-3.5">
            <button
              type="button"
              onClick={() => setTicketSheet({ open: true, target: tab })}
              className="w-full min-h-[54px] rounded-[14px] bg-[#0f172a] text-[#fde047] text-[16px] font-extrabold flex items-center justify-center gap-2 shadow cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>{tab === "TECH" ? "Yeni Teknik Arıza Aç" : "Yeni HK Talebi Aç"}</span>
            </button>

            {activeList.length === 0 ? (
              <div className="bg-white rounded-[20px] p-6 text-center text-[16px] font-semibold text-slate-500 border border-slate-200">
                Aktif kayıt bulunmuyor.
              </div>
            ) : (
              activeList.map((t) => {
                const isDone = t.status === "RESOLVED" || t.status === "CLOSED";
                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-[20px] p-4 border border-slate-200 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[24px] font-black text-[#0f172a]">
                        Oda {t.roomNumber || "-"}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full text-[13px] font-extrabold ${
                          isDone ? "bg-[#16a34a] text-white" : "bg-[#e11d48] text-white"
                        }`}
                      >
                        {isDone ? "ÇÖZÜLDÜ" : "AÇIK"}
                      </span>
                    </div>
                    <div className="text-[16px] font-semibold text-slate-600">
                      {t.description || t.category || "Talep"}
                    </div>
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => void resolveTicket(tab === "TECH" ? "tickets" : "hk_tickets", t)}
                        className="w-full min-h-[54px] rounded-[14px] bg-[#16a34a] text-white text-[16px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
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

      {/* 70px Sabit Alt 3'lü Menü (mobile_field_preview ile birebir) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 h-[70px] pb-[env(safe-area-inset-bottom)] bg-white border-t border-slate-300 grid grid-cols-3 p-1.5 gap-1.5 shadow-2xl">
        <button
          type="button"
          onClick={() => setTab("ROOMS")}
          className={`rounded-[14px] text-[13px] font-extrabold flex flex-col items-center justify-center cursor-pointer ${
            tab === "ROOMS" ? "bg-[#0f172a] text-[#fde047]" : "text-slate-600"
          }`}
        >
          <span>🚪 Odalar</span>
        </button>
        {channels.includes("HK") && (
          <button
            type="button"
            onClick={() => setTab("HK")}
            className={`rounded-[14px] text-[13px] font-extrabold flex flex-col items-center justify-center cursor-pointer ${
              tab === "HK" ? "bg-[#0f172a] text-[#fde047]" : "text-slate-600"
            }`}
          >
            <span>✨ HK ({openHkCount})</span>
          </button>
        )}
        {channels.includes("TECH") && (
          <button
            type="button"
            onClick={() => setTab("TECH")}
            className={`rounded-[14px] text-[13px] font-extrabold flex flex-col items-center justify-center cursor-pointer ${
              tab === "TECH" ? "bg-[#0f172a] text-[#fde047]" : "text-slate-600"
            }`}
          >
            <span>🔧 Teknik ({openTechCount})</span>
          </button>
        )}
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

      {soundEnabled && (
        <CrossDeptAlertOverlay
          currentUserRole={staffRole}
          onSelectChannel={(d) => setTab(d)}
        />
      )}
    </div>
  );
}
