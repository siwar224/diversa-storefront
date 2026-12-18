import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { storefrontOrigin } from "@/lib/site-env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: storefrontOrigin,
  title: { default: "DIVERSA | Boutique lifestyle", template: "%s | DIVERSA" },
  description: "Aperçu privé de la boutique lifestyle DIVERSA.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="flex min-h-dvh flex-col">
        <a
          href="#contenu"
          className="action sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          Aller au contenu
        </a>
        <SiteHeader />
        <main id="contenu" tabIndex={-1} className="grow">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
