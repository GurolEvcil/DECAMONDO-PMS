import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import {
  HK_CATEGORY_OPTIONS,
  HK_PRIORITY_OPTIONS,
  TICKET_CATEGORY_OPTIONS,
  TICKET_PRIORITY_OPTIONS,
  type HkTicket,
  type MaintenanceTicket,
  type TicketMessage,
  type TicketSenderRole,
} from "../types/pms";
import {
  markTicketMessagesRead,
  resolveTicketAndTransferToHousekeeping,
  sendTicketMessage,
  subscribeToTicketMessages,
  subscribeToTickets,
} from "../services/ticketMessagingService";
import {
  markHkTicketMessagesRead,
  resolveHkTicketAndMarkRoomClean,
  sendHkTicketMessage,
  subscribeToHkTicketMessages,
  subscribeToHkTickets,
} from "../services/hkMessagingService";
import { compressImageToDataUrl } from "../utils/imageCompress";
import ReceptionTicketCreateModal, {
  type PmsRoomSummary,
} from "./ReceptionTicketCreateModal";

interface TechMessagingPanelProps {
  rooms: PmsRoomSummary[];
  currentUserRole: TicketSenderRole;
  currentUserName: string;
}

type UnifiedFeedItem =
  | { kind: "TECH"; raw: MaintenanceTicket }
  | { kind: "HK"; raw: HkTicket };

export default function TechMessagingPanel({
  rooms,
  currentUserRole,
  currentUserName,
}: TechMessagingPanelProps) {
  const [techTickets, setTechTickets] = useState<MaintenanceTicket[]>([]);
  const [hkTickets, setHkTickets] = useState<HkTicket[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "RESOLVED" | "ALL">("ACTIVE");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const unsubTech = subscribeToTickets(setTechTickets);
    const unsubHk = subscribeToHkTickets(setHkTickets);
    return () => {
      unsubTech();
      unsubHk();
    };
  }, []);

  const allItems = useMemo<UnifiedFeedItem[]>(() => {
    const merged: UnifiedFeedItem[] = [
      ...techTickets.map((raw): UnifiedFeedItem => ({ kind: "TECH", raw })),
      ...hkTickets.map((raw): UnifiedFeedItem => ({ kind: "HK", raw })),
    ];
    return merged.sort((a, b) =>
      b.raw.updatedAt.localeCompare(a.raw.updatedAt)
    );
  }, [techTickets, hkTickets]);

  useEffect(() => {
    setSelectedKey((prev) => {
      if (prev && allItems.some((item) => `${item.kind}:${item.raw.id}` === prev)) {
        return prev;
      }
      const first = allItems[0];
      return first ? `${first.kind}:${first.raw.id}` : null;
    });
  }, [allItems]);

  const selectedItem = useMemo(
    () => allItems.find((item) => `${item.kind}:${item.raw.id}` === selectedKey) || null,
    [allItems, selectedKey]
  );

  useEffect(() => {
    if (!selectedItem) {
      setMessages([]);
      return;
    }
    if (selectedItem.kind === "TECH") {
      return subscribeToTicketMessages(selectedItem.raw.id, (msgs) => {
        setMessages(msgs);
        void markTicketMessagesRead(selectedItem.raw.id, msgs, currentUserRole);
      });
    }
    return subscribeToHkTicketMessages(selectedItem.raw.id, (msgs) => {
      setMessages(msgs);
      void markHkTicketMessagesRead(selectedItem.raw.id, msgs, currentUserRole);
    });
  }, [selectedItem, currentUserRole]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const filteredItems = useMemo(() => {
    if (statusFilter === "ACTIVE") {
      return allItems.filter((item) => item.raw.status !== "RESOLVED");
    }
    if (statusFilter === "RESOLVED") {
      return allItems.filter((item) => item.raw.status === "RESOLVED");
    }
    return allItems;
  }, [allItems, statusFilter]);

  const activeCount = useMemo(
    () => allItems.filter((item) => item.raw.status !== "RESOLVED").length,
    [allItems]
  );

  const liveRoomForSelected = useMemo(() => {
    if (!selectedItem) return null;
    return rooms.find((r) => r.roomNumber === selectedItem.raw.roomNumber) || null;
  }, [rooms, selectedItem]);

  const handleAttachImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setDraftImage(compressed);
    } catch {
      // Sessizce yoksay
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (!draftText.trim() && !draftImage) return;
    setIsSending(true);
    try {
      if (selectedItem.kind === "TECH") {
        await sendTicketMessage({
          ticket: selectedItem.raw,
          senderRole: currentUserRole,
          senderName: currentUserName,
          text: draftText,
          imageDataUrl: draftImage,
        });
      } else {
        await sendHkTicketMessage({
          ticket: selectedItem.raw,
          senderRole: currentUserRole,
          senderName: currentUserName,
          text: draftText,
          imageDataUrl: draftImage,
        });
      }
      setDraftText("");
      setDraftImage(null);
    } finally {
      setIsSending(false);
    }
  };

  const handleProofAndResolve = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedItem) return;
    setIsResolving(true);
    try {
      const proof = await compressImageToDataUrl(file);
      if (selectedItem.kind === "TECH") {
        await resolveTicketAndTransferToHousekeeping({
          ticket: selectedItem.raw,
          resolverRole: currentUserRole,
          resolverName: currentUserName,
          resolutionNote: draftText.trim() || "Onarım kanıt fotoğrafı eklendi.",
          proofImageDataUrl: proof,
        });
      } else {
        await resolveHkTicketAndMarkRoomClean({
          ticket: selectedItem.raw,
          resolverRole: currentUserRole,
          resolverName: currentUserName,
          resolutionNote: draftText.trim() || "Oda hazırlık kanıt fotoğrafı eklendi.",
          proofImageDataUrl: proof,
        });
      }
      setDraftText("");
      setDraftImage(null);
    } finally {
      setIsResolving(false);
    }
  };

  const handleQuickResolve = async () => {
    if (!selectedItem || selectedItem.raw.status === "RESOLVED") return;
    setIsResolving(true);
    try {
      if (selectedItem.kind === "TECH") {
        await resolveTicketAndTransferToHousekeeping({
          ticket: selectedItem.raw,
          resolverRole: currentUserRole,
          resolverName: currentUserName,
          resolutionNote: draftText.trim() || undefined,
          proofImageDataUrl: draftImage,
        });
      } else {
        await resolveHkTicketAndMarkRoomClean({
          ticket: selectedItem.raw,
          resolverRole: currentUserRole,
          resolverName: currentUserName,
          resolutionNote: draftText.trim() || undefined,
          proofImageDataUrl: draftImage,
        });
      }
      setDraftText("");
      setDraftImage(null);
    } finally {
      setIsResolving(false);
    }
  };

  const pmsStatusText = useMemo(() => {
    if (!selectedItem) return "";
    if (liveRoomForSelected?.physicalStatus === "OUT_OF_ORDER") {
      return "PMS Durumu: Arızalı (Out of Service)";
    }
    if (selectedItem.raw.status === "RESOLVED" || liveRoomForSelected?.isDirty) {
      return "PMS Durumu: Housekeeping Kontrol Kuyruğunda (Kirli)";
    }
    return "PMS Durumu: Müsait";
  }, [selectedItem, liveRoomForSelected]);

  return (
    <div className="bg-white dark:bg-zinc-950 rounded-2xl border border-[#6cbac6]/80 dark:border-zinc-800 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-[#B7E6EC] text-slate-950 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#0f333b] text-[#B7E6EC] flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0f333b]/80">
              Resepsiyon &amp; Teknik Servis &amp; Housekeeping Çapraz Senkron Kanalı
            </div>
            <h3 className="text-sm font-extrabold">
              Oda Bazlı Aktif Bildirimler &amp; Mesajlaşma ({activeCount} Açık Bildirim)
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              isOnline
                ? "bg-white/75 text-slate-900 border border-[#6cbac6]/60"
                : "bg-amber-200/90 text-amber-950 border border-amber-500/50"
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isOnline ? "Çevrimiçi Senkron" : "Çevrimdışı Önbellek"}</span>
          </span>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f333b] hover:bg-[#174854] text-white text-xs font-extrabold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Yeni Arıza Bildirimi</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 h-[560px] lg:h-[600px] overflow-hidden">
        <div
          className={`lg:col-span-4 border-r border-slate-200 dark:border-zinc-800 flex flex-col min-h-0 h-full overflow-hidden bg-slate-50/70 dark:bg-zinc-900/50 ${
            selectedItem ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="shrink-0 p-2.5 border-b border-slate-200 dark:border-zinc-800 flex items-center gap-1.5">
            {(
              [
                { id: "ACTIVE", label: `Açık (${activeCount})` },
                { id: "RESOLVED", label: "Çözüldü" },
                { id: "ALL", label: "Tümü" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                  statusFilter === tab.id
                    ? "bg-[#B7E6EC] text-slate-950 border border-[#6cbac6]"
                    : "bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-slate-200/70 dark:divide-zinc-800">
            {filteredItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Bu filtrede aktif bildirim bulunmuyor.
              </div>
            ) : (
              filteredItems.map((item) => {
                const t = item.raw;
                const itemKey = `${item.kind}:${t.id}`;
                const active = itemKey === selectedKey;
                const catLabel =
                  item.kind === "TECH"
                    ? TICKET_CATEGORY_OPTIONS.find((c) => c.id === t.category)?.shortLabel || t.category
                    : HK_CATEGORY_OPTIONS.find((c) => c.id === t.category)?.shortLabel || t.category;
                const prioLabel =
                  item.kind === "TECH"
                    ? TICKET_PRIORITY_OPTIONS.find((p) => p.id === t.priority)?.badgeText || t.priority
                    : HK_PRIORITY_OPTIONS.find((p) => p.id === t.priority)?.badgeText || t.priority;

                return (
                  <button
                    key={itemKey}
                    type="button"
                    onClick={() => setSelectedKey(itemKey)}
                    className={`w-full text-left p-3 transition cursor-pointer ${
                      active
                        ? "bg-[#B7E6EC]/35 dark:bg-[#B7E6EC]/20 border-l-4 border-l-[#3b9aa8]"
                        : "hover:bg-white dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        Oda {t.roomNumber} • {t.occupancyLabel}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-slate-500">
                        #{t.ticketCode}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          item.kind === "TECH"
                            ? "bg-[#B7E6EC]/70 text-[#0f333b]"
                            : "bg-[#90B780]/35 text-[#1f3a18]"
                        }`}
                      >
                        {item.kind === "TECH" ? (
                          <Wrench className="w-2.5 h-2.5" />
                        ) : (
                          <Sparkles className="w-2.5 h-2.5" />
                        )}
                        <span>{item.kind === "TECH" ? "TEKNİK" : "HK"}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 text-[10px] font-bold text-slate-700 dark:text-zinc-200">
                        {catLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          t.priority === "URGENT"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-sky-100 text-sky-700"
                        }`}
                      >
                        {prioLabel}
                      </span>
                      {t.status === "RESOLVED" ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">
                          Çözüldü
                        </span>
                      ) : t.status === "IN_PROGRESS" ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                          İşlemde
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-extrabold">
                          Açık
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-400 truncate">
                      {t.lastMessageText}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div
          className={`lg:col-span-8 flex flex-col min-h-0 h-full overflow-hidden bg-[#efeae2] dark:bg-zinc-950 ${
            !selectedItem ? "hidden lg:flex" : "flex"
          }`}
        >
          {!selectedItem ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
              <Wrench className="w-10 h-10 text-[#3b9aa8] mb-2" />
              <div className="text-sm font-bold">
                Bir oda arıza kanalı seçin veya yeni bildirim açın
              </div>
            </div>
          ) : (
            <>
              <div className="shrink-0 bg-white dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="lg:hidden p-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        Oda {selectedItem.raw.roomNumber} • {selectedItem.raw.occupancyLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#B7E6EC]/40 dark:bg-zinc-800 text-[11px] font-mono font-bold text-[#0f333b] dark:text-zinc-300">
                        #{selectedItem.raw.ticketCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                          selectedItem.kind === "TECH"
                            ? "bg-[#B7E6EC] text-slate-950"
                            : "bg-[#90B780] text-slate-950"
                        }`}
                      >
                        {selectedItem.kind === "TECH" ? "TEKNİK SERVİS" : "HOUSEKEEPING"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-semibold">
                      Açan: {selectedItem.raw.createdByName}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-400">
                    15 gün saklanır
                  </span>
                  {selectedItem.raw.status === "RESOLVED" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-600 text-white">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Çözüldü</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#B7E6EC] text-slate-950">
                      <span>{selectedItem.raw.status === "IN_PROGRESS" ? "İşlemde" : "Açık"}</span>
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`shrink-0 px-3.5 py-1.5 text-xs font-extrabold flex flex-wrap items-center justify-between gap-2 border-b ${
                  liveRoomForSelected?.physicalStatus === "OUT_OF_ORDER"
                    ? "bg-rose-600 text-white border-rose-700"
                    : "bg-[#B7E6EC] text-slate-950 border-[#6cbac6]"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {liveRoomForSelected?.physicalStatus === "OUT_OF_ORDER" ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{pmsStatusText}</span>
                </div>

                {selectedItem.raw.status !== "RESOLVED" && (
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={proofInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleProofAndResolve}
                    />
                    <button
                      type="button"
                      disabled={isResolving}
                      onClick={() => proofInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-extrabold cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Kanıtla &amp; Bitir</span>
                    </button>
                    <button
                      type="button"
                      disabled={isResolving}
                      onClick={handleQuickResolve}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isResolving
                          ? "Aktarılıyor..."
                          : selectedItem.kind === "TECH"
                            ? "Arıza Giderildi (Housekeeping'e Aktar)"
                            : "Temizlendi & Müsait Yap"}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-2.5"
              >
                {messages.map((m) => {
                  const isMine = m.senderRole === currentUserRole;
                  const isSystem = m.senderRole === "SYSTEM";
                  const isReadByOther = m.readBy.some((r) => r !== m.senderRole);

                  if (isSystem) {
                    return (
                      <div key={m.id} className="flex justify-center">
                        <div className="max-w-md bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs font-semibold text-center shadow-xs">
                          <div>{m.text}</div>
                          {m.imageDataUrl && (
                            <img
                              src={m.imageDataUrl}
                              alt="Onarım kanıtı"
                              className="mt-2 max-h-40 rounded-lg mx-auto border border-emerald-200"
                            />
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={m.id}
                      className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 shadow-xs text-xs ${
                          isMine
                            ? "bg-[#d9fdd3] dark:bg-emerald-900 text-slate-900 dark:text-white rounded-br-xs"
                            : "bg-white dark:bg-zinc-800 text-slate-900 dark:text-white rounded-bl-xs"
                        }`}
                      >
                        <div className="text-[10px] font-extrabold text-slate-500 dark:text-zinc-400 mb-0.5">
                          {m.senderName} ({m.senderRole})
                        </div>
                        {m.text && <div className="whitespace-pre-wrap">{m.text}</div>}
                        {m.audioNoteLabel && (
                          <div className="mt-1 px-2 py-1 rounded-lg bg-[#B7E6EC]/45 text-[#0f333b] text-[11px] font-bold">
                            🎙️ {m.audioNoteLabel}
                          </div>
                        )}
                        {m.imageDataUrl && (
                          <img
                            src={m.imageDataUrl}
                            alt="Mesaj eki"
                            className="mt-1.5 max-h-44 rounded-lg border border-black/10 object-cover"
                          />
                        )}
                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString("tr-TR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {isMine &&
                            (isReadByOther ? (
                              <CheckCheck className="w-3.5 h-3.5 text-sky-600" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-slate-400" />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="shrink-0 bg-white dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800 p-2.5 flex flex-col gap-2"
              >
                {draftImage && (
                  <div className="relative inline-block self-start">
                    <img
                      src={draftImage}
                      alt="Ek önizleme"
                      className="h-16 rounded-lg border border-slate-200 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftImage(null)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    ref={chatInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handleAttachImage}
                  />
                  <button
                    type="button"
                    onClick={() => chatInputRef.current?.click()}
                    title="Fotoğraf ekle"
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Oda arızasıyla ilgili mesaj veya not yazın..."
                    className="flex-1 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6cbac6]"
                  />
                  <button
                    type="submit"
                    disabled={isSending || (!draftText.trim() && !draftImage)}
                    className="w-9 h-9 rounded-xl bg-[#B7E6EC] hover:bg-[#9bd9e2] disabled:opacity-40 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      <ReceptionTicketCreateModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        rooms={rooms}
        creatorRole={currentUserRole}
        creatorName={currentUserName}
        onCreated={(newId) => {
          setSelectedKey(`TECH:${newId}`);
          setStatusFilter("ACTIVE");
        }}
      />
    </div>
  );
}
