# DIVERSA Storefront

Boutique francophone en aperçu privé. L’API Express fournit les collections, les produits, les prix en millimes TND et la disponibilité des variantes. Le panier et la commande fonctionnent en mode démonstration.

## Développement local

Avec Node.js 22.13+ (branche 22) ou 24+ et pnpm 11.25.0 :

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Ouvrir [shop.localhost:3000](http://shop.localhost:3000). Le serveur local écoute sur l’interface de boucle locale. Démarrer l’API Express pour consulter le catalogue. Renseigner la même clé privée `PREVIEW_MEDIA_KEY` sur les deux serveurs pour afficher les médias protégés.

Copier `.env.example` dans `.env.local` pour personnaliser la configuration. Les URL doivent être des origines HTTP(S) sans identifiants, chemin, requête ou fragment. `API_INTERNAL_URL` reste côté serveur et vaut `http://localhost:4000` par défaut en développement. En mode production, renseigner cette variable pour activer le proxy. La configuration de l’aperçu exige `NEXT_PUBLIC_PREVIEW_MODE=true`. Une préproduction distante doit être protégée par le contrôle d’accès de l’hébergeur.

## Frontière API

Les pages serveur lisent le catalogue sans cache. Le proxy de même origine sous `/api/v1/public` limite les lectures aux catégories, produits, médias et options de livraison. Seuls `checkout/quote` et `orders/demo` acceptent les requêtes POST. Utiliser des coordonnées fictives pour les essais.

Les contrats sont synchronisés à partir du schéma local revu. Voir la [procédure de génération](contracts/README.md).

## Vérifications

```sh
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm build
pnpm exec playwright install chromium
pnpm test:smoke
```

Les tests Playwright démarrent une instance de la boutique et un serveur fixture sur la boucle locale. Avec Chrome déjà installé, définir `PLAYWRIGHT_CHANNEL=chrome` permet de l’utiliser pour les tests. L’illustration d’accueil provient de la maquette DIVERSA.
