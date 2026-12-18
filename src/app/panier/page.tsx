import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Panier",
  description: "Retrouvez les articles de votre panier DIVERSA et vérifiez les prix et disponibilités.",
  alternates: { canonical: "/panier" },
};

export default function CartPage() {
  return (
    <div className="page-width py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">Votre sélection</p>
        <h1 className="section-title mt-2">Votre panier</h1>
        <p className="mt-4 leading-relaxed text-muted">
          Les quantités et les prix sont vérifiés en direct auprès de la boutique avant de passer
          à la commande de démonstration.
        </p>
      </div>
      <CartView />
    </div>
  );
}
