import { useIsMobileViewport } from "../hooks/useIsMobileViewport";
import MobileFieldApp from "./mobile/MobileFieldApp";
import { Download, Plus } from "lucide-react";
import React, { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { ArrowLeft, LogOut, Smartphone, Sparkles, Wrench } from "lucide-react";
import { db } from "../firebase";
import { loginWithSubscribedPhone } from "../services/phoneSubscriptionService";
import type { PhoneSubscription } from "../types/pms";
import TechMessagingPanel from "./TechMessagingPanel";
import HkMessagingPanel from "./HkMessagingPanel";
import CrossDeptAlertOverlay from "./CrossDeptAlertOverlay";
import type { PmsRoomSummary } from "./ReceptionTicketCreateModal";

const STORAGE_KEY = "decamondo_apk_phone_session";

interface PhoneSubscriberPortalProps {
  onBackToGoogleLogin?: () => void;
}

export default function PhoneSubscriberPortal({
  onBackToGoogleLogin,
}: PhoneSubscriberPortalProps) {
  const [phoneInput, setPhoneInput] = useState("");
  const [subscription, setSubscription] = useState<PhoneSubscription | null>(null);
  const isMobile = useIsMobileViewport(767);
  const [activeTab, setActiveTab] = useState<"TECH" | "HK">("TECH");
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);
  const [installDismissed, setInstallDismissed] = useState(false);
  const isStandalone = typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true);
  const isIos = typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);
  const [rooms, setRooms] = useState<PmsRoomSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const savedPhone = localStorage.getItem(STORAGE_KEY);
    if (!savedPhone) return;
    setIsLoading(true);
    loginWithSubscribedPhone(savedPhone)
      .then((sub) => {
        setSubscription(sub);
        setActiveTab(sub.channels.includes("TECH") ? "TECH" : "HK");
      })
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    if (!subscription) return;
    const unsub = onSnapshot(collection(db, "rooms"), (snap) => {
      const list: PmsRoomSummary[] = snap.docs.map((d) => {
        const data = d.data() || {};
        const physicalStatus = String(data.physicalStatus || "AVAILABLE");
        const isDirty = Boolean(data.isDirty);
        return {
          roomNumber: String(data.roomNumber || d.id),
          physicalStatus,
          isDirty,
          occupancyLabel:
            physicalStatus === "OUT_OF_ORDER"
              ? "Arızalı (OOO)"
              : isDirty
                ? "Kirli"
                : "Müsait",
        };
      });
      setRooms(list);
    });
    return () => unsub();
  }, [subscription]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const sub = await loginWithSubscribedPhone(phoneInput);
      localStorage.setItem(STORAGE_KEY, sub.normalizedPhone);
      setSubscription(sub);
      setActiveTab(sub.channels.includes("TECH") ? "TECH" : "HK");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSubscription(null);
    setPhoneInput("");
  };

  if (!subscription) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                DeCamondo Saha APK Girişi
              </div>
              <h1 className="text-lg font-extrabold">
                Telefon Numarası ile Bağlan
              </h1>
            </div>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Google hesabı veya şifre gerekmez. Ayarlar ekranında abonelik
            oluşturulan telefon numaranızı girerek anlık arıza ve görev
            mesajlaşmasına katılabilirsiniz.
          </p>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-700 text-rose-200 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Kayıtlı Telefon Numaranız
              </label>
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="0555 123 45 67"
                className="w-full rounded-xl bg-zinc-800 border border-zinc-700 px-3.5 py-2.5 text-sm font-mono font-bold text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-sm font-extrabold cursor-pointer transition"
            >
              {isLoading ? "Doğrulanıyor..." : "Mesajlaşmaya Giriş Yap"}
            </button>
          </form>

          {onBackToGoogleLogin && (
            <button
              type="button"
              onClick={onBackToGoogleLogin}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-zinc-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Yönetici / Resepsiyon Google Girişine Dön</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const forceMobile = typeof window !== "undefined" && ["hk", "tech"].includes(new URLSearchParams(window.location.search).get("mobile")?.toLowerCase() || "");
  if (isMobile || forceMobile) {
    return (
      <MobileFieldApp
        staffName={subscription.name}
        staffPhone={subscription.phone}
        staffRole={subscription.role}
        channels={subscription.channels}
        rooms={rooms}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-zinc-950 flex flex-col">
      <header className="bg-slate-900 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
            {subscription.role} • {subscription.phone}
          </div>
          <div className="text-sm font-extrabold">{subscription.name}</div>
        </div>

        <div className="flex items-center gap-2">
          {subscription.channels.includes("TECH") && (
            <button
              type="button"
              onClick={() => setActiveTab("TECH")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                activeTab === "TECH"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-zinc-800 text-zinc-300"
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Teknik Servis</span>
            </button>
          )}
          {subscription.channels.includes("HK") && (
            <button
              type="button"
              onClick={() => setActiveTab("HK")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                activeTab === "HK"
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-800 text-zinc-300"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Housekeeping</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            title="Çıkış"
            className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-zinc-300" />
          </button>
        </div>
      </header>

      {/* Uygulamayı Telefona Yükle (Standalone modda otomatik gizlenir) */}
      {!isStandalone && !installDismissed && (installPrompt || isIos) && (
        <div className="bg-indigo-600 text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {isIos
                ? "Uygulama olarak kur: Paylaş → Ana Ekrana Ekle"
                : "Daha hızlı kullanım için Uygulamayı Telefona Yükle"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={() => {
                  void installPrompt.prompt();
                  setInstallDismissed(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-white text-indigo-700 font-extrabold text-[11px] cursor-pointer"
              >
                Yükle
              </button>
            )}
            <button
              type="button"
              onClick={() => setInstallDismissed(true)}
              className="px-2 py-1 rounded-lg bg-indigo-700/80 text-white text-[11px] cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Kompakt Yatay KPI Özet Şeridi */}
      <div className="bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900">
          Kirli: {rooms.filter((r) => r.isDirty).length}
        </span>
        <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900">
          Temiz: {rooms.filter((r) => !r.isDirty && r.physicalStatus !== "OUT_OF_ORDER" && r.physicalStatus !== "OUT_OF_SERVICE").length}
        </span>
        <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-100 text-rose-900">
          OOO / OOS: {rooms.filter((r) => r.physicalStatus === "OUT_OF_ORDER" || r.physicalStatus === "OUT_OF_SERVICE" || r.physicalStatus === "CLOSED_TO_SALES").length}
        </span>
        <span className="shrink-0 px-3 py-1 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700">
          Toplam Oda: {rooms.length}
        </span>
      </div>

      <main className="p-3 sm:p-4 max-w-6xl w-full mx-auto flex-1">
        {activeTab === "TECH" ? (
          <TechMessagingPanel
            rooms={rooms}
            currentUserRole={subscription.role}
            currentUserName={subscription.name}
          />
        ) : (
          <HkMessagingPanel
            rooms={rooms}
            currentUserRole={subscription.role}
            currentUserName={subscription.name}
          />
        )}
      </main>

      <CrossDeptAlertOverlay
        currentUserRole={subscription.role}
        onSelectChannel={(dept) => {
          if (subscription.channels.includes(dept)) {
            setActiveTab(dept);
          }
        }}
      />
    </div>
  );
}
