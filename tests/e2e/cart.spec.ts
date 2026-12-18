import { expect, test } from "@playwright/test";
import {
  CART_STORAGE_KEY,
  failNext,
  getFixtureRequests,
  IDS,
  readLocalStorage,
  resetFixture,
  seedCart,
  seedRawLocalStorage,
  setPrice,
  setStock,
} from "./helpers";

type StoredCart = {
  state: { lines: { variantId: string; quantity: number }[] };
  version: number;
};

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

test("panier : ajout depuis la fiche, persistance au rechargement et stockage minimal", async ({
  page,
  request,
}) => {
  await page.goto("/produits/tasse-matinale");
  await page.getByRole("button", { name: "Rose", exact: true }).click();
  await expect(page.getByTestId("selection-label")).toHaveText("Couleur : Rose");
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await page.getByRole("link", { name: "Voir le panier" }).click();

  await expect(page).toHaveURL(/\/panier$/);
  await expect(page.getByRole("heading", { name: "Articles du panier (1)" })).toBeVisible();
  await expect(page.getByText("Couleur : Rose")).toBeVisible();
  await expect(page.getByText("32,000 DT", { exact: true })).toHaveCount(2);

  const stored = await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY);
  expect(stored).toEqual({
    state: { lines: [{ variantId: IDS.tasseRose, quantity: 1 }] },
    version: 1,
  });
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), CART_STORAGE_KEY);
  expect(raw).not.toBeNull();
  expect(raw).not.toMatch(/tasse|rose|prix|price|contact|email|@/i);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Articles du panier (1)" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("1");
  await expect(page.getByText("32,000 DT", { exact: true })).toHaveCount(2);

  const requests = await getFixtureRequests(request);
  const quotes = requests.filter(
    (entry) => entry.method === "POST" && entry.path === "/api/v1/public/checkout/quote",
  );
  expect(quotes.length).toBeGreaterThan(0);
  for (const quote of quotes) {
    expect(quote.receivedCredentials).toBe(false);
    const body = JSON.parse(quote.body ?? "{}") as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["items"]);
    expect(body.items).toEqual([{ variantId: IDS.tasseRose, quantity: 1 }]);
  }
});

test("panier : quantités, totaux, retrait et vidage", async ({ page }) => {
  await seedCart(page, [
    { variantId: IDS.coqueStandard, quantity: 1 },
    { variantId: IDS.carnet, quantity: 2 },
  ]);
  await page.goto("/panier");

  await expect(page.getByRole("heading", { name: "Articles du panier (3)" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("3");
  await expect(page.getByText("78,900 DT", { exact: true })).toBeVisible();
  await expect(page.getByText("49,000 DT", { exact: true })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantité de Carnet Fleurs Pressées" })).toHaveValue(
    "2",
  );

  await page.getByRole("button", { name: "Augmenter la quantité de Coque Ondes Rose" }).click();
  await expect(page.getByRole("heading", { name: "Articles du panier (4)" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("4");
  await expect(page.getByText("108,800 DT", { exact: true })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantité de Coque Ondes Rose" })).toHaveValue("2");

  await page.getByRole("button", { name: "Retirer Carnet Fleurs Pressées du panier" }).click();
  await expect(page.getByRole("heading", { name: "Articles du panier (2)" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("2");
  await expect(page.getByText("59,800 DT", { exact: true })).toHaveCount(2);

  await page.getByRole("button", { name: "Retirer Coque Ondes Rose du panier" }).click();
  await expect(page.getByRole("heading", { name: "Votre panier est vide" })).toBeVisible();
  const headerNav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(headerNav.getByRole("link", { name: "Panier", exact: true })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Passer à la commande/ })).toHaveCount(0);
  await expect
    .poll(async () => (await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))?.state.lines)
    .toEqual([]);
});

test("panier : échec de vérification puis nouvelle tentative", async ({ page, request }) => {
  await seedCart(page, [{ variantId: IDS.coqueStandard, quantity: 1 }]);
  await failNext(request, "quote");
  await page.goto("/panier");

  await expect(page.getByRole("heading", { name: "Vérification du panier impossible" })).toBeVisible();
  await expect(page.getByText(/Le service est momentanément indisponible/)).toBeVisible();
  const recap = page.locator('aside[aria-labelledby="recap-titre"]');
  await expect(
    recap.getByRole("button", { name: "Passer à la commande (démonstration)" }),
  ).toBeDisabled();
  await expect(
    recap.getByRole("link", { name: "Passer à la commande (démonstration)" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Réessayer la vérification" }).click();
  await expect(page.getByText("29,900 DT", { exact: true })).toHaveCount(2);
  await expect(
    recap.getByRole("link", { name: "Passer à la commande (démonstration)" }),
  ).toHaveAttribute("href", "/commande");
  await expect(page.getByRole("heading", { name: "Vérification du panier impossible" })).toHaveCount(0);
});

test("panier : avertissement quand un prix a changé depuis la première vérification", async ({
  page,
  request,
}) => {
  await seedCart(page, [{ variantId: IDS.coqueStandard, quantity: 1 }]);
  await page.goto("/panier");
  await expect(page.getByText("29,900 DT", { exact: true })).toHaveCount(2);

  await setPrice(request, IDS.coqueStandard, 31500);
  await page.getByRole("button", { name: "Augmenter la quantité de Coque Ondes Rose" }).click();

  await expect(
    page.getByText(
      "Un ou plusieurs prix ont été mis à jour par la boutique. Le récapitulatif ci-dessous reflète les tarifs actuels.",
    ),
  ).toBeVisible();
  await expect(page.getByText("31,500 DT l’unité")).toBeVisible();
  await expect(page.getByText("63,000 DT", { exact: true })).toHaveCount(2);
  await expect(page.getByText("29,900 DT", { exact: true })).toHaveCount(0);
  const recap = page.locator('aside[aria-labelledby="recap-titre"]');
  await expect(
    recap.getByRole("link", { name: "Passer à la commande (démonstration)" }),
  ).toHaveAttribute("href", "/commande");
});

test("panier : stock insuffisant puis article retiré du catalogue bloquent la commande", async ({
  page,
  request,
}) => {
  await seedCart(page, [
    { variantId: IDS.coqueStandard, quantity: 3 },
    { variantId: IDS.carnet, quantity: 1 },
  ]);
  await setStock(request, IDS.coqueStandard, 2);
  await page.goto("/panier");

  await expect(page.getByRole("heading", { name: "Votre panier nécessite une modification" })).toBeVisible();
  await expect(
    page.getByText("Stock insuffisant pour la quantité demandée. Réduisez la quantité ou retirez l’article."),
  ).toHaveCount(2);
  const recap = page.locator('aside[aria-labelledby="recap-titre"]');
  await expect(
    recap.getByRole("button", { name: "Passer à la commande (démonstration)" }),
  ).toBeDisabled();
  await expect(page.getByText("24,500 DT", { exact: true })).toHaveCount(2);

  await page.getByRole("button", { name: "Diminuer la quantité de Coque Ondes Rose" }).click();
  await expect(page.getByRole("heading", { name: "Articles du panier (3)" })).toBeVisible();
  await expect(
    recap.getByRole("link", { name: "Passer à la commande (démonstration)" }),
  ).toHaveAttribute("href", "/commande");
  await expect(page.getByText("84,300 DT", { exact: true })).toBeVisible();
  await expect(page.getByText("Votre panier nécessite une modification")).toHaveCount(0);
});

test("panier : variante inconnue signalée puis retirée", async ({ page }) => {
  await seedCart(page, [{ variantId: IDS.unknownVariant, quantity: 1 }]);
  await page.goto("/panier");

  await expect(page.getByRole("link", { name: "Article indisponible" })).toHaveCount(0);
  await expect(page.getByText("Article indisponible", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Référence retirée du catalogue")).toBeVisible();
  await expect(
    page.getByText("Cet article n’est plus disponible. Retirez-le pour continuer."),
  ).toHaveCount(2);
  await expect(page.getByRole("spinbutton")).toHaveCount(0);
  const recap = page.locator('aside[aria-labelledby="recap-titre"]');
  await expect(
    recap.getByRole("button", { name: "Passer à la commande (démonstration)" }),
  ).toBeDisabled();

  await page.getByRole("button", { name: "Retirer Article indisponible du panier" }).click();
  await expect(page.getByRole("heading", { name: "Votre panier est vide" })).toBeVisible();
});

test("panier : migration v0 et nettoyage des données stockées", async ({ page }) => {
  const dirty = JSON.stringify({
    state: {
      items: [
        {
          variantId: IDS.coqueStandard,
          quantity: 2,
          priceMillimes: 1,
          name: "Coque Ondes Rose",
          contact: { email: "personne@example.invalid" },
        },
        { variantId: "pas-un-uuid", quantity: 4 },
        { variantId: IDS.carnet, quantity: 0 },
        { variantId: IDS.carnet, quantity: 1, note: "secret" },
      ],
    },
    version: 0,
  });
  await seedRawLocalStorage(page, dirty);
  await page.goto("/panier");

  await expect(page.getByRole("heading", { name: "Articles du panier (3)" })).toBeVisible();
  await expect(page.getByTestId("cart-count")).toHaveText("3");
  await expect(page.getByRole("link", { name: "Coque Ondes Rose" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Carnet Fleurs Pressées" })).toBeVisible();
  await expect(page.getByText("84,300 DT", { exact: true })).toBeVisible();

  await expect
    .poll(async () => readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))
    .toEqual({
      state: {
        lines: [
          { variantId: IDS.coqueStandard, quantity: 2 },
          { variantId: IDS.carnet, quantity: 1 },
        ],
      },
      version: 1,
    });
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), CART_STORAGE_KEY);
  expect(raw).not.toMatch(/personne|example\.invalid|secret|priceMillimes|name/i);
});
