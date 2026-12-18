import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function Pagination({
  page,
  limit,
  total,
  hrefForPage,
}: {
  page: number;
  limit: number;
  total: number;
  hrefForPage: (page: number) => string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-between gap-4">
      {page > 1 ? (
        <Link href={hrefForPage(Math.min(page - 1, totalPages))} rel="prev" className="action-secondary">
          <ChevronLeft aria-hidden="true" size={16} />
          Précédent
        </Link>
      ) : (
        <span className="action-secondary opacity-50" aria-disabled="true">
          <ChevronLeft aria-hidden="true" size={16} />
          Précédent
        </span>
      )}
      <p className="text-sm text-muted">
        Page {page} sur {totalPages}
      </p>
      {page < totalPages ? (
        <Link href={hrefForPage(page + 1)} rel="next" className="action-secondary">
          Suivant
          <ChevronRight aria-hidden="true" size={16} />
        </Link>
      ) : (
        <span className="action-secondary opacity-50" aria-disabled="true">
          Suivant
          <ChevronRight aria-hidden="true" size={16} />
        </span>
      )}
    </nav>
  );
}
