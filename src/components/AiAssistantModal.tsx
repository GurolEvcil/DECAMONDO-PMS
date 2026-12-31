import React, { useMemo, useState } from "react";
import { Sparkles, Send, X, CheckCircle2, AlertCircle, Loader2, Ban } from "lucide-react";
import type {
  ArchivedRoomRequestItem,
  GuestCrmProfile,
  HotelRoom,
  LostFoundItem,
  PreventiveMaintenanceTask,
  Reservation,
  RoomCategory,
  RoomChangeLogEntry,
  RoomRequests,
} from "../App";
import { getCatalogItemEurPrice, type PosCatalogItem } from "../types/pms";

export interface AiProposedAction {
  type: "POST_CATALOG_ITEM" | "POST_CUSTOM_ITEM";
  roomNumber: string;
  catalogItemId?: string;
  catalogItemName?: string;
  category?: string;
  description?: string;
  quantity: number;
  unitEur: number;
  status?: "PENDING" | "CONFIRMED" | "CANCELLED";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: AiProposedAction[];
  isError?: boolean;
}

export interface AiAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservations: Reservation[];
  rooms: HotelRoom[];
  categories: RoomCategory[];
  systemToday: string;
  posCatalog: PosCatalogItem[];
  exchangeRates: { EUR: number };
  guestProfiles?: GuestCrmProfile[];
  lostFoundItems?: LostFoundItem[];
  roomRequests?: Record<string, RoomRequests>;
  archivedRoomRequests?: ArchivedRoomRequestItem[];
  maintenanceTasks?: PreventiveMaintenanceTask[];
  roomChangeLogs?: RoomChangeLogEntry[];
  onPostPosOrderToRoom: (params: {
    reservation: Reservation;
    items: { catalogItem: PosCatalogItem; qty: number }[];
    folioBucket: "GUEST" | "COMPANY";
  }) => Promise<void>;
  onPostCustomCharge: (
    reservation: Reservation,
    serviceNote: string,
    eurAmountStr: string
  ) => Promise<void>;
}

export default function AiAssistantModal({
  isOpen,
  onClose,
  reservations,
  rooms,
  categories,
  systemToday,
  posCatalog,
  exchangeRates,
  guestProfiles = [],
  lostFoundItems = [],
  roomRequests = {},
  archivedRoomRequests = [],
  maintenanceTasks = [],
  roomChangeLogs = [],
  onPostPosOrderToRoom,
  onPostCustomCharge,
}: AiAssistantModalProps) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [executingKey, setExecutingKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "ai-welcome",
      role: "assistant",
      text: "Merhaba! Oda harcamalarını Alt Folyo'ya işleyebilir, ayrıca tüm rezervasyonlar (aktif ve arşiv), Check-Out kayıtları ve oda rack durumları (boş/kirli, Out of Order, müsait/temiz) hakkında sorularınızı yanıtlayabilirim.",
    },
  ]);

  const latestEodEurRate = Number(exchangeRates?.EUR) > 0 ? Number(exchangeRates.EUR) : 36.5;

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const inhouseRooms = useMemo(() => {
    return reservations
      .filter((r) => r.lifecycle === "INHOUSE" && r.roomNumber)
      .map((r) => ({
        roomNumber: String(r.roomNumber),
        guestName: `${r.firstName} ${r.lastName}`.trim(),
        resCode: r.resCode,
      }));
  }, [reservations]);

  const allReservationsSummary = useMemo(() => {
    return reservations.map((r) => ({
      resCode: r.resCode,
      guestName: `${r.firstName} ${r.lastName}`.trim(),
      phone: r.phone || undefined,
      email: r.email || undefined,
      companyName: r.companyName || undefined,
      roomNumber: r.roomNumber || "Atanmadı",
      category: categoryNameMap.get(r.categoryId) || r.categoryId,
      lifecycle: r.lifecycle,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      nights: r.nights,
      accommodationType: r.accommodationType,
      totalAmountTL: r.totalAmount,
      paidAmountTL: r.paidAmount,
      remainingTL: Math.max(0, r.totalAmount - r.paidAmount),
      paymentStatus: r.paymentStatus,
      channel: r.channelName || "-",
      checkedInAt: r.checkedInAt || undefined,
      checkedOutAt: r.checkedOutAt || undefined,
      cancellationReason: r.cancellationReason || undefined,
      extraChargesCount: Array.isArray(r.extraCharges) ? r.extraCharges.length : 0,
      notes: r.notes ? r.notes.slice(0, 120) : undefined,
    }));
  }, [reservations, categoryNameMap]);

  const roomRackSummary = useMemo(() => {
    return rooms.map((rm) => {
      const inhouseGuest = reservations.find(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === rm.roomNumber
      );
      const todayArrival = reservations.find(
        (r) =>
          r.lifecycle === "CONFIRMED" &&
          r.roomNumber === rm.roomNumber &&
          r.checkIn === systemToday
      );
      let rackStatus = "BOŞ & TEMİZ (MÜSAİT)";
      if (rm.physicalStatus === "OUT_OF_ORDER") {
        rackStatus = "OUT OF ORDER (ARIZA / BLOK)";
      } else if (rm.physicalStatus === "CLOSED_TO_SALES") {
        rackStatus = "CLOSED TO SALES (SATIŞA KAPALI)";
      } else if (inhouseGuest) {
        rackStatus =
          inhouseGuest.checkOut <= systemToday
            ? `DUE OUT (ÇIKIŞ BEKLENİYOR)${rm.isDirty ? " · KİRLİ" : " · TEMİZ"}`
            : `INHOUSE (DOLU)${rm.isDirty ? " · KİRLİ" : " · TEMİZ"}`;
      } else if (rm.isDirty) {
        rackStatus = "BOŞ & KİRLİ";
      }
      return {
        roomNumber: rm.roomNumber,
        floor: rm.floor,
        category: categoryNameMap.get(rm.categoryId) || rm.categoryId,
        physicalStatus: rm.physicalStatus,
        isDirty: Boolean(rm.isDirty),
        isLocked: Boolean(rm.isLocked),
        rackStatus,
        activeGuest: inhouseGuest
          ? `${inhouseGuest.firstName} ${inhouseGuest.lastName} (${inhouseGuest.resCode})`
          : undefined,
        todayArrivalGuest: todayArrival
          ? `${todayArrival.firstName} ${todayArrival.lastName} (${todayArrival.resCode})`
          : undefined,
        statusNote: rm.statusReason || rm.oooReason || undefined,
      };
    });
  }, [rooms, reservations, categoryNameMap, systemToday]);

  const crmProfilesSummary = useMemo(() => {
    return guestProfiles.map((p) => ({
      name: `${p.firstName} ${p.lastName}`.trim(),
      phone: p.phone || undefined,
      email: p.email || undefined,
      vipTier: p.vipTier,
      nationality: p.nationality || undefined,
      companyName: p.companyName || undefined,
      totalStays: p.totalStays ?? 0,
      totalSpentTL: p.totalSpentTL ?? 0,
      preferences: p.preferences || undefined,
      notes: p.notes ? p.notes.slice(0, 120) : undefined,
      blacklistReason: p.blacklistReason || undefined,
    }));
  }, [guestProfiles]);

  const lostFoundSummary = useMemo(() => {
    return lostFoundItems.map((it) => ({
      itemName: it.itemName,
      category: it.category,
      location: it.foundLocation,
      roomNumber: it.roomNumber || undefined,
      foundDate: it.foundDate,
      foundBy: it.foundBy || undefined,
      status: it.status,
      guestName: it.guestName || undefined,
      claimedBy: it.claimedBy || undefined,
      claimedAt: it.claimedAt || undefined,
      notes: it.notes ? it.notes.slice(0, 120) : undefined,
    }));
  }, [lostFoundItems]);

  const roomRequestsSummary = useMemo(() => {
    const active: Array<Record<string, unknown>> = [];
    Object.entries(roomRequests || {}).forEach(([roomNumber, req]) => {
      if (!req) return;
      const pushList = (dept: string, arr?: Array<{ text?: string; solved?: boolean; wakeupTime?: string; archivedAtDate?: string; createdAt?: number }>) => {
        if (!Array.isArray(arr)) return;
        arr.forEach((n) => {
          if (!n?.text) return;
          active.push({
            roomNumber,
            dept,
            text: n.text,
            solved: Boolean(n.solved),
            wakeupTime: n.wakeupTime || undefined,
            archivedAtDate: n.archivedAtDate || undefined,
          });
        });
      };
      pushList("teknik", req.teknikNotes);
      pushList("hk", req.hkNotes);
      pushList("resepsiyon", req.resepsiyonNotes);
    });
    const archived = (archivedRoomRequests || []).slice(0, 40).map((a) => ({
      roomNumber: a.roomNumber,
      guestName: a.guestName,
      dept: a.department,
      text: a.text,
      solved: a.solved,
      archivedAtDate: a.archivedAtDate,
    }));
    return { active, archived };
  }, [roomRequests, archivedRoomRequests]);

  const maintenanceSummary = useMemo(() => {
    return (maintenanceTasks || []).map((t) => ({
      title: t.title,
      roomNumber: t.roomNumber || undefined,
      category: t.category,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate || undefined,
      notes: t.notes ? t.notes.slice(0, 100) : undefined,
    }));
  }, [maintenanceTasks]);

  const roomChangeLogsSummary = useMemo(() => {
    return (roomChangeLogs || []).slice(0, 30).map((l) => ({
      resCode: l.resCode,
      guestName: l.guestName,
      fromRoom: l.fromRoomNumber,
      toRoom: l.toRoomNumber || "Havuz",
      reason: l.reason || undefined,
      changedAt: l.changedAt,
    }));
  }, [roomChangeLogs]);

  const activeCatalogPayload = useMemo(() => {
    return posCatalog
      .filter((c) => c.isActive)
      .map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        eurPrice: getCatalogItemEurPrice(c),
      }));
  }, [posCatalog]);

  if (!isOpen) return null;

  const sendMessage = async (textOverride?: string) => {
    const clean = (textOverride ?? input).trim();
    if (!clean || isLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setIsLoading(true);

    try {
      const resp = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          systemToday: (() => {
            try {
              const [y, m, d] = (systemToday || "").split("-").map(Number);
              if (y && m && d) {
                const trLabel = new Date(y, m - 1, d).toLocaleDateString("tr-TR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                });
                return `${systemToday} (${trLabel})`;
              }
            } catch {
              // ignore
            }
            return systemToday;
          })(),
          catalog: activeCatalogPayload,
          inhouseRooms,
          allReservations: allReservationsSummary,
          roomRack: roomRackSummary,
          crmProfiles: crmProfilesSummary,
          lostAndFound: lostFoundSummary,
          roomRequests: roomRequestsSummary,
          maintenanceTasks: maintenanceSummary,
          roomChangeLogs: roomChangeLogsSummary,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        success?: boolean;
        reply?: string;
        actions?: AiProposedAction[];
        error?: string;
      } | null;

      if (!resp.ok || !data?.success) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            text: data?.error || `Yapay zeka servisi hatası (HTTP ${resp.status})`,
            isError: true,
          },
        ]);
        return;
      }

      const normalizedActions = (data.actions || []).map((a) => ({
        ...a,
        quantity: Math.max(1, Number(a.quantity) || 1),
        unitEur: Math.max(0, Number(a.unitEur) || 0),
        status: "PENDING" as const,
      }));

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: data.reply || "İşlem hazırlandı.",
          actions: normalizedActions,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: err instanceof Error ? err.message : "Bağlantı hatası oluştu.",
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const updateActionStatus = (
    msgId: string,
    idx: number,
    status: "CONFIRMED" | "CANCELLED"
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId && m.actions
          ? {
              ...m,
              actions: m.actions.map((a, i) => (i === idx ? { ...a, status } : a)),
            }
          : m
      )
    );
  };

  const handleConfirmAction = async (
    msgId: string,
    idx: number,
    action: AiProposedAction
  ) => {
    const key = `${msgId}:${idx}`;
    if (executingKey) return;
    const res = reservations.find(
      (r) =>
        r.lifecycle === "INHOUSE" &&
        String(r.roomNumber || "").toUpperCase() === String(action.roomNumber || "").toUpperCase()
    );
    if (!res) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: `Oda ${action.roomNumber} şu anda INHOUSE durumda değil; işlem iptal edildi.`,
          isError: true,
        },
      ]);
      updateActionStatus(msgId, idx, "CANCELLED");
      return;
    }

    setExecutingKey(key);
    try {
      if (action.type === "POST_CATALOG_ITEM" && action.catalogItemId) {
        const catalogItem = posCatalog.find((c) => c.id === action.catalogItemId);
        if (catalogItem) {
          await onPostPosOrderToRoom({
            reservation: res,
            items: [{ catalogItem, qty: action.quantity }],
            folioBucket: "GUEST",
          });
          updateActionStatus(msgId, idx, "CONFIRMED");
          return;
        }
      }

      const totalEur = Number((action.unitEur * action.quantity).toFixed(2));
      const label =
        action.description ||
        `${action.category || "POS"}: ${action.catalogItemName || "Hizmet"} x${action.quantity} (${totalEur.toFixed(2)} €)`;
      await onPostCustomCharge(res, label, totalEur.toFixed(2));
      updateActionStatus(msgId, idx, "CONFIRMED");
    } finally {
      setExecutingKey(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yapay Zeka Asistanı"
      className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl h-[80vh] max-h-[680px] flex flex-col overflow-hidden"
      >
        <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-violet-950 text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-400/40 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-violet-300" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide">
                YAPAY ZEKA ASİSTANI (Gemini)
              </h2>
              <p className="text-[11px] text-slate-300">
                Doğal dille Alt Folyo / POS &amp; Minibar işlemi · 1 € = {latestEodEurRate.toFixed(4)} TL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white cursor-pointer p-1"
            title="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-slate-50/50">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col gap-2 max-w-[90%] ${
                m.role === "user" ? "self-end items-end" : "self-start items-start"
              }`}
            >
              <div
                className={`px-3.5 py-2.5 rounded-xl text-xs leading-relaxed shadow-2xs ${
                  m.role === "user"
                    ? "bg-indigo-600 text-white font-semibold"
                    : m.isError
                      ? "bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-start gap-2"
                      : "bg-white border border-slate-200 text-slate-800"
                }`}
              >
                {m.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />}
                <span>{m.text}</span>
              </div>

              {m.actions &&
                m.actions.map((act, idx) => {
                  const totalEur = Number((act.unitEur * act.quantity).toFixed(2));
                  const totalTl = Math.round(totalEur * latestEodEurRate);
                  const roomGuest = inhouseRooms.find(
                    (r) => r.roomNumber.toUpperCase() === act.roomNumber.toUpperCase()
                  );
                  const isBusy = executingKey === `${m.id}:${idx}`;
                  return (
                    <div
                      key={`${m.id}-act-${idx}`}
                      className="w-full min-w-[290px] bg-white border-2 border-indigo-200 rounded-xl p-3 shadow-xs text-xs flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-indigo-950">
                          Oda {act.roomNumber}{" "}
                          {roomGuest ? `(${roomGuest.guestName})` : "(INHOUSE değil)"}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                          {act.category || "POS"}
                        </span>
                      </div>
                      <div className="text-slate-700 font-semibold">
                        {act.catalogItemName || act.description} × {act.quantity}
                      </div>
                      <div className="font-mono font-extrabold text-emerald-700">
                        {totalEur.toFixed(2)} € ({totalTl.toLocaleString("tr-TR")} TL) → Misafir Alt Folyo
                      </div>

                      {act.status === "PENDING" ? (
                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => updateActionStatus(m.id, idx, "CANCELLED")}
                            className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                          >
                            İptal
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || !roomGuest}
                            onClick={() => void handleConfirmAction(m.id, idx, act)}
                            className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-[11px] cursor-pointer"
                          >
                            {isBusy ? "İşleniyor..." : "Onayla ve Alt Folyoya İşle"}
                          </button>
                        </div>
                      ) : act.status === "CONFIRMED" ? (
                        <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-[11px] pt-1 border-t border-slate-100">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Misafir Alt Folyosuna İşlendi</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-slate-400 font-bold text-[11px] pt-1 border-t border-slate-100">
                          <Ban className="w-3.5 h-3.5" />
                          <span>İptal Edildi</span>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ))}

          {isLoading && (
            <div className="self-start flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
              <span>Gemini analiz ediyor...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Yapmak istediğiniz işlemi yazın..."
            className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gönder</span>
          </button>
        </form>
      </div>
    </div>
  );
}
