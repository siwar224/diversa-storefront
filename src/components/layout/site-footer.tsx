import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-cream">
      <div className="page-width flex flex-col items-start gap-4 py-7 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/" aria-label="DIVERSA, accueil" className="wordmark text-2xl">
            DIVERSA
          </Link>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Aperçu privé — boutique de démonstration, aucun paiement réel.
          </p>
        </div>
        <nav aria-label="Navigation de pied de page">
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <li><Link href="/boutique" className="nav-link">Boutique</Link></li>
            <li><Link href="/collections" className="nav-link">Collections</Link></li>
            <li><Link href="/panier" className="nav-link">Panier</Link></li>
            <li><Link href="/#a-propos" className="nav-link">À propos de DIVERSA</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
