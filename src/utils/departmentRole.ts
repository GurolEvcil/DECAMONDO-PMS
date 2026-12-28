import type { TriDepartment } from "./triDeptOps";

/**
 * Tüm PMS / KASA / PhoneSubscriberPortal rollerini 3 standart departman koduna normalize eder.
 */
export function normalizeDepartment(rawRole?: string | null): TriDepartment {
  const r = String(rawRole || "").trim().toUpperCase();
  if (r === "HOUSEKEEPING" || r === "HK" || r === "SUBSCRIBER_HK") {
    return "HOUSEKEEPING";
  }
  if (r === "TECHNICIAN" || r === "TECH" || r === "SUBSCRIBER_TECH") {
    return "TECHNICIAN";
  }
  // ADMIN_GM, MANAGER, RECEPTIONIST, RECEPTION, GENERAL_CASHIER, SUPERVISOR vb.
  return "RECEPTION";
}
