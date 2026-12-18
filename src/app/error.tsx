"use client";

import { ActionButton } from "@/components/ui/action";
import { PageMessage } from "@/components/ui/page-message";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <PageMessage title="Impossible d’afficher la page" role="alert">
      <p>Une erreur est survenue. Vous pouvez réessayer.</p>
      <ActionButton onClick={reset}>Réessayer</ActionButton>
    </PageMessage>
  );
}
