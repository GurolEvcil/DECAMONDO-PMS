import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { signInAnonymously } from "firebase/auth";
import { auth, db } from "../firebase";
import type {
  PhoneSubscription,
  SubscriptionChannel,
  TicketSenderRole,
} from "../types/pms";

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("90") && digits.length >= 12) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `9${digits}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

export function formatPhoneDisplay(normalized: string): string {
  if (normalized.length === 12 && normalized.startsWith("90")) {
    return `+90 ${normalized.slice(2, 5)} ${normalized.slice(5, 8)} ${normalized.slice(8, 10)} ${normalized.slice(10, 12)}`;
  }
  return `+${normalized}`;
}

export function subscribeToPhoneSubscriptions(
  onData: (items: PhoneSubscription[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, "phone_subscriptions"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: PhoneSubscription[] = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          id: d.id,
          phone: String(data.phone || d.id),
          normalizedPhone: String(data.normalizedPhone || d.id),
          name: String(data.name || "Personel"),
          role: (data.role || "TECHNICIAN") as TicketSenderRole,
          channels: Array.isArray(data.channels)
            ? (data.channels as SubscriptionChannel[])
            : ["TECH"],
          active: data.active !== false,
          createdAt: String(data.createdAt || new Date().toISOString()),
          updatedAt: String(data.updatedAt || new Date().toISOString()),
          createdBy: String(data.createdBy || "Admin"),
        };
      });
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function upsertPhoneSubscription(input: {
  phone: string;
  name: string;
  role: TicketSenderRole;
  channels: SubscriptionChannel[];
  createdBy: string;
}): Promise<PhoneSubscription> {
  const normalized = normalizePhoneNumber(input.phone);
  if (normalized.length < 10) {
    throw new Error("Geçerli bir telefon numarası girin (ör. 0555 123 45 67).");
  }
  const nowIso = new Date().toISOString();
  const displayPhone = formatPhoneDisplay(normalized);
  const payload: PhoneSubscription = {
    id: normalized,
    phone: displayPhone,
    normalizedPhone: normalized,
    name: input.name.trim() || displayPhone,
    role: input.role,
    channels: input.channels.length > 0 ? input.channels : ["TECH"],
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: input.createdBy,
  };

  await setDoc(doc(db, "phone_subscriptions", normalized), {
    ...payload,
    serverUpdatedAt: serverTimestamp(),
  });
  return payload;
}

export async function togglePhoneSubscriptionActive(
  normalizedPhone: string,
  nextActive: boolean
): Promise<void> {
  await updateDoc(doc(db, "phone_subscriptions", normalizedPhone), {
    active: nextActive,
    updatedAt: new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export function getChannelsForPhoneRole(
  role: PhoneSubscription["role"]
): ("TECH" | "HK")[] {
  if (role === "HOUSEKEEPING") return ["HK"];
  if (role === "TECHNICIAN") return ["TECH"];
  return ["TECH", "HK"];
}

export async function updatePhoneSubscriptionRole(
  normalizedPhone: string,
  nextRole: PhoneSubscription["role"]
): Promise<void> {
  const nextChannels = getChannelsForPhoneRole(nextRole);
  await updateDoc(doc(db, "phone_subscriptions", normalizedPhone), {
    role: nextRole,
    channels: nextChannels,
    updatedAt: new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  });
}

export async function deletePhoneSubscription(
  normalizedPhone: string
): Promise<void> {
  await deleteDoc(doc(db, "phone_subscriptions", normalizedPhone));
}

export async function loginWithSubscribedPhone(
  rawPhone: string
): Promise<PhoneSubscription> {
  const normalized = normalizePhoneNumber(rawPhone);
  if (normalized.length < 10) {
    throw new Error("Lütfen geçerli bir telefon numarası girin.");
  }

  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch {
      // Anonymous Auth kapalıysa veya yerel IP'de domain kısıtı varsa sessizce devam et;
      // Firestore kuralları phone_subscriptions, tickets, hk_tickets ve rooms için doğrudan erişime izin verir.
    }
  }

  const snap = await getDoc(doc(db, "phone_subscriptions", normalized));
  if (!snap.exists()) {
    throw new Error(
      "Bu telefon numarası Ayarlar ekranında abone olarak kayıtlı değil."
    );
  }
  const data = snap.data() || {};
  if (data.active === false) {
    throw new Error(
      "Bu telefon aboneliği yönetici tarafından pasife alınmış."
    );
  }

  return {
    id: snap.id,
    phone: String(data.phone || formatPhoneDisplay(normalized)),
    normalizedPhone: normalized,
    name: String(data.name || "Personel"),
    role: (data.role || "TECHNICIAN") as TicketSenderRole,
    channels: Array.isArray(data.channels)
      ? (data.channels as SubscriptionChannel[])
      : ["TECH"],
    active: true,
    createdAt: String(data.createdAt || ""),
    updatedAt: String(data.updatedAt || ""),
    createdBy: String(data.createdBy || ""),
  };
}
