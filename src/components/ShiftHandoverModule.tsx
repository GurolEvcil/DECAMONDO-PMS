import React, { useMemo, useState } from "react";
import { ClipboardList, Printer, Building2, Coins, Save, StickyNote } from "lucide-react";
import type { HotelRoom, Reservation, RoomCategory, UserRole } from "../App";
import type { ShiftNoteItem, ShiftReconciliationRecord } from "../types/pms";

export interface ShiftHandoverModuleProps {
  systemToday: string;
  currentUser: { email?: string | null } | null;
  currentUserRole: UserRole;
  rooms: HotelRoom[];
  reservations: Reservation[];
  categories: RoomCategory[];
  roomRequests: Record<string, { teknik: string; hk: string; resepsiyon: string }>;
  formatTrDate: (iso: string) => string;
  reconciliations?: ShiftReconciliationRecord[];
  onSaveReconciliation?: (
    rec: Omit<ShiftReconciliationRecord, "createdAtMs">
  ) => Promise<void>;
  shiftNotesList?: ShiftNoteItem[];
  onAddShiftNote?: (roomNumber: string, note: string) => Promise<void>;
  onToggleShiftNoteCompleted?: (noteId: string, completed: boolean) => Promise<void>;
}

export default function ShiftHandoverModule({
  systemToday,
  currentUser,
  currentUserRole,
  rooms,
  reservations,
  categories,
  roomRequests,
  formatTrDate,
  reconciliations = [],
  onSaveReconciliation,
  shiftNotesList = [],
  onAddShiftNote,
  onToggleShiftNoteCompleted,
}: ShiftHandoverModuleProps) {
  const [noteRoomInput, setNoteRoomInput] = useState("");
  const [noteTextInput, setNoteTextInput] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);

  const activeShiftNotes = useMemo(
    () => shiftNotesList.filter((n) => !n.archivedAtDate),
    [shiftNotesList]
  );

  const handleSubmitNewNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddShiftNote || isSavingNote || !noteTextInput.trim()) return;
    setIsSavingNote(true);
    try {
      await onAddShiftNote(noteRoomInput, noteTextInput);
      setNoteRoomInput("");
      setNoteTextInput("");
    } finally {
      setIsSavingNote(false);
    }
  };
  const [shiftNotes, setShiftNotes] = useState<string>(
    "1. Sabah vardiyası sorunsuz devralındı.\n2. Kahvaltı salonu operasyonu tamamlandı.\n3. Bekleyen teknik arızalar housekeeping ve teknik ekibe iletildi."
  );

  // Expected collections on systemToday in TRY, EUR, USD
  const expectedTotals = useMemo(() => {
    let tryTotal = 0;
    let eurTotal = 0;
    let usdTotal = 0;
    const todayTr = formatTrDate(systemToday);

    reservations.forEach((r) => {
      if (r.lifecycle === "CANCELLED") return;
      if (
        r.checkInPayment &&
        (r.checkInPayment.lockedDate === systemToday ||
          r.checkIn === systemToday ||
          (r.checkInPayment.savedAt && r.checkInPayment.savedAt.includes(todayTr)))
      ) {
        if (r.checkInPayment.currency === "EUR") {
          eurTotal += r.checkInPayment.amount;
        } else if (r.checkInPayment.currency === "USD") {
          usdTotal += r.checkInPayment.amount;
        } else {
          tryTotal += r.checkInPayment.amount;
        }
      }
      (r.extraCharges || []).forEach((c) => {
        if (!c.isPayment || c.voided) return;
        const postedMatchesToday =
          c.postedAt.includes(systemToday) || c.postedAt.includes(todayTr);
        if (postedMatchesToday) {
          tryTotal += Math.abs(c.amount);
        }
      });
    });

    return {
      tryTotal: Number(tryTotal.toFixed(2)),
      eurTotal: Number(eurTotal.toFixed(2)),
      usdTotal: Number(usdTotal.toFixed(2)),
    };
  }, [reservations, systemToday, formatTrDate]);

  const [shiftName, setShiftName] = useState<string>("Sabah Vardiyası (08:00–16:00)");
  const [countedTryInput, setCountedTryInput] = useState<string>(() =>
    String(expectedTotals.tryTotal)
  );
  const [countedEurInput, setCountedEurInput] = useState<string>(() =>
    String(expectedTotals.eurTotal)
  );
  const [countedUsdInput, setCountedUsdInput] = useState<string>(() =>
    String(expectedTotals.usdTotal)
  );
  const [varianceNote, setVarianceNote] = useState<string>("");
  const [isSavingRec, setIsSavingRec] = useState(false);

  const countedTry = Number(countedTryInput) || 0;
  const countedEur = Number(countedEurInput) || 0;
  const countedUsd = Number(countedUsdInput) || 0;
  const diffTry = Number((countedTry - expectedTotals.tryTotal).toFixed(2));
  const diffEur = Number((countedEur - expectedTotals.eurTotal).toFixed(2));
  const diffUsd = Number((countedUsd - expectedTotals.usdTotal).toFixed(2));

  const handleSaveCashReconciliation = async () => {
    if (!onSaveReconciliation || isSavingRec) return;
    setIsSavingRec(true);
    try {
      await onSaveReconciliation({
        id: `REC-${systemToday}-${Date.now()}`,
        businessDate: systemToday,
        shiftName,
        operator: currentUser?.email || currentUserRole,
        expectedTry: expectedTotals.tryTotal,
        countedTry,
        expectedEur: expectedTotals.eurTotal,
        countedEur,
        expectedUsd: expectedTotals.usdTotal,
        countedUsd,
        varianceNote: varianceNote.trim(),
        savedAt: new Date().toLocaleTimeString("tr-TR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } finally {
      setIsSavingRec(false);
    }
  };

  const getCategoryName = (catId: string) =>
    categories.find((c) => c.id === catId)?.name || catId;

  // Arrivals for today
  const arrivalsToday = reservations.filter(
    (r) => r.checkIn === systemToday && r.lifecycle !== "CANCELLED" && r.lifecycle !== "CHECKED_OUT" && r.lifecycle !== "PAST"
  );

  // Due Outs for today
  const dueOutsToday = reservations.filter(
    (r) => r.checkOut <= systemToday && r.lifecycle === "INHOUSE"
  );

  // Inhouse guests
  const inhouseGuests = reservations.filter((r) => r.lifecycle === "INHOUSE");

  // Dirty rooms
  const dirtyRooms = rooms.filter((r) => r.isDirty);

  // Technical / HK requests
  const pendingRequests = Object.entries(roomRequests)
    .filter(([, reqs]) => Boolean(reqs?.teknik || reqs?.hk || reqs?.resepsiyon))
    .map(([roomNum, reqs]) => ({ roomNum, ...reqs }));

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col gap-6 max-w-[1440px] mx-auto w-full pb-12 font-sans">
      {/* Üst Eylem Çubuğu (Print/PDF) — Yazdırma sırasında gizlenir */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-700 border border-indigo-300">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-950 tracking-wide uppercase">
              VARDİYA DEVİR RAPORU (SHIFT HANDOVER)
            </h1>
            <p className="text-xs text-slate-500">
              Tüm girişler, çıkışlar, konaklayanlar ve teknik/kat hizmetleri görev notlarının yazdırılabilir özeti
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrint}
          className="flex items-center gap-2 px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-sm cursor-pointer transition"
        >
          <Printer className="w-4 h-4" />
          <span>YAZDIR / PDF OLARAK KAYDET</span>
        </button>
      </div>

      {/* İLK GÖRÜLECEK KISIM: NOTLAR (EXCEL BENZERİ TABLO FORMATI) */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-300 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StickyNote className="w-4 h-4 text-amber-600" />
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              NOTLAR ({activeShiftNotes.filter((n) => !n.completed).length} Aktif / {activeShiftNotes.length} Toplam)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Tamamlanan notlar End of Day yapıldığında arşive taşınır.
          </span>
        </div>

        {/* Excel Tablo Üst Giriş Başlığı: ODA NO + NOT + OK */}
        <form
          onSubmit={(e) => void handleSubmitNewNote(e)}
          className="p-2.5 bg-sky-50/60 border-b border-slate-300 flex flex-wrap items-center gap-2 no-print"
        >
          <div className="flex items-center gap-1.5">
            <label htmlFor="shift-note-room" className="text-[11px] font-extrabold text-slate-700 whitespace-nowrap">
              ODA NO:
            </label>
            <input
              id="shift-note-room"
              type="text"
              value={noteRoomInput}
              onChange={(e) => setNoteRoomInput(e.target.value)}
              placeholder="Örn: 4101"
              className="w-24 px-2 py-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded-none focus:outline-none focus:border-sky-600"
            />
          </div>

          <input
            type="text"
            value={noteTextInput}
            onChange={(e) => setNoteTextInput(e.target.value)}
            placeholder="Gün içi personel notunu buraya yazın..."
            className="flex-1 min-w-[220px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-none focus:outline-none focus:border-sky-600"
          />

          <button
            type="submit"
            disabled={isSavingNote || !noteTextInput.trim()}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-none border border-emerald-700 cursor-pointer"
          >
            {isSavingNote ? "..." : "OK"}
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-200/80 text-slate-700 text-[11px] font-extrabold uppercase">
                <th className="border border-slate-300 px-3 py-2 w-24">ODA NO</th>
                <th className="border border-slate-300 px-3 py-2 w-48">MİSAFİR İSMİ</th>
                <th className="border border-slate-300 px-3 py-2">ALINAN NOT</th>
                <th className="border border-slate-300 px-3 py-2 w-40">EKLEYEN / SAAT</th>
                <th className="border border-slate-300 px-3 py-2 w-32 text-center">TAMAMLANDI</th>
              </tr>
            </thead>
            <tbody>
              {activeShiftNotes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-3 py-5 text-center text-slate-400 italic">
                    Henüz aktif vardiya notu bulunmuyor.
                  </td>
                </tr>
              ) : (
                activeShiftNotes.map((item) => (
                  <tr
                    key={item.id}
                    className={
                      item.completed
                        ? "bg-slate-100 text-slate-400 opacity-65"
                        : "bg-white text-slate-900 hover:bg-amber-50/40"
                    }
                  >
                    <td className={`border border-slate-300 px-3 py-2 font-mono font-extrabold whitespace-nowrap ${item.completed ? "line-through" : ""}`}>
                      {item.roomNumber}
                    </td>
                    <td className={`border border-slate-300 px-3 py-2 font-semibold whitespace-nowrap ${item.completed ? "line-through" : ""}`}>
                      {item.guestName || "—"}
                    </td>
                    <td className={`border border-slate-300 px-3 py-2 ${item.completed ? "line-through" : ""}`}>
                      {item.note}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-[10px] font-mono whitespace-nowrap">
                      {item.createdBy} · {item.createdAt}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-center">
                      <label className="inline-flex items-center justify-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={(e) => {
                            if (onToggleShiftNoteCompleted) {
                              void onToggleShiftNoteCompleted(item.id, e.target.checked);
                            }
                          }}
                          className="w-4 h-4 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span className="text-[10px] font-extrabold tracking-wide">
                          TAMAMLANDI
                        </span>
                      </label>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* İnteraktif Vardiya Kasa Mutabakatı & Devir Notu Düzenleyici (Yazdırmada gizli) */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 shadow-xs flex flex-col gap-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-emerald-600" />
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Vardiya Kasa Mutabakatı (Cash Drawer &amp; POS Reconciliation)
            </h2>
          </div>
          <select
            aria-label="Vardiya seçimi"
            value={shiftName}
            onChange={(e) => setShiftName(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="Sabah Vardiyası (08:00–16:00)">Sabah Vardiyası (08:00–16:00)</option>
            <option value="Akşam Vardiyası (16:00–00:00)">Akşam Vardiyası (16:00–00:00)</option>
            <option value="Gece Vardiyası (00:00–08:00)">Gece Vardiyası (00:00–08:00)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              label: "TL Kasa / POS",
              unit: "TL",
              expected: expectedTotals.tryTotal,
              countedStr: countedTryInput,
              setCountedStr: setCountedTryInput,
              diff: diffTry,
            },
            {
              label: "EUR Kasa",
              unit: "€",
              expected: expectedTotals.eurTotal,
              countedStr: countedEurInput,
              setCountedStr: setCountedEurInput,
              diff: diffEur,
            },
            {
              label: "USD Kasa",
              unit: "$",
              expected: expectedTotals.usdTotal,
              countedStr: countedUsdInput,
              setCountedStr: setCountedUsdInput,
              diff: diffUsd,
            },
          ].map((c) => (
            <div
              key={c.label}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{c.label}</span>
                <span
                  className={`text-[11px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded ${
                    Math.abs(c.diff) < 0.01
                      ? "bg-emerald-100 text-emerald-800"
                      : c.diff > 0
                        ? "bg-sky-100 text-sky-800"
                        : "bg-rose-100 text-rose-800"
                  }`}
                >
                  Fark: {c.diff >= 0 ? "+" : ""}
                  {c.diff.toLocaleString("tr-TR")} {c.unit}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>Sistem Beklenen:</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {c.expected.toLocaleString("tr-TR")} {c.unit}
                </span>
              </div>
              <label className="flex items-center justify-between gap-2 text-[11px] text-slate-700">
                <span>Fiziki Sayılan:</span>
                <input
                  type="number"
                  step="0.01"
                  value={c.countedStr}
                  onChange={(e) => c.setCountedStr(e.target.value)}
                  className="w-28 px-2 py-1 rounded border border-slate-300 bg-white text-right font-mono font-bold text-slate-900 text-xs"
                />
              </label>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 flex flex-col gap-1">
            <label className="text-[11px] font-bold text-slate-700">
              Kasa Fark Açıklaması / Mutabakat Notu
            </label>
            <input
              type="text"
              value={varianceNote}
              onChange={(e) => setVarianceNote(e.target.value)}
              placeholder="Fark yoksa boş bırakılabilir veya kasa teslim notu..."
              className="px-3 py-2 rounded border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>
          <div className="md:col-span-5 flex flex-col gap-1">
            <label className="text-[11px] font-bold text-slate-700">
              Vardiya Devir Notları (Rapor Altına Yazdırılır)
            </label>
            <input
              type="text"
              value={shiftNotes.replace(/\n/g, " · ")}
              onChange={(e) => setShiftNotes(e.target.value)}
              className="px-3 py-2 rounded border border-slate-300 bg-white text-xs text-slate-900"
            />
          </div>
          <div className="md:col-span-2 flex justify-end">
            {onSaveReconciliation && (
              <button
                type="button"
                disabled={isSavingRec}
                onClick={() => void handleSaveCashReconciliation()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingRec ? "Kaydediliyor..." : "Kasayı Kapat"}</span>
              </button>
            )}
          </div>
        </div>

        {reconciliations.length > 0 && (
          <div className="pt-2 border-t border-slate-200 flex flex-col gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 uppercase">
              Kaydedilmiş Son Kasa Mutabakatları ({reconciliations.length})
            </span>
            <div className="flex flex-wrap gap-2">
              {reconciliations.slice(0, 4).map((rec) => (
                <div
                  key={rec.id}
                  className="px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-700"
                >
                  <b className="text-slate-900">{rec.shiftName.split(" ")[0]}</b> ·{" "}
                  {formatTrDate(rec.businessDate)} {rec.savedAt} · TL:{" "}
                  {rec.countedTry.toLocaleString("tr-TR")} | €:{rec.countedEur} | $:{rec.countedUsd}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Yazdırılacak / PDF Rapor Alanı */}
      <div className="bg-white rounded-xl border border-slate-300 p-8 shadow-md flex flex-col gap-6 print:border-none print:shadow-none print:p-0">
        {/* Rapor Başlığı */}
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-slate-900 text-white rounded-lg">
              <Building2 className="w-6 h-6 text-sky-400" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-950 tracking-wider flex items-center gap-2.5"><span>DeCamondo Bosphorus Hotel PMS</span><img src="/decamondo-logo.png" alt="DeCamondo Logo" className="h-7 w-auto object-contain" /></h2>
              <p className="text-xs font-bold text-slate-600">
                REsepsiyon &amp; Vardiya Devir Teslim Raporu (Shift Handover Report)
              </p>
            </div>
          </div>
          <div className="text-right text-xs font-mono text-slate-700 flex flex-col gap-1">
            <div>İşlem Tarihi: <strong className="text-slate-950">{formatTrDate(systemToday)}</strong></div>
            <div>Rapor Saati: <strong className="text-slate-950">{new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</strong></div>
            <div>Vardiya Yetkilisi: <strong className="text-slate-950">{currentUser?.email || "Personel"} ({currentUserRole})</strong></div>
          </div>
        </div>

        {/* 1. Özet İstatistik Kartları */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Bugün Giriş (Arrivals)</span>
            <span className="text-xl font-black text-slate-900 font-mono">{arrivalsToday.length} Oda</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Bugün Çıkış (Due Outs)</span>
            <span className="text-xl font-black text-amber-700 font-mono">{dueOutsToday.length} Oda</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Aktif Konaklama (Inhouse)</span>
            <span className="text-xl font-black text-sky-700 font-mono">{inhouseGuests.length} Oda</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase">Kirli / Bakımda Oda</span>
            <span className="text-xl font-black text-rose-700 font-mono">{dirtyRooms.length} Oda</span>
          </div>
        </div>

        {/* 2. Bugün Giriş Yapacaklar (Arrivals) */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide bg-slate-100 p-2 rounded border border-slate-200">
            1. Bugün Giriş Yapacaklar (Arrivals) ({arrivalsToday.length})
          </h3>
          {arrivalsToday.length === 0 ? (
            <p className="text-xs text-slate-500 italic p-2">Bugün için beklenen giriş bulunmuyor.</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="p-2 border-r border-slate-200">Rez. Kodu</th>
                  <th className="p-2 border-r border-slate-200">Oda No</th>
                  <th className="p-2 border-r border-slate-200">Misafir Adı</th>
                  <th className="p-2 border-r border-slate-200">Oda Tipi</th>
                  <th className="p-2 border-r border-slate-200">Konaklama</th>
                  <th className="p-2">Durum</th>
                </tr>
              </thead>
              <tbody>
                {arrivalsToday.map((r) => (
                  <tr key={r.id} className="border-b border-slate-200">
                    <td className="p-2 font-mono font-bold border-r border-slate-200">{r.resCode}</td>
                    <td className="p-2 font-mono font-bold border-r border-slate-200">{r.roomNumber || "Atanmadı"}</td>
                    <td className="p-2 font-bold border-r border-slate-200">{r.firstName} {r.lastName}</td>
                    <td className="p-2 border-r border-slate-200">{getCategoryName(r.categoryId)}</td>
                    <td className="p-2 font-mono border-r border-slate-200">{formatTrDate(r.checkIn)} – {formatTrDate(r.checkOut)} ({r.nights} Gece)</td>
                    <td className="p-2 font-bold">
                      {r.lifecycle === "INHOUSE" ? (
                        <span className="text-emerald-700">Check-In Yapıldı</span>
                      ) : (
                        <span className="text-sky-700">Bekleniyor</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* 3. Bugün Çıkış Yapacaklar (Due Outs) */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide bg-slate-100 p-2 rounded border border-slate-200">
            2. Bugün Çıkış Yapacaklar (Due Outs) ({dueOutsToday.length})
          </h3>
          {dueOutsToday.length === 0 ? (
            <p className="text-xs text-slate-500 italic p-2">Bugün için çıkış yapacak misafir bulunmuyor.</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="p-2 border-r border-slate-200">Rez. Kodu</th>
                  <th className="p-2 border-r border-slate-200">Oda No</th>
                  <th className="p-2 border-r border-slate-200">Misafir Adı</th>
                  <th className="p-2 border-r border-slate-200">Oda Tipi</th>
                  <th className="p-2 border-r border-slate-200">Çıkış Tarihi</th>
                  <th className="p-2">Bakiye</th>
                </tr>
              </thead>
              <tbody>
                {dueOutsToday.map((r) => (
                  <tr key={r.id} className="border-b border-slate-200">
                    <td className="p-2 font-mono font-bold border-r border-slate-200">{r.resCode}</td>
                    <td className="p-2 font-mono font-bold border-r border-slate-200">{r.roomNumber || "—"}</td>
                    <td className="p-2 font-bold border-r border-slate-200">{r.firstName} {r.lastName}</td>
                    <td className="p-2 border-r border-slate-200">{getCategoryName(r.categoryId)}</td>
                    <td className="p-2 font-mono border-r border-slate-200">{formatTrDate(r.checkOut)}</td>
                    <td className="p-2 font-mono font-bold text-slate-800">
                      {r.totalAmount - (r.paidAmount + (r.checkInPayment?.tlAmount || 0))} TL
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* 4. Bekleyen Teknik ve Kat Hizmetleri Notları */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide bg-slate-100 p-2 rounded border border-slate-200">
            3. Teknik ve Kat Hizmetleri Görev / Arıza Notları ({pendingRequests.length})
          </h3>
          {pendingRequests.length === 0 ? (
            <p className="text-xs text-slate-500 italic p-2">Bekleyen arıza veya özel housekeeping notu bulunmuyor.</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="p-2 border-r border-slate-200 w-20">Oda No</th>
                  <th className="p-2 border-r border-slate-200 w-32">Birim / Departman</th>
                  <th className="p-2">Açıklama / Not</th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map((item) => (
                  <React.Fragment key={item.roomNum}>
                    {item.teknik && (
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-mono font-bold border-r border-slate-200">Oda {item.roomNum}</td>
                        <td className="p-2 font-bold text-rose-800 border-r border-slate-200">Teknik Servis</td>
                        <td className="p-2 font-medium">{item.teknik}</td>
                      </tr>
                    )}
                    {item.hk && (
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-mono font-bold border-r border-slate-200">Oda {item.roomNum}</td>
                        <td className="p-2 font-bold text-amber-800 border-r border-slate-200">Kat Hizmetleri (HK)</td>
                        <td className="p-2 font-medium">{item.hk}</td>
                      </tr>
                    )}
                    {item.resepsiyon && (
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-mono font-bold border-r border-slate-200">Oda {item.roomNum}</td>
                        <td className="p-2 font-bold text-sky-800 border-r border-slate-200">Resepsiyon</td>
                        <td className="p-2 font-medium">{item.resepsiyon}</td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* 5. Vardiya Kasa Mutabakat Özeti & Devir Notları */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide bg-slate-100 p-2 rounded border border-slate-200">
            4. Kasa Mutabakat Özeti ({shiftName})
          </h3>
          <table className="w-full text-left text-xs border-collapse border border-slate-200">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200 font-bold">
                <th className="p-2 border-r border-slate-200">Para Birimi</th>
                <th className="p-2 border-r border-slate-200 text-right">Sistem Beklenen</th>
                <th className="p-2 border-r border-slate-200 text-right">Fiziki Sayılan</th>
                <th className="p-2 text-right">Fark (Variance)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200 font-mono">
                <td className="p-2 border-r border-slate-200 font-bold">TRY (TL)</td>
                <td className="p-2 border-r border-slate-200 text-right">{expectedTotals.tryTotal.toLocaleString("tr-TR")} TL</td>
                <td className="p-2 border-r border-slate-200 text-right font-bold">{countedTry.toLocaleString("tr-TR")} TL</td>
                <td className="p-2 text-right font-bold">{diffTry >= 0 ? "+" : ""}{diffTry.toLocaleString("tr-TR")} TL</td>
              </tr>
              <tr className="border-b border-slate-200 font-mono">
                <td className="p-2 border-r border-slate-200 font-bold">EUR (€)</td>
                <td className="p-2 border-r border-slate-200 text-right">{expectedTotals.eurTotal.toLocaleString("tr-TR")} €</td>
                <td className="p-2 border-r border-slate-200 text-right font-bold">{countedEur.toLocaleString("tr-TR")} €</td>
                <td className="p-2 text-right font-bold">{diffEur >= 0 ? "+" : ""}{diffEur.toLocaleString("tr-TR")} €</td>
              </tr>
              <tr className="font-mono">
                <td className="p-2 border-r border-slate-200 font-bold">USD ($)</td>
                <td className="p-2 border-r border-slate-200 text-right">{expectedTotals.usdTotal.toLocaleString("tr-TR")} $</td>
                <td className="p-2 border-r border-slate-200 text-right font-bold">{countedUsd.toLocaleString("tr-TR")} $</td>
                <td className="p-2 text-right font-bold">{diffUsd >= 0 ? "+" : ""}{diffUsd.toLocaleString("tr-TR")} $</td>
              </tr>
            </tbody>
          </table>
          {varianceNote && (
            <p className="text-xs text-slate-700 font-medium px-2">
              <b>Kasa Fark / Mutabakat Notu:</b> {varianceNote}
            </p>
          )}
        </div>

        {/* 6. Vardiya Notları ve Devir Açıklaması */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide bg-slate-100 p-2 rounded border border-slate-200">
            5. Vardiya Devir Notları ve Açıklamalar
          </h3>
          <div className="p-3 rounded-lg border border-slate-300 bg-slate-50/50 text-xs whitespace-pre-line font-medium text-slate-800 min-h-[80px]">
            {shiftNotes}
          </div>
        </div>

        {/* 6. İmza Alanları */}
        <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-300 mt-4">
          <div className="flex flex-col gap-10">
            <div className="text-xs font-bold text-slate-700 uppercase">
              Görevi Devreden (Giden Vardiya):
            </div>
            <div className="flex flex-col gap-1">
              <div className="border-b border-slate-400 w-full h-8"></div>
              <span className="text-[11px] font-semibold text-slate-500">Ad Soyad / İmza</span>
            </div>
          </div>
          <div className="flex flex-col gap-10">
            <div className="text-xs font-bold text-slate-700 uppercase">
              Görevi Devralan (Gelen Vardiya):
            </div>
            <div className="flex flex-col gap-1">
              <div className="border-b border-slate-400 w-full h-8"></div>
              <span className="text-[11px] font-semibold text-slate-500">Ad Soyad / İmza</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
