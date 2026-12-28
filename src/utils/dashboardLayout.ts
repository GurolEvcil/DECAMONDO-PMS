export type DashboardWidgetId =
  | "kpi_summary"
  | "calendar_card"
  | "room_status"
  | "tcmb_rates"
  | "istanbul_weather"
  | "calculator"
  | "current_status"
  | "room_pie"
  | "maintenance_insights";

export type WidgetColSpan = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface DashboardWidgetLayoutItem {
  id: DashboardWidgetId;
  colSpan: WidgetColSpan;
}

export interface PackedDashboardRow {
  rowIndex: number;
  items: DashboardWidgetLayoutItem[];
  usedCols: number;
  remainingCols: number;
  /** Index in the flat layout array where a widget dropped into this row's empty space should be inserted. */
  insertAtIndex: number;
}

export const DASHBOARD_WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  kpi_summary: "Günlük KPI Özeti",
  calendar_card: "Tarih Kartı",
  room_status: "Oda Durum Özeti",
  tcmb_rates: "TCMB Döviz Kurları",
  istanbul_weather: "İstanbul Hava Durumu",
  calculator: "Hesap Makinesi",
  current_status: "Şimdiki Durum Tablosu",
  room_pie: "Oda Durumu Grafiği",
  maintenance_insights: "Bakım & Teknik Talepler",
};

export const WIDGET_SPAN_OPTIONS: { span: WidgetColSpan; label: string }[] = [
  { span: 3, label: "1/4" },
  { span: 4, label: "1/3" },
  { span: 6, label: "1/2" },
  { span: 8, label: "2/3" },
  { span: 9, label: "3/4" },
  { span: 12, label: "Tam" },
];

export const COL_SPAN_CLASS: Record<WidgetColSpan, string> = {
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  5: "lg:col-span-5",
  6: "lg:col-span-6",
  7: "lg:col-span-7",
  8: "lg:col-span-8",
  9: "lg:col-span-9",
  10: "lg:col-span-10",
  11: "lg:col-span-11",
  12: "lg:col-span-12",
};

export const DEFAULT_DASHBOARD_LAYOUT: DashboardWidgetLayoutItem[] = [
  { id: "kpi_summary", colSpan: 9 },
  { id: "calendar_card", colSpan: 3 },
  { id: "room_status", colSpan: 9 },
  { id: "tcmb_rates", colSpan: 3 },
  { id: "room_pie", colSpan: 12 },
  { id: "istanbul_weather", colSpan: 6 },
  { id: "calculator", colSpan: 6 },
  { id: "current_status", colSpan: 12 },
  { id: "maintenance_insights", colSpan: 12 },
];

const STORAGE_KEY = "decamondo_pms_dashboard_layout_v2";

function clampColSpan(val: unknown): WidgetColSpan {
  const num = Number(val);
  if (Number.isInteger(num) && num >= 2 && num <= 12) {
    return num as WidgetColSpan;
  }
  return 6;
}

export function loadDashboardLayout(): DashboardWidgetLayoutItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DASHBOARD_LAYOUT;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_DASHBOARD_LAYOUT;

    const validIds = new Set<DashboardWidgetId>(
      DEFAULT_DASHBOARD_LAYOUT.map((item) => item.id)
    );
    const seen = new Set<DashboardWidgetId>();
    const result: DashboardWidgetLayoutItem[] = [];

    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === "object" &&
        "id" in entry &&
        typeof entry.id === "string" &&
        validIds.has(entry.id as DashboardWidgetId) &&
        !seen.has(entry.id as DashboardWidgetId)
      ) {
        const id = entry.id as DashboardWidgetId;
        seen.add(id);
        result.push({
          id,
          colSpan: clampColSpan((entry as { colSpan?: unknown }).colSpan),
        });
      }
    }

    for (const def of DEFAULT_DASHBOARD_LAYOUT) {
      if (!seen.has(def.id)) {
        result.push(def);
      }
    }
    return result;
  } catch {
    return DEFAULT_DASHBOARD_LAYOUT;
  }
}

export function saveDashboardLayout(layout: DashboardWidgetLayoutItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Packs widgets into 12-column rows so empty trailing space in each row can be
 * analyzed and offered as an auto-fitting drop zone.
 */
export function packWidgetsIntoRows(
  items: DashboardWidgetLayoutItem[]
): PackedDashboardRow[] {
  const rows: PackedDashboardRow[] = [];
  let currentItems: DashboardWidgetLayoutItem[] = [];
  let currentCols = 0;
  let flatIndex = 0;

  for (const item of items) {
    if (currentItems.length > 0 && currentCols + item.colSpan > 12) {
      rows.push({
        rowIndex: rows.length,
        items: currentItems,
        usedCols: currentCols,
        remainingCols: Math.max(0, 12 - currentCols),
        insertAtIndex: flatIndex,
      });
      currentItems = [];
      currentCols = 0;
    }
    currentItems.push(item);
    currentCols += item.colSpan;
    flatIndex += 1;
  }

  if (currentItems.length > 0) {
    rows.push({
      rowIndex: rows.length,
      items: currentItems,
      usedCols: currentCols,
      remainingCols: Math.max(0, 12 - currentCols),
      insertAtIndex: flatIndex,
    });
  }

  return rows;
}

/**
 * Moves `draggedId` into an analyzed empty space at `insertAtIndex` and
 * resizes its `colSpan` to `fitSpan` so it fits the target area cleanly.
 */
export function dropWidgetIntoEmptySpace(
  items: DashboardWidgetLayoutItem[],
  draggedId: DashboardWidgetId,
  insertAtIndex: number,
  fitSpan: WidgetColSpan
): DashboardWidgetLayoutItem[] {
  const draggedIdx = items.findIndex((x) => x.id === draggedId);
  if (draggedIdx === -1) return items;

  const next = items.filter((x) => x.id !== draggedId);
  const adjustedIdx = draggedIdx < insertAtIndex ? insertAtIndex - 1 : insertAtIndex;
  const clampedIdx = Math.max(0, Math.min(next.length, adjustedIdx));

  next.splice(clampedIdx, 0, {
    id: draggedId,
    colSpan: clampColSpan(fitSpan),
  });
  return next;
}

/**
 * Swaps two widgets' positions AND adapts each widget's `colSpan` to the
 * slot it lands in so existing row proportions remain intact.
 */
export function swapWidgetsAdaptively(
  items: DashboardWidgetLayoutItem[],
  draggedId: DashboardWidgetId,
  targetId: DashboardWidgetId
): DashboardWidgetLayoutItem[] {
  if (draggedId === targetId) return items;
  const fromIdx = items.findIndex((x) => x.id === draggedId);
  const toIdx = items.findIndex((x) => x.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return items;

  const next = [...items];
  const fromItem = next[fromIdx];
  const toItem = next[toIdx];

  next[fromIdx] = { id: toItem.id, colSpan: fromItem.colSpan };
  next[toIdx] = { id: fromItem.id, colSpan: toItem.colSpan };
  return next;
}
