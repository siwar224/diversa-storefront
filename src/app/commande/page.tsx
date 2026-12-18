import type { Metadata } from "next";
import { CheckoutFlow } from "@/components/checkout/checkout-flow";
import { ErrorPanel } from "@/components/ui/error-panel";
import { getPublicDeliveryOptions } from "@/lib/api/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Commande — démonstration",
  description: "Simulation de commande DIVERSA : aucun paiement réel, coordonnées fictives uniquement.",
  alternates: { canonical: "/commande" },
};

export default async function CheckoutPage() {
  const deliveryOptions = await getPublicDeliveryOptions();

  return (
    <div className="page-width py-10 sm:py-14">
      <div className="max-w-3xl">
        <p className="eyebrow">Simulation de commande</p>
        <h1 className="section-title mt-2">Finaliser la démonstration</h1>
        <div
          role="note"
          aria-label="Avertissement de simulation"
          className="mt-5 rounded-2xl border border-accent/40 bg-powder/60 p-4 text-sm leading-relaxed text-ink sm:p-5"
        >
          <p className="font-semibold">Ceci est une commande de démonstration.</p>
          <p className="mt-1">
            Aucun paiement réel n’est demandé, aucune carte bancaire n’est collectée et aucune
            commande réelle ne sera expédiée. Utilisez uniquement les coordonnées fictives
            préremplies ou d’autres données manifestement fictives.
          </p>
        </div>
      </div>

      {deliveryOptions.ok ? (
        <CheckoutFlow deliveryOptions={deliveryOptions.data} />
      ) : (
        <div className="mt-8">
          <ErrorPanel
            title="Options de livraison indisponibles"
            message="Impossible de charger les options de livraison pour le moment. Réessayez dans un instant."
          />
        </div>
      )}
    </div>
  );
}
