import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  IDS,
  resetFixture,
  seedCart,
  seedReceipt,
  STANDARD_RECEIPT,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

test("accessibilité : aucune violation axe sur les parcours clés", async ({ page }) => {
  test.setTimeout(120_000);
  await seedCart(page, [
    { variantId: IDS.coqueStandard, quantity: 1 },
    { variantId: IDS.carnet, quantity: 2 },
  ]);
  await seedReceipt(page, STANDARD_RECEIPT);

  const pages: { path: string; ready: (target: Page) => Promise<void> }[] = [
    {
      path: "/",
      ready: async (target) => {
        await expect(target.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(
          target.locator('section[aria-labelledby="selection-titre"]').locator("article"),
        ).toHaveCount(4);
      },
    },
    {
      path: "/boutique",
      ready: async (target) => {
        await expect(target.getByText("7 produits", { exact: true })).toBeVisible();
      },
    },
    {
      path: "/collections",
      ready: async (target) => {
        await expect(target.locator("main article")).toHaveCount(4);
      },
    },
    {
      path: "/collections/accessoires",
      ready: async (target) => {
        await expect(target.locator("main article")).toHaveCount(2);
      },
    },
    {
      path: "/produits/coque-ondes-rose",
      ready: async (target) => {
        await expect(target.getByTestId("variant-price")).toHaveText("29,900 DT");
      },
    },
    {
      path: "/panier",
      ready: async (target) => {
        await expect(target.getByText("78,900 DT", { exact: true })).toBeVisible();
      },
    },
    {
      path: "/commande",
      ready: async (target) => {
        await expect(
          target.getByRole("button", { name: "Confirmer la commande de démonstration" }),
        ).toBeEnabled();
      },
    },
    {
      path: "/commande/confirmation",
      ready: async (target) => {
        await expect(target.getByTestId("order-number")).toHaveText("DIV-0123456789AB");
      },
    },
  ];

  for (const entry of pages) {
    await page.goto(entry.path);
    await entry.ready(page);
    const results = await new AxeBuilder({ page }).analyze();
    expect.soft(
      results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target.join(" ")),
      })),
      `violations axe sur ${entry.path}`,
    ).toEqual([]);
  }
});

test("responsive : aucun débordement horizontal de 320 à 1440 px", async ({ page }) => {
  test.setTimeout(180_000);
  await seedCart(page, [
    { variantId: IDS.coqueStandard, quantity: 1 },
    { variantId: IDS.carnet, quantity: 2 },
  ]);
  await seedReceipt(page, STANDARD_RECEIPT);

  const routes: { path: string; ready: (target: Page) => Promise<void> }[] = [
    {
      path: "/boutique",
      ready: async (target) => {
        await expect(target.getByText("7 produits", { exact: true })).toBeVisible();
      },
    },
    {
      path: "/produits/coque-ondes-rose",
      ready: async (target) => {
        await expect(target.getByTestId("variant-price")).toHaveText("29,900 DT");
      },
    },
    {
      path: "/panier",
      ready: async (target) => {
        await expect(target.getByText("78,900 DT", { exact: true })).toBeVisible();
      },
    },
    {
      path: "/commande",
      ready: async (target) => {
        await expect(target.getByTestId("checkout-total")).toHaveText("85,900 DT");
        await expect(
          target.getByRole("button", { name: "Confirmer la commande de démonstration" }),
        ).toBeEnabled();
      },
    },
    {
      path: "/commande/confirmation",
      ready: async (target) => {
        await expect(target.getByTestId("order-number")).toHaveText("DIV-0123456789AB");
      },
    },
  ];

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of routes) {
      await page.goto(route.path);
      await route.ready(page);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(metrics.scrollWidth, `${route.path} à ${width} px`).toBe(width);
      expect(metrics.clientWidth, `${route.path} à ${width} px`).toBe(width);
    }
  }
});

test("clavier : variantes et ajout au panier accessibles sans souris", async ({ page }) => {
  await page.goto("/produits/coque-ondes-rose");
  const standard = page.getByRole("button", { name: "Standard", exact: true });
  const large = page.getByRole("button", { name: "Grand format", exact: true });
  const add = page.getByRole("button", { name: "Ajouter au panier" });

  await standard.focus();
  await page.keyboard.press("Tab");
  await expect(large).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(large).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("variant-availability")).toHaveText("Rupture de stock");
  await expect(add).toHaveCount(0);

  await page.keyboard.press("Shift+Tab");
  await expect(standard).toBeFocused();
  await page.keyboard.press("Space");
  await expect(standard).toHaveAttribute("aria-pressed", "true");
  await expect(add).toBeVisible();
  await expect(page.getByTestId("variant-price")).toHaveText("29,900 DT");
});
