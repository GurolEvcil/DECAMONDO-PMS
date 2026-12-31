import { pushToNotificationPool } from "../../services/notificationPoolService";
import React, { useState } from "react";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { X, CheckCircle2, Wrench, Sparkles } from "lucide-react";
import { db } from "../../firebase";
import { getOtherTwoDepartments, type TriDepartment } from "../../utils/triDeptOps";
import { normalizeDepartment } from "../../utils/departmentRole";

export interface MobileRoomItem {
  roomNumber: string;
  isDirty?: boolean;
  physicalStatus?: string;
  floor?: number;
  categoryId?: string;
}

interface MobileRoomStatusSheetProps {
  room: MobileRoomItem | null;
  actorRole: string;
  actorName: string;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const BLOCK_REASONS = [
  "Su / Tesisat Arızası",
  "Klima / Isıtma",
  "Kapı / Kilit Sorunu",
  "Elektrik Arızası",
  "Silikon / Koku / Havalandırma",
  "Genel Bakım",
];

export function MobileRoomStatusSheet({
  room,
  actorRole,
  actorName,
  onClose,
  onSuccess,
}: MobileRoomStatusSheetProps) {
  const [isDirty, setIsDirty] = useState(Boolean(room?.isDirty));
  const [physicalStatus, setPhysicalStatus] = useState(room?.physicalStatus || "AVAILABLE");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!room) return null;

  const isBlocking = physicalStatus === "OUT_OF_ORDER" || physicalStatus === "OUT_OF_SERVICE";

  const handleSave = async () => {
    if (isBlocking && !reason.trim()) {
      alert("Satışa kapatma (OOO / OOS) için gerekçe seçin veya yazın.");
      return;
    }
    setBusy(true);
    try {
      const sourceDept: TriDepartment = normalizeDepartment(actorRole);
      const effectivePhysicalStatus =
        isDirty && physicalStatus === "AVAILABLE" ? "CLOSED_TO_SALES" : physicalStatus;
      await updateDoc(doc(db, "rooms", room.roomNumber), {
        isDirty,
        physicalStatus: effectivePhysicalStatus,
        physicalStatusReason: reason.trim() || (isDirty ? "Housekeeping tarafından kirli / kapalı" : ""),
        updatedAt: serverTimestamp(),
      });

      const targetDepts = getOtherTwoDepartments(sourceDept);
      const notifId = `cdn_${room.roomNumber}_${Date.now()}`;
      await setDoc(doc(db, "cross_dept_notifications", notifId), {
        id: notifId,
        roomNumber: room.roomNumber,
        sourceDept,
        targetDepts,
        eventType: isBlocking ? "ROOM_BLOCKED" : "ROOM_STATUS_CHANGED",
        severity: isBlocking ? "CRITICAL" : "INFO",
        title: `Oda ${room.roomNumber} ${!isDirty && !isBlocking ? "Temizlendi" : physicalStatus}`,
        message: `${actorName} (${sourceDept}): ${isDirty ? "KİRLİ" : "TEMİZ"} · ${physicalStatus}${reason.trim() ? ` — ${reason.trim()}` : ""}`,
        dedupKey: `${room.roomNumber}_${physicalStatus}_${isDirty}`,
        createdAt: Date.now(),
      });

      await pushToNotificationPool({
        dedupKey: `room_${room.roomNumber}_${physicalStatus}_${isDirty}_${Math.floor(Date.now() / 3000)}`,
        eventType: "ROOM_STATUS_CHANGED",
        roomNumber: room.roomNumber,
        actorRole,
        actorName,
        title: `Oda ${room.roomNumber} • ${!isDirty && !isBlocking ? "Temizlendi" : physicalStatus}`,
        body: `${actorName} (${sourceDept}): ${isDirty ? "KİRLİ" : "TEMİZ"} · ${physicalStatus}${reason.trim() ? ` — ${reason.trim()}` : ""}`,
        metadata: { newStatus: physicalStatus, reason: reason.trim() },
        priority: isBlocking ? "CRITICAL" : "NORMAL",
      });
      onSuccess(`Oda ${room.roomNumber} güncellendi ve diğer 2 departmana bildirildi.`);
      onClose();
    } catch (err) {
      console.error("Oda statüsü/bildirim hatası:", err);
      alert(err instanceof Error ? err.message : "Oda statüsü güncellenemedi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end">
      <div className="w-full rounded-t-3xl max-h-[92dvh] overflow-y-auto bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-2xl space-y-4">
        <div className="w-12 h-1.5 rounded-full bg-slate-300 mx-auto" />

        <div className="flex items-center justify-between">
          <div>
            <div className="text-2xl font-black text-slate-900">Oda {room.roomNumber}</div>
            <div className="text-sm font-semibold text-slate-500">Temizlik ve Satış Durumu</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6 text-slate-700" />
          </button>
        </div>

        {/* Temizlik Seçimi */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setIsDirty(false)}
            className={`h-14 rounded-2xl text-base font-extrabold border-2 cursor-pointer ${
              !isDirty
                ? "bg-emerald-600 text-white border-emerald-700"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            TEMİZ
          </button>
          <button
            type="button"
            onClick={() => setIsDirty(true)}
            className={`h-14 rounded-2xl text-base font-extrabold border-2 cursor-pointer ${
              isDirty
                ? "bg-amber-500 text-slate-950 border-amber-600"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            KİRLİ
          </button>
        </div>

        {/* Fiziksel / Satış Durumu */}
        <div className="space-y-2.5">
          {[
            { id: "AVAILABLE", label: "MÜSAİT (Satışa & Konaklamaya Açık)", activeCls: "bg-sky-600 text-white border-sky-700" },
            { id: "OUT_OF_ORDER", label: "OUT OF ORDER (OOO — Arıza Blokajı)", activeCls: "bg-rose-600 text-white border-rose-700" },
            { id: "OUT_OF_SERVICE", label: "OUT OF SERVICE (OOS — Bakım / Koku)", activeCls: "bg-orange-600 text-white border-orange-700" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPhysicalStatus(opt.id)}
              className={`w-full min-h-[56px] px-4 rounded-2xl text-left text-base font-extrabold border-2 cursor-pointer ${
                physicalStatus === opt.id ? opt.activeCls : "bg-slate-50 text-slate-800 border-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {isBlocking && (
          <div className="flex flex-wrap gap-2">
            {BLOCK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`py-2.5 px-3.5 rounded-full text-sm font-bold border cursor-pointer ${
                  reason === r
                    ? "bg-rose-600 text-white border-rose-700"
                    : "bg-slate-100 text-slate-800 border-slate-300"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        )}

        <input
          type="text"
          placeholder={isBlocking ? "Satışa kapatma gerekçesi (zorunlu)..." : "Not (opsiyonel)..."}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full h-14 px-4 rounded-2xl border-2 border-slate-300 text-base"
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="w-full h-14 rounded-2xl bg-slate-900 text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          <span>{busy ? "Kaydediliyor..." : "Kaydet ve Bildir"}</span>
        </button>
      </div>
    </div>
  );
}

interface MobileCrossTicketSheetProps {
  open: boolean;
  targetType: "TECH" | "HK";
  defaultRoomNumber?: string;
  rooms: MobileRoomItem[];
  actorRole: string;
  actorName: string;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const TECH_CHIPS = ["Kapı / Kilit", "Klima / Isıtma", "Su / Tesisat", "Elektrik", "TV / Wi-Fi", "Mobilya"];
const HK_CHIPS = ["Banyo Temizliği", "Toz / Moloz", "Havalandırma / Koku", "Genel Kontrol", "Leke / Sıvı"];

export function MobileCrossTicketSheet({
  open,
  targetType,
  defaultRoomNumber,
  rooms,
  actorRole,
  actorName,
  onClose,
  onSuccess,
}: MobileCrossTicketSheetProps) {
  const [roomNumber, setRoomNumber] = useState(defaultRoomNumber || rooms[0]?.roomNumber || "");
  const [category, setCategory] = useState(targetType === "TECH" ? TECH_CHIPS[0] : HK_CHIPS[0]);
  const [note, setNote] = useState("");
  const [closeToSales, setCloseToSales] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const chips = targetType === "TECH" ? TECH_CHIPS : HK_CHIPS;

  const handleSubmit = async () => {
    if (!roomNumber) {
      alert("Lütfen oda seçin.");
      return;
    }
    setBusy(true);
    try {
      const sourceDept = normalizeDepartment(actorRole);
      const colName = targetType === "TECH" ? "tickets" : "hk_tickets";
      const prefix = targetType === "TECH" ? "TECH" : "HK";
      const code = `${prefix}-${String(Date.now()).slice(-4)}`;
      const id = `${prefix.toLowerCase()}_${Date.now()}`;
      const desc = `${category}${note.trim() ? `: ${note.trim()}` : ""}`;

      const nowIso = new Date().toISOString();
      const slaMin = closeToSales ? 30 : 120;
      const slaDeadline = new Date(Date.now() + slaMin * 60000).toISOString();
      const mappedTechCat =
        category.includes("Kapı") || category.includes("Kilit")
          ? "LOCK"
          : category.includes("Klima") || category.includes("Isıtma")
            ? "HVAC"
            : category.includes("Su") || category.includes("Tesisat")
              ? "PLUMBING"
              : category.includes("Elektrik")
                ? "ELECTRICAL"
                : "OTHER";
      const mappedHkCat =
        category.includes("Kontrol")
          ? "INSPECTION"
          : category.includes("Havalandırma")
            ? "STAYOVER_CLEAN"
            : "CHECKOUT_CLEAN";
      const baseTicket = {
        ticketCode: code,
        roomNumber,
        occupancyLabel: "Oda",
        category: targetType === "TECH" ? mappedTechCat : mappedHkCat,
        priority: closeToSales ? "URGENT" : "NORMAL",
        slaMinutes: slaMin,
        slaDeadlineAt: slaDeadline,
        status: "OPEN",
        description: desc,
        pmsRoomRefId: roomNumber,
        createdByRole: sourceDept,
        createdByName: actorName,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastMessageText: desc,
        lastMessageAt: nowIso,
        lastMessageSenderRole: sourceDept,
        serverUpdatedAt: serverTimestamp(),
      };
      const fullPayload =
        targetType === "TECH"
          ? {
              ...baseTicket,
              pmsRoomStatus: closeToSales ? "OUT_OF_ORDER" : "CLOSED_TO_SALES",
              setRoomOutOfService: closeToSales,
            }
          : {
              ...baseTicket,
              pmsRoomDirty: true,
              markRoomDirtyOnOpen: true,
            };
      await setDoc(doc(db, colName, id), fullPayload);

      // TALEPLER modülü (room_requests/{roomNumber}) ile canlı senkronizasyon
      const reqRef = doc(db, "room_requests", roomNumber);
      const reqSnap = await getDoc(reqRef);
      const existingReq = reqSnap.exists() ? (reqSnap.data() as Record<string, unknown>) : {};
      const newNoteEntry = {
        id,
        text: `${code} · ${desc}`,
        solved: false,
        createdAt: nowIso,
        createdBy: actorName,
        ticketId: id,
        ticketCode: code,
      };
      if (targetType === "TECH") {
        const prevNotes = Array.isArray(existingReq.teknikNotes) ? existingReq.teknikNotes : [];
        await setDoc(
          reqRef,
          {
            roomNumber,
            teknik: true,
            teknikCreatedAt: (existingReq.teknikCreatedAt as string) || nowIso,
            teknikNotes: [...prevNotes, newNoteEntry],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        const prevNotes = Array.isArray(existingReq.hkNotes) ? existingReq.hkNotes : [];
        await setDoc(
          reqRef,
          {
            roomNumber,
            hk: true,
            hkCreatedAt: (existingReq.hkCreatedAt as string) || nowIso,
            hkNotes: [...prevNotes, newNoteEntry],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      await updateDoc(doc(db, "rooms", roomNumber), {
        physicalStatus: closeToSales ? "OUT_OF_ORDER" : "CLOSED_TO_SALES",
        physicalStatusReason: desc,
        updatedAt: serverTimestamp(),
      });

      const notifId = `cdn_${id}`;
      await setDoc(doc(db, "cross_dept_notifications", notifId), {
        id: notifId,
        roomNumber,
        sourceDept,
        targetDepts: getOtherTwoDepartments(sourceDept),
        eventType: "CROSS_DEPT_TICKET",
        severity: closeToSales ? "CRITICAL" : "INFO",
        title: `Oda ${roomNumber} · Yeni ${targetType === "TECH" ? "Teknik Arıza" : "HK Talebi"} (${code})`,
        message: `${actorName}: ${desc}`,
        dedupKey: notifId,
        createdAt: Date.now(),
      });

      await pushToNotificationPool({
        dedupKey: `ticket_${id}`,
        eventType: "TICKET_CREATED",
        roomNumber,
        actorRole,
        actorName,
        title: `Oda ${roomNumber} • Yeni ${targetType === "TECH" ? "Teknik Arıza" : "HK Talebi"} (${code})`,
        body: `${actorName}: ${desc}`,
        metadata: { ticketId: id, ticketCode: code },
        priority: closeToSales ? "CRITICAL" : "HIGH",
      });
      onSuccess(`${code} oluşturuldu ve ilgili departmanlara bildirildi.`);
      onClose();
    } catch (err) {
      console.error("Karşılıklı talep hatası:", err);
      alert(err instanceof Error ? err.message : "Talep oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end">
      <div className="w-full rounded-t-3xl max-h-[92dvh] overflow-y-auto bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-2xl space-y-4">
        <div className="w-12 h-1.5 rounded-full bg-slate-300 mx-auto" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xl font-black text-slate-900">
            {targetType === "TECH" ? (
              <Wrench className="w-6 h-6 text-sky-600" />
            ) : (
              <Sparkles className="w-6 h-6 text-emerald-600" />
            )}
            <span>{targetType === "TECH" ? "Teknik Arıza Bildir" : "Temizlik Talebi Aç"}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6 text-slate-700" />
          </button>
        </div>

        <select
          value={roomNumber}
          onChange={(e) => setRoomNumber(e.target.value)}
          className="w-full h-14 px-4 rounded-2xl border-2 border-slate-300 text-base font-bold bg-white"
        >
          {rooms.map((r) => (
            <option key={r.roomNumber} value={r.roomNumber}>
              Oda {r.roomNumber}
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`py-2.5 px-4 rounded-full text-sm font-bold border cursor-pointer ${
                category === c
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-100 text-slate-800 border-slate-300"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          placeholder="Açıklama yazın (örn. Duş hortumu kopuk / Oda havalandırılmalı)..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full p-4 rounded-2xl border-2 border-slate-300 text-base"
        />

        <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-base font-bold text-rose-950 cursor-pointer">
          <input
            type="checkbox"
            checked={closeToSales}
            onChange={(e) => setCloseToSales(e.target.checked)}
            className="w-6 h-6 accent-rose-600"
          />
          <span>Odayı Satışa Kapat (OOO)</span>
        </label>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSubmit()}
          className="w-full h-14 rounded-2xl bg-slate-900 text-white text-base font-extrabold cursor-pointer disabled:opacity-50"
        >
          {busy ? "Gönderiliyor..." : "Talebi Gönder"}
        </button>
      </div>
    </div>
  );
}
