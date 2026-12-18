import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { UUID_PATTERN } from "./api/public-paths";
import type { CartLine } from "./api/types";

export const CART_STORAGE_KEY = "diversa-cart";
export const CART_STORE_VERSION = 1;
export const MAX_LINE_QUANTITY = 99;
export const MAX_CART_LINES = 50;

/** Nettoie et fusionne des lignes : identifiants valides, quantités entières 1..99, aucune donnée superflue. */
export function sanitizeLines(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, number>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as { variantId?: unknown; quantity?: unknown };
    if (typeof record.variantId !== "string" || !UUID_PATTERN.test(record.variantId)) continue;
    if (typeof record.quantity !== "number" || !Number.isInteger(record.quantity) || record.quantity < 1) {
      continue;
    }
    if (!merged.has(record.variantId) && merged.size >= MAX_CART_LINES) continue;
    const previous = merged.get(record.variantId) ?? 0;
    merged.set(record.variantId, Math.min(MAX_LINE_QUANTITY, previous + record.quantity));
  }
  return [...merged.entries()].map(([variantId, quantity]) => ({ variantId, quantity }));
}

/** Migration versionnée : seules les paires variantId/quantity sont conservées. */
export function migrateCart(persisted: unknown, version: number): { lines: CartLine[] } {
  const source =
    persisted && typeof persisted === "object"
      ? (persisted as { lines?: unknown; items?: unknown })
      : undefined;
  if (version === CART_STORE_VERSION) {
    return { lines: sanitizeLines(source?.lines) };
  }
  // Versions antérieures (0) : accepte lines ou items, ignore toute donnée de produit ou de contact.
  return { lines: sanitizeLines(source?.lines ?? source?.items) };
}

type CartState = {
  lines: CartLine[];
  addItem: (variantId: string, quantity?: number) => boolean;
  setQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  clearCart: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      addItem: (variantId, quantity = 1) => {
        if (!UUID_PATTERN.test(variantId) || !Number.isInteger(quantity) || quantity < 1) {
          return false;
        }
        const current = get().lines;
        const existing = current.find((line) => line.variantId === variantId);
        if (existing) {
          const nextQuantity = Math.min(MAX_LINE_QUANTITY, existing.quantity + quantity);
          set({
            lines: current.map((line) =>
              line.variantId === variantId ? { variantId, quantity: nextQuantity } : line,
            ),
          });
          return true;
        }
        if (current.length >= MAX_CART_LINES) return false;
        set({
          lines: [
            ...current,
            { variantId, quantity: Math.min(MAX_LINE_QUANTITY, quantity) },
          ],
        });
        return true;
      },
      setQuantity: (variantId, quantity) => {
        if (!Number.isInteger(quantity)) return;
        const clamped = Math.min(MAX_LINE_QUANTITY, Math.max(1, quantity));
        set({
          lines: get().lines.map((line) =>
            line.variantId === variantId ? { variantId, quantity: clamped } : line,
          ),
        });
      },
      removeItem: (variantId) => {
        set({ lines: get().lines.filter((line) => line.variantId !== variantId) });
      },
      clearCart: () => {
        set({ lines: [] });
      },
    }),
    {
      name: CART_STORAGE_KEY,
      version: CART_STORE_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        lines: state.lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
      }),
      migrate: (persisted, version) => migrateCart(persisted, version),
      merge: (persisted, current) => ({
        ...current,
        lines: sanitizeLines((persisted as { lines?: unknown } | undefined)?.lines),
      }),
    },
  ),
);
