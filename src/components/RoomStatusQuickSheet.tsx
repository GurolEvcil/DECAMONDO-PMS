import React, { useState } from "react";
import { doc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { X, ShieldAlert, CheckCircle2 } from "lucide-react";
import { db } from "../firebase";
import { getOtherTwoDepartments, type TriDepartment } from "../utils/triDeptOps";

interface RoomStatusQuickSheetProps {
  open: boolean;
  roomNumber: string;
  currentDirty: boolean;
  currentPhysicalStatus: string;
  isInhouseOccupied?: boolean;
  sourceDept: TriDepartment;
  actorName: string;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export default function RoomStatusQuickSheet({
  open,
  roomNumber,
  currentDirty,
  currentPhysicalStatus,
  isInhouseOccupied,
  sourceDept,
  actorName,
  onClose,
  onSaved,
}: RoomStatusQuickSheetProps) {
  const [isDirty, setIsDirty] = useState(currentDirty);
  const [physicalStatus, setPhysicalStatus] = useState(currentPhysicalStatus || "AVAILABLE");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const isBlocking = physicalStatus === "OUT_OF_ORDER" || physicalStatus === "OUT_OF_SERVICE";

  const handleSave = async () => {
    if (isBlocking && !reason.trim()) {
      alert("Satışa kapatma (OOO / OOS) için gerekçe zorunludur.");
      return;
    }
    if (isBlocking && isInhouseOccupied) {
      const ok = window.confirm(
        `Oda ${roomNumber} şu an DOLU (INHOUSE). Yine de ${physicalStatus} yapmak ve Resepsiyon'a kritik uyarı göndermek istiyor musunuz?`
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, "rooms", roomNumber), {
        isDirty,
        physicalStatus,
        statusNote: reason.trim() || null,
        statusUpdatedBy: actorName,
        statusUpdatedDept: sourceDept,
        updatedAt: serverTimestamp(),
      });

      const targetDepts = getOtherTwoDepartments(sourceDept);
      const notifId = `cdn_${roomNumber}_${Date.now()}`;
      await setDoc(doc(db, "cross_dept_notifications", notifId), {
        id: notifId,
        roomNumber,
        sourceDept,
        targetDepts,
        eventType: isBlocking ? "ROOM_BLOCKED" : "ROOM_STATUS_CHANGED",
        severity: isBlocking && isInhouseOccupied ? "CRITICAL" : "INFO",
        title: `Oda ${roomNumber} Statü Güncellendi (${physicalStatus})`,
        message: `${actorName} (${sourceDept}): ${isDirty ? "KİRLİ" : "TEMİZ"} · ${physicalStatus}${reason.trim() ? ` — ${reason.trim()}` : ""}`,
        dedupKey: `${roomNumber}_${physicalStatus}_${isDirty}`,
        createdAt: Date.now(),
      });

      onSaved?.(`Oda ${roomNumber} statüsü güncellendi ve diğer 2 departmana bildirildi.`);
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Oda statüsü güncellenemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[115] bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-300 w-full max-w-md max-h-[90dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <div className="pt-2.5 pb-1 bg-slate-900 sm:hidden"><div className="w-10 h-1.5 rounded-full bg-slate-500 mx-auto" /></div>
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
          <div className="text-sm font-extrabold">Oda {roomNumber} — Ortak Statü &amp; Satış Kararı</div>
          <button type="button" onClick={onClose} className="p-1.5 rounded hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsDirty(false)}
              className={`min-h-[52px] rounded-xl font-extrabold border cursor-pointer ${
                !isDirty ? "bg-emerald-600 text-white border-emerald-700" : "bg-slate-50 text-slate-700 border-slate-300"
              }`}
            >
              Temiz
            </button>
            <button
              type="button"
              onClick={() => setIsDirty(true)}
              className={`min-h-[52px] rounded-xl font-extrabold border cursor-pointer ${
                isDirty ? "bg-amber-500 text-slate-950 border-amber-600" : "bg-slate-50 text-slate-700 border-slate-300"
              }`}
            >
              Kirli
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "AVAILABLE", label: "Satışa Açık" },
              { id: "OUT_OF_ORDER", label: "OOO (Arızalı)" },
              { id: "OUT_OF_SERVICE", label: "OOS (Bakım)" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPhysicalStatus(opt.id)}
                className={`min-h-[52px] px-2 rounded-xl font-extrabold border text-[11px] cursor-pointer ${
                  physicalStatus === opt.id
                    ? opt.id === "AVAILABLE"
                      ? "bg-sky-600 text-white border-sky-700"
                      : "bg-rose-600 text-white border-rose-700"
                    : "bg-slate-50 text-slate-700 border-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {isBlocking && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center gap-2 text-[11px] font-bold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Bu oda 4 atama kapısında satışa kapatılacak ve diğer 2 departmana sesli bildirim gidecektir.</span>
            </div>
          )}

          <input
            type="text"
            placeholder={isBlocking ? "Satışa kapatma gerekçesi (zorunlu)..." : "Açıklama / Not (opsiyonel)..."}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
          />

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="w-full min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{busy ? "Kaydediliyor..." : "Statüyü Kaydet & Bildir"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
