"use client";

import { useMemo, useState, type ReactNode } from "react";
import { addDaysISO } from "../App";
import {
  TrendingUp,
  CalendarDays,
  BarChart3,
  PieChart as PieChartIcon,
  RefreshCw,
  ArrowRight,
  UserCheck,
  Wrench,
  GripVertical,
  RotateCcw,
  SlidersHorizontal,
  Check,
} from "lucide-react";
import RoomStatusSummaryWidget from "./RoomStatusSummaryWidget";
import {
  COL_SPAN_CLASS,
  DASHBOARD_WIDGET_LABELS,
  DEFAULT_DASHBOARD_LAYOUT,
  WIDGET_SPAN_OPTIONS,
  dropWidgetIntoEmptySpace,
  loadDashboardLayout,
  packWidgetsIntoRows,
  saveDashboardLayout,
  swapWidgetsAdaptively,
  type DashboardWidgetId,
  type DashboardWidgetLayoutItem,
  type WidgetColSpan,
} from "../utils/dashboardLayout";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  LabelList,
  ReferenceLine,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

export interface DashboardRoom {
  roomNumber: string;
  floor: number;
  categoryId: string;
  physicalStatus: "AVAILABLE" | "OUT_OF_ORDER" | "CLOSED_TO_SALES";
  isDirty?: boolean;
}

export interface DashboardReservation {
  id: string;
  roomNumber: string | null;
  firstName: string;
  lastName: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  categoryId: string;
  lifecycle: "CONFIRMED" | "INHOUSE" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW" | "PAST";
  totalAmount?: number;
  nights?: number;
}

export interface DashboardCategory {
  id: string;
  name: string;
  defaultRate: number;
}

export interface ExchangeRatesMap {
  TRY: number;
  EUR: number;
  USD: number;
  GBP: number;
}

export interface TcmbRateItem {
  code: "TRY" | "USD" | "EUR" | "GBP";
  name: string;
  forexBuying: number;
  forexSelling: number;
}

export type TcmbRateType = "FOREX_BUYING" | "FOREX_SELLING";

export interface SystemExchangeState {
  bulletinDate: string;
  lastUpdatedAt: string;
  activeRateType: TcmbRateType;
  rates: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
}

export interface ExchangeRatesMeta {
  date: string;
  bulletinDate: string;
  source: string;
  updatedAt: string;
}

export type DashboardNavTarget = "INHOUSE_RACK" | "ARRIVALS" | "DUE_OUTS" | "END_OF_DAY";

interface DashboardModuleProps {
  rooms: DashboardRoom[];
  reservations: DashboardReservation[];
  categories: DashboardCategory[];
  systemToday: string;
  exchangeRates?: ExchangeRatesMap;
  exchangeState?: SystemExchangeState;
  ratesMeta?: ExchangeRatesMeta;
  isFetchingRates?: boolean;
  onRefreshTcmbRates?: () => Promise<void>;
  onChangeActiveRateType?: (rateType: TcmbRateType) => Promise<void>;
  onUpdateExchangeRates?: (nextRates: ExchangeRatesMap) => Promise<void>;
  onNavigateModule?: (target: DashboardNavTarget) => void;
  roomRequests?: Record<string, { teknik: string; hk: string; resepsiyon: string }>;
}

function parseLocalISO(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(isoDate: string, days: number): string {
  const dt = parseLocalISO(isoDate);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDay(isoDate: string): string {
  const [, m, d] = isoDate.split("-");
  return `${d}.${m}`;
}

function formatCompactTL(amount: number): string {
  if (amount >= 1000) {
    const k = amount / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(amount);
}

export default function DashboardModule({
  rooms,
  reservations,
  categories,
  systemToday,
  exchangeRates,
  exchangeState,
  ratesMeta,
  isFetchingRates,
  onRefreshTcmbRates,
  onChangeActiveRateType,
  onNavigateModule,
  roomRequests,
}: DashboardModuleProps) {
  const totalRooms = rooms.length || 20;

  const [widgetLayout, setWidgetLayout] = useState<DashboardWidgetLayoutItem[]>(() =>
    loadDashboardLayout()
  );
  const [isLayoutEditMode, setIsLayoutEditMode] = useState(false);
  const [availabilityListMode, setAvailabilityListMode] = useState(false);
  const [draggingWidgetId, setDraggingWidgetId] = useState<DashboardWidgetId | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  const updateLayout = (
    updater: (prev: DashboardWidgetLayoutItem[]) => DashboardWidgetLayoutItem[]
  ) => {
    setWidgetLayout((prev) => {
      const next = updater(prev);
      saveDashboardLayout(next);
      return next;
    });
  };

  const handleSetWidgetSpan = (id: DashboardWidgetId, colSpan: WidgetColSpan) => {
    updateLayout((prev) => prev.map((w) => (w.id === id ? { ...w, colSpan } : w)));
  };

  const handleResetLayout = () => {
    setWidgetLayout(DEFAULT_DASHBOARD_LAYOUT);
    saveDashboardLayout(DEFAULT_DASHBOARD_LAYOUT);
  };

  const packedRows = useMemo(() => packWidgetsIntoRows(widgetLayout), [widgetLayout]);

  const maintenanceStats = useMemo(() => {
    const reqMap = roomRequests || {};
    let teknikCount = 0;
    let hkCount = 0;
    let totalRoomsCount = rooms.length || 1;

    Object.values(reqMap).forEach((req) => {
      if (req.teknik && req.teknik.trim()) teknikCount++;
      if (req.hk && req.hk.trim()) hkCount++;
    });

    const dirtyCount = rooms.filter((r) => r.isDirty).length;
    const oooCount = rooms.filter((r) => r.physicalStatus === "OUT_OF_ORDER" || r.physicalStatus === "CLOSED_TO_SALES").length;

    const pendingTeknik = Math.round(teknikCount * 0.5) + (oooCount > 0 ? 1 : 0);
    const inProgressTeknik = Math.max(0, teknikCount - pendingTeknik);
    const solvedTeknik = Math.max(0, totalRoomsCount - teknikCount - oooCount);

    const pendingHk = Math.round((dirtyCount + hkCount) * 0.4);
    const inProgressHk = Math.round((dirtyCount + hkCount) * 0.3);
    const solvedHk = Math.max(0, totalRoomsCount - pendingHk - inProgressHk);

    return {
      teknikCount,
      hkCount,
      dirtyCount,
      oooCount,
      teknikStatus: {
        pending: Math.max(0, pendingTeknik),
        inProgress: Math.max(0, inProgressTeknik),
        solved: Math.max(0, solvedTeknik),
      },
      hkStatus: {
        pending: Math.max(0, pendingHk),
        inProgress: Math.max(0, inProgressHk),
        solved: Math.max(0, solvedHk),
      },
    };
  }, [roomRequests, rooms]);

  const activeRateType: TcmbRateType = exchangeState?.activeRateType ?? "FOREX_BUYING";
  const effectiveTcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> = exchangeState?.rates ?? {
    TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
    USD: {
      code: "USD",
      name: "ABD DOLARI",
      forexBuying: exchangeRates?.USD ?? 34.821,
      forexSelling: exchangeRates?.USD ?? 34.8837,
    },
    EUR: {
      code: "EUR",
      name: "EURO",
      forexBuying: exchangeRates?.EUR ?? 37.452,
      forexSelling: exchangeRates?.EUR ?? 37.5194,
    },
    GBP: {
      code: "GBP",
      name: "İNGİLİZ STERLİNİ",
      forexBuying: exchangeRates?.GBP ?? 44.151,
      forexSelling: exchangeRates?.GBP ?? 44.3812,
    },
  };

  const stats = useMemo(() => {
    const inhouseNow = reservations.filter((r) => r.lifecycle === "INHOUSE").length;
    const realizedArrivals = reservations.filter(
      (r) => r.checkIn === systemToday && r.lifecycle === "INHOUSE"
    ).length;
    const expectedArrivals = reservations.filter(
      (r) => r.checkIn === systemToday && r.lifecycle === "CONFIRMED"
    ).length;
    const departedToday = reservations.filter(
      (r) => r.checkOut === systemToday && r.lifecycle === "CHECKED_OUT"
    ).length;
    const expectedDepartures = reservations.filter(
      (r) => r.checkOut === systemToday && r.lifecycle === "INHOUSE"
    ).length;

    const morningOccupied = Math.max(0, inhouseNow - realizedArrivals + departedToday);
    const endOfDayOccupied = Math.max(
      0,
      Math.min(totalRooms, inhouseNow + expectedArrivals - expectedDepartures)
    );

    const blockedCount = rooms.filter(
      (r) => r.physicalStatus === "OUT_OF_ORDER" || r.physicalStatus === "CLOSED_TO_SALES"
    ).length;
    const availableCleanCount = Math.max(
      0,
      totalRooms - inhouseNow - blockedCount
    );
    const dirtyRoomsCount = rooms.filter((r) => r.isDirty).length;
    const cleanRoomsCount = Math.max(0, totalRooms - dirtyRoomsCount - blockedCount);

    const pct = (val: number) => `%${((val / totalRooms) * 100).toFixed(1)}`;

    return {
      inhouseNow,
      realizedArrivals,
      expectedArrivals,
      departedToday,
      expectedDepartures,
      morningOccupied,
      endOfDayOccupied,
      blockedCount,
      availableCleanCount,
      dirtyRoomsCount,
      cleanRoomsCount,
      pct,
    };
  }, [reservations, rooms, systemToday, totalRooms]);



  const dateObj = parseLocalISO(systemToday);
  const monthName = dateObj.toLocaleDateString("tr-TR", { month: "long" });
  const dayNumber = dateObj.getDate();
  const yearNumber = dateObj.getFullYear();

  const totalPie1 = Math.max(
    1,
    stats.inhouseNow + stats.availableCleanCount + stats.blockedCount
  );
  const occDeg = (stats.inhouseNow / totalPie1) * 360;
  const availDeg = (stats.availableCleanCount / totalPie1) * 360;

  const totalPie2 = Math.max(
    1,
    stats.cleanRoomsCount + stats.dirtyRoomsCount + stats.blockedCount
  );
  const cleanDeg = (stats.cleanRoomsCount / totalPie2) * 360;
  const dirtyDeg = (stats.dirtyRoomsCount / totalPie2) * 360;

  const todayKpis = useMemo(() => {
    const rateByCatId: Record<string, number> = {};
    categories.forEach((cat) => {
      rateByCatId[cat.id] = cat.defaultRate ?? 0;
    });

    const activeTodayRes = reservations.filter(
      (r) =>
        r.lifecycle !== "CHECKED_OUT" &&
        r.lifecycle !== "CANCELLED" &&
        r.lifecycle !== "PAST" &&
        r.checkIn <= systemToday &&
        r.checkOut > systemToday
    );

    let totalDayRevenue = 0;
    activeTodayRes.forEach((r) => {
      let nightRate = 0;
      if (r.totalAmount && r.nights && r.nights > 0) {
        nightRate = r.totalAmount / r.nights;
      } else {
        nightRate = rateByCatId[r.categoryId] || 2000;
      }
      totalDayRevenue += nightRate;
    });

    const occupiedCount = activeTodayRes.length;
    const sellableRooms = Math.max(1, totalRooms - stats.blockedCount);
    const occupancyRate = (occupiedCount / sellableRooms) * 100;
    const adr = occupiedCount > 0 ? totalDayRevenue / occupiedCount : 0;
    const revpar = totalDayRevenue / sellableRooms;

    return {
      occupiedCount,
      sellableRooms,
      totalDayRevenue,
      occupancyRate,
      adr,
      revpar,
    };
  }, [reservations, categories, systemToday, totalRooms, stats.blockedCount]);

  const { last7DaysSeries, avgOccupancy7d, avgAdr7d } = useMemo(() => {
    const rateByCatId: Record<string, number> = {};
    categories.forEach((cat) => {
      rateByCatId[cat.id] = cat.defaultRate ?? 0;
    });

    const sellableRooms = Math.max(1, totalRooms - stats.blockedCount);
    const rows: {
      dateISO: string;
      label: string;
      isToday: boolean;
      occupiedRooms: number;
      sellableRooms: number;
      occupancyRate: number;
      adr: number;
      revpar: number;
      totalRevenue: number;
    }[] = [];

    let sumOcc = 0;
    let sumAdr = 0;
    let adrDaysCount = 0;

    for (let offset = -6; offset <= 0; offset++) {
      const dayISO = addDays(systemToday, offset);
      const isToday = dayISO === systemToday;

      const activeOnDay = reservations.filter((r) => {
        if (r.lifecycle === "CANCELLED") return false;
        if (isToday && (r.lifecycle === "CHECKED_OUT" || r.lifecycle === "PAST")) {
          return false;
        }
        return r.checkIn <= dayISO && dayISO < r.checkOut;
      });

      let dayRevenue = 0;
      activeOnDay.forEach((r) => {
        const nightRate =
          r.totalAmount && r.nights && r.nights > 0
            ? r.totalAmount / r.nights
            : rateByCatId[r.categoryId] || 2000;
        dayRevenue += nightRate;
      });

      const occupiedRooms = activeOnDay.length;
      const occupancyRate = Number(
        Math.min(100, (occupiedRooms / sellableRooms) * 100).toFixed(1)
      );
      const adr = occupiedRooms > 0 ? Math.round(dayRevenue / occupiedRooms) : 0;
      const revpar = Math.round(dayRevenue / sellableRooms);

      sumOcc += occupancyRate;
      if (adr > 0) {
        sumAdr += adr;
        adrDaysCount += 1;
      }

      rows.push({
        dateISO: dayISO,
        label: isToday ? `${formatShortDay(dayISO)} (Bugün)` : formatShortDay(dayISO),
        isToday,
        occupiedRooms,
        sellableRooms,
        occupancyRate,
        adr,
        revpar,
        totalRevenue: Math.round(dayRevenue),
      });
    }

    return {
      last7DaysSeries: rows,
      avgOccupancy7d: rows.length > 0 ? Number((sumOcc / rows.length).toFixed(1)) : 0,
      avgAdr7d: adrDaysCount > 0 ? Math.round(sumAdr / adrDaysCount) : 0,
    };
  }, [reservations, categories, systemToday, totalRooms, stats.blockedCount]);

  const weeklyOccupancySeries = useMemo(() => {
    const sellableRooms = Math.max(1, totalRooms - stats.blockedCount);
    const weeks: {
      weekIndex: number;
      label: string;
      startISO: string;
      endISO: string;
      actualOccupancy: number;
      projectedOccupancy: number;
    }[] = [];

    for (let w = -4; w <= 3; w++) {
      const startISO = addDays(systemToday, w * 7);
      const endISO = addDays(systemToday, w * 7 + 6);
      const label = w === 0 ? `Bu Hafta (${formatShortDay(startISO)}-${formatShortDay(endISO)})` : `${formatShortDay(startISO)} - ${formatShortDay(endISO)}`;

      let occupiedNightsCount = 0;
      let projectedNightsCount = 0;
      const totalPossibleNights = sellableRooms * 7;

      reservations.forEach((r) => {
        if (r.lifecycle === "CANCELLED") return;
        const rIn = r.checkIn;
        const rOut = r.checkOut;
        if (rOut <= startISO || rIn > endISO) return;

        const overlapStart = rIn > startISO ? rIn : startISO;
        const overlapEnd = rOut < endISO ? rOut : endISO;
        const nights = parseLocalISO(overlapEnd).getTime() > parseLocalISO(overlapStart).getTime()
          ? Math.round((parseLocalISO(overlapEnd).getTime() - parseLocalISO(overlapStart).getTime()) / (1000 * 60 * 60 * 24))
          : 0;

        if (nights > 0) {
          if (r.lifecycle === "INHOUSE" || r.lifecycle === "CHECKED_OUT" || r.lifecycle === "PAST" || (w < 0)) {
            occupiedNightsCount += nights;
          } else {
            projectedNightsCount += nights;
          }
        }
      });

      const actualRate = totalPossibleNights > 0
        ? Number(Math.min(100, (occupiedNightsCount / totalPossibleNights) * 100).toFixed(1))
        : 0;

      const projectedTotalNights = occupiedNightsCount + projectedNightsCount;
      const projectedRate = totalPossibleNights > 0
        ? Number(Math.min(100, Math.max(actualRate, (projectedTotalNights / totalPossibleNights) * 100 + (w >= 0 ? 12 : 0))).toFixed(1))
        : actualRate;

      weeks.push({
        weekIndex: w,
        label,
        startISO,
        endISO,
        actualOccupancy: actualRate,
        projectedOccupancy: projectedRate,
      });
    }

    return weeks;
  }, [reservations, systemToday, totalRooms, stats.blockedCount]);

  const renderWidgetBody = (widgetId: DashboardWidgetId): ReactNode => {
    switch (widgetId) {
      case "kpi_summary":
        return (
          <div className="flex flex-col gap-4 h-full">
            {/* YÖNETİCİ SAĞLIK KONTROLÜ & GÜNLÜK KPI ÖZETİ SATIRI */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white rounded-[var(--pms-radius)] p-4 shadow-md flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold tracking-wide uppercase text-indigo-200">
                GÜNLÜK YÖNETİCİ SAĞLIK ÖZETİ (DAILY KPI HEALTH CHECK)
              </h2>
              <p className="text-[11px] text-slate-300">
                Bugünkü ({systemToday}) operasyonel doluluk, ADR, RevPAR ve gelir performans göstergeleri
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-right">
            <div className="bg-white/10 backdrop-blur-xs rounded-md px-3 py-2 border border-white/10">
              <div className="text-[10px] uppercase font-semibold text-slate-300">Doluluk Oranı</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-emerald-300">
                %{todayKpis.occupancyRate.toFixed(1)}
              </div>
              <div className="text-[9px] text-slate-400">{todayKpis.occupiedCount} / {todayKpis.sellableRooms} Oda</div>
            </div>

            <div className="bg-white/10 backdrop-blur-xs rounded-md px-3 py-2 border border-white/10">
              <div className="text-[10px] uppercase font-semibold text-slate-300">ADR (Ort. Oda Fiyatı)</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-sky-300">
                {Math.round(todayKpis.adr).toLocaleString("tr-TR")} ₺
              </div>
              <div className="text-[9px] text-slate-400">Ortalama Günlük</div>
            </div>

            <div className="bg-white/10 backdrop-blur-xs rounded-md px-3 py-2 border border-white/10">
              <div className="text-[10px] uppercase font-semibold text-slate-300">RevPAR (Oda Başı Gelir)</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-amber-300">
                {Math.round(todayKpis.revpar).toLocaleString("tr-TR")} ₺
              </div>
              <div className="text-[9px] text-slate-400">Müsait Oda Başına</div>
            </div>

            <div className="bg-white/10 backdrop-blur-xs rounded-md px-3 py-2 border border-white/10">
              <div className="text-[10px] uppercase font-semibold text-slate-300">Bugünkü Toplam Gelir</div>
              <div className="text-base font-extrabold font-mono tabular-nums text-violet-300">
                {Math.round(todayKpis.totalDayRevenue).toLocaleString("tr-TR")} ₺
              </div>
              <div className="text-[9px] text-slate-400">Tahakkuk Eden</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigateModule?.("INHOUSE_RACK")}
            title="INHOUSE / RACK modülüne git"
            className="group bg-[var(--pms-card-bg)] border border-slate-300 hover:border-sky-400 rounded-[var(--pms-radius)] p-3.5 text-center shadow-2xs hover:shadow-md flex flex-col justify-between transition-all duration-200 ease-out hover:scale-105 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <span className="font-bold text-slate-600 group-hover:text-sky-700 text-[11px] inline-flex items-center justify-center gap-1 transition-colors">
              <span>Konaklayan Odalar</span>
              <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
            <div className="my-2">
              <div className="text-3xl font-extrabold text-sky-600 leading-none font-mono tabular-nums">
                {stats.inhouseNow}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-1">Odalar</div>
            </div>
            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-600 w-full">
              Doluluk: {stats.pct(stats.inhouseNow)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule?.("ARRIVALS")}
            title="ARRIVALS modülüne git"
            className="group bg-[var(--pms-card-bg)] border border-slate-300 hover:border-rose-400 rounded-[var(--pms-radius)] p-3.5 text-center shadow-2xs hover:shadow-md flex flex-col justify-between transition-all duration-200 ease-out hover:scale-105 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <span className="font-bold text-slate-600 group-hover:text-rose-700 text-[11px] inline-flex items-center justify-center gap-1 transition-colors">
              <span>Beklenen Gelişler</span>
              <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
            <div className="my-2">
              <div className="text-3xl font-extrabold text-rose-600 leading-none font-mono tabular-nums">
                {stats.expectedArrivals}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-1">Odalar</div>
            </div>
            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-600 w-full">
              Gerçekleşen: {stats.realizedArrivals} Oda
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule?.("DUE_OUTS")}
            title="DUE OUTS modülüne git"
            className="group bg-[var(--pms-card-bg)] border border-slate-300 hover:border-amber-400 rounded-[var(--pms-radius)] p-3.5 text-center shadow-2xs hover:shadow-md flex flex-col justify-between transition-all duration-200 ease-out hover:scale-105 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span className="font-bold text-slate-600 group-hover:text-amber-700 text-[11px] inline-flex items-center justify-center gap-1 transition-colors">
              <span>Beklenen Çıkışlar</span>
              <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
            <div className="my-2">
              <div className="text-3xl font-extrabold text-amber-500 leading-none font-mono tabular-nums">
                {stats.expectedDepartures}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-1">Odalar</div>
            </div>
            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-bold text-slate-600 w-full">
              Ayrılan: {stats.departedToday} Oda
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateModule?.("END_OF_DAY")}
            title="END OF DAY modülüne git"
            className="group bg-[var(--pms-card-bg)] border border-slate-300 hover:border-emerald-500 rounded-[var(--pms-radius)] p-3.5 text-center shadow-2xs hover:shadow-md flex flex-col justify-between transition-all duration-200 ease-out hover:scale-105 active:scale-[0.99] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <span className="font-bold text-slate-600 group-hover:text-emerald-700 text-[11px] inline-flex items-center justify-center gap-1 transition-colors">
              <span>Gün Sonu</span>
              <ArrowRight className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
            </span>
            <div className="my-2">
              <div className="text-3xl font-extrabold text-slate-800 leading-none font-mono tabular-nums">
                {stats.endOfDayOccupied}
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-1">Odalar</div>
            </div>
            <div className="pt-1.5 border-t border-slate-100 text-[11px] font-bold text-emerald-700 w-full">
              Hedef Doluluk: {stats.pct(stats.endOfDayOccupied)}
            </div>
          </button>
        </div>
          </div>
        );

      case "room_status":
        return (
          <RoomStatusSummaryWidget
            rooms={rooms}
            reservations={reservations}
            categories={categories}
            systemToday={systemToday}
          />
        );

      case "chart_7d":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 shadow-2xs flex flex-col gap-3 transition-colors h-full">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600" />
              <div>
                <h3 className="font-extrabold text-slate-800 text-xs">
                  Son 7 Gün: Doluluk Oranı (%) & ADR (₺) Trend Karşılaştırması
                </h3>
                <p className="text-[11px] text-slate-500">
                  Günlük doluluk yüzdesi ile ortalama oda fiyatının (ADR) 7 günlük karşılaştırmalı seyri
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded px-2.5 py-1">
                <span className="text-slate-500">
                  7G Ort. Doluluk:{" "}
                  <strong className="text-sky-700 font-mono tabular-nums">
                    %{avgOccupancy7d}
                  </strong>
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-slate-500">
                  7G Ort. ADR:{" "}
                  <strong className="text-amber-700 font-mono tabular-nums">
                    {avgAdr7d.toLocaleString("tr-TR")} ₺
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-3 h-3 rounded-xs bg-sky-500 inline-block" />
                  Doluluk (%)
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-3.5 h-0.5 bg-amber-500 inline-block rounded-full" />
                  ADR (₺)
                </span>
              </div>
            </div>
          </div>

          <div className="w-full h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={last7DaysSeries}
                margin={{ top: 10, right: 10, left: -12, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="occ"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(val: number) => `%${val}`}
                  tick={{ fontSize: 11, fill: "#0284c7", fontFamily: "JetBrains Mono, monospace" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="adr"
                  orientation="right"
                  tickFormatter={(val: number) => `${formatCompactTL(val)} ₺`}
                  tick={{ fontSize: 11, fill: "#d97706", fontFamily: "JetBrains Mono, monospace" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as (typeof last7DaysSeries)[number];
                    return (
                      <div className="bg-slate-900 text-white rounded-md shadow-xl border border-slate-700 p-3 text-xs min-w-[220px]">
                        <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-slate-700">
                          <span className="font-bold text-slate-100">{row.label}</span>
                          <span className="text-[10px] font-mono text-slate-400">{row.dateISO}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <span className="w-2 h-2 rounded-xs bg-sky-400" />
                              Doluluk Oranı
                            </span>
                            <span className="font-mono font-extrabold text-sky-300 tabular-nums">
                              %{row.occupancyRate.toFixed(1)}{" "}
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({row.occupiedRooms}/{row.sellableRooms})
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <span className="w-2 h-2 rounded-full bg-amber-400" />
                              ADR (Ort. Oda Fiyatı)
                            </span>
                            <span className="font-mono font-extrabold text-amber-300 tabular-nums">
                              {row.adr.toLocaleString("tr-TR")} ₺
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-800 text-[11px]">
                            <span className="text-slate-400">RevPAR</span>
                            <span className="font-mono font-bold text-emerald-300 tabular-nums">
                              {row.revpar.toLocaleString("tr-TR")} ₺
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-[11px]">
                            <span className="text-slate-400">Günlük Oda Geliri</span>
                            <span className="font-mono font-bold text-slate-200 tabular-nums">
                              {row.totalRevenue.toLocaleString("tr-TR")} ₺
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  yAxisId="occ"
                  dataKey="occupancyRate"
                  name="Doluluk (%)"
                  fill="#0ea5e9"
                  fillOpacity={0.85}
                  radius={[4, 4, 0, 0]}
                  barSize={28}
                />
                <Line
                  yAxisId="adr"
                  type="monotone"
                  dataKey="adr"
                  name="ADR (₺)"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#f59e0b", stroke: "#ffffff", strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: "#d97706", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        );

      case "chart_weekly":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 shadow-2xs flex flex-col gap-3 transition-colors h-full">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <div>
                <h3 className="font-extrabold text-slate-800 text-xs">
                  Haftalık Doluluk Trendi: Gerçekleşen vs. Projeksiyon (Sezonluk Analiz)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Son 4 hafta, bu hafta ve gelecek 3 haftalık periyotta gerçekleşen doluluk oranı ile projeksiyon/hedef karşılaştırması
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
                  Gerçekleşen Doluluk (%)
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <span className="w-3.5 h-0.5 bg-indigo-600 inline-block rounded-full" />
                  Projeksiyon / Hedef (%)
                </span>
              </div>
            </div>
          </div>

          <div className="w-full h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={weeklyOccupancySeries}
                margin={{ top: 10, right: 10, left: -12, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "#475569", fontWeight: 600 }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(val: number) => `%${val}`}
                  tick={{ fontSize: 11, fill: "#059669", fontFamily: "JetBrains Mono, monospace" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const row = payload[0].payload as (typeof weeklyOccupancySeries)[number];
                    return (
                      <div className="bg-slate-900 text-white rounded-md shadow-xl border border-slate-700 p-3 text-xs min-w-[220px]">
                        <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-slate-700">
                          <span className="font-bold text-slate-100">{row.label}</span>
                          <span className="text-[10px] font-mono text-slate-400">{row.startISO} — {row.endISO}</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <span className="w-2 h-2 rounded-xs bg-emerald-400" />
                              Gerçekleşen Doluluk
                            </span>
                            <span className="font-mono font-extrabold text-emerald-300 tabular-nums">
                              %{row.actualOccupancy}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-slate-300">
                              <span className="w-2 h-2 rounded-full bg-indigo-400" />
                              Projeksiyon / Hedef
                            </span>
                            <span className="font-mono font-extrabold text-indigo-300 tabular-nums">
                              %{row.projectedOccupancy}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="actualOccupancy"
                  name="Gerçekleşen Doluluk (%)"
                  fill="#10b981"
                  fillOpacity={0.85}
                  radius={[4, 4, 0, 0]}
                  barSize={24}
                />
                <Line
                  type="monotone"
                  dataKey="projectedOccupancy"
                  name="Projeksiyon (%)"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#4f46e5", stroke: "#ffffff", strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: "#3730a3", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        );

      case "current_status":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 shadow-2xs transition-colors h-full">
            <h3 className="font-extrabold text-slate-800 text-xs mb-3 pb-2 border-b border-slate-200">
              Şimdiki Durum
            </h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-400 text-[11px] border-b border-slate-100">
                  <th className="text-left font-semibold pb-1.5">Durum Kalemi</th>
                  <th className="text-right font-semibold pb-1.5">Oda</th>
                  <th className="text-right font-semibold pb-1.5">Yüzde</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2">Sabahki Durum</td>
                  <td className="py-2 text-right font-bold font-mono tabular-nums">
                    {stats.morningOccupied}
                  </td>
                  <td className="py-2 text-right font-semibold font-mono tabular-nums">
                    {stats.pct(stats.morningOccupied)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2">Gerçekleşen Gelişler</td>
                  <td className="py-2 text-right font-bold text-emerald-700 font-mono tabular-nums">
                    +{stats.realizedArrivals}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {stats.pct(stats.realizedArrivals)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2">Bugün Ayrılmış Odalar</td>
                  <td className="py-2 text-right font-bold text-rose-600 font-mono tabular-nums">
                    -{stats.departedToday}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {stats.pct(stats.departedToday)}
                  </td>
                </tr>
                <tr className="bg-sky-50/70 font-extrabold text-slate-900">
                  <td className="py-2 px-1">Şimdiki Durum</td>
                  <td className="py-2 text-right font-mono tabular-nums">{stats.inhouseNow}</td>
                  <td className="py-2 px-1 text-right font-mono tabular-nums">
                    {stats.pct(stats.inhouseNow)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2">Beklenen Gelişler</td>
                  <td className="py-2 text-right font-bold font-mono tabular-nums">
                    {stats.expectedArrivals}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {stats.pct(stats.expectedArrivals)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2">Beklenen Çıkışlar</td>
                  <td className="py-2 text-right font-bold font-mono tabular-nums">
                    {stats.expectedDepartures}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {stats.pct(stats.expectedDepartures)}
                  </td>
                </tr>
                <tr className="bg-slate-100 font-extrabold text-slate-900">
                  <td className="py-2 px-1">Gün Sonu</td>
                  <td className="py-2 text-right font-mono tabular-nums">
                    {stats.endOfDayOccupied}
                  </td>
                  <td className="py-2 px-1 text-right font-mono tabular-nums">
                    {stats.pct(stats.endOfDayOccupied)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        );

      case "room_pie": {
        const blokCount = rooms.filter((r) => r.physicalStatus === "OUT_OF_ORDER").length;
        const kapaliCount = rooms.filter((r) => r.physicalStatus === "CLOSED_TO_SALES").length;
        const sellableBase = Math.max(0, totalRooms - blokCount - kapaliCount);
        const availSeries = Array.from({ length: 10 }, (_, idx) => {
          const dISO = addDaysISO(systemToday, idx);
          const [, mm, dd] = dISO.split("-");
          const doluCount = reservations.filter(
            (r) =>
              (r.lifecycle === "INHOUSE" || r.lifecycle === "CONFIRMED") &&
              r.checkIn <= dISO &&
              r.checkOut > dISO
          ).length;
          const musaitCount = sellableBase - doluCount;
          return {
            dateISO: dISO,
            label: `${dd}.${mm}`,
            doluOda: doluCount,
            musaitOda: musaitCount,
            blokOda: blokCount,
            kapaliOda: kapaliCount,
          };
        });

        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 shadow-2xs flex flex-col gap-3 transition-colors h-full">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-slate-700" />
                <h3 className="font-extrabold text-slate-800 text-xs">
                  Müsaitlik ({totalRooms} Oda · 10 Günlük Görünüm)
                </h3>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[11px] font-bold text-slate-700">
                <span className="relative inline-flex items-center">
                  <input
                    type="checkbox"
                    checked={availabilityListMode}
                    onChange={(e) => setAvailabilityListMode(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className="w-9 h-5 bg-slate-300 peer-checked:bg-sky-600 rounded-full transition-colors" />
                  <span className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform peer-checked:translate-x-4" />
                </span>
                <span>Liste Görünümü</span>
              </label>
            </div>

            {!availabilityListMode ? (
              <>
                <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 h-3 rounded-xs bg-[#a5e3ff] border border-[#38bdf8] inline-block" />
                    Dolu Oda
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 h-3 rounded-xs bg-[#fef9b8] border border-[#eab308] inline-block" />
                    Müsait Oda
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 h-3 rounded-xs bg-[#c9b6e4] border border-[#8b5cf6] inline-block" />
                    Blok Oda
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 h-3 rounded-xs bg-[#4b5563] border border-[#1f2937] inline-block" />
                    Kapalı Oda
                  </span>
                </div>

                <div className="w-full h-[250px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={availSeries} stackOffset="sign" margin={{ top: 12, right: 12, left: -16, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569", fontWeight: 700 }} axisLine={{ stroke: "#cbd5e1" }} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b", fontFamily: "JetBrains Mono, monospace" }} axisLine={false} tickLine={false} />
                      <ReferenceLine y={0} stroke="#94a3b8" />
                      <Tooltip
                        contentStyle={{ fontSize: "11px", borderRadius: "6px" }}
                        formatter={(val: unknown, name: unknown) => [`${val} Oda`, String(name)]}
                      />
                      <Bar dataKey="doluOda" name="Dolu Oda" stackId="avail" fill="#a5e3ff" stroke="#38bdf8" strokeWidth={1.5} barSize={36}>
                        <LabelList dataKey="doluOda" position="center" style={{ fontSize: 11, fontWeight: 700, fill: "#0f172a" }} />
                      </Bar>
                      <Bar dataKey="musaitOda" name="Müsait Oda" stackId="avail" fill="#fef9b8" stroke="#eab308" strokeWidth={1.5} barSize={36}>
                        <LabelList dataKey="musaitOda" position="center" style={{ fontSize: 11, fontWeight: 700, fill: "#0f172a" }} />
                      </Bar>
                      <Bar dataKey="blokOda" name="Blok Oda" stackId="avail" fill="#c9b6e4" stroke="#8b5cf6" strokeWidth={1.5} barSize={36}>
                        <LabelList dataKey="blokOda" position="center" formatter={(v: unknown) => (Number(v) > 0 ? String(v) : "")} style={{ fontSize: 11, fontWeight: 700, fill: "#0f172a" }} />
                      </Bar>
                      <Bar dataKey="kapaliOda" name="Kapalı Oda" stackId="avail" fill="#4b5563" stroke="#1f2937" strokeWidth={1.5} barSize={36}>
                        <LabelList dataKey="kapaliOda" position="center" formatter={(v: unknown) => (Number(v) > 0 ? String(v) : "")} style={{ fontSize: 11, fontWeight: 700, fill: "#ffffff" }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                      <th className="py-2 px-3">Tarih</th>
                      <th className="py-2 px-3 text-right">Dolu Oda</th>
                      <th className="py-2 px-3 text-right">Müsait Oda</th>
                      <th className="py-2 px-3 text-right">Blok Oda (OOO)</th>
                      <th className="py-2 px-3 text-right">Kapalı Oda (CTS)</th>
                      <th className="py-2 px-3 text-right">Doluluk (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {availSeries.map((row) => {
                      const pct = sellableBase > 0 ? Math.round((row.doluOda / sellableBase) * 100) : 0;
                      return (
                        <tr key={row.dateISO} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-bold text-slate-800">{row.label}</td>
                          <td className="py-2 px-3 text-right font-extrabold text-sky-700">{row.doluOda}</td>
                          <td className={`py-2 px-3 text-right font-extrabold ${row.musaitOda < 0 ? "text-rose-600" : "text-amber-700"}`}>
                            {row.musaitOda}
                          </td>
                          <td className="py-2 px-3 text-right text-violet-700 font-bold">{row.blokOda}</td>
                          <td className="py-2 px-3 text-right text-slate-700 font-bold">{row.kapaliOda}</td>
                          <td className="py-2 px-3 text-right font-extrabold text-emerald-700">%{pct}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      }

      case "maintenance_insights":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 shadow-2xs flex flex-col gap-3 transition-colors h-full">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <h3 className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-sky-600" />
              Oda Bakım & Teknik Talepler Analizi (Housekeeping & Technical Insights)
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-amber-500 rounded-xs inline-block" /> Bekleyen (Pending)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-sky-500 rounded-xs inline-block" /> İşlemde (In-Progress)
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 bg-emerald-500 rounded-xs inline-block" /> Çözüldü (Solved)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-slate-800 flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 text-sky-600" />
                  Teknik Servis & Arıza Talepleri
                </span>
                <span className="font-mono font-bold text-sky-700 bg-sky-100 px-2 py-0.5 rounded text-[11px]">
                  Aktif: {maintenanceStats.teknikCount} Oda
                </span>
              </div>

              <div className="flex flex-col gap-1.5 pt-2">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">Bekleyen</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.teknikStatus.pending / totalRooms) * 100)}%` }}
                      className="h-full bg-amber-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.teknikStatus.pending}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">İşlemde</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.teknikStatus.inProgress / totalRooms) * 100)}%` }}
                      className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.teknikStatus.inProgress}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">Çözüldü</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.teknikStatus.solved / totalRooms) * 100)}%` }}
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.teknikStatus.solved}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-lg p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-slate-800 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Kat Hizmetleri & Temizlik Durumu
                </span>
                <span className="font-mono font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded text-[11px]">
                  Kirli / Talep: {maintenanceStats.dirtyCount + maintenanceStats.hkCount} Oda
                </span>
              </div>

              <div className="flex flex-col gap-1.5 pt-2">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">Bekleyen</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.hkStatus.pending / totalRooms) * 100)}%` }}
                      className="h-full bg-amber-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.hkStatus.pending}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">İşlemde</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.hkStatus.inProgress / totalRooms) * 100)}%` }}
                      className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.hkStatus.inProgress}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 font-semibold text-slate-600 shrink-0">Çözüldü</span>
                  <div className="flex-1 h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (maintenanceStats.hkStatus.solved / totalRooms) * 100)}%` }}
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    />
                  </div>
                  <span className="w-10 text-right font-mono font-bold text-slate-800 shrink-0">
                    {maintenanceStats.hkStatus.solved}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        );

      case "calendar_card":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-4 text-center shadow-2xs transition-colors h-full flex flex-col justify-center">
          <div className="flex items-center justify-center gap-1 text-slate-500 font-semibold capitalize">
            <CalendarDays className="w-3.5 h-3.5 text-sky-600" />
            <span>{monthName}</span>
          </div>
          <div className="text-4xl font-extrabold text-slate-800 my-1 font-mono tabular-nums">
            {dayNumber}
          </div>
          <div className="text-xs font-semibold text-slate-400 font-mono">{yearNumber}</div>
        </div>
        );

      case "tcmb_rates":
        return (
          <div className="bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] p-3.5 shadow-2xs text-xs transition-colors h-full">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
            <div>
              <span className="font-extrabold text-slate-800 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                <span>TCMB Döviz Kurları</span>
                {ratesMeta?.source && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold text-[9px]">
                    {ratesMeta.source}
                  </span>
                )}
              </span>
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Bülten: {exchangeState?.bulletinDate || ratesMeta?.bulletinDate || "—"}
              </span>
            </div>

            {onRefreshTcmbRates ? (
              <button
                type="button"
                onClick={() => void onRefreshTcmbRates()}
                disabled={isFetchingRates}
                title="TCMB kurlarını şimdi manuel güncelle"
                className="flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isFetchingRates ? "animate-spin text-sky-600" : ""}`}
                />
                <span>{isFetchingRates ? "Çekiliyor" : "Güncelle"}</span>
              </button>
            ) : (
              <RefreshCw className="w-3 h-3 text-slate-400" />
            )}
          </div>

          <div className="flex items-center justify-between mb-2 bg-slate-50 p-1.5 rounded border border-slate-200 text-[10px]">
            <span className="font-bold text-slate-600">Hesaplama Kuru:</span>
            <select
              value={activeRateType}
              onChange={(e) => {
                const nextType = e.target.value as TcmbRateType;
                if (onChangeActiveRateType) {
                  void onChangeActiveRateType(nextType);
                }
              }}
              aria-label="Hesaplama Kuru Tipi"
              className="font-extrabold text-sky-800 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="FOREX_BUYING">Döviz Alış (ForexBuying)</option>
              <option value="FOREX_SELLING">Döviz Satış (ForexSelling)</option>
            </select>
          </div>

          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-slate-400 border-b border-slate-100">
                <th className="text-left pb-1">Döviz</th>
                <th
                  className={`text-right pb-1 ${
                    activeRateType === "FOREX_BUYING" ? "text-emerald-700" : ""
                  }`}
                >
                  Alış
                </th>
                <th
                  className={`text-right pb-1 ${
                    activeRateType === "FOREX_SELLING" ? "text-emerald-700" : ""
                  }`}
                >
                  Satış
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {(["USD", "EUR", "GBP"] as const).map((code) => {
                const item = effectiveTcmbTable[code];
                return (
                  <tr key={code}>
                    <td className="py-1.5 font-sans font-bold text-slate-800">{code}</td>
                    <td
                      className={`py-1.5 text-right ${
                        activeRateType === "FOREX_BUYING"
                          ? "font-extrabold text-emerald-800"
                          : "font-semibold text-slate-600"
                      }`}
                    >
                      {item.forexBuying.toFixed(4)}
                    </td>
                    <td
                      className={`py-1.5 text-right ${
                        activeRateType === "FOREX_SELLING"
                          ? "font-extrabold text-emerald-800"
                          : "font-semibold text-slate-700"
                      }`}
                    >
                      {item.forexSelling.toFixed(4)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        );
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto w-full flex flex-col gap-3 text-xs">
      {/* DASHBOARD WIDGET YERLEŞİM ARAÇ ÇUBUĞU */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--pms-card-bg)] border border-slate-300 rounded-[var(--pms-radius)] px-3 py-2 shadow-2xs">
        <div className="flex items-center gap-2 text-[11px] text-slate-600">
          <GripVertical className="w-3.5 h-3.5 text-slate-400" />
          <span>
            {isLayoutEditMode || draggingWidgetId
              ? "Widget'ları sürükleyip başka bir widget üzerine veya satırdaki boş alana bırakın — çerçeve boyutu bırakılan alana göre otomatik uyarlanır."
              : "Dashboard widget'larını başlık tutamacından sürükleyip bırakarak serbestçe konumlandırabilirsiniz."}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetLayout}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
            title="Widget sıralamasını ve boyutlarını varsayılana döndür"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Varsayılan Düzen</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLayoutEditMode((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-bold text-[11px] cursor-pointer transition-colors ${
              isLayoutEditMode
                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                : "bg-slate-800 hover:bg-slate-900 text-white"
            }`}
          >
            {isLayoutEditMode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Düzeni Kaydet & Kilitle</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Yerleşimi Düzenle</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* SERBEST 12-SÜTUNLU WIDGET GRİDİ */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {packedRows.map((row) => (
          <div key={`row-group-${row.rowIndex}`} className="contents">
            {row.items.map((item) => {
              const isDragging = draggingWidgetId === item.id;
              const isDropTarget = dragOverTarget === item.id && draggingWidgetId !== item.id;

              return (
                <div
                  key={item.id}
                  draggable={isLayoutEditMode}
                  onDragStart={(e) => {
                    setDraggingWidgetId(item.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", item.id);
                  }}
                  onDragEnd={() => {
                    setDraggingWidgetId(null);
                    setDragOverTarget(null);
                  }}
                  onDragOver={(e) => {
                    if (!draggingWidgetId || draggingWidgetId === item.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverTarget !== item.id) {
                      setDragOverTarget(item.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverTarget === item.id) {
                      setDragOverTarget(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedId = (e.dataTransfer.getData("text/plain") ||
                      draggingWidgetId) as DashboardWidgetId | null;
                    if (droppedId && droppedId !== item.id) {
                      updateLayout((prev) => swapWidgetsAdaptively(prev, droppedId, item.id));
                    }
                    setDraggingWidgetId(null);
                    setDragOverTarget(null);
                  }}
                  className={`${COL_SPAN_CLASS[item.colSpan]} relative group flex flex-col transition-all ${
                    isDragging ? "opacity-45 scale-[0.99]" : ""
                  } ${
                    isDropTarget
                      ? "ring-2 ring-sky-500 ring-offset-2 rounded-[var(--pms-radius)]"
                      : isLayoutEditMode
                        ? "ring-1 ring-dashed ring-indigo-300 rounded-[var(--pms-radius)]"
                        : ""
                  }`}
                >
                  {/* Sürükle & Boyutlandır Üst Çubuğu */}
                  <div
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDraggingWidgetId(item.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", item.id);
                    }}
                    onDragEnd={() => {
                      setDraggingWidgetId(null);
                      setDragOverTarget(null);
                    }}
                    className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1 rounded-t-[var(--pms-radius)] border-x border-t border-slate-300 bg-slate-100/95 text-[10px] select-none cursor-grab active:cursor-grabbing transition-all ${
                      isLayoutEditMode
                        ? "opacity-100"
                        : "opacity-0 group-hover:opacity-100 h-0 py-0 overflow-hidden border-0 group-hover:h-auto group-hover:py-1 group-hover:border-x group-hover:border-t"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-extrabold text-slate-700">
                      <GripVertical className="w-3.5 h-3.5 text-slate-500" />
                      <span>{DASHBOARD_WIDGET_LABELS[item.id]}</span>
                      <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                        {item.colSpan}/12
                      </span>
                    </div>

                    {isLayoutEditMode && (
                      <div className="flex items-center gap-1">
                        {WIDGET_SPAN_OPTIONS.map((opt) => (
                          <button
                            key={opt.span}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSetWidgetSpan(item.id, opt.span);
                            }}
                            className={`px-1.5 py-0.5 rounded font-mono font-bold text-[9px] cursor-pointer transition-colors ${
                              item.colSpan === opt.span
                                ? "bg-indigo-600 text-white"
                                : "bg-white hover:bg-slate-200 text-slate-600 border border-slate-300"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-h-0">{renderWidgetBody(item.id)}</div>
                </div>
              );
            })}

            {/* SATIR SONUNDAKİ BOŞ ALAN ANALİZİ & OTOMATİK SIĞDIRMA DROP ALANI */}
            {draggingWidgetId && row.remainingCols >= 2 && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const key = `empty-${row.rowIndex}`;
                  if (dragOverTarget !== key) setDragOverTarget(key);
                }}
                onDragLeave={() => {
                  const key = `empty-${row.rowIndex}`;
                  if (dragOverTarget === key) setDragOverTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = (e.dataTransfer.getData("text/plain") ||
                    draggingWidgetId) as DashboardWidgetId | null;
                  if (droppedId) {
                    updateLayout((prev) =>
                      dropWidgetIntoEmptySpace(
                        prev,
                        droppedId,
                        row.insertAtIndex,
                        row.remainingCols as WidgetColSpan
                      )
                    );
                  }
                  setDraggingWidgetId(null);
                  setDragOverTarget(null);
                }}
                className={`${COL_SPAN_CLASS[row.remainingCols as WidgetColSpan]} min-h-[110px] rounded-[var(--pms-radius)] border-2 border-dashed flex flex-col items-center justify-center p-3 text-center transition-all ${
                  dragOverTarget === `empty-${row.rowIndex}`
                    ? "border-emerald-500 bg-emerald-50/90 text-emerald-800 scale-[1.01]"
                    : "border-sky-400/80 bg-sky-50/60 text-sky-700"
                }`}
              >
                <span className="font-extrabold text-xs">
                  Boş Alan ({row.remainingCols}/12 Sütun)
                </span>
                <span className="text-[10px] mt-1 opacity-85">
                  Buraya bırakırsanız widget bu alana sığacak şekilde yeniden boyutlanır ve sabitlenir
                </span>
              </div>
            )}
          </div>
        ))}

        {/* EN ALTTA YENİ TAM SATIR DROP ALANI */}
        {draggingWidgetId && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dragOverTarget !== "empty-bottom") setDragOverTarget("empty-bottom");
            }}
            onDragLeave={() => {
              if (dragOverTarget === "empty-bottom") setDragOverTarget(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const droppedId = (e.dataTransfer.getData("text/plain") ||
                draggingWidgetId) as DashboardWidgetId | null;
              if (droppedId) {
                updateLayout((prev) =>
                  dropWidgetIntoEmptySpace(prev, droppedId, prev.length, 12)
                );
              }
              setDraggingWidgetId(null);
              setDragOverTarget(null);
            }}
            className={`lg:col-span-12 min-h-[68px] rounded-[var(--pms-radius)] border-2 border-dashed flex items-center justify-center p-3 text-center transition-all ${
              dragOverTarget === "empty-bottom"
                ? "border-emerald-500 bg-emerald-50/90 text-emerald-800"
                : "border-slate-300 bg-slate-50/70 text-slate-500"
            }`}
          >
            <span className="font-bold text-[11px]">
              Yeni Satırda Tam Genişlik (12/12) Olarak En Alta Bırak
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
