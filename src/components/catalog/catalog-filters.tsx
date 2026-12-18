"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CATALOG_SORTS,
  catalogHref,
  parseCatalogFilters,
  type CatalogFilters,
  type CatalogSort,
} from "@/lib/catalog-query";
import { formatDinarsInput, parseDinarsToMillimes } from "@/lib/money";

type Draft = {
  q: string;
  category: string;
  minPrice: string;
  maxPrice: string;
  available: "" | "true" | "false";
  sort: CatalogSort;
};

type FilterState = {
  key: string;
  values: Partial<Draft>;
  priceError: string | null;
};

function toDraft(filters: CatalogFilters): Draft {
  return {
    q: filters.q ?? "",
    category: filters.category ?? "",
    minPrice: filters.minPrice !== undefined ? formatDinarsInput(filters.minPrice) : "",
    maxPrice: filters.maxPrice !== undefined ? formatDinarsInput(filters.maxPrice) : "",
    available:
      filters.available === undefined ? "" : filters.available ? "true" : "false",
    sort: filters.sort ?? "newest",
  };
}

const EMPTY_EDITS: Pick<FilterState, "values" | "priceError"> = {
  values: {},
  priceError: null,
};

export function CatalogFilters({
  categories,
}: {
  categories: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramsKey = searchParams.toString();

  const parsed = useMemo(
    () => parseCatalogFilters(Object.fromEntries(new URLSearchParams(paramsKey).entries())),
    [paramsKey],
  );

  // Les saisies en cours sont rattachées à la clé d’URL courante. Dès que l’URL change
  // (navigation, retour ou avance), l’état est réinitialisé pour refléter uniquement l’URL,
  // sans effet de bord et sans ressusciter d’anciennes saisies lors d’un retour arrière.
  const [view, setView] = useState<FilterState>(() => ({ key: paramsKey, ...EMPTY_EDITS }));
  if (view.key !== paramsKey) {
    setView({ key: paramsKey, ...EMPTY_EDITS });
  }
  const activeEdits = view.key === paramsKey ? view : EMPTY_EDITS;
  const draft: Draft = { ...toDraft(parsed.filters), ...activeEdits.values };
  const priceError = activeEdits.priceError;

  function commit(next: Draft) {
    const min = parseDinarsToMillimes(next.minPrice);
    const max = parseDinarsToMillimes(next.maxPrice);
    if (!min.ok || !max.ok) {
      setView({
        key: paramsKey,
        values: next,
        priceError: "Saisissez un montant valide en dinars (3 décimales maximum).",
      });
      return;
    }
    if (min.value !== undefined && max.value !== undefined && min.value > max.value) {
      setView({
        key: paramsKey,
        values: next,
        priceError: "Le prix minimum doit être inférieur ou égal au prix maximum.",
      });
      return;
    }
    const trimmedQuery = next.q.trim();
    const filters: CatalogFilters = {
      page: 1,
      ...(trimmedQuery ? { q: trimmedQuery } : {}),
      ...(next.category ? { category: next.category } : {}),
      ...(min.value !== undefined ? { minPrice: min.value } : {}),
      ...(max.value !== undefined ? { maxPrice: max.value } : {}),
      ...(next.available === "" ? {} : { available: next.available === "true" }),
      ...(next.sort !== "newest" ? { sort: next.sort } : {}),
    };
    const target = catalogHref(filters);
    const current = paramsKey ? `${pathname}?${paramsKey}` : pathname;
    if (target !== current) {
      setView({ key: paramsKey, values: next, priceError: null });
      router.push(target, { scroll: false });
    } else {
      setView({ key: paramsKey, ...EMPTY_EDITS });
    }
  }

  function edit(patch: Partial<Draft>) {
    setView({ key: paramsKey, values: { ...draft, ...patch }, priceError: null });
  }

  return (
    <form
      role="search"
      aria-label="Filtrer les produits"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        commit(draft);
      }}
      className="surface-card p-4 sm:p-6"
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="catalog-q" className="field-label">Recherche</label>
          <input
            id="catalog-q"
            name="q"
            type="search"
            value={draft.q}
            maxLength={100}
            onChange={(event) => edit({ q: event.target.value })}
            placeholder="Coque, carnet, tasse…"
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="catalog-category" className="field-label">Collection</label>
          <select
            id="catalog-category"
            name="category"
            value={draft.category}
            onChange={(event) => {
              const next = { ...draft, category: event.target.value };
              commit(next);
            }}
            className="field-input"
          >
            <option value="">Toutes les collections</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="catalog-min-price" className="field-label">Prix min. (DT)</label>
          <input
            id="catalog-min-price"
            name="minPrice"
            type="text"
            inputMode="decimal"
            value={draft.minPrice}
            placeholder="0"
            aria-invalid={priceError ? "true" : undefined}
            aria-describedby={priceError ? "catalog-price-error" : undefined}
            onChange={(event) => edit({ minPrice: event.target.value })}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="catalog-max-price" className="field-label">Prix max. (DT)</label>
          <input
            id="catalog-max-price"
            name="maxPrice"
            type="text"
            inputMode="decimal"
            value={draft.maxPrice}
            placeholder="Sans limite"
            aria-invalid={priceError ? "true" : undefined}
            aria-describedby={priceError ? "catalog-price-error" : undefined}
            onChange={(event) => edit({ maxPrice: event.target.value })}
            className="field-input"
          />
        </div>
        <div>
          <label htmlFor="catalog-available" className="field-label">Disponibilité</label>
          <select
            id="catalog-available"
            name="available"
            value={draft.available}
            onChange={(event) => {
              const next = { ...draft, available: event.target.value as Draft["available"] };
              commit(next);
            }}
            className="field-input"
          >
            <option value="">Tous les produits</option>
            <option value="true">En stock</option>
            <option value="false">En rupture</option>
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:w-60">
          <label htmlFor="catalog-sort" className="field-label">Trier par</label>
          <select
            id="catalog-sort"
            name="sort"
            value={draft.sort}
            onChange={(event) => {
              const next = { ...draft, sort: event.target.value as CatalogSort };
              commit(next);
            }}
            className="field-input"
          >
            {CATALOG_SORTS.map((sort) => (
              <option key={sort.value} value={sort.value}>
                {sort.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="action">Appliquer les filtres</button>
          <Link href="/boutique" className="action-secondary">Réinitialiser</Link>
        </div>
      </div>

      {priceError && (
        <p id="catalog-price-error" role="alert" className="field-error">
          {priceError}
        </p>
      )}
      {!priceError && parsed.invalidPriceRange && (
        <p role="status" className="mt-3 text-sm text-muted">
          La plage de prix de ce lien était invalide et n’a pas été appliquée.
        </p>
      )}
    </form>
  );
}
