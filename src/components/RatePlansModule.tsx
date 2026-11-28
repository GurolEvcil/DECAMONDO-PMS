import React, { useMemo, useState } from "react";
import {
  Tag,
  Plus,
  Trash2,
  X,
  TrendingUp,
} from "lucide-react";
import type { Reservation, RoomCategory } from "../App";
import type { BookingChannel, RatePlan, RatePlanType } from "../types/pms";

interface RatePlansModuleProps {
  ratePlans: RatePlan[];
  categories: RoomCategory[];
  reservations: Reservation[];
  systemToday: string;
  eurRate: number;
  formatTrDate: (iso: string) => string;
  onSaveRatePlan: (plan: RatePlan, isNew: boolean) => Promise<void>;
  onDeleteRatePlan: (planId: string) => Promise<void>;
}

const CHANNEL_LABELS: Record<BookingChannel, string> = {
  DIRECT: "Direct (Web / Walk-In)",
  BOOKING_COM: "Booking.com",
  EXPEDIA: "Expedia",
  AGENCY: "Acenta / Tur Operatörü",
  CORPORATE: "Kurumsal Sözleşme",
};

const PLAN_TYPE_LABELS: Record<RatePlanType, string> = {
  SEASONAL: "Sezon Fiyatı",
  PROMO: "Promo Kodu",
  CORPORATE: "Kurumsal",
  CHANNEL: "Kanal / OTA",
};

export function computeEffectiveNightlyEur(
  baseEur: number,
  plan: RatePlan | null
): number {
  if (!plan || !plan.isActive) return Math.max(0, Math.round(baseEur));
  if (plan.adjustmentType === "FIXED_EUR") {
    return Math.max(0, Math.round(baseEur + plan.adjustmentValue));
  }
  return Math.max(0, Math.round(baseEur * (1 + plan.adjustmentValue / 100)));
}

export default function RatePlansModule({
  ratePlans,
  categories,
  reservations,
  systemToday,
  eurRate,
  formatTrDate,
  onSaveRatePlan,
  onDeleteRatePlan,
}: RatePlansModuleProps) {
  const [typeFilter, setTypeFilter] = useState<"ALL" | RatePlanType>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<RatePlan | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Simulator state
  const [simCategoryId, setSimCategoryId] = useState(categories[0]?.id || "");
  const [simPlanId, setSimPlanId] = useState<string>("");

  // Form states
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [planType, setPlanType] = useState<RatePlanType>("SEASONAL");
  const [channelName, setChannelName] = useState<BookingChannel>("DIRECT");
  const [categoryId, setCategoryId] = useState("ALL");
  const [startDate, setStartDate] = useState(systemToday);
  const [endDate, setEndDate] = useState("2026-12-31");
  const [adjustmentType, setAdjustmentType] = useState<"PERCENT" | "FIXED_EUR">(
    "PERCENT"
  );
  const [adjustmentValue, setAdjustmentValue] = useState("-10");
  const [promoCode, setPromoCode] = useState("");
  const [commissionPercent, setCommissionPercent] = useState("0");
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState("");

  const getCategoryName = (catId: string) =>
    catId === "ALL"
      ? "Tüm Oda Tipleri"
      : categories.find((c) => c.id === catId)?.name || catId;

  const filteredPlans = useMemo(() => {
    return ratePlans.filter(
      (p) => typeFilter === "ALL" || p.planType === typeFilter
    );
  }, [ratePlans, typeFilter]);

  // Channel Revenue & Commission Breakdown
  const channelStats = useMemo(() => {
    const map = new Map<
      BookingChannel,
      { count: number; grossTl: number; commissionTl: number; netTl: number }
    >();
    (
      ["DIRECT", "BOOKING_COM", "EXPEDIA", "AGENCY", "CORPORATE"] as BookingChannel[]
    ).forEach((ch) =>
      map.set(ch, { count: 0, grossTl: 0, commissionTl: 0, netTl: 0 })
    );

    reservations.forEach((r) => {
      if (r.lifecycle === "CANCELLED") return;
      const ch = (r.channelName || "DIRECT") as BookingChannel;
      const bucket = map.get(ch) || {
        count: 0,
        grossTl: 0,
        commissionTl: 0,
        netTl: 0,
      };
      const gross = Number(r.totalAmount) || 0;
      const commPct = Number(r.commissionPercent) || 0;
      const commTl = Math.round((gross * commPct) / 100);
      bucket.count += 1;
      bucket.grossTl += gross;
      bucket.commissionTl += commTl;
      bucket.netTl += gross - commTl;
      map.set(ch, bucket);
    });

    return Array.from(map.entries());
  }, [reservations]);

  const simBaseEur = useMemo(() => {
    const cat = categories.find((c) => c.id === simCategoryId) || categories[0];
    if (!cat) return 100;
    return Math.round((cat.defaultRate || 3500) / Math.max(1, eurRate));
  }, [categories, simCategoryId, eurRate]);

  const simPlan = useMemo(
    () => ratePlans.find((p) => p.id === simPlanId) || null,
    [ratePlans, simPlanId]
  );

  const simGrossEur = computeEffectiveNightlyEur(simBaseEur, simPlan);
  const simCommPct = simPlan?.commissionPercent || 0;
  const simNetEur = Math.round(simGrossEur * (1 - simCommPct / 100));

  const openCreateModal = () => {
    setEditingPlan(null);
    setName("");
    setCode("");
    setPlanType("SEASONAL");
    setChannelName("DIRECT");
    setCategoryId("ALL");
    setStartDate(systemToday);
    setEndDate("2026-12-31");
    setAdjustmentType("PERCENT");
    setAdjustmentValue("-10");
    setPromoCode("");
    setCommissionPercent("0");
    setIsActive(true);
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (plan: RatePlan) => {
    setEditingPlan(plan);
    setName(plan.name);
    setCode(plan.code);
    setPlanType(plan.planType);
    setChannelName(plan.channelName);
    setCategoryId(plan.categoryId);
    setStartDate(plan.startDate);
    setEndDate(plan.endDate);
    setAdjustmentType(plan.adjustmentType);
    setAdjustmentValue(String(plan.adjustmentValue));
    setPromoCode(plan.promoCode);
    setCommissionPercent(String(plan.commissionPercent));
    setIsActive(plan.isActive);
    setNotes(plan.notes);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !name.trim()) return;
    setIsSaving(true);
    try {
      const id =
        editingPlan?.id ||
        `RP-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      await onSaveRatePlan(
        {
          id,
          name: name.trim(),
          code: (code.trim() || name.trim().slice(0, 8)).toUpperCase(),
          planType,
          channelName,
          categoryId,
          startDate: startDate || systemToday,
          endDate: endDate || "2026-12-31",
          adjustmentType,
          adjustmentValue: Number(adjustmentValue) || 0,
          promoCode: promoCode.trim().toUpperCase(),
          commissionPercent: Math.max(0, Math.min(60, Number(commissionPercent) || 0)),
          isActive,
          notes: notes.trim(),
        },
        !editingPlan
      );
      setModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-[1440px] mx-auto w-full">
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-700 border border-emerald-200">
            <Tag className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-extrabold text-slate-900 tracking-wide">
              FİYAT, KAMPANYA &amp; KANAL YÖNETİMİ (RATE PLANS)
            </h1>
            <p className="text-xs text-slate-500">
              Sezonluk fiyat kuralları, promo kodları, kurumsal sözleşmeler ve OTA komisyon net gelir hesabı
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Fiyat Planı / Promo</span>
        </button>
      </div>

      {/* Canlı Fiyat & Komisyon Simülatörü + Kanal Ciro Özeti */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-col gap-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>Canlı Fiyat &amp; Net Komisyon Simülatörü</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label className="font-bold text-slate-600 block mb-1">Oda Tipi</label>
              <select
                value={simCategoryId}
                onChange={(e) => setSimCategoryId(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-600 block mb-1">Uygulanacak Plan</label>
              <select
                value={simPlanId}
                onChange={(e) => setSimPlanId(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
              >
                <option value="">Rack Rate (Baz Fiyat)</option>
                {ratePlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.adjustmentValue > 0 ? `+${p.adjustmentValue}` : p.adjustmentValue}
                    {p.adjustmentType === "PERCENT" ? "%" : "€"})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Baz Rack (EUR)</div>
              <div className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                {simBaseEur} €
              </div>
            </div>
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Satış Fiyatı</div>
              <div className="font-mono font-extrabold text-sky-700 text-sm tabular-nums">
                {simGrossEur} €
              </div>
              <div className="text-[10px] font-mono text-slate-500">
                {Math.round(simGrossEur * eurRate).toLocaleString("tr-TR")} TL
              </div>
            </div>
            <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] text-emerald-800">Net (%{simCommPct} Kom.)</div>
              <div className="font-mono font-extrabold text-emerald-700 text-sm tabular-nums">
                {simNetEur} €
              </div>
              <div className="text-[10px] font-mono text-emerald-700">
                {Math.round(simNetEur * eurRate).toLocaleString("tr-TR")} TL
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-4 flex flex-col gap-2">
          <div className="text-xs font-extrabold text-slate-900">
            Kanal Bazlı Brüt Ciro &amp; Komisyon Sonrası Net Gelir
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px]">
                  <th className="py-2 px-2.5">Satış Kanalı</th>
                  <th className="py-2 px-2.5 text-right">Rez.</th>
                  <th className="py-2 px-2.5 text-right">Brüt Ciro</th>
                  <th className="py-2 px-2.5 text-right">Komisyon</th>
                  <th className="py-2 px-2.5 text-right">Net Gelir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                {channelStats.map(([ch, st]) => (
                  <tr key={ch}>
                    <td className="py-2 px-2.5 font-sans font-bold text-slate-800">
                      {CHANNEL_LABELS[ch]}
                    </td>
                    <td className="py-2 px-2.5 text-right">{st.count}</td>
                    <td className="py-2 px-2.5 text-right">
                      {st.grossTl.toLocaleString("tr-TR")} TL
                    </td>
                    <td className="py-2 px-2.5 text-right text-rose-700">
                      -{st.commissionTl.toLocaleString("tr-TR")} TL
                    </td>
                    <td className="py-2 px-2.5 text-right font-bold text-emerald-700">
                      {st.netTl.toLocaleString("tr-TR")} TL
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Filtre */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "ALL", label: `Tüm Planlar (${ratePlans.length})` },
              { id: "SEASONAL", label: "Sezonluk" },
              { id: "PROMO", label: "Promo Kodları" },
              { id: "CORPORATE", label: "Kurumsal" },
              { id: "CHANNEL", label: "OTA / Kanal" },
            ] as { id: "ALL" | RatePlanType; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                typeFilter === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Plan Listesi */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold text-[11px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Plan Adı &amp; Kod</th>
                <th className="py-2.5 px-3">Tip / Kanal</th>
                <th className="py-2.5 px-3">Kapsam (Oda Tipi &amp; Tarih)</th>
                <th className="py-2.5 px-3 text-right">Fiyat Etkisi</th>
                <th className="py-2.5 px-3 text-right">Komisyon</th>
                <th className="py-2.5 px-3">Durum</th>
                <th className="py-2.5 px-3 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredPlans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Kayıtlı fiyat planı bulunmuyor.
                  </td>
                </tr>
              ) : (
                filteredPlans.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {p.code}
                        {p.promoCode ? ` · PROMO: ${p.promoCode}` : ""}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">
                        {PLAN_TYPE_LABELS[p.planType]}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {CHANNEL_LABELS[p.channelName]}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">
                        {getCategoryName(p.categoryId)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {formatTrDate(p.startDate)} — {formatTrDate(p.endDate)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-extrabold tabular-nums">
                      <span
                        className={
                          p.adjustmentValue < 0 ? "text-emerald-700" : "text-amber-700"
                        }
                      >
                        {p.adjustmentValue > 0 ? `+${p.adjustmentValue}` : p.adjustmentValue}
                        {p.adjustmentType === "PERCENT" ? "%" : " €"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      %{p.commissionPercent}
                    </td>
                    <td className="py-2.5 px-3 font-bold">
                      <span
                        className={
                          p.isActive ? "text-emerald-700" : "text-slate-400"
                        }
                      >
                        {p.isActive ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                        >
                          Düzenle
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteRatePlan(p.id)}
                          className="p-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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
                {editingPlan ? "Fiyat Planını Düzenle" : "Yeni Fiyat Planı / Kampanya"}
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
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Plan Adı *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn: Erken Rezervasyon %15"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Plan Kodu</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="EARLY15"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono uppercase bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Plan Tipi</label>
                  <select
                    value={planType}
                    onChange={(e) => setPlanType(e.target.value as RatePlanType)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="SEASONAL">Sezon Fiyatı</option>
                    <option value="PROMO">Promo Kodu</option>
                    <option value="CORPORATE">Kurumsal</option>
                    <option value="CHANNEL">Kanal / OTA</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kanal</label>
                  <select
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value as BookingChannel)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    {(Object.keys(CHANNEL_LABELS) as BookingChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Oda Tipi</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="ALL">Tüm Oda Tipleri</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Başlangıç Tarihi</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bitiş Tarihi</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Fiyat Değişimi Tipi</label>
                  <select
                    value={adjustmentType}
                    onChange={(e) =>
                      setAdjustmentType(e.target.value as "PERCENT" | "FIXED_EUR")
                    }
                    className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="PERCENT">Yüzde (%)</option>
                    <option value="FIXED_EUR">Sabit Fark (EUR €)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Değer (- indirim / + zam)
                  </label>
                  <input
                    type="number"
                    value={adjustmentValue}
                    onChange={(e) => setAdjustmentValue(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Komisyon (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={commissionPercent}
                    onChange={(e) => setCommissionPercent(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono font-bold bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Promo Kodu (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Örn: YAZ2026"
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono uppercase bg-white"
                  />
                </div>
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                  />
                  <span>Plan Aktif</span>
                </label>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Notlar</label>
                <input
                  type="text"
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
                  className="px-5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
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
