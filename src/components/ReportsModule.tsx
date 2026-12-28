import React, { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Printer,
  Calendar,
  BedDouble,
  Wrench,
  Clock,
  Sparkles,
  Receipt,
  CreditCard,
  PlusCircle,
  Search,
  PieChart as PieChartIcon,
  ArrowRightLeft,
  Download,
  AlertTriangle,
  Users,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import type {
  HotelRoom,
  Reservation,
  RoomCategory,
  RoomRequests,
  FolioPostEntry,
  RoomChangeLogEntry,
} from "../App";
import {
  SharedHkReportContent,
  buildSharedReportPrintSection,
  downloadCsvFile,
  getSharedReportCsvPayload,
  openPrintableReportWindow,
  useSharedHkReportsData,
  type InhouseRoomQuickFilter,
  type SharedHkReportKey,
} from "./HousekeepingReportsPanel";
import {
  formatStayNightsLabel,
  getAccommodationTypeLabel,
  isAgencyDiscountedAccommodation,
  isComplementaryAccommodation,
  isDayUseAccommodation,
  normalizeAccommodationType,
} from "../types/pms";

interface ReportsModuleProps {
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, RoomRequests>;
  roomChangeLogs?: RoomChangeLogEntry[];
  onUpdateRoomChangeReason?: (logId: string, nextReason: string) => Promise<void> | void;
  onOpenRoomOperationCard?: (roomNumber: string) => void;
  systemToday: string;
  formatTrDate: (iso: string) => string;
}

type ReportDepartmentId = "ALL" | "FRONT_OFFICE" | "FINANCE" | "HOUSEKEEPING" | "TECHNICAL";
type ReportCategoryType =
  | "ARRIVALS"
  | "DEPARTURES"
  | "INHOUSE"
  | "ROOM_CHANGES"
  | "HOUSEKEEPING"
  | "VACANT_ROOMS"
  | "DIRTY_ROOMS"
  | "INHOUSE_ROOMS"
  | "OOO"
  | "BILLING";
type BillingFilterScope = "ALL_ROOMS" | "WITH_ACTIVITY" | "OPEN_BALANCE";
type BillingViewMode = "BY_ROOM" | "LEDGER";
type BillingPieMode = "SPLIT" | "COMBINED";

interface BillingPostItem {
  id: string;
  label: string;
  amount: number;
  at: string;
  by: string;
}

interface BillingPaymentItem {
  id: string;
  kind: "CHECK_IN" | "EXTRA_PAYMENT" | "OTHER_PAYMENT";
  methodLabel: string;
  label: string;
  amount: number;
  at: string;
  by: string;
}

interface BillingRoomRow {
  rowKey: string;
  roomNumber: string | null;
  floor?: number;
  categoryName: string;
  roomPhysicalStatus?: string;
  reservation: Reservation | null;
  accommodationTotal: number;
  posts: BillingPostItem[];
  postsTotal: number;
  payments: BillingPaymentItem[];
  paidTotal: number;
  grandTotal: number;
  balance: number;
  hasActivity: boolean;
}

interface BillingLedgerEntry {
  id: string;
  entryType: "POST" | "PAYMENT";
  roomNumber: string | null;
  categoryName: string;
  guestName: string;
  resCode: string;
  lifecycle: string;
  description: string;
  amount: number;
  at: string;
  by: string;
}

interface ReportDefinition {
  key: ReportCategoryType;
  department: Exclude<ReportDepartmentId, "ALL">;
  departmentLabel: string;
  label: string;
  title: string;
}

const REPORT_DEPARTMENTS: { id: ReportDepartmentId; label: string }[] = [
  { id: "ALL", label: "Tüm Departmanlar" },
  { id: "FRONT_OFFICE", label: "Ön Büro (Front Office)" },
  { id: "FINANCE", label: "Muhasebe / Billing" },
  { id: "HOUSEKEEPING", label: "Kat Hizmetleri (Housekeeping)" },
  { id: "TECHNICAL", label: "Teknik Servis (OOO / Arıza)" },
];

const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    key: "ARRIVALS",
    department: "FRONT_OFFICE",
    departmentLabel: "Ön Büro",
    label: "Arrivals · Giriş",
    title: "Arrivals · Giriş Raporu",
  },
  {
    key: "DEPARTURES",
    department: "FRONT_OFFICE",
    departmentLabel: "Ön Büro",
    label: "Departures · Çıkış",
    title: "Departures · Çıkış Raporu",
  },
  {
    key: "INHOUSE",
    department: "FRONT_OFFICE",
    departmentLabel: "Ön Büro",
    label: "In House · Otelde",
    title: "In House · Otelde Olanlar",
  },
  {
    key: "ROOM_CHANGES",
    department: "FRONT_OFFICE",
    departmentLabel: "Ön Büro",
    label: "Room Changes · Oda Değişiklikleri",
    title: "Room Changes · Oda Değişikliği Raporu",
  },
  {
    key: "BILLING",
    department: "FINANCE",
    departmentLabel: "Muhasebe / Billing",
    label: "Billing · Ödeme & Post",
    title: "Billing · Tüm Odalar Ödeme & Harcama (Post) Raporu",
  },
  {
    key: "HOUSEKEEPING",
    department: "HOUSEKEEPING",
    departmentLabel: "Kat Hizmetleri",
    label: "Housekeeping · Oda Durumu",
    title: "Housekeeping · Oda Durumu",
  },
  {
    key: "VACANT_ROOMS",
    department: "HOUSEKEEPING",
    departmentLabel: "Kat Hizmetleri",
    label: "Boş Oda Listesi",
    title: "Boş Oda Listesi",
  },
  {
    key: "DIRTY_ROOMS",
    department: "HOUSEKEEPING",
    departmentLabel: "Kat Hizmetleri",
    label: "Kirli Oda Listesi",
    title: "Kirli Oda Listesi",
  },
  {
    key: "INHOUSE_ROOMS",
    department: "HOUSEKEEPING",
    departmentLabel: "Kat Hizmetleri",
    label: "Aktif Konaklayan Odalar (In-House)",
    title: "Aktif Konaklayan Odalar (In-House)",
  },
  {
    key: "OOO",
    department: "TECHNICAL",
    departmentLabel: "Teknik Servis",
    label: "Out of Order / Arızalı",
    title: "Out of Order · Arızalı / Satışa Kapalı Odalar",
  },
];

const CURRENCY_LABELS: Record<string, string> = {
  USD: "USD$",
  EUR: "Euro€",
  TRY: "TL",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoneyTL(amount: number): string {
  return `${amount.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;
}

function getMonthBounds(isoDate: string): { start: string; end: string } {
  const [y, m] = isoDate.split("-").map(Number);
  const year = y || 2026;
  const month = m || 1;
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

function extractIsoDate(text: string | undefined): string | null {
  if (!text) return null;
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  const trMatch = text.match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
  if (trMatch) return `${trMatch[3]}-${trMatch[2]}-${trMatch[1]}`;
  return null;
}

interface PieSliceDatum {
  name: string;
  value: number;
  color: string;
  count?: number;
}

const PAYMENT_METHOD_COLORS: Record<string, string> = {
  "Check-In Ödemesi (USD$)": "#10b981",
  "Check-In Ödemesi (Euro€)": "#6366f1",
  "Check-In Ödemesi (TL)": "#0ea5e9",
  "Folyo Ek Ödeme (Euro€)": "#8b5cf6",
  "Folyo Ek Ödeme (USD$)": "#14b8a6",
  "Folyo Ek Ödeme (TL)": "#3b82f6",
  "Ön Ödeme / Çıkış Tahsilatı": "#f59e0b",
  "Ön Ödeme / Nakit Tahsilat": "#ec4899",
};

export default function ReportsModule({
  rooms,
  reservations,
  categories,
  roomRequests,
  roomChangeLogs = [],
  onUpdateRoomChangeReason,
  onOpenRoomOperationCard,
  systemToday,
  formatTrDate,
}: ReportsModuleProps) {
  const monthBounds = useMemo(() => getMonthBounds(systemToday), [systemToday]);

  const [selectedDate, setSelectedDate] = useState<string>(systemToday);
  const [selectedDepartment, setSelectedDepartment] = useState<ReportDepartmentId>("ALL");
  const [activeReportTab, setActiveReportTab] = useState<ReportCategoryType>("ARRIVALS");
  const [billingScope, setBillingScope] = useState<BillingFilterScope>("ALL_ROOMS");
  const [billingViewMode, setBillingViewMode] = useState<BillingViewMode>("BY_ROOM");
  const [billingPieMode, setBillingPieMode] = useState<BillingPieMode>("SPLIT");
  const [billingStartDate, setBillingStartDate] = useState<string>(monthBounds.start);
  const [billingEndDate, setBillingEndDate] = useState<string>(monthBounds.end);
  const [billingDateRangeActive, setBillingDateRangeActive] = useState<boolean>(true);
  const [billingSearch, setBillingSearch] = useState<string>("");
  const [roomChangeSearch, setRoomChangeSearch] = useState<string>("");
  const [inhouseHkFilter, setInhouseHkFilter] = useState<InhouseRoomQuickFilter>("ALL");

  useEffect(() => {
    setSelectedDate(systemToday);
  }, [systemToday]);

  const sharedHkData = useSharedHkReportsData({
    rooms,
    reservations,
    categories,
    roomRequests,
    roomChangeLogs,
    systemToday,
    selectedDate,
    formatTrDate,
    roomChangeSearch,
  });

  const {
    getCategoryName,
    activeReservations,
    vacantRoomsData,
    dirtyRoomsData,
    inhouseRoomsData,
    oooData,
    roomChangesFilteredData,
  } = sharedHkData;

  // 1. arrivals (Giriş Raporu)
  const arrivalsData = useMemo(() => {
    return activeReservations.filter(
      (r) => r.checkIn === selectedDate && r.lifecycle !== "CANCELLED" && r.lifecycle !== "CHECKED_OUT"
    );
  }, [activeReservations, selectedDate]);

  // 2. departures (Çıkış Raporu — PAST statüsüne geçenler End of Day sonrası gösterilmez)
  const departuresData = useMemo(() => {
    return activeReservations.filter(
      (r) => r.checkOut === selectedDate && r.lifecycle !== "CANCELLED"
    );
  }, [activeReservations, selectedDate]);

  // 3. inhouse (Otelde Olanlar - yalnızca Check-In alınmış INHOUSE misafirler)
  const inhouseData = useMemo(() => {
    return activeReservations.filter((r) => {
      if (r.lifecycle !== "INHOUSE") return false;
      if (!r.roomNumber) return false;
      return true;
    });
  }, [activeReservations]);

  // 6. Billing (Tüm Odalara Ait Ödeme & Harcama / Post Raporu)
  const billingAllRows = useMemo<BillingRoomRow[]>(() => {
    const buildFinancialBreakdown = (r: Reservation) => {
      const charges: FolioPostEntry[] = (Array.isArray(r.extraCharges) ? r.extraCharges : []).filter(
        (c) => !c.voided
      );
      const postEntries = charges.filter((c) => !c.isPayment && Number(c.amount) > 0);
      const extraPayEntries = charges.filter((c) => c.isPayment || Number(c.amount) < 0);

      const posts: BillingPostItem[] = postEntries.map((c) => ({
        id: c.id,
        label: c.serviceNote || "EKSTRA HARCAMA (POST)",
        amount: Number(c.amount) || 0,
        at: c.postedAt || "—",
        by: c.postedBy || "—",
      }));
      const postsTotal = Number(posts.reduce((sum, p) => sum + p.amount, 0).toFixed(2));

      const payments: BillingPaymentItem[] = [];
      let accountedPaidTl = 0;

      if (r.checkInPayment && Number(r.checkInPayment.tlAmount) > 0) {
        const curLabel = CURRENCY_LABELS[r.checkInPayment.currency] || r.checkInPayment.currency;
        const origStr = `${Number(r.checkInPayment.amount).toLocaleString("tr-TR", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ${curLabel}`;
        const rateSuffix =
          r.checkInPayment.currency !== "TRY"
            ? ` (Kur: ${Number(r.checkInPayment.lockedRate).toFixed(4)})`
            : "";
        payments.push({
          id: `CHK-${r.id}`,
          kind: "CHECK_IN",
          methodLabel: `Check-In Ödemesi (${curLabel})`,
          label: `Check-In Ödemesi: ${origStr}${rateSuffix}`,
          amount: Number(r.checkInPayment.tlAmount) || 0,
          at: r.checkInPayment.savedAt || formatTrDate(r.checkInPayment.lockedDate || r.checkIn),
          by: r.checkInPayment.savedBy || "Resepsiyon",
        });
        accountedPaidTl += Number(r.checkInPayment.tlAmount) || 0;
      }

      extraPayEntries.forEach((c) => {
        const tlVal = Math.abs(Number(c.amount) || 0);
        if (tlVal > 0) {
          const noteUpper = (c.serviceNote || "").toUpperCase();
          const detectedMethod = noteUpper.includes("€") || noteUpper.includes("EUR")
            ? "Folyo Ek Ödeme (Euro€)"
            : noteUpper.includes("$") || noteUpper.includes("USD")
              ? "Folyo Ek Ödeme (USD$)"
              : "Folyo Ek Ödeme (TL)";
          payments.push({
            id: c.id,
            kind: "EXTRA_PAYMENT",
            methodLabel: detectedMethod,
            label: c.serviceNote || "EK ÖDEME",
            amount: tlVal,
            at: c.postedAt || "—",
            by: c.postedBy || "Resepsiyon",
          });
          accountedPaidTl += tlVal;
        }
      });

      const recordedPaid = Number(r.paidAmount) || 0;
      const otherPaidTl = Math.max(0, Number((recordedPaid - accountedPaidTl).toFixed(2)));
      if (otherPaidTl > 0) {
        const otherMethod =
          r.lifecycle === "CHECKED_OUT"
            ? "Ön Ödeme / Çıkış Tahsilatı"
            : "Ön Ödeme / Nakit Tahsilat";
        payments.push({
          id: `OTHER-PAY-${r.id}`,
          kind: "OTHER_PAYMENT",
          methodLabel: otherMethod,
          label: otherMethod,
          amount: otherPaidTl,
          at: r.checkedOutAt
            ? `${formatTrDate(r.checkOut)} ${r.checkedOutAt}`
            : r.checkedInAt
              ? `${formatTrDate(r.checkIn)} ${r.checkedInAt}`
              : formatTrDate(r.checkIn),
          by: "Ön Büro",
        });
      }

      const grandTotal = Number(r.totalAmount) || 0;
      const accommodationTotal = Math.max(0, Number((grandTotal - postsTotal).toFixed(2)));
      const paidTotal = Number(Math.max(recordedPaid, accountedPaidTl).toFixed(2));
      const balance = Math.max(0, Number((grandTotal - paidTotal).toFixed(2)));

      return {
        accommodationTotal,
        posts,
        postsTotal,
        payments,
        paidTotal,
        grandTotal,
        balance,
        hasActivity:
          grandTotal > 0 || paidTotal > 0 || posts.length > 0 || payments.length > 0,
      };
    };

    const sortedRooms = [...rooms].sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber, "tr", { numeric: true })
    );

    const lifecycleOrder: Record<string, number> = {
      INHOUSE: 0,
      CHECKED_OUT: 1,
      PAST: 2,
      CANCELLED: 3,
    };

    const rows: BillingRoomRow[] = [];

    sortedRooms.forEach((room) => {
      const catName = getCategoryName(room.categoryId);
      const roomReservations = activeReservations
        .filter((r) => {
          if (r.roomNumber !== room.roomNumber) return false;
          const hasFin =
            (Number(r.paidAmount) || 0) > 0 ||
            (Number(r.totalAmount) || 0) > 0 ||
            (r.extraCharges?.length || 0) > 0 ||
            Boolean(r.checkInPayment);
          if (r.lifecycle === "CANCELLED" && !hasFin) return false;
          return r.lifecycle === "INHOUSE" || hasFin;
        })
        .sort((a, b) => {
          const ordDiff = (lifecycleOrder[a.lifecycle] ?? 9) - (lifecycleOrder[b.lifecycle] ?? 9);
          if (ordDiff !== 0) return ordDiff;
          return b.checkIn.localeCompare(a.checkIn);
        });

      if (roomReservations.length === 0) {
        rows.push({
          rowKey: `ROOM-${room.roomNumber}`,
          roomNumber: room.roomNumber,
          floor: room.floor,
          categoryName: catName,
          roomPhysicalStatus: room.physicalStatus,
          reservation: null,
          accommodationTotal: 0,
          posts: [],
          postsTotal: 0,
          payments: [],
          paidTotal: 0,
          grandTotal: 0,
          balance: 0,
          hasActivity: false,
        });
      } else {
        roomReservations.forEach((res) => {
          const fin = buildFinancialBreakdown(res);
          rows.push({
            rowKey: `ROOM-${room.roomNumber}-RES-${res.id}`,
            roomNumber: room.roomNumber,
            floor: room.floor,
            categoryName: catName,
            roomPhysicalStatus: room.physicalStatus,
            reservation: res,
            ...fin,
          });
        });
      }
    });

    // Oda atanmamış ancak ödeme / post hareketi bulunan rezervasyonlar (PAST hariç)
    activeReservations
      .filter((r) => !r.roomNumber)
      .forEach((res) => {
        const fin = buildFinancialBreakdown(res);
        if (fin.hasActivity && res.lifecycle !== "CANCELLED") {
          rows.push({
            rowKey: `UNASSIGNED-RES-${res.id}`,
            roomNumber: null,
            categoryName: getCategoryName(res.categoryId),
            reservation: res,
            ...fin,
          });
        } else if (res.lifecycle === "CANCELLED" && (fin.paidTotal > 0 || fin.postsTotal > 0)) {
          rows.push({
            rowKey: `UNASSIGNED-CXL-${res.id}`,
            roomNumber: null,
            categoryName: getCategoryName(res.categoryId),
            reservation: res,
            ...fin,
          });
        }
      });

    return rows;
  }, [rooms, activeReservations, categories]);

  const rangeStart = billingStartDate <= billingEndDate ? billingStartDate : billingEndDate;
  const rangeEnd = billingStartDate <= billingEndDate ? billingEndDate : billingStartDate;

  const isInBillingRange = (dateText: string | undefined): boolean => {
    const iso = extractIsoDate(dateText);
    if (!iso) return false;
    return iso >= rangeStart && iso <= rangeEnd;
  };

  const billingFilteredRows = useMemo(() => {
    const q = billingSearch.trim().toLocaleLowerCase("tr-TR");
    return billingAllRows.filter((row) => {
      if (billingScope === "WITH_ACTIVITY" && !row.hasActivity) return false;
      if (billingScope === "OPEN_BALANCE" && row.balance <= 0) return false;

      if (billingDateRangeActive) {
        const res = row.reservation;
        if (res) {
          const stayOverlaps = res.checkIn <= rangeEnd && res.checkOut >= rangeStart;
          const postInRange = row.posts.some((p) => isInBillingRange(p.at));
          const payInRange = row.payments.some((p) => isInBillingRange(p.at));
          if (!stayOverlaps && !postInRange && !payInRange) return false;
        } else if (billingScope !== "ALL_ROOMS" || q.length > 0) {
          return false;
        }
      }

      if (!q) return true;
      const guestStr = row.reservation
        ? `${row.reservation.firstName} ${row.reservation.lastName} ${row.reservation.resCode}`.toLocaleLowerCase("tr-TR")
        : "";
      const roomStr = (row.roomNumber || "atanmamış").toLocaleLowerCase("tr-TR");
      const catStr = row.categoryName.toLocaleLowerCase("tr-TR");
      const postStr = row.posts.map((p) => p.label).join(" ").toLocaleLowerCase("tr-TR");
      const payStr = row.payments.map((p) => p.label).join(" ").toLocaleLowerCase("tr-TR");
      return (
        roomStr.includes(q) ||
        guestStr.includes(q) ||
        catStr.includes(q) ||
        postStr.includes(q) ||
        payStr.includes(q)
      );
    });
  }, [billingAllRows, billingScope, billingSearch, billingDateRangeActive, rangeStart, rangeEnd]);

  const billingLedgerEntries = useMemo<BillingLedgerEntry[]>(() => {
    const list: BillingLedgerEntry[] = [];
    billingFilteredRows.forEach((row) => {
      if (!row.reservation) return;
      const guestName = `${row.reservation.firstName} ${row.reservation.lastName}`;
      row.posts.forEach((p) => {
        list.push({
          id: `${row.rowKey}-POST-${p.id}`,
          entryType: "POST",
          roomNumber: row.roomNumber,
          categoryName: row.categoryName,
          guestName,
          resCode: row.reservation!.resCode,
          lifecycle: row.reservation!.lifecycle,
          description: p.label,
          amount: p.amount,
          at: p.at,
          by: p.by,
        });
      });
      row.payments.forEach((pay) => {
        list.push({
          id: `${row.rowKey}-PAY-${pay.id}`,
          entryType: "PAYMENT",
          roomNumber: row.roomNumber,
          categoryName: row.categoryName,
          guestName,
          resCode: row.reservation!.resCode,
          lifecycle: row.reservation!.lifecycle,
          description: pay.label,
          amount: pay.amount,
          at: pay.at,
          by: pay.by,
        });
      });
    });
    return list;
  }, [billingFilteredRows]);

  const billingTotals = useMemo(() => {
    return billingFilteredRows.reduce(
      (acc, row) => {
        acc.accommodation += row.accommodationTotal;
        acc.posts += row.postsTotal;
        acc.postCount += row.posts.length;
        acc.paid += row.paidTotal;
        acc.paymentCount += row.payments.length;
        acc.grandTotal += row.grandTotal;
        acc.balance += row.balance;
        if (row.hasActivity) acc.activeRooms += 1;
        return acc;
      },
      {
        accommodation: 0,
        posts: 0,
        postCount: 0,
        paid: 0,
        paymentCount: 0,
        grandTotal: 0,
        balance: 0,
        activeRooms: 0,
      }
    );
  }, [billingFilteredRows]);

  const billingChartStats = useMemo(() => {
    const revenueTypeSlices: PieSliceDatum[] = [];
    if (billingTotals.accommodation > 0) {
      revenueTypeSlices.push({
        name: "Konaklama Geliri",
        value: Number(billingTotals.accommodation.toFixed(2)),
        color: "#0284c7",
      });
    }
    if (billingTotals.posts > 0) {
      revenueTypeSlices.push({
        name: "Ekstra Harcamalar (POST)",
        value: Number(billingTotals.posts.toFixed(2)),
        color: "#d97706",
      });
    }

    const paymentMethodBuckets = new Map<string, { amount: number; count: number }>();
    billingFilteredRows.forEach((row) => {
      row.payments.forEach((pay) => {
        const prev = paymentMethodBuckets.get(pay.methodLabel) || { amount: 0, count: 0 };
        paymentMethodBuckets.set(pay.methodLabel, {
          amount: Number((prev.amount + pay.amount).toFixed(2)),
          count: prev.count + 1,
        });
      });
    });

    const fallbackColors = ["#0ea5e9", "#10b981", "#6366f1", "#f59e0b", "#8b5cf6", "#ec4899"];
    const paymentMethodSlices: PieSliceDatum[] = Array.from(paymentMethodBuckets.entries())
      .filter(([, stats]) => stats.amount > 0)
      .sort((a, b) => b[1].amount - a[1].amount)
      .map(([name, stats], idx) => ({
        name,
        value: stats.amount,
        count: stats.count,
        color: PAYMENT_METHOD_COLORS[name] || fallbackColors[idx % fallbackColors.length],
      }));

    const combinedSlices: PieSliceDatum[] = [
      ...revenueTypeSlices,
      ...paymentMethodSlices,
    ];

    return {
      revenueTypeSlices,
      revenueTotal: revenueTypeSlices.reduce((s, d) => s + d.value, 0),
      paymentMethodSlices,
      paymentTotal: paymentMethodSlices.reduce((s, d) => s + d.value, 0),
      combinedSlices,
      combinedTotal: combinedSlices.reduce((s, d) => s + d.value, 0),
    };
  }, [billingTotals, billingFilteredRows]);

  // Rapor Başlıkları
  const reportTitles: Record<ReportCategoryType, string> = {
    ARRIVALS: "Arrivals · Giriş Raporu",
    DEPARTURES: "Departures · Çıkış Raporu",
    INHOUSE: "In House · Otelde Olanlar",
    ROOM_CHANGES: "Room Changes · Oda Değişikliği Raporu",
    BILLING: "Billing · Tüm Odalar Ödeme & Harcama (Post) Raporu",
    HOUSEKEEPING: "Housekeeping · Oda Durumu",
    VACANT_ROOMS: "Boş Oda Listesi",
    DIRTY_ROOMS: "Kirli Oda Listesi",
    INHOUSE_ROOMS: "Aktif Konaklayan Odalar (In-House)",
    OOO: "Out of Order · Arızalı / Satışa Kapalı Odalar",
  };

  // YAZDIR HTML Üreteci
  const handleOpenPrintWindow = () => {
    const title = reportTitles[activeReportTab];
    let rowsHtml = "";
    let customTheadHtml = `
      <tr>
        <th>#</th>
        <th>Oda</th>
        <th>Misafir / Detay</th>
        <th>Durum / Tip</th>
        <th>Ödeme / Tutar / Teknik</th>
        <th>Notlar</th>
      </tr>
    `;
    let summaryHtml = "";

    if (activeReportTab === "ARRIVALS") {
      rowsHtml = arrivalsData.length === 0
        ? `<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">Seçilen tarihte giriş yapan misafir bulunmuyor.</td></tr>`
        : arrivalsData.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>Oda ${r.roomNumber || "Atanmadı"}</strong><br/><span style="font-size:11px; color:#64748b;">${getCategoryName(r.categoryId)}</span></td>
            <td>${r.firstName} ${r.lastName}</td>
            <td>${getAccommodationTypeLabel(r.accommodationType)}</td>
            <td>${r.totalAmount.toLocaleString("tr-TR")} TL (${formatStayNightsLabel(r.nights, r.accommodationType)})</td>
            <td>${r.notes || "Transfer talebi yok"}</td>
          </tr>
        `).join("");
    } else if (activeReportTab === "DEPARTURES") {
      rowsHtml = departuresData.length === 0
        ? `<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">Seçilen tarihte çıkış yapan misafir bulunmuyor.</td></tr>`
        : departuresData.map((r, i) => {
            const balance = Math.max(0, r.totalAmount - r.paidAmount);
            return `
              <tr>
                <td>${i + 1}</td>
                <td><strong>Oda ${r.roomNumber || "Atanmadı"}</strong><br/><span style="font-size:11px; color:#64748b;">${getCategoryName(r.categoryId)}</span></td>
                <td>${r.firstName} ${r.lastName}</td>
                <td>${balance.toLocaleString("tr-TR")} TL</td>
                <td>Normal (12:00)</td>
                <td>${r.notes || "—"}</td>
              </tr>
            `;
          }).join("");
    } else if (activeReportTab === "INHOUSE") {
      rowsHtml = inhouseData.length === 0
        ? `<tr><td colspan="6" style="text-align:center; padding:20px; color:#64748b;">Bu tarihte otelde konaklayan misafir bulunmuyor.</td></tr>`
        : inhouseData.map((r, i) => {
            const balance = Math.max(0, r.totalAmount - r.paidAmount);
            return `
              <tr>
                <td>${i + 1}</td>
                <td><strong>Oda ${r.roomNumber || "Atanmadı"}</strong><br/><span style="font-size:11px; color:#64748b;">${getCategoryName(r.categoryId)}</span></td>
                <td>${r.firstName} ${r.lastName}</td>
                <td>${r.checkIn} → ${r.checkOut}</td>
                <td>${balance.toLocaleString("tr-TR")} TL</td>
                <td>${r.notes || "—"}</td>
              </tr>
            `;
          }).join("");
    } else if (
      activeReportTab === "HOUSEKEEPING" ||
      activeReportTab === "VACANT_ROOMS" ||
      activeReportTab === "DIRTY_ROOMS" ||
      activeReportTab === "INHOUSE_ROOMS" ||
      activeReportTab === "OOO" ||
      activeReportTab === "ROOM_CHANGES"
    ) {
      const sharedSection = buildSharedReportPrintSection({
        reportKey: activeReportTab as SharedHkReportKey,
        data: sharedHkData,
        selectedDate,
        systemToday,
        formatTrDate,
        inhouseFilter: inhouseHkFilter,
      });
      summaryHtml = sharedSection.summaryHtml;
      customTheadHtml = sharedSection.customTheadHtml;
      rowsHtml = sharedSection.rowsHtml;
    } else if (activeReportTab === "BILLING") {
      const rangeBadge = billingDateRangeActive
        ? `${formatTrDate(rangeStart)} – ${formatTrDate(rangeEnd)}`
        : "Tüm Tarihler";
      const paymentMethodsHtml = billingChartStats.paymentMethodSlices
        .map(
          (m) =>
            `<span style="display:inline-block; margin-right:12px;">• <strong>${escapeHtml(m.name)}:</strong> ${formatMoneyTL(m.value)}</span>`
        )
        .join("");
      summaryHtml = `
        <div style="font-size:12px; margin-bottom:10px; padding:8px 12px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:6px;">
          <strong>Tarih Aralığı:</strong> ${escapeHtml(rangeBadge)}
          ${paymentMethodsHtml ? `<div style="margin-top:4px; font-size:11px; color:#334155;"><strong>Ödeme Yöntemleri:</strong> ${paymentMethodsHtml}</div>` : ""}
        </div>
        <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px;">
          <div style="border:1px solid #cbd5e1; background:#f8fafc; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#64748b; font-weight:bold; text-transform:uppercase;">Toplam Konaklama</div>
            <div style="font-size:15px; font-weight:bold; color:#0f172a; margin-top:4px;">${formatMoneyTL(billingTotals.accommodation)}</div>
          </div>
          <div style="border:1px solid #cbd5e1; background:#fffbeb; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#b45309; font-weight:bold; text-transform:uppercase;">Toplam Harcama (Post · ${billingTotals.postCount} kalem)</div>
            <div style="font-size:15px; font-weight:bold; color:#b45309; margin-top:4px;">+${formatMoneyTL(billingTotals.posts)}</div>
          </div>
          <div style="border:1px solid #cbd5e1; background:#ecfdf5; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#047857; font-weight:bold; text-transform:uppercase;">Toplam Ödeme / Tahsilat (${billingTotals.paymentCount} kalem)</div>
            <div style="font-size:15px; font-weight:bold; color:#047857; margin-top:4px;">${formatMoneyTL(billingTotals.paid)}</div>
          </div>
          <div style="border:1px solid #cbd5e1; background:#fff1f2; padding:10px; border-radius:6px;">
            <div style="font-size:10px; color:#be123c; font-weight:bold; text-transform:uppercase;">Toplam Kalan Bakiye</div>
            <div style="font-size:15px; font-weight:bold; color:#be123c; margin-top:4px;">${formatMoneyTL(billingTotals.balance)}</div>
          </div>
        </div>
      `;

      if (billingViewMode === "LEDGER") {
        customTheadHtml = `
          <tr>
            <th>#</th>
            <th>Oda</th>
            <th>Misafir / PNR</th>
            <th>Tür</th>
            <th>Açıklama</th>
            <th>Tarih / İşleyen</th>
            <th style="text-align:right;">Tutar</th>
          </tr>
        `;
        rowsHtml = billingLedgerEntries.length === 0
          ? `<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Kayıtlı ödeme veya harcama (post) hareketi bulunmuyor.</td></tr>`
          : billingLedgerEntries.map((item, i) => `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${item.roomNumber ? `Oda ${escapeHtml(item.roomNumber)}` : "Atanmadı"}</strong><br/><span style="font-size:10px; color:#64748b;">${escapeHtml(item.categoryName)}</span></td>
              <td><strong>${escapeHtml(item.guestName)}</strong><br/><span style="font-size:10px; color:#64748b;">${escapeHtml(item.resCode)} (${escapeHtml(item.lifecycle)})</span></td>
              <td><span style="font-weight:bold; color:${item.entryType === "POST" ? "#b45309" : "#047857"};">${item.entryType === "POST" ? "HARCAMA (POST)" : "ÖDEME"}</span></td>
              <td>${escapeHtml(item.description)}</td>
              <td>${escapeHtml(item.at)}<br/><span style="font-size:10px; color:#64748b;">${escapeHtml(item.by)}</span></td>
              <td style="text-align:right; font-weight:bold; color:${item.entryType === "POST" ? "#b45309" : "#047857"};">${item.entryType === "POST" ? "+" : "-"}${formatMoneyTL(item.amount)}</td>
            </tr>
          `).join("");
      } else {
        customTheadHtml = `
          <tr>
            <th>#</th>
            <th>Oda</th>
            <th>Misafir / PNR / Durum</th>
            <th style="text-align:right;">Konaklama</th>
            <th>Harcamalar (POST)</th>
            <th>Ödemeler (Tahsilat)</th>
            <th style="text-align:right;">Toplam / Bakiye</th>
          </tr>
        `;
        rowsHtml = billingFilteredRows.length === 0
          ? `<tr><td colspan="7" style="text-align:center; padding:20px; color:#64748b;">Seçili filtreye uygun oda kaydı bulunmuyor.</td></tr>`
          : billingFilteredRows.map((row, i) => {
              const postsDetail = row.posts.length === 0
                ? `<span style="color:#94a3b8;">—</span>`
                : `<div style="font-weight:bold; color:#b45309; margin-bottom:4px;">Toplam: +${formatMoneyTL(row.postsTotal)}</div>` +
                  row.posts.map((p) => `<div style="font-size:11px; margin-bottom:2px;">• ${escapeHtml(p.label)}: <strong>+${formatMoneyTL(p.amount)}</strong> <span style="color:#64748b;">(${escapeHtml(p.at)} · ${escapeHtml(p.by)})</span></div>`).join("");

              const paymentsDetail = row.payments.length === 0
                ? `<span style="color:#94a3b8;">—</span>`
                : `<div style="font-weight:bold; color:#047857; margin-bottom:4px;">Toplam: ${formatMoneyTL(row.paidTotal)}</div>` +
                  row.payments.map((p) => `<div style="font-size:11px; margin-bottom:2px;">• ${escapeHtml(p.label)}: <strong>${formatMoneyTL(p.amount)}</strong> <span style="color:#64748b;">(${escapeHtml(p.at)} · ${escapeHtml(p.by)})</span></div>`).join("");

              const guestCol = row.reservation
                ? `<strong>${escapeHtml(row.reservation.firstName)} ${escapeHtml(row.reservation.lastName)}</strong><br/><span style="font-size:11px; color:#475569;">${escapeHtml(row.reservation.resCode)} · ${escapeHtml(row.reservation.lifecycle)}</span><br/><span style="font-size:10px; color:#64748b;">${row.reservation.checkIn} → ${row.reservation.checkOut}</span>`
                : `<span style="color:#94a3b8; font-style:italic;">Boş / Finansal Hareket Yok</span>`;

              return `
                <tr>
                  <td>${i + 1}</td>
                  <td><strong>${row.roomNumber ? `Oda ${escapeHtml(row.roomNumber)}` : "Atanmadı"}</strong><br/><span style="font-size:10px; color:#64748b;">${escapeHtml(row.categoryName)}</span></td>
                  <td>${guestCol}</td>
                  <td style="text-align:right; font-weight:bold;">${formatMoneyTL(row.accommodationTotal)}</td>
                  <td>${postsDetail}</td>
                  <td>${paymentsDetail}</td>
                  <td style="text-align:right;">
                    <div style="font-weight:bold;">Top: ${formatMoneyTL(row.grandTotal)}</div>
                    <div style="font-weight:bold; color:${row.balance > 0 ? "#be123c" : "#047857"}; margin-top:3px;">Bak: ${formatMoneyTL(row.balance)}</div>
                  </td>
                </tr>
              `;
            }).join("");
      }
    }

    openPrintableReportWindow({
      title,
      selectedDate,
      formatTrDate,
      summaryHtml,
      customTheadHtml,
      rowsHtml,
    });
  };

  const handleExportCsv = () => {
    if (
      activeReportTab === "HOUSEKEEPING" ||
      activeReportTab === "VACANT_ROOMS" ||
      activeReportTab === "DIRTY_ROOMS" ||
      activeReportTab === "INHOUSE_ROOMS" ||
      activeReportTab === "OOO" ||
      activeReportTab === "ROOM_CHANGES"
    ) {
      const payload = getSharedReportCsvPayload({
        reportKey: activeReportTab as SharedHkReportKey,
        data: sharedHkData,
        formatTrDate,
        inhouseFilter: inhouseHkFilter,
      });
      downloadCsvFile(
        `decamondo-pms-${payload.fileSlug}-${selectedDate}.csv`,
        payload.headers,
        payload.rows
      );
      return;
    }

    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let fileSlug = activeReportTab.toLowerCase();

    if (activeReportTab === "ARRIVALS") {
      headers = ["Oda No", "Kategori", "Misafir Adı Soyadı", "Konaklama Tipi", "Gecelik / Toplam Tutar (TL)", "Süre", "Notlar"];
      rows = arrivalsData.map((r) => [
        r.roomNumber || "Atanmadı",
        getCategoryName(r.categoryId),
        `${r.firstName} ${r.lastName}`.trim(),
        getAccommodationTypeLabel(r.accommodationType),
        r.totalAmount,
        formatStayNightsLabel(r.nights, r.accommodationType),
        r.notes || "—",
      ]);
    } else if (activeReportTab === "DEPARTURES") {
      headers = ["Oda No", "Kategori", "Misafir Adı Soyadı", "Kalan Bakiye (TL)", "Konaklama Durumu", "Notlar"];
      rows = departuresData.map((r) => [
        r.roomNumber || "Atanmadı",
        getCategoryName(r.categoryId),
        `${r.firstName} ${r.lastName}`.trim(),
        Math.max(0, r.totalAmount - r.paidAmount),
        r.lifecycle === "CHECKED_OUT" ? "CHECKED OUT" : "DUE OUT",
        r.notes || "—",
      ]);
    } else if (activeReportTab === "INHOUSE") {
      headers = ["Oda No", "Kategori", "Misafir Adı Soyadı", "Giriş", "Çıkış", "Kalan Bakiye (TL)", "Notlar"];
      rows = inhouseData.map((r) => [
        r.roomNumber || "Atanmadı",
        getCategoryName(r.categoryId),
        `${r.firstName} ${r.lastName}`.trim(),
        r.checkIn,
        r.checkOut,
        Math.max(0, r.totalAmount - r.paidAmount),
        r.notes || "—",
      ]);
    } else if (activeReportTab === "BILLING") {
      if (billingViewMode === "LEDGER") {
        headers = ["Oda No", "Kategori", "Misafir", "PNR", "Tür", "Açıklama", "Tarih", "İşleyen", "Tutar (TL)"];
        rows = billingLedgerEntries.map((item) => [
          item.roomNumber || "Atanmadı",
          item.categoryName,
          item.guestName,
          item.resCode,
          item.entryType === "POST" ? "HARCAMA (POST)" : "ÖDEME",
          item.description,
          item.at,
          item.by,
          item.entryType === "POST" ? item.amount : -item.amount,
        ]);
      } else {
        headers = ["Oda No", "Kategori", "Misafir", "PNR", "Konaklama (TL)", "Post Toplamı (TL)", "Ödenen (TL)", "Genel Toplam (TL)", "Bakiye (TL)"];
        rows = billingFilteredRows.map((row) => [
          row.roomNumber || "Atanmadı",
          row.categoryName,
          row.reservation ? `${row.reservation.firstName} ${row.reservation.lastName}` : "Boş",
          row.reservation?.resCode || "—",
          row.accommodationTotal,
          row.postsTotal,
          row.paidTotal,
          row.grandTotal,
          row.balance,
        ]);
      }
    }

    downloadCsvFile(`decamondo-pms-${fileSlug}-${selectedDate}.csv`, headers, rows);
  };

  const tabMetaMap: Record<
    ReportCategoryType,
    { count: number; icon: React.ReactNode }
  > = {
    ARRIVALS: { count: arrivalsData.length, icon: <Calendar className="w-3.5 h-3.5 text-sky-600" /> },
    DEPARTURES: { count: departuresData.length, icon: <Clock className="w-3.5 h-3.5 text-amber-600" /> },
    INHOUSE: { count: inhouseData.length, icon: <BedDouble className="w-3.5 h-3.5 text-emerald-600" /> },
    ROOM_CHANGES: { count: roomChangesFilteredData.length, icon: <ArrowRightLeft className="w-3.5 h-3.5 text-orange-600" /> },
    BILLING: { count: billingAllRows.length, icon: <Receipt className="w-3.5 h-3.5 text-violet-600" /> },
    HOUSEKEEPING: { count: rooms.length, icon: <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> },
    VACANT_ROOMS: { count: vacantRoomsData.length, icon: <BedDouble className="w-3.5 h-3.5 text-emerald-600" /> },
    DIRTY_ROOMS: { count: dirtyRoomsData.length, icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> },
    INHOUSE_ROOMS: { count: inhouseRoomsData.length, icon: <Users className="w-3.5 h-3.5 text-sky-600" /> },
    OOO: { count: oooData.length, icon: <Wrench className="w-3.5 h-3.5 text-rose-600" /> },
  };

  const visibleReports = REPORT_DEFINITIONS.filter(
    (def) => selectedDepartment === "ALL" || def.department === selectedDepartment
  );

  const handleSelectDepartment = (dept: ReportDepartmentId) => {
    setSelectedDepartment(dept);
    const matching = REPORT_DEFINITIONS.filter(
      (def) => dept === "ALL" || def.department === dept
    );
    if (matching.length > 0 && !matching.some((m) => m.key === activeReportTab)) {
      setActiveReportTab(matching[0].key);
    }
  };

  return (
    <div className="flex flex-col gap-5 max-w-[1440px] mx-auto w-full pb-12 font-sans">
      {/* Üst Başlık ve Tarih / Aksiyon Çubuğu */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-700 border border-sky-300">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-950 tracking-wide">
              RAPORLAR &amp; DEPARTMAN RAPORLAMA MERKEZİ
            </h1>
            <p className="text-xs text-slate-500">
              Departman bazlı operasyonel raporlar, günlük oda durumları ve yazdırılabilir çıktılar
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-md border border-slate-200">
            <span className="text-[11px] font-bold text-slate-600 px-1.5">Rapor Tarihi:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || systemToday)}
              className="text-xs font-mono font-bold px-2 py-1 bg-white border border-slate-300 rounded focus:outline-none focus:border-sky-600"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer transition"
          >
            <Download className="w-4 h-4" />
            <span>CSV / Excel İndir</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPrintWindow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs tracking-wide shadow-xs cursor-pointer transition"
          >
            <Printer className="w-4 h-4" />
            <span>YAZDIR</span>
          </button>
        </div>
      </div>

      {/* Departman Filtre Çubuğu */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2 no-print">
        <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider px-2">
          Departman:
        </span>
        {REPORT_DEPARTMENTS.map((dept) => {
          const isSelected = selectedDepartment === dept.id;
          return (
            <button
              key={dept.id}
              type="button"
              onClick={() => handleSelectDepartment(dept.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                isSelected
                  ? "bg-sky-600 text-white shadow-2xs"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              {dept.label}
            </button>
          );
        })}
      </div>

      {/* Rapor Sekme Butonları */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 no-print">
        {visibleReports.map((tab) => {
          const isActive = activeReportTab === tab.key;
          const meta = tabMetaMap[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveReportTab(tab.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              {meta.icon}
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${isActive ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600"}`}>
                {meta.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Seçilen Raporun İçeriği */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 shadow-xs overflow-hidden flex flex-col">
        <div className="p-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold tracking-wide">
            {reportTitles[activeReportTab]} ({selectedDate})
          </span>
          <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
            <span className="font-sans text-slate-400">
              Oda Operasyon Kartı için satıra çift tıklayın
            </span>
            <span>{formatTrDate(selectedDate)}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          {activeReportTab === "ARRIVALS" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                  <th className="p-3">Oda No</th>
                  <th className="p-3">Misafir Adı Soyadı</th>
                  <th className="p-3">VIP Durumu</th>
                  <th className="p-3">Gecelik / Toplam Tutar</th>
                  <th className="p-3">Transfer Bilgisi</th>
                  <th className="p-3">Uyarılar &amp; Notlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                {arrivalsData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                      Seçilen tarihte giriş (Arrivals) yapacak misafir bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  arrivalsData.map((r) => (
                    <tr
                      key={r.id}
                      onDoubleClick={() => r.roomNumber && onOpenRoomOperationCard?.(r.roomNumber)}
                      title={r.roomNumber ? `Oda ${r.roomNumber} Operasyon Kartını açmak için çift tıklayın` : undefined}
                      className={`hover:bg-slate-50 transition-colors ${r.roomNumber ? "cursor-pointer" : ""}`}
                    >
                      <td className="p-3 font-mono font-extrabold text-sky-900">
                        <div>{r.roomNumber ? `Oda ${r.roomNumber}` : "Atanmadı"}</div>
                        <div className="text-[10px] font-sans font-semibold text-slate-500">
                          {getCategoryName(r.categoryId)}
                        </div>
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {r.firstName} {r.lastName}
                      </td>
                      <td className="p-3">
                        {(() => {
                          const accommNorm = normalizeAccommodationType(r.accommodationType);
                          if (isDayUseAccommodation(accommNorm)) {
                            return (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[10px]">
                                DAY USE
                              </span>
                            );
                          }
                          if (isComplementaryAccommodation(accommNorm)) {
                            return (
                              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-900 font-extrabold text-[10px]">
                                {getAccommodationTypeLabel(accommNorm)}
                              </span>
                            );
                          }
                          if (isAgencyDiscountedAccommodation(accommNorm)) {
                            return (
                              <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-900 font-extrabold text-[10px]">
                                AGENCY DISC.
                              </span>
                            );
                          }
                          return (
                            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-extrabold text-[10px]">
                              Normal / Standart
                            </span>
                          );
                        })()}
                      </td>
                      <td className="p-3 font-mono font-semibold tabular-nums">
                        {r.totalAmount.toLocaleString("tr-TR")} TL ({formatStayNightsLabel(r.nights, r.accommodationType)})
                      </td>
                      <td className="p-3 text-slate-600">Transfer talebi yok</td>
                      <td className="p-3 text-slate-600">{r.notes || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeReportTab === "DEPARTURES" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                  <th className="p-3">Oda No</th>
                  <th className="p-3">Misafir Adı Soyadı</th>
                  <th className="p-3">Bakiye (Balance)</th>
                  <th className="p-3">Geç Çıkış (Late C/O)</th>
                  <th className="p-3">Konaklama Durumu</th>
                  <th className="p-3">Notlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                {departuresData.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                      Seçilen tarihte çıkış (Departures) yapacak misafir bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  departuresData.map((r) => {
                    const balance = Math.max(0, r.totalAmount - r.paidAmount);
                    const isCheckedOut = r.lifecycle === "CHECKED_OUT";
                    return (
                      <tr
                        key={r.id}
                        onDoubleClick={() => r.roomNumber && onOpenRoomOperationCard?.(r.roomNumber)}
                        title={r.roomNumber ? `Oda ${r.roomNumber} Operasyon Kartını açmak için çift tıklayın` : undefined}
                        className={`hover:bg-slate-50 transition-colors ${r.roomNumber ? "cursor-pointer" : ""}`}
                      >
                        <td className="p-3 font-mono font-extrabold text-sky-900">
                          <div>{r.roomNumber ? `Oda ${r.roomNumber}` : "Atanmadı"}</div>
                          <div className="text-[10px] font-sans font-semibold text-slate-500">
                            {getCategoryName(r.categoryId)}
                          </div>
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          {r.firstName} {r.lastName}
                        </td>
                        <td className="p-3 font-mono font-bold tabular-nums">
                          <span className={balance > 0 ? "text-rose-600" : "text-emerald-600"}>
                            {balance.toLocaleString("tr-TR")} TL
                          </span>
                        </td>
                        <td className="p-3 font-semibold text-slate-700">Normal (12:00)</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                              isCheckedOut
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isCheckedOut ? "CHECKED OUT" : "DUE OUT"}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">{r.notes || "—"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {activeReportTab === "INHOUSE" && (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                  <th className="p-3">Oda No</th>
                  <th className="p-3">Misafir Adı Soyadı</th>
                  <th className="p-3">Giriş → Çıkış</th>
                  <th className="p-3">Kalan Bakiye</th>
                  <th className="p-3">Notlar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                {inhouseData.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400 italic">
                      Bu tarihte otelde konaklayan misafir bulunmuyor.
                    </td>
                  </tr>
                ) : (
                  inhouseData.map((r) => {
                    const balance = Math.max(0, r.totalAmount - r.paidAmount);
                    return (
                      <tr
                        key={r.id}
                        onDoubleClick={() => r.roomNumber && onOpenRoomOperationCard?.(r.roomNumber)}
                        title={r.roomNumber ? `Oda ${r.roomNumber} Operasyon Kartını açmak için çift tıklayın` : undefined}
                        className={`hover:bg-slate-50 transition-colors ${r.roomNumber ? "cursor-pointer" : ""}`}
                      >
                        <td className="p-3 font-mono font-extrabold text-sky-900">
                          <div>{r.roomNumber ? `Oda ${r.roomNumber}` : "Atanmadı"}</div>
                          <div className="text-[10px] font-sans font-semibold text-slate-500">
                            {getCategoryName(r.categoryId)}
                          </div>
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          {r.firstName} {r.lastName}
                        </td>
                        <td className="p-3 font-mono font-semibold">
                          {r.checkIn} → {r.checkOut}
                        </td>
                        <td className="p-3 font-mono font-bold tabular-nums">
                          <span className={balance > 0 ? "text-rose-600" : "text-emerald-600"}>
                            {balance.toLocaleString("tr-TR")} TL
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">{r.notes || "—"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {(activeReportTab === "HOUSEKEEPING" ||
            activeReportTab === "VACANT_ROOMS" ||
            activeReportTab === "DIRTY_ROOMS" ||
            activeReportTab === "INHOUSE_ROOMS" ||
            activeReportTab === "OOO" ||
            activeReportTab === "ROOM_CHANGES") && (
            <SharedHkReportContent
              reportKey={activeReportTab as SharedHkReportKey}
              data={sharedHkData}
              selectedDate={selectedDate}
              systemToday={systemToday}
              onChangeSelectedDate={setSelectedDate}
              formatTrDate={formatTrDate}
              roomChangeSearch={roomChangeSearch}
              onChangeRoomChangeSearch={setRoomChangeSearch}
              onUpdateRoomChangeReason={onUpdateRoomChangeReason}
              onOpenRoomOperationCard={onOpenRoomOperationCard}
              inhouseFilter={inhouseHkFilter}
              onChangeInhouseFilter={setInhouseHkFilter}
            />
          )}

          {activeReportTab === "BILLING" && (
            <div className="flex flex-col">
              {/* Billing Tarih Aralığı & Görünüm Kontrol Bandı */}
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                    Tarih Aralığı:
                  </span>
                  <input
                    type="date"
                    value={billingStartDate}
                    onChange={(e) => {
                      setBillingStartDate(e.target.value);
                      setBillingDateRangeActive(true);
                    }}
                    className="text-xs font-mono font-bold px-2 py-1 bg-white border border-slate-300 rounded focus:outline-none focus:border-sky-600"
                  />
                  <span className="text-xs font-bold text-slate-400">→</span>
                  <input
                    type="date"
                    value={billingEndDate}
                    onChange={(e) => {
                      setBillingEndDate(e.target.value);
                      setBillingDateRangeActive(true);
                    }}
                    className="text-xs font-mono font-bold px-2 py-1 bg-white border border-slate-300 rounded focus:outline-none focus:border-sky-600"
                  />
                  <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setBillingStartDate(systemToday);
                        setBillingEndDate(systemToday);
                        setBillingDateRangeActive(true);
                      }}
                      className={`px-2.5 py-1 cursor-pointer transition-colors ${
                        billingDateRangeActive && rangeStart === systemToday && rangeEnd === systemToday
                          ? "bg-sky-600 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Bugün
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBillingStartDate(monthBounds.start);
                        setBillingEndDate(monthBounds.end);
                        setBillingDateRangeActive(true);
                      }}
                      className={`px-2.5 py-1 cursor-pointer transition-colors border-l border-slate-300 ${
                        billingDateRangeActive && rangeStart === monthBounds.start && rangeEnd === monthBounds.end
                          ? "bg-sky-600 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Bu Ay
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingDateRangeActive(false)}
                      className={`px-2.5 py-1 cursor-pointer transition-colors border-l border-slate-300 ${
                        !billingDateRangeActive
                          ? "bg-slate-900 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Tüm Tarihler
                    </button>
                  </div>
                </div>

                <div className="text-[11px] font-mono font-bold text-slate-600">
                  {billingDateRangeActive
                    ? `Aralık: ${formatTrDate(rangeStart)} – ${formatTrDate(rangeEnd)}`
                    : "Filtre: Tüm Tarihler"}
                </div>
              </div>

              {/* Billing Özet KPI Bandı */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50 border-b border-slate-200">
                <div className="bg-white rounded-lg border border-slate-200 p-3 shadow-2xs">
                  <div className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                    Toplam Konaklama Bedeli
                  </div>
                  <div className="text-base font-black font-mono text-slate-900 mt-1 tabular-nums">
                    {formatMoneyTL(billingTotals.accommodation)}
                  </div>
                </div>
                <div className="bg-amber-50/70 rounded-lg border border-amber-200 p-3 shadow-2xs">
                  <div className="text-[10px] font-extrabold text-amber-800 uppercase tracking-wider flex items-center gap-1">
                    <PlusCircle className="w-3 h-3" />
                    <span>Toplam Harcama (Post · {billingTotals.postCount})</span>
                  </div>
                  <div className="text-base font-black font-mono text-amber-700 mt-1 tabular-nums">
                    +{formatMoneyTL(billingTotals.posts)}
                  </div>
                </div>
                <div className="bg-emerald-50/70 rounded-lg border border-emerald-200 p-3 shadow-2xs">
                  <div className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                    <CreditCard className="w-3 h-3" />
                    <span>Toplam Ödeme / Tahsilat ({billingTotals.paymentCount})</span>
                  </div>
                  <div className="text-base font-black font-mono text-emerald-700 mt-1 tabular-nums">
                    {formatMoneyTL(billingTotals.paid)}
                  </div>
                </div>
                <div className="bg-rose-50/70 rounded-lg border border-rose-200 p-3 shadow-2xs">
                  <div className="text-[10px] font-extrabold text-rose-800 uppercase tracking-wider">
                    Toplam Kalan Bakiye
                  </div>
                  <div className="text-base font-black font-mono text-rose-700 mt-1 tabular-nums">
                    {formatMoneyTL(billingTotals.balance)}
                  </div>
                </div>
              </div>

              {/* Recharts Pasta Grafiği Bölümü: Gelir Türleri & Ödeme Yöntemleri */}
              <div className="p-4 bg-white border-b border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <PieChartIcon className="w-4 h-4 text-sky-600" />
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                        Gelir Türleri ve Ödeme Yöntemleri Dağılımı (Recharts Pasta Grafiği)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {billingDateRangeActive
                          ? `${formatTrDate(rangeStart)} – ${formatTrDate(rangeEnd)} tarih aralığındaki konaklama, ekstra harcamalar ve ödeme yöntemleri`
                          : "Tüm tarihlerdeki konaklama, ekstra harcamalar ve ödeme yöntemleri"}
                      </p>
                    </div>
                  </div>
                  <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setBillingPieMode("SPLIT")}
                      className={`px-2.5 py-1 cursor-pointer transition-colors ${
                        billingPieMode === "SPLIT"
                          ? "bg-slate-900 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      İkili Grafik (Gelir &amp; Ödeme)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingPieMode("COMBINED")}
                      className={`px-2.5 py-1 cursor-pointer transition-colors border-l border-slate-300 ${
                        billingPieMode === "COMBINED"
                          ? "bg-slate-900 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Tek Pasta Grafik (Birleşik)
                    </button>
                  </div>
                </div>

                {billingPieMode === "SPLIT" ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Pasta 1: Konaklama vs Ekstra Harcamalar */}
                    <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-extrabold text-slate-800">
                          1. Gelir Türleri (Konaklama vs Ekstra Harcamalar)
                        </span>
                        <span className="text-xs font-mono font-bold text-slate-600 tabular-nums">
                          {formatMoneyTL(billingChartStats.revenueTotal)}
                        </span>
                      </div>
                      {billingChartStats.revenueTypeSlices.length === 0 ? (
                        <div className="h-[220px] flex items-center justify-center text-xs text-slate-400 italic">
                          Seçili aralıkta konaklama veya ekstra harcama verisi bulunmuyor.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                          <div className="h-[220px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={billingChartStats.revenueTypeSlices}
                                  dataKey="value"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={48}
                                  outerRadius={80}
                                  paddingAngle={2}
                                >
                                  {billingChartStats.revenueTypeSlices.map((entry) => (
                                    <Cell key={entry.name} fill={entry.color} />
                                  ))}
                                </Pie>
                                <Tooltip
                                  formatter={(value) => formatMoneyTL(Number(value) || 0)}
                                  contentStyle={{
                                    fontSize: "12px",
                                    borderRadius: "8px",
                                    borderColor: "#cbd5e1",
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="flex flex-col gap-2">
                            {billingChartStats.revenueTypeSlices.map((slice) => {
                              const pct =
                                billingChartStats.revenueTotal > 0
                                  ? ((slice.value / billingChartStats.revenueTotal) * 100).toFixed(1)
                                  : "0.0";
                              return (
                                <div
                                  key={slice.name}
                                  className="bg-white border border-slate-200 rounded-md p-2 flex items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-3 h-3 rounded-sm shrink-0"
                                      style={{ backgroundColor: slice.color }}
                                    />
                                    <span className="text-[11px] font-bold text-slate-800 truncate">
                                      {slice.name}
                                    </span>
                                  </div>
                                  <div className="text-right font-mono shrink-0">
                                    <div className="text-[11px] font-extrabold text-slate-900 tabular-nums">
                                      {formatMoneyTL(slice.value)}
                                    </div>
                                    <div className="text-[10px] font-bold text-slate-500">%{pct}</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Pasta 2: Ödeme Yöntemleri */}
                    <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-extrabold text-slate-800">
                          2. Ödeme Yöntemleri Dağılımı (Tahsilatlar)
                        </span>
                        <span className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                          {formatMoneyTL(billingChartStats.paymentTotal)}
                        </span>
                      </div>
                      {billingChartStats.paymentMethodSlices.length === 0 ? (
                        <div className="h-[220px] flex items-center justify-center text-xs text-slate-400 italic">
                          Seçili aralıkta kayıtlı ödeme tahsilatı bulunmuyor.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-2">
                          <div className="h-[220px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={billingChartStats.paymentMethodSlices}
                                  dataKey="value"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={48}
                                  outerRadius={80}
                                  paddingAngle={2}
                                >
                                  {billingChartStats.paymentMethodSlices.map((entry) => (
                                    <Cell key={entry.name} fill={entry.color} />
                                  ))}
                                </Pie>
                                <Tooltip
                                  formatter={(value) => formatMoneyTL(Number(value) || 0)}
                                  contentStyle={{
                                    fontSize: "12px",
                                    borderRadius: "8px",
                                    borderColor: "#cbd5e1",
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto pr-1">
                            {billingChartStats.paymentMethodSlices.map((slice) => {
                              const pct =
                                billingChartStats.paymentTotal > 0
                                  ? ((slice.value / billingChartStats.paymentTotal) * 100).toFixed(1)
                                  : "0.0";
                              return (
                                <div
                                  key={slice.name}
                                  className="bg-white border border-slate-200 rounded-md p-2 flex items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-3 h-3 rounded-sm shrink-0"
                                      style={{ backgroundColor: slice.color }}
                                    />
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-bold text-slate-800 truncate">
                                        {slice.name}
                                      </div>
                                      {slice.count !== undefined && (
                                        <div className="text-[10px] text-slate-400">
                                          {slice.count} işlem
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                  <div className="text-right font-mono shrink-0">
                                    <div className="text-[11px] font-extrabold text-emerald-700 tabular-nums">
                                      {formatMoneyTL(slice.value)}
                                    </div>
                                    <div className="text-[10px] font-bold text-slate-500">%{pct}</div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
                    {billingChartStats.combinedSlices.length === 0 ? (
                      <div className="h-[240px] flex items-center justify-center text-xs text-slate-400 italic">
                        Seçili aralıkta finansal veri bulunmuyor.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-4">
                        <div className="h-[250px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={billingChartStats.combinedSlices}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={54}
                                outerRadius={92}
                                paddingAngle={2}
                              >
                                {billingChartStats.combinedSlices.map((entry) => (
                                  <Cell key={entry.name} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip
                                formatter={(value) => formatMoneyTL(Number(value) || 0)}
                                contentStyle={{
                                  fontSize: "12px",
                                  borderRadius: "8px",
                                  borderColor: "#cbd5e1",
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="flex flex-col gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                          {billingChartStats.combinedSlices.map((slice) => {
                            const pct =
                              billingChartStats.combinedTotal > 0
                                ? ((slice.value / billingChartStats.combinedTotal) * 100).toFixed(1)
                                : "0.0";
                            return (
                              <div
                                key={slice.name}
                                className="bg-white border border-slate-200 rounded-md p-2 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-3 h-3 rounded-sm shrink-0"
                                    style={{ backgroundColor: slice.color }}
                                  />
                                  <span className="text-[11px] font-bold text-slate-800 truncate">
                                    {slice.name}
                                  </span>
                                </div>
                                <div className="text-right font-mono shrink-0">
                                  <div className="text-[11px] font-extrabold text-slate-900 tabular-nums">
                                    {formatMoneyTL(slice.value)}
                                  </div>
                                  <div className="text-[10px] font-bold text-slate-500">%{pct}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Billing Görünüm & Filtre Çubuğu */}
              <div className="p-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setBillingViewMode("BY_ROOM")}
                      className={`px-3 py-1.5 cursor-pointer transition-colors ${
                        billingViewMode === "BY_ROOM"
                          ? "bg-slate-900 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Oda Bazlı Görünüm ({billingFilteredRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingViewMode("LEDGER")}
                      className={`px-3 py-1.5 cursor-pointer transition-colors border-l border-slate-300 ${
                        billingViewMode === "LEDGER"
                          ? "bg-slate-900 text-white"
                          : "bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Tüm Ödeme &amp; Post Dökümü ({billingLedgerEntries.length})
                    </button>
                  </div>

                  <select
                    value={billingScope}
                    onChange={(e) => setBillingScope(e.target.value as BillingFilterScope)}
                    className="text-xs font-bold border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-slate-800 focus:outline-none focus:border-sky-600"
                  >
                    <option value="ALL_ROOMS">Tüm Odalar (Tümü)</option>
                    <option value="WITH_ACTIVITY">Sadece Hareket Olan Odalar</option>
                    <option value="OPEN_BALANCE">Sadece Açık Bakiyesi Olanlar</option>
                  </select>
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={billingSearch}
                    onChange={(e) => setBillingSearch(e.target.value)}
                    placeholder="Oda no, misafir, PNR, post veya ödeme ara..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              {billingViewMode === "BY_ROOM" ? (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                      <th className="p-3">Oda No &amp; Tipi</th>
                      <th className="p-3">Misafir / PNR / Durum</th>
                      <th className="p-3 text-right">Konaklama</th>
                      <th className="p-3">Harcamalar (POST)</th>
                      <th className="p-3">Ödemeler (Tahsilat)</th>
                      <th className="p-3 text-right">Toplam / Kalan Bakiye</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                    {billingFilteredRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                          Seçili filtreye uygun oda ödeme veya harcama (post) kaydı bulunmuyor.
                        </td>
                      </tr>
                    ) : (
                      billingFilteredRows.map((row) => {
                        const res = row.reservation;
                        return (
                          <tr
                            key={row.rowKey}
                            onDoubleClick={() => row.roomNumber && onOpenRoomOperationCard?.(row.roomNumber)}
                            title={row.roomNumber ? `Oda ${row.roomNumber} Operasyon Kartını açmak için çift tıklayın` : undefined}
                            className={`align-top transition-colors ${row.roomNumber ? "cursor-pointer " : ""}${
                              row.hasActivity ? "hover:bg-slate-50" : "bg-slate-50/40 text-slate-500 hover:bg-slate-100/70"
                            }`}
                          >
                            <td className="p-3 font-mono font-extrabold text-sky-900 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{row.roomNumber ? `Oda ${row.roomNumber}` : "Atanmadı"}</span>
                                {(row.roomPhysicalStatus === "OUT_OF_ORDER" ||
                                  row.roomPhysicalStatus === "CLOSED_TO_SALES") && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold">
                                    {row.roomPhysicalStatus === "OUT_OF_ORDER" ? "OOO" : "CTS"}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-sans font-semibold text-slate-500 mt-0.5">
                                {row.categoryName}
                              </div>
                            </td>

                            <td className="p-3">
                              {res ? (
                                <div className="flex flex-col gap-0.5">
                                  <div className="font-bold text-slate-900">
                                    {res.firstName} {res.lastName}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                    <span className="text-slate-600 font-bold">{res.resCode}</span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded font-extrabold ${
                                        res.lifecycle === "INHOUSE"
                                          ? "bg-emerald-100 text-emerald-800"
                                          : false
                                            ? "bg-sky-100 text-sky-800"
                                            : res.lifecycle === "CHECKED_OUT"
                                              ? "bg-slate-200 text-slate-700"
                                              : res.lifecycle === "CANCELLED"
                                                ? "bg-rose-100 text-rose-700"
                                                : "bg-indigo-100 text-indigo-800"
                                      }`}
                                    >
                                      {res.lifecycle}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500">
                                    {res.checkIn} → {res.checkOut} ({formatStayNightsLabel(res.nights, res.accommodationType)})
                                    {res.postedNights && res.postedNights.length > 0 && (
                                      <span className="ml-1 text-indigo-600 font-bold">
                                        · {res.postedNights.length} gece EOD post
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">
                                  Boş / Finansal hareket yok
                                </span>
                              )}
                            </td>

                            <td className="p-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                              {row.accommodationTotal > 0 ? formatMoneyTL(row.accommodationTotal) : "—"}
                            </td>

                            <td className="p-3 min-w-[220px]">
                              {row.posts.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <div className="flex flex-col gap-1">
                                  <div className="font-mono font-extrabold text-amber-700">
                                    Toplam: +{formatMoneyTL(row.postsTotal)}
                                  </div>
                                  <div className="flex flex-col gap-1 border-l-2 border-amber-300 pl-2">
                                    {row.posts.map((p) => (
                                      <div key={p.id} className="text-[11px] leading-snug">
                                        <span className="font-bold text-slate-800">{p.label}</span>{" "}
                                        <span className="font-mono font-bold text-amber-700">
                                          +{formatMoneyTL(p.amount)}
                                        </span>
                                        <div className="text-[10px] text-slate-500 font-mono">
                                          {p.at} · {p.by}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="p-3 min-w-[240px]">
                              {row.payments.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                <div className="flex flex-col gap-1">
                                  <div className="font-mono font-extrabold text-emerald-700">
                                    Toplam: {formatMoneyTL(row.paidTotal)}
                                  </div>
                                  <div className="flex flex-col gap-1 border-l-2 border-emerald-300 pl-2">
                                    {row.payments.map((pay) => (
                                      <div key={pay.id} className="text-[11px] leading-snug">
                                        <span className="font-bold text-slate-800">{pay.label}</span>{" "}
                                        <span className="font-mono font-bold text-emerald-700">
                                          {formatMoneyTL(pay.amount)}
                                        </span>
                                        <div className="text-[10px] text-slate-500 font-mono">
                                          {pay.at} · {pay.by}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="p-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {row.hasActivity ? (
                                <div className="flex flex-col gap-0.5">
                                  <div className="font-bold text-slate-900">
                                    {formatMoneyTL(row.grandTotal)}
                                  </div>
                                  <div
                                    className={`font-extrabold ${
                                      row.balance > 0 ? "text-rose-600" : "text-emerald-600"
                                    }`}
                                  >
                                    Bakiye: {formatMoneyTL(row.balance)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-extrabold">
                      <th className="p-3">Oda No</th>
                      <th className="p-3">Misafir / PNR</th>
                      <th className="p-3">İşlem Türü</th>
                      <th className="p-3">Açıklama (Hizmet / Ödeme)</th>
                      <th className="p-3">Tarih / İşleyen</th>
                      <th className="p-3 text-right">Tutar (TL)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-medium text-slate-800">
                    {billingLedgerEntries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                          Kayıtlı ödeme veya harcama (post) hareketi bulunmuyor.
                        </td>
                      </tr>
                    ) : (
                      billingLedgerEntries.map((item) => (
                        <tr
                          key={item.id}
                          onDoubleClick={() => item.roomNumber && onOpenRoomOperationCard?.(item.roomNumber)}
                          title={item.roomNumber ? `Oda ${item.roomNumber} Operasyon Kartını açmak için çift tıklayın` : undefined}
                          className={`hover:bg-slate-50 transition-colors ${item.roomNumber ? "cursor-pointer" : ""}`}
                        >
                          <td className="p-3 font-mono font-extrabold text-sky-900 whitespace-nowrap">
                            <div>{item.roomNumber ? `Oda ${item.roomNumber}` : "Atanmadı"}</div>
                            <div className="text-[10px] font-sans font-semibold text-slate-500">
                              {item.categoryName}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{item.guestName}</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {item.resCode} · {item.lifecycle}
                            </div>
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                item.entryType === "POST"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {item.entryType === "POST" ? "HARCAMA (POST)" : "ÖDEME"}
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-slate-800">{item.description}</td>
                          <td className="p-3 font-mono text-[11px] text-slate-600">
                            <div>{item.at}</div>
                            <div className="text-[10px] text-slate-400">{item.by}</div>
                          </td>
                          <td
                            className={`p-3 text-right font-mono font-extrabold tabular-nums whitespace-nowrap ${
                              item.entryType === "POST" ? "text-amber-700" : "text-emerald-700"
                            }`}
                          >
                            {item.entryType === "POST" ? "+" : "-"}
                            {formatMoneyTL(item.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
