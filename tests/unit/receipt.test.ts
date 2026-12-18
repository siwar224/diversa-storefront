import { beforeEach, describe, expect, it } from "vitest";
import type { Receipt } from "@/lib/api/types";
import {
  parseReceipt,
  readReceipt,
  RECEIPT_STORAGE_KEY,
  sanitizeReceipt,
  saveReceipt,
} from "@/lib/receipt";

const receipt: Receipt = {
  orderNumber: "DIV-ABCDEF123456",
  isTest: true,
  status: "PENDING",
  currency: "TND",
  subtotalMillimes: 29900,
  shippingMillimes: 7000,
  totalMillimes: 36900,
  quoteFingerprint: "a".repeat(64),
  createdAt: "2026-12-18T10:00:00.000Z",
  deliveryOption: { name: "Livraison standard (fictive)", feeMillimes: 7000 },
  items: [
    {
      productName: "Coque Ondes Rose",
      variantLabel: "Taille : Standard",
      quantity: 1,
      unitPriceMillimes: 29900,
      lineTotalMillimes: 29900,
    },
  ],
};

describe("reçu de démonstration", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("ne conserve que des champs non personnels", () => {
    const dirty = {
      ...receipt,
      contact: { email: "personne@example.invalid", fullName: "Personne" },
    } as unknown as Receipt;
    const clean = sanitizeReceipt(dirty);
    expect(clean).toEqual(receipt);
    expect("contact" in clean).toBe(false);
    expect(JSON.stringify(clean)).not.toContain("personne@example.invalid");
  });

  it("enregistre et relit un reçu sûr dans sessionStorage", () => {
    expect(saveReceipt(receipt)).toBe(true);
    expect(readReceipt()).toEqual(receipt);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem(RECEIPT_STORAGE_KEY)).toBe(JSON.stringify(receipt));
  });

  it("rejette les reçus corrompus ou incomplets", () => {
    expect(parseReceipt(null)).toBeNull();
    expect(parseReceipt("pas du json")).toBeNull();
    expect(parseReceipt("{}")).toBeNull();
    expect(
      parseReceipt(JSON.stringify({ ...receipt, items: undefined })),
    ).toBeNull();
    sessionStorage.setItem(RECEIPT_STORAGE_KEY, "{}");
    expect(readReceipt()).toBeNull();
  });
});
