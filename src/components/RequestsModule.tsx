import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type {
  HotelRoom,
  Reservation,
  RoomCategory,
  RoomNoteEntry,
  RoomRequestDepartment,
  RoomRequests,
} from "../App";

export interface RequestsModuleProps {
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, RoomRequests>;
  nowMs: number;
  onCreateRequest: (
    roomNumber: string,
    department: RoomRequestDepartment,
    text: string,
    wakeupTime?: string
  ) => Promise<boolean>;
  onToggleSolved: (
    roomNumber: string,
    department: RoomRequestDepartment,
    noteId: string
  ) => Promise<void>;
  onDeleteRequest: (
    roomNumber: string,
    department: RoomRequestDepartment,
    noteId: string
  ) => Promise<void>;
  onOpenRoomCard?: (room: HotelRoom) => void;
}

interface FlattenedRoomNote {
  roomNumber: string;
  floor: number;
  categoryName: string;
  guestName: string | null;
  department: RoomRequestDepartment;
  entry: RoomNoteEntry;
  isOver24h: boolean;
}

const TEKNIK_PENDING_ALERT_MS = 24 * 60 * 60 * 1000;

const DEPT_META: Record<
  RoomRequestDepartment,
  {
    label: string;
    shortLabel: string;
    opCardField: string;
    placeholder: string;
    presets: string[];
    badgeClass: string;
    icon: React.ReactNode;
  }
> = {
  teknik: {
    label: "TEKNİK (Teknik Notu)",
    shortLabel: "TEKNİK",
    opCardField: "TEKNİK NOTU",
    placeholder: "Örn: Klima soğutmuyor, banyo bataryası sızdırıyor, TV arızası...",
    presets: [
      "Klima soğutmuyor / arızalı",
      "Banyo bataryası sızdırıyor",
      "TV / kumanda çalışmıyor",
      "Aydınlatma / priz kontrolü",
    ],
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    icon: <Wrench className="w-3.5 h-3.5 text-rose-600" />,
  },
  hk: {
    label: "HK (Housekeeping Notu)",
    shortLabel: "HK",
    opCardField: "HK NOTU",
    placeholder: "Örn: Ekstra yastık, bebek yatağı, VIP setup, detaylı temizlik...",
    presets: [
      "Ekstra yastık & havlu talebi",
      "VIP / balayı oda setup",
      "Bebek yatağı kurulumu",
      "Acil oda temizliği / turn-down",
    ],
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    icon: <Sparkles className="w-3.5 h-3.5 text-amber-600" />,
  },
  resepsiyon: {
    label: "RESEPSİYON (Resepsiyon Notu)",
    shortLabel: "RESEPSİYON",
    opCardField: "RESEPSİYON NOTU",
    placeholder: "Örn: Sabah 07:30 uyandırma, havalimanı transfer, geç çıkış...",
    presets: [
      "Uyandırma servisi talebi",
      "Havalimanı transfer organizasyonu",
      "Geç çıkış (Late Check-Out) talebi",
      "Misafir özel notu / paket teslimi",
    ],
    badgeClass: "bg-sky-100 text-sky-900 border-sky-300",
    icon: <MessageSquare className="w-3.5 h-3.5 text-sky-600" />,
  },
};

function formatDateTimeTr(epochMs: number): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(epochMs));
  } catch {
    return "";
  }
}

function formatDurationShort(elapsedMs: number): string {
  const totalMins = Math.max(1, Math.floor(elapsedMs / 60000));
  const days = Math.floor(totalMins / (24 * 60));
  const hours = Math.floor((totalMins % (24 * 60)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}g ${hours}s`;
  if (hours > 0) return `${hours}s ${mins}d`;
  return `${mins}d`;
}

export default function RequestsModule({
  rooms,
  reservations,
  categories,
  roomRequests,
  nowMs,
  onCreateRequest,
  onToggleSolved,
  onDeleteRequest,
  onOpenRoomCard,
}: RequestsModuleProps) {
  const [roomInput, setRoomInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

  // Pop-up modal state
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [popupRoomNumber, setPopupRoomNumber] = useState("");
  const [popupDepartment, setPopupDepartment] = useState<RoomRequestDepartment>("teknik");
  const [popupNoteText, setPopupNoteText] = useState("");
  const [popupWakeupTime, setPopupWakeupTime] = useState("");
  const [popupError, setPopupError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // List filters
  const [deptFilter, setDeptFilter] = useState<"ALL" | RoomRequestDepartment>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "SOLVED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const getCategoryName = (catId: string) =>
    categories.find((c) => c.id === catId)?.name || catId;

  const inhouseGuestByRoom = useMemo(() => {
    const map = new Map<string, Reservation>();
    reservations.forEach((r) => {
      if (r.lifecycle === "INHOUSE" && r.roomNumber) {
        map.set(r.roomNumber, r);
      }
    });
    return map;
  }, [reservations]);

  const activeInhouseRooms = useMemo(
    () =>
      [...rooms]
        .filter((r) => inhouseGuestByRoom.has(r.roomNumber))
        .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber)),
    [rooms, inhouseGuestByRoom]
  );

  const openCreatePopup = (targetRoomRaw?: string) => {
    const normalized = (targetRoomRaw ?? roomInput).trim();
    if (!normalized) {
      setInputError("Lütfen talep oluşturmak için aktif konaklayan bir oda numarası girin.");
      return;
    }
    const matchedRoom = rooms.find(
      (r) => r.roomNumber.toLowerCase() === normalized.toLowerCase()
    );
    if (!matchedRoom) {
      setInputError(
        `"${normalized}" numaralı oda bulunamadı. Lütfen geçerli bir oda numarası girin.`
      );
      return;
    }
    if (!inhouseGuestByRoom.has(matchedRoom.roomNumber)) {
      setInputError(
        `Oda ${matchedRoom.roomNumber} şu anda aktif olarak konaklayan (Inhouse) bir misafire sahip değil (Boş veya Check-Out yapılmış). Talepler yalnızca konaklayan odalar için oluşturulabilir.`
      );
      return;
    }
    setInputError(null);
    setPopupRoomNumber(matchedRoom.roomNumber);
    setPopupDepartment("teknik");
    setPopupNoteText("");
    setPopupWakeupTime("");
    setPopupError(null);
    setIsPopupOpen(true);
  };

  const handleConfirmCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = popupNoteText.trim();
    const cleanTime = popupWakeupTime.trim();
    if (!trimmed && !cleanTime) {
      setPopupError("Lütfen talep veya not açıklamasını yazın.");
      return;
    }
    setPopupError(null);
    setIsSaving(true);
    try {
      const ok = await onCreateRequest(
        popupRoomNumber,
        popupDepartment,
        trimmed,
        cleanTime || undefined
      );
      if (ok) {
        setPopupNoteText("");
        setPopupWakeupTime("");
        setRoomInput("");
        setIsPopupOpen(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const flattenedNotes = useMemo<FlattenedRoomNote[]>(() => {
    const list: FlattenedRoomNote[] = [];
    const roomMap = new Map(rooms.map((r) => [r.roomNumber, r]));

    Object.entries(roomRequests).forEach(([roomNumber, req]) => {
      const guest = inhouseGuestByRoom.get(roomNumber);
      if (!guest) return;
      const roomObj = roomMap.get(roomNumber);
      const guestName = `${guest.firstName} ${guest.lastName}`;
      const categoryName = roomObj ? getCategoryName(roomObj.categoryId) : "Standart";
      const floor = roomObj?.floor ?? 0;

      const pushDept = (
        dept: RoomRequestDepartment,
        entries: RoomNoteEntry[] | undefined,
        legacyText: string
      ) => {
        const items: RoomNoteEntry[] =
          Array.isArray(entries) && entries.length > 0
            ? entries
            : legacyText.trim()
              ? [
                  {
                    id: `${dept}-legacy`,
                    text: legacyText.trim(),
                    createdAt: req.teknikCreatedAt || nowMs,
                    solved: false,
                  },
                ]
              : [];

        items.forEach((entry) => {
          if (entry.archivedAtDate) return;
          const isOver24h =
            dept === "teknik" &&
            !entry.solved &&
            nowMs - entry.createdAt >= TEKNIK_PENDING_ALERT_MS;
          list.push({
            roomNumber,
            floor,
            categoryName,
            guestName,
            department: dept,
            entry,
            isOver24h,
          });
        });
      };

      pushDept("teknik", req.teknikNotes, req.teknik || "");
      pushDept("hk", req.hkNotes, req.hk || "");
      pushDept("resepsiyon", req.resepsiyonNotes, req.resepsiyon || "");
    });

    return list.sort((a, b) => {
      if (a.entry.solved !== b.entry.solved) return a.entry.solved ? 1 : -1;
      return b.entry.createdAt - a.entry.createdAt;
    });
  }, [roomRequests, rooms, reservations, categories, nowMs]);

  const stats = useMemo(() => {
    const open = flattenedNotes.filter((n) => !n.entry.solved);
    const solved = flattenedNotes.filter((n) => n.entry.solved);
    return {
      totalOpen: open.length,
      teknikOpen: open.filter((n) => n.department === "teknik").length,
      teknikOver24h: open.filter((n) => n.isOver24h).length,
      hkOpen: open.filter((n) => n.department === "hk").length,
      resepsiyonOpen: open.filter((n) => n.department === "resepsiyon").length,
      solvedCount: solved.length,
    };
  }, [flattenedNotes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return flattenedNotes.filter((item) => {
      if (deptFilter !== "ALL" && item.department !== deptFilter) return false;
      if (statusFilter === "OPEN" && item.entry.solved) return false;
      if (statusFilter === "SOLVED" && !item.entry.solved) return false;
      if (q) {
        const hay = [
          item.roomNumber,
          item.categoryName,
          item.guestName || "",
          item.entry.text,
          DEPT_META[item.department].shortLabel,
        ]
          .join(" ")
          .toLocaleLowerCase("tr-TR");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [flattenedNotes, deptFilter, statusFilter, searchQuery]);

  const popupRoomObj = useMemo(
    () => rooms.find((r) => r.roomNumber === popupRoomNumber) || null,
    [rooms, popupRoomNumber]
  );

  const popupRoomGuest = useMemo(
    () =>
      reservations.find(
        (r) => r.lifecycle === "INHOUSE" && r.roomNumber === popupRoomNumber
      ) || null,
    [reservations, popupRoomNumber]
  );

  const popupExistingDeptNotes = useMemo(() => {
    if (!popupRoomNumber) return [];
    const req = roomRequests[popupRoomNumber];
    if (!req) return [];
    if (popupDepartment === "teknik") return req.teknikNotes || [];
    if (popupDepartment === "hk") return req.hkNotes || [];
    return req.resepsiyonNotes || [];
  }, [popupRoomNumber, popupDepartment, roomRequests]);

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* ÜST BAŞLIK & TEK NOKTADAN TALEP GİRİŞ KARTI */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-700 shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-wide">
                TALEPLER MERKEZİ (TEKNİK · HK · RESEPSİYON)
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Tüm departman taleplerini tek bir noktadan oluşturun. Kaydedilen her talep Oda Operasyon Kartı ile anlık olarak senkronize edilir.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 font-bold text-slate-800">
              Açık Talep: <strong className="font-mono text-sky-700">{stats.totalOpen}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 font-bold text-rose-900">
              Teknik: <strong className="font-mono">{stats.teknikOpen}</strong>
              {stats.teknikOver24h > 0 && (
                <span className="ml-1 px-1 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                  {stats.teknikOver24h} 24s+
                </span>
              )}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 font-bold text-amber-900">
              HK: <strong className="font-mono">{stats.hkOpen}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-sky-50 border border-sky-200 font-bold text-sky-900">
              Resepsiyon: <strong className="font-mono">{stats.resepsiyonOpen}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 font-bold text-emerald-900">
              Çözüldü: <strong className="font-mono">{stats.solvedCount}</strong>
            </span>
          </div>
        </div>

        {/* ODA NUMARASI GİRİŞ KUTUSU + TALEP OLUŞTUR BUTONU */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 max-w-sm flex flex-col gap-1.5">
              <label
                htmlFor="talepler-oda-numarasi"
                className="text-xs font-extrabold text-slate-800 tracking-wide uppercase flex items-center gap-1.5"
              >
                <BedDouble className="w-4 h-4 text-sky-600" />
                <span>Oda Numarası</span>
              </label>
              <input
                id="talepler-oda-numarasi"
                type="text"
                list="talepler-room-datalist"
                value={roomInput}
                onChange={(e) => {
                  setRoomInput(e.target.value);
                  if (inputError) setInputError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    openCreatePopup();
                  }
                }}
                placeholder="Konaklayan oda no girin (ör. 4104, 4301)..."
                className="w-full border border-slate-300 focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 rounded-md px-3 py-2.5 text-sm font-mono font-extrabold text-slate-900 bg-white focus:outline-none"
              />
              <datalist id="talepler-room-datalist">
                {activeInhouseRooms.map((r) => {
                  const guest = inhouseGuestByRoom.get(r.roomNumber);
                  return (
                    <option key={r.roomNumber} value={r.roomNumber}>
                      Oda {r.roomNumber} — {guest ? `${guest.firstName} ${guest.lastName}` : getCategoryName(r.categoryId)}
                    </option>
                  );
                })}
              </datalist>
            </div>

            <button
              type="button"
              onClick={() => openCreatePopup()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs tracking-wider uppercase shadow-sm cursor-pointer transition shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>TALEP OLUŞTUR</span>
            </button>
          </div>

          {inputError && (
            <div className="flex items-center gap-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{inputError}</span>
            </div>
          )}

          {/* Hızlı Oda Seçimi (Yalnızca Aktif Konaklayan / Inhouse Odalar) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-bold text-slate-500 mr-1">
              Konaklayan Odalar ({activeInhouseRooms.length}):
            </span>
            {activeInhouseRooms.length === 0 ? (
              <span className="text-[11px] text-slate-500 italic">
                Şu anda aktif konaklayan (Inhouse) oda bulunmuyor.
              </span>
            ) : (
              activeInhouseRooms.map((r) => {
                const isSelected = roomInput.trim() === r.roomNumber;
                const guest = inhouseGuestByRoom.get(r.roomNumber);
                return (
                  <button
                    key={r.roomNumber}
                    type="button"
                    title={guest ? `${guest.firstName} ${guest.lastName}` : undefined}
                    onClick={() => {
                      setRoomInput(r.roomNumber);
                      setInputError(null);
                    }}
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold border transition cursor-pointer ${
                      isSelected
                        ? "bg-sky-600 border-sky-700 text-white"
                        : "bg-white border-slate-300 text-slate-700 hover:bg-sky-50 hover:border-sky-400"
                    }`}
                  >
                    {r.roomNumber}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* SENKRONİZE AKTİF & ÇÖZÜLEN TALEPLER LİSTESİ */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 shadow-xs flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "ALL", label: "TÜM DEPARTMANLAR" },
                { id: "teknik", label: "TEKNİK" },
                { id: "hk", label: "HK" },
                { id: "resepsiyon", label: "RESEPSİYON" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeptFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-extrabold tracking-wide cursor-pointer transition ${
                  deptFilter === tab.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <span className="text-slate-300 mx-1">|</span>

            {(
              [
                { id: "ALL", label: "Tümü" },
                { id: "OPEN", label: "Açık Talepler" },
                { id: "SOLVED", label: "Çözülenler (SOLVED)" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
                  statusFilter === st.id
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[230px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Oda no, not veya misafir ara..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-300 text-xs bg-white focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {filteredNotes.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 font-medium">
            Seçili filtrelere uygun kayıtlı talep bulunmuyor. Yukarıdan oda numarası girip <strong>TALEP OLUŞTUR</strong> butonuna basarak yeni talep ekleyebilirsiniz.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredNotes.map((item) => {
              const meta = DEPT_META[item.department];
              const roomObj = rooms.find((r) => r.roomNumber === item.roomNumber);
              return (
                <div
                  key={`${item.roomNumber}-${item.department}-${item.entry.id}`}
                  className={`rounded-lg border p-3 flex flex-col gap-2 transition-colors ${
                    item.entry.solved
                      ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                      : item.isOver24h
                        ? "bg-rose-50/70 border-rose-300 text-slate-900"
                        : "bg-white border-slate-200 text-slate-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (roomObj && onOpenRoomCard) {
                            onOpenRoomCard(roomObj);
                          }
                        }}
                        title="Oda Operasyon Kartını Aç"
                        className="px-2 py-0.5 rounded bg-slate-900 hover:bg-sky-700 text-white font-mono font-extrabold text-xs cursor-pointer transition"
                      >
                        ODA {item.roomNumber}
                      </button>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-extrabold ${meta.badgeClass}`}
                      >
                        {meta.icon}
                        <span>{meta.shortLabel}</span>
                      </span>
                      {item.isOver24h && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px] font-extrabold">
                          <Clock className="w-2.5 h-2.5" />
                          <span>
                            24s+ ({formatDurationShort(nowMs - item.entry.createdAt)})
                          </span>
                        </span>
                      )}
                      {item.entry.wakeupTime && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-900 font-mono text-[10px] font-extrabold">
                          <Clock className="w-2.5 h-2.5 text-indigo-700" />
                          <span>Uyandırma: {item.entry.wakeupTime}</span>
                        </span>
                      )}
                      {item.entry.solved && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>SOLVED</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCreatePopup(item.roomNumber)}
                        title={`Oda ${item.roomNumber} için yeni talep ekle`}
                        className="px-2 py-1 rounded bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-900 font-bold text-[10px] cursor-pointer"
                      >
                        + Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleSolved(
                            item.roomNumber,
                            item.department,
                            item.entry.id
                          )
                        }
                        className={`px-2 py-1 rounded font-bold text-[10px] cursor-pointer transition-colors ${
                          item.entry.solved
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "bg-sky-100 text-sky-900 hover:bg-emerald-600 hover:text-white"
                        }`}
                      >
                        {item.entry.solved ? "✓ SOLVED" : "SOLVED"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onDeleteRequest(
                            item.roomNumber,
                            item.department,
                            item.entry.id
                          )
                        }
                        title="Talebi sil"
                        className="p-1 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs font-semibold leading-relaxed break-words">
                    {item.entry.text}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-black/5">
                    <span>
                      {item.categoryName}
                      {item.guestName ? ` · Misafir: ${item.guestName}` : " · Boş Oda"}
                    </span>
                    <span className="font-mono text-[10px]">
                      {formatDateTimeTr(item.entry.createdAt)}
                      {item.entry.solved && item.entry.solvedAt
                        ? ` · Çözüldü: ${formatDateTimeTr(item.entry.solvedAt)}`
                        : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* TALEP OLUŞTURMA POP-UP EKRANI */}
      {isPopupOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setIsPopupOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pop-up Başlığı */}
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
                  <ClipboardList className="w-4 h-4 text-sky-300" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold tracking-wide uppercase">
                    TALEP OLUŞTUR — ODA {popupRoomNumber}
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {popupRoomObj ? getCategoryName(popupRoomObj.categoryId) : ""}
                    {popupRoomGuest
                      ? ` · ${popupRoomGuest.firstName} ${popupRoomGuest.lastName}`
                      : " · Müsait / Boş"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPopupOpen(false)}
                className="p-1 rounded hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCreateRequest} className="p-5 flex flex-col gap-4">
              {/* TALEP SEÇENEKLERİ DROP-DOWN MENÜSÜ */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="popup-talep-kategorisi"
                  className="text-xs font-extrabold text-slate-800 uppercase tracking-wide"
                >
                  Talep Seçenekleri (Kategori)
                </label>
                <select
                  id="popup-talep-kategorisi"
                  value={popupDepartment}
                  onChange={(e) =>
                    setPopupDepartment(e.target.value as RoomRequestDepartment)
                  }
                  className="w-full border border-slate-300 focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 rounded-md px-3 py-2 text-xs font-extrabold text-slate-900 bg-white focus:outline-none cursor-pointer"
                >
                  <option value="teknik">TEKNİK — (Operasyon Kartı: TEKNİK NOTU)</option>
                  <option value="hk">HK — (Operasyon Kartı: HK NOTU)</option>
                  <option value="resepsiyon">RESEPSİYON — (Operasyon Kartı: RESEPSİYON NOTU)</option>
                </select>
                <span className="text-[11px] text-slate-500">
                  Seçilen talep doğrudan Oda {popupRoomNumber} Operasyon Kartındaki{" "}
                  <strong className="text-slate-700">
                    {DEPT_META[popupDepartment].opCardField}
                  </strong>{" "}
                  alanına kaydedilir ve senkronize edilir.
                </span>
              </div>

              {/* TALEP NOTU GİRİŞİ */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="popup-talep-notu"
                  className="text-xs font-extrabold text-slate-800 uppercase tracking-wide"
                >
                  Talep / Not Açıklaması
                </label>
                <textarea
                  id="popup-talep-notu"
                  rows={3}
                  autoFocus
                  value={popupNoteText}
                  onChange={(e) => {
                    setPopupNoteText(e.target.value);
                    if (popupError) setPopupError(null);
                  }}
                  placeholder={DEPT_META[popupDepartment].placeholder}
                  className="w-full border border-slate-300 focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20 rounded-md px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none resize-none"
                />
                {/* Hızlı hazır şablonlar */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {DEPT_META[popupDepartment].presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setPopupNoteText(preset);
                        if (popupError) setPopupError(null);
                      }}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-[10px] font-bold text-slate-700 hover:text-sky-900 cursor-pointer transition"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {(popupDepartment === "resepsiyon" ||
                /(?:uyand[ıi]r|wake)/i.test(popupNoteText)) && (
                <div className="rounded-md bg-indigo-50/70 border border-indigo-200 p-3 flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <label
                      htmlFor="popup-uyandirma-saati"
                      className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5"
                    >
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Uyandırma Saati (Alarm)</span>
                    </label>
                    <span className="text-[10px] text-indigo-700">
                      Saat girildiğinde belirtilen saatte ekranda otomatik uyarı çıkar.
                    </span>
                  </div>
                  <input
                    id="popup-uyandirma-saati"
                    type="time"
                    value={popupWakeupTime}
                    onChange={(e) => setPopupWakeupTime(e.target.value)}
                    className="border border-indigo-300 rounded-md px-2.5 py-1.5 text-xs font-mono font-extrabold bg-white text-indigo-950 focus:outline-none focus:border-indigo-600"
                  />
                </div>
              )}

              {popupError && (
                <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">
                  {popupError}
                </div>
              )}

              {/* Bu odanın ilgili kategorisindeki mevcut notlar */}
              {popupExistingDeptNotes.length > 0 && (
                <div className="rounded-md bg-slate-50 border border-slate-200 p-2.5 flex flex-col gap-1.5">
                  <div className="text-[10px] font-extrabold text-slate-600 uppercase tracking-wide">
                    Oda {popupRoomNumber} — Mevcut {DEPT_META[popupDepartment].opCardField} Kayıtları ({popupExistingDeptNotes.length})
                  </div>
                  <div className="max-h-28 overflow-y-auto flex flex-col gap-1">
                    {popupExistingDeptNotes.map((n) => (
                      <div
                        key={n.id}
                        className={`text-[11px] px-2 py-1 rounded border flex items-center justify-between gap-2 ${
                          n.solved
                            ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                            : "bg-white border-slate-200 text-slate-800"
                        }`}
                      >
                        <span className="truncate font-medium">{n.text}</span>
                        {n.solved && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold shrink-0">
                            SOLVED
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPopupOpen(false)}
                  className="px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold tracking-wide cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isSaving ? "KAYDEDİLİYOR..." : "TALEBİ KAYDET"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
