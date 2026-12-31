import React, { useMemo, useState } from "react";
import {
  ShoppingBag,
  Plus,
  Minus,
  Send,
  Search,
  Pencil,
  Trash2,
  X,
  Package,
  BedDouble,
} from "lucide-react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import type { Reservation } from "../App";
import type { PosCatalogCategory, PosCatalogItem } from "../types/pms";
import { getCatalogItemEurPrice } from "../types/pms";

interface MinibarPosModuleProps {
  catalog: PosCatalogItem[];
  reservations: Reservation[];
  exchangeRates: Record<string, any>;
  systemToday: string;
  onPostOrderToRoom: (params: {
    reservation: Reservation;
    items: { catalogItem: PosCatalogItem; qty: number }[];
    folioBucket: "GUEST" | "COMPANY";
  }) => Promise<void>;
  onSaveCatalogItem: (item: PosCatalogItem, isNew: boolean) => Promise<void>;
  onDeleteCatalogItem: (itemId: string) => Promise<void>;
}

const CATEGORIES: PosCatalogCategory[] = [
  "MİNİBAR",
  "F&B",
  "LAUNDRY",
  "TRANSFER & SPA",
  "GEÇ ÇIKIŞ / DİĞER",
];

export default function MinibarPosModule({
  catalog,
  reservations,
  exchangeRates,
  systemToday,
  onPostOrderToRoom,
  onSaveCatalogItem,
  onDeleteCatalogItem,
}: MinibarPosModuleProps) {
  const inhouseReservations = useMemo(
    () =>
      reservations
        .filter((r) => r.lifecycle === "INHOUSE" && Boolean(r.roomNumber))
        .sort((a, b) =>
          (a.roomNumber || "").localeCompare(b.roomNumber || "", "tr", { numeric: true })
        ),
    [reservations]
  );

  const [selectedResId, setSelectedResId] = useState<string>(
    () => inhouseReservations[0]?.id || ""
  );
  const [folioBucket, setFolioBucket] = useState<"GUEST" | "COMPANY">("GUEST");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | PosCatalogCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [isPosting, setIsPosting] = useState(false);

  // 4 Hedef Folyo Seçimi (Oda seçilince hemen altında görünür)
  const [targetFolio, setTargetFolio] = useState<
    "UPPER_GUEST" | "UPPER_SPLIT" | "LOWER_GUEST" | "LOWER_SPLIT"
  >("LOWER_GUEST");
  const [accommAmount, setAccommAmount] = useState("");
  const [accommCurrency, setAccommCurrency] = useState<"EUR" | "USD" | "TRY">("EUR");
  const [accommNote, setAccommNote] = useState("");
  const [isPostingAccomm, setIsPostingAccomm] = useState(false);
  const [accommFeedback, setAccommFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Catalog Editor Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PosCatalogItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<PosCatalogCategory>("MİNİBAR");
  const [formPrice, setFormPrice] = useState("5");
  const [formStock, setFormStock] = useState("25");
  const [formActive, setFormActive] = useState(true);
  const [isSavingCatalog, setIsSavingCatalog] = useState(false);

  const activeTargetRes = useMemo(() => {
    return (
      inhouseReservations.find((r) => r.id === selectedResId) ||
      inhouseReservations[0] ||
      null
    );
  }, [inhouseReservations, selectedResId]);

  const activeEurRate = useMemo(() => {
    if (!activeTargetRes) return exchangeRates?.EUR || 36.5;
    if (activeTargetRes.checkInRates?.EUR && Number(activeTargetRes.checkInRates.EUR) > 0) {
      return Number(activeTargetRes.checkInRates.EUR);
    }
    return exchangeRates?.EUR || 36.5;
  }, [activeTargetRes, exchangeRates]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return catalog.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) return false;
      if (q && !item.name.toLocaleLowerCase("tr-TR").includes(q)) return false;
      return true;
    });
  }, [catalog, categoryFilter, searchQuery]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const catalogItem = catalog.find((c) => c.id === itemId);
        return catalogItem ? { catalogItem, qty } : null;
      })
      .filter((x): x is { catalogItem: PosCatalogItem; qty: number } => Boolean(x));
  }, [cart, catalog]);

  const cartTotalEur = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + getCatalogItemEurPrice(line.catalogItem) * line.qty,
        0
      ),
    [cartLines]
  );

  const cartTotalTl = cartTotalEur * activeEurRate;

  // Item-level POS revenue breakdown across active reservations
  const itemRevenueSummary = useMemo(() => {
    const byCategory = new Map<string, number>();
    let totalPosTl = 0;
    let totalPostsCount = 0;
    reservations.forEach((r) => {
      if (r.lifecycle === "CANCELLED") return;
      (r.extraCharges || []).forEach((c) => {
        if (!c.isPayment && !c.voided && Number(c.amount) > 0) {
          totalPosTl += Number(c.amount);
          totalPostsCount += 1;
          const label = c.serviceNote.toUpperCase();
          const bucket = label.includes("MİNİBAR")
            ? "MİNİBAR"
            : label.includes("LAUNDRY")
              ? "LAUNDRY"
              : label.includes("TRANSFER") || label.includes("SPA")
                ? "TRANSFER & SPA"
                : label.includes("KAHVALTI") || label.includes("F&B") || label.includes("ODA SERVİS")
                  ? "F&B"
                  : "DİĞER POST";
          byCategory.set(bucket, (byCategory.get(bucket) || 0) + Number(c.amount));
        }
      });
    });
    return { totalPosTl, totalPostsCount, byCategory: Array.from(byCategory.entries()) };
  }, [reservations]);

  const adjustCart = (itemId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] || 0) + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: nextQty };
    });
  };

  const postToSelectedFolio = async (params: {
    tlAmount: number;
    eurEquivalent: number;
    noteText: string;
  }) => {
    if (!activeTargetRes) return;
    const resRef = doc(db, "reservations", activeTargetRes.id);
    const snap = await getDoc(resRef);
    if (!snap.exists()) throw new Error("Rezervasyon kaydı bulunamadı.");
    const rData = snap.data() as Record<string, unknown>;
    const prevTotal = Number(rData.totalAmount) || 0;
    const prevPaid = Number(rData.paidAmount) || 0;
    const nextTotal = Math.round((prevTotal + params.tlAmount) * 100) / 100;
    const nextPaymentStatus =
      nextTotal > 0 && prevPaid >= nextTotal - 0.01
        ? "ODENDI"
        : prevPaid > 0
          ? "KISMI_ODENDI"
          : "ODENMEDI";
    const baseDay = systemToday || activeTargetRes.checkIn || new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    if (targetFolio === "UPPER_GUEST" || targetFolio === "UPPER_SPLIT") {
      const prevDaily =
        rData.dailyRatesEUR && typeof rData.dailyRatesEUR === "object"
          ? { ...(rData.dailyRatesEUR as Record<string, number>) }
          : {};
      const newKey = `${baseDay}#pos_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      prevDaily[newKey] = params.eurEquivalent;
      const prevPosted = Array.isArray(rData.postedNights) ? (rData.postedNights as string[]) : [];
      const nextPosted = prevPosted.includes(baseDay) ? prevPosted : [...prevPosted, baseDay];

      const updates: Record<string, unknown> = {
        dailyRatesEUR: prevDaily,
        postedNights: nextPosted,
        totalAmount: nextTotal,
        paymentStatus: nextPaymentStatus,
      };

      if (targetFolio === "UPPER_SPLIT") {
        const splitId = "SPLIT_COMPANY_UPPER";
        const prevUpperFolios = Array.isArray(rData.upperExtraFolios)
          ? (rData.upperExtraFolios as Array<Record<string, unknown>>)
          : [];
        const hasSplit = prevUpperFolios.some((f) => f.id === splitId);
        if (!hasSplit) {
          updates.upperExtraFolios = [
            ...prevUpperFolios,
            { id: splitId, label: "Şirket / Kişi Folyosu", type: "COMPANY" },
          ];
        }
        const prevSplits =
          rData.upperNightSplits && typeof rData.upperNightSplits === "object"
            ? { ...(rData.upperNightSplits as Record<string, string>) }
            : {};
        prevSplits[newKey] = splitId;
        updates.upperNightSplits = prevSplits;
      }

      await updateDoc(resRef, updates);
      return;
    }

    // ALT FOLYO (LOWER_GUEST veya LOWER_SPLIT)
    const splitOwner = targetFolio === "LOWER_SPLIT" ? "SPLIT_COMPANY_LOWER" : "MAIN";
    const prevExtras = Array.isArray(rData.extraCharges) ? rData.extraCharges : [];
    const updates: Record<string, unknown> = {
      extraCharges: [
        ...prevExtras,
        {
          id: `POST-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          serviceNote: params.noteText.toLocaleUpperCase("tr-TR"),
          amount: params.tlAmount,
          postedAt: `${baseDay} ${nowTime}`,
          postedBy: "POSTING",
          folioBucket: targetFolio === "LOWER_SPLIT" ? "COMPANY" : "GUEST",
          splitOwner,
        },
      ],
      totalAmount: nextTotal,
      paymentStatus: nextPaymentStatus,
    };

    if (targetFolio === "LOWER_SPLIT") {
      const prevLowerFolios = Array.isArray(rData.lowerExtraFolios)
        ? (rData.lowerExtraFolios as Array<Record<string, unknown>>)
        : [];
      const hasSplit = prevLowerFolios.some((f) => f.id === splitOwner);
      if (!hasSplit) {
        updates.lowerExtraFolios = [
          ...prevLowerFolios,
          { id: splitOwner, label: "Şirket / Kişi Folyosu", type: "COMPANY" },
        ];
      }
    }

    await updateDoc(resRef, updates);
  };

  const handleSubmitOrder = async () => {
    if (!activeTargetRes || cartLines.length === 0 || isPosting) return;
    setIsPosting(true);
    setAccommFeedback(null);
    try {
      if (targetFolio === "LOWER_GUEST") {
        await onPostOrderToRoom({
          reservation: activeTargetRes,
          items: cartLines,
          folioBucket: "GUEST",
        });
      } else {
        for (const line of cartLines) {
          const eurTotal = Math.round(getCatalogItemEurPrice(line.catalogItem) * line.qty * 100) / 100;
          const tlTotal = Math.round(eurTotal * activeEurRate * 100) / 100;
          await postToSelectedFolio({
            tlAmount: tlTotal,
            eurEquivalent: eurTotal,
            noteText: `${line.catalogItem.category}: ${line.catalogItem.name} x${line.qty} (${eurTotal.toFixed(2)} €)`,
          });
        }
      }
      setCart({});
      setAccommFeedback({
        type: "ok",
        text: `Oda ${activeTargetRes.roomNumber} seçili folyosuna sepet başarıyla POST edildi.`,
      });
    } catch (err) {
      setAccommFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "POST işlemi başarısız oldu.",
      });
    } finally {
      setIsPosting(false);
    }
  };

  const openNewCatalogModal = () => {
    setEditingItem(null);
    setFormName("");
    setFormCategory("MİNİBAR");
    setFormPrice("5");
    setFormStock("30");
    setFormActive(true);
    setEditorOpen(true);
  };

  const openEditCatalogModal = (item: PosCatalogItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormPrice(String(item.unitPriceEur ?? getCatalogItemEurPrice(item)));
    setFormStock(String(item.stockQty));
    setFormActive(item.isActive);
    setEditorOpen(true);
  };

  const handleSaveCatalogForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingCatalog || !formName.trim()) return;
    setIsSavingCatalog(true);
    try {
      const id =
        editingItem?.id ||
        `POS-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const eurVal = Math.max(0, Number(formPrice) || 0);
      await onSaveCatalogItem(
        {
          id,
          name: formName.trim(),
          category: formCategory,
          unitPriceEur: eurVal,
          unitPriceTl: Math.round(eurVal * activeEurRate),
          stockQty: Math.max(0, Math.round(Number(formStock) || 0)),
          isActive: formActive,
        },
        !editingItem
      );
      setEditorOpen(false);
    } finally {
      setIsSavingCatalog(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] mx-auto w-full">
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-700 border border-indigo-200">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              POSTING — ODA FOLYOSUNA HARCAMA &amp; KONAKLAMA İŞLEME
            </h1>
            <p className="text-xs text-slate-500">
              Minibar, Laundry, Airport Transfer, Konaklama ve Paid-Out kalemlerini tek noktadan oda folyosuna işleyin
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewCatalogModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Katalog Ürünü Ekle</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Sol: Ürün Kataloğu */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                  categoryFilter === "ALL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tümü
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap ${
                    categoryFilter === cat
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ürün veya hizmet ara..."
                className="pl-8 pr-3 py-1.5 w-52 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredCatalog.map((item) => {
              const qtyInCart = cart[item.id] || 0;
              const eurPrice = getCatalogItemEurPrice(item);
              const tlPrice = eurPrice * activeEurRate;

              return (
                <div
                  key={item.id}
                  className={`bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border p-3 flex flex-col justify-between gap-2.5 ${
                    qtyInCart > 0
                      ? "border-indigo-500 ring-1 ring-indigo-500/30"
                      : "border-slate-200"
                  } ${!item.isActive ? "opacity-55" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-500 font-semibold">
                        {item.category}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 mt-0.5">
                        {item.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditCatalogModal(item)}
                        className="p-1 text-slate-400 hover:text-slate-800 cursor-pointer"
                        title="Düzenle"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteCatalogItem(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Sil"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div>
                      <div className="font-mono font-extrabold text-sm text-indigo-700 tabular-nums">
                        {eurPrice.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        ≈ {tlPrice.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
                        <Package className="w-3 h-3" />
                        <span>Stok: {item.stockQty}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {qtyInCart > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => adjustCart(item.id, -1)}
                            className="w-7 h-7 rounded border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-extrabold text-xs tabular-nums">
                            {qtyInCart}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={!item.isActive}
                        onClick={() => adjustCart(item.id, 1)}
                        className="px-2.5 h-7 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-extrabold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Ekle</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sağ: Oda Seçimi & Sepet POST */}
        <div className="lg:col-span-4 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-col gap-3 sticky top-4">
          <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-2 flex items-center justify-between">
            <span>Hızlı Oda Folyosuna POST Sepeti</span>
            <span className="text-[10px] font-mono bg-indigo-50 text-indigo-800 px-1.5 py-0.5 rounded font-bold">
              Kur: {activeEurRate.toFixed(2)} TL
            </span>
          </h2>

          <div className="flex flex-col gap-1.5 text-xs">
            <label className="font-bold text-slate-700">Konaklayan Oda (INHOUSE)</label>
            <select
              value={activeTargetRes?.id || ""}
              onChange={(e) => setSelectedResId(e.target.value)}
              className="w-full border border-slate-300 rounded px-2.5 py-2 font-bold bg-white focus:outline-none focus:border-indigo-600"
            >
              {inhouseReservations.length === 0 ? (
                <option value="">Aktif INHOUSE oda yok</option>
              ) : (
                inhouseReservations.map((r) => (
                  <option key={r.id} value={r.id}>
                    Oda {r.roomNumber} · {r.firstName} {r.lastName} ({r.resCode})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex flex-col gap-1.5 text-xs">
            <label className="font-bold text-slate-700">Hedef Folyo Seçimi (4 Seçenek)</label>
            <div className="flex flex-col gap-1.5">
              {(
                [
                  {
                    id: "UPPER_GUEST",
                    title: "1. ÜST FOLYO — Misafir Oda Folyosu",
                    sub: "Ana konaklama / oda folyosuna işlenir",
                    activeClass: "bg-emerald-700 text-white border-emerald-700",
                  },
                  {
                    id: "UPPER_SPLIT",
                    title: "2. ÜST FOLYO — Şirket / Kişi Folyosu",
                    sub: "Otomatik Üst Folyo Böl ile ek folyo açar",
                    activeClass: "bg-emerald-700 text-white border-emerald-700",
                  },
                  {
                    id: "LOWER_GUEST",
                    title: "3. ALT FOLYO — Misafir Oda Folyosu",
                    sub: "Ana ekstra / harcama folyosuna işlenir",
                    activeClass: "bg-indigo-700 text-white border-indigo-700",
                  },
                  {
                    id: "LOWER_SPLIT",
                    title: "4. ALT FOLYO — Şirket / Kişi Folyosu",
                    sub: "Otomatik Alt Folyo Böl ile ek folyo açar",
                    activeClass: "bg-indigo-700 text-white border-indigo-700",
                  },
                ] as const
              ).map((opt) => {
                const isSelected = targetFolio === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTargetFolio(opt.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-md border transition cursor-pointer ${
                      isSelected
                        ? `${opt.activeClass} shadow-xs`
                        : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">{opt.title}</div>
                    <div className={`text-[10px] mt-0.5 ${isSelected ? "text-white/85" : "text-slate-500"}`}>
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seçili Folyoya Manuel Tutar POST (Konaklama, Paid-Out, Transfer vb.) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAccommFeedback(null);
              if (!activeTargetRes) {
                setAccommFeedback({ type: "err", text: "Önce INHOUSE bir oda seçin." });
                return;
              }
              const num = Number(accommAmount);
              if (!Number.isFinite(num) || num <= 0) {
                setAccommFeedback({ type: "err", text: "0'dan büyük tutar girin." });
                return;
              }
              setIsPostingAccomm(true);
              try {
                const eurRate = activeEurRate > 0 ? activeEurRate : Number(exchangeRates?.EUR) || 38.5;
                const usdRate =
                  Number(activeTargetRes.checkInRates?.USD) > 0
                    ? Number(activeTargetRes.checkInRates?.USD)
                    : Number(exchangeRates?.USD) || 35.5;
                const tlAmount =
                  accommCurrency === "TRY"
                    ? Math.round(num * 100) / 100
                    : accommCurrency === "USD"
                      ? Math.round(num * usdRate * 100) / 100
                      : Math.round(num * eurRate * 100) / 100;
                const eurEquivalent = Math.round((tlAmount / eurRate) * 100) / 100;
                const curSym = accommCurrency === "EUR" ? "€" : accommCurrency === "USD" ? "$" : "TL";
                const defaultLabel =
                  targetFolio === "UPPER_GUEST" || targetFolio === "UPPER_SPLIT"
                    ? "KONAKLAMA"
                    : "MANUEL POST";
                const noteText = accommNote.trim()
                  ? `${accommNote.trim()} (${num.toLocaleString("tr-TR")} ${curSym})`
                  : `${defaultLabel} (${num.toLocaleString("tr-TR")} ${curSym})`;

                await postToSelectedFolio({
                  tlAmount,
                  eurEquivalent,
                  noteText,
                });
                setAccommFeedback({
                  type: "ok",
                  text: `Oda ${activeTargetRes.roomNumber} seçili folyosuna ${num.toLocaleString("tr-TR")} ${accommCurrency} (${tlAmount.toLocaleString("tr-TR")} TL) işlendi.`,
                });
                setAccommAmount("");
                setAccommNote("");
              } catch (err) {
                setAccommFeedback({
                  type: "err",
                  text: err instanceof Error ? err.message : "POST işlemi başarısız.",
                });
              } finally {
                setIsPostingAccomm(false);
              }
            }}
            className="border-t border-slate-200 pt-2.5 flex flex-col gap-2"
          >
            <div className="text-[11px] font-extrabold text-slate-700">
              Manuel Tutar POST (Konaklama / Özel Harcama)
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={accommCurrency}
                onChange={(e) => setAccommCurrency(e.target.value as "EUR" | "USD" | "TRY")}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-bold"
              >
                <option value="EUR">Euro (€)</option>
                <option value="USD">Dolar ($)</option>
                <option value="TRY">TL (₺)</option>
              </select>
              <input
                type="number"
                min={0.01}
                step="0.01"
                value={accommAmount}
                onChange={(e) => setAccommAmount(e.target.value)}
                placeholder="Tutar..."
                className="col-span-2 px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-mono font-bold"
              />
            </div>
            <input
              type="text"
              value={accommNote}
              onChange={(e) => setAccommNote(e.target.value)}
              placeholder="Açıklama (Konaklama, Transfer, Paid-Out...)"
              className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
            />
            <button
              type="submit"
              disabled={isPostingAccomm || !activeTargetRes}
              className="w-full py-1.5 px-3 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              {isPostingAccomm ? "İşleniyor..." : "Seçili Folyoya Manuel İşle"}
            </button>
          </form>

          {accommFeedback && (
            <div
              className={`px-2.5 py-2 rounded text-[11px] font-bold border ${
                accommFeedback.type === "ok"
                  ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                  : "bg-rose-50 border-rose-300 text-rose-900"
              }`}
            >
              {accommFeedback.text}
            </div>
          )}

          <div className="border-t border-slate-200 pt-2 flex flex-col gap-2">
            {cartLines.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Soldan ürün/hizmet ekleyerek oda folyosuna anında POST edebilirsiniz.
              </p>
            ) : (
              cartLines.map(({ catalogItem, qty }) => {
                const itemEur = getCatalogItemEurPrice(catalogItem) * qty;
                const itemTl = itemEur * activeEurRate;
                return (
                  <div
                    key={catalogItem.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 border-b border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {qty}x {catalogItem.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {getCatalogItemEurPrice(catalogItem).toLocaleString("tr-TR", { minimumFractionDigits: 2 })} € / adet
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-right">
                      <div>
                        <div className="font-mono font-bold text-indigo-700 tabular-nums">
                          {itemEur.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                          ≈ {itemTl.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })} TL
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => adjustCart(catalogItem.id, -qty)}
                        className="text-rose-600 hover:text-rose-800 cursor-pointer p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 flex flex-col gap-1 text-xs bg-indigo-50/50 p-2.5 rounded-lg border border-indigo-100">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-600">Sepet Toplamı (€)</span>
              <span className="font-mono font-extrabold text-base text-indigo-700 tabular-nums">
                {cartTotalEur.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 border-t border-indigo-100 pt-1">
              <span>Güncel TL Karşılığı</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                ≈ {cartTotalTl.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!activeTargetRes || cartLines.length === 0 || isPosting}
            onClick={() => void handleSubmitOrder()}
            className="w-full py-2.5 px-4 rounded-md bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isPosting
                ? "POST EDİLİYOR..."
                : activeTargetRes
                  ? `ODA ${activeTargetRes.roomNumber} FOLYOSUNA POST ET`
                  : "ODA SEÇİNİZ"}
            </span>
          </button>

          {itemRevenueSummary.byCategory.length > 0 && (
            <div className="border-t border-slate-200 pt-3 flex flex-col gap-1 text-[11px]">
              <div className="font-bold text-slate-700 mb-1">
                Kategori Bazlı POS Dağılımı
              </div>
              {itemRevenueSummary.byCategory.map(([cat, amt]) => (
                <div key={cat} className="flex items-center justify-between text-slate-600">
                  <span>{cat}</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {amt.toLocaleString("tr-TR")} TL
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Özet POS İstatistikleri (Sayfanın En Altı) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Aktif Katalog Ürünü</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
            {catalog.filter((c) => c.isActive).length}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Düşük Stok (&le; 5)</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-0.5">
            {catalog.filter((c) => c.isActive && c.stockQty <= 5).length}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Toplam POS Hareketi</div>
          <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-0.5">
            {itemRevenueSummary.totalPostsCount}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Toplam Ekstra POS Geliri</div>
          <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
            {itemRevenueSummary.totalPosTl.toLocaleString("tr-TR")} TL
          </div>
        </div>
      </div>

      {/* Katalog Düzenleme Modalı */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isSavingCatalog && setEditorOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-2xl border border-slate-300 w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-xs font-extrabold tracking-wide uppercase">
                {editingItem ? "POS Ürününü Düzenle" : "Yeni POS / Minibar Ürünü"}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCatalogForm} className="p-4 flex flex-col gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Ürün / Hizmet Adı *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Kategori</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as PosCatalogCategory)}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Birim Fiyat (EURO €)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Mevcut Stok</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formStock}
                    onChange={(e) => setFormStock(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold bg-white"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                />
                <span>Satışa Aktif</span>
              </label>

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
                  disabled={isSavingCatalog}
                  className="px-5 py-2 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isSavingCatalog ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
