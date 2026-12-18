import type { Receipt } from "./api/types";

export const RECEIPT_STORAGE_KEY = "diversa:demo-receipt:v1";

/** Construit une copie stricte du reçu : uniquement des champs non personnels. */
export function sanitizeReceipt(receipt: Receipt): Receipt {
  return {
    orderNumber: String(receipt.orderNumber),
    isTest: receipt.isTest === true,
    status: String(receipt.status),
    currency: "TND",
    subtotalMillimes: Number(receipt.subtotalMillimes),
    shippingMillimes: Number(receipt.shippingMillimes),
    totalMillimes: Number(receipt.totalMillimes),
    quoteFingerprint: String(receipt.quoteFingerprint),
    createdAt: String(receipt.createdAt),
    deliveryOption: {
      name: String(receipt.deliveryOption.name),
      feeMillimes: Number(receipt.deliveryOption.feeMillimes),
    },
    items: receipt.items.map((item) => ({
      productName: String(item.productName),
      variantLabel: String(item.variantLabel),
      quantity: Number(item.quantity),
      unitPriceMillimes: Number(item.unitPriceMillimes),
      lineTotalMillimes: Number(item.lineTotalMillimes),
    })),
  };
}

export function saveReceipt(receipt: Receipt): boolean {
  try {
    sessionStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(sanitizeReceipt(receipt)));
    return true;
  } catch {
    return false;
  }
}

export function parseReceipt(raw: string | null): Receipt | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Receipt> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (
      typeof parsed.orderNumber !== "string" ||
      typeof parsed.totalMillimes !== "number" ||
      !Number.isFinite(parsed.totalMillimes) ||
      typeof parsed.subtotalMillimes !== "number" ||
      typeof parsed.shippingMillimes !== "number" ||
      !Array.isArray(parsed.items) ||
      !parsed.deliveryOption ||
      typeof parsed.deliveryOption !== "object"
    ) {
      return null;
    }
    return sanitizeReceipt(parsed as Receipt);
  } catch {
    return null;
  }
}

export function readReceipt(): Receipt | null {
  try {
    return parseReceipt(sessionStorage.getItem(RECEIPT_STORAGE_KEY));
  } catch {
    return null;
  }
}
