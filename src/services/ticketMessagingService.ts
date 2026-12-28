import {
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
  arrayUnion,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  TICKET_CATEGORY_OPTIONS,
  TICKET_PRIORITY_OPTIONS,
  type MaintenanceTicket,
  type TicketCategory,
  type TicketMessage,
  type TicketPriority,
  type TicketSenderRole,
} from "../types/pms";

const RETENTION_DAYS = 15;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

const MESSAGING_CLIENT_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cli_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export function getMessagingClientId(): string {
  return MESSAGING_CLIENT_ID;
}

function isTicketExpired(createdAtIso: string, expiresAtIso?: string): boolean {
  const nowMs = Date.now();
  if (expiresAtIso) {
    const exp = new Date(expiresAtIso).getTime();
    if (Number.isFinite(exp)) return exp <= nowMs;
  }
  const created = new Date(createdAtIso).getTime();
  return Number.isFinite(created) && nowMs - created >= RETENTION_MS;
}

async function deleteExpiredTicketDoc(ticketId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return;
  try {
    const msgsSnap = await getDocs(collection(db, "tickets", ticketId, "messages"));
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((m) => batch.delete(m.ref));
    batch.delete(doc(db, "tickets", ticketId));
    await batch.commit();
  } catch {
    // Sessizce yoksay
  }
}

export function subscribeToTickets(
  onData: (tickets: MaintenanceTicket[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, "tickets"), orderBy("updatedAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      const items: MaintenanceTicket[] = [];
      snap.docs.forEach((d) => {
        const data = d.data() || {};
        const createdAt = String(data.createdAt || new Date().toISOString());
        const expiresAt = data.expiresAt ? String(data.expiresAt) : undefined;
        if (isTicketExpired(createdAt, expiresAt)) {
          void deleteExpiredTicketDoc(d.id);
          return;
        }
        items.push({
          id: d.id,
          ticketCode: String(data.ticketCode || `TK-${d.id.slice(-4).toUpperCase()}`),
          roomNumber: String(data.roomNumber || ""),
          occupancyLabel: String(data.occupancyLabel || "Bilinmiyor"),
          category: (data.category || "OTHER") as TicketCategory,
          priority: (data.priority || "NORMAL") as TicketPriority,
          slaMinutes: Number(data.slaMinutes) || 120,
          slaDeadlineAt: String(data.slaDeadlineAt || new Date().toISOString()),
          status: (data.status || "OPEN") as MaintenanceTicket["status"],
          description: String(data.description || ""),
          assignedTechnician: data.assignedTechnician ? String(data.assignedTechnician) : null,
          pmsRoomRefId: String(data.pmsRoomRefId || data.roomNumber || ""),
          pmsRoomStatus: String(data.pmsRoomStatus || "AVAILABLE"),
          setRoomOutOfService: Boolean(data.setRoomOutOfService),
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

export function subscribeToTicketMessages(
  ticketId: string,
  onData: (messages: TicketMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "tickets", ticketId, "messages"),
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

export interface CreateTicketInput {
  roomNumber: string;
  occupancyLabel: string;
  category: TicketCategory;
  priority: TicketPriority;
  description: string;
  imageDataUrl?: string | null;
  audioNoteLabel?: string | null;
  setRoomOutOfService: boolean;
  createdByRole: TicketSenderRole;
  createdByName: string;
  currentRoomPhysicalStatus: string;
}

export async function createTicketWithRoomSync(
  input: CreateTicketInput
): Promise<string> {
  const now = new Date();
  const nowIso = now.toISOString();
  const priorityMeta =
    TICKET_PRIORITY_OPTIONS.find((p) => p.id === input.priority) ||
    TICKET_PRIORITY_OPTIONS[2];
  const categoryMeta =
    TICKET_CATEGORY_OPTIONS.find((c) => c.id === input.category) ||
    TICKET_CATEGORY_OPTIONS[4];

  const deadlineIso = new Date(
    now.getTime() + priorityMeta.slaMinutes * 60_000
  ).toISOString();
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const ticketCode = `TK-${randomDigits}`;
  const ticketRef = doc(collection(db, "tickets"));
  const firstMsgRef = doc(collection(db, "tickets", ticketRef.id, "messages"));

  const cleanDesc = input.description.trim() || `${categoryMeta.label} arıza bildirimi`;
  const nextPmsStatus = input.setRoomOutOfService
    ? "OUT_OF_ORDER"
    : input.currentRoomPhysicalStatus || "AVAILABLE";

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
    assignedTechnician: null,
    pmsRoomRefId: input.roomNumber,
    pmsRoomStatus: nextPmsStatus,
    setRoomOutOfService: input.setRoomOutOfService,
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

  if (input.setRoomOutOfService && input.roomNumber) {
    batch.update(doc(db, "rooms", input.roomNumber), {
      physicalStatus: "OUT_OF_ORDER",
      physicalStatusReason: `[${ticketCode}] ${categoryMeta.shortLabel}: ${cleanDesc.slice(0, 80)}`,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return ticketRef.id;
}

export async function sendTicketMessage(params: {
  ticket: MaintenanceTicket;
  senderRole: TicketSenderRole;
  senderName: string;
  text: string;
  imageDataUrl?: string | null;
  audioNoteLabel?: string | null;
}): Promise<void> {
  const cleanText = params.text.trim();
  if (!cleanText && !params.imageDataUrl && !params.audioNoteLabel) return;

  const nowIso = new Date().toISOString();
  const ticketRef = doc(db, "tickets", params.ticket.id);
  const msgRef = doc(collection(db, "tickets", params.ticket.id, "messages"));
  const previewText =
    cleanText ||
    (params.imageDataUrl ? "📷 Fotoğraf eklendi" : "🎙️ Sesli not eklendi");

  const nextStatus =
    params.senderRole === "TECHNICIAN" && params.ticket.status === "OPEN"
      ? "IN_PROGRESS"
      : params.ticket.status;

  const batch = writeBatch(db);
  batch.set(msgRef, {
    senderRole: params.senderRole,
    senderName: params.senderName,
    text: cleanText,
    imageDataUrl: params.imageDataUrl || null,
    audioNoteLabel: params.audioNoteLabel || null,
    createdAt: nowIso,
    readBy: [params.senderRole],
  });

  batch.update(ticketRef, {
    status: nextStatus,
    assignedTechnician:
      params.senderRole === "TECHNICIAN"
        ? params.senderName
        : params.ticket.assignedTechnician,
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

export async function markTicketMessagesRead(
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
      updateDoc(doc(db, "tickets", ticketId, "messages", m.id), {
        readBy: arrayUnion(readerRole),
      }).catch(() => {})
    )
  );
}

export async function resolveTicketAndTransferToHousekeeping(params: {
  ticket: MaintenanceTicket;
  resolverRole: TicketSenderRole;
  resolverName: string;
  resolutionNote?: string;
  proofImageDataUrl?: string | null;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const ticketRef = doc(db, "tickets", params.ticket.id);
  const sysMsgRef = doc(collection(db, "tickets", params.ticket.id, "messages"));
  const noteSuffix = params.resolutionNote?.trim()
    ? ` Not: ${params.resolutionNote.trim()}`
    : "";
  const summaryText = `Arıza giderildi ve oda Housekeeping temizlik kontrol kuyruğuna aktarıldı.${noteSuffix}`;

  const batch = writeBatch(db);

  batch.update(ticketRef, {
    status: "RESOLVED",
    resolvedAt: nowIso,
    resolvedByName: params.resolverName,
    pmsRoomStatus: "HOUSEKEEPING_QUEUE",
    updatedAt: nowIso,
    lastMessageText: "✅ Arıza giderildi (Housekeeping'e aktarıldı)",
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
      physicalStatus: "AVAILABLE",
      physicalStatusReason: "",
      isDirty: true,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function syncRoomNoteToTechTicket(params: {
  roomNumber: string;
  noteId: string;
  text: string;
  solved: boolean;
  occupancyLabel?: string;
  creatorName?: string;
}): Promise<void> {
  const safeId = `note_${params.roomNumber}_${params.noteId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const ticketRef = doc(db, "tickets", safeId);
  const existing = await getDoc(ticketRef);
  const now = new Date();
  const nowIso = now.toISOString();

  if (!existing.exists()) {
    if (params.solved) return;
    const deadlineIso = new Date(now.getTime() + 45 * 60_000).toISOString();
    const ticketCode = `TK-${params.roomNumber}-${params.noteId.slice(-3).toUpperCase()}`;
    const firstMsgRef = doc(db, "tickets", safeId, "messages", "initial");
    const batch = writeBatch(db);
    batch.set(ticketRef, {
      ticketCode,
      roomNumber: params.roomNumber,
      occupancyLabel: params.occupancyLabel || "Dolu",
      category: "OTHER",
      priority: "HIGH",
      slaMinutes: 45,
      slaDeadlineAt: deadlineIso,
      status: "OPEN",
      description: params.text,
      assignedTechnician: null,
      pmsRoomRefId: params.roomNumber,
      pmsRoomStatus: "AVAILABLE",
      setRoomOutOfService: false,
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
      lastMessageText: "✅ Oda kartından çözüldü olarak işaretlendi",
      lastMessageAt: nowIso,
      lastMessageSenderRole: "SYSTEM",
      lastActorUid: auth.currentUser?.uid || null,
      lastActorClientId: getMessagingClientId(),
      serverUpdatedAt: serverTimestamp(),
    });
  }
}

