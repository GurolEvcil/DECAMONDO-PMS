import React, { useState, useMemo } from 'react';

export type RoomType = string;
export type ReservationStatus = 'Konaklayan' | 'Onaylı' | 'Satışa Kapalı';
export type BoardType = 'BB (Oda Kahvaltı)' | 'RO (Sadece Oda)' | 'HB (Yarım Pansiyon)';

export interface RoomCategoryItem {
  id: string;
  name: string;
}

export interface Room {
  id: string;
  type: RoomType;
  floor: number;
  physicalStatus?: string;
  isDirty?: boolean;
}

export interface Reservation {
  id: string;
  guestName: string;
  phone?: string;
  email?: string;
  nationality?: string;
  adults?: number;
  children?: number;
  boardType?: BoardType;
  nightlyRate?: number;
  currency?: string;
  roomId: string | null;       // null = Oda Atanmamış (Havuz)
  bookedRoomType: RoomType;    // Rezervasyonun atanan oda tipi
  roomTypeChanged?: boolean;   // Sürükle-bırak ile farklı tipte odaya alındıysa true
  checkIn: string;             // YYYY-MM-DD
  checkOut: string;            // YYYY-MM-DD
  channel: string;
  status: ReservationStatus;
  note?: string;
}

export interface OdaVeTakvimProps {
  activeToday?: string;
  initialEndDate?: string;
  initialRooms?: Room[];
  initialReservations?: Reservation[];
  categories?: RoomCategoryItem[];
  onMoveReservation?: (
    reservationId: string,
    targetRoomId: string | null,
    meta?: {
      roomTypeChanged: boolean;
      targetRoomType?: RoomType;
      pricingMode?: 'SAME_RATE' | 'NEW_CATEGORY_RATE' | 'CUSTOM_DIFF';
      effectiveFrom?: 'TODAY' | 'TOMORROW';
      newCategoryRateEur?: number;
      customDiffEur?: number;
      reasonCode?: string;
      oldRoomUnused?: boolean;
    }
  ) => Promise<boolean | void> | void;
  onMoveReservationAndDates?: (
    reservationId: string,
    targetRoomId: string | null,
    newCheckIn: string,
    newCheckOut: string,
    meta?: {
      roomTypeChanged: boolean;
      targetRoomType?: RoomType;
      pricingMode?: 'SAME_RATE' | 'NEW_CATEGORY_RATE' | 'CUSTOM_DIFF';
      effectiveFrom?: 'TODAY' | 'TOMORROW';
      newCategoryRateEur?: number;
      customDiffEur?: number;
      reasonCode?: string;
      oldRoomUnused?: boolean;
    }
  ) => Promise<boolean | void> | void;
  onResizeReservationDates?: (
    reservationId: string,
    newCheckIn: string,
    newCheckOut: string
  ) => void;
  onUpdateReservation?: (updated: Reservation) => void;
  onCreateOutOfOrder?: (block: Reservation) => void;
  onDeleteOutOfOrder?: (blockId: string) => void;
  onOpenReservationCard?: (resId: string) => void;
  onBlockedDrop?: (title: string, message: string) => void;
}

const DAYS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

function diffDays(startIso: string, endIso: string): number {
  const ms = parseDate(endIso).getTime() - parseDate(startIso).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function formatShortTR(iso: string): string {
  const d = parseDate(iso);
  return `${d.getDate()} ${MONTHS_TR[d.getMonth()]}`;
}

function formatFullTR(iso: string): string {
  const d = parseDate(iso);
  return `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${d.getFullYear()} (${DAYS_TR[d.getDay()]})`;
}

function isOverlapping(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return parseDate(aStart) < parseDate(bEnd) && parseDate(bStart) < parseDate(aEnd);
}

// Otelin 4 Katlı Oda Düzeni (1. Kat: 4101-4105, 2. Kat: 4201-4205, 3. Kat: 4301-4305, 4. Kat: 4401-4405)
const DEFAULT_ROOMS: Room[] = [1, 2, 3, 4].flatMap((floor) =>
  [1, 2, 3, 4, 5].map((roomIdx) => {
    const id = `4${floor}0${roomIdx}`;
    const type: RoomType =
      roomIdx === 5
        ? floor >= 3
          ? 'Suit'
          : 'Aile'
        : roomIdx >= 3
        ? 'Deluxe'
        : 'Standart';
    return {
      id,
      type,
      floor,
    };
  })
);

const DEFAULT_RESERVATIONS: Reservation[] = [
  // Oda atanmamış (Blokaj bekleyen) rezervasyonlar
  {
    id: 'u1',
    guestName: 'Polat E.',
    phone: '+90 532 411 22 33',
    email: 'e.polat@example.com',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 3400,
    currency: 'TRY',
    roomId: null,
    bookedRoomType: 'Standart',
    checkIn: '2026-11-18',
    checkOut: '2026-11-21',
    channel: 'Booking',
    status: 'Onaylı',
    note: 'Sessiz kat tercih ediyor.',
  },
  {
    id: 'u2',
    guestName: 'Koç D.',
    phone: '+90 505 889 10 44',
    email: 'dkoc@example.com',
    nationality: 'TR',
    adults: 2,
    children: 1,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 4200,
    currency: 'TRY',
    roomId: null,
    bookedRoomType: 'Deluxe',
    checkIn: '2026-11-19',
    checkOut: '2026-11-23',
    channel: 'Expedia',
    status: 'Onaylı',
    note: 'Bebek yatağı talep edildi.',
  },
  {
    id: 'u3',
    guestName: 'Yılmaz A.',
    phone: '+90 542 310 77 88',
    nationality: 'TR',
    adults: 1,
    children: 0,
    boardType: 'RO (Sadece Oda)',
    nightlyRate: 3100,
    currency: 'TRY',
    roomId: null,
    bookedRoomType: 'Standart',
    checkIn: '2026-11-17',
    checkOut: '2026-11-20',
    channel: 'Web',
    status: 'Onaylı',
  },
  {
    id: 'u4',
    guestName: 'Erdoğan M.',
    phone: '+49 171 554 90 12',
    nationality: 'DE',
    adults: 2,
    children: 2,
    boardType: 'HB (Yarım Pansiyon)',
    nightlyRate: 5600,
    currency: 'TRY',
    roomId: null,
    bookedRoomType: 'Aile',
    checkIn: '2026-11-21',
    checkOut: '2026-11-25',
    channel: 'Acente',
    status: 'Onaylı',
    note: 'Geç giriş (22:30 sonrası).',
  },

  // 1. Kat Blokajları (4101-4105)
  {
    id: 'b1',
    guestName: 'Demir K.',
    phone: '+90 533 219 45 67',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 3300,
    currency: 'TRY',
    roomId: '4101',
    bookedRoomType: 'Standart',
    checkIn: '2026-11-17',
    checkOut: '2026-11-20',
    channel: 'Resepsiyon',
    status: 'Konaklayan',
  },
  {
    id: 'b2',
    guestName: 'Kaya M.',
    phone: '+90 535 612 98 00',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 3500,
    currency: 'TRY',
    roomId: '4101',
    bookedRoomType: 'Standart',
    checkIn: '2026-11-20',
    checkOut: '2026-11-24',
    channel: 'Booking',
    status: 'Onaylı',
  },
  {
    id: 'b3',
    guestName: 'Arıkan S.',
    phone: '+90 530 741 33 19',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 4100,
    currency: 'TRY',
    roomId: '4103',
    bookedRoomType: 'Deluxe',
    checkIn: '2026-11-18',
    checkOut: '2026-11-22',
    channel: 'Web',
    status: 'Onaylı',
  },
  {
    id: 'b4',
    guestName: 'Klima Arızası (Satışa Kapalı)',
    roomId: '4104',
    bookedRoomType: 'Deluxe',
    checkIn: '2026-11-17',
    checkOut: '2026-11-22',
    channel: 'Teknik',
    status: 'Satışa Kapalı',
    note: 'Kompresör değişimi bekleniyor.',
  },

  // 2. Kat Blokajları (4201-4205)
  {
    id: 'b5',
    guestName: 'Şahin F.',
    phone: '+90 544 908 11 22',
    nationality: 'TR',
    adults: 1,
    children: 0,
    boardType: 'RO (Sadece Oda)',
    nightlyRate: 3400,
    currency: 'TRY',
    roomId: '4201',
    bookedRoomType: 'Standart',
    checkIn: '2026-11-17',
    checkOut: '2026-11-19',
    channel: 'Resepsiyon',
    status: 'Konaklayan',
  },
  {
    id: 'b6',
    guestName: 'Öztürk T.',
    phone: '+90 536 774 65 21',
    nationality: 'TR',
    adults: 2,
    children: 1,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 4950,
    currency: 'TRY',
    roomId: '4205',
    bookedRoomType: 'Aile',
    checkIn: '2026-11-19',
    checkOut: '2026-11-25',
    channel: 'Expedia',
    status: 'Onaylı',
  },

  // 3. Kat Blokajları (4301-4305)
  {
    id: 'b7',
    guestName: 'Aydın B.',
    phone: '+90 532 601 88 99',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 4250,
    currency: 'TRY',
    roomId: '4303',
    bookedRoomType: 'Deluxe',
    checkIn: '2026-11-17',
    checkOut: '2026-11-21',
    channel: 'Resepsiyon',
    status: 'Konaklayan',
  },
  {
    id: 'b8',
    guestName: 'Boya / Tadilat (Satışa Kapalı)',
    roomId: '4302',
    bookedRoomType: 'Standart',
    checkIn: '2026-11-19',
    checkOut: '2026-11-26',
    channel: 'Yönetim',
    status: 'Satışa Kapalı',
    note: 'Banyo izolasyonu yenileme.',
  },
  {
    id: 'b9',
    guestName: 'Vural C.',
    phone: '+90 531 876 54 32',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'HB (Yarım Pansiyon)',
    nightlyRate: 6800,
    currency: 'TRY',
    roomId: '4305',
    bookedRoomType: 'Suit',
    checkIn: '2026-11-18',
    checkOut: '2026-11-24',
    channel: 'Acente',
    status: 'Onaylı',
  },

  // 4. Kat Blokajları (4401-4405)
  {
    id: 'b10',
    guestName: 'Çelik H.',
    phone: '+90 538 302 14 78',
    nationality: 'TR',
    adults: 2,
    children: 0,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 4300,
    currency: 'TRY',
    roomId: '4401',
    bookedRoomType: 'Standart',
    checkIn: '2026-11-17',
    checkOut: '2026-11-21',
    channel: 'Resepsiyon',
    status: 'Konaklayan',
  },
  {
    id: 'b11',
    guestName: 'Aksoy N.',
    phone: '+90 539 112 44 55',
    nationality: 'TR',
    adults: 2,
    children: 1,
    boardType: 'BB (Oda Kahvaltı)',
    nightlyRate: 6900,
    currency: 'TRY',
    roomId: '4405',
    bookedRoomType: 'Suit',
    checkIn: '2026-11-22',
    checkOut: '2026-11-27',
    channel: 'Booking',
    status: 'Onaylı',
  },
  {
    id: 'b12',
    guestName: 'Su Tesisatı (Satışa Kapalı)',
    roomId: '4404',
    bookedRoomType: 'Deluxe',
    checkIn: '2026-11-17',
    checkOut: '2026-11-20',
    channel: 'Teknik',
    status: 'Satışa Kapalı',
  },
];

const BLOCK_STYLES: Record<ReservationStatus, string> = {
  Konaklayan: 'bg-emerald-600 text-white border-emerald-700',
  Onaylı: 'bg-indigo-600 text-white border-indigo-700',
  'Satışa Kapalı':
    'bg-rose-700 text-white border-rose-900 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.08),rgba(255,255,255,0.08)_8px,transparent_8px,transparent_16px)]',
};

export const OdaVeTakvim: React.FC<OdaVeTakvimProps> = ({
  activeToday = '2026-11-17',
  initialEndDate,
  initialRooms = DEFAULT_ROOMS,
  initialReservations = DEFAULT_RESERVATIONS,
  categories,
  onMoveReservation,
  onMoveReservationAndDates,
  onResizeReservationDates,
  onUpdateReservation,
  onCreateOutOfOrder,
  onDeleteOutOfOrder,
  onOpenReservationCard,
  onBlockedDrop,
}) => {
  const [viewMode, setViewMode] = useState<'TAPE_CHART' | 'MONTHLY'>('TAPE_CHART');
  const [dragMode, setDragMode] = useState<'ROOM_AND_DATE' | 'ROOM_ONLY'>('ROOM_AND_DATE');
  const [calYear, setCalYear] = useState(() => Number(activeToday.split('-')[0]) || 2026);
  const [calMonth, setCalMonth] = useState(() => Number(activeToday.split('-')[1]) || 11);
  const [selectedEndDate, setSelectedEndDate] = useState<string>(
    initialEndDate || addDays(activeToday, 13)
  );
  const [rooms, setRooms] = useState<Room[]>(initialRooms);
  const [reservations, setReservations] = useState<Reservation[]>(initialReservations);

  React.useEffect(() => {
    setRooms(initialRooms);
  }, [initialRooms]);

  React.useEffect(() => {
    setReservations(initialReservations);
  }, [initialReservations]);
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('ALL');
  const [floorFilter, setFloorFilter] = useState<string>('ALL');

  const getRoomTypeName = (typeId: string) => {
    const matched = categories?.find((c) => c.id === typeId);
    return matched ? matched.name : typeId;
  };

  const filterCategoryOptions = useMemo(() => {
    if (categories && categories.length > 0) {
      return categories.map((c) => ({ id: c.id, label: `${c.id} · ${c.name}` }));
    }
    const uniqueTypes = Array.from(new Set(rooms.map((r) => r.type)));
    return uniqueTypes.map((t) => ({ id: t, label: t }));
  }, [categories, rooms]);

  // Sürükle - Bırak State
  const [draggedResId, setDraggedResId] = useState<string | null>(null);
  const [dragOverRoomId, setDragOverRoomId] = useState<string | null>(null);
  const [dragOverDayIso, setDragOverDayIso] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'error' | 'ok' | 'warn'; text: string } | null>(null);

  // DeCamondo Bosphorus Hotel PMS Rezervasyon Kartı (Çift Tıklama ile Açılır)
  const [cardResId, setCardResId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState<string>('');
  const [editGuestName, setEditGuestName] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editBoardType, setEditBoardType] = useState<BoardType>('BB (Oda Kahvaltı)');

  // Satışa Kapatma (Out-of-Order Blokaj) Modal State
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [blockRoomId, setBlockRoomId] = useState(rooms[0]?.id || '4101');
  const [blockStart, setBlockStart] = useState(activeToday);
  const [blockEnd, setBlockEnd] = useState(addDays(activeToday, 3));
  const [blockReason, setBlockReason] = useState('Teknik Bakım / Satışa Kapalı');

  // Kategori Değişikliğinde Zorunlu Fiyat Kuralı Modalı State
  const [pendingCategoryMove, setPendingCategoryMove] = useState<{
    res: Reservation;
    targetRoomId: string;
    targetRoomType: RoomType;
    nextCheckIn: string;
    nextCheckOut: string;
    prevSnapshot: Reservation[];
    useDateMove: boolean;
  } | null>(null);
  const [rcPricingMode, setRcPricingMode] = useState<'SAME_RATE' | 'NEW_CATEGORY_RATE' | 'CUSTOM_DIFF'>('SAME_RATE');
  const [rcEffectiveFrom, setRcEffectiveFrom] = useState<'TODAY' | 'TOMORROW'>('TODAY');
  const [rcNewRateEur, setRcNewRateEur] = useState<string>('');
  const [rcCustomDiffEur, setRcCustomDiffEur] = useState<string>('');
  const [rcReasonCode, setRcReasonCode] = useState<string>('Ücretsiz Upgrade / Misafir Memnuniyeti');
  const [rcOldRoomUnused, setRcOldRoomUnused] = useState<boolean>(false);

  const showNotice = (type: 'error' | 'ok' | 'warn', text: string) => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const days = useMemo(() => {
    const safeEnd = parseDate(selectedEndDate) < parseDate(activeToday) ? activeToday : selectedEndDate;
    const totalDays = Math.min(60, Math.max(1, diffDays(activeToday, safeEnd) + 1));

    return Array.from({ length: totalDays }, (_, i) => {
      const iso = addDays(activeToday, i);
      const d = parseDate(iso);
      return {
        iso,
        dayName: DAYS_TR[d.getDay()],
        dayNum: d.getDate(),
        monthName: MONTHS_TR[d.getMonth()],
        isToday: iso === activeToday,
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
      };
    });
  }, [activeToday, selectedEndDate]);

  const rangeStart = activeToday;
  const rangeEndExclusive = addDays(days[days.length - 1].iso, 1);

  const visibleReservations = useMemo(() => {
    const list = [...reservations];
    rooms.forEach((room) => {
      if (room.physicalStatus === "OUT_OF_ORDER" || room.physicalStatus === "CLOSED_TO_SALES") {
        const hasBlock = list.some((r) => r.roomId === room.id && r.status === "Satışa Kapalı");
        if (!hasBlock) {
          list.push({
            id: `auto-ooo-${room.id}`,
            guestName: room.physicalStatus === "OUT_OF_ORDER" ? "Teknik Bakım (OOO)" : "Satışa Kapalı",
            roomId: room.id,
            bookedRoomType: room.type,
            checkIn: activeToday,
            checkOut: addDays(activeToday, 14),
            channel: "Blokaj",
            status: "Satışa Kapalı",
          });
        }
      }
    });
    return list.filter((r) =>
      isOverlapping(r.checkIn, r.checkOut, rangeStart, rangeEndExclusive)
    );
  }, [reservations, rooms, activeToday, rangeStart, rangeEndExclusive]);

  const unassignedInPeriod = useMemo(() => {
    return visibleReservations.filter((r) => !r.roomId);
  }, [visibleReservations]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      const typeOk = roomTypeFilter === 'ALL' || r.type === roomTypeFilter;
      const floorOk = floorFilter === 'ALL' || String(r.floor) === floorFilter;
      return typeOk && floorOk;
    });
  }, [rooms, roomTypeFilter, floorFilter]);

  // Kat bazlı gruplama (1. Kat, 2. Kat, 3. Kat, 4. Kat)
  const roomsByFloor = useMemo(() => {
    const floors = [1, 2, 3, 4];
    return floors
      .map((floor) => ({
        floor,
        items: filteredRooms.filter((r) => r.floor === floor),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredRooms]);

  const draggedReservation = useMemo(
    () => reservations.find((r) => r.id === draggedResId) || null,
    [reservations, draggedResId]
  );

  const activeCardReservation = useMemo(
    () => reservations.find((r) => r.id === cardResId) || null,
    [reservations, cardResId]
  );

  const canDropToRoomAndDates = (
    res: Reservation,
    targetRoomId: string,
    targetCheckIn: string,
    targetCheckOut: string
  ): { ok: boolean; reason?: string } => {
    const targetRoom = rooms.find((rm) => rm.id === targetRoomId);
    if (targetRoom && (targetRoom.physicalStatus === 'OUT_OF_ORDER' || targetRoom.physicalStatus === 'CLOSED_TO_SALES')) {
      return {
        ok: false,
        reason: `Oda ${targetRoomId} şu anda ${targetRoom.physicalStatus === 'OUT_OF_ORDER' ? 'OUT OF ORDER' : 'SATIŞA KAPALI'} durumdadır.`,
      };
    }
    const isRoomChange = res.roomId !== targetRoomId && (Boolean(res.roomId) || res.status === 'Konaklayan');
    if (isRoomChange && targetRoom?.isDirty) {
      return {
        ok: false,
        reason: `Oda ${targetRoomId} şu anda KİRLİ (Housekeeping temizliği yapılmamış). Lütfen önce odayı temizleyin veya temiz ve müsait bir oda seçin.`,
      };
    }
    const conflict = reservations.find(
      (other) =>
        other.id !== res.id &&
        other.roomId === targetRoomId &&
        isOverlapping(targetCheckIn, targetCheckOut, other.checkIn, other.checkOut)
    );
    if (conflict) {
      return {
        ok: false,
        reason: `Oda ${targetRoomId} bu tarihlerde dolu (${conflict.guestName}: ${formatShortTR(conflict.checkIn)}–${formatShortTR(conflict.checkOut)})`,
      };
    }
    return { ok: true };
  };

  const canDropToRoom = (res: Reservation, targetRoomId: string): { ok: boolean; reason?: string } => {
    return canDropToRoomAndDates(res, targetRoomId, res.checkIn, res.checkOut);
  };

  const handleDropOnRoom = (targetRoomId: string, targetCheckInIso?: string) => {
    if (!draggedReservation) return;
    const nights = Math.max(1, diffDays(draggedReservation.checkIn, draggedReservation.checkOut));
    const useDateShift =
      dragMode === 'ROOM_AND_DATE' &&
      Boolean(targetCheckInIso) &&
      draggedReservation.status !== 'Konaklayan';
    const nextCheckIn = useDateShift && targetCheckInIso ? targetCheckInIso : draggedReservation.checkIn;
    const nextCheckOut = useDateShift && targetCheckInIso ? addDays(targetCheckInIso, nights) : draggedReservation.checkOut;

    if (draggedReservation.roomId === targetRoomId && nextCheckIn === draggedReservation.checkIn) {
      setDraggedResId(null);
      setDragOverRoomId(null);
      setDragOverDayIso(null);
      return;
    }

    const check = canDropToRoomAndDates(draggedReservation, targetRoomId, nextCheckIn, nextCheckOut);
    if (!check.ok) {
      const reasonMsg = check.reason || 'Bu odaya/tarihe taşıma yapılamaz.';
      showNotice('error', reasonMsg);
      onBlockedDrop?.('ODA DEĞİŞİKLİĞİ ENGELLENDİ', reasonMsg);
      setDraggedResId(null);
      setDragOverRoomId(null);
      setDragOverDayIso(null);
      return;
    }

    const targetRoom = rooms.find((rm) => rm.id === targetRoomId);
    const isTypeChanged = Boolean(targetRoom && targetRoom.type !== draggedReservation.bookedRoomType);
    const prevSnapshot = reservations;
    const useDateMove = nextCheckIn !== draggedReservation.checkIn && Boolean(onMoveReservationAndDates);

    if (isTypeChanged && targetRoom && draggedReservation.status !== 'Satışa Kapalı') {
      setRcPricingMode('SAME_RATE');
      setRcEffectiveFrom('TODAY');
      setRcNewRateEur('');
      setRcCustomDiffEur('');
      setRcReasonCode('Ücretsiz Upgrade / Misafir Memnuniyeti');
      setRcOldRoomUnused(false);
      setPendingCategoryMove({
        res: draggedReservation,
        targetRoomId,
        targetRoomType: targetRoom.type,
        nextCheckIn,
        nextCheckOut,
        prevSnapshot,
        useDateMove,
      });
      setDraggedResId(null);
      setDragOverRoomId(null);
      setDragOverDayIso(null);
      return;
    }

    commitRoomMove(draggedReservation, targetRoomId, nextCheckIn, nextCheckOut, prevSnapshot, useDateMove, {
      roomTypeChanged: isTypeChanged,
      targetRoomType: targetRoom?.type,
    });
    setDraggedResId(null);
    setDragOverRoomId(null);
    setDragOverDayIso(null);
  };

  const commitRoomMove = (
    res: Reservation,
    targetRoomId: string,
    nextCheckIn: string,
    nextCheckOut: string,
    prevSnapshot: Reservation[],
    useDateMove: boolean,
    meta: {
      roomTypeChanged: boolean;
      targetRoomType?: RoomType;
      pricingMode?: 'SAME_RATE' | 'NEW_CATEGORY_RATE' | 'CUSTOM_DIFF';
      effectiveFrom?: 'TODAY' | 'TOMORROW';
      newCategoryRateEur?: number;
      customDiffEur?: number;
      reasonCode?: string;
      oldRoomUnused?: boolean;
    }
  ) => {
    const targetRoom = rooms.find((rm) => rm.id === targetRoomId);

    setReservations((prev) =>
      prev.map((r) =>
        r.id === res.id
          ? {
              ...r,
              roomId: targetRoomId,
              checkIn: nextCheckIn,
              checkOut: nextCheckOut,
              bookedRoomType: targetRoom ? targetRoom.type : r.bookedRoomType,
              roomTypeChanged: false,
            }
          : r
      )
    );

    const handleMoveResult = (resPromise: Promise<boolean | void> | void) => {
      if (resPromise && typeof (resPromise as Promise<boolean | void>).then === 'function') {
        void (resPromise as Promise<boolean | void>).then((ok) => {
          if (ok === false) {
            setReservations(prevSnapshot);
          }
        });
      }
    };

    if (useDateMove && onMoveReservationAndDates) {
      handleMoveResult(onMoveReservationAndDates(res.id, targetRoomId, nextCheckIn, nextCheckOut, meta));
    } else if (onMoveReservation) {
      handleMoveResult(onMoveReservation(res.id, targetRoomId, meta));
    }

    const dateSuffix =
      nextCheckIn !== res.checkIn
        ? ` (${formatShortTR(nextCheckIn)}–${formatShortTR(nextCheckOut)})`
        : '';

    if (meta.roomTypeChanged && targetRoom) {
      showNotice(
        'warn',
        `${res.guestName} → Oda ${targetRoomId}${dateSuffix} (${targetRoom.floor}. Kat • ${getRoomTypeName(targetRoom.type)}) yerleşti • Fiyat kuralı: ${meta.pricingMode || 'SAME_RATE'}.`
      );
    } else {
      showNotice(
        'ok',
        `${res.guestName} → Oda ${targetRoomId}${dateSuffix} (${targetRoom?.floor}. Kat • ${targetRoom ? getRoomTypeName(targetRoom.type) : ''}) blokajına yerleştirildi.`
      );
    }
  };

  const handleConfirmCategoryMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCategoryMove) return;
    if (rcPricingMode === 'SAME_RATE' && !rcReasonCode.trim()) {
      showNotice('error', 'Aynı fiyat seçildiğinde neden kodu zorunludur.');
      return;
    }
    if (rcPricingMode === 'NEW_CATEGORY_RATE' && (!Number(rcNewRateEur) || Number(rcNewRateEur) <= 0)) {
      showNotice('error', 'Yeni kategori gecelik fiyatı (EUR) geçerli bir sayı olmalıdır.');
      return;
    }
    if (rcPricingMode === 'CUSTOM_DIFF' && (rcCustomDiffEur.trim() === '' || Number.isNaN(Number(rcCustomDiffEur)))) {
      showNotice('error', 'Sabit gecelik fark tutarı (EUR) girilmelidir.');
      return;
    }

    commitRoomMove(
      pendingCategoryMove.res,
      pendingCategoryMove.targetRoomId,
      pendingCategoryMove.nextCheckIn,
      pendingCategoryMove.nextCheckOut,
      pendingCategoryMove.prevSnapshot,
      pendingCategoryMove.useDateMove,
      {
        roomTypeChanged: true,
        targetRoomType: pendingCategoryMove.targetRoomType,
        pricingMode: rcPricingMode,
        effectiveFrom: rcEffectiveFrom,
        newCategoryRateEur: rcPricingMode === 'NEW_CATEGORY_RATE' ? Number(rcNewRateEur) : undefined,
        customDiffEur: rcPricingMode === 'CUSTOM_DIFF' ? Number(rcCustomDiffEur) : undefined,
        reasonCode: rcReasonCode.trim() || rcPricingMode,
        oldRoomUnused: rcOldRoomUnused,
      }
    );
    setPendingCategoryMove(null);
  };

  const handleAdjustStayNights = (res: Reservation, deltaNights: number) => {
    const currentNights = Math.max(1, diffDays(res.checkIn, res.checkOut));
    const nextNights = currentNights + deltaNights;
    if (nextNights < 1) {
      showNotice('error', 'Konaklama süresi en az 1 gece olmalıdır.');
      return;
    }
    const nextCheckOut = addDays(res.checkIn, nextNights);
    if (res.roomId) {
      const conflict = reservations.find(
        (other) =>
          other.id !== res.id &&
          other.roomId === res.roomId &&
          isOverlapping(res.checkIn, nextCheckOut, other.checkIn, other.checkOut)
      );
      if (conflict) {
        showNotice(
          'error',
          `Uzatma çakışması: Oda ${res.roomId} ${formatShortTR(conflict.checkIn)}–${formatShortTR(conflict.checkOut)} arası ${conflict.guestName} için dolu.`
        );
        return;
      }
    }
    setReservations((prev) =>
      prev.map((r) => (r.id === res.id ? { ...r, checkOut: nextCheckOut } : r))
    );
    onResizeReservationDates?.(res.id, res.checkIn, nextCheckOut);
    showNotice(
      'ok',
      `${res.guestName} konaklama süresi ${nextNights} geceye güncellendi (Çıkış: ${formatShortTR(nextCheckOut)}).`
    );
  };

  const daysInMonth = useMemo(() => {
    const list: { dateISO: string; dayNum: number; dayOfWeek: number }[] = [];
    const dt = new Date(calYear, calMonth - 1, 1);
    while (dt.getMonth() === calMonth - 1) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      list.push({
        dateISO: `${y}-${m}-${d}`,
        dayNum: dt.getDate(),
        dayOfWeek: dt.getDay(),
      });
      dt.setDate(dt.getDate() + 1);
    }
    return list;
  }, [calYear, calMonth]);

  const handleDropToUnassigned = () => {
    if (!draggedReservation || !draggedReservation.roomId) return;
    if (draggedReservation.status === 'Satışa Kapalı') {
      showNotice('error', 'Satışa kapalı oda blokajı havuza alınamaz.');
      setDraggedResId(null);
      return;
    }
    setReservations((prev) =>
      prev.map((r) =>
        r.id === draggedReservation.id ? { ...r, roomId: null, roomTypeChanged: false } : r
      )
    );
    onMoveReservation?.(draggedReservation.id, null, { roomTypeChanged: false });
    showNotice('ok', `${draggedReservation.guestName} oda ataması kaldırıldı (havuza alındı).`);
    setDraggedResId(null);
  };

  const openReservationCard = (res: Reservation) => {
    if (onOpenReservationCard) {
      onOpenReservationCard(res.id);
      return;
    }
    setCardResId(res.id);
    setEditGuestName(res.guestName);
    setEditPhone(res.phone || '');
    setEditBoardType(res.boardType || 'BB (Oda Kahvaltı)');
    setEditNote(res.note || '');
  };

  const handleSaveCardChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCardReservation) return;
    const updated: Reservation = {
      ...activeCardReservation,
      guestName: editGuestName.trim() || activeCardReservation.guestName,
      phone: editPhone.trim(),
      boardType: editBoardType,
      note: editNote.trim(),
    };
    setReservations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    onUpdateReservation?.(updated);
    setCardResId(null);
    showNotice('ok', `${updated.guestName} rezervasyon kartı güncellendi.`);
  };

  const handleCreateBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (parseDate(blockEnd) <= parseDate(blockStart)) {
      showNotice('error', 'Bitiş tarihi başlangıç tarihinden sonra olmalıdır.');
      return;
    }
    const daysCount = diffDays(blockStart, blockEnd);
    if (daysCount > 15) {
      showNotice('error', 'Satışa kapatma süresi en fazla 15 gün olabilir.');
      return;
    }
    const targetRoom = rooms.find((r) => r.id === blockRoomId);
    const newBlock: Reservation = {
      id: `ooo-${Date.now()}`,
      guestName: `${blockReason.trim() || 'Satışa Kapalı'}`,
      roomId: blockRoomId,
      bookedRoomType: targetRoom?.type || 'Standart',
      checkIn: blockStart,
      checkOut: blockEnd,
      channel: 'Blokaj',
      status: 'Satışa Kapalı',
    };
    const check = canDropToRoom(newBlock, blockRoomId);
    if (!check.ok) {
      showNotice('error', check.reason || 'Seçili tarihlerde odada başka kayıt var.');
      return;
    }
    setReservations((prev) => [...prev, newBlock]);
    onCreateOutOfOrder?.(newBlock);
    setShowBlockModal(false);
    showNotice('ok', `Oda ${blockRoomId} satışa kapatıldı.`);
  };

  const handleRemoveBlock = (block: Reservation) => {
    setReservations((prev) => prev.filter((r) => r.id !== block.id));
    onDeleteOutOfOrder?.(block.id);
    showNotice('ok', `Oda ${block.roomId} satışa kapalılık blokajı kaldırıldı.`);
  };

  const closedRoomsCount = visibleReservations.filter((r) => r.status === 'Satışa Kapalı').length;

  return (
    <div className="w-full space-y-4 font-sans text-slate-800 select-none">
      {/* Üst Başlık ve Tarih Aralığı Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">ODA &amp; TAKVİM — BLOKAJ PLANLAMA</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 border border-slate-200">
              4 Kat • 4101–4405 ({rooms.length} Oda)
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Sürükle-bırak ile blokaj yerleştirin • Detay için blokaja <strong>çift tıklayın</strong> (Rezervasyon Kartı)
          </p>
        </div>

        {/* Aktif Tarih (Bugün) + Bitiş Tarihi Seçici */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            <div className="text-xs">
              <span className="font-medium text-emerald-800">Aktif Tarih (Bugün): </span>
              <strong className="font-bold text-emerald-950">{formatFullTR(activeToday)}</strong>
            </div>
          </div>

          <span className="text-slate-400 font-bold">→</span>

          <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs shadow-2xs">
            <span className="font-semibold text-slate-600">Bitiş Tarihi:</span>
            <input
              type="date"
              min={activeToday}
              value={selectedEndDate}
              onChange={(e) => e.target.value && setSelectedEndDate(e.target.value)}
              className="font-bold text-indigo-700 focus:outline-none"
            />
          </label>

          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">Tüm Katlar (4 Kat)</option>
            <option value="1">1. Kat (4101–4105)</option>
            <option value="2">2. Kat (4201–4205)</option>
            <option value="3">3. Kat (4301–4305)</option>
            <option value="4">4. Kat (4401–4405)</option>
          </select>

          <select
            value={roomTypeFilter}
            onChange={(e) => setRoomTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="ALL">Tüm Oda Tipleri</option>
            {filterCategoryOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('TAPE_CHART')}
              className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                viewMode === 'TAPE_CHART'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tape Chart (Oda × Tarih)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('MONTHLY')}
              className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                viewMode === 'MONTHLY'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Aylık Takvim
            </button>
          </div>

          {viewMode === 'TAPE_CHART' && (
            <select
              value={dragMode}
              onChange={(e) => setDragMode(e.target.value as 'ROOM_AND_DATE' | 'ROOM_ONLY')}
              title="Sürükleme Davranışı"
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-900"
            >
              <option value="ROOM_AND_DATE">Sürükle: Oda + Giriş Tarihi Taşı</option>
              <option value="ROOM_ONLY">Sürükle: Sadece Oda Değiştir</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setBlockStart(activeToday);
              setBlockEnd(addDays(activeToday, 2));
              setShowBlockModal(true);
            }}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-rose-700 cursor-pointer"
          >
            + Odayı Satışa Kapat
          </button>
        </div>
      </div>

      {/* Bildirim Çubuğu */}
      {toastMsg && (
        <div
          className={`rounded-lg border px-4 py-2 text-xs font-semibold ${
            toastMsg.type === 'error'
              ? 'border-rose-300 bg-rose-50 text-rose-800'
              : toastMsg.type === 'warn'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          }`}
        >
          {toastMsg.text}
        </div>
      )}

      {/* Oda Atanmamış Rezervasyonlar Havuzu */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDropToUnassigned}
        className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-3.5 transition"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-950">
              Oda Atanmamış Rezervasyonlar ({unassignedInPeriod.length})
            </span>
            <span className="rounded bg-amber-200/70 px-2 py-0.5 text-[11px] font-medium text-amber-900">
              Seçili Tarih Aralığı
            </span>
          </div>
          <span className="text-[11px] text-amber-800">
            Sürükleyip odaya bırakın • Kartı görmek için <strong>çift tıklayın</strong>
          </span>
        </div>

        {unassignedInPeriod.length === 0 ? (
          <div className="py-2 text-center text-xs text-amber-800/80">
            Bu tarih aralığında oda bekleyen rezervasyon bulunmuyor.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {unassignedInPeriod.map((res) => {
              const nights = Math.max(1, diffDays(res.checkIn, res.checkOut));
              return (
                <div
                  key={res.id}
                  draggable
                  onDragStart={() => setDraggedResId(res.id)}
                  onDragEnd={() => {
                    setDraggedResId(null);
                    setDragOverRoomId(null);
                  }}
                  onDoubleClick={() => openReservationCard(res)}
                  title="Rezervasyon Kartını açmak için çift tıklayın"
                  className="cursor-grab active:cursor-grabbing rounded-lg border border-amber-300 bg-white px-3 py-2 shadow-xs transition hover:border-indigo-500 hover:shadow-md"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">⋮⋮</span>
                    <span className="text-xs font-bold text-slate-900">{res.guestName}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700" title={getRoomTypeName(res.bookedRoomType)}>
                      {res.bookedRoomType}
                    </span>
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      {res.channel}
                    </span>
                  </div>
                  <div className="mt-1 pl-4 text-[11px] font-medium text-slate-600">
                    {formatShortTR(res.checkIn)} – {formatShortTR(res.checkOut)} ({nights} gece)
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Aylık Takvim Görünümü */}
      {viewMode === 'MONTHLY' ? (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div className="font-extrabold text-slate-900">
              {calYear} Yılı {MONTHS_TR[calMonth - 1]} Aylık Takvim Görünümü
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const [y, m] = activeToday.split('-').map(Number);
                  setCalYear(y);
                  setCalMonth(m);
                }}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Bugün
              </button>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 1) {
                    setCalYear((y) => y - 1);
                    setCalMonth(12);
                  } else setCalMonth((m) => m - 1);
                }}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ◀ Önceki Ay
              </button>
              <button
                type="button"
                onClick={() => {
                  if (calMonth === 12) {
                    setCalYear((y) => y + 1);
                    setCalMonth(1);
                  } else setCalMonth((m) => m + 1);
                }}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Sonraki Ay ▶
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 bg-slate-900 py-2 text-center text-xs font-bold text-white">
            <span>Pazartesi</span>
            <span>Salı</span>
            <span>Çarşamba</span>
            <span>Perşembe</span>
            <span>Cuma</span>
            <span>Cumartesi</span>
            <span>Pazar</span>
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200 bg-slate-50">
            {(() => {
              const firstDt = new Date(calYear, calMonth - 1, 1);
              const jsDay = firstDt.getDay();
              const offset = jsDay === 0 ? 6 : jsDay - 1;
              return Array.from({ length: offset }, (_, i) => (
                <div key={`blank-${i}`} className="min-h-[108px] bg-slate-100/60" />
              ));
            })()}
            {daysInMonth.map((day) => {
              const dayItems = reservations.filter(
                (r) =>
                  r.status !== 'Satışa Kapalı' &&
                  r.checkIn <= day.dateISO &&
                  day.dateISO < r.checkOut
              );
              const isTodayCell = day.dateISO === activeToday;
              return (
                <div
                  key={day.dateISO}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!draggedReservation || draggedReservation.status === 'Konaklayan') return;
                    const nights = Math.max(
                      1,
                      diffDays(draggedReservation.checkIn, draggedReservation.checkOut)
                    );
                    const nextOut = addDays(day.dateISO, nights);
                    if (draggedReservation.roomId) {
                      const check = canDropToRoomAndDates(
                        draggedReservation,
                        draggedReservation.roomId,
                        day.dateISO,
                        nextOut
                      );
                      if (!check.ok) {
                        showNotice('error', check.reason || 'Tarih çakışması.');
                        setDraggedResId(null);
                        return;
                      }
                    }
                    setReservations((prev) =>
                      prev.map((r) =>
                        r.id === draggedReservation.id
                          ? { ...r, checkIn: day.dateISO, checkOut: nextOut }
                          : r
                      )
                    );
                    onResizeReservationDates?.(draggedReservation.id, day.dateISO, nextOut);
                    showNotice(
                      'ok',
                      `${draggedReservation.guestName} giriş tarihi ${formatShortTR(day.dateISO)} olarak güncellendi.`
                    );
                    setDraggedResId(null);
                  }}
                  className={`min-h-[108px] p-1.5 flex flex-col gap-1 ${
                    isTodayCell ? 'bg-emerald-50/70' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-bold font-mono tabular-nums ${
                        isTodayCell ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    {dayItems.length > 0 && (
                      <span className="text-[10px] font-mono text-slate-400">
                        {dayItems.length} oda
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 max-h-[82px] overflow-y-auto">
                    {dayItems.map((res) => (
                      <div
                        key={res.id}
                        draggable={res.status !== 'Konaklayan'}
                        onDragStart={() => setDraggedResId(res.id)}
                        onDragEnd={() => setDraggedResId(null)}
                        onDoubleClick={() => openReservationCard(res)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold truncate cursor-pointer ${
                          res.status === 'Konaklayan'
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-indigo-600 text-white border-indigo-700'
                        }`}
                        title={`${res.guestName} · Oda ${res.roomId || 'Havuz'} · Çift tıkla`}
                      >
                        {res.roomId ? `${res.roomId} · ` : ''}
                        {res.guestName}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Ana Tape Chart Izgarası (Kat Gruplamalı Oda x Tarih Sürükle-Bırak) */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {/* Gösterge Barı */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-3 w-3 rounded-xs bg-emerald-600" /> Konaklayan
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-3 w-3 rounded-xs bg-indigo-600" /> Onaylı Rezervasyon
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
                <span className="rounded bg-amber-300 px-1.5 py-0.2 text-[10px] font-bold text-slate-950">Oda Tipi Değişti</span>
                Farklı Oda Tipine Blokaj
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-rose-800">
                <span className="h-3 w-3 rounded-xs bg-rose-700" /> Satışa Kapalı ({closedRoomsCount})
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Gösterilen Aralık: <strong>{days.length} gün</strong> ({formatShortTR(activeToday)} – {formatShortTR(days[days.length - 1].iso)})
            </span>
          </div>

          <div className="overflow-x-auto">
            <div style={{ minWidth: `${205 + days.length * 68}px` }}>
              {/* Tarih Başlık Satırı */}
              <div
                className="grid border-b border-slate-200 bg-slate-100 text-xs font-semibold text-slate-700"
                style={{
                  gridTemplateColumns: `205px repeat(${days.length}, minmax(68px, 1fr))`,
                }}
              >
                <div className="sticky left-0 z-20 flex items-center justify-between border-r border-slate-200 bg-slate-100 px-3 py-2.5">
                  <span>Oda No</span>
                  <span className="text-[11px] text-slate-500">Tip</span>
                </div>
                {days.map((d) => (
                  <div
                    key={d.iso}
                    className={`border-r border-slate-200/80 py-1.5 text-center last:border-r-0 ${
                      d.isToday
                        ? 'bg-emerald-100/80 text-emerald-950'
                        : d.isWeekend
                        ? 'bg-indigo-50/60 text-indigo-900'
                        : ''
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase opacity-75">
                      {d.isToday ? 'BUGÜN' : d.dayName}
                    </div>
                    <div className="text-xs font-bold font-mono tabular-nums">
                      {d.dayNum} {d.monthName}
                    </div>
                  </div>
                ))}
              </div>

              {/* Kat Bazlı Oda Satırları (1. Kat -> 4. Kat) */}
              {roomsByFloor.map((group) => (
                <React.Fragment key={group.floor}>
                  {/* Kat Ayırıcı Başlık Bandı */}
                  <div className="flex items-center border-y border-slate-200 bg-slate-800 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
                    <span className="sticky left-3">
                      {group.floor}. Kat Odaları ({group.items[0]?.id} – {group.items[group.items.length - 1]?.id})
                    </span>
                  </div>

                  {group.items.map((room) => {
                    const roomItems = visibleReservations.filter((r) => r.roomId === room.id);
                    const isDragTarget = dragOverRoomId === room.id && draggedReservation;
                    const dropValidation =
                      isDragTarget && draggedReservation
                        ? (() => {
                            const nights = Math.max(
                              1,
                              diffDays(draggedReservation.checkIn, draggedReservation.checkOut)
                            );
                            const useShift =
                              dragMode === 'ROOM_AND_DATE' &&
                              Boolean(dragOverDayIso) &&
                              draggedReservation.status !== 'Konaklayan';
                            const cIn =
                              useShift && dragOverDayIso ? dragOverDayIso : draggedReservation.checkIn;
                            const cOut =
                              useShift && dragOverDayIso
                                ? addDays(dragOverDayIso, nights)
                                : draggedReservation.checkOut;
                            return canDropToRoomAndDates(draggedReservation, room.id, cIn, cOut);
                          })()
                        : null;
                    const willChangeType =
                      isDragTarget &&
                      draggedReservation &&
                      dropValidation?.ok &&
                      draggedReservation.bookedRoomType !== room.type;

                    return (
                      <div
                        key={room.id}
                        className={`grid border-b border-slate-100 last:border-b-0 transition-colors ${
                          isDragTarget
                            ? !dropValidation?.ok
                              ? 'bg-rose-50/90'
                              : willChangeType
                              ? 'bg-amber-50/90'
                              : 'bg-emerald-50/90'
                            : 'hover:bg-slate-50/70'
                        }`}
                        style={{
                          gridTemplateColumns: `205px repeat(${days.length}, minmax(68px, 1fr))`,
                        }}
                      >
                        {/* Sabit Sol Oda Kolonu (Tarih sabit sadece oda taşır) */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverRoomId !== room.id) setDragOverRoomId(room.id);
                            if (dragOverDayIso !== null) setDragOverDayIso(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnRoom(room.id);
                          }}
                          className={`sticky left-0 z-10 flex items-center justify-between gap-1 border-r border-slate-200 px-2.5 py-1 ${
                            room.isDirty ? 'bg-amber-50/90' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-bold font-mono tabular-nums text-slate-900">
                              {room.id}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400">{room.floor}.K</span>
                            {room.isDirty && (
                              <span
                                title="Kirli Oda (Housekeeping Temizliği Bekliyor)"
                                className="rounded bg-amber-300 border border-amber-400 px-1 py-0.2 text-[9px] font-extrabold text-amber-950"
                              >
                                KİRLİ
                              </span>
                            )}
                            {room.physicalStatus === 'OUT_OF_ORDER' && (
                              <span className="rounded bg-slate-700 px-1 py-0.2 text-[9px] font-extrabold text-white">
                                OOO
                              </span>
                            )}
                            {room.physicalStatus === 'CLOSED_TO_SALES' && (
                              <span className="rounded bg-rose-600 px-1 py-0.2 text-[9px] font-extrabold text-white">
                                CTS
                              </span>
                            )}
                          </div>
                          <span
                            title={getRoomTypeName(room.type)}
                            className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-700 shrink-0"
                          >
                            {room.type}
                          </span>
                        </div>

                        {/* Gün Hücreleri (Her hücre bağımsız Room x Date drop hedefidir) */}
                        <div
                          className="relative grid"
                          style={{
                            gridColumn: `2 / span ${days.length}`,
                            gridTemplateColumns: `repeat(${days.length}, minmax(68px, 1fr))`,
                          }}
                        >
                          {days.map((d) => {
                            const isTargetCell =
                              dragOverRoomId === room.id && dragOverDayIso === d.iso;
                            return (
                              <div
                                key={d.iso}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  if (dragOverRoomId !== room.id) setDragOverRoomId(room.id);
                                  if (dragOverDayIso !== d.iso) setDragOverDayIso(d.iso);
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleDropOnRoom(room.id, d.iso);
                                }}
                                className={`h-8 border-r border-slate-100 last:border-r-0 transition-colors ${
                                  isTargetCell
                                    ? dropValidation?.ok
                                      ? 'bg-sky-200/70 ring-1 ring-inset ring-sky-500'
                                      : 'bg-rose-200/70 ring-1 ring-inset ring-rose-500'
                                    : d.isToday
                                    ? 'bg-emerald-50/30'
                                    : d.isWeekend
                                    ? 'bg-slate-50/50'
                                    : ''
                                }`}
                              />
                            );
                          })}

                          {roomItems.map((res) => {
                            const startOffset = Math.max(0, diffDays(rangeStart, res.checkIn));
                            const endOffset = Math.min(days.length, diffDays(rangeStart, res.checkOut));
                            const spanCols = Math.max(1, endOffset - startOffset);
                            const totalNights = Math.max(1, diffDays(res.checkIn, res.checkOut));
                            const isClosed = res.status === 'Satışa Kapalı';
                            const isTypeChanged = Boolean(res.roomTypeChanged && !isClosed);

                            return (
                              <div
                                key={res.id}
                                draggable={!isClosed}
                                onDragStart={() => !isClosed && setDraggedResId(res.id)}
                                onDragEnd={() => {
                                  setDraggedResId(null);
                                  setDragOverRoomId(null);
                                  setDragOverDayIso(null);
                                }}
                                onDoubleClick={() => openReservationCard(res)}
                                style={{
                                  gridColumn: `${startOffset + 1} / span ${spanCols}`,
                                  gridRow: 1,
                                }}
                                title={`${res.guestName} • ${formatShortTR(res.checkIn)} – ${formatShortTR(res.checkOut)} (${totalNights} gece)${
                                  isTypeChanged ? ` • Oda Tipi Değişti (${res.bookedRoomType} → ${room.type})` : ''
                                } • Rezervasyon Kartı için çift tıklayın`}
                                className={`z-10 mx-0.5 my-0.5 flex flex-col justify-center overflow-hidden rounded border px-1.5 py-0.5 text-[11px] font-semibold shadow-2xs transition ${
                                  !isClosed ? 'cursor-grab active:cursor-grabbing hover:brightness-105' : 'cursor-pointer'
                                } ${BLOCK_STYLES[res.status]}`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-center gap-1 truncate">
                                    {!isClosed && <span className="opacity-70">⋮⋮</span>}
                                    <span className="truncate">{res.guestName}</span>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-0.5">
                                    {!isClosed && spanCols >= 2 && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleAdjustStayNights(res, -1);
                                          }}
                                          title="Konaklamayı 1 gece kısalt"
                                          className="rounded bg-black/20 hover:bg-black/40 px-1 text-[9px] font-bold cursor-pointer"
                                        >
                                          -1G
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleAdjustStayNights(res, 1);
                                          }}
                                          title="Konaklamayı 1 gece uzat"
                                          className="rounded bg-black/20 hover:bg-black/40 px-1 text-[9px] font-bold cursor-pointer"
                                        >
                                          +1G
                                        </button>
                                      </>
                                    )}
                                    {spanCols > 1 && (
                                      <span className="rounded bg-black/20 px-1.5 text-[10px] font-mono tabular-nums">
                                        {totalNights}g
                                      </span>
                                    )}
                                    {isClosed && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRemoveBlock(res);
                                        }}
                                        title="Satışa Kapalılığı Kaldır"
                                        className="rounded bg-white/20 px-1 text-[10px] hover:bg-white/35"
                                      >
                                        ✕
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isTypeChanged && (
                                  <div className="mt-0.5 flex items-center gap-1 truncate">
                                    <span className="inline-block truncate rounded bg-amber-300 px-1.5 py-0.2 text-[9px] font-extrabold leading-tight text-slate-950">
                                      Oda Tipi Değişti
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DeCamondo Bosphorus Hotel PMS REZERVASYON KARTI Modalı (Çift Tıklama ile Açılır) */}
      {activeCardReservation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setCardResId(null)}
        >
          <form
            onSubmit={handleSaveCardChanges}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Kart Üst Başlık */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-indigo-300"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-5 w-auto object-contain bg-white rounded px-1 py-0.5" /></span>
                  <span className="text-slate-500">•</span>
                  <span className="text-sm font-bold tracking-tight">REZERVASYON KARTI</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-300">
                  Kaynak / Kanal: <strong>{activeCardReservation.channel}</strong>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    activeCardReservation.status === 'Konaklayan'
                      ? 'bg-emerald-500 text-white'
                      : activeCardReservation.status === 'Satışa Kapalı'
                      ? 'bg-rose-600 text-white'
                      : 'bg-indigo-500 text-white'
                  }`}
                >
                  {activeCardReservation.status}
                </span>
                <button
                  type="button"
                  onClick={() => setCardResId(null)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Oda Tipi Değişikliği Uyarısı (Varsa) */}
            {activeCardReservation.roomTypeChanged && activeCardReservation.roomId && (
              <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-950">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-amber-300 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                    Oda Tipi Değişti
                  </span>
                  <span>
                    Satılan Tip: <strong>{activeCardReservation.bookedRoomType}</strong> → Atanan Oda:{' '}
                    <strong>
                      {activeCardReservation.roomId} (
                      {rooms.find((r) => r.id === activeCardReservation.roomId)?.floor}. Kat •{' '}
                      {rooms.find((r) => r.id === activeCardReservation.roomId)?.type})
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {/* Kart İçeriği */}
            <div className="space-y-4 p-5 text-xs">
              {/* Konaklama & Oda Özeti */}
              <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Giriş Tarihi</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatShortTR(activeCardReservation.checkIn)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Çıkış Tarihi</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatShortTR(activeCardReservation.checkOut)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Gece / Oda</div>
                  <div className="mt-0.5 text-sm font-bold text-indigo-700">
                    {Math.max(1, diffDays(activeCardReservation.checkIn, activeCardReservation.checkOut))} Gece •{' '}
                    {activeCardReservation.roomId
                      ? `Oda ${activeCardReservation.roomId} (${
                          rooms.find((r) => r.id === activeCardReservation.roomId)?.floor
                        }. Kat)`
                      : 'Atanmamış'}
                  </div>
                </div>
              </div>

              {/* Misafir & Konaklama Bilgileri */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Misafir Adı Soyadı / Blokaj Başlığı
                  </label>
                  <input
                    type="text"
                    value={editGuestName}
                    onChange={(e) => setEditGuestName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Telefon</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+90 5XX XXX XX XX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Pansiyon Tipi</label>
                  <select
                    value={editBoardType}
                    onChange={(e) => setEditBoardType(e.target.value as BoardType)}
                    disabled={activeCardReservation.status === 'Satışa Kapalı'}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
                  >
                    <option value="BB (Oda Kahvaltı)">BB (Oda Kahvaltı)</option>
                    <option value="RO (Sadece Oda)">RO (Sadece Oda)</option>
                    <option value="HB (Yarım Pansiyon)">HB (Yarım Pansiyon)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Kişi / Satılan Oda Tipi</label>
                  <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                    {activeCardReservation.status === 'Satışa Kapalı'
                      ? `Teknik / Yönetim Blokajı (${activeCardReservation.bookedRoomType})`
                      : `${activeCardReservation.adults ?? 2} Yetişkin, ${activeCardReservation.children ?? 0} Çocuk • ${activeCardReservation.bookedRoomType}`}
                  </div>
                </div>
              </div>

              {/* Fiyat Özeti */}
              {activeCardReservation.status !== 'Satışa Kapalı' && (
                <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2.5">
                  <div>
                    <span className="text-[11px] font-medium text-slate-600">Gecelik Oda Fiyatı: </span>
                    <strong className="text-slate-900">
                      {(activeCardReservation.nightlyRate ?? 3500).toLocaleString('tr-TR')}{' '}
                      {activeCardReservation.currency || 'TRY'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-slate-600">Toplam Konaklama: </span>
                    <strong className="text-sm text-indigo-800">
                      {(
                        (activeCardReservation.nightlyRate ?? 3500) *
                        Math.max(1, diffDays(activeCardReservation.checkIn, activeCardReservation.checkOut))
                      ).toLocaleString('tr-TR')}{' '}
                      {activeCardReservation.currency || 'TRY'}
                    </strong>
                  </div>
                </div>
              )}

              {/* Ön Büro / Blokaj Notu */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  Ön Büro &amp; Blokaj Notu
                </label>
                <textarea
                  rows={2}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Misafir talebi veya oda blokaj açıklaması..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Alt Butonlar */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setCardResId(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Kapat
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-indigo-700"
              >
                Kartı Kaydet
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Odayı Satışa Kapatma Modalı */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleCreateBlock} className="w-full max-w-md space-y-3.5 rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Odayı Satışa Kapat (Blokaj)</h3>

            <div>
              <label className="block text-xs font-semibold text-slate-600">Oda Numarası</label>
              <select
                value={blockRoomId}
                onChange={(e) => setBlockRoomId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} — {r.floor}. Kat ({r.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Başlangıç Tarihi</label>
                <input
                  type="date"
                  min={activeToday}
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Bitiş Tarihi</label>
                <input
                  type="date"
                  min={addDays(blockStart, 1)}
                  max={addDays(blockStart, 15)}
                  value={blockEnd}
                  onChange={(e) => setBlockEnd(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">Kapatma Nedeni</label>
              <input
                type="text"
                required
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Örn: Klima Arızası / Tadilat"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600"
              >
                İptal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Satışa Kapat
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingCategoryMove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleConfirmCategoryMove}
            className="w-full max-w-md space-y-3 rounded-2xl border border-amber-200 bg-white p-5 shadow-2xl"
          >
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Kategori Değişikliği — Fiyat Kuralı Seçin
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                <strong>{pendingCategoryMove.res.guestName}</strong>: Oda{' '}
                <strong>{pendingCategoryMove.res.roomId || 'Havuz'}</strong> (
                {getRoomTypeName(pendingCategoryMove.res.bookedRoomType)}) → Oda{' '}
                <strong>{pendingCategoryMove.targetRoomId}</strong> (
                {getRoomTypeName(pendingCategoryMove.targetRoomType)})
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50">
                <input
                  type="radio"
                  name="rcPricingMode"
                  checked={rcPricingMode === 'SAME_RATE'}
                  onChange={() => setRcPricingMode('SAME_RATE')}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-slate-800">Aynı Fiyat (SAME_RATE)</strong>
                  <span className="block text-[11px] text-slate-500">
                    Mevcut gecelik fiyat korunur (zorunlu neden kodu).
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50">
                <input
                  type="radio"
                  name="rcPricingMode"
                  checked={rcPricingMode === 'NEW_CATEGORY_RATE'}
                  onChange={() => setRcPricingMode('NEW_CATEGORY_RATE')}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-slate-800">Yeni Kategori Fiyatı</strong>
                  <span className="block text-[11px] text-slate-500">
                    Seçilen tarihten itibaren yeni gecelik EUR fiyat uygulanır.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50">
                <input
                  type="radio"
                  name="rcPricingMode"
                  checked={rcPricingMode === 'CUSTOM_DIFF'}
                  onChange={() => setRcPricingMode('CUSTOM_DIFF')}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-slate-800">Sabit Gecelik Fark (CUSTOM_DIFF)</strong>
                  <span className="block text-[11px] text-slate-500">
                    Mevcut gecelik fiyata +/- sabit EUR fark eklenir.
                  </span>
                </span>
              </label>
            </div>

            {rcPricingMode !== 'SAME_RATE' && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600">Başlangıç</label>
                  <select
                    value={rcEffectiveFrom}
                    onChange={(e) => setRcEffectiveFrom(e.target.value as 'TODAY' | 'TOMORROW')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                  >
                    <option value="TODAY">Bugünden (TODAY)</option>
                    <option value="TOMORROW">Yarından (TOMORROW)</option>
                  </select>
                </div>
                {rcPricingMode === 'NEW_CATEGORY_RATE' ? (
                  <div>
                    <label className="block font-semibold text-slate-600">Yeni Fiyat (EUR)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={rcNewRateEur}
                      onChange={(e) => setRcNewRateEur(e.target.value)}
                      placeholder="Örn: 180"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-600">Fark (EUR +/-)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={rcCustomDiffEur}
                      onChange={(e) => setRcCustomDiffEur(e.target.value)}
                      placeholder="Örn: 25 veya -15"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Neden Kodu / Açıklama {rcPricingMode === 'SAME_RATE' ? '(Zorunlu)' : ''}
              </label>
              <input
                type="text"
                required={rcPricingMode === 'SAME_RATE'}
                value={rcReasonCode}
                onChange={(e) => setRcReasonCode(e.target.value)}
                placeholder="Örn: Ücretsiz Upgrade / Misafir Şikâyeti"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={rcOldRoomUnused}
                onChange={(e) => setRcOldRoomUnused(e.target.checked)}
              />
              <span>Eski oda kullanılmadı (temiz kalsın)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingCategoryMove(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                İptal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Onayla ve Taşı
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export function RoomChangeModule(props: OdaVeTakvimProps) {
  return <OdaVeTakvim {...props} />;
}

export default RoomChangeModule;
