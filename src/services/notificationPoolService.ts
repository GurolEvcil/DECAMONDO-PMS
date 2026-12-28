import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";
import { normalizeDepartment } from "../utils/departmentRole";
import { getOtherTwoDepartments, type TriDepartment } from "../utils/triDeptOps";

export type OperationalDept = TriDepartment;

export type NotificationPoolEventType =
  | "ROOM_STATUS_CHANGED"
  | "TICKET_CREATED"
  | "TICKET_MESSAGE_ADDED"
  | "TICKET_STATUS_CHANGED"
  | "ROOM_OCCUPANCY_CHANGED"
  | "LOST_AND_FOUND_LOGGED";

export interface NotificationPoolItem {
  id: string;
  dedupKey: string;
  eventType: NotificationPoolEventType;
  roomNumber: string;
  sourceDept: OperationalDept;
  targetDepts: OperationalDept[];
  actorName: string;
  actorRole: string;
  title: string;
  body: string;
  metadata?: {
    oldStatus?: string;
    newStatus?: string;
    reason?: string;
    ticketId?: string;
    ticketCode?: string;
    photoUrl?: string;
    occupancyStatus?: "OCCUPIED" | "VACANT";
  };
  priority: "NORMAL" | "HIGH" | "CRITICAL";
  readByDepts: Partial<Record<OperationalDept, { readAt: string; readByName: string }>>;
  archivedAtBusinessDate?: string | null;
  createdAt: string;
}

export interface PushNotificationPoolInput {
  dedupKey?: string;
  eventType: NotificationPoolEventType;
  roomNumber: string;
  actorRole: string;
  actorName: string;
  title: string;
  body: string;
  metadata?: NotificationPoolItem["metadata"];
  priority?: "NORMAL" | "HIGH" | "CRITICAL";
}

/** Saf payload üretici (birim testlerde Firebase olmadan da doğrulanabilir) */
export function buildNotificationPoolPayload(
  input: PushNotificationPoolInput,
  nowIsoStr = new Date().toISOString()
): NotificationPoolItem {
  const sourceDept = normalizeDepartment(input.actorRole);
  const targetDepts = getOtherTwoDepartments(sourceDept);
  const id = `np_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const dedupKey =
    input.dedupKey?.trim() ||
    `${input.eventType}_${input.roomNumber}_${sourceDept}_${nowIsoStr.slice(0, 19)}`;

  return {
    id,
    dedupKey,
    eventType: input.eventType,
    roomNumber: String(input.roomNumber || "-"),
    sourceDept,
    targetDepts,
    actorName: input.actorName.trim() || sourceDept,
    actorRole: input.actorRole || sourceDept,
    title: input.title.trim(),
    body: input.body.trim(),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    priority: input.priority || "NORMAL",
    readByDepts: {},
    archivedAtBusinessDate: null,
    createdAt: nowIsoStr,
  };
}

/** Departman bazlı okundu bilgisini saf olarak günceller (diğer departmanı etkilemez) */
export function isUnreadForDept(
  item: NotificationPoolItem,
  dept: OperationalDept
): boolean {
  return item.targetDepts.includes(dept) && !item.readByDepts?.[dept];
}

export async function pushToNotificationPool(
  input: PushNotificationPoolInput
): Promise<NotificationPoolItem> {
  const item = buildNotificationPoolPayload(input);
  await setDoc(doc(db, "notification_pool", item.id), item);
  return item;
}

export async function markPoolItemReadForDept(
  poolId: string,
  dept: OperationalDept,
  actorName: string
): Promise<void> {
  await updateDoc(doc(db, "notification_pool", poolId), {
    [`readByDepts.${dept}`]: {
      readAt: new Date().toISOString(),
      readByName: actorName.trim() || dept,
    },
  });
}

export async function markAllPoolItemsReadForDept(
  items: NotificationPoolItem[],
  dept: OperationalDept,
  actorName: string
): Promise<void> {
  const unread = items.filter((i) => isUnreadForDept(i, dept));
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  const ts = new Date().toISOString();
  for (const item of unread) {
    batch.update(doc(db, "notification_pool", item.id), {
      [`readByDepts.${dept}`]: {
        readAt: ts,
        readByName: actorName.trim() || dept,
      },
    });
  }
  await batch.commit();
}

export function subscribeNotificationPool(
  dept: OperationalDept,
  onData: (items: NotificationPoolItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "notification_pool"),
    where("targetDepts", "array-contains", dept)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as NotificationPoolItem)
        .filter((i) => !i.archivedAtBusinessDate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      console.error("notification_pool dinleyici hatası:", err);
      onError?.(err);
    }
  );
}
