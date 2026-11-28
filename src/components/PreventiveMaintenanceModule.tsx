import React, { useMemo, useState } from "react";
import {
  Wrench,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Search,
  Trash2,
  X,
  Repeat,
} from "lucide-react";
import type { HotelRoom } from "../App";
import type {
  MaintenanceAssetType,
  MaintenanceStatus,
  MaintenanceTask,
} from "../types/pms";

interface PreventiveMaintenanceModuleProps {
  tasks: MaintenanceTask[];
  rooms: HotelRoom[];
  systemToday: string;
  formatTrDate: (iso: string) => string;
  onSaveTask: (
    task: Omit<MaintenanceTask, "createdAtMs">,
    isNew: boolean
  ) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const ASSET_TYPES: MaintenanceAssetType[] = [
  "KLİMA / HVAC",
  "TESİSAT / SU",
  "ELEKTRİK",
  "MOBİLYA / DOĞRAMA",
  "GENEL BİNA",
];

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export default function PreventiveMaintenanceModule({
  tasks,
  rooms,
  systemToday,
  formatTrDate,
  onSaveTask,
  onDeleteTask,
}: PreventiveMaintenanceModuleProps) {
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | MaintenanceStatus | "OVERDUE"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<MaintenanceTask | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [title, setTitle] = useState("");
  const [assetType, setAssetType] = useState<MaintenanceAssetType>("KLİMA / HVAC");
  const [roomNumber, setRoomNumber] = useState("");
  const [scheduleType, setScheduleType] = useState<"RECURRING" | "ONE_TIME">(
    "RECURRING"
  );
  const [frequencyDays, setFrequencyDays] = useState("30");
  const [dueDate, setDueDate] = useState(systemToday);
  const [vendorName, setVendorName] = useState("Otel Teknik Ekip");
  const [estimatedCostTl, setEstimatedCostTl] = useState("0");
  const [actualCostTl, setActualCostTl] = useState("0");
  const [oooLostNights, setOooLostNights] = useState("0");
  const [status, setStatus] = useState<MaintenanceStatus>("SCHEDULED");
  const [notes, setNotes] = useState("");

  const oooRooms = useMemo(
    () => rooms.filter((r) => r.physicalStatus === "OUT_OF_ORDER"),
    [rooms]
  );

  const stats = useMemo(() => {
    const overdue = tasks.filter(
      (t) => t.status !== "COMPLETED" && t.dueDate < systemToday
    ).length;
    const open = tasks.filter((t) => t.status !== "COMPLETED").length;
    const totalActualCost = tasks.reduce(
      (sum, t) => sum + (Number(t.actualCostTl) || 0),
      0
    );
    const totalLostNights =
      tasks.reduce((sum, t) => sum + (Number(t.oooLostNights) || 0), 0) +
      oooRooms.length;
    return { overdue, open, totalActualCost, totalLostNights };
  }, [tasks, systemToday, oooRooms.length]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return [...tasks]
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .filter((t) => {
        if (statusFilter === "OVERDUE") {
          if (t.status === "COMPLETED" || t.dueDate >= systemToday) return false;
        } else if (statusFilter !== "ALL" && t.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [t.title, t.assetType, t.roomNumber, t.vendorName, t.notes]
          .join(" ")
          .toLocaleLowerCase("tr-TR")
          .includes(q);
      });
  }, [tasks, statusFilter, searchQuery, systemToday]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle("");
    setAssetType("KLİMA / HVAC");
    setRoomNumber("");
    setScheduleType("RECURRING");
    setFrequencyDays("30");
    setDueDate(systemToday);
    setVendorName("Otel Teknik Ekip");
    setEstimatedCostTl("0");
    setActualCostTl("0");
    setOooLostNights("0");
    setStatus("SCHEDULED");
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (t: MaintenanceTask) => {
    setEditingTask(t);
    setTitle(t.title);
    setAssetType(t.assetType);
    setRoomNumber(t.roomNumber);
    setScheduleType(t.scheduleType);
    setFrequencyDays(String(t.frequencyDays || 30));
    setDueDate(t.dueDate);
    setVendorName(t.vendorName);
    setEstimatedCostTl(String(t.estimatedCostTl || 0));
    setActualCostTl(String(t.actualCostTl || 0));
    setOooLostNights(String(t.oooLostNights || 0));
    setStatus(t.status);
    setNotes(t.notes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !title.trim()) return;
    setIsSaving(true);
    try {
      const id =
        editingTask?.id ||
        `MNT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      await onSaveTask(
        {
          id,
          title: title.trim(),
          assetType,
          roomNumber: roomNumber.trim(),
          scheduleType,
          frequencyDays: Math.max(1, Number(frequencyDays) || 30),
          dueDate: dueDate || systemToday,
          lastCompletedDate:
            status === "COMPLETED" ? systemToday : editingTask?.lastCompletedDate || "",
          vendorName: vendorName.trim(),
          estimatedCostTl: Math.max(0, Number(estimatedCostTl) || 0),
          actualCostTl: Math.max(0, Number(actualCostTl) || 0),
          status,
          notes: notes.trim(),
          oooLostNights: Math.max(0, Number(oooLostNights) || 0),
          completedBy:
            status === "COMPLETED" ? "Teknik Ekip" : editingTask?.completedBy || "",
        },
        !editingTask
      );
      setModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCompleteTask = async (task: MaintenanceTask) => {
    if (task.scheduleType === "RECURRING") {
      const nextDue = addDays(
        systemToday,
        Math.max(1, Number(task.frequencyDays) || 30)
      );
      await onSaveTask(
        {
          ...task,
          lastCompletedDate: systemToday,
          dueDate: nextDue,
          status: "SCHEDULED",
          completedBy: "Teknik Ekip",
        },
        false
      );
    } else {
      await onSaveTask(
        {
          ...task,
          lastCompletedDate: systemToday,
          status: "COMPLETED",
          completedBy: "Teknik Ekip",
        },
        false
      );
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] mx-auto w-full">
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-slate-900 text-amber-400">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              ÖNLEYİCİ TEKNİK BAKIM &amp; MÜHENDİSLİK KAYITLARI
            </h1>
            <p className="text-xs text-slate-500">
              Periyodik bakım takvimi, dış servis maliyetleri, HVAC/tesisat kontrolleri ve OOO kayıp oda-gece analizi
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Bakım Planı / Kayıt</span>
        </button>
      </div>

      {/* KPI Satırı */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Geciken Bakımlar</div>
          <div className="text-xl font-extrabold text-rose-700 font-mono tabular-nums mt-0.5">
            {stats.overdue}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Aktif Planlı Görevler</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
            {stats.open}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">OOO Kayıp Oda-Gece</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-0.5">
            {stats.totalLostNights} Gece
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Gerçekleşen Bakım Maliyeti</div>
          <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-0.5">
            {stats.totalActualCost.toLocaleString("tr-TR")} TL
          </div>
        </div>
      </div>

      {/* Şu An OOO Olan Odalar Özeti */}
      {oooRooms.length > 0 && (
        <div className="p-3 rounded-[var(--pms-radius)] bg-slate-900 text-white text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Şu Anda Out Of Order (OOO) Statüsündeki Odalar ({oooRooms.length}):</span>
          </div>
          <div className="flex flex-wrap gap-3 font-mono text-[11px] text-amber-200">
            {oooRooms.map((r) => (
              <span key={r.roomNumber}>
                Oda {r.roomNumber}
                {r.physicalStatusReason ? ` (${r.physicalStatusReason})` : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filtre & Arama */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "ALL", label: `Tümü (${tasks.length})` },
              { id: "OVERDUE", label: `Geciken (${stats.overdue})` },
              { id: "SCHEDULED", label: "Planlı" },
              { id: "IN_PROGRESS", label: "Devam Ediyor" },
              { id: "COMPLETED", label: "Tamamlandı" },
            ] as { id: "ALL" | MaintenanceStatus | "OVERDUE"; label: string }[]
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
            placeholder="Görev, oda, ekipman veya servis firması..."
            className="pl-8 pr-3 py-1.5 w-72 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-slate-700"
          />
        </div>
      </div>

      {/* Tablo */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Bakım Görevi &amp; Ekipman</th>
                <th className="py-2.5 px-3">Alan / Oda</th>
                <th className="py-2.5 px-3">Plan &amp; Termin Tarihi</th>
                <th className="py-2.5 px-3">Servis / Firma</th>
                <th className="py-2.5 px-3 text-right">Maliyet / Kayıp</th>
                <th className="py-2.5 px-3">Durum</th>
                <th className="py-2.5 px-3 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Kayıtlı önleyici bakım görevi bulunmuyor.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((t) => {
                  const isOverdue = t.status !== "COMPLETED" && t.dueDate < systemToday;
                  return (
                    <tr
                      key={t.id}
                      className={isOverdue ? "bg-rose-50/40" : "hover:bg-slate-50"}
                    >
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.assetType}
                          {t.notes ? ` · ${t.notes}` : ""}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {t.roomNumber ? `Oda ${t.roomNumber}` : "Genel Tesis"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div
                          className={`font-mono font-bold ${
                            isOverdue ? "text-rose-700" : "text-slate-800"
                          }`}
                        >
                          {formatTrDate(t.dueDate)}
                          {isOverdue ? " (Gecikti)" : ""}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          {t.scheduleType === "RECURRING" ? (
                            <>
                              <Repeat className="w-3 h-3" />
                              <span>Her {t.frequencyDays} günde bir</span>
                            </>
                          ) : (
                            <span>Tek seferlik</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{t.vendorName || "—"}</div>
                        {t.lastCompletedDate && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Son: {formatTrDate(t.lastCompletedDate)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {(t.actualCostTl || t.estimatedCostTl || 0).toLocaleString(
                            "tr-TR"
                          )}{" "}
                          TL
                        </div>
                        {t.oooLostNights > 0 && (
                          <div className="text-[11px] text-amber-700 font-bold">
                            {t.oooLostNights} OOO gece
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                        <span
                          className={
                            t.status === "COMPLETED"
                              ? "text-emerald-700"
                              : t.status === "IN_PROGRESS"
                                ? "text-sky-700"
                                : isOverdue
                                  ? "text-rose-700"
                                  : "text-slate-700"
                          }
                        >
                          {t.status === "COMPLETED"
                            ? "Tamamlandı"
                            : t.status === "IN_PROGRESS"
                              ? "Devam Ediyor"
                              : "Planlı"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {t.status !== "COMPLETED" && (
                            <button
                              type="button"
                              onClick={() => void handleCompleteTask(t)}
                              title={
                                t.scheduleType === "RECURRING"
                                  ? "Tamamla ve bir sonraki periyoda ilerlet"
                                  : "Tamamlandı olarak kapat"
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>
                                {t.scheduleType === "RECURRING"
                                  ? "Bakımı Tamamla"
                                  : "Tamamla"}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                          >
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteTask(t.id)}
                            className="p-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                            title="Sil"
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
                {editingTask ? "Bakım Görevini Düzenle" : "Yeni Önleyici Bakım Görevi"}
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
                  <label className="font-bold text-slate-700 block mb-1">Görev Başlığı *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Örn: Klima Filtre & Gaz Kontrolü"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Sistem / Ekipman</label>
                  <select
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as MaintenanceAssetType)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    {ASSET_TYPES.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Oda / Alan</label>
                  <select
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono font-bold"
                  >
                    <option value="">Genel Tesis</option>
                    {rooms.map((rm) => (
                      <option key={rm.roomNumber} value={rm.roomNumber}>
                        Oda {rm.roomNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Periyot Tipi</label>
                  <select
                    value={scheduleType}
                    onChange={(e) =>
                      setScheduleType(e.target.value as "RECURRING" | "ONE_TIME")
                    }
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="RECURRING">Periyodik</option>
                    <option value="ONE_TIME">Tek Seferlik</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Periyot (Gün)
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={scheduleType === "ONE_TIME"}
                    value={frequencyDays}
                    onChange={(e) => setFrequencyDays(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Planlı Tarih</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Servis / Firma</label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Durum</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-bold"
                  >
                    <option value="SCHEDULED">Planlı</option>
                    <option value="IN_PROGRESS">Devam Ediyor</option>
                    <option value="COMPLETED">Tamamlandı</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Tahmini Maliyet (TL)</label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedCostTl}
                    onChange={(e) => setEstimatedCostTl(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Gerçekleşen (TL)</label>
                  <input
                    type="number"
                    min={0}
                    value={actualCostTl}
                    onChange={(e) => setActualCostTl(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">OOO Kayıp Gece</label>
                  <input
                    type="number"
                    min={0}
                    value={oooLostNights}
                    onChange={(e) => setOooLostNights(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Teknik Notlar</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  className="px-5 py-2 rounded bg-slate-900 hover:bg-slate-800 text-white font-extrabold cursor-pointer disabled:opacity-50"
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
