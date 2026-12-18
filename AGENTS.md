# DIVERSA Storefront

Own the French customer boutique at `http://shop.localhost:3000`. Use Next.js App Router and the shared Express API for collections, catalog, product details, cart and demo checkout.

## Storefront rules

- Follow the approved powder-pink, cream and warm rose design. Use the owner’s prototype as a visual reference when available. Design mobile-first with accessible navigation, keyboard focus, semantic labels and useful loading, empty, error and retry states.
- Keep catalog filters and sort in the URL. Show exact selected variant prices and availability. Use integer TND millime amounts from the API and centralize formatting.
- Use the reviewed OpenAPI contract in `contracts/openapi.json`. Regenerate the typed client when the contract changes and commit both together. Use a server-only API URL for server-side requests and a same-origin proxy for public browser requests. Keep admin and auth routes outside that proxy.
- Persist only variant IDs and quantities in the cart. Requote after hydration, relevant changes and before checkout. Show changed prices or unavailable stock and require reconfirmation when the quote changes.
- Label checkout as a simulation and use synthetic contact data. Keep the idempotency key stable across identical retries. Clear the cart after API-confirmed success and keep it on failure. Keep personal data out of URLs and browser storage.
- Verify relevant component and Playwright flows, including responsive layouts, keyboard access and cart or checkout failure paths.

## Working agreements

- Use the DIVERSA Technical Architecture and Codex Plan for the phase the owner requests. Read the relevant sections and inspect the repository before editing. Finish the requested phase and wait for owner approval before starting another.
- Keep this repository independently buildable, testable and deployable with its own pinned dependencies and pnpm lockfile. Use strict TypeScript. Keep the three repositories separate, with no parent Git repository, package workspace or shared source imports.
- Keep previews private and checkout in DEMO mode. Use fictional fixtures and isolated environment data. Keep secrets and personal data out of source, logs and API contracts. Public launch, live payments, real orders, fulfillment, customer notifications and tracking are outside the MVP. Obtain explicit owner approval before creating remote repositories, pushing, merging, deploying or performing destructive database operations.
- Run the checks relevant to the requested phase and report actual outcomes and unrun checks. Bring the applicable README and API contract up to date when behavior changes. Coordinate contract updates in other repositories as separately requested work.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
