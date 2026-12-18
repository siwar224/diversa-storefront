import type { Metadata } from "next";
import Link from "next/link";
import { CollectionGrid } from "@/components/catalog/collection-card";
import { ErrorPanel } from "@/components/ui/error-panel";
import { getPublicCategories } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Collections",
  description: "Découvrez les collections thématiques de la boutique lifestyle DIVERSA.",
  alternates: { canonical: "/collections" },
};

export default async function CollectionsPage() {
  const result = await getPublicCategories();

  return (
    <div className="page-width py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">Nos univers</p>
        <h1 className="section-title mt-2">Les collections DIVERSA</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Chaque collection rassemble des accessoires choisis pour un moment du quotidien.
        </p>
      </div>

      <div className="mt-8">
        {!result.ok ? (
          <ErrorPanel
            title="Collections momentanément indisponibles"
            message="Impossible de charger les collections pour le moment. Réessayez dans un instant."
          />
        ) : result.data.length === 0 ? (
          <div className="surface-card p-7 sm:p-10">
            <h2 className="font-display text-2xl">Les collections se préparent</h2>
            <p className="mt-3 text-muted">
              De nouvelles collections seront bientôt présentées. En attendant, parcourez la boutique.
            </p>
            <Link href="/boutique" className="action mt-5">Voir la boutique</Link>
          </div>
        ) : (
          <>
            <h2 className="sr-only">Toutes les collections</h2>
            <CollectionGrid categories={result.data} />
          </>
        )}
      </div>
    </div>
  );
}
