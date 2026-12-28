// ============================================================================
// DECAMONDO-PMS — KASA & ÖN BÜRO FİNANS MODÜLÜ (CASHIERING & FOLIO)
// FAZ 1 / FAZ 2 VERİ MODELİ, YETKİ MATRİSİ VE SABİTLER
// Standartlar: Oracle OPERA, USALI, ElektraWeb, Türkiye Vergi Mevzuatı
// ============================================================================

export type KasaCurrency = "TRY" | "EUR" | "USD" | "GBP";

export const KASA_CURRENCIES: readonly KasaCurrency[] = [
  "TRY",
  "EUR",
  "USD",
  "GBP",
] as const;

export type CurrencyAmountMap = Record<KasaCurrency, number>;

export const CURRENCY_SYMBOLS: Record<KasaCurrency, string> = {
  TRY: "₺",
  EUR: "€",
  USD: "$",
  GBP: "£",
};

/** Kör Sayım (Blind Drop) küpür/banknot kırılımları */
export const CURRENCY_DENOMINATIONS: Record<KasaCurrency, readonly number[]> = {
  TRY: [200, 100, 50, 20, 10, 5, 1, 0.5],
  EUR: [500, 200, 100, 50, 20, 10, 5, 2, 1],
  USD: [100, 50, 20, 10, 5, 1],
  GBP: [50, 20, 10, 5, 2, 1],
};

// ============================================================================
// YETKİ MATRİSİ (RBAC)
// ============================================================================

export type KasaRole =
  | "RECEPTIONIST"
  | "SUPERVISOR"
  | "NIGHT_AUDITOR"
  | "GENERAL_CASHIER"
  | "ADMIN_GM";

export interface KasaRoleCapability {
  role: KasaRole;
  label: string;
  paidOutLimitTry: number;
  allowanceLimitTry: number;
  canOpenCloseShift: boolean;
  canPostChargeAndPayment: boolean;
  canVoidSameDay: boolean;
  canCorrectionSameDay: boolean;
  canRefund: boolean;
  canTransferToCityLedger: boolean;
  canApproveVariance: boolean;
  canRunNightAudit: boolean;
  canVerifyHandover: boolean;
  canManageConfig: boolean;
  canViewAuditLogs: boolean;
}

export const KASA_ROLE_CAPABILITIES: Record<KasaRole, KasaRoleCapability> = {
  RECEPTIONIST: {
    role: "RECEPTIONIST",
    label: "Resepsiyonist / Ön Kasa",
    paidOutLimitTry: 5000,
    allowanceLimitTry: 0,
    canOpenCloseShift: true,
    canPostChargeAndPayment: true,
    canVoidSameDay: true,
    canCorrectionSameDay: true,
    canRefund: false,
    canTransferToCityLedger: false,
    canApproveVariance: false,
    canRunNightAudit: false,
    canVerifyHandover: false,
    canManageConfig: false,
    canViewAuditLogs: false,
  },
  SUPERVISOR: {
    role: "SUPERVISOR",
    label: "Ön Büro Şefi / Supervisor",
    paidOutLimitTry: 25000,
    allowanceLimitTry: 25000,
    canOpenCloseShift: true,
    canPostChargeAndPayment: true,
    canVoidSameDay: true,
    canCorrectionSameDay: true,
    canRefund: true,
    canTransferToCityLedger: true,
    canApproveVariance: true,
    canRunNightAudit: false,
    canVerifyHandover: false,
    canManageConfig: false,
    canViewAuditLogs: true,
  },
  NIGHT_AUDITOR: {
    role: "NIGHT_AUDITOR",
    label: "Gece Denetçisi (Night Auditor)",
    paidOutLimitTry: 10000,
    allowanceLimitTry: 10000,
    canOpenCloseShift: true,
    canPostChargeAndPayment: true,
    canVoidSameDay: true,
    canCorrectionSameDay: true,
    canRefund: false,
    canTransferToCityLedger: true,
    canApproveVariance: false,
    canRunNightAudit: true,
    canVerifyHandover: false,
    canManageConfig: false,
    canViewAuditLogs: true,
  },
  GENERAL_CASHIER: {
    role: "GENERAL_CASHIER",
    label: "Genel Kasa / Muhasebe",
    paidOutLimitTry: 100000,
    allowanceLimitTry: 100000,
    canOpenCloseShift: true,
    canPostChargeAndPayment: true,
    canVoidSameDay: true,
    canCorrectionSameDay: true,
    canRefund: true,
    canTransferToCityLedger: true,
    canApproveVariance: true,
    canRunNightAudit: false,
    canVerifyHandover: true,
    canManageConfig: true,
    canViewAuditLogs: true,
  },
  ADMIN_GM: {
    role: "ADMIN_GM",
    label: "Yönetici / Otel Müdürü (GM)",
    paidOutLimitTry: Number.POSITIVE_INFINITY,
    allowanceLimitTry: Number.POSITIVE_INFINITY,
    canOpenCloseShift: true,
    canPostChargeAndPayment: true,
    canVoidSameDay: true,
    canCorrectionSameDay: true,
    canRefund: true,
    canTransferToCityLedger: true,
    canApproveVariance: true,
    canRunNightAudit: true,
    canVerifyHandover: true,
    canManageConfig: true,
    canViewAuditLogs: true,
  },
};

/** Mevcut DECAMONDO-PMS rollerini KASA rollerine eşler */
export function resolveKasaRole(pmsRole: string | null | undefined): KasaRole {
  const norm = String(pmsRole || "").trim().toUpperCase();
  if (norm === "MANAGER" || norm === "ADMIN" || norm === "ADMIN_GM" || norm === "GM") {
    return "ADMIN_GM";
  }
  if (norm === "GENERAL_CASHIER" || norm === "ACCOUNTING") {
    return "GENERAL_CASHIER";
  }
  if (norm === "NIGHT_AUDITOR") {
    return "NIGHT_AUDITOR";
  }
  if (norm === "SUPERVISOR" || norm === "REZERVASYON") {
    return "SUPERVISOR";
  }
  return "RECEPTIONIST";
}

// ============================================================================
// ÇEKİRDEK KOLEKSİYON ARAYÜZLERİ (10 KOLEKSİYON)
// ============================================================================

export type BusinessDateStatus = "OPEN" | "AUDITING" | "CLOSED";

export interface LedgerTotalsSnapshot {
  guest: number;
  city: number;
  deposit: number;
  house: number;
  total: number;
}

/** 1. business_dates/{YYYY-MM-DD} */
export interface KasaBusinessDate {
  date: string; // YYYY-MM-DD
  status: BusinessDateStatus;
  opened_at: string;
  closed_at: string | null;
  audit_run_by: string | null;
  opening_ledger_totals: LedgerTotalsSnapshot;
  closing_ledger_totals: LedgerTotalsSnapshot | null;
  trial_balance_diff: number;
}

/** 2. fx_rates/{YYYY-MM-DD}_{CURRENCY} */
export type FxRateSource = "TCMB" | "CANLI_PIYASA" | "ECB" | "MANUAL";

export interface KasaFxRate {
  business_date: string;
  currency_code: KasaCurrency;
  buy_rate: number;
  sell_rate: number;
  cb_rate: number;
  source: FxRateSource;
  updated_by: string;
  updated_at: string;
}

/** 3. departments_and_codes/{CODE} */
export type DepartmentCodeCategory =
  | "REVENUE"
  | "PAYMENT"
  | "TAX"
  | "ALLOWANCE"
  | "PAID_OUT"
  | "FX";

export type FolioWindowNo = 1 | 2 | 3 | 4;

export interface KasaDepartmentCode {
  code: string;
  name: string;
  category: DepartmentCodeCategory;
  vat_rate: number; // 0.10 = %10, 0.20 = %20
  acc_tax_rate: number; // 0.02 = %2 Konaklama Vergisi
  accounting_account_code: string; // TDHP (örn. 600.01)
  default_window_no: FolioWindowNo;
  is_active: boolean;
}

/** 4. cashier_shifts/{shift_id} */
export type CashierShiftStatus = "OPEN" | "CLOSED" | "VERIFIED";

export interface CashierShift {
  shift_id: string;
  cashier_id: string;
  cashier_name: string;
  business_date: string;
  status: CashierShiftStatus;
  opening_float_by_currency: CurrencyAmountMap;
  opened_at: string;
  closed_at: string | null;
  drop_envelope_no: string | null;
  verified_by: string | null;
  verified_at: string | null;
}

/** 5. folios/{folio_id} & folios/{folio_id}/windows/{1|2|3|4} */
export type FolioType = "GUEST" | "CITY" | "DEPOSIT" | "HOUSE" | "CITY_ADVANCE";
export type FolioStatus = "OPEN" | "SETTLED" | "LOCKED";
export type FolioPayerType =
  | "GUEST"
  | "AGENCY"
  | "COMPANY"
  | "OTA_VIRTUAL"
  | "HOUSE";

export interface FolioRoutingRule {
  dept_code: string; // "*" tüm departmanlar veya özel kod
  target_window_no: FolioWindowNo;
  target_folio_id?: string;
}

export interface KasaFolio {
  folio_id: string;
  folio_type: FolioType;
  reservation_id: string | null;
  room_number: string | null;
  profile_id: string | null;
  title: string;
  routing_rules: FolioRoutingRule[];
  status: FolioStatus;
  pendingInvoice?: boolean;
  created_at: string;
  updated_at: string;
}

export interface KasaFolioWindow {
  window_no: FolioWindowNo;
  label: string;
  payer_type: FolioPayerType;
  payer_entity_id: string | null;
  payer_name: string;
  status: FolioStatus;
}

export const DEFAULT_FOLIO_WINDOWS: ReadonlyArray<{
  window_no: FolioWindowNo;
  label: string;
  payer_type: FolioPayerType;
}> = [
  { window_no: 1, label: "Pencere 1 · Acente / Oda+Kahvaltı", payer_type: "AGENCY" },
  { window_no: 2, label: "Pencere 2 · Misafir Ekstraları", payer_type: "GUEST" },
  { window_no: 3, label: "Pencere 3 · Şirket / Kurumsal", payer_type: "COMPANY" },
  { window_no: 4, label: "Pencere 4 · Ek Pencere", payer_type: "GUEST" },
];

/** 6. ledger_entries/{idempotency_key} (KESİN APPEND-ONLY) */
export type LedgerEntryType =
  | "CHARGE"
  | "PAYMENT"
  | "VOID"
  | "CORRECTION"
  | "ALLOWANCE"
  | "REFUND"
  | "PAID_OUT"
  | "TRANSFER";

export type LedgerPaymentChannel =
  | "NONE"
  | "CASH"
  | "POS_TERMINAL"
  | "VIRTUAL_POS"
  | "BANK"
  | "CITY_LEDGER";

export interface KasaTaxBreakdown {
  net_amount: number; // Matrah (TRY)
  vat_rate: number;
  vat_amount: number; // KDV (TRY)
  accommodation_tax_rate: number;
  accommodation_tax_amount: number; // Konaklama Vergisi (TRY)
  gross_amount: number; // Vergi dahil brüt (TRY)
}

export interface KasaLedgerEntry {
  entry_id: string;
  idempotency_key: string;
  business_date: string;
  folio_id: string;
  folio_type: FolioType;
  window_no: FolioWindowNo;
  shift_id: string | null;
  entry_type: LedgerEntryType;
  code: string;
  description: string;
  currency: KasaCurrency;
  /** İşaretli tutar: CHARGE/PAID_OUT > 0, PAYMENT/ALLOWANCE < 0, VOID ters işaret */
  amount: number;
  /** İşlem anında dondurulmuş kur (TRY için 1.0000) */
  fx_rate: number;
  /** Dondurulmuş TRY karşılığı = round2(amount * fx_rate) */
  base_amount: number;
  /** >0 => 646 Kambiyo Kârı, <0 => 656 Kambiyo Zararı */
  fx_diff_amount: number;
  tax_breakdown: KasaTaxBreakdown;
  payment_channel: LedgerPaymentChannel;
  pos_terminal_id: string | null;
  /** Yalnızca maskeli: "**** **** **** 1234" */
  card_masked: string | null;
  doc_no: string | null;
  reason_code: string | null;
  ref_entry_id: string | null;
  crm_account_id?: string | null;
  receipt_no?: string | null;
  created_by: string;
  approved_by: string | null;
  created_at: string;
}

/** 7. cash_movements/{idempotency_key} (KESİN APPEND-ONLY) */
export type CashMovementType =
  | "FLOAT_IN"
  | "FX_BUY"
  | "FX_SELL"
  | "EXPENSE"
  | "HANDOVER_OUT"
  | "GENERAL_CASHIER_IN";

export interface CashMovement {
  movement_id: string;
  idempotency_key: string;
  shift_id: string;
  business_date: string;
  type: CashMovementType;
  currency: KasaCurrency;
  amount: number; // Her zaman pozitif tutar; yön type ile belirlenir
  counter_currency: KasaCurrency | null;
  counter_amount: number | null;
  fx_rate: number | null;
  doc_no: string | null;
  description: string;
  approved_by: string | null;
  created_by: string;
  created_at: string;
}

/** 8. kasa_shift_reconciliations/{recon_id} (KESİN APPEND-ONLY) */
export type ReconChannelType =
  | "CASH"
  | "POS_TERMINAL"
  | "VIRTUAL_POS"
  | "BANK";

export type VarianceType = "BALANCED" | "CASH_OVERAGE" | "CASH_SHORTAGE";

export interface ShiftReconciliation {
  recon_id: string;
  shift_id: string;
  business_date: string;
  channel_type: ReconChannelType;
  channel_id: string; // Örn: "CASH_TRY", "POS-01", "VPOS-Sanal", "BANK-EFT"
  currency: KasaCurrency;
  denomination_breakdown: Record<string, number> | null;
  expected_amount: number;
  counted_amount: number;
  variance_amount: number; // counted - expected
  variance_type: VarianceType;
  variance_reason: string | null;
  approver_id: string | null;
  created_by: string;
  created_at: string;
}

/** 9. invoices/{invoice_id} & invoice_entry_links/{entry_id} */
export type KasaInvoiceType = "E_FATURA" | "E_ARSIV" | "OKC";
export type KasaInvoiceStatus = "DRAFT" | "ISSUED" | "CANCELLED";

export interface KasaInvoice {
  invoice_id: string;
  invoice_no: string;
  invoice_type: KasaInvoiceType;
  folio_id: string;
  window_no: FolioWindowNo;
  tax_id_or_tckn: string;
  title: string;
  entry_ids: string[];
  subtotal: number;
  vat_total: number;
  acc_tax_total: number;
  grand_total: number;
  status: KasaInvoiceStatus;
  ref_invoice_id: string | null;
  cancel_reason: string | null;
  issued_by: string;
  issued_at: string;
}

export interface InvoiceEntryLink {
  entry_id: string;
  invoice_id: string;
  status: "LOCKED" | "RELEASED_BY_CANCEL";
  updated_at: string;
}

/** 10. kasa_audit_logs/{log_id} (KESİN APPEND-ONLY) */
export type KasaAuditActionType =
  | "SHIFT_OPEN"
  | "SHIFT_CLOSE"
  | "SHIFT_VERIFY"
  | "VARIANCE_APPROVAL"
  | "POST_CHARGE"
  | "POST_PAYMENT"
  | "VOID"
  | "CORRECTION"
  | "ALLOWANCE"
  | "REFUND"
  | "PAID_OUT"
  | "SPLIT"
  | "TRANSFER"
  | "FX_EXCHANGE"
  | "CASH_EXPENSE"
  | "INVOICE_ISSUE"
  | "INVOICE_CANCEL"
  | "ROOM_CHANGE"
  | "NIGHT_AUDIT"
  | "LEGACY_PAYMENT_SYNC"
  | "PAID_OUT_POSTED"
  | "DEPOSIT_PAYMENT_POSTED"
  | "CRM_AGENCY_ADVANCE_POSTED"
  | "CRM_AGENCY_ADVANCE_OFFSET";

export interface KasaAuditLog {
  log_id: string;
  business_date: string;
  action_type: KasaAuditActionType;
  entity_type: string;
  entity_id: string;
  actor_uid: string;
  actor_email: string;
  actor_role: KasaRole;
  approver_uid: string | null;
  device_info: string;
  before_snapshot: Record<string, unknown> | null;
  after_snapshot: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

// ============================================================================
// RAPOR VE DENETİM ARAYÜZLERİ
// ============================================================================

export interface TrialBalanceReport {
  businessDate: string;
  openingTotals: LedgerTotalsSnapshot;
  todayNetRevenueAndTax: number;
  todayNetVat: number;
  todayNetAccommodationTax: number;
  todayNetPayments: number;
  todayFxDiffTotal: number;
  expectedClosingTotal: number;
  actualClosingTotals: LedgerTotalsSnapshot;
  diff: number;
  isBalanced: boolean;
}

export interface NightAuditPreCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  blocking: boolean;
}

export interface NightAuditPreCheckResult {
  businessDate: string;
  canRun: boolean;
  checks: NightAuditPreCheckItem[];
}

// ============================================================================
// VARSAYILAN TÜRKİYE OTELCİLİK DEPARTMAN & MUHASEBE KODLARI (TDHP)
// ============================================================================

export const DEFAULT_KASA_DEPARTMENT_CODES: readonly KasaDepartmentCode[] = [
  {
    code: "ROOM_REV",
    name: "Oda Konaklama Geliri",
    category: "REVENUE",
    vat_rate: 0.1,
    acc_tax_rate: 0.02,
    accounting_account_code: "600.01",
    default_window_no: 1,
    is_active: true,
  },
  {
    code: "FB_FOOD",
    name: "Yiyecek & İçecek (Alkolsüz)",
    category: "REVENUE",
    vat_rate: 0.1,
    acc_tax_rate: 0,
    accounting_account_code: "600.02",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "FB_ALC",
    name: "Alkollü İçecekler",
    category: "REVENUE",
    vat_rate: 0.2,
    acc_tax_rate: 0,
    accounting_account_code: "600.03",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "MINIBAR",
    name: "Minibar",
    category: "REVENUE",
    vat_rate: 0.1,
    acc_tax_rate: 0,
    accounting_account_code: "600.04",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "SPA_WELLNESS",
    name: "SPA / Hamam / Masaj",
    category: "REVENUE",
    vat_rate: 0.2,
    acc_tax_rate: 0,
    accounting_account_code: "600.05",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "TRANSFER",
    name: "Transfer & Ulaşım Hizmeti",
    category: "REVENUE",
    vat_rate: 0.2,
    acc_tax_rate: 0,
    accounting_account_code: "600.06",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "340.02",
    name: "Acenta / Kurumsal Avanslar (340.02)",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    tdhp_account: "340.02",
    default_window_no: 1,
    is_active: true,
  },
  {
    code: "CASH_IN",
    name: "Nakit Tahsilat",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "100.01",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "POS_CC",
    name: "Kredi Kartı (Fiziksel POS)",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "108.01",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "VIRTUAL_POS",
    name: "Sanal POS / Mail Order / OTA",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "108.02",
    default_window_no: 1,
    is_active: true,
  },
  {
    code: "BANK_EFT",
    name: "Havale / EFT",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "102.01",
    default_window_no: 3,
    is_active: true,
  },
  {
    code: "CITY_LEDGER_TRF",
    name: "Krediye Kaldırma (City Ledger Devri)",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "120.01",
    default_window_no: 3,
    is_active: true,
  },
  {
    code: "DEPOSIT_IN",
    name: "Avans / Kapora Tahsilatı",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "340.01",
    default_window_no: 1,
    is_active: true,
  },
  {
    code: "PAID_OUT",
    name: "Paid-Out (Misafir Adına Nakit Çıkış)",
    category: "PAID_OUT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "195.01",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "ALLOW_ROOM",
    name: "Oda İndirimi / Rebate",
    category: "ALLOWANCE",
    vat_rate: 0.1,
    acc_tax_rate: 0.02,
    accounting_account_code: "611.01",
    default_window_no: 1,
    is_active: true,
  },
  {
    code: "ALLOW_EXTRA",
    name: "Ekstra Hizmet İndirimi / Rebate",
    category: "ALLOWANCE",
    vat_rate: 0.1,
    acc_tax_rate: 0,
    accounting_account_code: "611.02",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "REFUND_OUT",
    name: "Para İadesi (Refund)",
    category: "PAYMENT",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "100.99",
    default_window_no: 2,
    is_active: true,
  },
  {
    code: "FX_EXCHANGE",
    name: "Döviz Bozma İşlemi",
    category: "FX",
    vat_rate: 0,
    acc_tax_rate: 0,
    accounting_account_code: "100.02",
    default_window_no: 2,
    is_active: true,
  },
] as const;

export const KASA_REASON_CODES: ReadonlyArray<{ code: string; label: string }> = [
  { code: "DATA_ENTRY_ERR", label: "Hatalı veri / tutar girişi" },
  { code: "WRONG_DEPT", label: "Yanlış departman / oda seçimi" },
  { code: "DUPLICATE_POST", label: "Mükerrer işlem" },
  { code: "GUEST_COMPLAINT", label: "Misafir memnuniyetsizliği / hizmet kusuru" },
  { code: "PRICE_ADJUST", label: "Fiyat anlaşması / sözleşme düzeltmesi" },
  { code: "EARLY_DEPARTURE", label: "Erken çıkış iadesi" },
  { code: "CANCEL_REFUND", label: "Rezervasyon iptali kapora iadesi" },
  { code: "COMP_APPROVAL", label: "Yönetim onayı (Complimentary)" },
  { code: "CASH_COUNT_DIFF", label: "Kör sayım kasa farkı" },
  { code: "OTHER", label: "Diğer (açıklama zorunlu)" },
];
