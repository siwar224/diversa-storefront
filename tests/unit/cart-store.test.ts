import { beforeEach, describe, expect, it } from "vitest";
import {
  CART_STORAGE_KEY,
  CART_STORE_VERSION,
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  migrateCart,
  sanitizeLines,
  useCartStore,
} from "@/lib/cart-store";

const VARIANT_A = "20000000-0000-4000-8000-000000000101";
const VARIANT_B = "20000000-0000-4000-8000-000000000301";
const VARIANT_C = "20000000-0000-4000-8000-000000000201";

function makeVariantId(index: number): string {
  return `20000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

describe("sanitizeLines", () => {
  it("fusionne les doublons et plafonne à 99 par variante", () => {
    expect(
      sanitizeLines([
        { variantId: VARIANT_A, quantity: 60 },
        { variantId: VARIANT_A, quantity: 50 },
        { variantId: VARIANT_B, quantity: 2 },
      ]),
    ).toEqual([
      { variantId: VARIANT_A, quantity: 99 },
      { variantId: VARIANT_B, quantity: 2 },
    ]);
  });

  it("supprime les entrées invalides et les données superflues", () => {
    expect(
      sanitizeLines([
        null,
        "texte",
        { variantId: "pas-un-uuid", quantity: 2 },
        { variantId: VARIANT_A, quantity: 0 },
        { variantId: VARIANT_A, quantity: 1.5 },
        { variantId: VARIANT_A, quantity: "2" },
        { variantId: VARIANT_A, quantity: 1, priceMillimes: 123, name: "Nom secret" },
      ]),
    ).toEqual([{ variantId: VARIANT_A, quantity: 1 }]);
    expect(sanitizeLines("invalide")).toEqual([]);
  });

  it("limite le nombre de lignes du panier", () => {
    const many = Array.from({ length: MAX_CART_LINES + 5 }, (_, index) => ({
      variantId: makeVariantId(index + 1),
      quantity: 1,
    }));
    const result = sanitizeLines(many);
    expect(result).toHaveLength(MAX_CART_LINES);
    expect(new Set(result.map((line) => line.variantId)).size).toBe(MAX_CART_LINES);
  });
});

describe("migrateCart", () => {
  it("migre une version 0 qui utilisait items", () => {
    expect(
      migrateCart({ items: [{ variantId: VARIANT_A, quantity: 2, name: "Ancien" }] }, 0),
    ).toEqual({ lines: [{ variantId: VARIANT_A, quantity: 2 }] });
  });

  it("nettoie une version 1 et tolère les données corrompues", () => {
    expect(
      migrateCart(
        { lines: [{ variantId: VARIANT_B, quantity: 120, extra: "x" }] },
        CART_STORE_VERSION,
      ),
    ).toEqual({ lines: [{ variantId: VARIANT_B, quantity: 99 }] });
    expect(migrateCart(null, 1)).toEqual({ lines: [] });
    expect(migrateCart("corrompu", 0)).toEqual({ lines: [] });
  });
});

describe("useCartStore", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useCartStore.setState({ lines: [] });
    localStorage.clear();
  });

  it("ajoute, fusionne et plafonne les quantités", () => {
    const { addItem } = useCartStore.getState();
    expect(addItem(VARIANT_A, 2)).toBe(true);
    expect(addItem(VARIANT_A, 3)).toBe(true);
    expect(addItem(VARIANT_B, 1)).toBe(true);
    expect(useCartStore.getState().lines).toEqual([
      { variantId: VARIANT_A, quantity: 5 },
      { variantId: VARIANT_B, quantity: 1 },
    ]);

    addItem(VARIANT_A, 200);
    expect(useCartStore.getState().lines[0]?.quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("refuse les ajouts invalides", () => {
    const { addItem } = useCartStore.getState();
    expect(addItem("invalide", 1)).toBe(false);
    expect(addItem(VARIANT_A, 0)).toBe(false);
    expect(addItem(VARIANT_A, 1.5)).toBe(false);
    expect(useCartStore.getState().lines).toEqual([]);
  });

  it("refuse une nouvelle ligne au-delà de la limite", () => {
    const lines = Array.from({ length: MAX_CART_LINES }, (_, index) => ({
      variantId: makeVariantId(index + 1),
      quantity: 1,
    }));
    useCartStore.setState({ lines });
    expect(useCartStore.getState().addItem(makeVariantId(999), 1)).toBe(false);
    expect(useCartStore.getState().lines).toHaveLength(MAX_CART_LINES);
  });

  it("modifie, retire et vide le panier", () => {
    useCartStore.setState({
      lines: [
        { variantId: VARIANT_A, quantity: 2 },
        { variantId: VARIANT_B, quantity: 1 },
      ],
    });
    useCartStore.getState().setQuantity(VARIANT_A, 0);
    expect(useCartStore.getState().lines[0]?.quantity).toBe(1);
    useCartStore.getState().setQuantity(VARIANT_A, 500);
    expect(useCartStore.getState().lines[0]?.quantity).toBe(99);
    useCartStore.getState().setQuantity(VARIANT_A, 4.2);
    expect(useCartStore.getState().lines[0]?.quantity).toBe(99);
    useCartStore.getState().removeItem(VARIANT_B);
    expect(useCartStore.getState().lines).toEqual([{ variantId: VARIANT_A, quantity: 99 }]);
    useCartStore.getState().clearCart();
    expect(useCartStore.getState().lines).toEqual([]);
  });

  it("ne persiste que les identifiants de variante et quantités", () => {
    useCartStore.getState().addItem(VARIANT_A, 2);
    useCartStore.getState().addItem(VARIANT_C, 1);
    const stored = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? "null");
    expect(stored).toEqual({
      state: {
        lines: [
          { variantId: VARIANT_A, quantity: 2 },
          { variantId: VARIANT_C, quantity: 1 },
        ],
      },
      version: CART_STORE_VERSION,
    });
    const raw = localStorage.getItem(CART_STORAGE_KEY) ?? "";
    expect(raw).not.toMatch(/price|name|contact|email|token/i);
  });
});
