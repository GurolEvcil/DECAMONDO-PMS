import React, { useMemo, useState } from "react";
import {
  PackageSearch,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  X,
} from "lucide-react";
import type { HotelRoom, Reservation } from "../App";
import type {
  LostFoundCategory,
  LostFoundItem,
  LostFoundStatus,
} from "../types/pms";

interface LostAndFoundModuleProps {
  items: LostFoundItem[];
  rooms: HotelRoom[];
  reservations: Reservation[];
  systemToday: string;
  formatTrDate: (iso: string) => string;
  onSaveItem: (
    item: Omit<LostFoundItem, "createdAtMs">,
    isNew: boolean
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const STATUS_META: Record<
  LostFoundStatus,
  { label: string; textClass: string }
> = {
  FOUND: { label: "Bulundu (Depoda)", textClass: "text-amber-700 font-bold" },
  CONTACTED: {
    label: "Misafire Ulaşıldı",
    textClass: "text-sky-700 font-bold",
  },
  SHIPPED: { label: "Kargolandı", textClass: "text-indigo-700 font-bold" },
  PICKED_UP: {
    label: "Teslim Edildi",
    textClass: "text-emerald-700 font-bold",
  },
  DISPOSED: { label: "İmha / Bağış", textClass: "text-slate-500 font-semibold" },
};

export default function LostAndFoundModule({
  items,
  rooms,
  reservations,
  systemToday,
  formatTrDate,
  onSaveItem,
  onDeleteItem,
}: LostAndFoundModuleProps) {
  const [statusFilter, setStatusFilter] = useState<"ALL" | LostFoundStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<LostFoundItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState<LostFoundCategory>("ELEKTRONİK");
  const [roomNumber, setRoomNumber] = useState("");
  const [reservationId, setReservationId] = useState("");
  const [resCode, setResCode] = useState("");
  const [guestName, setGuestName] = useState("");
  const [foundDate, setFoundDate] = useState(systemToday);
  const [foundBy, setFoundBy] = useState("Housekeeping");
  const [storageLocation, setStorageLocation] = useState("Ön Büro Kasa / Dolap 1");
  const [status, setStatus] = useState<LostFoundStatus>("FOUND");
  const [description, setDescription] = useState("");
  const [contactNotes, setContactNotes] = useState("");

  // Match upcoming reservations for unreturned items
  const upcomingGuestAlerts = useMemo(() => {
    const activeUnreturned = items.filter(
      (i) => i.status === "FOUND" || i.status === "CONTACTED"
    );
    const alerts: { item: LostFoundItem; nextStay: Reservation }[] = [];
    activeUnreturned.forEach((item) => {
      const targetName = item.guestName.trim().toLocaleLowerCase("tr-TR");
      if (!targetName) return;
      const nextStay = reservations.find(
        (r) =>
          r.lifecycle === "INHOUSE" &&
          `${r.firstName} ${r.lastName}`.trim().toLocaleLowerCase("tr-TR") ===
            targetName
      );
      if (nextStay) {
        alerts.push({ item, nextStay });
      }
    });
    return alerts;
  }, [items, reservations]);

  const counts = useMemo(() => {
    return {
      all: items.length,
      open: items.filter((i) => i.status === "FOUND" || i.status === "CONTACTED").length,
      returned: items.filter((i) => i.status === "SHIPPED" || i.status === "PICKED_UP").length,
      disposed: items.filter((i) => i.status === "DISPOSED").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return [...items]
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .filter((item) => {
        if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
        if (!q) return true;
        return [
          item.itemName,
          item.category,
          item.roomNumber,
          item.guestName,
          item.resCode,
          item.storageLocation,
          item.description,
        ]
          .join(" ")
          .toLocaleLowerCase("tr-TR")
          .includes(q);
      });
  }, [items, statusFilter, searchQuery]);

  const autoLinkRoom = (rmNo: string) => {
    setRoomNumber(rmNo);
    if (!rmNo) return;
    // Prefer most recent CHECKED_OUT, PAST, or INHOUSE stay in that room
    const matched = reservations
      .filter((r) => r.roomNumber === rmNo && r.lifecycle !== "CANCELLED")
      .sort((a, b) => b.checkOut.localeCompare(a.checkOut))[0];
    if (matched) {
      setReservationId(matched.id);
      setResCode(matched.resCode);
      setGuestName(`${matched.firstName} ${matched.lastName}`.trim());
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setItemName("");
    setCategory("ELEKTRONİK");
    setRoomNumber("");
    setReservationId("");
    setResCode("");
    setGuestName("");
    setFoundDate(systemToday);
    setFoundBy("Housekeeping");
    setStorageLocation("Ön Büro Kasa / Dolap 1");
    setStatus("FOUND");
    setDescription("");
    setContactNotes("");
    setModalOpen(true);
  };

  const openEditModal = (item: LostFoundItem) => {
    setEditingItem(item);
    setItemName(item.itemName);
    setCategory(item.category);
    setRoomNumber(item.roomNumber);
    setReservationId(item.reservationId);
    setResCode(item.resCode);
    setGuestName(item.guestName);
    setFoundDate(item.foundDate);
    setFoundBy(item.foundBy);
    setStorageLocation(item.storageLocation);
    setStatus(item.status);
    setDescription(item.description);
    setContactNotes(item.contactNotes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !itemName.trim()) return;
    setIsSaving(true);
    try {
      const isResolved =
        status === "SHIPPED" || status === "PICKED_UP" || status === "DISPOSED";
      const id =
        editingItem?.id ||
        `LF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await onSaveItem(
        {
          id,
          itemName: itemName.trim(),
          category,
          description: description.trim(),
          roomNumber: roomNumber.trim(),
          reservationId: reservationId.trim(),
          resCode: resCode.trim(),
          guestName: guestName.trim(),
          foundDate: foundDate || systemToday,
          foundBy: foundBy.trim(),
          storageLocation: storageLocation.trim(),
          status,
          contactNotes: contactNotes.trim(),
          resolvedAt: isResolved
            ? editingItem?.resolvedAt || formatTrDate(systemToday)
            : "",
        },
        !editingItem
      );
      setModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    item: LostFoundItem,
    nextStatus: LostFoundStatus
  ) => {
    const isResolved =
      nextStatus === "SHIPPED" ||
      nextStatus === "PICKED_UP" ||
      nextStatus === "DISPOSED";
    await onSaveItem(
      {
        ...item,
        status: nextStatus,
        resolvedAt: isResolved ? formatTrDate(systemToday) : "",
      },
      false
    );
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] mx-auto w-full">
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-700 border border-amber-200">
            <PackageSearch className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              KAYIP EŞYA TAKİBİ (LOST &amp; FOUND)
            </h1>
            <p className="text-xs text-slate-500">
              Check-out sonrası odalarda bulunan eşyalar, oda/rezervasyon eşleştirmesi ve teslim süreci
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Kayıp Eşya Kaydı</span>
        </button>
      </div>

      {/* Yaklaşan / Konaklayan Misafir Uyarısı */}
      {upcomingGuestAlerts.length > 0 && (
        <div className="p-3 rounded-[var(--pms-radius)] bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-col gap-1.5">
          <div className="flex items-center gap-2 font-extrabold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Ön Büro Uyarısı: Teslim bekleyen kayıp eşyası bulunan {upcomingGuestAlerts.length}{" "}
              misafirin aktif veya yaklaşan rezervasyonu var:
            </span>
          </div>
          <div className="flex flex-wrap gap-3 pl-6 text-[11px]">
            {upcomingGuestAlerts.map(({ item, nextStay }) => (
              <span key={item.id}>
                <b>{item.guestName}</b> ({item.itemName}) →{" "}
                {nextStay.lifecycle === "INHOUSE"
                  ? `Şu an Oda ${nextStay.roomNumber || "?"}`
                  : `${formatTrDate(nextStay.checkIn)} girişli (${nextStay.resCode})`}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* KPI Kartları */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Toplam Kayıt</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
            {counts.all}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Depoda / Bekleyen</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-0.5">
            {counts.open}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Teslim / Kargolanan</div>
          <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
            {counts.returned}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">İmha / Bağış</div>
          <div className="text-xl font-extrabold text-slate-600 font-mono tabular-nums mt-0.5">
            {counts.disposed}
          </div>
        </div>
      </div>

      {/* Filtre ve Arama */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "ALL", label: "Tümü" },
              { id: "FOUND", label: "Bulundu" },
              { id: "CONTACTED", label: "Ulaşıldı" },
              { id: "SHIPPED", label: "Kargolandı" },
              { id: "PICKED_UP", label: "Teslim Edildi" },
              { id: "DISPOSED", label: "İmha / Bağış" },
            ] as { id: "ALL" | LostFoundStatus; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Eşya, oda no, misafir veya depo yeri ara..."
            className="pl-8 pr-3 py-1.5 w-72 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-amber-600"
          />
        </div>
      </div>

      {/* Tablo */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Eşya &amp; Kategori</th>
                <th className="py-2.5 px-3">Oda &amp; Misafir</th>
                <th className="py-2.5 px-3">Bulunma Tarihi / Bulan</th>
                <th className="py-2.5 px-3">Depo Konumu</th>
                <th className="py-2.5 px-3">Durum</th>
                <th className="py-2.5 px-3 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Kayıp eşya kaydı bulunamadı. Yeni bir kayıt ekleyebilirsiniz.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const stMeta = STATUS_META[item.status];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{item.itemName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.category}
                          {item.description ? ` · ${item.description}` : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">
                          {item.roomNumber ? `Oda ${item.roomNumber}` : "Genel Alan"}
                          {item.guestName ? ` · ${item.guestName}` : ""}
                        </div>
                        {item.resCode && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {item.resCode}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-slate-800">
                          {formatTrDate(item.foundDate)}
                        </div>
                        <div className="text-[11px] text-slate-500">{item.foundBy}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{item.storageLocation || "—"}</div>
                        {item.contactNotes && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                            {item.contactNotes}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            void handleQuickStatusChange(
                              item,
                              e.target.value as LostFoundStatus
                            )
                          }
                          className={`border border-slate-300 rounded px-2 py-1 text-[11px] bg-white cursor-pointer ${stMeta.textClass}`}
                        >
                          <option value="FOUND">Bulundu (Depoda)</option>
                          <option value="CONTACTED">Misafire Ulaşıldı</option>
                          <option value="SHIPPED">Kargolandı</option>
                          <option value="PICKED_UP">Teslim Edildi</option>
                          <option value="DISPOSED">İmha / Bağış</option>
                        </select>
                        {item.resolvedAt && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {item.resolvedAt}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.status !== "PICKED_UP" && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleQuickStatusChange(item, "PICKED_UP")
                              }
                              title="Teslim Edildi olarak işaretle"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Teslim</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                          >
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteItem(item.id)}
                            className="p-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            title="Kaydı Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isSaving && setModalOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-xs font-extrabold tracking-wide uppercase">
                {editingItem ? "Kayıp Eşya Kaydını Düzenle" : "Yeni Kayıp Eşya Kaydı"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Eşya Adı *</label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Örn: iPhone Şarj Aleti, Siyah Ceket"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LostFoundCategory)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="ELEKTRONİK">ELEKTRONİK</option>
                    <option value="GİYİM">GİYİM</option>
                    <option value="BELGE / CÜZDAN">BELGE / CÜZDAN</option>
                    <option value="TAKI / DEĞERLİ">TAKI / DEĞERLİ</option>
                    <option value="DİĞER">DİĞER</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Oda No</label>
                  <select
                    value={roomNumber}
                    onChange={(e) => autoLinkRoom(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold"
                  >
                    <option value="">Genel Alan</option>
                    {rooms.map((rm) => (
                      <option key={rm.roomNumber} value={rm.roomNumber}>
                        Oda {rm.roomNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">
                    Eşleşen Misafir (Oda seçilince otomatik dolar)
                  </label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Misafir Adı Soyadı"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bulunma Tarihi</label>
                  <input
                    type="date"
                    value={foundDate}
                    onChange={(e) => setFoundDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bulan Personel</label>
                  <input
                    type="text"
                    value={foundBy}
                    onChange={(e) => setFoundBy(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Durum</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as LostFoundStatus)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-bold"
                  >
                    <option value="FOUND">Bulundu (Depoda)</option>
                    <option value="CONTACTED">Misafire Ulaşıldı</option>
                    <option value="SHIPPED">Kargolandı</option>
                    <option value="PICKED_UP">Teslim Edildi</option>
                    <option value="DISPOSED">İmha / Bağış</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Muhafaza / Depo Yeri</label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Açıklama</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Eşyanın bulunduğu yer, renk/marka detayı..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  İletişim / Teslimat Notu
                </label>
                <input
                  type="text"
                  value={contactNotes}
                  onChange={(e) => setContactNotes(e.target.value)}
                  placeholder="Misafir aranma saati, kargo takip no veya imza bilgisi..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
