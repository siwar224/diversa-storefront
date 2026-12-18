# Contrat API DIVERSA

Le schéma de référence provient de `diversa-api/docs/openapi.json`. Les types utilisés par la boutique sont dérivés des opérations publiques dans `src/lib/api/types.ts`.

1. Copier la version revue du backend dans `contracts/openapi.json`.
2. Exécuter `pnpm contracts:generate`.
3. Versionner le schéma et `src/lib/api/generated.ts` ensemble.

Conserver une copie autonome du contrat dans ce dépôt. Les consommateurs de la boutique utilisent les opérations publiques approuvées. Le générateur lit la copie locale.
