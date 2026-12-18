"use client";

import { LoaderCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { requestQuote } from "@/lib/api/client";
import { frenchErrorMessage, PublicApiError } from "@/lib/api/errors";
import type { Quote } from "@/lib/api/types";
import { useCartStore } from "@/lib/cart-store";
import { mediaUrl } from "@/lib/catalog";
import { formatMillimes } from "@/lib/money";
import { useCartHydrated } from "@/lib/use-cart-hydrated";

const ISSUE_MESSAGES = {
  UNAVAILABLE: "Cet article n’est plus disponible. Retirez-le pour continuer.",
  OUT_OF_STOCK: "Stock insuffisant pour la quantité demandée. Réduisez la quantité ou retirez l’article.",
} as const;

type QuoteOutcome =
  | { key: string; status: "success"; quote: Quote }
  | { key: string; status: "error"; message: string };

export function CartView() {
  const hydrated = useCartHydrated();
  const lines = useCartStore((state) => state.lines);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeItem = useCartStore((state) => state.removeItem);

  const [reloadToken, setReloadToken] = useState(0);
  const [outcome, setOutcome] = useState<QuoteOutcome | null>(null);
  const [priceNoticeKey, setPriceNoticeKey] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const previousPrices = useRef(new Map<string, number>());

  const requestKey =
    hydrated && lines.length > 0
      ? JSON.stringify({ lines, reloadToken })
      : null;

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    let cancelled = false;
    const items = lines.map(({ variantId, quantity }) => ({ variantId, quantity }));

    requestQuote({ items }, controller.signal)
      .then((next) => {
        if (cancelled) return;
        const prices = new Map<string, number>();
        let changed = false;
        for (const item of next.items) {
          if (item.unitPriceMillimes === null) continue;
          const previous = previousPrices.current.get(item.variantId);
          if (previous !== undefined && previous !== item.unitPriceMillimes) changed = true;
          prices.set(item.variantId, item.unitPriceMillimes);
        }
        previousPrices.current = prices;
        setOutcome({ key: requestKey, status: "success", quote: next });
        if (changed) setPriceNoticeKey(requestKey);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        const code = reason instanceof PublicApiError ? reason.code : "NETWORK_ERROR";
        setOutcome({ key: requestKey, status: "error", message: frenchErrorMessage(code) });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [requestKey, lines]);

  const settled = requestKey !== null && outcome?.key === requestKey ? outcome : null;
  const settledQuote = settled?.status === "success" ? settled.quote : null;
  const lastQuote = outcome?.status === "success" ? outcome.quote : null;
  const loading = requestKey !== null && settled === null;
  const error = settled?.status === "error" ? settled.message : null;
  const quote = settledQuote ?? (loading ? lastQuote : null);
  const priceNotice = Boolean(settledQuote && priceNoticeKey === requestKey);

  const totalQuantity = lines.reduce((total, line) => total + line.quantity, 0);
  const hasIssues = Boolean(settledQuote && settledQuote.issues.length > 0);
  const canCheckout = Boolean(
    hydrated &&
      lines.length > 0 &&
      settledQuote &&
      settledQuote.valid &&
      settledQuote.fingerprint &&
      settledQuote.issues.length === 0 &&
      !loading &&
      !error,
  );

  if (!hydrated) {
    return (
      <div role="status" className="surface-card mt-8 flex items-center gap-3 p-6 text-muted">
        <LoaderCircle aria-hidden="true" size={20} className="text-accent motion-safe:animate-spin" />
        Chargement du panier…
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="surface-card mt-8 p-7 sm:p-10">
        <h2 className="font-display text-2xl">Votre panier est vide</h2>
        <p className="mt-3 leading-relaxed text-muted">
          Parcourez la boutique pour ajouter des accessoires à votre panier.
        </p>
        <Link href="/boutique" className="action mt-5">Découvrir la boutique</Link>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <p className="mb-4">
        <Link href="/boutique" className="nav-link text-sm">← Continuer mes achats</Link>
      </p>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="panier-lignes-titre">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="panier-lignes-titre" className="font-display text-2xl">
              Articles du panier ({totalQuantity})
            </h2>
            {loading && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted">
                <LoaderCircle aria-hidden="true" size={16} className="text-accent motion-safe:animate-spin" />
                Vérification des prix et disponibilités…
              </p>
            )}
          </div>

          {priceNotice && (
            <p role="status" className="mt-4 rounded-2xl border border-rose bg-powder/50 px-4 py-3 text-sm text-ink">
              Un ou plusieurs prix ont été mis à jour par la boutique. Le récapitulatif ci-dessous
              reflète les tarifs actuels.
            </p>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
              <h3 className="font-semibold">Vérification du panier impossible</h3>
              <p className="mt-1 text-muted">{error}</p>
              <button
                type="button"
                className="action-secondary mt-3"
                onClick={() => setReloadToken((value) => value + 1)}
              >
                Réessayer la vérification
              </button>
            </div>
          )}

          {!quote && loading && (
            <ul className="mt-4 space-y-3" aria-hidden="true">
              {lines.map((line) => (
                <li key={line.variantId} className="surface-card flex gap-4 p-4">
                  <div className="h-20 w-20 shrink-0 rounded-2xl bg-powder" />
                  <div className="grow space-y-2 py-1">
                    <div className="h-4 w-2/3 rounded-full bg-powder" />
                    <div className="h-3 w-1/2 rounded-full bg-line" />
                    <div className="h-3 w-1/3 rounded-full bg-line" />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {quote && (
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-cream">
              {quote.items.map((item) => {
                const line = lines.find((candidate) => candidate.variantId === item.variantId);
                const quantity = line?.quantity ?? item.quantity;
                const displayName = item.productName ?? "Article indisponible";
                const unavailable = item.issue === "UNAVAILABLE";
                const unitPrice =
                  item.unitPriceMillimes !== null
                    ? `${formatMillimes(item.unitPriceMillimes)} l’unité`
                    : "Prix indisponible";

                return (
                  <li key={item.variantId} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-5">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-powder">
                      {item.image ? (
                        <Image
                          src={mediaUrl(item.image.id)}
                          alt={item.image.altText}
                          fill
                          unoptimized
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex h-full w-full items-center justify-center font-display text-xl text-accent/70"
                        >
                          D
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 grow">
                      {item.productSlug && item.productName ? (
                        <Link
                          href={`/produits/${item.productSlug}`}
                          className="font-display text-xl leading-snug underline-offset-4 hover:underline"
                        >
                          {item.productName}
                        </Link>
                      ) : (
                        <p className="font-display text-xl leading-snug">{displayName}</p>
                      )}
                      <p className="mt-1 text-sm text-muted">
                        {item.variantLabel ?? "Référence retirée du catalogue"}
                      </p>
                      <p className="mt-2 text-sm text-muted">
                        {item.unitPriceMillimes !== null ? unitPrice : "Prix indisponible"}
                      </p>

                      {item.issue && (
                        <p
                          className="mt-2 rounded-xl border border-danger/30 bg-paper px-3 py-2 text-sm font-medium text-danger"
                          role="alert"
                        >
                          {ISSUE_MESSAGES[item.issue]}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        {!unavailable && (
                          <QuantityStepper
                            value={quantity}
                            onChange={(nextQuantity) => {
                              setQuantity(item.variantId, nextQuantity);
                              setAnnouncement(`Quantité mise à jour pour ${displayName}.`);
                            }}
                            inputId={`cart-qty-${item.variantId}`}
                            itemLabel={displayName}
                          />
                        )}
                        <button
                          type="button"
                          className="action-quiet"
                          aria-label={`Retirer ${displayName} du panier`}
                          onClick={() => {
                            removeItem(item.variantId);
                            setAnnouncement(`${displayName} retiré du panier.`);
                          }}
                        >
                          Retirer
                        </button>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-baseline justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                      <span className="text-sm text-muted sm:sr-only">Total de la ligne</span>
                      <p className="text-base font-semibold text-ink">
                        {unavailable ? "—" : formatMillimes(item.lineTotalMillimes)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-labelledby="recap-titre" className="lg:sticky lg:top-6 lg:self-start">
          <div className="surface-card p-5 sm:p-6">
            <h2 id="recap-titre" className="font-display text-2xl">Récapitulatif</h2>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Sous-total</dt>
                <dd className="font-semibold text-ink">
                  {quote ? formatMillimes(quote.subtotalMillimes) : "…"}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Livraison</dt>
                <dd className="text-right text-muted">Choisie à l’étape suivante</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
                <dt className="text-muted">Total</dt>
                <dd className="text-right text-muted">Confirmé avant la commande</dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              Les prix et disponibilités sont vérifiés par la boutique. Aucun stock n’est réservé
              tant que la commande de démonstration n’est pas confirmée.
            </p>

            {hasIssues && settledQuote && (
              <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
                <h3 className="font-semibold">Votre panier nécessite une modification</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                  {settledQuote.issues.map((issue) => (
                    <li key={`${issue.variantId}-${issue.code}`}>
                      {ISSUE_MESSAGES[issue.code]}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5">
              {canCheckout ? (
                <Link href="/commande" className="action w-full">
                  Passer à la commande (démonstration)
                </Link>
              ) : (
                <button type="button" className="action w-full" disabled>
                  Passer à la commande (démonstration)
                </button>
              )}
              <p className="mt-3 text-xs leading-relaxed text-muted">
                {loading
                  ? "Vérification du panier en cours…"
                  : error
                    ? "Impossible de vérifier le panier pour le moment."
                    : hasIssues
                      ? "Résolvez les avertissements pour pouvoir continuer."
                      : "Simulation uniquement : aucun paiement réel ne sera demandé."}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
