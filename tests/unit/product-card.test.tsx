import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductCard, productPriceLabel } from "@/components/product/product-card";
import type { Product } from "@/lib/api/types";

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "coque-ondes-rose",
    name: "Coque Ondes Rose",
    description: "Une coque douce.",
    isFeatured: true,
    category: { slug: "accessoires", name: "Accessoires" },
    currency: "TND",
    minPriceMillimes: 29900,
    maxPriceMillimes: 29900,
    available: true,
    variants: [
      {
        id: "20000000-0000-4000-8000-000000000101",
        attributes: { taille: "standard" },
        priceMillimes: 29900,
        available: true,
      },
    ],
    images: [
      {
        id: "30000000-0000-4000-8000-000000000101",
        altText: "Coque Ondes Rose sur fond crème",
      },
    ],
    ...overrides,
  };
}

describe("productPriceLabel", () => {
  it("affiche un prix exact ou une fourchette « Dès »", () => {
    expect(productPriceLabel({ minPriceMillimes: 29900, maxPriceMillimes: 29900 })).toBe(
      "29,900 DT",
    );
    expect(productPriceLabel({ minPriceMillimes: 29900, maxPriceMillimes: 34900 })).toBe(
      "Dès 29,900 DT",
    );
  });
});

describe("ProductCard", () => {
  it("présente le produit avec un lien, la catégorie et le prix", () => {
    render(<ProductCard product={makeProduct()} />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/produits/coque-ondes-rose");
    expect(screen.getByRole("heading", { level: 3, name: "Coque Ondes Rose" })).toBeInTheDocument();
    expect(screen.getByText("Accessoires")).toBeInTheDocument();
    expect(screen.getByText("29,900 DT")).toBeInTheDocument();
    expect(screen.getByAltText("Coque Ondes Rose sur fond crème")).toBeInTheDocument();
    expect(screen.queryByText("Rupture de stock")).not.toBeInTheDocument();
  });

  it("signale les produits en rupture et les visuels manquants", () => {
    render(
      <ProductCard
        product={makeProduct({
          available: false,
          minPriceMillimes: 10000,
          maxPriceMillimes: 15000,
          images: [],
        })}
      />,
    );
    expect(screen.getByText("Rupture de stock")).toBeInTheDocument();
    expect(screen.getByText("Dès 10,000 DT")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Visuel à venir pour Coque Ondes Rose/ })).toBeInTheDocument();
  });
});
