import React, { useState } from "react";
import {
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Key,
  Shield,
  Webhook,
  Send,  Server,
  Activity,} from "lucide-react";
import type { HotelRoom, RoomCategory } from "../App";
import type { ChannelConnectionConfig, OtaProvider, OtaWebhookEventLog } from "../types/pms";

interface ChannelManagerModuleProps {
  channels: ChannelConnectionConfig[];
  logs: OtaWebhookEventLog[];
  rooms: HotelRoom[];
  categories: RoomCategory[];
  systemToday: string;
  formatTrDate: (iso: string) => string;
  onSaveChannelConfig: (config: ChannelConnectionConfig) => Promise<void>;
  onSimulateWebhook: (params: {
    provider: OtaProvider;
    eventAction: "NEW_RESERVATION" | "MODIFICATION" | "CANCELLATION";
    guestName: string;
    checkIn: string;
    checkOut: string;
    categoryId: string;
    totalAmount: number;
  }) => Promise<void>;
  onSyncChannel: (provider: OtaProvider) => Promise<void>;
}

const DEFAULT_PROVIDERS: { provider: OtaProvider; name: string; defaultCommission: number }[] = [
  { provider: "BOOKING_COM", name: "Booking.com Extranet / Connectivity API", defaultCommission: 18 },
  { provider: "EXPEDIA", name: "Expedia Partner Central (EPS API)", defaultCommission: 17 },
  { provider: "AIRBNB", name: "Airbnb API (Host Connectivity)", defaultCommission: 15 },
  { provider: "HOTELRUNNER", name: "HotelRunner Channel Manager Gateway", defaultCommission: 12 },
  { provider: "SITEMINDER", name: "SiteMinder (iGMS / YieldPlanet)", defaultCommission: 12 },
];

export default function ChannelManagerModule({
  channels,
  logs,
  categories,
  systemToday,  onSaveChannelConfig,
  onSimulateWebhook,
  onSyncChannel,
}: ChannelManagerModuleProps) {
  const [activeTab, setActiveTab] = useState<"CHANNELS" | "SIMULATOR" | "LOGS">("CHANNELS");

  // Local editable draft state for channel credentials
  const [channelDrafts, setChannelDrafts] = useState<Record<OtaProvider, ChannelConnectionConfig>>(() => {
    const map: Record<string, ChannelConnectionConfig> = {};
    DEFAULT_PROVIDERS.forEach((p) => {
      const existing = channels.find((c) => c.provider === p.provider);
      map[p.provider] = existing || {
        provider: p.provider,
        name: p.name,
        isActive: false,
        apiKey: "",
        apiSecret: "",
        hotelId: "",
        webhookUrl: `https://decamondo-bosphorus-pms.app/api/webhooks/${p.provider.toLowerCase()}`,
        syncStatus: "IDLE",
        autoAcceptReservations: true,
        defaultChannelCommission: p.defaultCommission,
      };
    });
    return map as Record<OtaProvider, ChannelConnectionConfig>;
  });

  const [savingProvider, setSavingProvider] = useState<OtaProvider | null>(null);
  const [syncingProvider, setSyncingProvider] = useState<OtaProvider | null>(null);

  // Simulator form state
  const [simProvider, setSimProvider] = useState<OtaProvider>("BOOKING_COM");
  const [simGuestName, setSimGuestName] = useState("Alexander Wright");
  const [simCheckIn, setSimCheckIn] = useState(systemToday);
  const [simCheckOut, setSimCheckOut] = useState(() => {
    const [y, m, d] = systemToday.split("-").map(Number);
    const dt = new Date(y, m - 1, d + 2);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  });
  const [simCategoryId, setSimCategoryId] = useState(() => categories[0]?.id || "CAT-1");
  const [simAmount, setSimAmount] = useState(7200);
  const [isSimulating, setIsSimulating] = useState(false);

  const handleSaveConfig = async (provider: OtaProvider) => {
    const draft = channelDrafts[provider];
    if (!draft) return;
    setSavingProvider(provider);
    try {
      await onSaveChannelConfig(draft);
    } finally {
      setSavingProvider(null);
    }
  };

  const handleRunSync = async (provider: OtaProvider) => {
    setSyncingProvider(provider);
    try {
      await onSyncChannel(provider);
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleTriggerSim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSimulating) return;
    setIsSimulating(true);
    try {
      await onSimulateWebhook({
        provider: simProvider,
        eventAction: "NEW_RESERVATION",
        guestName: simGuestName,
        checkIn: simCheckIn,
        checkOut: simCheckOut,
        categoryId: simCategoryId,
        totalAmount: Number(simAmount) || 5000,
      });
      setActiveTab("LOGS");
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Banner */}
      <div className="bg-[var(--pms-card-bg)] rounded-[var(--pms-radius)] border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
            <Globe className="w-6 h-6 text-indigo-700" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-black text-slate-900 tracking-tight truncate">
              Çift Yönlü Kanal Yöneticisi (OTA / Channel Manager)
            </h1>
            <p className="text-xs text-slate-500">
              Booking.com, Expedia, Airbnb ve diğer OTA kanallarından gelen rezervasyonların anlık webhook senkronizasyonu · Fiyat &amp; Müsaitlik Pushing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("CHANNELS")}
            className={`px-4 py-2 rounded-lg text-xs font-black tracking-wider transition cursor-pointer ${
              activeTab === "CHANNELS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            KANAL BAĞLANTILARI
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SIMULATOR")}
            className={`px-4 py-2 rounded-lg text-xs font-black tracking-wider transition cursor-pointer ${
              activeTab === "SIMULATOR"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            WEBHOOK SİMÜLATÖRÜ
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("LOGS")}
            className={`px-4 py-2 rounded-lg text-xs font-black tracking-wider transition cursor-pointer ${
              activeTab === "LOGS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            SENKRONİZASYON LOGLARI ({logs.length})
          </button>
        </div>
      </div>

      {/* TAB 1: KANAL BAĞLANTILARI & API BİLGİLERİ */}
      {activeTab === "CHANNELS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {DEFAULT_PROVIDERS.map((prov) => {
            const draft = channelDrafts[prov.provider] || {
              provider: prov.provider,
              name: prov.name,
              isActive: false,
              apiKey: "",
              apiSecret: "",
              hotelId: "",
              webhookUrl: `https://decamondo-bosphorus-pms.app/api/webhooks/${prov.provider.toLowerCase()}`,
              syncStatus: "IDLE",
              autoAcceptReservations: true,
              defaultChannelCommission: prov.defaultCommission,
            };
            const isSaving = savingProvider === prov.provider;
            const isSyncing = syncingProvider === prov.provider;

            return (
              <div
                key={prov.provider}
                className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <Server className="w-5 h-5 text-indigo-700" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-slate-900 truncate">
                        {prov.name}
                      </h2>
                      <span className="text-[11px] font-mono text-slate-500">
                        Komisyon: %{draft.defaultChannelCommission}
                      </span>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(e) =>
                        setChannelDrafts((prev) => ({
                          ...prev,
                          [prov.provider]: { ...draft, isActive: e.target.checked },
                        }))
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    <span className="ml-2 text-xs font-extrabold text-slate-700">
                      {draft.isActive ? "AKTİF" : "PASİF"}
                    </span>
                  </label>
                </div>

                <div className="flex flex-col gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                      Otel ID (Hotel ID / Property Key)
                    </label>
                    <input
                      type="text"
                      value={draft.hotelId}
                      onChange={(e) =>
                        setChannelDrafts((prev) => ({
                          ...prev,
                          [prov.provider]: { ...draft, hotelId: e.target.value },
                        }))
                      }
                      placeholder="Örn: SF-BOO-8192"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1 flex items-center gap-1">
                        <Key className="w-3 h-3 text-indigo-600" />
                        <span>API Anahtarı (API Key)</span>
                      </label>
                      <input
                        type="password"
                        value={draft.apiKey}
                        onChange={(e) =>
                          setChannelDrafts((prev) => ({
                            ...prev,
                            [prov.provider]: { ...draft, apiKey: e.target.value },
                          }))
                        }
                        placeholder="Canlı API Anahtarını Girin"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1 flex items-center gap-1">
                        <Shield className="w-3 h-3 text-indigo-600" />
                        <span>API Gizli Şifre (Secret Token)</span>
                      </label>
                      <input
                        type="password"
                        value={draft.apiSecret}
                        onChange={(e) =>
                          setChannelDrafts((prev) => ({
                            ...prev,
                            [prov.provider]: { ...draft, apiSecret: e.target.value },
                          }))
                        }
                        placeholder="Secret Token Girin"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1 flex items-center gap-1">
                      <Webhook className="w-3 h-3 text-indigo-600" />
                      <span>Gelen Webhook URL (Endpoint)</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={draft.webhookUrl}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-600 select-all"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 font-mono">
                      Son Senkronizasyon: <b>{draft.lastSyncedAt || "Henüz yapılmadı"}</b>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => void handleRunSync(prov.provider)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-indigo-600" : ""}`} />
                        <span>{isSyncing ? "Eşitleniyor..." : "Bağlantıyı Test Et"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveConfig(prov.provider)}
                        className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs tracking-wider uppercase shadow-xs cursor-pointer"
                      >
                        {isSaving ? "KAYDEDİLİYOR..." : "KAYDET"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: WEBHOOK SİMÜLATÖRÜ */}
      {activeTab === "SIMULATOR" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-2xl mx-auto w-full shadow-sm">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200 mb-5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center">
              <Webhook className="w-5 h-5 text-indigo-700" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">
                OTA Webhook Rezervasyon Simülatörü
              </h2>
              <p className="text-xs text-slate-500">
                Harici kanallardan (Booking.com, Expedia, vb.) gelecek anlık rezervasyon JSON payload verisini simüle edin.
              </p>
            </div>
          </div>

          <form onSubmit={handleTriggerSim} className="flex flex-col gap-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Kaynak Kanal (OTA Provider)
                </label>
                <select
                  value={simProvider}
                  onChange={(e) => setSimProvider(e.target.value as OtaProvider)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold bg-white text-slate-900"
                >
                  <option value="BOOKING_COM">Booking.com</option>
                  <option value="EXPEDIA">Expedia</option>
                  <option value="AIRBNB">Airbnb</option>
                  <option value="HOTELRUNNER">HotelRunner</option>
                  <option value="SITEMINDER">SiteMinder</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Misafir Adı Soyadı
                </label>
                <input
                  type="text"
                  required
                  value={simGuestName}
                  onChange={(e) => setSimGuestName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold bg-white text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Giriş Tarihi (Check-In)
                </label>
                <input
                  type="date"
                  required
                  value={simCheckIn}
                  onChange={(e) => setSimCheckIn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Çıkış Tarihi (Check-Out)
                </label>
                <input
                  type="date"
                  required
                  value={simCheckOut}
                  onChange={(e) => setSimCheckOut(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                  Oda Kategorisi
                </label>
                <select
                  value={simCategoryId}
                  onChange={(e) => setSimCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold bg-white text-slate-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.defaultRate} TL/gece)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase mb-1">
                Toplam Tutar (TL)
              </label>
              <input
                type="number"
                min={0}
                required
                value={simAmount}
                onChange={(e) => setSimAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono font-bold bg-white text-slate-900"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end">
              <button
                type="submit"
                disabled={isSimulating}
                className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs tracking-wider uppercase shadow-md cursor-pointer inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{isSimulating ? "İLETİLİYOR..." : "WEBHOOK REZERVASYONU GÖNDER"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: LOGS */}
      {activeTab === "LOGS" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-black text-slate-900">
                Gelen Webhook &amp; Senkronizasyon Logları
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Toplam {logs.length} olay kaydı
            </span>
          </div>

          {logs.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Henüz bir OTA webhook olayı kaydedilmedi. Webhook Simülatörü sekmesinden test rezervasyonu gönderebilirsiniz.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-[11px] font-bold text-slate-500">
                    <th className="py-3 px-4">Kanal (Provider)</th>
                    <th className="py-3 px-4">İşlem Türü</th>
                    <th className="py-3 px-4">Özet Bilgi (Payload)</th>
                    <th className="py-3 px-4">Zaman</th>
                    <th className="py-3 px-4 text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-mono">
                  {logs.map((lg) => (
                    <tr key={lg.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-indigo-900">
                        {lg.provider}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {lg.eventAction}
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-sans">
                        {lg.payloadSummary}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {lg.receivedAt}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            lg.status === "SUCCESS"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {lg.status === "SUCCESS" ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          <span>{lg.status}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
