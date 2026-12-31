import { getApp } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { normalizeDepartment } from "../utils/departmentRole";

export const FCM_VAPID_PUBLIC_KEY =
  "BNkhYaApKraJ8CV7f-QJ-2CBWajAvtdKmUzar5WTBFyULxJJsujHmv5B9q66jgf8EhQgXciF6utbZoPWuNN90Zc";

function shortTokenDocId(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i += 1) {
    hash = (hash * 31 + token.charCodeAt(i)) | 0;
  }
  return `fcm_${Math.abs(hash).toString(36)}_${token.slice(-10).replace(/[^a-zA-Z0-9]/g, "")}`;
}

export async function registerFcmTokenForDept(params: {
  role: string;
  staffName: string;
  staffPhone?: string;
}): Promise<string | null> {
  try {
    if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
      return null;
    }
    if (Notification.permission !== "granted") {
      return null;
    }
    const supported = await isSupported();
    if (!supported) return null;

    const swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const messaging = getMessaging(getApp());
    const token = await getToken(messaging, {
      vapidKey: FCM_VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swReg,
    });
    if (!token) return null;

    const dept = normalizeDepartment(params.role);
    const docId = shortTokenDocId(token);
    await setDoc(
      doc(db, "fcm_tokens", docId),
      {
        token,
        dept,
        staffName: params.staffName || "Personel",
        staffPhone: params.staffPhone || "",
        active: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return token;
  } catch (err) {
    console.warn("[FCM] Token kaydı başarısız:", err);
    return null;
  }
}
