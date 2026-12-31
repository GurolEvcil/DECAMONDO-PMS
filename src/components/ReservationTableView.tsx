import { getEffectiveReservationBalance } from "../utils/folioBalanceDisplay";
import { PAYMENT_BADGE_STYLES } from "../utils/pmsBootstrap";
import { isCheckedOutOrPast } from "../utils/reservationLifecycle";
import type { PmsControllerCtx } from "../hooks/useDecamondoPmsController";


import {
  Search,
  Eye,
  Layers,
  Check,
  LogIn,
  LogOut,
  BedDouble,
  StickyNote,
  CheckCircle2,
  Undo2,
  AlertCircle,
  Wrench,
  Filter,
  Ban,
  ShieldCheck,
  History,
  Lock,
  Receipt,
  AlertTriangle
} from "lucide-react";



import type { ChannelConnectionConfig, OtaWebhookEventLog, OtaProvider } from "../types/pms";
import {
  formatStayNightsLabel
} from "../types/pms";


// ============================================================================


import {
  useDecamondoPmsController
} from "../hooks/useDecamondoPmsController";
import {
  type PaymentStatus,
  type LockedExchangeRates,
  DEFAULT_EXCHANGE_RATES,
  PAYMENT_CURRENCY_LABELS,
  formatForeignCurrencyValue,
  type Reservation,
  formatTrDate,
  renderAccommodationTypeBadge
} from "../App";

export function ReservationTableView({ ctx }: { ctx: PmsControllerCtx }) {
  const {
    activeModule,
    activeRateType,
    dateFilter,
    dueOutPaymentInputs,
    exchangeRates,
    filteredTableRows,
    getCategoryName,
    handleBulkCheckOut,
    handleCheckIn,
    handleCheckOut,
    handleOpenCheckedOutOperationCard,
    handleUndoCheckIn,
    handleUndoCheckOut,
    isSubmittingBulkCheckOut,
    moduleCounts,
    onlyMultiRoom,
    openEarlyCheckOutModal,
    openRoomPhysicalStatusModal,
    pastStatusFilter,
    paymentFilter,
    ratesMeta,
    renderSortIcon,
    resolvedReservations,
    rooms,
    searchQuery,
    selectedDueOutIds,
    setDateFilter,
    setDueOutPaymentInputs,
    handleModuleChange,
    setGuestHistoryQuery,
    setHistoryStayModalRes,
    setOnlyMultiRoom,
    setPastStatusFilter,
    setPaymentFilter,
    setResModal,
    setSearchQuery,
    setSelectedDueOutIds,
    systemToday,
    toggleSort
  } = ctx;
  return (
    <>
        {/* ================================================================ */}
        {/* MODÜL 1, 2, 4: TABLO GÖRÜNÜMÜ (RESERVATION / ARRIVALS / DUE OUTS) */}
        {/* ================================================================ */}
        {["RESERVATION", "ARRIVALS", "DUE_OUTS", "CHECKED_OUT"].includes(
          activeModule
        ) && (
          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 shadow-xs flex flex-col overflow-hidden">
            {/* ARRIVALS — ÖZET KARTI (BEKLEYEN CHECK-İN VE TOPLAM BEKLENEN MİSAFİR) */}
            {activeModule === "ARRIVALS" && (() => {
              const totalExpected = resolvedReservations.filter(
                (r) => r.checkIn === systemToday && (r.lifecycle === "CONFIRMED" || r.lifecycle === "INHOUSE")
              ).length;
              const pendingCheckIns = moduleCounts.arrivalsPending;
              const checkedInToday = resolvedReservations.filter(
                (r) => r.checkIn === systemToday && r.lifecycle === "INHOUSE"
              ).length;

              return (
                <div className="px-4 py-3 bg-gradient-to-r from-sky-50 via-indigo-50/50 to-white border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-4 no-print">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shadow-xs shrink-0">
                      <LogIn className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-xs font-extrabold text-sky-950 uppercase tracking-wide">
                        Giriş Operasyon Özeti ({formatTrDate(systemToday)})
                      </h2>
                      <p className="text-[11px] text-slate-600 font-medium">
                        Bugün toplam <b>{totalExpected}</b> beklenen rezervasyon/misafir var.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1.5 bg-white border border-amber-200 rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                      <span className="text-xs font-bold text-amber-900">
                        Bekleyen Check-In: <b className="font-mono text-sm">{pendingCheckIns}</b>
                      </span>
                    </div>
                    <div className="px-3 py-1.5 bg-white border border-emerald-200 rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span className="text-xs font-bold text-emerald-900">
                        Giriş Yapan: <b className="font-mono text-sm">{checkedInToday}</b>
                      </span>
                    </div>
                    <div className="px-3 py-1.5 bg-[#F3E083] text-slate-950 border border-[#cfb444] rounded-lg shadow-2xs flex items-center gap-2">
                      <span className="text-xs font-bold">
                        Toplam Beklenen: <b className="font-mono text-sm">{totalExpected}</b>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Araç Çubuğu: Arama ve Filtreler */}
            <div className="p-3 border-b border-[#cfb444]/60 bg-[#F3E083]/30 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
                  {activeModule === "RESERVATION" && "TÜM REZERVASYONLAR"}
                  {activeModule === "ARRIVALS" && "BUGÜN GİRİŞ YAPACAKLAR (ARRIVALS)"}
                  {activeModule === "DUE_OUTS" && "BUGÜN ÇIKIŞ YAPACAKLAR (DUE OUTS)"}
                  {activeModule === "CHECKED_OUT" && "ÇIKIŞ YAPMIŞ ODALAR (CHECKED OUT)"}
                </h1>
                <span className="text-xs text-slate-500 font-medium">
                  · {filteredTableRows.length} kayıt listeleniyor
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Arama */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="İsim, Oda No, PNR veya Tip..."
                    className="pl-8 pr-3 py-1.5 w-56 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-sky-600"
                  />
                </div>

                {/* Tarih Filtresi (Sadece Reservation modülünde) */}
                {activeModule === "RESERVATION" && (
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-md px-2 py-1">
                    <Filter className="w-3 h-3 text-slate-500" />
                    <select
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none"
                    >
                      <option value="ALL">Tüm Tarihler</option>
                      <option value="TODAY_IN">Bugün Giriş</option>
                      <option value="TODAY_OUT">Bugün Çıkış</option>
                      <option value="TOMORROW_IN">Yarın Giriş</option>
                    </select>
                  </div>
                )}

                {/* Ödeme Durumu Filtresi */}
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as "ALL" | PaymentStatus)}
                  className="text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:border-sky-600"
                >
                  <option value="ALL">Tüm Ödemeler</option>
                  <option value="ODENDI">Ödendi</option>
                  <option value="KISMI_ODENDI">Kısmi Ödendi</option>
                  <option value="ODENMEDI">Ödenmedi</option>
                </select>

                {/* Çoklu Oda Filtresi */}
                <button
                  type="button"
                  onClick={() => setOnlyMultiRoom((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-bold transition-colors cursor-pointer ${
                    onlyMultiRoom
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Grup / Çoklu Oda</span>
                </button>
              </div>
            </div>

            {/* DUE OUTS — CHECK-OUT ÖNCESİ BAKİYE (0 TL) KONTROL UYARISI */}
            {activeModule === "DUE_OUTS" && (() => {
              const pendingRows = filteredTableRows.filter(
                (r) =>
                  r.lifecycle === "INHOUSE" &&
                  Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) > 0
              );
              if (pendingRows.length === 0) return null;
              const pendingTotalSum = pendingRows.reduce(
                (sum, r) =>
                  sum +
                  Math.max(
                    0,
                    r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)
                  ),
                0
              );
              return (
                <div className="px-3 py-2 border-b border-amber-300 bg-amber-50 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Check-Out Bakiye Kontrolü: <b>{pendingRows.length}</b> çıkış odasında{" "}
                      <b className="font-mono tabular-nums">
                        {pendingTotalSum.toLocaleString("tr-TR")} TL
                      </b>{" "}
                      ödenmemiş bakiye var. Bakiyesi <b>0 TL</b> olmayan odalarda Check-Out işlemi
                      kilitlidir.
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* BULK CHECK-OUT ACTION BAR (SADECE DUE OUTS) */}
            {activeModule === "DUE_OUTS" && (
              <div className="px-3 py-2 border-b border-sky-200 bg-sky-50 flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
                  <Layers className="w-4 h-4 text-sky-600" />
                  <span>
                    Toplu İşlem: {selectedDueOutIds.size} oda seçildi (Yalnızca bakiyesi 0 TL olanlar toplu check-out yapılabilir).
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedDueOutIds.size === 0 || isSubmittingBulkCheckOut}
                    onClick={() => void handleBulkCheckOut()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs tracking-wide cursor-pointer transition shadow-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSubmittingBulkCheckOut ? "İŞLENİYOR..." : `SEÇİLENLERİ TOPLU CHECK-OUT YAP (${selectedDueOutIds.size})`}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Veri Tablosu — DUE_OUTS ve ARRIVALS için yatay kaydırmasız tam sığan dinamik yerleşim */}
            <div className={activeModule === "DUE_OUTS" || activeModule === "ARRIVALS" ? "w-full overflow-x-hidden" : "overflow-x-auto"}>
              <table
                className={
                  activeModule === "DUE_OUTS" || activeModule === "ARRIVALS"
                    ? "w-full table-auto text-left border-collapse text-[11px] [&_th]:!px-1.5 [&_td]:!px-1.5 [&_th]:!whitespace-normal [&_td]:!whitespace-normal [&_td]:break-words"
                    : "w-full text-left border-collapse text-xs"
                }
              >
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    {activeModule === "DUE_OUTS" && (
                      <th className="py-2.5 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          aria-label="Tümünü Seç"
                          onChange={(e) => {
                            if (e.target.checked) {
                              const eligibleIds = filteredTableRows
                                .filter(
                                  (r) =>
                                    r.lifecycle === "INHOUSE" &&
                                    Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                                )
                                .map((r) => r.id);
                              setSelectedDueOutIds(new Set(eligibleIds));
                            } else {
                              setSelectedDueOutIds(new Set());
                            }
                          }}
                          checked={
                            filteredTableRows.filter(
                              (r) =>
                                r.lifecycle === "INHOUSE" &&
                                Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                            ).length > 0 &&
                            filteredTableRows
                              .filter(
                                (r) =>
                                  r.lifecycle === "INHOUSE" &&
                                  Math.max(0, r.totalAmount - r.paidAmount - (Number(dueOutPaymentInputs[r.id]) || 0)) <= 0
                              )
                              .every((r) => selectedDueOutIds.has(r.id))
                          }
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </th>
                    )}
                    {activeModule !== "DUE_OUTS" && (
                      <th className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleSort("resCode")}
                          className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                        >
                          <span>REZ. KODU</span>
                          {renderSortIcon("resCode")}
                        </button>
                      </th>
                    )}
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("roomNumber")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ODA</span>
                        {renderSortIcon("roomNumber")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("guestName")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>MİSAFİR</span>
                        {renderSortIcon("guestName")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("category")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ODA TİPİ</span>
                        {renderSortIcon("category")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("checkIn")}
                        className="flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>KONAKLAMA TARİHİ</span>
                        {renderSortIcon("checkIn")}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("paidAmount")}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>ÖDEME / BAKİYE</span>
                        {renderSortIcon("paidAmount")}
                      </button>
                    </th>
                    {activeModule === "DUE_OUTS" && (
                      <th className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-50/80 text-amber-950">
                        ÖDENECEK TOPLAM
                      </th>
                    )}
                    {activeModule === "CHECKED_OUT" && (
                      <th className="py-2.5 px-3 whitespace-nowrap bg-emerald-50/80 text-emerald-950">
                        ÇIKIŞ ZAMANI
                      </th>
                    )}
                    <th className="py-2.5 px-3">DURUM</th>
                    <th className="py-2.5 px-3 text-right no-print">İŞLEM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredTableRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeModule === "DUE_OUTS" ? 9 : activeModule === "CHECKED_OUT" ? 9 : 8}
                        className="py-10 text-center text-slate-500"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <BedDouble className="w-7 h-7 text-slate-300" />
                          <p className="text-xs font-semibold">
                            Seçili filtrelere uygun kayıt bulunamadı.
                          </p>
                          {(searchQuery || paymentFilter !== "ALL" || onlyMultiRoom || dateFilter !== "ALL" || pastStatusFilter !== "ALL") && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery("");
                                setPaymentFilter("ALL");
                                setOnlyMultiRoom(false);
                                setDateFilter("ALL");
                                setPastStatusFilter("ALL");
                              }}
                              className="px-3 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs cursor-pointer"
                            >
                              Filtreleri Temizle
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      const MULTI_ROOM_STYLES = [
                        "bg-violet-50/75 hover:bg-violet-100/70 border-l-4 border-l-violet-400",
                        "bg-sky-50/75 hover:bg-sky-100/70 border-l-4 border-l-sky-400",
                        "bg-amber-50/75 hover:bg-amber-100/70 border-l-4 border-l-amber-400",
                        "bg-emerald-50/75 hover:bg-emerald-100/70 border-l-4 border-l-emerald-400",
                        "bg-fuchsia-50/75 hover:bg-fuchsia-100/70 border-l-4 border-l-fuchsia-400",
                      ];
                      const guestCountMap = new Map<string, number>();
                      if (activeModule === "RESERVATION") {
                        filteredTableRows.forEach((r) => {
                          const key = r.groupId
                            ? `grp:${r.groupId}`
                            : `guest:${`${r.firstName} ${r.lastName}`.trim().toLocaleLowerCase("tr-TR")}`;
                          guestCountMap.set(key, (guestCountMap.get(key) || 0) + 1);
                        });
                      }
                      const multiColorIdxMap = new Map<string, number>();
                      let colorCounter = 0;

                      return filteredTableRows.map((row) => {
                      const effBal = getEffectiveReservationBalance(row);
                      const liveFolioSync = (() => {
                        if (activeModule !== "DUE_OUTS") return null;
                        const eurRate =
                          Number(row.checkInRates?.EUR) > 0
                            ? Number(row.checkInRates!.EUR)
                            : Number(exchangeRates?.EUR) > 0
                              ? Number(exchangeRates.EUR)
                              : 37.5;
                        const isDayUse =
                          (row.accommodationType || "").toUpperCase() === "DAY_USE";
                        const postedSet = new Set(row.postedNights || []);
                        const dailyEntries = Object.entries(row.dailyRatesEUR || {}).filter(
                          ([dateISO]) => {
                            if (dateISO.includes("|")) return true;
                            const d = dateISO.split("#")[0].split("|")[0];
                            if (isDayUse) return d <= systemToday;
                            return d < systemToday || postedSet.has(d);
                          }
                        );
                        const upperChargesTl = dailyEntries.reduce(
                          (acc, [, eur]) => acc + Math.round((Number(eur) || 0) * eurRate),
                          0
                        );
                        const upperPaidTl =
                          (Number(row.checkInPayment?.tlEquivalent) || 0) +
                          (row.upperPayments || []).reduce(
                            (acc, p) => acc + (Number(p.tlEquivalent) || 0),
                            0
                          );
                        const upperFolioBal = Math.max(
                          0,
                          Math.round((upperChargesTl - upperPaidTl) * 100) / 100
                        );

                        const activeExtras = (row.extraCharges || []).filter(
                          (item) => !(item as { voided?: boolean }).voided
                        );
                        const lowerChargesTl = activeExtras.reduce(
                          (acc, item) =>
                            Number(item.amount) > 0 ? acc + Number(item.amount) : acc,
                          0
                        );
                        const lowerPaidTl = activeExtras.reduce(
                          (acc, item) =>
                            Number(item.amount) < 0 ? acc + Math.abs(Number(item.amount)) : acc,
                          0
                        );
                        const lowerFolioBal = Math.max(
                          0,
                          Math.round((lowerChargesTl - lowerPaidTl) * 100) / 100
                        );
                        const totalChargesTl = Math.round((upperChargesTl + lowerChargesTl) * 100) / 100;
                        const totalPaidTl = Math.round((upperPaidTl + lowerPaidTl) * 100) / 100;
                        const totalRemainingTl =
                          Math.round((upperFolioBal + lowerFolioBal) * 100) / 100;
                        const derivedStatus: "ODENDI" | "KISMI_ODENDI" | "ODENMEDI" =
                          totalRemainingTl <= 0.01
                            ? "ODENDI"
                            : totalPaidTl > 0
                              ? "KISMI_ODENDI"
                              : "ODENMEDI";
                        return {
                          upperFolioBal,
                          lowerFolioBal,
                          totalChargesTl,
                          totalPaidTl,
                          totalRemainingTl,
                          derivedStatus,
                        };
                      })();
                      const remaining = liveFolioSync
                        ? liveFolioSync.totalRemainingTl
                        : effBal.remainingTry;
                      const displayPaidAmount = liveFolioSync
                        ? liveFolioSync.totalPaidTl
                        : row.paidAmount;
                      const displayTotalAmount = liveFolioSync
                        ? liveFolioSync.totalChargesTl
                        : row.totalAmount;
                      const payStyle =
                        PAYMENT_BADGE_STYLES[
                          liveFolioSync ? liveFolioSync.derivedStatus : effBal.paymentStatus
                        ];
                      const dueInputVal = dueOutPaymentInputs[row.id] ?? "";
                      const collectedNow = Number(dueInputVal) || 0;
                      const isCancelledOrNoShow = row.lifecycle === "CANCELLED" || row.lifecycle === "NO_SHOW";
                      const multiKey = row.groupId
                        ? `grp:${row.groupId}`
                        : `guest:${`${row.firstName} ${row.lastName}`.trim().toLocaleLowerCase("tr-TR")}`;
                      const isMultiRoomGuest =
                        activeModule === "RESERVATION" && (guestCountMap.get(multiKey) || 0) > 1;
                      let multiRowClass = "";
                      if (isMultiRoomGuest) {
                        if (!multiColorIdxMap.has(multiKey)) {
                          multiColorIdxMap.set(multiKey, colorCounter % MULTI_ROOM_STYLES.length);
                          colorCounter += 1;
                        }
                        multiRowClass = MULTI_ROOM_STYLES[multiColorIdxMap.get(multiKey)!];
                      }

                      return (
                        <tr
                          key={row.id}
                          onClick={
                            activeModule === "CHECKED_OUT"
                              ? () => handleOpenCheckedOutOperationCard(row)
                              : undefined
                          }
                          title={
                            activeModule === "CHECKED_OUT"
                              ? "Oda kartını ve REINSTATE işlemini açmak için tıklayın"
                              : isMultiRoomGuest
                                ? "Aynı misafire ait çoklu oda rezervasyonu"
                                : undefined
                          }
                          className={
                            isCancelledOrNoShow
                              ? "bg-rose-50 hover:bg-rose-100/80 border-l-4 border-l-rose-600 text-rose-950 transition-colors"
                              : isMultiRoomGuest
                                ? `${multiRowClass} transition-colors`
                                : activeModule === "CHECKED_OUT"
                                  ? "hover:bg-emerald-50/70 transition-colors cursor-pointer"
                                  : "hover:bg-sky-50/40 transition-colors"
                          }
                        >
                          {activeModule === "DUE_OUTS" && (
                            <td className="py-2.5 px-3 text-center">
                              {row.lifecycle === "INHOUSE" ? (() => {
                                const bal = Math.max(0, remaining - (Number(dueOutPaymentInputs[row.id]) || 0));
                                const isZeroBal = bal <= 0.01;
                                return (
                                  <input
                                    type="checkbox"
                                    disabled={!isZeroBal}
                                    aria-label={`Oda ${row.roomNumber} Seç`}
                                    checked={selectedDueOutIds.has(row.id)}
                                    onChange={(e) => {
                                      const next = new Set(selectedDueOutIds);
                                      if (e.target.checked) next.add(row.id);
                                      else next.delete(row.id);
                                      setSelectedDueOutIds(next);
                                    }}
                                    title={isZeroBal ? "Toplu check-out için seç" : "Bakiyesi 0 olmayan odalar toplu check-out yapılamaz"}
                                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                  />
                                );
                              })() : null}
                            </td>
                          )}

                          {activeModule !== "DUE_OUTS" && (
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{row.resCode}</span>
                                {row.groupId && (
                                  <span
                                    title={`Grup Kodu: ${row.groupId}`}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold"
                                  >
                                    <Layers className="w-2.5 h-2.5" />
                                    GRP
                                  </span>
                                )}
                              </div>
                            </td>
                          )}

                          {/* Oda No */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.roomNumber ? (() => {
                              const assignedRoom = rooms.find((rm) => rm.roomNumber === row.roomNumber);
                              return (
                                <div className="inline-flex items-center gap-1">
                                  <span className="font-mono font-extrabold text-sm text-slate-900 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded">
                                    {row.roomNumber}
                                  </span>
                                  {assignedRoom?.physicalStatus === "OUT_OF_ORDER" && (
                                    <span
                                      title={
                                        assignedRoom.physicalStatusReason
                                          ? `Out Of Order (OOO) · Sebep: ${assignedRoom.physicalStatusReason}`
                                          : "Out Of Order (OOO)"
                                      }
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-extrabold"
                                    >
                                      <Wrench className="w-2.5 h-2.5" />
                                      <span>OOO</span>
                                    </span>
                                  )}
                                  {assignedRoom?.physicalStatus === "CLOSED_TO_SALES" && (
                                    <span
                                      title={
                                        assignedRoom.physicalStatusReason
                                          ? `Satışa Kapalı · Sebep: ${assignedRoom.physicalStatusReason}`
                                          : "Satışa Kapalı (CTS)"
                                      }
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-700 text-white text-[10px] font-extrabold"
                                    >
                                      <span>CTS</span>
                                    </span>
                                  )}
                                  {assignedRoom?.isLocked && (
                                    <span
                                      title="Bu oda yetkili kullanıcı tarafından kilitlenmiştir"
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-extrabold"
                                    >
                                      <Lock className="w-2.5 h-2.5" />
                                      <span>KİLİTLİ</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })() : (
                              <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                                ATANMADI
                              </span>
                            )}
                          </td>

                          {/* Misafir */}
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setGuestHistoryQuery(`${row.firstName} ${row.lastName}`);
                                handleModuleChange("GUEST_CRM");
                              }}
                              title="Misafir geçmişini ve önceki ziyaret notlarını görüntüle"
                              className="font-bold text-slate-900 hover:text-sky-700 hover:underline text-left cursor-pointer"
                            >
                              {row.firstName} {row.lastName}
                            </button>
                            {row.notes && (
                              <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                                <StickyNote className="w-3 h-3 text-amber-500 shrink-0" />
                                <span className="truncate">{row.notes}</span>
                              </div>
                            )}
                          </td>

                          {/* Oda Tipi */}
                          <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                            {getCategoryName(row.categoryId)}
                          </td>

                          {/* Konaklama Tarihi */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-800">
                              {formatTrDate(row.checkIn)} — {formatTrDate(row.checkOut)}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1.5 mt-0.5">
                              <span>{formatStayNightsLabel(row.nights, row.accommodationType)}</span>
                              {renderAccommodationTypeBadge(row.accommodationType)}
                            </div>
                          </td>

                          {/* Ödeme & Kalan Bakiye */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {(() => {
                              const extraList = (row.extraCharges || []).filter((c) => !c.isPayment && !c.voided && c.amount > 0);
                              const extraSum = extraList.reduce((acc, c) => acc + c.amount, 0);
                              const baseRoomTotal = Math.max(0, row.totalAmount - extraSum);
                              const baseRoomRemaining = Math.max(0, baseRoomTotal - row.paidAmount);
                              const effectiveLockedRates: LockedExchangeRates | null =
                                row.lifecycle === "INHOUSE" || row.lifecycle === "CHECKED_OUT"
                                  ? row.checkInRates ?? {
                                      ...DEFAULT_EXCHANGE_RATES,
                                      lockedDate: row.checkIn,
                                      bulletinDate: formatTrDate(row.checkIn),
                                      source: "GİRİŞ SABİT",
                                    }
                                  : null;
                              const rateDiffersFromToday =
                                effectiveLockedRates !== null &&
                                (Math.abs(exchangeRates.EUR - effectiveLockedRates.EUR) > 0.0001 ||
                                  Math.abs(exchangeRates.USD - effectiveLockedRates.USD) > 0.0001 ||
                                  Math.abs(exchangeRates.GBP - effectiveLockedRates.GBP) > 0.0001);
                              return (
                                <>
                                  <div className="font-mono font-bold text-slate-900 tabular-nums">
                                    {displayPaidAmount.toLocaleString("tr-TR")} /{" "}
                                    {displayTotalAmount.toLocaleString("tr-TR")} TL
                                  </div>
                                  <div className="mt-0.5 flex items-center justify-end gap-1.5">
                                    {remaining > 0 && (
                                      <span className="text-[11px] font-bold text-rose-700 font-mono tabular-nums">
                                        Kalan: {remaining.toLocaleString("tr-TR")} TL
                                      </span>
                                    )}
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${payStyle.bg} ${payStyle.text} ${payStyle.border}`}
                                    >
                                      {payStyle.label}{effBal.hasLegacySyncMismatch ? " · Kasa Senkron Farkı" : ""}
                                    </span>
                                  </div>
                                  {activeModule === "DUE_OUTS" && liveFolioSync ? (() => {
                                    const lowerFolioBal = liveFolioSync.lowerFolioBal;
                                    const upperFolioBal = liveFolioSync.upperFolioBal;
                                    return (
                                      <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-left">
                                        <div
                                          className={`rounded border px-2 py-1.5 ${
                                            upperFolioBal > 0.01
                                              ? "bg-rose-50 border-rose-300 text-rose-900"
                                              : "bg-emerald-50 border-emerald-200 text-emerald-900"
                                          }`}
                                        >
                                          <div className="text-[10px] font-extrabold uppercase tracking-wide">
                                            ÜST FOLYO
                                          </div>
                                          <div className="font-mono text-xs font-black tabular-nums mt-0.5">
                                            {upperFolioBal > 0.01
                                              ? `${upperFolioBal.toLocaleString("tr-TR")} TL`
                                              : "0"}
                                          </div>
                                        </div>
                                        <div
                                          className={`rounded border px-2 py-1.5 ${
                                            lowerFolioBal > 0.01
                                              ? "bg-rose-50 border-rose-300 text-rose-900"
                                              : "bg-emerald-50 border-emerald-200 text-emerald-900"
                                          }`}
                                        >
                                          <div className="text-[10px] font-extrabold uppercase tracking-wide">
                                            ALT FOLYO
                                          </div>
                                          <div className="font-mono text-xs font-black tabular-nums mt-0.5">
                                            {lowerFolioBal > 0.01
                                              ? `${lowerFolioBal.toLocaleString("tr-TR")} TL`
                                              : "0"}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })() : (
                                    <>
                                      {extraList.length > 0 && (
                                        <div className="mt-1.5 pt-1.5 border-t border-indigo-200/80 bg-indigo-50/80 border border-indigo-200 rounded px-2 py-1 text-left">
                                          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-indigo-900">
                                            <span className="inline-flex items-center gap-1">
                                              <Receipt className="w-2.5 h-2.5 text-indigo-600" />
                                              <span>ALT FOLYO</span>
                                            </span>
                                            <span className="font-mono tabular-nums">
                                              +{extraSum.toLocaleString("tr-TR")} TL
                                            </span>
                                          </div>
                                          <div className="mt-0.5 flex flex-col gap-0.5">
                                            {extraList.map((item) => (
                                              <div
                                                key={item.id}
                                                className="flex items-center justify-between gap-2 text-[10px] text-indigo-800"
                                              >
                                                <span className="truncate max-w-[145px] font-semibold">
                                                  {item.serviceNote}
                                                </span>
                                                <span className="font-mono font-bold tabular-nums shrink-0">
                                                  +{item.amount.toLocaleString("tr-TR")} TL
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}
                                      {effectiveLockedRates && (
                                        <div
                                          className="mt-1.5 bg-emerald-50/80 border border-emerald-200 rounded px-2 py-1 text-left"
                                          title="Check-In tarihinde sabitlenen oda kuru"
                                        >
                                          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-emerald-900">
                                            <span className="inline-flex items-center gap-1">
                                              <Lock className="w-2.5 h-2.5 text-emerald-700" />
                                              <span>
                                                Giriş Kuru ({formatTrDate(effectiveLockedRates.lockedDate)})
                                              </span>
                                            </span>
                                          </div>
                                          <div className="mt-0.5 font-mono text-[10px] text-emerald-800 tabular-nums">
                                            EUR {effectiveLockedRates.EUR.toFixed(4)} · USD{" "}
                                            {effectiveLockedRates.USD.toFixed(4)} · GBP{" "}
                                            {effectiveLockedRates.GBP.toFixed(4)}
                                          </div>
                                        </div>
                                      )}
                                    </>
                                  )}
                                  {activeModule !== "DUE_OUTS" && !effectiveLockedRates && (
                                    <div
                                      className="mt-1.5 bg-sky-50/70 border border-sky-200 rounded px-2 py-1 text-left"
                                      title="Aktif TCMB kuru üzerinden dinamik döviz karşılığı (Check-In anında sabitlenir)"
                                    >
                                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold text-sky-900">
                                        <span>
                                          TCMB {activeRateType === "FOREX_BUYING" ? "Alış" : "Satış"} (
                                          {ratesMeta.bulletinDate || formatTrDate(systemToday)})
                                        </span>
                                        <span className="text-[9px] px-1 rounded bg-sky-100 text-sky-800">
                                          GÜNCEL KUR
                                        </span>
                                      </div>
                                      <div className="mt-0.5 font-mono text-[10px] text-sky-900 tabular-nums">
                                        {remaining > 0 ? "Kalan: " : "Total: "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.EUR
                                        ).toFixed(2)}{" "}
                                        € ·{" "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.USD
                                        ).toFixed(2)}{" "}
                                        $ ·{" "}
                                        {(
                                          (remaining > 0 ? remaining : row.totalAmount) /
                                          exchangeRates.GBP
                                        ).toFixed(2)}{" "}
                                        £
                                      </div>
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </td>

                          {/* DUE OUTS: Check-Out Sırasında Ödenecek Toplam Tutar */}
                          {activeModule === "DUE_OUTS" && (
                            <td className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-50/35">
                              {(() => {
                                const postPayRemaining = Math.max(0, remaining - collectedNow);
                                const effectiveLocked =
                                  row.checkInRates ?? {
                                    ...DEFAULT_EXCHANGE_RATES,
                                    lockedDate: row.checkIn,
                                    bulletinDate: formatTrDate(row.checkIn),
                                    source: "GİRİŞ SABİT",
                                  };
                                if (row.lifecycle === "CHECKED_OUT") {
                                  return (
                                    <div className="flex flex-col items-end">
                                      <span className="font-mono font-extrabold text-sm text-emerald-700 tabular-nums">
                                        0 TL
                                      </span>
                                      <span className="text-[10px] font-bold text-emerald-700">
                                        Çıkış Hesabı Kapandı
                                      </span>
                                    </div>
                                  );
                                }
                                return (
                                  <div className="flex flex-col items-end gap-0.5">
                                    <span
                                      className={`font-mono font-extrabold text-sm tabular-nums ${
                                        remaining > 0 ? "text-rose-700" : "text-emerald-700"
                                      }`}
                                    >
                                      {remaining.toLocaleString("tr-TR")} TL
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                      Toplam: {displayTotalAmount.toLocaleString("tr-TR")} TL
                                    </span>
                                    {remaining > 0 && collectedNow > 0 && (
                                      <span
                                        className={`text-[10px] font-mono font-extrabold tabular-nums ${
                                          postPayRemaining === 0
                                            ? "text-emerald-700"
                                            : "text-amber-800"
                                        }`}
                                      >
                                        Tahsilat Sonrası: {postPayRemaining.toLocaleString("tr-TR")} TL
                                      </span>
                                    )}
                                    {remaining > 0 && (
                                      <span className="text-[10px] font-mono text-slate-600 tabular-nums">
                                        {(remaining / effectiveLocked.EUR).toFixed(2)} € ·{" "}
                                        {(remaining / effectiveLocked.USD).toFixed(2)} $
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          )}

                          {/* CHECKED OUT: Çıkış Zamanı & İş Günü */}
                          {activeModule === "CHECKED_OUT" && (
                            <td className="py-2.5 px-3 whitespace-nowrap bg-emerald-50/35">
                              <div className="font-mono font-bold text-emerald-900">
                                {row.checkedOutAt || "—"}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {formatTrDate(row.checkedOutBusinessDate || row.checkOut)}
                              </div>
                            </td>
                          )}

                          {/* Konaklama Durumu */}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {row.lifecycle === "CONFIRMED" && (() => {
                              const assignedRoom = row.roomNumber ? rooms.find(r => r.roomNumber === row.roomNumber) : null;
                              const isDirty = assignedRoom?.isDirty ? true : false;
                              return assignedRoom ? (
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-bold text-[11px] ${
                                  isDirty ? "bg-amber-100 border-amber-300 text-amber-900" : "bg-emerald-100 border-emerald-300 text-emerald-900"
                                }`}>
                                  {isDirty ? <AlertCircle className="w-3 h-3 text-amber-700" /> : <CheckCircle2 className="w-3 h-3 text-emerald-700" />}
                                  {isDirty ? "KİRLİ" : "TEMİZ"}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-bold text-[11px]">
                                  ODA ATANMADI
                                </span>
                              );
                            })()}
                            {row.lifecycle === "INHOUSE" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 border border-sky-300 text-sky-900 font-bold text-[11px]">
                                <BedDouble className="w-3 h-3 text-sky-700" />
                                INHOUSE {row.checkedInAt ? `(${row.checkedInAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "CHECKED_OUT" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                                <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                                CHECKED OUT {row.checkedOutAt ? `(${row.checkedOutAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "PAST" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold text-[11px]">
                                <History className="w-3 h-3 text-indigo-700" />
                                PAST {row.checkedOutAt ? `(${row.checkedOutAt})` : ""}
                              </span>
                            )}
                            {row.lifecycle === "CANCELLED" && (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-900 font-bold text-[11px] w-fit">
                                  <Ban className="w-3 h-3 text-rose-700" />
                                  İPTAL EDİLDİ {row.cancelledAt ? `(${row.cancelledAt})` : ""}
                                </span>
                                {row.cancellationReason && (
                                  <span
                                    title={row.cancellationReason}
                                    className="text-[10px] text-rose-700 font-medium max-w-[180px] truncate"
                                  >
                                    Neden: {row.cancellationReason}
                                  </span>
                                )}
                              </div>
                            )}
                            {row.lifecycle === "NO_SHOW" && (
                              <div className="flex flex-col gap-0.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-rose-600 text-white font-black text-[11px] w-fit shadow-xs">
                                  <Ban className="w-3 h-3 text-white" />
                                  NO-SHOW {row.cancelledAt ? `(${row.cancelledAt})` : ""}
                                </span>
                                {row.cancellationReason && (
                                  <span
                                    title={row.cancellationReason}
                                    className="text-[10px] text-rose-800 font-semibold max-w-[180px] truncate"
                                  >
                                    Neden: {row.cancellationReason}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* İşlem Butonları */}
                          <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                            <div className="inline-flex items-center gap-1.5">
                              {/* DUE OUTS Ödeme Al & Check-Out */}
                              {activeModule === "DUE_OUTS" && row.lifecycle === "INHOUSE" && (
                                <>
                                  {remaining > 0 && (
                                    <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-300 rounded px-1.5 py-0.5">
                                      <input
                                        type="number"
                                        min={0}
                                        max={remaining}
                                        value={dueInputVal}
                                        onChange={(e) =>
                                          setDueOutPaymentInputs((prev) => ({
                                            ...prev,
                                            [row.id]: e.target.value,
                                          }))
                                        }
                                        placeholder={`${remaining} TL`}
                                        className="w-20 px-1.5 py-0.5 text-xs font-mono font-bold bg-white border border-amber-300 rounded focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDueOutPaymentInputs((prev) => ({
                                            ...prev,
                                            [row.id]: String(remaining),
                                          }))
                                        }
                                        className="text-[10px] font-extrabold text-amber-900 hover:underline px-1 cursor-pointer"
                                        title="Kalan bakiyeyi otomatik doldur"
                                      >
                                        TAM
                                      </button>
                                    </div>
                                  )}
                                  {(() => {
                                    const netBalance = Math.max(0, remaining - collectedNow);
                                    const hasOpenBalance = netBalance > 0;
                                    return (
                                      <>
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-extrabold ${
                                            hasOpenBalance
                                              ? "bg-rose-50 border-rose-300 text-rose-800"
                                              : "bg-emerald-50 border-emerald-300 text-emerald-800"
                                          }`}
                                          title={
                                            hasOpenBalance
                                              ? `Check-Out öncesinde kalan ${netBalance.toLocaleString("tr-TR")} TL tahsil edilerek bakiye 0 TL yapılmalıdır`
                                              : "Bakiye 0 TL — Check-Out için hazır"
                                          }
                                        >
                                          {hasOpenBalance ? (
                                            <>
                                              <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                                              <span>
                                                Bakiye 0 değil ({netBalance.toLocaleString("tr-TR")} TL)
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                              <span>Bakiye: 0 TL</span>
                                            </>
                                          )}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={hasOpenBalance}
                                          onClick={() => handleCheckOut(row, collectedNow)}
                                          title={
                                            hasOpenBalance
                                              ? `BALANCE (${netBalance.toLocaleString("tr-TR")} TL) sıfır olmadan Check-Out yapılamaz`
                                              : "BALANCE: 0 TL — Check-Out Yap"
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-extrabold text-[11px] ${
                                            hasOpenBalance
                                              ? "bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300"
                                              : "bg-amber-500 hover:bg-amber-600 text-amber-950 cursor-pointer"
                                          }`}
                                        >
                                          <LogOut className="w-3 h-3" />
                                          <span>CHECK-OUT</span>
                                        </button>
                                      </>
                                    );
                                  })()}
                                </>
                              )}

                              {activeModule === "DUE_OUTS" &&
                                row.lifecycle === "CHECKED_OUT" &&
                                (row.checkedOutBusinessDate || row.checkOut) === systemToday && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoCheckOut(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                                >
                                  <Undo2 className="w-3 h-3" />
                                  <span>GERİ AL</span>
                                </button>
                              )}

                              {/* ARRIVALS & RESERVATION (Bugün Giriş) Check-In / Undo */}
                              {((activeModule === "ARRIVALS" || (activeModule === "RESERVATION" && row.checkIn === systemToday)) && row.lifecycle === "CONFIRMED") && (
                                <button
                                  type="button"
                                  onClick={() => handleCheckIn(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] tracking-wide shadow-xs cursor-pointer"
                                >
                                  <LogIn className="w-3.5 h-3.5" />
                                  <span>CHECK-IN</span>
                                </button>
                              )}

                              {activeModule === "RESERVATION" &&
                                row.lifecycle === "INHOUSE" &&
                                row.checkOut > systemToday && (
                                  <button
                                    type="button"
                                    onClick={() => openEarlyCheckOutModal(row)}
                                    title="Kalmadığı geceleri POST ederek erken çıkış işlemi başlat"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-extrabold text-[11px] cursor-pointer"
                                  >
                                    <LogOut className="w-3 h-3" />
                                    <span>ERKEN ÇIKIŞ</span>
                                  </button>
                                )}

                              {activeModule === "ARRIVALS" &&
                                row.lifecycle === "INHOUSE" &&
                                (row.checkedInBusinessDate || row.checkIn) === systemToday && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoCheckIn(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px] cursor-pointer"
                                >
                                  <Undo2 className="w-3 h-3" />
                                  <span>GERİ AL</span>
                                </button>
                              )}

                              {isCheckedOutOrPast(row) && (
                                <button
                                  type="button"
                                  onClick={() => setHistoryStayModalRes(row)}
                                  title="Bu odanın konaklama sırasındaki tüm işlemlerini deaktive Operasyon Kartında görüntüle"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5 text-sky-300" />
                                  <span>HISTORY</span>
                                </button>
                              )}

                              {activeModule === "RESERVATION" &&
                                row.roomNumber &&
                                (() => {
                                  const assignedRoom = rooms.find(
                                    (rm) => rm.roomNumber === row.roomNumber
                                  );
                                  if (!assignedRoom) return null;
                                  const isBlocked =
                                    assignedRoom.physicalStatus === "OUT_OF_ORDER" ||
                                    assignedRoom.physicalStatus === "CLOSED_TO_SALES";
                                  return isBlocked ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRoomPhysicalStatusModal(
                                          assignedRoom.roomNumber,
                                          "AVAILABLE",
                                          "Reservation Modülü"
                                        )
                                      }
                                      title={`Oda ${assignedRoom.roomNumber} satışa aç`}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] cursor-pointer"
                                    >
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>SATIŞA AÇ</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openRoomPhysicalStatusModal(
                                          assignedRoom.roomNumber,
                                          "OUT_OF_ORDER",
                                          "Reservation Modülü"
                                        )
                                      }
                                      title={`Oda ${assignedRoom.roomNumber} Out Of Order (OOO) yap`}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-slate-700 hover:bg-slate-800 text-white font-extrabold text-[11px] cursor-pointer"
                                    >
                                      <Wrench className="w-3 h-3" />
                                      <span>OOO</span>
                                    </button>
                                  );
                                })()}

                              {activeModule === "CHECKED_OUT" && (() => {
                                const canReinstateRowToday =
                                  row.lifecycle === "CHECKED_OUT" &&
                                  (row.checkedOutBusinessDate || row.checkOut) === systemToday;
                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenCheckedOutOperationCard(row);
                                    }}
                                    title={
                                      canReinstateRowToday
                                        ? "Check-Out oda kartını ve REINSTATE seçeneğini aç"
                                        : "Check-Out oda kartını salt okunur görüntüle"
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-extrabold text-[11px] cursor-pointer shadow-2xs ${
                                      canReinstateRowToday
                                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                        : "bg-slate-700 hover:bg-slate-800 text-white"
                                    }`}
                                  >
                                    {canReinstateRowToday ? (
                                      <>
                                        <Undo2 className="w-3.5 h-3.5" />
                                        <span>ODA KARTI / REINSTATE</span>
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>ODA KARTI</span>
                                      </>
                                    )}
                                  </button>
                                );
                              })()}

                              {/* Ortak Kart Görüntüle / Düzenle */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setResModal({ isOpen: true, mode: "EDIT", target: row });
                                }}
                                title="Rezervasyon Kartını Aç"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>KART</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

    </>
  );
}
