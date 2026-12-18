import { describe, expect, it } from "vitest";
import {
  buildCatalogApiQuery,
  CATALOG_PAGE_SIZE,
  catalogHref,
  hasActiveCatalogFilters,
  isValidSlug,
  parseCatalogFilters,
} from "@/lib/catalog-query";

describe("parseCatalogFilters", () => {
  it("applique les valeurs par défaut", () => {
    expect(parseCatalogFilters({})).toEqual({
      filters: { page: 1 },
      invalidPriceRange: false,
    });
  });

  it("lit les filtres valides depuis l’URL", () => {
    const result = parseCatalogFilters({
      q: "  coque  ",
      category: "accessoires",
      minPrice: "29900",
      maxPrice: "69000",
      available: "true",
      sort: "price_asc",
      page: "2",
    });
    expect(result.invalidPriceRange).toBe(false);
    expect(result.filters).toEqual({
      q: "coque",
      category: "accessoires",
      minPrice: 29900,
      maxPrice: 69000,
      available: true,
      sort: "price_asc",
      page: 2,
    });
  });

  it("ignore les valeurs invalides sans planter", () => {
    const result = parseCatalogFilters({
      category: "../admin",
      minPrice: "-1",
      maxPrice: "abc",
      available: "peut-être",
      sort: "random",
      page: "0",
      q: "   ",
    });
    expect(result.filters).toEqual({ page: 1 });
    expect(result.invalidPriceRange).toBe(false);
  });

  it("signale une plage de prix inversée et l’ignore", () => {
    const result = parseCatalogFilters({ minPrice: "50000", maxPrice: "20000" });
    expect(result.invalidPriceRange).toBe(true);
    expect(result.filters.minPrice).toBeUndefined();
    expect(result.filters.maxPrice).toBeUndefined();
  });

  it("lit les tableaux en prenant la première valeur", () => {
    const result = parseCatalogFilters({ q: ["tasse", "autre"], page: ["3", "4"] });
    expect(result.filters.q).toBe("tasse");
    expect(result.filters.page).toBe(3);
  });
});

describe("buildCatalogApiQuery", () => {
  it("inclut toujours page et limit et omet les filtres absents", () => {
    const query = buildCatalogApiQuery({ page: 1 });
    expect(query.get("page")).toBe("1");
    expect(query.get("limit")).toBe(String(CATALOG_PAGE_SIZE));
    expect([...query.keys()]).toEqual(["page", "limit"]);
  });

  it("transmet tous les filtres actifs", () => {
    const query = buildCatalogApiQuery({
      page: 3,
      q: "tasse",
      category: "cuisine-table",
      minPrice: 10000,
      maxPrice: 40000,
      available: false,
      sort: "name_asc",
    });
    expect(Object.fromEntries(query.entries())).toEqual({
      page: "3",
      limit: String(CATALOG_PAGE_SIZE),
      q: "tasse",
      category: "cuisine-table",
      minPrice: "10000",
      maxPrice: "40000",
      available: "false",
      sort: "name_asc",
    });
  });
});

describe("catalogHref", () => {
  it("retourne /boutique sans filtre par défaut", () => {
    expect(catalogHref({})).toBe("/boutique");
    expect(catalogHref({ page: 1, sort: "newest" })).toBe("/boutique");
  });

  it("encode les filtres et la pagination", () => {
    expect(
      catalogHref({
        q: "coque rose",
        category: "accessoires",
        minPrice: 29900,
        available: true,
        sort: "price_desc",
        page: 2,
      }),
    ).toBe(
      "/boutique?q=coque+rose&category=accessoires&minPrice=29900&available=true&sort=price_desc&page=2",
    );
  });
});

describe("hasActiveCatalogFilters", () => {
  it("détecte les filtres actifs hors valeurs par défaut", () => {
    expect(hasActiveCatalogFilters({ page: 1 })).toBe(false);
    expect(hasActiveCatalogFilters({ page: 3 })).toBe(false);
    expect(hasActiveCatalogFilters({ page: 1, sort: "newest" })).toBe(false);
    expect(hasActiveCatalogFilters({ page: 1, available: false })).toBe(true);
    expect(hasActiveCatalogFilters({ page: 1, minPrice: 0 })).toBe(true);
    expect(hasActiveCatalogFilters({ page: 1, sort: "name_asc" })).toBe(true);
  });
});

describe("isValidSlug", () => {
  it("accepte uniquement les slugs simples", () => {
    expect(isValidSlug("coque-ondes-rose")).toBe(true);
    expect(isValidSlug("a1")).toBe(true);
    expect(isValidSlug("Coque")).toBe(false);
    expect(isValidSlug("coque/rose")).toBe(false);
    expect(isValidSlug("-coque")).toBe(false);
    expect(isValidSlug("")).toBe(false);
    expect(isValidSlug("a".repeat(161))).toBe(false);
  });
});
