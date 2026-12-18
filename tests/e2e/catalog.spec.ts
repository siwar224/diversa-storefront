import { expect, test } from "@playwright/test";
import { addProducts, failNext, resetFixture } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

test("accueil : collections, favoris et visuels issus de l’API", async ({ page }) => {
  await page.goto("/");

  const collections = page.locator('section[aria-labelledby="collections-titre"]');
  await expect(collections.getByRole("heading", { level: 2 })).toHaveText("Les collections DIVERSA");
  for (const name of ["Accessoires", "Papeterie", "Cuisine & table", "Maison"]) {
    await expect(collections.getByRole("heading", { level: 3, name })).toBeVisible();
  }
  await expect(collections.locator("article")).toHaveCount(4);

  const selection = page.locator('section[aria-labelledby="selection-titre"]');
  await expect(selection.getByRole("heading", { level: 2 })).toHaveText("Les favoris DIVERSA");
  await expect(selection.locator("article")).toHaveCount(4);
  for (const name of ["Coque Ondes Rose", "Carnet Fleurs Pressées", "Tasse Matinale", "Sac en Toile Douce"]) {
    await expect(selection.getByRole("heading", { level: 3, name })).toBeVisible();
  }
  await expect(selection.getByText("Dès 29,900 DT")).toBeVisible();
  await expect(selection.getByText("24,500 DT", { exact: true })).toBeVisible();
  await expect(selection.getByText("69,000 DT", { exact: true })).toBeVisible();
  await expect(selection.getByText("Bougie Coton")).toHaveCount(0);

  const productImage = selection.getByAltText("Coque Ondes Rose posée sur un fond crème");
  await productImage.scrollIntoViewIfNeeded();
  await expect
    .poll(() => productImage.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
});

test("accueil : une panne partielle des collections n’empêche pas les produits et se répare", async ({
  page,
  request,
}) => {
  await failNext(request, "categories");
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Collections momentanément indisponibles" }),
  ).toBeVisible();
  const selection = page.locator('section[aria-labelledby="selection-titre"]');
  await expect(selection.getByRole("heading", { level: 2 })).toHaveText("Les favoris DIVERSA");
  await expect(selection.locator("article")).toHaveCount(4);

  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Les collections DIVERSA" }),
  ).toBeVisible();
  await expect(
    page.locator('section[aria-labelledby="collections-titre"]').locator("article"),
  ).toHaveCount(4);
});

test("collections : liste, détail, lien vers la boutique et collection inconnue", async ({ page }) => {
  await page.goto("/collections");
  await expect(page.getByRole("heading", { level: 1, name: "Les collections DIVERSA" })).toBeVisible();
  await expect(page.locator("main article")).toHaveCount(4);

  await page.locator('a[href="/collections/accessoires"]').click();
  await expect(page).toHaveURL(/\/collections\/accessoires$/);
  await expect(page.getByRole("heading", { level: 1, name: "Accessoires" })).toBeVisible();
  await expect(page.getByText("2 produits dans cette collection")).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText(["Coque Ondes Rose", "Sac en Toile Douce"]);

  await page.getByRole("link", { name: "Filtrer cette collection dans la boutique" }).click();
  await expect(page).toHaveURL(/\/boutique\?category=accessoires$/);
  await expect(page.getByLabel("Collection")).toHaveValue("accessoires");
  await expect(page.getByText("2 produits", { exact: true })).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText(["Coque Ondes Rose", "Sac en Toile Douce"]);

  const response = await page.goto("/collections/inconnue");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
});

test("boutique : recherche, catégorie, disponibilité et réinitialisation via l’URL", async ({ page }) => {
  await page.goto("/boutique");
  await expect(page.getByText("7 produits", { exact: true })).toBeVisible();
  await expect(page.locator("main article")).toHaveCount(7);

  await page.getByLabel("Recherche").fill("carnet");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique\?q=carnet$/);
  await expect(page.getByText("1 produit", { exact: true })).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText(["Carnet Fleurs Pressées"]);

  await page.getByLabel("Recherche").fill("introuvable");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique\?q=introuvable$/);
  await expect(page.getByText("Aucun produit", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aucun produit trouvé" })).toBeVisible();
  await page.getByRole("link", { name: "Réinitialiser les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.locator("main article")).toHaveCount(7);

  await page.getByLabel("Collection").selectOption("accessoires");
  await expect(page).toHaveURL(/\/boutique\?category=accessoires$/);
  await expect(page.getByText("2 produits", { exact: true })).toBeVisible();
  await page.getByLabel("Disponibilité").selectOption("true");
  await expect(page).toHaveURL(/\/boutique\?category=accessoires&available=true$/);
  await expect(page.locator("main article h3")).toHaveText(["Coque Ondes Rose", "Sac en Toile Douce"]);

  await page.getByLabel("Collection").selectOption("papeterie");
  await expect(page).toHaveURL(/\/boutique\?category=papeterie&available=true$/);
  await expect(page.getByText("2 produits", { exact: true })).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText(["Marque-page Laiton", "Carnet Fleurs Pressées"]);

  await page.getByRole("link", { name: "Effacer tous les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.getByLabel("Collection")).toHaveValue("");
  await expect(page.getByLabel("Disponibilité")).toHaveValue("");
  await expect(page.locator("main article")).toHaveCount(7);
});

test("boutique : tri et paramètres d’URL relus au chargement, retour et avance navigateur", async ({ page }) => {
  await page.goto("/boutique?sort=price_asc");
  await expect(page.getByLabel("Trier par")).toHaveValue("price_asc");
  const headings = page.locator("main article h3");
  await expect(headings).toHaveText([
    "Marque-page Laiton",
    "Carnet Fleurs Pressées",
    "Coque Ondes Rose",
    "Tasse Matinale",
    "Bougie Coton",
    "Plateau en Grès",
    "Sac en Toile Douce",
  ]);

  await page.getByLabel("Trier par").selectOption("price_desc");
  await expect(page).toHaveURL(/\/boutique\?sort=price_desc$/);
  await expect(headings).toHaveText([
    "Sac en Toile Douce",
    "Plateau en Grès",
    "Bougie Coton",
    "Tasse Matinale",
    "Coque Ondes Rose",
    "Carnet Fleurs Pressées",
    "Marque-page Laiton",
  ]);

  await page.getByLabel("Trier par").selectOption("name_asc");
  await expect(page).toHaveURL(/\/boutique\?sort=name_asc$/);
  await expect(headings).toHaveText([
    "Bougie Coton",
    "Carnet Fleurs Pressées",
    "Coque Ondes Rose",
    "Marque-page Laiton",
    "Plateau en Grès",
    "Sac en Toile Douce",
    "Tasse Matinale",
  ]);

  await page.goto("/boutique?category=accessoires&sort=price_desc");
  await expect(page.getByLabel("Collection")).toHaveValue("accessoires");
  await expect(page.getByLabel("Trier par")).toHaveValue("price_desc");
  await expect(headings).toHaveText(["Sac en Toile Douce", "Coque Ondes Rose"]);

  await page.goto("/boutique");
  await page.getByLabel("Recherche").fill("carnet");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique\?q=carnet$/);
  await expect(page.locator("main article h3")).toHaveText(["Carnet Fleurs Pressées"]);

  await page.goBack();
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.getByLabel("Recherche")).toHaveValue("");
  await expect(page.locator("main article")).toHaveCount(7);

  await page.goForward();
  await expect(page).toHaveURL(/\/boutique\?q=carnet$/);
  await expect(page.getByLabel("Recherche")).toHaveValue("carnet");
  await expect(page.locator("main article h3")).toHaveText(["Carnet Fleurs Pressées"]);
});

test("boutique : validation des prix, plage d’URL invalide et état sans résultat", async ({ page }) => {
  await page.goto("/boutique");

  await page.getByLabel("Prix min. (DT)").fill("50");
  await page.getByLabel("Prix max. (DT)").fill("20");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Le prix minimum doit être inférieur ou égal au prix maximum.",
  );
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.getByLabel("Prix min. (DT)")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Prix min. (DT)").fill("abc");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Saisissez un montant valide en dinars (3 décimales maximum).",
  );

  await page.getByLabel("Prix min. (DT)").fill("50");
  await page.getByLabel("Prix max. (DT)").fill("60");
  await page.getByRole("button", { name: "Appliquer les filtres" }).click();
  await expect(page).toHaveURL(/\/boutique\?minPrice=50000&maxPrice=60000$/);
  await expect(page.getByText("1 produit", { exact: true })).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText(["Plateau en Grès"]);

  await page.goto("/boutique?minPrice=50000&maxPrice=20000");
  await expect(
    page.getByText("La plage de prix de ce lien était invalide et n’a pas été appliquée."),
  ).toBeVisible();
  await expect(page.getByLabel("Prix min. (DT)")).toHaveValue("");
  await expect(page.getByText("7 produits", { exact: true })).toBeVisible();
});

test("boutique : pagination au-delà de 24 produits", async ({ page, request }) => {
  await addProducts(request, 20);
  await page.goto("/boutique");

  await expect(page.locator("main article")).toHaveCount(24);
  await expect(page.getByText("Page 1 sur 2")).toBeVisible();
  const pagination = page.getByRole("navigation", { name: "Pagination" });
  await expect(pagination.locator('[aria-disabled="true"]')).toContainText("Précédent");

  const next = pagination.getByRole("link", { name: "Suivant" });
  await expect(next).toHaveAttribute("href", "/boutique?page=2");
  await next.click();
  await expect(page).toHaveURL(/\/boutique\?page=2$/);
  await expect(page.locator("main article")).toHaveCount(3);
  await expect(page.getByText("Page 2 sur 2")).toBeVisible();
  await expect(page.locator("main article h3")).toHaveText([
    "Article test 03",
    "Article test 02",
    "Article test 01",
  ]);
  await expect(pagination.getByRole("link", { name: "Précédent" })).toHaveAttribute("href", "/boutique");
  await expect(pagination.locator('[aria-disabled="true"]')).toContainText("Suivant");

  await pagination.getByRole("link", { name: "Précédent" }).click();
  await expect(page).toHaveURL(/\/boutique$/);
  await expect(page.locator("main article")).toHaveCount(24);
});

test("fiche produit : variantes, prix exacts, disponibilité et ajout au panier", async ({ page }) => {
  await page.goto("/produits/coque-ondes-rose");
  await expect(page.getByRole("heading", { level: 1, name: "Coque Ondes Rose" })).toBeVisible();
  const breadcrumb = page.getByRole("navigation", { name: "Fil d’Ariane" });
  await expect(breadcrumb).toContainText("Accueil");
  await expect(breadcrumb).toContainText("Accessoires");

  const standard = page.getByRole("button", { name: "Standard", exact: true });
  const large = page.getByRole("button", { name: "Grand format", exact: true });
  await expect(standard).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("selection-label")).toHaveText("Taille : Standard");
  await expect(page.getByTestId("variant-price")).toHaveText("29,900 DT");
  await expect(page.getByTestId("variant-availability")).toHaveText("En stock");

  await large.click();
  await expect(large).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("selection-label")).toHaveText("Taille : Grand format");
  await expect(page.getByTestId("variant-price")).toHaveText("34,900 DT");
  await expect(page.getByTestId("variant-availability")).toHaveText("Rupture de stock");
  await expect(page.getByRole("button", { name: "Ajouter au panier" })).toHaveCount(0);
  await expect(page.getByText(/Article en rupture de stock/)).toBeVisible();

  await standard.click();
  await page.getByLabel("Augmenter la quantité de Coque Ondes Rose").click();
  await expect(page.getByRole("spinbutton", { name: "Quantité de Coque Ondes Rose" })).toHaveValue("2");
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Ajouté au panier : 2 × Coque Ondes Rose (Taille : Standard).",
  );
  await expect(page.getByRole("link", { name: "Panier 2 articles" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("2");

  await page.getByRole("link", { name: "Voir le panier" }).click();
  await expect(page).toHaveURL(/\/panier$/);
  await expect(page.getByRole("heading", { name: "Articles du panier (2)" })).toBeVisible();
  await expect(page.getByText("29,900 DT l’unité")).toBeVisible();
  await expect(page.getByText("59,800 DT")).toHaveCount(2);
});

test("fiche produit : galerie multi-images et repli sans image", async ({ page }) => {
  await page.goto("/produits/carnet-fleurs-pressees");
  await expect(page.getByRole("heading", { level: 1, name: "Carnet Fleurs Pressées" })).toBeVisible();
  const first = page.getByAltText("Carnet Fleurs Pressées fermé, posé sur un tissu rose poudré");
  await expect(first).toBeVisible();
  await expect
    .poll(() => first.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);

  const gallery = page.getByRole("list", { name: "Galerie d’images" });
  await expect(gallery.getByRole("button")).toHaveCount(2);
  const secondButton = page.getByRole("button", { name: /Afficher l’image 2/ });
  await expect(secondButton).toHaveAttribute("aria-pressed", "false");
  await secondButton.click();
  await expect(secondButton).toHaveAttribute("aria-pressed", "true");

  const second = page.getByAltText("Détail de la couverture fleurie du carnet");
  await expect(second).toBeVisible();
  await expect
    .poll(() => second.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
});

test("produit inconnu, panne temporaire avec nouvelle tentative et nouveau produit sans visuel", async ({
  page,
  request,
}) => {
  const missing = await page.goto("/produits/produit-inconnu");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();

  await failNext(request, "product", { count: 2 });
  await page.goto("/produits/coque-ondes-rose");
  await expect(
    page.getByRole("heading", { name: "Produit momentanément indisponible" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Coque Ondes Rose" })).toBeVisible();

  await addProducts(request, 1);
  await page.goto("/boutique?sort=name_asc");
  await expect(page.locator("main article h3").first()).toHaveText("Article test 01");
  await page.locator('a[href="/produits/article-test-01"]').click();
  await expect(page.getByRole("heading", { level: 1, name: "Article test 01" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Visuel à venir pour Article test 01" }),
  ).toBeVisible();
  await expect(page.getByTestId("variant-price")).toHaveText("1,600 DT");
});
