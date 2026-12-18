import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/product/product-gallery";
import { ProductPurchase } from "@/components/product/product-purchase";
import { ErrorPanel } from "@/components/ui/error-panel";
import { getPublicProduct } from "@/lib/api/server";
import { isValidSlug } from "@/lib/catalog-query";

type ProductParams = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ProductParams): Promise<Metadata> {
  const { slug } = await params;
  if (!isValidSlug(slug)) return { title: "Produit introuvable" };
  const result = await getPublicProduct(slug);
  if (!result.ok) return { title: "Produit introuvable" };
  const product = result.data;
  const description =
    product.description.length > 155
      ? `${product.description.slice(0, 152).trimEnd()}…`
      : product.description;
  return {
    title: product.name,
    description,
    alternates: { canonical: `/produits/${product.slug}` },
  };
}

export default async function ProductPage({ params }: ProductParams) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const result = await getPublicProduct(slug);
  if (!result.ok) {
    if (result.status === 404) notFound();
    return (
      <div className="page-width py-10 sm:py-14">
        <ErrorPanel
          title="Produit momentanément indisponible"
          message="Impossible de charger la fiche produit pour le moment. Réessayez dans un instant."
        />
      </div>
    );
  }

  const product = result.data;

  return (
    <div className="page-width py-8 sm:py-12">
      <nav aria-label="Fil d’Ariane" className="text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li><Link href="/" className="underline-offset-4 hover:underline">Accueil</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link href="/boutique" className="underline-offset-4 hover:underline">Boutique</Link></li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href={`/collections/${product.category.slug}`} className="underline-offset-4 hover:underline">
              {product.category.name}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="text-ink">{product.name}</li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
        <ProductGallery images={product.images} productName={product.name} />

        <div className="min-w-0">
          <Link href={`/collections/${product.category.slug}`} className="eyebrow hover:underline">
            {product.category.name}
          </Link>
          <h1 className="section-title mt-2">{product.name}</h1>
          <div className="prose-copy mt-4 leading-relaxed text-muted">
            {product.description.split("\n").map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <ProductPurchase product={product} />

          <div className="mt-6 rounded-2xl border border-line bg-paper p-4 text-sm leading-relaxed text-muted">
            <p className="font-semibold text-ink">Aperçu privé · démonstration</p>
            <p className="mt-1">
              Prix affichés en dinars tunisiens (TND), TVA et livraison non incluses. Les visuels et
              disponibilités sont indicatifs ; le panier confirme les prix et stocks au moment de la
              commande de démonstration.
            </p>
          </div>

          <div className="mt-6">
            <Link href={`/collections/${product.category.slug}`} className="nav-link">
              Retour à la collection {product.category.name}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
