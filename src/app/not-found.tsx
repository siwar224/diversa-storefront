import { ActionLink } from "@/components/ui/action";
import { PageMessage } from "@/components/ui/page-message";

export default function NotFound() {
  return (
    <PageMessage title="Page introuvable">
      <p>Cette page est indisponible.</p>
      <ActionLink href="/">Retour à l’accueil</ActionLink>
    </PageMessage>
  );
}
