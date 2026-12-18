import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid } from "@/components/product/product-card";
import { ErrorPanel } from "@/components/ui/error-panel";
import {
  buildCatalogApiQuery,
  CATALOG_PAGE_SIZE,
  isValidSlug,
  parseCatalogFilters,
  type RawSearchParams,
} from "@/lib/catalog-query";
import { getPublicCategories, getPublicProducts } from "@/lib/api/server";

type CollectionParams = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: CollectionParams): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return { title: "Collection introuvable" };
  const result = await getPublicCategories();
  const category = result.ok ? result.data.find((item) => item.slug === slug) : undefined;
  if (!category) return { title: "Collection introuvable" };
  return {
    title: category.name,
    description: category.description ?? `Découvrez la collection ${category.name} de DIVERSA.`,
    alternates: { canonical: `/collections/${category.slug}` },
  };
}

export default async function CollectionPage({
  params,
  searchParams,
}: CollectionParams & { searchParams: Promise<RawSearchParams> }) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const raw = await searchParams;
  const page = parseCatalogFilters({ page: raw.page }).filters.page;

  const [categoriesResult, productsResult] = await Promise.all([
    getPublicCategories(),
    getPublicProducts(buildCatalogApiQuery({ category: slug, page })),
  ]);

  if (!categoriesResult.ok) {
    return (
      <div className="page-width py-10 sm:py-14">
        <ErrorPanel
          title="Collection momentanément indisponible"
          message="Impossible de charger cette collection pour le moment. Réessayez dans un instant."
        />
      </div>
    );
  }

  const category = categoriesResult.data.find((item) => item.slug === slug);
  if (!category) notFound();

  if (!productsResult.ok) {
    return (
      <div className="page-width py-10 sm:py-14">
        <ErrorPanel
          title="Produits momentanément indisponibles"
          message="Impossible de charger les produits de cette collection pour le moment."
        />
      </div>
    );
  }

  const products = productsResult.data;

  return (
    <div className="page-width py-10 sm:py-14">
      <nav aria-label="Fil d’Ariane" className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li><Link href="/" className="underline-offset-4 hover:underline">Accueil</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/collections" className="underline-offset-4 hover:underline">Collections</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">{category.name}</li>
        </ol>
      </nav>

      <div className="mt-5 max-w-2xl">
        <p className="eyebrow">Collection</p>
        <h1 className="section-title mt-2">{category.name}</h1>
        {category.description && (
          <p className="mt-4 leading-relaxed text-muted">{category.description}</p>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm font-medium text-ink">
          {products.meta.total === 0
            ? "Aucun produit"
            : `${products.meta.total} produit${products.meta.total > 1 ? "s" : ""} dans cette collection`}
        </p>
        <Link href={`/boutique?category=${category.slug}`} className="nav-link text-sm">
          Filtrer cette collection dans la boutique
        </Link>
      </div>

      {products.data.length === 0 ? (
        <div className="surface-card mt-6 p-7 sm:p-10">
          <h2 className="font-display text-2xl">Aucun produit dans cette collection</h2>
          <p className="mt-3 leading-relaxed text-muted">
            Cette collection se prépare. Découvrez les autres univers de la boutique en attendant.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/boutique" className="action">Voir la boutique</Link>
            <Link href="/collections" className="action-secondary">Toutes les collections</Link>
          </div>
        </div>
      ) : (
        <>
          <h2 className="sr-only">Produits de la collection {category.name}</h2>
          <div className="mt-6">
            <ProductGrid products={products.data} />
          </div>
          <Pagination
            page={products.meta.page}
            limit={products.meta.limit ?? CATALOG_PAGE_SIZE}
            total={products.meta.total}
            hrefForPage={(target) =>
              target > 1
                ? `/collections/${category.slug}?page=${target}`
                : `/collections/${category.slug}`
            }
          />
        </>
      )}
    </div>
  );
}
