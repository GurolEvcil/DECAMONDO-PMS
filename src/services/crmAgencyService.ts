import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";
import type {
  AdvanceAllocation,
  CrmAccountStatus,
  CrmAccountType,
  CrmAgencyAccount,
  EInvoiceProfileType,
} from "../types/crm";
import type { KasaCurrency } from "../types/kasa";

export const ERR_CRM_AGENCY_REQUIRED =
  "ERR_CRM_AGENCY_REQUIRED: Ön ödeme veya depozito almadan önce CRM modülünde aktif bir acenta profili oluşturulmalıdır.";

export function normalizeTaxId(raw: string): string {
  return String(raw || "").replace(/\D/g, "").trim();
}

export function validateCrmAgencyDraft(input: {
  title: string;
  taxId: string;
  taxOffice: string;
}): string | null {
  if (!input.title.trim()) return "Ticari unvan zorunludur.";
  const vkn = normalizeTaxId(input.taxId);
  if (vkn.length !== 10 && vkn.length !== 11) {
    return "VKN (10 hane) veya TCKN (11 hane) geçerli olmalıdır.";
  }
  if (!input.taxOffice.trim()) return "Vergi dairesi zorunludur.";
  return null;
}

export async function createCrmAgencyAccount(params: {
  accountType: CrmAccountType;
  title: string;
  shortName?: string;
  taxOffice: string;
  taxId: string;
  eInvoiceProfile?: EInvoiceProfileType;
  billingCurrency?: KasaCurrency;
  defaultCommissionPercent?: number;
  address?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
}): Promise<CrmAgencyAccount> {
  const err = validateCrmAgencyDraft(params);
  if (err) throw new Error(err);

  const normalizedTaxId = normalizeTaxId(params.taxId);
  const dupSnap = await getDocs(
    query(
      collection(db, "crm_accounts"),
      where("status", "==", "ACTIVE"),
      where("taxId", "==", normalizedTaxId)
    )
  );
  if (!dupSnap.empty) {
    const existing = dupSnap.docs[0].data() as CrmAgencyAccount;
    throw new Error(
      `Bu VKN/TCKN (${normalizedTaxId}) ile zaten aktif bir CRM profili kayıtlı: ${existing.code} — ${existing.title}`
    );
  }

  const allSnap = await getDocs(collection(db, "crm_accounts"));
  const seq = String(allSnap.size + 1).padStart(3, "0");
  const prefix = params.accountType === "CORPORATE" ? "CRP" : "AGN";
  const code = `${prefix}-${seq}`;
  const id = `crm_${prefix.toLowerCase()}_${Date.now().toString(36)}_${seq}`;
  const now = new Date().toISOString();

  const account: CrmAgencyAccount = {
    id,
    code,
    accountType: params.accountType,
    status: "ACTIVE",
    title: params.title.trim(),
    shortName: (params.shortName || params.title).trim(),
    taxOffice: params.taxOffice.trim(),
    taxId: normalizedTaxId,
    eInvoiceProfile: params.eInvoiceProfile || "E_FATURA",
    billingCurrency: params.billingCurrency || "EUR",
    defaultCommissionPercent: Number(params.defaultCommissionPercent || 0),
    address: (params.address || "").trim(),
    contactPerson: (params.contactPerson || "").trim(),
    contactEmail: (params.contactEmail || "").trim(),
    contactPhone: (params.contactPhone || "").trim(),
    advanceBalanceTry: 0,
    advanceBalancesByCurrency: { TRY: 0, EUR: 0, USD: 0, GBP: 0 },
    receivableBalanceTry: 0,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, "crm_accounts", id), account);
  return account;
}

export async function updateCrmAgencyAccountStatus(
  id: string,
  status: CrmAccountStatus
): Promise<void> {
  await updateDoc(doc(db, "crm_accounts", id), {
    status,
    updatedAt: new Date().toISOString(),
  });
}

export function subscribeCrmAgencyAccounts(
  onData: (items: CrmAgencyAccount[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, "crm_accounts"),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as CrmAgencyAccount)
        .sort((a, b) => a.title.localeCompare(b.title, "tr"));
      onData(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAdvanceAllocationsByAgency(
  crmAccountId: string,
  onData: (items: AdvanceAllocation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, "advance_allocations"),
      where("crm_account_id", "==", crmAccountId)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as AdvanceAllocation)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      onData(list);
    },
    (err) => onError?.(err)
  );
}
