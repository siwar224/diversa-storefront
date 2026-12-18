import Image from "next/image";
import Link from "next/link";
import { mediaUrl } from "@/lib/catalog";
import { formatMillimes } from "@/lib/money";
import type { Product } from "@/lib/api/types";

export function productPriceLabel(product: Pick<Product, "minPriceMillimes" | "maxPriceMillimes">): string {
  if (product.minPriceMillimes === product.maxPriceMillimes) {
    return formatMillimes(product.minPriceMillimes);
  }
  return `Dès ${formatMillimes(product.minPriceMillimes)}`;
}

export function ProductCard({ product }: { product: Product }) {
  const cover = product.images[0];

  return (
    <article className="h-full">
      <Link
        href={`/produits/${product.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-cream hover:border-rose"
      >
        <div className="relative aspect-4/5 w-full overflow-hidden bg-powder">
          {cover ? (
            <Image
              src={mediaUrl(cover.id)}
              alt={cover.altText}
              fill
              unoptimized
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
              className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.02]"
            />
          ) : (
            <div
              role="img"
              aria-label={`Visuel à venir pour ${product.name}`}
              className="flex h-full w-full items-center justify-center bg-linear-to-br from-powder to-cream p-3 text-center font-display text-sm tracking-[0.12em] text-accent uppercase"
            >
              DIVERSA
            </div>
          )}
          {!product.available && (
            <span className="pill absolute top-2 left-2 bg-paper/95 px-2 py-0.5 text-[11px] text-ink">
              Rupture de stock
            </span>
          )}
        </div>
        <div className="flex grow flex-col p-3 sm:p-5">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase sm:text-xs">
            {product.category.name}
          </p>
          <h3 className="mt-1 font-display text-base leading-snug break-words sm:text-xl">
            {product.name}
          </h3>
          <p className="mt-2.5 text-sm font-semibold text-ink sm:mt-3">
            {productPriceLabel(product)}
          </p>
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
