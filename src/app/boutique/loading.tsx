import { LoaderCircle } from "lucide-react";
import { PageMessage } from "@/components/ui/page-message";

export default function Loading() {
  return (
    <PageMessage title="Chargement…" role="status">
      <LoaderCircle aria-hidden="true" className="text-accent motion-safe:animate-spin" size={24} />
    </PageMessage>
  );
}
