import { expect, test } from "@playwright/test";
import { resetFixture } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`accueil sans débordement à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const response = await page.goto("/");

    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByText("Aperçu privé", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Les petits plaisirs du quotidien." })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();

    const hero = page.getByRole("img", { name: /Accessoires rose poudré/ });
    await expect.poll(() => hero.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.getByRole("link", { name: "Découvrir DIVERSA" }).click();
    await expect(page).toHaveURL(/#a-propos$/);
  });
}

test("page introuvable et retour à l’accueil", async ({ page }) => {
  expect((await page.goto("/absente"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  await page.getByRole("link", { name: "Retour à l’accueil" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("lectures publiques et frontière du proxy", async ({ request }) => {
  const origin = "http://127.0.0.1:3000";
  const products = origin + "/api/v1/public/products";
  const result = await request.get(products + "?q=coque", {
    headers: { Cookie: "private=fixture", Authorization: "Bearer fixture" },
  });

  expect(result.status()).toBe(200);
  expect(result.headers()["x-request-id"]).toBe("phase-1b-fixture");
  expect(result.headers()["set-cookie"]).toBeUndefined();
  expect(await result.json()).toEqual({
    path: "/api/v1/public/products",
    query: { q: "coque" },
    receivedCredentials: false,
  });

  for (const path of [
    "/api/v1/admin/products",
    "/api/auth/session",
    "/api/v1/public/auth/session",
    "/api/v1/public/orders/demo",
    "/api/v1/public/products%2Fcoque",
  ]) {
    expect((await request.get(origin + path)).status(), path).toBe(404);
  }

  expect((await request.post(products)).status()).toBe(405);
  expect((await request.get(products + "/redirect-fixture", { maxRedirects: 0 })).status()).toBe(502);
});
