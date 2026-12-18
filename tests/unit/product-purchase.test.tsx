import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { ProductPurchase } from "@/components/product/product-purchase";
import type { Product } from "@/lib/api/types";
import { useCartStore } from "@/lib/cart-store";

const product: Pick<Product, "id" | "name" | "variants"> = {
  id: "11111111-1111-4111-8111-111111111101",
  name: "Coque Ondes Rose",
  variants: [
    {
      id: "20000000-0000-4000-8000-000000000101",
      attributes: { taille: "standard" },
      priceMillimes: 29900,
      available: true,
    },
    {
      id: "20000000-0000-4000-8000-000000000102",
      attributes: { taille: "grand format" },
      priceMillimes: 34900,
      available: false,
    },
  ],
};

describe("ProductPurchase", () => {
  beforeEach(() => {
    useCartStore.setState({ lines: [] });
  });

  it("affiche le prix exact et la disponibilité de la variante sélectionnée", async () => {
    const user = userEvent.setup();
    render(<ProductPurchase product={product} />);

    expect(screen.getByTestId("selection-label")).toHaveTextContent("Taille : Standard");
    expect(screen.getByTestId("variant-price")).toHaveTextContent("29,900 DT");
    expect(screen.getByTestId("variant-availability")).toHaveTextContent("En stock");
    expect(screen.getByRole("button", { name: "Standard" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Grand format" }));
    expect(screen.getByTestId("selection-label")).toHaveTextContent("Taille : Grand format");
    expect(screen.getByTestId("variant-price")).toHaveTextContent("34,900 DT");
    expect(screen.getByTestId("variant-availability")).toHaveTextContent("Rupture de stock");
    expect(screen.queryByRole("button", { name: "Ajouter au panier" })).not.toBeInTheDocument();
    expect(screen.getByText(/Article en rupture de stock/)).toBeInTheDocument();
  });

  it("ajoute la variante disponible avec la quantité choisie", async () => {
    const user = userEvent.setup();
    render(<ProductPurchase product={product} />);

    await user.click(screen.getByLabelText("Augmenter la quantité de Coque Ondes Rose"));
    await user.click(screen.getByRole("button", { name: "Ajouter au panier" }));

    expect(useCartStore.getState().lines).toEqual([
      { variantId: "20000000-0000-4000-8000-000000000101", quantity: 2 },
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Ajouté au panier : 2 × Coque Ondes Rose (Taille : Standard).",
    );
    expect(screen.getByRole("link", { name: "Voir le panier" })).toHaveAttribute("href", "/panier");
  });
});
