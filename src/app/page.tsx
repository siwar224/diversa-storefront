import { ArrowDown } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import hero from "../../public/brand/hero.webp";
import { CollectionGrid } from "@/components/catalog/collection-card";
import { ProductGrid } from "@/components/product/product-card";
import { ErrorPanel } from "@/components/ui/error-panel";
import { getPublicCategories, getPublicProducts } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function HomePage() {
  const [categoriesResult, productsResult] = await Promise.all([
    getPublicCategories(),
    getPublicProducts(new URLSearchParams({ page: "1", limit: "50" })),
  ]);

  const categories = categoriesResult.ok ? categoriesResult.data : null;
  const catalog = productsResult.ok ? productsResult.data.data : null;
  const featured = catalog ? catalog.filter((product) => product.isFeatured).slice(0, 8) : [];
  const suggestions = featured.length > 0 ? featured : (catalog ?? []).slice(0, 8);
  const usingFeatured = featured.length > 0;

  return (
    <>
      <div className="page-width pt-6 sm:pt-9">
        <section className="grid overflow-hidden rounded-3xl bg-cream md:grid-cols-2" aria-labelledby="accueil-titre">
          <div className="flex flex-col items-start justify-center p-7 sm:p-10 lg:p-14">
            <p className="mb-4 text-xs font-semibold tracking-[0.17em] text-accent uppercase">
              La boutique lifestyle
            </p>
            <h1 id="accueil-titre" className="page-title">
              Les petits plaisirs du <em className="text-accent">quotidien.</em>
            </h1>
            <p className="mt-5 max-w-sm leading-relaxed text-muted">
              Des accessoires choisis pour les petits moments de tous les jours.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/boutique" className="action">Explorer la boutique</Link>
              <Link href="#a-propos" className="action-secondary">
                Découvrir DIVERSA <ArrowDown aria-hidden="true" size={16} />
              </Link>
            </div>
          </div>
          <div className="relative aspect-5/4 bg-powder md:aspect-auto md:min-h-105">
            <Image
              src={hero}
              alt="Accessoires rose poudré et crème : un carnet, une coque, une tasse et un sac en toile"
              fill
              sizes="(min-width: 1280px) 592px, (min-width: 768px) 50vw, 100vw"
              className="object-cover"
              preload
            />
          </div>
        </section>
      </div>

      <section aria-labelledby="collections-titre" className="page-width py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Nos univers</p>
            <h2 id="collections-titre" className="section-title mt-2">Les collections DIVERSA</h2>
          </div>
          <Link href="/collections" className="nav-link">Voir toutes les collections</Link>
        </div>
        <div className="mt-6">
          {categories === null ? (
            <ErrorPanel
              title="Collections momentanément indisponibles"
              message="Impossible de charger les collections pour le moment. Le reste de la page reste accessible."
            />
          ) : categories.length === 0 ? (
            <p className="surface-card p-6 text-muted">
              Les collections seront bientôt présentées.
            </p>
          ) : (
            <CollectionGrid categories={categories} />
          )}
        </div>
      </section>

      <section aria-labelledby="selection-titre" className="bg-cream py-12 sm:py-16">
        <div className="page-width">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{usingFeatured ? "La sélection" : "Nouveautés"}</p>
              <h2 id="selection-titre" className="section-title mt-2">
                {usingFeatured ? "Les favoris DIVERSA" : "Les derniers arrivages"}
              </h2>
            </div>
            <Link href="/boutique" className="nav-link">Toute la boutique</Link>
          </div>
          <div className="mt-6">
            {catalog === null ? (
              <ErrorPanel
                title="Produits momentanément indisponibles"
                message="Impossible de charger les produits pour le moment. Le reste de la page reste accessible."
              />
            ) : suggestions.length === 0 ? (
              <div className="surface-card p-6">
                <p className="text-muted">
                  La boutique se prépare : de nouveaux articles seront bientôt disponibles.
                </p>
                <Link href="/collections" className="action-secondary mt-4">
                  Parcourir les collections
                </Link>
              </div>
            ) : (
              <ProductGrid products={suggestions} />
            )}
          </div>
        </div>
      </section>

      <section id="a-propos" tabIndex={-1} aria-labelledby="a-propos-titre" className="page-width py-12 sm:py-16">
        <div className="max-w-2xl">
          <p className="eyebrow">À propos</p>
          <h2 id="a-propos-titre" className="section-title mt-2">À propos de DIVERSA</h2>
          <p className="mt-4 leading-relaxed text-muted">
            DIVERSA rassemble des accessoires pensés pour embellir les petits gestes du quotidien :
            un carnet, une tasse, une coque ou un sac en toile. Cette vitrine fonctionne en aperçu
            privé : les prix, les stocks et les commandes sont ceux d’une démonstration.
          </p>
          <p className="mt-4 leading-relaxed text-muted">
            Aucun paiement réel n’est demandé et aucune commande réelle n’est expédiée. Les visuels
            et les disponibilités affichés sont indicatifs pendant cette phase de préparation.
          </p>
        </div>
      </section>
    </>
  );
}
