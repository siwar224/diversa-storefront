import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid } from "@/components/product/product-card";
import { ErrorPanel } from "@/components/ui/error-panel";
import {
  buildCatalogApiQuery,
  catalogHref,
  hasActiveCatalogFilters,
  parseCatalogFilters,
  type RawSearchParams,
} from "@/lib/catalog-query";
import { getPublicCategories, getPublicProducts } from "@/lib/api/server";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Boutique",
  description: "Parcourez tous les accessoires et petits plaisirs du quotidien proposés par DIVERSA.",
  alternates: { canonical: "/boutique" },
};

export default async function BoutiquePage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  const { filters } = parseCatalogFilters(raw);

  const [categoriesResult, productsResult] = await Promise.all([
    getPublicCategories(),
    getPublicProducts(buildCatalogApiQuery(filters)),
  ]);

  if (!productsResult.ok || !categoriesResult.ok) {
    return (
      <div className="page-width py-10 sm:py-14">
        <p className="eyebrow">La boutique</p>
        <h1 className="section-title mt-2">Tous les petits plaisirs</h1>
        <div className="mt-8">
          <ErrorPanel
            title="Impossible de charger la boutique"
            message="Le catalogue est momentanément indisponible ou les critères demandés sont invalides. Réessayez dans un instant."
          />
        </div>
      </div>
    );
  }

  const products = productsResult.data;
  const categories = categoriesResult.data;
  const hasFilters = hasActiveCatalogFilters(filters);

  return (
    <div className="page-width py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">La boutique</p>
        <h1 className="section-title mt-2">Tous les petits plaisirs</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Accessoires, papeterie et objets doux pour le quotidien. Filtrez, triez et explorez la
          sélection DIVERSA.
        </p>
      </div>

      <div className="mt-8">
        <Suspense
          fallback={
            <div className="surface-card h-48" aria-hidden="true" />
          }
        >
          <CatalogFilters
            categories={categories.map(({ slug, name }) => ({ slug, name }))}
          />
        </Suspense>
      </div>

      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-ink" role="status" aria-live="polite">
          {products.meta.total === 0
            ? "Aucun produit"
            : `${products.meta.total} produit${products.meta.total > 1 ? "s" : ""}`}
        </p>
        {hasFilters && (
          <Link href="/boutique" className="nav-link text-sm">
            Effacer tous les filtres
          </Link>
        )}
      </div>
      {products.data.length > 0 && <h2 className="sr-only">Produits de la boutique</h2>}

      {products.data.length === 0 ? (
        <div className="surface-card mt-6 p-7 sm:p-10">
          <h2 className="font-display text-2xl">Aucun produit trouvé</h2>
          <p className="mt-3 leading-relaxed text-muted">
            {hasFilters
              ? "Aucun article ne correspond à ces critères. Essayez d’élargir votre recherche ou réinitialisez les filtres."
              : "La boutique se prépare : les premiers articles seront bientôt disponibles."}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {hasFilters && (
              <Link href="/boutique" className="action">Réinitialiser les filtres</Link>
            )}
            <Link href="/collections" className="action-secondary">
              Parcourir les collections
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <ProductGrid products={products.data} />
          </div>
          <Pagination
            page={products.meta.page}
            limit={products.meta.limit}
            total={products.meta.total}
            hrefForPage={(page) => catalogHref({ ...filters, page })}
          />
        </>
      )}
    </div>
  );
}
