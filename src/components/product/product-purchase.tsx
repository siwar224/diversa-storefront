"use client";

import Link from "next/link";
import { useState } from "react";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useCartStore } from "@/lib/cart-store";
import { capitalizeFr, variantLabel } from "@/lib/catalog";
import { formatMillimes } from "@/lib/money";
import type { Product, ProductVariant } from "@/lib/api/types";

function initialSelection(variants: ProductVariant[]): Record<string, string> {
  const preferred = variants.find((variant) => variant.available) ?? variants[0];
  return preferred ? { ...preferred.attributes } : {};
}

export function ProductPurchase({ product }: { product: Pick<Product, "id" | "name" | "variants"> }) {
  const { variants } = product;
  const optionKeys = [...new Set(variants.flatMap((variant) => Object.keys(variant.attributes)))].sort();
  const optionValues = new Map<string, string[]>();
  for (const key of optionKeys) {
    const values: string[] = [];
    for (const variant of variants) {
      const value = variant.attributes[key];
      if (value !== undefined && !values.includes(value)) values.push(value);
    }
    optionValues.set(key, values);
  }

  const [selected, setSelected] = useState<Record<string, string>>(() => initialSelection(variants));
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const addItem = useCartStore((state) => state.addItem);

  const matchingVariant = variants.find((variant) =>
    optionKeys.every((key) => variant.attributes[key] === selected[key]),
  );
  const selectionLabel = matchingVariant ? variantLabel(matchingVariant.attributes) : "Combinaison indisponible";

  function chooseOption(key: string, value: string) {
    setSelected((current) => ({ ...current, [key]: value }));
    setFeedback(null);
    setAdded(false);
  }

  function handleAdd() {
    if (!matchingVariant || !matchingVariant.available) return;
    const ok = addItem(matchingVariant.id, quantity);
    if (ok) {
      setAdded(true);
      setFeedback(
        `Ajouté au panier : ${quantity} × ${product.name} (${variantLabel(matchingVariant.attributes)}).`,
      );
    } else {
      setAdded(false);
      setFeedback("Le panier est complet ou la quantité demandée est invalide.");
    }
  }

  return (
    <div className="mt-6">
      {optionKeys.length > 0 && (
        <div className="space-y-4">
          {optionKeys.map((key) => (
            <fieldset key={key}>
              <legend className="field-label">{capitalizeFr(key)}</legend>
              <div className="flex flex-wrap gap-2">
                {(optionValues.get(key) ?? []).map((value) => {
                  const active = selected[key] === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => chooseOption(key, value)}
                      className={
                        active
                          ? "min-h-11 rounded-full border border-accent bg-accent px-4 py-2 text-sm font-semibold text-white"
                          : "min-h-11 rounded-full border border-line bg-paper px-4 py-2 text-sm font-medium text-ink hover:border-accent"
                      }
                    >
                      {capitalizeFr(value)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      <div className="mt-5 rounded-2xl bg-cream p-4" aria-live="polite" aria-atomic="true">
        <p className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">Votre sélection</p>
        <p className="mt-1 text-sm font-medium text-ink" data-testid="selection-label">
          {selectionLabel}
        </p>
        {matchingVariant ? (
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-2xl font-semibold text-ink" data-testid="variant-price">
              {formatMillimes(matchingVariant.priceMillimes)}
            </p>
            <p
              className={
                matchingVariant.available
                  ? "pill bg-powder text-accent"
                  : "pill bg-line text-ink"
              }
              data-testid="variant-availability"
            >
              {matchingVariant.available ? "En stock" : "Rupture de stock"}
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm font-medium text-danger" role="status">
            Cette combinaison de variantes n’existe pas.
          </p>
        )}
      </div>

      {matchingVariant?.available ? (
        <div className="mt-5 space-y-4">
          <div>
            <p className="field-label" id={`qty-label-${product.id}`}>Quantité</p>
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              inputId={`qty-${product.id}`}
              itemLabel={product.name}
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button type="button" className="action w-full sm:w-auto" onClick={handleAdd}>
              Ajouter au panier
            </button>
            <p className="text-sm text-muted">Prix et disponibilité vérifiés au panier.</p>
          </div>
        </div>
      ) : matchingVariant ? (
        <p className="mt-5 rounded-2xl border border-line bg-paper p-4 text-sm font-medium text-ink" role="status">
          Article en rupture de stock : aucune variante disponible ne peut être ajoutée au panier.
        </p>
      ) : (
        <p className="mt-5 rounded-2xl border border-line bg-paper p-4 text-sm font-medium text-ink" role="status">
          Choisissez une autre combinaison pour pouvoir ajouter l’article au panier.
        </p>
      )}

      <div aria-live="polite" className="mt-4">
        {feedback && (
          <div role="status" className="rounded-2xl border border-line bg-cream p-4 text-sm text-ink">
            <p>{feedback}</p>
            {added && (
              <Link href="/panier" className="action-secondary mt-3">
                Voir le panier
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
