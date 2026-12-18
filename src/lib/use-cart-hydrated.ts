"use client";

import { useEffect, useState } from "react";
import { useCartStore } from "./cart-store";

let hydrationPromise: Promise<void> | null = null;

function ensureHydrated(): Promise<void> {
  if (useCartStore.persist.hasHydrated()) return Promise.resolve();
  if (!hydrationPromise) {
    hydrationPromise = Promise.resolve(useCartStore.persist.rehydrate())
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => {
        hydrationPromise = null;
      });
  }
  return hydrationPromise;
}

/**
 * Indique que le panier persistant a fini d’être relu depuis le navigateur.
 * Le rendu serveur et le premier rendu client affichent toujours l’état vide.
 */
export function useCartHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    const mark = () => {
      if (active) setHydrated(true);
    };
    const unsubscribe = useCartStore.persist.onFinishHydration(mark);
    if (useCartStore.persist.hasHydrated()) mark();
    else void ensureHydrated().then(mark, mark);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return hydrated;
}
