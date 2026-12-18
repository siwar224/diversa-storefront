"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { formatMillimes } from "@/lib/money";
import { parseReceipt, RECEIPT_STORAGE_KEY } from "@/lib/receipt";

const PENDING = "__pending__";

function subscribe() {
  return () => {};
}

function getSnapshot(): string | null {
  try {
    return sessionStorage.getItem(RECEIPT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string {
  return PENDING;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date non disponible";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(date);
}

export function ConfirmationView() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const receipt = useMemo(() => parseReceipt(raw), [raw]);

  if (raw === PENDING) {
    return (
      <div role="status" className="surface-card flex items-center gap-3 p-6 text-muted">
        <LoaderCircle aria-hidden="true" size={20} className="text-accent motion-safe:animate-spin" />
        Chargement de la confirmation…
      </div>
    );
  }

  if (!receipt) {
    return (
      <div className="surface-card p-7 sm:p-10">
        <p className="eyebrow">Confirmation</p>
        <h1 className="section-title mt-2">Aucune commande récente</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Aucune commande de démonstration confirmée n’est disponible dans cet onglet. Si vous
          venez de valider une commande, vérifiez que vous utilisez le même onglet du navigateur.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/boutique" className="action">Découvrir la boutique</Link>
          <Link href="/" className="action-secondary">Retour à l’accueil</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="surface-card p-7 sm:p-10">
        <p className="eyebrow">Simulation terminée</p>
        <h1 className="section-title mt-2">Votre commande de démonstration est enregistrée.</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Aucun paiement réel n’a été effectué et aucune commande réelle ne sera expédiée. Les
          coordonnées fictives transmises pour la simulation ne sont pas affichées ni conservées
          dans cette page.
        </p>

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Référence de démonstration</dt>
            <dd className="mt-1 font-semibold text-ink" data-testid="order-number">
              {receipt.orderNumber}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Statut (simulation)</dt>
            <dd className="mt-1 font-semibold text-ink">En attente de traitement simulé</dd>
          </div>
          <div>
            <dt className="text-muted">Date</dt>
            <dd className="mt-1 font-semibold text-ink">{formatDate(receipt.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-muted">Total</dt>
            <dd className="mt-1 font-semibold text-ink" data-testid="order-total">
              {formatMillimes(receipt.totalMillimes)}
            </dd>
          </div>
        </dl>
      </div>

      <div className="surface-card mt-6 p-7 sm:p-8">
        <h2 className="font-display text-2xl">Détail de la commande</h2>
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-paper">
          {receipt.items.map((item, index) => (
            <li key={`${item.productName}-${item.variantLabel}-${index}`} className="flex items-start justify-between gap-4 p-4">
              <div className="min-w-0">
                <p className="font-medium text-ink">{item.productName}</p>
                <p className="text-sm text-muted">{item.variantLabel}</p>
                <p className="mt-1 text-sm text-muted">
                  {item.quantity} × {formatMillimes(item.unitPriceMillimes)}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold text-ink">
                {formatMillimes(item.lineTotalMillimes)}
              </p>
            </li>
          ))}
        </ul>

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Sous-total</dt>
            <dd className="font-medium text-ink">{formatMillimes(receipt.subtotalMillimes)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Livraison · {receipt.deliveryOption.name}</dt>
            <dd className="font-medium text-ink">{formatMillimes(receipt.shippingMillimes)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-line pt-2">
            <dt className="font-semibold text-ink">Total</dt>
            <dd className="font-semibold text-ink">{formatMillimes(receipt.totalMillimes)}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/boutique" className="action">Continuer la découverte</Link>
        <Link href="/" className="action-secondary">Retour à l’accueil</Link>
      </div>
    </div>
  );
}
