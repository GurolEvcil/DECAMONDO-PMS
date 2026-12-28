// ============================================================================
// DECAMONDO-PMS — REZERVASYON YAŞAM DÖNGÜSÜ (LIFECYCLE) UYUMLULUK KATMANI
// Eski "PAST" (deprecated) kayıtlarını bozmadan yalnızca okuma katmanında
// "CHECKED_OUT" ile eşdeğer kabul eden tek kaynak saf yardımcı fonksiyonlar.
// ============================================================================

export type CanonicalLifecycle =
  | "CONFIRMED"
  | "INHOUSE"
  | "CHECKED_OUT"
  | "CANCELLED"
  | "NO_SHOW";

export type LegacyOrCanonicalLifecycle = CanonicalLifecycle | "PAST" | string;

export interface LifecycleReservationLike {
  lifecycle: LegacyOrCanonicalLifecycle;
  checkIn?: string;
  checkOut?: string;
}

/**
 * Eski "PAST" statüsünü okuma katmanında "CHECKED_OUT" olarak normalleştirir.
 * Yeni yazımlarda asla "PAST" üretilmemelidir.
 */
export function normalizeReadLifecycle(
  lifecycle: LegacyOrCanonicalLifecycle
): string {
  return lifecycle === "PAST" ? "CHECKED_OUT" : lifecycle;
}

/** lifecycle === "CHECKED_OUT" veya eski "PAST" */
export function isCheckedOutOrPast(res: Pick<LifecycleReservationLike, "lifecycle">): boolean {
  return res.lifecycle === "CHECKED_OUT" || res.lifecycle === "PAST";
}

/** ARRIVALS: lifecycle === "CONFIRMED" && checkIn === businessDate */
export function isArrivalForDate(
  res: LifecycleReservationLike,
  businessDate: string
): boolean {
  return res.lifecycle === "CONFIRMED" && res.checkIn === businessDate;
}

/** Gecikmiş ARRIVALS: lifecycle === "CONFIRMED" && checkIn < businessDate */
export function isOverdueArrival(
  res: LifecycleReservationLike,
  businessDate: string
): boolean {
  return (
    res.lifecycle === "CONFIRMED" &&
    Boolean(res.checkIn) &&
    String(res.checkIn) < businessDate
  );
}

/** DUE_OUTS: lifecycle === "INHOUSE" && checkOut === businessDate */
export function isDueOutForDate(
  res: LifecycleReservationLike,
  businessDate: string
): boolean {
  return res.lifecycle === "INHOUSE" && res.checkOut === businessDate;
}

/** Taşmış DUE_OUTS: lifecycle === "INHOUSE" && checkOut < businessDate */
export function isOverdueDueOut(
  res: LifecycleReservationLike,
  businessDate: string
): boolean {
  return (
    res.lifecycle === "INHOUSE" &&
    Boolean(res.checkOut) &&
    String(res.checkOut) < businessDate
  );
}

/** PAST_STAYS: isCheckedOutOrPast(res) && checkOut < businessDate */
export function isPastStayForDate(
  res: LifecycleReservationLike,
  businessDate: string
): boolean {
  return (
    isCheckedOutOrPast(res) &&
    Boolean(res.checkOut) &&
    String(res.checkOut) < businessDate
  );
}
