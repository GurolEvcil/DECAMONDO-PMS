import type { KasaCurrency, LedgerPaymentChannel } from "./kasa";

export type CrmAccountType = "AGENCY" | "CORPORATE";
export type CrmAccountStatus = "ACTIVE" | "PASSIVE";
export type EInvoiceProfileType = "E_FATURA" | "E_ARSIV";

export interface CrmAgencyAccount {
  id: string;
  code: string; // AGN-001 / CRP-001
  accountType: CrmAccountType;
  status: CrmAccountStatus;
  title: string;
  shortName: string;
  taxOffice: string;
  taxId: string; // 10 veya 11 hane VKN/TCKN
  eInvoiceProfile: EInvoiceProfileType;
  billingCurrency: KasaCurrency;
  defaultCommissionPercent?: number;
  address: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  advanceBalanceTry: number; // TDHP 340.02
  advanceBalancesByCurrency: Record<string, number>;
  receivableBalanceTry: number; // TDHP 120.01
  createdAt: string;
  updatedAt: string;
}

export interface AdvanceAllocation {
  id: string;
  crm_account_id: string;
  reservation_id: string;
  res_code: string;
  receipt_no: string;
  ledger_entry_id: string;
  amount_try: number;
  currency: KasaCurrency;
  amount_orig: number;
  fx_rate: number;
  created_by: string;
  created_at: string;
}

export interface DepositReceiptLine {
  channel: LedgerPaymentChannel;
  currency: KasaCurrency;
  amount: number;
  fxRate: number;
  tryAmount: number;
  docNo?: string | null;
}

export interface DepositReceiptData {
  receiptNo: string; // MAK-YYYY-XXXXXX
  businessDate: string;
  issuedAt: string;
  mode: "RESERVATION_DEPOSIT" | "AGENCY_ADVANCE";
  payerTitle: string;
  payerTaxId?: string;
  payerTaxOffice?: string;
  crmAccountCode?: string;
  reservationCode?: string;
  roomNumber?: string | null;
  checkIn?: string;
  checkOut?: string;
  scopeLabel: string;
  lines: DepositReceiptLine[];
  totalTry: number;
  remainingAdvanceOrDepositTry?: number;
  linkedReservations?: Array<{ resCode: string; guestName: string; allocatedTry: number }>;
  cashierName: string;
  note?: string;
}
