import React, { useMemo, useState } from "react";
import {
  ShoppingBag,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Package,
} from "lucide-react";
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
  "KONAKLAMA BEDELİ",
  "DİĞER",
];

function normalizeCategory(category: PosCatalogCategory): PosCatalogCategory {
  return category === "GEÇ ÇIKIŞ / DİĞER" ? "DİĞER" : category;
}

export default function MinibarPosModule({
  catalog,
  exchangeRates,
  onSaveCatalogItem,
  onDeleteCatalogItem,
}: MinibarPosModuleProps) {
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | PosCatalogCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Katalog Ürün Ekle / Düzenle Modalı
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PosCatalogItem | null>(null);
  const [formName, setFormName] = useState("");
  const [formCategory, setFormCategory] = useState<PosCatalogCategory>("MİNİBAR");
  const [formPrice, setFormPrice] = useState("5");
  const [formStock, setFormStock] = useState("25");
  const [formActive, setFormActive] = useState(true);
  const [isSavingCatalog, setIsSavingCatalog] = useState(false);

  const isAccommodationCategory = formCategory === "KONAKLAMA BEDELİ";

  const activeEurRate = useMemo(() => {
    const r = Number(exchangeRates?.EUR);
    return Number.isFinite(r) && r > 0 ? r : 38.5;
  }, [exchangeRates]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    return catalog.filter((item) => {
      if (categoryFilter !== "ALL" && normalizeCategory(item.category) !== categoryFilter) {
        return false;
      }
      if (q && !item.name.toLocaleLowerCase("tr-TR").includes(q)) return false;
      return true;
    });
  }, [catalog, categoryFilter, searchQuery]);

  const openNewCatalogModal = () => {
    const initialCategory: PosCatalogCategory =
      categoryFilter !== "ALL" ? categoryFilter : "MİNİBAR";
    setEditingItem(null);
    setFormName("");
    setFormCategory(initialCategory);
    setFormPrice(initialCategory === "KONAKLAMA BEDELİ" ? "" : "5");
    setFormStock(initialCategory === "KONAKLAMA BEDELİ" ? "0" : "30");
    setFormActive(true);
    setEditorOpen(true);
  };

  const openEditCatalogModal = (item: PosCatalogItem) => {
    const normalized = normalizeCategory(item.category);
    const eurVal = item.unitPriceEur ?? getCatalogItemEurPrice(item);
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(normalized);
    setFormPrice(normalized === "KONAKLAMA BEDELİ" && eurVal === 0 ? "" : String(eurVal));
    setFormStock(normalized === "KONAKLAMA BEDELİ" ? "0" : String(item.stockQty));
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
          category: normalizeCategory(formCategory),
          unitPriceEur: eurVal,
          stockQty:
            formCategory === "KONAKLAMA BEDELİ"
              ? 0
              : Math.max(0, Math.round(Number(formStock) || 0)),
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
      {/* Üst Başlık */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-700 border border-indigo-200">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              POSTING — ÜRÜN, FİYAT VE KATEGORİ KATALOĞU
            </h1>
            <p className="text-xs text-slate-500">
              Oda folyolarına POST edilecek ürün, hizmet, kategori ve Euro (€) fiyatlarını buradan tanımlayın
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewCatalogModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Ürün / Hizmet Ekle</span>
        </button>
      </div>

      {/* Kategori Filtreleri ve Arama */}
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
            Tümü ({catalog.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                categoryFilter === cat
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ürün veya hizmet ara..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Tam Genişlikte Ürün / Fiyat / Kategori Kataloğu */}
      {filteredCatalog.length === 0 ? (
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-10 text-center text-xs font-semibold text-slate-500">
          Bu kategoride tanımlı ürün veya hizmet bulunmuyor.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredCatalog.map((item) => {
            const displayCategory = normalizeCategory(item.category);
            const isAccommodation = displayCategory === "KONAKLAMA BEDELİ";
            const eurPrice = getCatalogItemEurPrice(item);
            const tlPrice = eurPrice * activeEurRate;
            return (
              <div
                key={item.id}
                className={`bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3.5 flex flex-col justify-between gap-3 ${
                  !item.isActive ? "opacity-55" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-[10px] font-extrabold text-slate-700">
                      {displayCategory}
                    </span>
                    <div className="text-xs font-extrabold text-slate-900 mt-1.5">
                      {item.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCatalogModal(item)}
                      className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="Düzenle"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteCatalogItem(item.id)}
                      className="p-1.5 rounded hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-end justify-between gap-2 pt-2.5 border-t border-slate-100">
                  <div>
                    {isAccommodation && eurPrice <= 0 ? (
                      <div className="text-xs font-extrabold text-indigo-700">
                        Manuel Fiyat
                      </div>
                    ) : (
                      <>
                        <div className="font-mono font-extrabold text-base text-indigo-700 tabular-nums">
                          {eurPrice.toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{" "}
                          €
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          ≈{" "}
                          {tlPrice.toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{" "}
                          TL
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        item.isActive
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {item.isActive ? "Aktif" : "Pasif"}
                    </span>
                    {!isAccommodation && (
                      <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                        <Package className="w-3 h-3" />
                        <span>Stok: {item.stockQty}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Alt Özet İstatistikleri */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Aktif Katalog Ürünü</div>
          <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums mt-0.5">
            {catalog.filter((c) => c.isActive).length}
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Düşük Stok (&le; 5)</div>
          <div className="text-xl font-extrabold text-amber-700 font-mono tabular-nums mt-0.5">
            {
              catalog.filter(
                (c) =>
                  c.isActive &&
                  normalizeCategory(c.category) !== "KONAKLAMA BEDELİ" &&
                  c.stockQty <= 5
              ).length
            }
          </div>
        </div>
        <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 px-4 py-3">
          <div className="text-[11px] font-bold text-slate-500">Güncel Euro Kuru</div>
          <div className="text-xl font-extrabold text-indigo-700 font-mono tabular-nums mt-0.5">
            {activeEurRate.toFixed(2)} TL
          </div>
        </div>
      </div>

      {/* Katalog Ürün Ekle / Düzenle Modalı */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wide">
                {editingItem ? "Ürün / Hizmet Düzenle" : "Yeni Ürün / Hizmet Ekle"}
              </span>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1 rounded hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCatalogForm} className="p-4 flex flex-col gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ürün / Hizmet Adı *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={
                    isAccommodationCategory
                      ? "Örn: Ek Gece Konaklama Bedeli"
                      : "Örn: Airport Transfer (IST)"
                  }
                  className="w-full px-3 py-2 rounded border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Kategori</label>
                <select
                  value={formCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as PosCatalogCategory;
                    setFormCategory(nextCat);
                    if (nextCat === "KONAKLAMA BEDELİ") {
                      setFormStock("0");
                      if (!editingItem && formPrice === "5") {
                        setFormPrice("");
                      }
                    } else if (!editingItem && formPrice === "") {
                      setFormPrice("5");
                    }
                  }}
                  className="w-full px-3 py-2 rounded border border-slate-300 bg-white font-bold"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className={isAccommodationCategory ? "grid grid-cols-1 gap-3" : "grid grid-cols-2 gap-3"}>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {isAccommodationCategory
                      ? "Birim Fiyat (€) — Manuel Giriş"
                      : "Birim Fiyat (€)"}
                  </label>
                  <input
                    type="number"
                    required={!isAccommodationCategory}
                    min={0}
                    step="0.01"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder={
                      isAccommodationCategory ? "Manuel tutar (opsiyonel)" : undefined
                    }
                    className="w-full px-3 py-2 rounded border border-slate-300 font-mono font-bold"
                  />
                </div>
                {!isAccommodationCategory && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Stok Adedi</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formStock}
                      onChange={(e) => setFormStock(e.target.value)}
                      className="w-full px-3 py-2 rounded border border-slate-300 font-mono font-bold"
                    />
                  </div>
                )}
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                />
                <span>Aktif (Katalogda Göster)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-3 py-2 rounded border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSavingCatalog}
                  className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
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
