import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateTurkishTaxBreakdown,
  computeShiftTheoreticalCash,
} from "../kasaMathEngine";
import type { CashierShift, KasaLedgerEntry } from "../../types/kasa";

test("PAID_OUT vergi kuralı: %0 KDV ve %0 KV, net === gross", () => {
  const tax = calculateTurkishTaxBreakdown(1250, 0, 0);
  assert.equal(tax.vat_rate, 0);
  assert.equal(tax.vat_amount, 0);
  assert.equal(tax.accommodation_tax_rate, 0);
  assert.equal(tax.accommodation_tax_amount, 0);
  assert.equal(tax.net_amount, 1250);
  assert.equal(tax.gross_amount, 1250);
});

test("Blind Drop tekil nakit düşümü: 20.000 TL kasadan 1.250 TL PAID_OUT yalnızca tek kez düşülür", () => {
  const shift: CashierShift = {
    shift_id: "DAILY_KASA_20261218",
    business_date: "2026-12-18",
    cashier_id: "u1",
    cashier_name: "Test",
    status: "OPEN",
    opened_at: "2026-12-18T08:00:00Z",
    closed_at: null,
    opening_float_by_currency: { TRY: 20000, EUR: 0, USD: 0, GBP: 0 },
    drop_envelope_no: null,
    verified_by: null,
    verified_at: null,
  };
  const paidOutEntry: KasaLedgerEntry = {
    entry_id: "po_1",
    idempotency_key: "po_1",
    business_date: "2026-12-18",
    folio_id: "FOL_RES_dummy_test_13",
    folio_type: "GUEST",
    window_no: 2,
    shift_id: shift.shift_id,
    entry_type: "PAID_OUT",
    code: "PAID_OUT",
    description: "Misafir çiçek ücreti",
    currency: "TRY",
    amount: 1250,
    fx_rate: 1,
    base_amount: 1250,
    fx_diff_amount: 0,
    tax_breakdown: calculateTurkishTaxBreakdown(1250, 0, 0),
    payment_channel: "CASH",
    pos_terminal_id: null,
    card_masked: null,
    doc_no: "FIS-001",
    reason_code: null,
    ref_entry_id: null,
    created_by: "u1",
    approved_by: null,
    created_at: "2026-12-18T10:00:00Z",
  };
  const res = computeShiftTheoreticalCash(shift, [paidOutEntry], []);
  assert.equal(res.theoreticalCashByCurrency.TRY, 18750);
});
