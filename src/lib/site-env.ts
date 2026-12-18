import "server-only";
import { parseHttpOrigin } from "./origin";

export const storefrontOrigin = parseHttpOrigin(
  process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://shop.localhost:3000",
  "NEXT_PUBLIC_STOREFRONT_URL",
);

if ((process.env.NEXT_PUBLIC_PREVIEW_MODE ?? "true") !== "true") {
  throw new Error("NEXT_PUBLIC_PREVIEW_MODE doit valoir true pendant l’aperçu privé.");
}
