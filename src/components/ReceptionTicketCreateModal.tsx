import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Mic,
  RefreshCw,
  Wrench,
  X,
  Flame,
  Zap,
  Droplets,
  KeyRound,
} from "lucide-react";
import {
  TICKET_CATEGORY_OPTIONS,
  TICKET_PRIORITY_OPTIONS,
  type TicketCategory,
  type TicketPriority,
  type TicketSenderRole,
} from "../types/pms";
import { createTicketWithRoomSync } from "../services/ticketMessagingService";
import { compressImageToDataUrl } from "../utils/imageCompress";

export interface PmsRoomSummary {
  roomNumber: string;
  physicalStatus: string;
  isDirty?: boolean;
  occupancyLabel: string;
}

interface ReceptionTicketCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  rooms: PmsRoomSummary[];
  initialRoomNumber?: string;
  creatorRole: TicketSenderRole;
  creatorName: string;
  onCreated?: (ticketId: string) => void;
}

const CATEGORY_ICONS: Record<TicketCategory, React.ReactNode> = {
  HVAC: <Flame className="w-3.5 h-3.5" />,
  ELECTRICAL: <Zap className="w-3.5 h-3.5" />,
  PLUMBING: <Droplets className="w-3.5 h-3.5" />,
  LOCK: <KeyRound className="w-3.5 h-3.5" />,
  OTHER: <Wrench className="w-3.5 h-3.5" />,
};

export default function ReceptionTicketCreateModal({
  isOpen,
  onClose,
  rooms,
  initialRoomNumber,
  creatorRole,
  creatorName,
  onCreated,
}: ReceptionTicketCreateModalProps) {
  const sortedRooms = useMemo(
    () =>
      [...rooms].sort((a, b) =>
        a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true })
      ),
    [rooms]
  );

  const [selectedRoom, setSelectedRoom] = useState<string>(
    initialRoomNumber || sortedRooms[0]?.roomNumber || ""
  );
  const [category, setCategory] = useState<TicketCategory>("HVAC");
  const [priority, setPriority] = useState<TicketPriority>("URGENT");
  const [description, setDescription] = useState("");
  const [setRoomOutOfService, setSetRoomOutOfService] = useState(true);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [audioNoteLabel, setAudioNoteLabel] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const activeRoomObj =
    sortedRooms.find((r) => r.roomNumber === selectedRoom) || sortedRooms[0];

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageDataUrl(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Fotoğraf sıkıştırılamadı."
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomObj) {
      setErrorMsg("Lütfen bir oda seçin.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const ticketId = await createTicketWithRoomSync({
        roomNumber: activeRoomObj.roomNumber,
        occupancyLabel: activeRoomObj.occupancyLabel,
        category,
        priority,
        description,
        imageDataUrl,
        audioNoteLabel,
        setRoomOutOfService,
        createdByRole: creatorRole,
        createdByName: creatorName,
        currentRoomPhysicalStatus: activeRoomObj.physicalStatus,
      });
      setDescription("");
      setImageDataUrl(null);
      setAudioNoteLabel(null);
      if (onCreated) onCreated(ticketId);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Arıza kaydı oluşturulamadı."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-zinc-900 w-full max-w-xl rounded-2xl shadow-2xl border border-[#6cbac6] dark:border-zinc-800 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Üst Bilgi & PMS Senkron Göstergesi */}
        <div className="bg-[#B7E6EC] text-slate-950 px-4 py-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0f333b]">
              <RefreshCw className="w-3 h-3 animate-spin" style={{ animationDuration: "6s" }} />
              <span>PMS Oda Rack Senkronize</span>
            </div>
            <h3 className="text-base font-extrabold mt-0.5">
              Yeni Oda Arıza Bildirimi
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/10 hover:bg-black/20 text-slate-950 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Oda Seçimi ve Doluluk Etiketi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Oda Numarası
              </label>
              <select
                value={activeRoomObj?.roomNumber || ""}
                onChange={(e) => setSelectedRoom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
              >
                {sortedRooms.map((r) => (
                  <option key={r.roomNumber} value={r.roomNumber}>
                    Oda {r.roomNumber} — {r.occupancyLabel}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                Anlık PMS Durumu
              </label>
              <div className="h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-zinc-200">
                  {activeRoomObj?.occupancyLabel || "—"}
                </span>
                <span
                  className={
                    activeRoomObj?.physicalStatus === "OUT_OF_ORDER"
                      ? "px-2 py-0.5 rounded-full bg-rose-100 text-rose-700"
                      : "px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700"
                  }
                >
                  {activeRoomObj?.physicalStatus === "OUT_OF_ORDER"
                    ? "Arızalı (OOO)"
                    : "Müsait"}
                </span>
              </div>
            </div>
          </div>

          {/* Tek Dokunuşlu Kategori Chipleri */}
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
              Arıza Kategorisi
            </label>
            <div className="flex flex-wrap gap-2">
              {TICKET_CATEGORY_OPTIONS.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                      active
                        ? "bg-amber-500 text-slate-950 border-amber-500 shadow-xs"
                        : "bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-200"
                    }`}
                  >
                    {CATEGORY_ICONS[cat.id]}
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aciliyet Seçici */}
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
              Aciliyet / Öncelik
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TICKET_PRIORITY_OPTIONS.map((opt) => {
                const active = priority === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriority(opt.id)}
                    className={`text-left px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      active
                        ? opt.id === "URGENT"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-slate-900 text-white border-slate-900"
                        : "bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Açıklama */}
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
              Kısa Açıklama
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Örn: Klima soğutmuyor, misafir odada bekliyor..."
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Fotoğraf & Sesli Not */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleImageSelect}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-sky-600" />
              <span>{imageDataUrl ? "Fotoğrafı Değiştir" : "Fotoğraf Ekle"}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setAudioNoteLabel((prev) =>
                  prev ? null : "Sesli not etiketi (Blaze Storage sonrası tam ses)"
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                audioNoteLabel
                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200"
              }`}
            >
              <Mic className="w-4 h-4 text-amber-600" />
              <span>{audioNoteLabel ? "Sesli Not İşaretli" : "Sesli Not İşaretle"}</span>
            </button>
          </div>

          {imageDataUrl && (
            <div className="relative inline-block">
              <img
                src={imageDataUrl}
                alt="Arıza önizleme"
                className="h-24 rounded-xl border border-slate-200 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageDataUrl(null)}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Otomatik Arızalı (Out of Service) Geçişi */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 cursor-pointer">
            <input
              type="checkbox"
              checked={setRoomOutOfService}
              onChange={(e) => setSetRoomOutOfService(e.target.checked)}
              className="mt-0.5 rounded border-amber-400 text-amber-600"
            />
            <div className="text-xs">
              <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Odayı otomatik &quot;Arızalı (Out of Service)&quot; yap</span>
              </div>
              <div className="text-amber-700 dark:text-amber-300/80 mt-0.5">
                Bildirim açıldığında Oda Rack statüsü anında Arızalı olarak güncellenir.
              </div>
            </div>
          </label>

          {/* Gönder */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B7E6EC] hover:bg-[#9bd9e2] disabled:opacity-50 text-slate-950 text-xs font-extrabold shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? "Kaydediliyor..." : "Arıza Bildirimini Aç"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
