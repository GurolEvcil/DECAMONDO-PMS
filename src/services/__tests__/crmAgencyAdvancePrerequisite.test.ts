import test from "node:test";
import assert from "node:assert/strict";
import { ERR_CRM_AGENCY_REQUIRED, normalizeTaxId, validateCrmAgencyDraft } from "../crmAgencyService";

test("CRM Acenta VKN/TCKN doğrulaması ve ön şart hata kodu", () => {
  assert.ok(ERR_CRM_AGENCY_REQUIRED.includes("ERR_CRM_AGENCY_REQUIRED"));
  assert.equal(normalizeTaxId("123-456-7890"), "1234567890");
  assert.equal(validateCrmAgencyDraft({ title: "Galata Turizm A.Ş.", taxId: "1234567890", taxOffice: "Beyoğlu" }), null);
  assert.ok(validateCrmAgencyDraft({ title: "Eksik VKN", taxId: "12345", taxOffice: "Beyoğlu" }) !== null);
  assert.ok(validateCrmAgencyDraft({ title: "", taxId: "1234567890", taxOffice: "Beyoğlu" }) !== null);
});
