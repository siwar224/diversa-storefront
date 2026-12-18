import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { CartLink } from "./cart-link";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <p className="flex min-h-9 items-center justify-center gap-2 bg-powder px-4 text-center text-xs font-semibold text-accent">
        <LockKeyhole aria-hidden="true" size={14} />
        Aperçu privé
      </p>
      <div className="page-width flex flex-col items-center gap-1 py-2 sm:min-h-19 sm:flex-row sm:justify-between sm:gap-4">
        <Link href="/" className="wordmark" aria-label="DIVERSA, accueil">
          DIVERSA
        </Link>
        <nav aria-label="Navigation principale">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-7">
            <li><Link href="/" className="nav-link">Accueil</Link></li>
            <li><Link href="/boutique" className="nav-link">Boutique</Link></li>
            <li><Link href="/collections" className="nav-link">Collections</Link></li>
            <li><Link href="/#a-propos" className="nav-link">À propos</Link></li>
            <li><CartLink /></li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
