import { DoorOpen } from "lucide-react";
import RoomStatusQuickSheet from "./RoomStatusQuickSheet";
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
  const [activeTab, setActiveTab] = useState<"TECH" | "HK">("TECH");
  const [roomsTabActive, setRoomsTabActive] = useState(false);
  const [statusRoom, setStatusRoom] = useState<string | null>(null);
  const [roomSearch, setRoomSearch] = useState("");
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


  const activeDeptAccent =
    roomsTabActive
      ? "bg-amber-400 text-slate-950"
      : activeTab === "HK"
        ? "bg-[#90B780] text-slate-950"
        : "bg-[#B7E6EC] text-slate-950";

  const filteredRooms = rooms.filter((r) =>
    !roomSearch.trim() ? true : r.roomNumber.toLowerCase().includes(roomSearch.trim().toLowerCase())
  );
  const selectedRoomObj = statusRoom ? rooms.find((r) => r.roomNumber === statusRoom) || null : null;

  return (
    <div className="min-h-[100dvh] bg-slate-100 dark:bg-zinc-950 flex flex-col">
      {/* Kompakt 56px Mobil Uygulama Üst Çubuğu */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white px-3.5 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] flex items-center justify-between gap-2 shadow-md border-b border-slate-800">
        <div className="min-w-0 flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${activeDeptAccent}`}>
            {roomsTabActive ? "ODA" : activeTab}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold truncate">{subscription.name}</div>
            <div className="text-xs font-semibold text-slate-300 truncate">
              {subscription.role === "HOUSEKEEPING" ? "Housekeeping" : "Teknik Servis"} · {subscription.phone}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title="Çıkış"
          aria-label="Çıkış Yap"
          className="min-w-[44px] min-h-[44px] rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 flex items-center justify-center cursor-pointer transition"
        >
          <LogOut className="w-5 h-5 text-zinc-200" />
        </button>
      </header>

      {/* Ana İçerik (Alt bar için pb-24) */}
      <main className="p-2.5 sm:p-4 pb-24 max-w-5xl w-full mx-auto flex-1">
        {roomsTabActive ? (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-sm space-y-2">
              <div className="text-sm font-extrabold text-slate-900">
                Canlı Oda Statüsü &amp; Satış Kontrolü ({filteredRooms.length})
              </div>
              <input
                type="search"
                placeholder="Oda numarası ara (örn. 4101)..."
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {filteredRooms.map((rm) => {
                const blocked =
                  rm.physicalStatus === "OUT_OF_ORDER" ||
                  rm.physicalStatus === "OUT_OF_SERVICE" ||
                  rm.physicalStatus === "CLOSED_TO_SALES";
                return (
                  <button
                    key={rm.roomNumber}
                    type="button"
                    onClick={() => setStatusRoom(rm.roomNumber)}
                    className={`min-h-[76px] p-3 rounded-2xl border-2 text-left flex flex-col justify-between active:scale-[0.98] transition cursor-pointer ${
                      blocked
                        ? "bg-rose-50 border-rose-400 text-rose-950"
                        : rm.isDirty
                          ? "bg-amber-50 border-amber-400 text-amber-950"
                          : "bg-emerald-50 border-emerald-400 text-emerald-950"
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-lg font-black font-mono">{rm.roomNumber}</span>
                      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white/80">
                        {blocked ? rm.physicalStatus : rm.isDirty ? "KİRLİ" : "TEMİZ"}
                      </span>
                    </div>
                    <div className="text-xs font-semibold opacity-80 mt-1">
                      Statü Değiştir →
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : activeTab === "TECH" ? (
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

      {/* Sabit Native-Like Alt Navigasyon Çubuğu (Bottom Tab Bar) */}
      <nav
        aria-label="Saha Navigasyonu"
        className="fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-1.5">
          {subscription.channels.includes("TECH") && (
            <button
              type="button"
              onClick={() => {
                setRoomsTabActive(false);
                setActiveTab("TECH");
              }}
              className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-extrabold transition cursor-pointer ${
                !roomsTabActive && activeTab === "TECH"
                  ? "bg-[#B7E6EC] text-slate-950 shadow"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Wrench className="w-5 h-5" />
              <span>Teknik</span>
            </button>
          )}
          {subscription.channels.includes("HK") && (
            <button
              type="button"
              onClick={() => {
                setRoomsTabActive(false);
                setActiveTab("HK");
              }}
              className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-extrabold transition cursor-pointer ${
                !roomsTabActive && activeTab === "HK"
                  ? "bg-[#90B780] text-slate-950 shadow"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span>Housekeeping</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRoomsTabActive(true)}
            className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-extrabold transition cursor-pointer ${
              roomsTabActive
                ? "bg-amber-400 text-slate-950 shadow"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <DoorOpen className="w-5 h-5" />
            <span>Odalar</span>
          </button>
        </div>
      </nav>

      {selectedRoomObj && (
        <RoomStatusQuickSheet
          open={Boolean(selectedRoomObj)}
          roomNumber={selectedRoomObj.roomNumber}
          currentDirty={Boolean(selectedRoomObj.isDirty)}
          currentPhysicalStatus={String(selectedRoomObj.physicalStatus || "AVAILABLE")}
          sourceDept={subscription.role === "HOUSEKEEPING" ? "HOUSEKEEPING" : "TECHNICIAN"}
          actorName={subscription.name}
          onClose={() => setStatusRoom(null)}
        />
      )}

      <CrossDeptAlertOverlay
        onSelectChannel={(dept) => {
          setRoomsTabActive(false);
          if (subscription.channels.includes(dept)) {
            setActiveTab(dept);
          }
        }}
      />
    </div>
  );
}
