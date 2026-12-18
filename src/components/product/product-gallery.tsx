"use client";

import Image from "next/image";
import { useState } from "react";
import { mediaUrl } from "@/lib/catalog";
import type { Product } from "@/lib/api/types";

type GalleryImage = Product["images"][number];

export function ProductGallery({
  images,
  productName,
}: {
  images: GalleryImage[];
  productName: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = selectedIndex < images.length ? selectedIndex : 0;
  const active = images[activeIndex];

  if (!active) {
    return (
      <div
        role="img"
        aria-label={`Visuel à venir pour ${productName}`}
        className="flex aspect-square w-full items-center justify-center rounded-3xl border border-line bg-linear-to-br from-powder to-cream p-6 text-center"
      >
        <span className="font-display text-2xl tracking-[0.16em] text-accent uppercase">
          DIVERSA · visuel à venir
        </span>
      </div>
    );
  }

  return (
    <div>
      <div className="relative aspect-square w-full overflow-hidden rounded-3xl border border-line bg-cream">
        <Image
          key={active.id}
          src={mediaUrl(active.id)}
          alt={active.altText}
          fill
          unoptimized
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover"
        />
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex flex-wrap gap-3" aria-label="Galerie d’images">
          {images.map((image, index) => (
            <li key={image.id}>
              <button
                type="button"
                aria-label={`Afficher l’image ${index + 1} : ${image.altText}`}
                aria-pressed={index === activeIndex}
                onClick={() => setSelectedIndex(index)}
                className={
                  index === activeIndex
                    ? "block rounded-2xl border-2 border-accent p-1"
                    : "block rounded-2xl border border-line p-1 hover:border-accent"
                }
              >
                <span className="relative block h-16 w-16 overflow-hidden rounded-xl bg-cream">
                  <Image
                    src={mediaUrl(image.id)}
                    alt=""
                    fill
                    unoptimized
                    sizes="64px"
                    className="object-cover"
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
