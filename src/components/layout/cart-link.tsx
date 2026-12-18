"use client";

import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useCartStore } from "@/lib/cart-store";
import { useCartHydrated } from "@/lib/use-cart-hydrated";

export function CartLink() {
  const hydrated = useCartHydrated();
  const count = useCartStore((state) =>
    state.lines.reduce((total, line) => total + line.quantity, 0),
  );
  const showCount = hydrated && count > 0;

  return (
    <Link href="/panier" className="nav-link gap-1.5">
      <ShoppingBag aria-hidden="true" size={18} />
      <span>Panier </span>
      {showCount && (
        <span
          data-testid="cart-count"
          className="inline-flex min-w-6 items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-xs leading-none font-semibold text-white"
        >
          {count}
        </span>
      )}
      {showCount && <span className="sr-only">{count === 1 ? "article" : "articles"}</span>}
    </Link>
  );
}
