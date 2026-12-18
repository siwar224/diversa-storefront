import { describe, expect, it } from "vitest";
import { capitalizeFr, mediaUrl, variantLabel } from "@/lib/catalog";

describe("capitalizeFr", () => {
  it("met une majuscule à la première lettre seulement", () => {
    expect(capitalizeFr("rose poudré")).toBe("Rose poudré");
    expect(capitalizeFr("")).toBe("");
    expect(capitalizeFr("élégant")).toBe("Élégant");
  });
});

describe("variantLabel", () => {
  it("produit un libellé trié et lisible", () => {
    expect(variantLabel({ taille: "standard", couleur: "rose" })).toBe(
      "Couleur : Rose · Taille : Standard",
    );
  });

  it("gère les variantes sans attribut", () => {
    expect(variantLabel({})).toBe("Version standard");
    expect(variantLabel(null)).toBe("Version standard");
    expect(variantLabel(undefined)).toBe("Version standard");
  });
});

describe("mediaUrl", () => {
  it("construit l’URL same-origin du proxy média", () => {
    expect(mediaUrl("30000000-0000-4000-8000-000000000101")).toBe(
      "/api/v1/public/media/30000000-0000-4000-8000-000000000101",
    );
  });
});
