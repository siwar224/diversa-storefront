export const CATALOG_PAGE_SIZE = 24;
const MAX_PRICE_MILLIMES = 2_147_483_647;
const MAX_PAGES = 10_000;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const CATALOG_SORTS = [
  { value: "newest", label: "Nouveautés" },
  { value: "price_asc", label: "Prix croissant" },
  { value: "price_desc", label: "Prix décroissant" },
  { value: "name_asc", label: "Nom (A à Z)" },
] as const;

export type CatalogSort = (typeof CATALOG_SORTS)[number]["value"];

export type CatalogFilters = {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  available?: boolean;
  sort?: CatalogSort;
  page: number;
};

export type RawSearchParams = Record<string, string | string[] | undefined>;

function single(raw: RawSearchParams, key: string): string | undefined {
  const value = raw[key];
  return Array.isArray(value) ? value[0] : value;
}

export function isValidSlug(value: string): boolean {
  return value.length <= 160 && SLUG_PATTERN.test(value);
}

function parseMillimesParam(value: string | undefined): number | undefined {
  if (!value || !/^\d{1,10}$/.test(value)) return undefined;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_PRICE_MILLIMES) return undefined;
  return parsed;
}

export function parseCatalogFilters(raw: RawSearchParams): {
  filters: CatalogFilters;
  invalidPriceRange: boolean;
} {
  const q = single(raw, "q")?.trim().slice(0, 100) || undefined;
  const rawCategory = single(raw, "category")?.trim();
  const category = rawCategory && isValidSlug(rawCategory) ? rawCategory : undefined;

  let minPrice = parseMillimesParam(single(raw, "minPrice"));
  let maxPrice = parseMillimesParam(single(raw, "maxPrice"));
  let invalidPriceRange = false;
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    minPrice = undefined;
    maxPrice = undefined;
    invalidPriceRange = true;
  }

  const rawAvailable = single(raw, "available");
  const available = rawAvailable === "true" ? true : rawAvailable === "false" ? false : undefined;

  const rawSort = single(raw, "sort");
  const sort = CATALOG_SORTS.some((option) => option.value === rawSort)
    ? (rawSort as CatalogSort)
    : undefined;

  const rawPage = single(raw, "page");
  const pageNumber = rawPage && /^[1-9]\d{0,5}$/.test(rawPage) ? Number(rawPage) : 1;
  const page = pageNumber >= 1 && pageNumber <= MAX_PAGES ? pageNumber : 1;

  const filters: CatalogFilters = { page };
  if (q !== undefined) filters.q = q;
  if (category !== undefined) filters.category = category;
  if (minPrice !== undefined) filters.minPrice = minPrice;
  if (maxPrice !== undefined) filters.maxPrice = maxPrice;
  if (available !== undefined) filters.available = available;
  if (sort !== undefined) filters.sort = sort;

  return { filters, invalidPriceRange };
}

/** Paramètres envoyés à l'API publique des produits. */
export function buildCatalogApiQuery(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  params.set("page", String(filters.page));
  params.set("limit", String(CATALOG_PAGE_SIZE));
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice !== undefined) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
  if (filters.available !== undefined) params.set("available", filters.available ? "true" : "false");
  if (filters.sort) params.set("sort", filters.sort);
  return params;
}

/** URL de la boutique avec uniquement les paramètres non vides et non par défaut. */
export function catalogHref(filters: Partial<CatalogFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.category) params.set("category", filters.category);
  if (filters.minPrice !== undefined) params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice !== undefined) params.set("maxPrice", String(filters.maxPrice));
  if (filters.available !== undefined) params.set("available", filters.available ? "true" : "false");
  if (filters.sort && filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return query ? `/boutique?${query}` : "/boutique";
}

export function hasActiveCatalogFilters(filters: CatalogFilters): boolean {
  return Boolean(
    filters.q ||
      filters.category ||
      filters.minPrice !== undefined ||
      filters.maxPrice !== undefined ||
      filters.available !== undefined ||
      (filters.sort && filters.sort !== "newest"),
  );
}
