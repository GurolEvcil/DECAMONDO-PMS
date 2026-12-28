import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import { getMessagingClientId } from "./ticketMessagingService";
import {
  HK_CATEGORY_OPTIONS,
  HK_PRIORITY_OPTIONS,
  type HkTicket,
  type HkTicketCategory,
  type HkTicketPriority,
  type TicketMessage,
  type TicketSenderRole,
} from "../types/pms";

const RETENTION_DAYS = 15;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

function isHkTicketExpired(createdAtIso: string, expiresAtIso?: string): boolean {
  const nowMs = Date.now();
  if (expiresAtIso) {
    const exp = new Date(expiresAtIso).getTime();
    if (Number.isFinite(exp)) return exp <= nowMs;
  }
  const created = new Date(createdAtIso).getTime();
  return Number.isFinite(created) && nowMs - created >= RETENTION_MS;
}

async function deleteExpiredHkTicketDoc(ticketId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return;
  try {
    const msgsSnap = await getDocs(collection(db, "hk_tickets", ticketId, "messages"));
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, "hk_tickets", ticketId));
    await batch.commit();
  } catch {
    // Sessizce yoksay
  }
}

export function subscribeToHkTickets(
  onData: (tickets: HkTicket[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, "hk_tickets"), orderBy("updatedAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      const items: HkTicket[] = [];
      snap.docs.forEach((d) => {
        const data = d.data() || {};
        const createdAt = String(data.createdAt || new Date().toISOString());
        const expiresAt = data.expiresAt ? String(data.expiresAt) : undefined;
        if (isHkTicketExpired(createdAt, expiresAt)) {
          void deleteExpiredHkTicketDoc(d.id);
          return;
        }
        items.push({
          id: d.id,
          ticketCode: String(data.ticketCode || `HK-${d.id.slice(-4).toUpperCase()}`),
          roomNumber: String(data.roomNumber || ""),
          occupancyLabel: String(data.occupancyLabel || "Bilinmiyor"),
          category: (data.category || "CHECKOUT_CLEAN") as HkTicketCategory,
          priority: (data.priority || "NORMAL") as HkTicketPriority,
          slaMinutes: Number(data.slaMinutes) || 45,
          slaDeadlineAt: String(data.slaDeadlineAt || new Date().toISOString()),
          status: (data.status || "OPEN") as HkTicket["status"],
          description: String(data.description || ""),
          assignedHousekeeper: data.assignedHousekeeper
            ? String(data.assignedHousekeeper)
            : null,
          pmsRoomRefId: String(data.pmsRoomRefId || data.roomNumber || ""),
          pmsRoomDirty: Boolean(data.pmsRoomDirty),
          markRoomDirtyOnOpen: Boolean(data.markRoomDirtyOnOpen),
          createdByRole: (data.createdByRole || "RECEPTION") as TicketSenderRole,
          createdByName: String(data.createdByName || "Resepsiyon"),
          createdAt,
          updatedAt: String(data.updatedAt || new Date().toISOString()),
          expiresAt,
          resolvedAt: data.resolvedAt ? String(data.resolvedAt) : null,
          resolvedByName: data.resolvedByName ? String(data.resolvedByName) : null,
          lastMessageText: String(data.lastMessageText || data.description || ""),
          lastMessageAt: String(data.lastMessageAt || data.createdAt || new Date().toISOString()),
          lastMessageSenderRole: (data.lastMessageSenderRole || "RECEPTION") as TicketSenderRole,
          lastActorUid: data.lastActorUid ? String(data.lastActorUid) : null,
          lastActorClientId: data.lastActorClientId ? String(data.lastActorClientId) : null,
        });
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeToHkTicketMessages(
  ticketId: string,
  onData: (messages: TicketMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "hk_tickets", ticketId, "messages"),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: TicketMessage[] = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: d.id,
          senderRole: (data.senderRole || "RECEPTION") as TicketSenderRole,
          senderName: String(data.senderName || "Kullanıcı"),
          text: String(data.text || ""),
          imageDataUrl: data.imageDataUrl ? String(data.imageDataUrl) : null,
          audioNoteLabel: data.audioNoteLabel ? String(data.audioNoteLabel) : null,
          createdAt: String(data.createdAt || new Date().toISOString()),
          readBy: Array.isArray(data.readBy) ? data.readBy.map(String) : [],
        };
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function createHkTicketWithRoomSync(input: {
  roomNumber: string;
  occupancyLabel: string;
  category: HkTicketCategory;
  priority: HkTicketPriority;
  description: string;
  imageDataUrl?: string | null;
  audioNoteLabel?: string | null;
  markRoomDirtyOnOpen: boolean;
  createdByRole: TicketSenderRole;
  createdByName: string;
  currentRoomDirty: boolean;
}): Promise<string> {
  const now = new Date();
  const nowIso = now.toISOString();
  const priorityMeta =
    HK_PRIORITY_OPTIONS.find((p) => p.id === input.priority) ||
    HK_PRIORITY_OPTIONS[2];
  const categoryMeta =
    HK_CATEGORY_OPTIONS.find((c) => c.id === input.category) ||
    HK_CATEGORY_OPTIONS[0];

  const deadlineIso = new Date(
    now.getTime() + priorityMeta.slaMinutes * 60_000
  ).toISOString();
  const ticketCode = `HK-${Math.floor(1000 + Math.random() * 9000)}`;
  const ticketRef = doc(collection(db, "hk_tickets"));
  const firstMsgRef = doc(collection(db, "hk_tickets", ticketRef.id, "messages"));
  const cleanDesc =
    input.description.trim() || `${categoryMeta.label} talebi`;

  const batch = writeBatch(db);

  batch.set(ticketRef, {
    ticketCode,
    roomNumber: input.roomNumber,
    occupancyLabel: input.occupancyLabel,
    category: input.category,
    priority: input.priority,
    slaMinutes: priorityMeta.slaMinutes,
    slaDeadlineAt: deadlineIso,
    status: "OPEN",
    description: cleanDesc,
    assignedHousekeeper: null,
    pmsRoomRefId: input.roomNumber,
    pmsRoomDirty: input.markRoomDirtyOnOpen ? true : input.currentRoomDirty,
    markRoomDirtyOnOpen: input.markRoomDirtyOnOpen,
    createdByRole: input.createdByRole,
    createdByName: input.createdByName,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: new Date(now.getTime() + RETENTION_MS).toISOString(),
    resolvedAt: null,
    resolvedByName: null,
    lastMessageText: cleanDesc,
    lastMessageAt: nowIso,
    lastMessageSenderRole: input.createdByRole,
    lastActorUid: auth.currentUser?.uid || null,
    lastActorClientId: getMessagingClientId(),
    serverUpdatedAt: serverTimestamp(),
  });

  batch.set(firstMsgRef, {
    senderRole: input.createdByRole,
    senderName: input.createdByName,
    text: cleanDesc,
    imageDataUrl: input.imageDataUrl || null,
    audioNoteLabel: input.audioNoteLabel || null,
    createdAt: nowIso,
    readBy: [input.createdByRole],
  });

  if (input.markRoomDirtyOnOpen && input.roomNumber) {
    batch.update(doc(db, "rooms", input.roomNumber), {
      isDirty: true,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return ticketRef.id;
}

export async function sendHkTicketMessage(params: {
  ticket: HkTicket;
  senderRole: TicketSenderRole;
  senderName: string;
  text: string;
  imageDataUrl?: string | null;
}): Promise<void> {
  const cleanText = params.text.trim();
  if (!cleanText && !params.imageDataUrl) return;

  const nowIso = new Date().toISOString();
  const ticketRef = doc(db, "hk_tickets", params.ticket.id);
  const msgRef = doc(collection(db, "hk_tickets", params.ticket.id, "messages"));
  const previewText = cleanText || "📷 Fotoğraf eklendi";
  const nextStatus =
    params.senderRole === "HOUSEKEEPING" && params.ticket.status === "OPEN"
      ? "IN_PROGRESS"
      : params.ticket.status;

  const batch = writeBatch(db);
  batch.set(msgRef, {
    senderRole: params.senderRole,
    senderName: params.senderName,
    text: cleanText,
    imageDataUrl: params.imageDataUrl || null,
    audioNoteLabel: null,
    createdAt: nowIso,
    readBy: [params.senderRole],
  });

  batch.update(ticketRef, {
    status: nextStatus,
    assignedHousekeeper:
      params.senderRole === "HOUSEKEEPING"
        ? params.senderName
        : params.ticket.assignedHousekeeper,
    updatedAt: nowIso,
    lastMessageText: previewText,
    lastMessageAt: nowIso,
    lastMessageSenderRole: params.senderRole,
    lastActorUid: auth.currentUser?.uid || null,
    lastActorClientId: getMessagingClientId(),
    serverUpdatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function markHkTicketMessagesRead(
  ticketId: string,
  messages: TicketMessage[],
  readerRole: TicketSenderRole
): Promise<void> {
  const unread = messages.filter(
    (m) => m.senderRole !== readerRole && !m.readBy.includes(readerRole)
  );
  if (unread.length === 0) return;

  await Promise.all(
    unread.map((m) =>
      updateDoc(doc(db, "hk_tickets", ticketId, "messages", m.id), {
        readBy: arrayUnion(readerRole),
      }).catch(() => {})
    )
  );
}

export async function resolveHkTicketAndMarkRoomClean(params: {
  ticket: HkTicket;
  resolverRole: TicketSenderRole;
  resolverName: string;
  resolutionNote?: string;
  proofImageDataUrl?: string | null;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const ticketRef = doc(db, "hk_tickets", params.ticket.id);
  const sysMsgRef = doc(
    collection(db, "hk_tickets", params.ticket.id, "messages")
  );
  const noteSuffix = params.resolutionNote?.trim()
    ? ` Not: ${params.resolutionNote.trim()}`
    : "";
  const summaryText = `Oda temizliği / hazırlığı tamamlandı ve PMS Oda Rack üzerinde Temiz (Müsait) olarak güncellendi.${noteSuffix}`;

  const batch = writeBatch(db);

  batch.update(ticketRef, {
    status: "RESOLVED",
    resolvedAt: nowIso,
    resolvedByName: params.resolverName,
    pmsRoomDirty: false,
    updatedAt: nowIso,
    lastMessageText: "✅ Temizlendi & Müsait Yapıldı",
    lastMessageAt: nowIso,
    lastMessageSenderRole: "SYSTEM",
    lastActorUid: auth.currentUser?.uid || null,
    lastActorClientId: getMessagingClientId(),
    serverUpdatedAt: serverTimestamp(),
  });

  batch.set(sysMsgRef, {
    senderRole: "SYSTEM",
    senderName: params.resolverName,
    text: summaryText,
    imageDataUrl: params.proofImageDataUrl || null,
    audioNoteLabel: null,
    createdAt: nowIso,
    readBy: [params.resolverRole],
  });

  if (params.ticket.roomNumber) {
    batch.update(doc(db, "rooms", params.ticket.roomNumber), {
      isDirty: false,
      physicalStatus: "AVAILABLE",
      physicalStatusReason: "",
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function syncRoomNoteToHkTicket(params: {
  roomNumber: string;
  noteId: string;
  text: string;
  solved: boolean;
  occupancyLabel?: string;
  creatorName?: string;
}): Promise<void> {
  const safeId = `note_${params.roomNumber}_${params.noteId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const ticketRef = doc(db, "hk_tickets", safeId);
  const existing = await getDoc(ticketRef);
  const now = new Date();
  const nowIso = now.toISOString();

  if (!existing.exists()) {
    if (params.solved) return;
    const deadlineIso = new Date(now.getTime() + 45 * 60_000).toISOString();
    const ticketCode = `HK-${params.roomNumber}-${params.noteId.slice(-3).toUpperCase()}`;
    const firstMsgRef = doc(db, "hk_tickets", safeId, "messages", "initial");
    const batch = writeBatch(db);
    batch.set(ticketRef, {
      ticketCode,
      roomNumber: params.roomNumber,
      occupancyLabel: params.occupancyLabel || "Dolu",
      category: "STAYOVER_CLEAN",
      priority: "NORMAL",
      slaMinutes: 45,
      slaDeadlineAt: deadlineIso,
      status: "OPEN",
      description: params.text,
      assignedHousekeeper: null,
      pmsRoomRefId: params.roomNumber,
      pmsRoomDirty: false,
      markRoomDirtyOnOpen: false,
      createdByRole: "RECEPTION",
      createdByName: params.creatorName || "Resepsiyon (INHOUSE)",
      createdAt: nowIso,
      updatedAt: nowIso,
      expiresAt: new Date(now.getTime() + RETENTION_MS).toISOString(),
      resolvedAt: null,
      resolvedByName: null,
      lastMessageText: params.text,
      lastMessageAt: nowIso,
      lastMessageSenderRole: "RECEPTION",
      lastActorUid: auth.currentUser?.uid || null,
      lastActorClientId: getMessagingClientId(),
      serverUpdatedAt: serverTimestamp(),
    });
    batch.set(firstMsgRef, {
      senderRole: "RECEPTION",
      senderName: params.creatorName || "Resepsiyon (INHOUSE)",
      text: params.text,
      imageDataUrl: null,
      audioNoteLabel: null,
      createdAt: nowIso,
      readBy: ["RECEPTION"],
    });
    await batch.commit();
    return;
  }

  const prevData = existing.data() || {};
  if (params.solved && prevData.status !== "RESOLVED") {
    await updateDoc(ticketRef, {
      status: "RESOLVED",
      resolvedAt: nowIso,
      updatedAt: nowIso,
      lastMessageText: "✅ Oda kartından tamamlandı olarak işaretlendi",
      lastMessageAt: nowIso,
      lastMessageSenderRole: "SYSTEM",
      lastActorUid: auth.currentUser?.uid || null,
      lastActorClientId: getMessagingClientId(),
      serverUpdatedAt: serverTimestamp(),
    });
  }
}

