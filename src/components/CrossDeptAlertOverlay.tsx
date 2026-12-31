import { subscribeNotificationPool, isUnreadForDept } from "../services/notificationPoolService";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { normalizeDepartment } from "../utils/departmentRole";
import { shouldTriggerCrossDeptSound, type TriDepartment } from "../utils/triDeptOps";
import React, { useEffect, useRef, useState } from "react";
import { Bell, CheckCircle2, Sparkles, Wrench, X } from "lucide-react";
import { auth } from "../firebase";
import {
  getMessagingClientId,
  subscribeToTickets,
} from "../services/ticketMessagingService";
import { subscribeToHkTickets } from "../services/hkMessagingService";
import type { HkTicket, MaintenanceTicket } from "../types/pms";

export interface CrossDeptAlertItem {
  id: string;
  dept: "TECH" | "HK";
  eventType: "CREATED" | "UPDATED" | "RESOLVED";
  roomNumber: string;
  ticketCode: string;
  title: string;
  detail: string;
  actorRole: string;
  createdAtMs: number;
}

interface CrossDeptAlertOverlayProps {
  onSelectChannel?: (dept: "TECH" | "HK") => void;
  currentUserRole?: string;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAudioCtx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AC) {
      sharedAudioCtx = new AC();
    }
  }
  return sharedAudioCtx;
}

async function unlockAudioContext(): Promise<void> {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      // Sessizce yoksay
    }
  }
}

function playTelegraphChime(
  eventType: "CREATED" | "UPDATED" | "RESOLVED"
) {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      navigator.vibrate([180, 70, 180, 70, 220]);
    }

    const ctx = getAudioContext();
    if (!ctx) return;

    const scheduleTones = () => {
      try {
        // 1.5 saniye (1500 ms) uzunluğunda sembolik telgraf (Mors dit-dah) ritimleri
        const config =
          eventType === "CREATED"
            ? { patternMs: [75, 75, 195, 75, 195, 75, 75, 195, 75], gapSec: 0.07 } // 1495 ms
            : eventType === "RESOLVED"
              ? { patternMs: [75, 195, 75, 195, 75, 195, 75, 195], gapSec: 0.06 } // 1500 ms
              : { patternMs: [75, 75, 75, 195, 75, 75, 75, 195, 75, 75], gapSec: 0.07 }; // 1500 ms

        let cursor = ctx.currentTime + 0.02;
        const freq = 740;

        config.patternMs.forEach((durMs) => {
          const durSec = durMs / 1000;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, cursor);
          gain.gain.setValueAtTime(0.001, cursor);
          gain.gain.linearRampToValueAtTime(0.28, cursor + 0.006);
          gain.gain.setValueAtTime(0.28, cursor + Math.max(0.01, durSec - 0.008));
          gain.gain.linearRampToValueAtTime(0.001, cursor + durSec);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(cursor);
          osc.stop(cursor + durSec + 0.005);
          cursor += durSec + config.gapSec;
        });
      } catch {
        // Sessizce yoksay
      }
    };

    if (ctx.state === "suspended") {
      void ctx.resume().then(scheduleTones).catch(() => {});
    } else {
      scheduleTones();
    }
  } catch {
    // Sessizce yoksay
  }
}

export function unlockMobileAlertAudio(): void {
  void unlockAudioContext();
}

function showBrowserNotification(title: string, body: string, tag?: string) {
  try {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      !document.hidden
    ) {
      return;
    }

    const stableTag = tag || `decamondo-alert-${title.slice(0, 40)}`;
    const options: NotificationOptions & {
      renotify?: boolean;
      vibrate?: number[];
    } = {
      body,
      tag: stableTag,
      renotify: false,
      silent: false,
      requireInteraction: true,
      vibrate: [250, 100, 250, 100, 300],
    };

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch(() => {
          try {
            new Notification(title, { body, tag: stableTag, silent: false });
          } catch {
            // Sessizce yoksay
          }
        });
      return;
    }

    new Notification(title, { body, tag: stableTag, silent: false });
  } catch {
    // Sessizce yoksay
  }
}

export default function CrossDeptAlertOverlay({
  onSelectChannel,
  currentUserRole,
}: CrossDeptAlertOverlayProps) {
  const sessionStartedAtRef = useRef<number>(Date.now() - 60000);
  const poolInitRef = useRef<boolean>(false);
  const playedCrossKeysRef = useRef<Set<string>>(new Set());
  const [alerts, setAlerts] = useState<CrossDeptAlertItem[]>([]);

  const techInitRef = useRef(false);
  const hkInitRef = useRef(false);
  const techSnapRef = useRef<Map<string, { status: string; updatedAt: string }>>(
    new Map()
  );
  const hkSnapRef = useRef<Map<string, { status: string; updatedAt: string }>>(
    new Map()
  );

  // İlk kullanıcı etkileşiminde (mobil touchstart/click dahil) ses motorunu uyandır
  useEffect(() => {
    const handleUnlock = () => {
      void unlockAudioContext();
    };
    window.addEventListener("pointerdown", handleUnlock, { passive: true });
    window.addEventListener("touchstart", handleUnlock, { passive: true });
    window.addEventListener("click", handleUnlock, { passive: true });
    window.addEventListener("keydown", handleUnlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", handleUnlock);
      window.removeEventListener("touchstart", handleUnlock);
      window.removeEventListener("click", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
    };
  }, []);

  const isSelfTriggered = (t: {
    lastActorUid?: string | null;
    lastActorClientId?: string | null;
    createdByRole?: string | null;
    lastMessageSenderRole?: string | null;
  }) => {
    const myClientId = getMessagingClientId();
    if (t.lastActorClientId && t.lastActorClientId === myClientId) return true;
    const currentUid = auth.currentUser?.uid || null;
    if (currentUid && t.lastActorUid && t.lastActorUid === currentUid) return true;
    const viewerDept = normalizeDepartment(currentUserRole);
    const senderRole = t.lastMessageSenderRole || t.createdByRole || "";
    if (senderRole && normalizeDepartment(senderRole) === viewerDept) return true;
    return false;
  };

  const recentAlertSigRef = useRef<Map<string, number>>(new Map());

  const pushAlert = (item: CrossDeptAlertItem, silent = false) => {
    // Talebi açan/güncelleyen kendisiyse kendisine hiçbir görsel veya sesli bildirim gösterme
    if (silent) return;

    const now = Date.now();
    // Ortak tekilleştirme: aynı oda + olay türü (veya talep kodu) için 15 sn içinde yalnızca 1 kez uyarı ver
    const baseSig = `${String(item.roomNumber || "-").trim()}|${item.eventType}`;
    const codeSig =
      item.ticketCode && /^(TECH|HK)-/i.test(item.ticketCode)
        ? `${baseSig}|${item.ticketCode}`
        : baseSig;
    const prevBaseTs = recentAlertSigRef.current.get(baseSig) || 0;
    const prevCodeTs = recentAlertSigRef.current.get(codeSig) || 0;
    if (now - prevBaseTs < 15000 || now - prevCodeTs < 15000) {
      return;
    }
    recentAlertSigRef.current.set(baseSig, now);
    recentAlertSigRef.current.set(codeSig, now);

    playTelegraphChime(item.eventType);
    showBrowserNotification(item.title, item.detail, `decamondo-${codeSig}`);
    setAlerts((prev) => [item, ...prev].slice(0, 4));
  };

  // Merkezi Bildirim Havuzu (notification_pool) Canlı Dinleyicisi
  useEffect(() => {
    const viewerDept: TriDepartment = normalizeDepartment(currentUserRole);
    const unsubPool = subscribeNotificationPool(viewerDept, (items) => {
      if (!poolInitRef.current) {
        items.forEach((it) => playedCrossKeysRef.current.add(it.dedupKey || it.id));
        poolInitRef.current = true;
        return;
      }
      for (const item of items) {
        if (!isUnreadForDept(item, viewerDept)) continue;
        const key = item.dedupKey || item.id;
        if (playedCrossKeysRef.current.has(key)) continue;
        playedCrossKeysRef.current.add(key);
        const createdAtMs = Date.parse(item.createdAt) || Date.now();
        pushAlert({
          id: `np-${item.id}`,
          dept: item.sourceDept === "TECHNICIAN" ? "TECH" : "HK",
          eventType: item.eventType === "TICKET_CREATED" ? "CREATED" : "UPDATED",
          title: item.title,
          detail: item.body,
          roomNumber: item.roomNumber,
          ticketCode: item.metadata?.ticketCode || item.sourceDept,
          actorRole: item.actorRole || item.sourceDept,
          createdAtMs,
        });
      }
    });
    return () => unsubPool();
  }, [currentUserRole]);

  // 3-Yönlü Oda Statü ve Departmanlar Arası Canlı Bildirim Dinleyicisi
  useEffect(() => {
    const viewerDept: TriDepartment = normalizeDepartment(currentUserRole);
    const q = query(
      collection(db, "cross_dept_notifications"),
      where("targetDepts", "array-contains", viewerDept)
    );
    const unsubCdn = onSnapshot(
      q,
      (snap) => {
        snap.docChanges().forEach((chg) => {
          if (chg.type !== "added") return;
          const d = chg.doc.data() as {
            id?: string;
            roomNumber?: string;
            sourceDept?: TriDepartment;
            targetDepts?: TriDepartment[];
            title?: string;
            message?: string;
            dedupKey?: string;
            createdAt?: number;
          };
          const createdAtMs = Number(d.createdAt || 0);
          const dedupKey = d.id || `${d.dedupKey || chg.doc.id}_${createdAtMs}`;
          if (
            !shouldTriggerCrossDeptSound({
              viewerDept,
              targetDepts: Array.isArray(d.targetDepts) ? d.targetDepts : [],
              createdAtMs,
              sessionStartedAtMs: sessionStartedAtRef.current,
              dedupKey,
              playedKeys: playedCrossKeysRef.current,
            })
          ) {
            return;
          }
          playedCrossKeysRef.current.add(dedupKey);
          pushAlert({
            id: `cdn-${chg.doc.id}`,
            dept: d.sourceDept === "TECHNICIAN" ? "TECH" : "HK",
            eventType: "UPDATED",
            title: d.title || `Oda ${d.roomNumber || "-"} Güncellendi`,
            detail: d.message || "Oda statüsü güncellendi.",
            roomNumber: d.roomNumber || "-",
            ticketCode: d.sourceDept || "ODA",
            actorRole: d.sourceDept || "HOUSEKEEPING",
            createdAtMs: createdAtMs || Date.now(),
          });
        });
      },
      (err) => {
        console.error("cross_dept_notifications dinleyici hatası:", err);
      }
    );
    return () => unsubCdn();
  }, [currentUserRole]);

  useEffect(() => {
    const unsubTech = subscribeToTickets((items: MaintenanceTicket[]) => {
      const nextMap = new Map<string, { status: string; updatedAt: string }>();
      if (!techInitRef.current) {
        items.forEach((t) =>
          nextMap.set(t.id, { status: t.status, updatedAt: t.updatedAt })
        );
        techSnapRef.current = nextMap;
        techInitRef.current = true;
        return;
      }

      items.forEach((t) => {
        nextMap.set(t.id, { status: t.status, updatedAt: t.updatedAt });
        const prev = techSnapRef.current.get(t.id);
        const silent = isSelfTriggered(t);
        if (!prev) {
          pushAlert({
            id: `tech_${t.id}_${Date.now()}`,
            dept: "TECH",
            eventType: "CREATED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Yeni Teknik Bildirim`,
            detail: t.lastMessageText || t.description,
            actorRole: t.createdByName,
            createdAtMs: Date.now(),
          }, silent);
        } else if (prev.status !== t.status && t.status === "RESOLVED") {
          pushAlert({
            id: `tech_res_${t.id}_${Date.now()}`,
            dept: "TECH",
            eventType: "RESOLVED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Teknik Arıza Kapatıldı`,
            detail: t.lastMessageText,
            actorRole: t.resolvedByName || "Teknik Servis",
            createdAtMs: Date.now(),
          }, silent);
        } else if (prev.updatedAt !== t.updatedAt) {
          pushAlert({
            id: `tech_upd_${t.id}_${Date.now()}`,
            dept: "TECH",
            eventType: "UPDATED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Teknik Bildirim Güncellendi`,
            detail: t.lastMessageText,
            actorRole: t.lastMessageSenderRole,
            createdAtMs: Date.now(),
          }, silent);
        }
      });

      techSnapRef.current = nextMap;
    });

    const unsubHk = subscribeToHkTickets((items: HkTicket[]) => {
      const nextMap = new Map<string, { status: string; updatedAt: string }>();
      if (!hkInitRef.current) {
        items.forEach((t) =>
          nextMap.set(t.id, { status: t.status, updatedAt: t.updatedAt })
        );
        hkSnapRef.current = nextMap;
        hkInitRef.current = true;
        return;
      }

      items.forEach((t) => {
        nextMap.set(t.id, { status: t.status, updatedAt: t.updatedAt });
        const prev = hkSnapRef.current.get(t.id);
        const silent = isSelfTriggered(t);
        if (!prev) {
          pushAlert({
            id: `hk_${t.id}_${Date.now()}`,
            dept: "HK",
            eventType: "CREATED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Yeni Housekeeping Bildirimi`,
            detail: t.lastMessageText || t.description,
            actorRole: t.createdByName,
            createdAtMs: Date.now(),
          }, silent);
        } else if (prev.status !== t.status && t.status === "RESOLVED") {
          pushAlert({
            id: `hk_res_${t.id}_${Date.now()}`,
            dept: "HK",
            eventType: "RESOLVED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Housekeeping Kapatıldı`,
            detail: t.lastMessageText,
            actorRole: t.resolvedByName || "Housekeeping",
            createdAtMs: Date.now(),
          }, silent);
        } else if (prev.updatedAt !== t.updatedAt) {
          pushAlert({
            id: `hk_upd_${t.id}_${Date.now()}`,
            dept: "HK",
            eventType: "UPDATED",
            roomNumber: t.roomNumber,
            ticketCode: t.ticketCode,
            title: `Oda ${t.roomNumber} • Housekeeping Güncellendi`,
            detail: t.lastMessageText,
            actorRole: t.lastMessageSenderRole,
            createdAtMs: Date.now(),
          }, silent);
        }
      });

      hkSnapRef.current = nextMap;
    });

    return () => {
      unsubTech();
      unsubHk();
    };
  }, []);

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
      {alerts.map((a) => (
        <div
          key={a.id}
          className={`pointer-events-auto w-full rounded-2xl shadow-2xl border p-3.5 text-white flex items-start gap-3 transition-all ${
            a.eventType === "RESOLVED"
              ? "bg-emerald-900/95 border-emerald-500/60"
              : a.dept === "TECH"
                ? "bg-slate-900/95 border-amber-500/60"
                : "bg-indigo-950/95 border-indigo-400/60"
          }`}
        >
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              a.eventType === "RESOLVED"
                ? "bg-emerald-500 text-slate-950"
                : a.dept === "TECH"
                  ? "bg-amber-500 text-slate-950"
                  : "bg-indigo-500 text-white"
            }`}
          >
            {a.eventType === "RESOLVED" ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : a.dept === "TECH" ? (
              <Wrench className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (onSelectChannel) onSelectChannel(a.dept);
              setAlerts((prev) => prev.filter((x) => x.id !== a.id));
            }}
            className="flex-1 text-left min-w-0 cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/75">
              <Bell className="w-3 h-3" />
              <span>
                #{a.ticketCode} • {a.actorRole}
              </span>
            </div>
            <div className="text-xs font-extrabold mt-0.5 truncate">
              {a.title}
            </div>
            <div className="text-[11px] text-white/85 line-clamp-2 mt-0.5">
              {a.detail}
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setAlerts((prev) => prev.filter((x) => x.id !== a.id))
            }
            className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
