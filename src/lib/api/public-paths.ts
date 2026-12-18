export const PUBLIC_API_PREFIX = "/api/v1/public";

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SLUG_PATTERN = /^[a-z0-9]{1,160}(?:-[a-z0-9]{1,160})*$/;

export type PublicReadPath =
  | "/categories"
  | "/delivery-options"
  | "/products"
  | `/products/${string}`
  | `/media/${string}`;

export type PublicPostPath = "/checkout/quote" | "/orders/demo";

export type PublicMediaPath = `/media/${string}`;

export function isPublicReadPath(path: string): path is PublicReadPath {
  if (path === "/categories" || path === "/delivery-options" || path === "/products") {
    return true;
  }
  const product = /^\/products\/([^/]+)$/.exec(path);
  if (product) return SLUG_PATTERN.test(product[1] ?? "");
  const media = /^\/media\/([^/]+)$/.exec(path);
  if (media) return UUID_PATTERN.test(media[1] ?? "");
  return false;
}

export function isPublicPostPath(path: string): path is PublicPostPath {
  return path === "/checkout/quote" || path === "/orders/demo";
}

export function isPublicMediaPath(path: string): path is PublicMediaPath {
  return /^\/media\/[^/]+$/.test(path);
}
