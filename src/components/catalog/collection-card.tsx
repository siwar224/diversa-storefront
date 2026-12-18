import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { mediaUrl } from "@/lib/catalog";
import type { Category } from "@/lib/api/types";

export function CollectionCard({ category }: { category: Category }) {
  return (
    <article className="h-full">
      <Link
        href={`/collections/${category.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-cream hover:border-rose"
      >
        <div className="relative aspect-4/3 w-full overflow-hidden bg-powder">
          {category.imageId ? (
            <Image
              src={mediaUrl(category.imageId)}
              alt=""
              fill
              unoptimized
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.02]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-full w-full items-center justify-center bg-linear-to-br from-powder via-cream to-powder"
            >
              <span className="font-display text-5xl text-accent/70">
                {category.name.charAt(0).toLocaleUpperCase("fr")}
              </span>
            </div>
          )}
        </div>
        <div className="flex grow flex-col p-5">
          <h3 className="font-display text-2xl leading-tight">{category.name}</h3>
          {category.description && (
            <p className="mt-2 text-sm leading-relaxed text-muted">{category.description}</p>
          )}
          <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent">
            Découvrir la collection
            <ArrowRight aria-hidden="true" size={16} />
          </p>
        </div>
      </Link>
    </article>
  );
}

export function CollectionGrid({ categories }: { categories: Category[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
      {categories.map((category) => (
        <li key={category.slug} className="min-w-0">
          <CollectionCard category={category} />
        </li>
      ))}
    </ul>
  );
}
