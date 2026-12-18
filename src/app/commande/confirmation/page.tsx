import type { Metadata } from "next";
import { ConfirmationView } from "@/components/checkout/confirmation-view";

export const metadata: Metadata = {
  title: "Confirmation de commande",
  description: "Confirmation d’une commande de démonstration DIVERSA. Aucun paiement réel.",
  alternates: { canonical: "/commande/confirmation" },
};

export default function ConfirmationPage() {
  return (
    <div className="page-width py-10 sm:py-14">
      <ConfirmationView />
    </div>
  );
}
