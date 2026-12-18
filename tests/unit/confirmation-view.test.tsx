import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConfirmationView } from "@/components/checkout/confirmation-view";
import type { Receipt } from "@/lib/api/types";
import { saveReceipt } from "@/lib/receipt";

const receipt: Receipt = {
  orderNumber: "DIV-0123456789AB",
  isTest: true,
  status: "PENDING",
  currency: "TND",
  subtotalMillimes: 54400,
  shippingMillimes: 12000,
  totalMillimes: 66400,
  quoteFingerprint: "b".repeat(64),
  createdAt: "2026-12-18T12:30:00.000Z",
  deliveryOption: { name: "Livraison express (fictive)", feeMillimes: 12000 },
  items: [
    {
      productName: "Coque Ondes Rose",
      variantLabel: "Taille : Standard",
      quantity: 1,
      unitPriceMillimes: 29900,
      lineTotalMillimes: 29900,
    },
    {
      productName: "Carnet Fleurs Pressées",
      variantLabel: "Version standard",
      quantity: 1,
      unitPriceMillimes: 24500,
      lineTotalMillimes: 24500,
    },
  ],
};

describe("ConfirmationView", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("affiche un état vide sans reçu récent", () => {
    render(<ConfirmationView />);
    expect(screen.getByRole("heading", { name: "Aucune commande récente" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Découvrir la boutique" })).toHaveAttribute(
      "href",
      "/boutique",
    );
  });

  it("affiche le reçu sûr sans aucune donnée personnelle", () => {
    saveReceipt(receipt);
    render(<ConfirmationView />);
    expect(
      screen.getByRole("heading", { name: "Votre commande de démonstration est enregistrée." }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("order-number")).toHaveTextContent("DIV-0123456789AB");
    expect(screen.getByTestId("order-total")).toHaveTextContent("66,400 DT");
    expect(screen.getAllByText("Coque Ondes Rose").length).toBeGreaterThan(0);
    expect(screen.getByText(/Livraison · Livraison express \(fictive\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Camille|example\.invalid/i)).not.toBeInTheDocument();
  });
});
