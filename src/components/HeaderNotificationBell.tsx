import React, { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Sparkles, Wrench, DoorOpen, ChevronRight } from "lucide-react";
import {
  isUnreadForDept,
  markAllPoolItemsReadForDept,
  markPoolItemReadForDept,
  subscribeNotificationPool,
  type NotificationPoolItem,
  type OperationalDept,
} from "../services/notificationPoolService";
import { normalizeDepartment } from "../utils/departmentRole";

interface HeaderNotificationBellProps {
  currentUserRole: string;
  actorName: string;
  onNavigateItem: (item: NotificationPoolItem) => void;
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function HeaderNotificationBell({
  currentUserRole,
  actorName,
  onNavigateItem,
}: HeaderNotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationPoolItem[]>([]);
  const [busyAll, setBusyAll] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const viewerDept: OperationalDept = normalizeDepartment(currentUserRole);

  useEffect(() => {
    const unsub = subscribeNotificationPool(viewerDept, (poolItems) => {
      setItems(poolItems);
    });
    return () => unsub();
  }, [viewerDept]);

  // Dışarı tıklayınca paneli kapat
  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const unreadItems = items.filter((it) => isUnreadForDept(it, viewerDept));

  const handleItemClick = async (item: NotificationPoolItem) => {
    setOpen(false);
    try {
      await markPoolItemReadForDept(item.id, viewerDept, actorName || viewerDept);
    } catch (err) {
      console.warn("Bildirim okundu işaretlenemedi:", err);
    }
    onNavigateItem(item);
  };

  const handleMarkAllRead = async () => {
    if (unreadItems.length === 0 || busyAll) return;
    setBusyAll(true);
    try {
      await markAllPoolItemsReadForDept(
        unreadItems.map((i) => i.id),
        viewerDept,
        actorName || viewerDept
      );
    } catch (err) {
      console.warn("Tüm bildirimler okundu işaretlenemedi:", err);
    } finally {
      setBusyAll(false);
    }
  };

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Okunmamış Bildirimler"
        className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-cyan-400/40 text-slate-100 text-xs font-bold transition cursor-pointer"
      >
        <Bell className={`w-4 h-4 ${unreadItems.length > 0 ? "text-[#F3E083] animate-pulse" : "text-cyan-300"}`} />
        <span className="hidden md:inline">Bildirimler</span>
        {unreadItems.length > 0 && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-black flex items-center justify-center shadow">
            {unreadItems.length > 99 ? "99+" : unreadItems.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[360px] max-w-[92vw] rounded-xl bg-white text-slate-900 border border-slate-200 shadow-2xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F3E083]" />
              <span className="text-xs font-extrabold">
                Okunmamış Bildirimler ({unreadItems.length})
              </span>
            </div>
            {unreadItems.length > 0 && (
              <button
                type="button"
                disabled={busyAll}
                onClick={() => void handleMarkAllRead()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-emerald-300 cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tümünü Oku</span>
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100">
            {unreadItems.length === 0 ? (
              <div className="p-6 text-center text-xs font-semibold text-slate-500">
                Okunmamış bildirim bulunmuyor.
              </div>
            ) : (
              unreadItems.map((item) => {
                const isTech = item.sourceDept === "TECHNICIAN";
                const isHk = item.sourceDept === "HOUSEKEEPING";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className="w-full text-left px-3.5 py-3 hover:bg-slate-50 transition flex items-start gap-2.5 cursor-pointer"
                  >
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                        isTech
                          ? "bg-sky-100 text-sky-700"
                          : isHk
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {isTech ? (
                        <Wrench className="w-4 h-4" />
                      ) : isHk ? (
                        <Sparkles className="w-4 h-4" />
                      ) : (
                        <DoorOpen className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {formatShortTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                        {item.body}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                          {item.sourceDept === "HOUSEKEEPING"
                            ? "Housekeeping"
                            : item.sourceDept === "TECHNICIAN"
                              ? "Teknik Servis"
                              : "Resepsiyon"}
                        </span>
                        {item.roomNumber && item.roomNumber !== "-" && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-50 text-[10px] font-bold text-cyan-800">
                            Oda {item.roomNumber}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
