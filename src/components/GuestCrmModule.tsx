import React, { useEffect, useMemo, useState } from "react";
import { isCheckedOutOrPast } from "../utils/reservationLifecycle";
import {
  UserCheck,
  Crown,
  Search,
  Plus,
  Pencil,
  Trash2,
  X,
  BedDouble,
  Phone,
  Mail,
  FileBadge2,
  CalendarPlus,
  Printer,
  Download,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Users,
  Calendar,
  History,
  Eye,
  StickyNote,
} from "lucide-react";
import type { HotelRoom, Reservation, RoomCategory } from "../App";
import {
  calculateGuestAge,
  extractStayGuestProfileRows,
  formatBirthdayWithAge,
  formatIsoDateDdMmYyyy,
  type GuestProfile,
  type GuestVipTier,
  type StayGuestProfileRow,
} from "../types/pms";

interface GuestCrmModuleProps {
  profiles: GuestProfile[];
  reservations: Reservation[];
  rooms: HotelRoom[];
  categories: RoomCategory[];
  systemToday: string;
  formatTrDate: (iso: string) => string;
  onSaveProfile: (profile: Omit<GuestProfile, "updatedAtMs">, isNew: boolean) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
  onNewReservationForGuest: (prefill: {
    firstName: string;
    lastName: string;
    phone?: string;
    email?: string;
    roomNumber?: string;
    notes?: string;
  }) => void;
  onOpenReservationCard: (res: Reservation) => void;
  onOpenPastStayHistory?: (res: Reservation) => void;
  initialSearchQuery?: string;
}

type ModuleViewTab = "PROFILES" | "CRM";
type TierFilter = "ALL" | GuestVipTier;
type StatusScopeFilter = "ALL" | "INHOUSE" | "CHECKED_OUT";
type SearchCriterion =
  | "ALL"
  | "RES_NO"
  | "NAME"
  | "FAMILY_NAME"
  | "ROOM_NO"
  | "CHECK_IN"
  | "CHECK_OUT";
type SortField =
  | "status"
  | "name"
  | "familyName"
  | "birthday"
  | "gender"
  | "nationality"
  | "passportOrIdNumber"
  | "roomNumber"
  | "resCode"
  | "checkIn"
  | "checkOut";
type SortDir = "asc" | "desc";

const TIER_STYLES: Record<
  GuestVipTier,
  { label: string; textClass: string; rowTint: string }
> = {
  STANDARD: {
    label: "Standart",
    textClass: "text-slate-700",
    rowTint: "",
  },
  VIP: {
    label: "VIP",
    textClass: "text-amber-700 font-extrabold",
    rowTint: "bg-amber-50/30",
  },
  VVIP: {
    label: "VVIP",
    textClass: "text-indigo-700 font-extrabold",
    rowTint: "bg-indigo-50/30",
  },
};

export function normalizeGuestName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr-TR");
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = String(value ?? "");
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function GuestCrmModule({
  profiles,
  reservations,
  rooms,
  categories,
  systemToday,
  formatTrDate,
  onSaveProfile,
  onDeleteProfile,
  onNewReservationForGuest,
  onOpenReservationCard,
  onOpenPastStayHistory,
  initialSearchQuery = "",
}: GuestCrmModuleProps) {
  const [moduleTab, setModuleTab] = useState<ModuleViewTab>(
    initialSearchQuery.trim() ? "CRM" : "PROFILES"
  );

  // ============================================================================
  // 1. MİSAFİR PROFİLLER (REAL-TIME GUESTS REGISTRY) STATE
  // ============================================================================
  const [statusScope, setStatusScope] = useState<StatusScopeFilter>("ALL");
  const [searchCriterion, setSearchCriterion] = useState<SearchCriterion>("ALL");
  const [searchValue, setSearchValue] = useState("");
  const [sortField, setSortField] = useState<SortField>("checkIn");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [detailRow, setDetailRow] = useState<StayGuestProfileRow | null>(null);

  // ============================================================================
  // 2. CRM (VIP / BLACKLIST) STATE
  // ============================================================================
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [archiveFilter, setArchiveFilter] = useState<"ALL" | "COMPLETED" | "CANCELLED" | "NO_SHOW">("ALL");

  useEffect(() => {
    const q = initialSearchQuery.trim();
    if (q) {
      setModuleTab("CRM");
      setSearchQuery(q);
      setSelectedKey(null);
    }
  }, [initialSearchQuery]);
  const [tierFilter, setTierFilter] = useState<TierFilter>("ALL");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // CRM Form states
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [passportOrId, setPassportOrId] = useState("");
  const [nationality, setNationality] = useState("Türkiye");
  const [vipTier, setVipTier] = useState<GuestVipTier>("STANDARD");
  const [preferredRoom, setPreferredRoom] = useState("");
  const [preferredFloor, setPreferredFloor] = useState("");
  const [pillowPreference, setPillowPreference] = useState("");
  const [allergiesOrNotes, setAllergiesOrNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const getCategoryName = (catId: string) =>
    categories.find((c) => c.id === catId)?.name || catId;

  // ============================================================================
  // REAL-TIME MİSAFİR PROFİLLER VERİ TABLOSU (reservations onSnapshot)
  // ============================================================================
  const allStayGuestRows = useMemo(
    () => extractStayGuestProfileRows(reservations),
    [reservations]
  );

  const stayProfileCounts = useMemo(() => {
    const inhouse = allStayGuestRows.filter(
      (r) => r.statusBucket === "INHOUSE"
    ).length;
    const checkedOut = allStayGuestRows.filter(
      (r) => r.statusBucket === "CHECKED_OUT"
    ).length;
    const withIdentity = allStayGuestRows.filter(
      (r) => !r.isFallbackPrimaryGuest && Boolean(r.passportOrIdNumber)
    ).length;
    return {
      all: allStayGuestRows.length,
      inhouse,
      checkedOut,
      withIdentity,
    };
  }, [allStayGuestRows]);

  const isDateCriterion =
    searchCriterion === "CHECK_IN" || searchCriterion === "CHECK_OUT";

  const handleSearchCriterionChange = (next: SearchCriterion) => {
    const wasDate =
      searchCriterion === "CHECK_IN" || searchCriterion === "CHECK_OUT";
    const willBeDate = next === "CHECK_IN" || next === "CHECK_OUT";
    if (wasDate !== willBeDate) {
      setSearchValue("");
    }
    setSearchCriterion(next);
  };

  const handleClearFilters = () => {
    setStatusScope("ALL");
    setSearchCriterion("ALL");
    setSearchValue("");
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "checkIn" || field === "checkOut" ? "desc" : "asc");
    }
  };

  const filteredAndSortedRows = useMemo(() => {
    const rawVal = searchValue.trim();
    const q = rawVal.toLocaleLowerCase("tr-TR");

    const filtered = allStayGuestRows.filter((row) => {
      if (statusScope !== "ALL" && row.statusBucket !== statusScope) {
        return false;
      }

      if (!rawVal) return true;

      switch (searchCriterion) {
        case "RES_NO": {
          const pnr = (row.resCode || "").toLocaleLowerCase("tr-TR");
          const idStr = (row.reservationId || "").toLocaleLowerCase("tr-TR");
          return pnr.includes(q) || idStr.includes(q);
        }
        case "NAME":
          return (row.name || "").toLocaleLowerCase("tr-TR").includes(q);
        case "FAMILY_NAME":
          return (row.familyName || "").toLocaleLowerCase("tr-TR").includes(q);
        case "ROOM_NO":
          return (row.roomNumber || "").toLocaleLowerCase("tr-TR").includes(q);
        case "CHECK_IN":
          return row.checkIn === rawVal;
        case "CHECK_OUT":
          return row.checkOut === rawVal;
        case "ALL":
        default: {
          const hay = [
            row.resCode,
            row.reservationId,
            row.name,
            row.familyName,
            row.roomNumber || "",
            row.passportOrIdNumber,
            row.phone,
            row.email,
            row.nationality,
            row.checkIn,
            row.checkOut,
            formatIsoDateDdMmYyyy(row.checkIn),
            formatIsoDateDdMmYyyy(row.checkOut),
          ]
            .join(" ")
            .toLocaleLowerCase("tr-TR");
          return hay.includes(q);
        }
      }
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "status":
          cmp = a.lifecycle.localeCompare(b.lifecycle, "tr-TR");
          break;
        case "name":
          cmp = a.name.localeCompare(b.name, "tr-TR");
          break;
        case "familyName":
          cmp = a.familyName.localeCompare(b.familyName, "tr-TR");
          break;
        case "birthday":
          cmp = (a.birthday || "").localeCompare(b.birthday || "");
          break;
        case "gender":
          cmp = (a.gender || "").localeCompare(b.gender || "");
          break;
        case "nationality":
          cmp = (a.nationality || "").localeCompare(b.nationality || "", "tr-TR");
          break;
        case "passportOrIdNumber":
          cmp = (a.passportOrIdNumber || "").localeCompare(
            b.passportOrIdNumber || "",
            "tr-TR"
          );
          break;
        case "roomNumber":
          cmp = (a.roomNumber || "").localeCompare(b.roomNumber || "", "tr-TR", {
            numeric: true,
          });
          break;
        case "resCode":
          cmp = (a.resCode || "").localeCompare(b.resCode || "", "tr-TR");
          break;
        case "checkIn":
          cmp = a.checkIn.localeCompare(b.checkIn);
          break;
        case "checkOut":
          cmp = a.checkOut.localeCompare(b.checkOut);
          break;
      }
      if (cmp !== 0) return cmp * mult;
      if (a.statusBucket !== b.statusBucket) {
        return a.statusBucket === "INHOUSE" ? -1 : 1;
      }
      const roomCmp = (a.roomNumber || "").localeCompare(
        b.roomNumber || "",
        "tr-TR",
        { numeric: true }
      );
      if (roomCmp !== 0) return roomCmp;
      return a.guestIndex - b.guestIndex;
    });
  }, [allStayGuestRows, statusScope, searchCriterion, searchValue, sortField, sortDir]);

  // Same Passport / ID Number stay history for Misafir Profil Kartı modal
  const detailStayHistory = useMemo(() => {
    if (!detailRow) return { mode: "NONE" as const, items: [] as StayGuestProfileRow[] };

    const normPass = detailRow.passportOrIdNumber.trim().toUpperCase();
    let matched: StayGuestProfileRow[];
    let mode: "PASSPORT" | "NAME_FALLBACK";

    if (normPass) {
      mode = "PASSPORT";
      matched = allStayGuestRows.filter(
        (r) => r.passportOrIdNumber.trim().toUpperCase() === normPass
      );
    } else {
      mode = "NAME_FALLBACK";
      const normName = normalizeGuestName(detailRow.name, detailRow.familyName);
      matched = allStayGuestRows.filter(
        (r) =>
          r.rowKey === detailRow.rowKey ||
          (normName && normalizeGuestName(r.name, r.familyName) === normName)
      );
    }

    // Deduplicate per reservationId while keeping chronological order
    const byRes = new Map<string, StayGuestProfileRow>();
    matched.forEach((m) => {
      if (!byRes.has(m.reservationId)) {
        byRes.set(m.reservationId, m);
      }
    });

    const sorted = Array.from(byRes.values()).sort((a, b) => {
      const c = b.checkIn.localeCompare(a.checkIn);
      if (c !== 0) return c;
      return b.checkOut.localeCompare(a.checkOut);
    });

    return { mode, items: sorted };
  }, [detailRow, allStayGuestRows]);

  const handleDownloadCsv = () => {
    const headers = [
      "Durum",
      "İSİM",
      "SOY İSİM",
      "DOĞUM TARİHİ & YAŞ",
      "CİNSİYET",
      "UYRUK",
      "PASSPORT / ID NO",
      "TELEFON",
      "E-MAIL",
      "ODA NO",
      "REZERVASYON NO",
      "GİRİŞ TARİHİ",
      "ÇIKIŞ TARİHİ",
    ];
    const csvLines = [
      headers.map(escapeCsvCell).join(";"),
      ...filteredAndSortedRows.map((row) =>
        [
          row.lifecycle === "INHOUSE"
            ? "INHOUSE"
            : row.lifecycle === "PAST"
              ? "PAST"
              : "CHECKED OUT",
          row.name || "—",
          row.familyName || "—",
          formatBirthdayWithAge(row.birthday),
          row.gender || "—",
          row.nationality || "—",
          row.passportOrIdNumber || "—",
          row.phone || "—",
          row.email || "—",
          row.roomNumber || "—",
          row.resCode || row.reservationId,
          formatIsoDateDdMmYyyy(row.checkIn),
          formatIsoDateDdMmYyyy(row.checkOut),
        ]
          .map(escapeCsvCell)
          .join(";")
      ),
    ];

    const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `misafir_profilleri_${systemToday || "export"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ============================================================================
  // CRM (VIP / BLACKLIST) COMPUTATIONS (Preserved)
  // ============================================================================
  const unifiedGuests = useMemo(() => {
    const profileByNorm = new Map<string, GuestProfile>();
    profiles.forEach((p) => {
      profileByNorm.set(
        p.fullNameNormalized || normalizeGuestName(p.firstName, p.lastName),
        p
      );
    });

    const staysByNorm = new Map<string, Reservation[]>();
    reservations.forEach((r) => {
      const key = normalizeGuestName(r.firstName, r.lastName);
      if (!key) return;
      const list = staysByNorm.get(key) || [];
      list.push(r);
      staysByNorm.set(key, list);
    });

    const allKeys = new Set<string>([
      ...Array.from(profileByNorm.keys()),
      ...Array.from(staysByNorm.keys()),
    ]);

    return Array.from(allKeys)
      .map((normKey) => {
        const profile = profileByNorm.get(normKey) || null;
        const rawStays = staysByNorm.get(normKey) || [];
        const uniqueStaysMap = new Map<string, Reservation>();
        rawStays.forEach((st) => {
          if (!uniqueStaysMap.has(st.id)) uniqueStaysMap.set(st.id, st);
        });
        const stays = Array.from(uniqueStaysMap.values()).sort((a, b) => {
          const cmp = b.checkIn.localeCompare(a.checkIn);
          return cmp !== 0 ? cmp : b.resCode.localeCompare(a.resCode);
        });
        const nonCancelled = stays.filter((s) => s.lifecycle !== "CANCELLED");
        const totalStays = nonCancelled.length;
        const totalNights = nonCancelled.reduce(
          (s, r) => s + (Number(r.nights) || 0),
          0
        );
        const lifetimeSpendTl = nonCancelled.reduce(
          (s, r) => s + (Number(r.totalAmount) || 0),
          0
        );
        const totalPaidTl = nonCancelled.reduce(
          (s, r) => s + (Number(r.paidAmount) || 0),
          0
        );
        const previousNotes = stays
          .filter((s) => Boolean(s.notes && s.notes.trim()))
          .map((s) => ({
            resId: s.id,
            resCode: s.resCode,
            roomNumber: s.roomNumber,
            checkIn: s.checkIn,
            checkOut: s.checkOut,
            note: s.notes.trim(),
          }));
        const latestRes = stays[0] || null;

        const resolvedFirst = profile?.firstName || latestRes?.firstName || "";
        const resolvedLast = profile?.lastName || latestRes?.lastName || "";
        const resolvedPhone =
          profile?.phone || stays.find((s) => s.phone)?.phone || "";
        const resolvedEmail =
          profile?.email || stays.find((s) => s.email)?.email || "";
        const resolvedTier: GuestVipTier =
          profile?.vipTier || (totalStays >= 3 ? "VIP" : "STANDARD");

        return {
          normKey,
          profile,
          stays,
          totalStays,
          totalNights,
          lifetimeSpendTl,
          totalPaidTl,
          previousNotes,
          latestStayDate: latestRes?.checkIn || "",
          firstName: resolvedFirst,
          lastName: resolvedLast,
          phone: resolvedPhone,
          email: resolvedEmail,
          passportOrId: profile?.passportOrId || "",
          nationality: profile?.nationality || "",
          vipTier: resolvedTier,
          preferredRoom: profile?.preferredRoom || "",
          preferredFloor: profile?.preferredFloor || "",
          pillowPreference: profile?.pillowPreference || "",
          allergiesOrNotes: profile?.allergiesOrNotes || "",
        };
      })
      .sort((a, b) => {
        const tierOrder: Record<GuestVipTier, number> = {
          VVIP: 0,
          VIP: 1,
          STANDARD: 2,
        };
        if (tierOrder[a.vipTier] !== tierOrder[b.vipTier]) {
          return tierOrder[a.vipTier] - tierOrder[b.vipTier];
        }
        return b.lifetimeSpendTl - a.lifetimeSpendTl;
      });
  }, [profiles, reservations]);

  const counts = useMemo(() => {
    return {
      all: unifiedGuests.length,
      vip: unifiedGuests.filter((g) => g.vipTier === "VIP").length,
      vvip: unifiedGuests.filter((g) => g.vipTier === "VVIP").length,
      standard: unifiedGuests.filter((g) => g.vipTier === "STANDARD").length,
    };
  }, [unifiedGuests]);

  const filteredGuests = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return unifiedGuests.filter((g) => {
      if (tierFilter !== "ALL" && g.vipTier !== tierFilter) return false;
      if (archiveFilter === "COMPLETED" && !g.stays.some((s) => isCheckedOutOrPast(s))) return false;
      if (archiveFilter === "CANCELLED" && !g.stays.some((s) => s.lifecycle === "CANCELLED")) return false;
      if (archiveFilter === "NO_SHOW" && !g.stays.some((s) => s.lifecycle === "NO_SHOW")) return false;
      if (!q) return true;
      const hay = [
        g.firstName,
        g.lastName,
        g.phone,
        g.email,
        g.passportOrId,
        g.nationality,
        g.preferredRoom,
        g.allergiesOrNotes,
      ]
        .join(" ")
        .toLocaleLowerCase("tr-TR");
      return hay.includes(q);
    });
  }, [unifiedGuests, tierFilter, searchQuery]);

  const activeGuest = useMemo(() => {
    if (filteredGuests.length === 0) return null;
    if (selectedKey) {
      const found = unifiedGuests.find((g) => g.normKey === selectedKey);
      if (found) return found;
    }
    return filteredGuests[0];
  }, [filteredGuests, unifiedGuests, selectedKey]);

  const openCreateModal = () => {
    setEditingProfileId(null);
    setFirstName("");
    setLastName("");
    setPhone("");
    setEmail("");
    setPassportOrId("");
    setNationality("Türkiye");
    setVipTier("STANDARD");
    setPreferredRoom("");
    setPreferredFloor("");
    setPillowPreference("");
    setAllergiesOrNotes("");
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditForGuest = (guest: (typeof unifiedGuests)[number]) => {
    setEditingProfileId(guest.profile?.id || null);
    setFirstName(guest.firstName);
    setLastName(guest.lastName);
    setPhone(guest.phone);
    setEmail(guest.email);
    setPassportOrId(guest.passportOrId);
    setNationality(guest.nationality || "Türkiye");
    setVipTier(guest.vipTier);
    setPreferredRoom(guest.preferredRoom);
    setPreferredFloor(guest.preferredFloor);
    setPillowPreference(guest.pillowPreference);
    setAllergiesOrNotes(guest.allergiesOrNotes);
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const f = firstName.trim();
    const l = lastName.trim();
    if (!f || !l) {
      setFormError("Ad ve Soyad alanları zorunludur.");
      return;
    }

    const isNew = !editingProfileId;
    const id =
      editingProfileId ||
      `CRM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    setIsSaving(true);
    try {
      await onSaveProfile(
        {
          id,
          firstName: f,
          lastName: l,
          fullNameNormalized: normalizeGuestName(f, l),
          phone: phone.trim(),
          email: email.trim(),
          passportOrId: passportOrId.trim(),
          nationality: nationality.trim(),
          vipTier,
          preferredRoom: preferredRoom.trim(),
          preferredFloor: preferredFloor.trim(),
          pillowPreference: pillowPreference.trim(),
          allergiesOrNotes: allergiesOrNotes.trim(),
        },
        isNew
      );
      setSelectedKey(normalizeGuestName(f, l));
      setEditorOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const renderSortHeader = (field: SortField, label: string) => {
    const isActive = sortField === field;
    return (
      <button
        type="button"
        onClick={() => handleSort(field)}
        className="inline-flex items-center gap-1 font-extrabold text-[11px] uppercase tracking-wider text-slate-700 hover:text-slate-950 cursor-pointer select-none whitespace-nowrap"
      >
        <span>{label}</span>
        {isActive ? (
          sortDir === "asc" ? (
            <ArrowUp className="w-3 h-3 text-sky-700 shrink-0" />
          ) : (
            <ArrowDown className="w-3 h-3 text-sky-700 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
        )}
      </button>
    );
  };

  const renderStatusBadge = (lifecycle: "INHOUSE" | "CHECKED_OUT" | "PAST") => {
    if (lifecycle === "INHOUSE") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 font-extrabold text-[10px] whitespace-nowrap">
          INHOUSE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-extrabold text-[10px] whitespace-nowrap">
        {lifecycle === "PAST" ? "PAST" : "CHECKED OUT"}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] mx-auto w-full">
      {/* Üst Başlık & Modül Sekmeleri */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-700 border border-indigo-200">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              MİSAFİR PROFİLLERİ
            </h1>
            <p className="text-xs text-slate-500">
              INHOUSE, DUE OUT, CHECKED OUT ve PAST odalardaki tüm kayıtlı misafir kimlik profillerinin gerçek zamanlı otel kaydı
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {/* Alt Sekme Seçici */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setModuleTab("PROFILES")}
              className={`px-3 py-1.5 rounded-md text-xs font-extrabold cursor-pointer transition ${
                moduleTab === "PROFILES"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Misafir Profilleri ({stayProfileCounts.all})
            </button>
            <button
              type="button"
              onClick={() => setModuleTab("CRM")}
              className={`px-3 py-1.5 rounded-md text-xs font-extrabold cursor-pointer transition ${
                moduleTab === "CRM"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              CRM &amp; VIP ({counts.all})
            </button>
          </div>

          {moduleTab === "PROFILES" ? (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-extrabold text-xs cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Yazdır</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel / CSV İndir</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Yeni CRM Profili</span>
            </button>
          )}
        </div>
      </div>

      {moduleTab === "PROFILES" ? (
        <>
          {/* Özet Metrik Satırı */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-bold text-slate-500">
                Toplam Misafir Profili
              </div>
              <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                {stayProfileCounts.all}
              </div>
            </div>
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-emerald-200 px-4 py-3">
              <div className="text-[11px] font-bold text-emerald-700">
                Şu An Konaklayan (INHOUSE)
              </div>
              <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
                {stayProfileCounts.inhouse}
              </div>
            </div>
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-bold text-slate-500">
                Geçmiş Konaklamalar (CHECKED OUT / PAST)
              </div>
              <div className="text-xl font-extrabold text-slate-700 font-mono tabular-nums mt-0.5">
                {stayProfileCounts.checkedOut}
              </div>
            </div>
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-indigo-200 px-4 py-3">
              <div className="text-[11px] font-bold text-indigo-700">
                Kimlik / Pasaport Kayıtlı
              </div>
              <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-0.5">
                {stayProfileCounts.withIdentity}
              </div>
            </div>
          </div>

          {/* Gelişmiş Arama ve Filtreleme Çubuğu */}
          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-col gap-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Arama Seçeneği (6 Kriter + Tümü) & Arama Kutusu */}
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                <select
                  aria-label="Arama Seçeneği"
                  value={searchCriterion}
                  onChange={(e) =>
                    handleSearchCriterionChange(e.target.value as SearchCriterion)
                  }
                  className="border border-slate-300 rounded-md px-3 py-2 text-xs font-extrabold text-slate-800 bg-slate-50 focus:outline-none focus:border-sky-600 cursor-pointer"
                >
                  <option value="ALL">Tümü (Tüm Alanlar)</option>
                  <option value="RES_NO">REZERVASYON NUMARASI</option>
                  <option value="NAME">İSİM</option>
                  <option value="FAMILY_NAME">SOY İSİM</option>
                  <option value="ROOM_NO">ODA NUMARASI</option>
                  <option value="CHECK_IN">GİRİŞ TARİHİ</option>
                  <option value="CHECK_OUT">ÇIKIŞ TARİHİ</option>
                </select>

                <div className="relative flex-1 min-w-[220px] max-w-md">
                  {isDateCriterion ? (
                    <Calendar className="w-3.5 h-3.5 text-sky-600 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                  <input
                    type={isDateCriterion ? "date" : "text"}
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    placeholder={
                      searchCriterion === "RES_NO"
                        ? "PNR / Rezervasyon No ara..."
                        : searchCriterion === "NAME"
                          ? "Misafir adı (NAME) ara..."
                          : searchCriterion === "FAMILY_NAME"
                            ? "Misafir soyadı (FAMILY NAME) ara..."
                            : searchCriterion === "ROOM_NO"
                              ? "Oda numarası ara (örn. 4101)..."
                              : "Ad, soyad, PNR, oda no, pasaport/ID veya uyruk ara..."
                    }
                    className={`w-full pl-8 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600 ${
                      isDateCriterion ? "font-mono font-semibold" : ""
                    }`}
                  />
                  {searchValue && (
                    <button
                      type="button"
                      onClick={() => setSearchValue("")}
                      aria-label="Aramayı temizle"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Hızlı Durum Sekmeleri & Filtreyi Temizle */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setStatusScope("ALL")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      statusScope === "ALL"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Tümü ({stayProfileCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusScope("INHOUSE")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      statusScope === "INHOUSE"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Şu An Konaklayan (INHOUSE) ({stayProfileCounts.inhouse})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusScope("CHECKED_OUT")}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      statusScope === "CHECKED_OUT"
                        ? "bg-slate-800 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Geçmiş Konaklamalar (CHECKED OUT) ({stayProfileCounts.checkedOut})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Filtreyi Temizle</span>
                </button>
              </div>
            </div>
          </div>

          {/* 11 Sütunlu Misafir Profilleri Tablosu */}
          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 overflow-hidden shadow-2xs">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">
                Listelenen Misafir Profili:{" "}
                <strong className="font-mono text-slate-900">
                  {filteredAndSortedRows.length}
                </strong>{" "}
                / {allStayGuestRows.length}
              </span>
              <span className="text-[11px] text-slate-500 no-print">
                Detaylı profil ve pasaport/ID konaklama geçmişi için satıra tıklayın
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200">
                    <th className="py-2.5 px-3">{renderSortHeader("status", "Durum")}</th>
                    <th className="py-2.5 px-3">{renderSortHeader("name", "İSİM")}</th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("familyName", "SOY İSİM")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("birthday", "DOĞUM TARİHİ & YAŞ")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("gender", "CİNSİYET")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("nationality", "UYRUK")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("passportOrIdNumber", "PASSPORT / ID NO")}
                      <th className="px-3 py-2.5 text-left font-extrabold text-[10px] uppercase tracking-wide text-slate-600">İLETİŞİM (TEL / E-MAIL)</th>
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("roomNumber", "ODA NO")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("resCode", "REZERVASYON NO")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("checkIn", "GİRİŞ TARİHİ")}
                    </th>
                    <th className="py-2.5 px-3">
                      {renderSortHeader("checkOut", "ÇIKIŞ TARİHİ")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredAndSortedRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-500">
                        Seçilen kriterlere uygun misafir profili bulunamadı.
                      </td>
                    </tr>
                  ) : (
                    filteredAndSortedRows.map((row) => (
                      <tr
                        key={row.rowKey}
                        onClick={() => setDetailRow(row)}
                        className={`cursor-pointer transition-colors ${
                          row.statusBucket === "INHOUSE"
                            ? "hover:bg-emerald-50/50 bg-white"
                            : "hover:bg-slate-50 bg-slate-50/30"
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {renderStatusBadge(row.lifecycle)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          <span>{row.name || "—"}</span>
                          {row.isFallbackPrimaryGuest && (
                            <span
                              title="Henüz GUESTS kimlik formu girilmemiş rezervasyon kaydı"
                              className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold"
                            >
                              Rez. Kaydı
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {row.familyName || "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatBirthdayWithAge(row.birthday)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.gender ? (
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                row.gender === "FEMALE"
                                  ? "bg-pink-50 text-pink-800 border border-pink-200"
                                  : "bg-sky-50 text-sky-800 border border-sky-200"
                              }`}
                            >
                              {row.gender}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                          {row.nationality || "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {row.passportOrIdNumber || "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-extrabold text-sky-900 whitespace-nowrap">
                          {row.roomNumber ? `Oda ${row.roomNumber}` : "—"}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {row.resCode || row.reservationId}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatIsoDateDdMmYyyy(row.checkIn)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatIsoDateDdMmYyyy(row.checkOut)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ================================================================== */
        /* CRM & VIP / BLACKLIST SEKMESİ (Mevcut İşlevsellik Korundu)          */
        /* ================================================================== */
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-bold text-slate-500">
                Kayıtlı &amp; Konaklamış Misafir
              </div>
              <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
                {counts.all}
              </div>
            </div>
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-bold text-slate-500">VIP Misafirler</div>
              <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-0.5">
                {counts.vip}
              </div>
            </div>
            <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
              <div className="text-[11px] font-bold text-slate-500">
                VVIP / Özel Misafirler
              </div>
              <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-0.5">
                {counts.vvip}
              </div>
            </div>
          </div>

          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: "ALL", label: `Tümü (${counts.all})` },
                  { id: "VVIP", label: `VVIP (${counts.vvip})` },
                  { id: "VIP", label: `VIP (${counts.vip})` },
                  { id: "STANDARD", label: `Standart (${counts.standard})` },
                ] as { id: TierFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTierFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    tierFilter === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={archiveFilter}
                onChange={(e) => setArchiveFilter(e.target.value as "ALL" | "COMPLETED" | "CANCELLED" | "NO_SHOW")}
                aria-label="Konaklama / Arşiv Durumu Filtresi"
                className="px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-sky-600"
              >
                <option value="ALL">Tüm Konaklamalar (Tümü)</option>
                <option value="COMPLETED">Tamamlananlar (Geçmiş/Çıkış)</option>
                <option value="CANCELLED">İptal Edilenler</option>
                <option value="NO_SHOW">No-Show (Gelmedi)</option>
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="İsim, Pasaport/TC, Telefon, E-posta, Tercih..."
                className="pl-8 pr-3 py-1.5 w-72 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
              />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                      <th className="py-2.5 px-3">Misafir</th>
                      <th className="py-2.5 px-3">Statü</th>
                      <th className="py-2.5 px-3 text-right">Konaklama</th>
                      <th className="py-2.5 px-3 text-right">Toplam Harcama</th>
                      <th className="py-2.5 px-3 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredGuests.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500">
                          Arama veya filtreye uygun misafir CRM profili bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      filteredGuests.map((guest) => {
                        const isSelected = activeGuest?.normKey === guest.normKey;
                        const tierMeta = TIER_STYLES[guest.vipTier];
                        return (
                          <tr
                            key={guest.normKey}
                            onClick={() => setSelectedKey(guest.normKey)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-sky-50"
                                : `hover:bg-slate-50 ${tierMeta.rowTint}`
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">
                                {guest.firstName} {guest.lastName}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>{guest.phone || "Telefon yok"}</span>
                                {guest.passportOrId && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">{guest.passportOrId}</span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className={`text-[11px] ${tierMeta.textClass}`}>
                                {tierMeta.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {guest.totalStays} kez · {guest.totalNights}G
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                              {guest.lifetimeSpendTl.toLocaleString("tr-TR")} TL
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditForGuest(guest);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Düzenle</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-col gap-4">
              {!activeGuest ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Detayları görüntülemek için soldaki listeden bir misafir seçin.
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {activeGuest.vipTier === "VIP" ||
                          activeGuest.vipTier === "VVIP" ? (
                          <Crown className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                          <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                        <h2 className="text-base font-extrabold text-slate-900">
                          {activeGuest.firstName} {activeGuest.lastName}
                        </h2>
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={TIER_STYLES[activeGuest.vipTier].textClass}>
                          {TIER_STYLES[activeGuest.vipTier].label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{activeGuest.nationality || "Uyruk belirtilmedi"}</span>
                        {activeGuest.latestStayDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Son konaklama: {formatTrDate(activeGuest.latestStayDate)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForGuest(activeGuest)}
                        className="px-2.5 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                      >
                        Profili Düzenle
                      </button>
                      {activeGuest.profile && (
                        <button
                          type="button"
                          onClick={() => void onDeleteProfile(activeGuest.profile!.id)}
                          title="CRM Profilini Sil"
                          className="p-1.5 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">Konaklama</div>
                      <div className="font-mono font-extrabold text-slate-900 text-sm tabular-nums mt-0.5">
                        {activeGuest.totalStays}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">Toplam Gece</div>
                      <div className="font-mono font-extrabold text-slate-900 text-sm tabular-nums mt-0.5">
                        {activeGuest.totalNights}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">Toplam Gelir</div>
                      <div className="font-mono font-extrabold text-emerald-700 text-sm tabular-nums mt-0.5">
                        {activeGuest.lifetimeSpendTl.toLocaleString("tr-TR")} TL
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
                      <div className="text-[11px] text-slate-500">Tahsil Edilen</div>
                      <div className="font-mono font-extrabold text-sky-700 text-sm tabular-nums mt-0.5">
                        {activeGuest.totalPaidTl.toLocaleString("tr-TR")} TL
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 text-xs border-t border-slate-200 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5" /> Telefon
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {activeGuest.phone || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5" /> E-posta
                      </span>
                      <span className="font-semibold text-slate-900">
                        {activeGuest.email || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 inline-flex items-center gap-1.5">
                        <FileBadge2 className="w-3.5 h-3.5" /> Pasaport / TC Kimlik
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {activeGuest.passportOrId || "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 inline-flex items-center gap-1.5">
                        <BedDouble className="w-3.5 h-3.5" /> Oda / Kat Tercihi
                      </span>
                      <span className="font-semibold text-slate-900">
                        {activeGuest.preferredRoom ? `Oda ${activeGuest.preferredRoom}` : "—"}
                        {activeGuest.preferredFloor ? ` · ${activeGuest.preferredFloor}` : ""}
                      </span>
                    </div>
                    {activeGuest.allergiesOrNotes && (
                      <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-slate-700 mt-1">
                        <span className="font-bold text-slate-900 block mb-0.5">
                          Misafir Tercih &amp; Alerji Notu:
                        </span>
                        {activeGuest.allergiesOrNotes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onNewReservationForGuest({
                          firstName: activeGuest.firstName,
                          lastName: activeGuest.lastName,
                          phone: activeGuest.phone,
                          email: activeGuest.email,
                          roomNumber: activeGuest.preferredRoom || undefined,
                          notes: activeGuest.allergiesOrNotes || undefined,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Bu Misafir İçin Yeni Rezervasyon</span>
                    </button>
                  </div>

                  <div className="border-t border-slate-200 pt-3 flex flex-col gap-2">
                    <h3 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <StickyNote className="w-3.5 h-3.5 text-amber-600" />
                      <span>Önceki Ziyaret Notları ({activeGuest.previousNotes.length})</span>
                    </h3>
                    {activeGuest.previousNotes.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Önceki ziyaretlerden kayıtlı özel not bulunmuyor.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                        {activeGuest.previousNotes.map((item) => (
                          <div
                            key={item.resId}
                            className="p-2 rounded bg-amber-50/80 border border-amber-200 text-xs flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-amber-900 font-mono">
                              <span>
                                {item.resCode} · Oda {item.roomNumber || "Atanmadı"}
                              </span>
                              <span>
                                {formatTrDate(item.checkIn)} – {formatTrDate(item.checkOut)}
                              </span>
                            </div>
                            <p className="text-slate-800 font-medium">{item.note}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-200 pt-3 flex flex-col gap-2">
                    <h3 className="text-xs font-extrabold text-slate-800">
                      Konaklama &amp; Rezervasyon Geçmişi ({activeGuest.stays.length})
                    </h3>
                    {activeGuest.stays.length === 0 ? (
                      <p className="text-xs text-slate-500">Henüz rezervasyon kaydı yok.</p>
                    ) : (
                      <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
                        {activeGuest.stays
                          .filter((st) => {
                            if (archiveFilter === "COMPLETED") return isCheckedOutOrPast(st);
                            if (archiveFilter === "CANCELLED") return st.lifecycle === "CANCELLED";
                            if (archiveFilter === "NO_SHOW") return st.lifecycle === "NO_SHOW";
                            return true;
                          })
                          .map((st) => (
                          <div
                            key={st.id}
                            className="w-full text-left p-2.5 rounded border border-slate-200 bg-white hover:bg-sky-50/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                                <span>
                                  {st.resCode} ·{" "}
                                  {st.roomNumber ? `Oda ${st.roomNumber}` : "Atanmadı"} (
                                  {getCategoryName(st.categoryId)})
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                    st.lifecycle === "CANCELLED"
                                      ? "bg-rose-100 text-rose-800"
                                      : st.lifecycle === "NO_SHOW"
                                        ? "bg-amber-100 text-amber-800"
                                        : st.lifecycle === "INHOUSE"
                                          ? "bg-sky-100 text-sky-800"
                                          : "bg-emerald-100 text-emerald-800"
                                  }`}
                                >
                                  {st.lifecycle}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {formatTrDate(st.checkIn)} — {formatTrDate(st.checkOut)} ·{" "}
                                {st.nights}G
                              </div>
                              {st.lifecycle === "CANCELLED" && st.cancellationReason && (
                                <div className="text-[10px] text-rose-700 font-medium mt-0.5">
                                  İptal Nedeni: {st.cancellationReason}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono font-bold text-slate-900 tabular-nums mr-1">
                                {st.totalAmount.toLocaleString("tr-TR")} TL
                              </span>
                              {isCheckedOutOrPast(st) && onOpenPastStayHistory && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPastStayHistory(st)}
                                  title="Konaklama sırasındaki tüm oda işlemlerini görüntüle"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-[10px] cursor-pointer"
                                >
                                  <History className="w-3 h-3 text-sky-300" />
                                  <span>HISTORY</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenReservationCard(st)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[10px] cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Kartı Aç</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================================================================== */}
      {/* MİSAFİR PROFİL KARTI DETAY MODALI (Satır Tıklama)                    */}
      {/* ==================================================================== */}
      {detailRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Misafir Profil Kartı — ${detailRow.name} ${detailRow.familyName}`}
          className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          onClick={() => setDetailRow(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 flex items-center justify-center shrink-0">
                  <FileBadge2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-black tracking-wide truncate">
                    MİSAFİR PROFİL KARTI — {detailRow.name} {detailRow.familyName}
                  </h2>
                  <p className="text-[11px] text-slate-300 truncate">
                    Oda {detailRow.roomNumber || "—"} · PNR: {detailRow.resCode} ·{" "}
                    {detailRow.lifecycle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                aria-label="Kapat"
                className="text-slate-300 hover:text-white hover:bg-white/15 rounded-lg p-1.5 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 flex-1 overflow-y-auto bg-slate-50 flex flex-col gap-4 text-xs">
              {/* Kimlik Bilgileri Kartı */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="font-extrabold text-slate-800 uppercase tracking-wide">
                    KİMLİK &amp; PROFİL BİLGİLERİ
                  </span>
                  {renderStatusBadge(detailRow.lifecycle)}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                      NAME (İSİM)
                    </div>
                    <div className="font-bold text-slate-900 text-sm mt-0.5">
                      {detailRow.name || "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                      FAMILY NAME (SOY İSİM)
                    </div>
                    <div className="font-bold text-slate-900 text-sm mt-0.5">
                      {detailRow.familyName || "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                      BIRTHDAY / YAŞ
                    </div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {detailRow.birthday
                        ? `${formatIsoDateDdMmYyyy(detailRow.birthday)}${
                            calculateGuestAge(detailRow.birthday) !== null
                              ? ` (${calculateGuestAge(detailRow.birthday)} Yaş)`
                              : ""
                          }`
                        : "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                      GENDER (CİNSİYET)
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {detailRow.gender || "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-extrabold text-slate-500 uppercase">
                      NATIONALITY (UYRUK)
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {detailRow.nationality || "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
                    <div className="text-[10px] font-extrabold text-indigo-700 uppercase">
                      PASSPORT / ID NUMBER
                    </div>
                    <div className="font-mono font-extrabold text-indigo-950 text-sm mt-0.5">
                      {detailRow.passportOrIdNumber || "—"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                    <div className="text-[10px] font-extrabold text-emerald-700 uppercase">
                      TELEFON NUMARASI
                    </div>
                    <div className="font-mono font-bold text-emerald-950 text-sm mt-0.5">
                      {detailRow.phone ? (
                        <a href={`tel:${detailRow.phone}`} className="hover:underline">
                          {detailRow.phone}
                        </a>
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200">
                    <div className="text-[10px] font-extrabold text-sky-700 uppercase">
                      E-MAIL ADRESİ
                    </div>
                    <div className="font-mono font-bold text-sky-950 text-sm mt-0.5 break-all">
                      {detailRow.email ? (
                        <a href={`mailto:${detailRow.email}`} className="hover:underline">
                          {detailRow.email}
                        </a>
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Aynı Pasaport/ID Numarasına Sahip Tüm Konaklamalar (Kronolojik) */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-900 uppercase tracking-wide">
                    <History className="w-4 h-4 text-indigo-600" />
                    <span>
                      OTEL KONAKLAMA GEÇMİŞİ ({detailStayHistory.items.length})
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500">
                    {detailStayHistory.mode === "PASSPORT"
                      ? `Pasaport / ID Eşleşmesi: ${detailRow.passportOrIdNumber}`
                      : "Ad & Soyad Eşleşmesi (Pasaport/ID girilmemiş)"}
                  </span>
                </div>

                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                  {detailStayHistory.items.map((stay) => {
                    const matchedRes = reservations.find(
                      (r) => r.id === stay.reservationId
                    );
                    return (
                      <div
                        key={stay.reservationId}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-extrabold text-sky-900">
                              Oda {stay.roomNumber || "—"}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono font-bold text-slate-900">
                              {stay.resCode}
                            </span>
                            {renderStatusBadge(stay.lifecycle)}
                          </div>
                          <div className="text-[11px] font-mono text-slate-600">
                            {formatIsoDateDdMmYyyy(stay.checkIn)} —{" "}
                            {formatIsoDateDdMmYyyy(stay.checkOut)} ({stay.nights}{" "}
                            Gece)
                          </div>
                        </div>

                        {matchedRes && (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailRow(null);
                              onOpenReservationCard(matchedRes);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-sky-50 text-slate-800 font-bold text-[11px] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-sky-600" />
                            <span>Rez. Kartı</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs uppercase tracking-wider cursor-pointer"
              >
                KAPAT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CRM Profil Oluştur / Düzenle Modalı (Mevcut) */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          onClick={() => !isSaving && setEditorOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-xs font-extrabold tracking-wide uppercase">
                {editingProfileId ? "Misafir CRM Profilini Düzenle" : "Yeni Misafir CRM Profili"}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProfile} className="p-4 flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Ad *</label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Soyad *</label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Telefon</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+90 5xx xxx xx xx"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">E-posta</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Pasaport / TC No (KBS)
                  </label>
                  <input
                    type="text"
                    value={passportOrId}
                    onChange={(e) => setPassportOrId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Uyruk</label>
                  <input
                    type="text"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Misafir Statüsü *
                  </label>
                  <select
                    value={vipTier}
                    onChange={(e) => setVipTier(e.target.value as GuestVipTier)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 font-bold bg-white focus:outline-none focus:border-sky-600"
                  >
                    <option value="STANDARD">Standart</option>
                    <option value="VIP">VIP</option>
                    <option value="VVIP">VVIP</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tercih Oda</label>
                  <select
                    value={preferredRoom}
                    onChange={(e) => setPreferredRoom(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  >
                    <option value="">Seçilmedi</option>
                    {rooms.map((rm) => (
                      <option key={rm.roomNumber} value={rm.roomNumber}>
                        Oda {rm.roomNumber} ({rm.floor}. Kat)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Tercih Kat / Cephe
                  </label>
                  <input
                    type="text"
                    value={preferredFloor}
                    onChange={(e) => setPreferredFloor(e.target.value)}
                    placeholder="Örn: Yüksek Kat / Boğaz"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Yastık Tercihi
                  </label>
                  <input
                    type="text"
                    value={pillowPreference}
                    onChange={(e) => setPillowPreference(e.target.value)}
                    placeholder="Örn: Ortopedik / Ekstra"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Özel Tercih, İkram &amp; Alerji Notları
                </label>
                <textarea
                  rows={2}
                  value={allergiesOrNotes}
                  onChange={(e) => setAllergiesOrNotes(e.target.value)}
                  placeholder="Örn: Fıstık alerjisi, odaya çiçek & meyve tabağı..."
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white focus:outline-none focus:border-sky-600"
                />
              </div>

              {formError && (
                <div className="text-rose-600 font-bold text-xs">{formError}</div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded bg-sky-600 hover:bg-sky-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Kaydediliyor..." : "Profili Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
