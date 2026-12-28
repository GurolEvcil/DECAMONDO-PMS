import React, { useEffect, useMemo, useState } from "react";
import { Building2, Search, AlertTriangle, X, Receipt } from "lucide-react";
import type { CrmAgencyAccount, DepositReceiptData } from "../../types/crm";
import type { KasaCurrency, KasaFxRate, LedgerPaymentChannel } from "../../types/kasa";
import { subscribeCrmAgencyAccounts } from "../../services/crmAgencyService";
import { postAgencyAdvanceOrDeposit, type KasaActor } from "../../services/kasaService";

interface AgencyAdvanceModalProps {
  open: boolean;
  businessDate: string;
  shiftId: string | null;
  fxRates: KasaFxRate[];
  actor: KasaActor;
  onClose: () => void;
  onGoToCrmAgencies?: () => void;
  onReceiptReady: (receipt: DepositReceiptData) => void;
  onNotify: (type: "success" | "error", text: string) => void;
}

export default function AgencyAdvanceModal({
  open,
  businessDate,
  shiftId,
  fxRates,
  actor,
  onClose,
  onGoToCrmAgencies,
  onReceiptReady,
  onNotify,
}: AgencyAdvanceModalProps) {
  const [accounts, setAccounts] = useState<CrmAgencyAccount[]>([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [scope, setScope] = useState<"POOL_ADVANCE" | "LINKED_RESERVATIONS">("POOL_ADVANCE");
  const [currency, setCurrency] = useState<KasaCurrency>("TRY");
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<LedgerPaymentChannel>("BANK");
  const [bankRefNo, setBankRefNo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    return subscribeCrmAgencyAccounts(setAccounts);
  }, [open]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status === "ACTIVE"),
    [accounts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR");
    if (!q) return activeAccounts;
    return activeAccounts.filter(
      (a) =>
        a.title.toLocaleLowerCase("tr-TR").includes(q) ||
        a.code.toLocaleLowerCase("tr-TR").includes(q) ||
        a.taxId.includes(q)
    );
  }, [activeAccounts, search]);

  const selected = useMemo(
    () => activeAccounts.find((a) => a.id === selectedId) || null,
    [activeAccounts, selectedId]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) {
      onNotify("error", "Önce CRM'de kayıtlı aktif bir acenta profili seçmelisiniz.");
      return;
    }
    if (!shiftId) {
      onNotify("error", "Açık günlük kasa bulunamadı.");
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      onNotify("error", "Geçerli bir tutar girin.");
      return;
    }
    setBusy(true);
    try {
      const res = await postAgencyAdvanceOrDeposit({
        businessDate,
        crmAccountId: selected.id,
        scope,
        shiftId,
        currency,
        amount: amt,
        paymentChannel: channel,
        bankRefNo,
        note,
        fxRates,
        actor,
      });
      onNotify("success", `Acenta avansı kaydedildi (${res.receiptNo}).`);
      onReceiptReady({
        receiptNo: res.receiptNo,
        businessDate,
        issuedAt: new Date().toISOString(),
        mode: "AGENCY_ADVANCE",
        payerTitle: selected.title,
        payerTaxId: selected.taxId,
        payerTaxOffice: selected.taxOffice,
        crmAccountCode: selected.code,
        scopeLabel:
          scope === "POOL_ADVANCE"
            ? "Genel Acenta Avans Havuzu (340.02)"
            : "Rezervasyon Eşleştirmeli Acenta Avansı (340.02)",
        lines: [
          {
            channel,
            currency,
            amount: amt,
            fxRate: res.entry.fx_rate,
            tryAmount: Math.abs(res.entry.base_amount),
            docNo: bankRefNo || res.receiptNo,
          },
        ],
        totalTry: Math.abs(res.entry.base_amount),
        remainingAdvanceOrDepositTry: res.newAdvanceBalanceTry,
        cashierName: actor.name,
        note,
      });
      onClose();
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Acenta avansı kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Building2 className="w-4 h-4 text-amber-300" />
            <span>ACENTA / KURUMSAL AVANS TAHSİLATI (TDHP 340.02)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-3 text-xs">
          {/* 1. Zorunlu CRM Acenta Seçici */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold uppercase text-slate-700">
              1. Adım (Zorunlu): CRM Acenta / Şirket Profili Seç
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Unvan, VKN veya CRM Kodu (AGN-...) ile ara..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Bu acenta CRM&apos;de kayıtlı değil — Önce CRM&apos;de Acenta Profili Oluştur</span>
                </div>
                <p className="text-[11px] text-amber-800">
                  Kurumsal avans veya depozito almadan önce CRM modülünde aktif bir acenta profili açılması zorunludur.
                </p>
                {onGoToCrmAgencies && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToCrmAgencies();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] cursor-pointer"
                  >
                    CRM Acenta Oluşturma Ekranına Git →
                  </button>
                )}
              </div>
            ) : (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                required
              >
                <option value="">-- Aktif CRM Acenta Seçiniz --</option>
                {filtered.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} · {a.title} (VKN: {a.taxId}) — Mevcut Avans: {a.advanceBalanceTry.toFixed(2)} TL
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 2. Tahsilat Alanları (Acenta seçilmeden kilitli) */}
          <fieldset disabled={!selected} className="space-y-3 disabled:opacity-50">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-slate-700">
                Ödeme Kapsamı
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "POOL_ADVANCE" | "LINKED_RESERVATIONS")}
                  className="mt-1 w-full px-2 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="POOL_ADVANCE">Genel Acenta Avans Havuzu</option>
                  <option value="LINKED_RESERVATIONS">Bağlı Rezervasyonlara Dağıt</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Ödeme Kanalı
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as LedgerPaymentChannel)}
                  className="mt-1 w-full px-2 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="BANK">Banka Havale / EFT</option>
                  <option value="CASH">Nakit</option>
                  <option value="POS_TERMINAL">Fiziksel POS</option>
                  <option value="VIRTUAL_POS">Sanal POS</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="col-span-2 text-[11px] font-bold text-slate-700">
                Tutar
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Döviz
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as KasaCurrency)}
                  className="mt-1 w-full px-2 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                >
                  <option value="TRY">TRY</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="GBP">GBP</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Banka Dekont / Referans No"
                value={bankRefNo}
                onChange={(e) => setBankRefNo(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <input
                type="text"
                placeholder="Açıklama / Not"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={!selected || busy}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Receipt className="w-4 h-4 text-amber-300" />
              <span>{busy ? "Kaydediliyor..." : "Avansı Kaydet & Alındı Makbuzu Oluştur"}</span>
            </button>
          </fieldset>
        </form>
      </div>
    </div>
  );
}
