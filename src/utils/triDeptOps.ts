export type TriDepartment = "RECEPTION" | "HOUSEKEEPING" | "TECHNICIAN";

export const ALL_TRI_DEPARTMENTS: readonly TriDepartment[] = [
  "RECEPTION",
  "HOUSEKEEPING",
  "TECHNICIAN",
];

/**
 * Paket 4.3: İşlemi yapan departman hariç diğer iki departmanı döndürür.
 */
export function getOtherTwoDepartments(sourceDept: TriDepartment): TriDepartment[] {
  return ALL_TRI_DEPARTMENTS.filter((d) => d !== sourceDept);
}

/**
 * Paket 4.2: 4 atama kapısında satışa kapalı oda kontrolü.
 */
export function isRoomBlockedForSale(physicalStatus?: string | null): boolean {
  return (
    physicalStatus === "OUT_OF_ORDER" ||
    physicalStatus === "OUT_OF_SERVICE" ||
    physicalStatus === "CLOSED_TO_SALES"
  );
}

/**
 * Paket 4.4: Gün Sonu (End of Day) talep devri / arşivleme sınıflandırıcısı.
 * Çözülen/Tamamlanan talepler arşive alınır; açık talepler yeni iş gününe "Dünden Devir" olarak devam eder.
 */
export function classifyTicketForEod(ticket: {
  status?: string;
  isArchived?: boolean;
}): "ARCHIVE" | "CARRY_OVER" | "ALREADY_ARCHIVED" {
  if (ticket.isArchived) return "ALREADY_ARCHIVED";
  const st = String(ticket.status || "").toUpperCase();
  if (st === "RESOLVED" || st === "CLOSED" || st === "COMPLETED" || st === "TAMAMLANDI" || st === "COZULDU") {
    return "ARCHIVE";
  }
  return "CARRY_OVER";
}

/**
 * Paket 4.3: Ses fırtınası koruması — yalnızca oturum açıldıktan sonra gelen ve
 * hedef departmana yönelik dedup edilmemiş olaylarda ses çalar.
 */
export function shouldTriggerCrossDeptSound(params: {
  viewerDept: TriDepartment;
  targetDepts: TriDepartment[];
  createdAtMs: number;
  sessionStartedAtMs: number;
  dedupKey: string;
  playedKeys: Set<string>;
}): boolean {
  if (!params.targetDepts.includes(params.viewerDept)) return false;
  if (params.createdAtMs <= params.sessionStartedAtMs) return false;
  if (params.playedKeys.has(params.dedupKey)) return false;
  return true;
}
