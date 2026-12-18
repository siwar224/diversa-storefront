import { expect, test, type Page } from "@playwright/test";
import {
  CART_STORAGE_KEY,
  failNext,
  FIXTURE_ORIGIN,
  getFixtureOrders,
  getFixtureRequests,
  IDS,
  readLocalStorage,
  readSessionStorage,
  RECEIPT_STORAGE_KEY,
  resetFixture,
  seedCart,
  setPrice,
} from "./helpers";

const CONFIRM_LABEL = "Confirmer la commande de démonstration";

type StoredCart = {
  state: { lines: { variantId: string; quantity: number }[] };
  version: number;
};

async function openCheckout(page: Page, lines = [{ variantId: IDS.coqueStandard, quantity: 1 }]) {
  await seedCart(page, lines);
  await page.goto("/commande");
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();
}

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

test("commande de démonstration : parcours complet, reçu sûr et panier vidé après succès", async ({
  page,
  request,
}) => {
  const browserRequests: string[] = [];
  page.on("request", (networkRequest) => browserRequests.push(networkRequest.url()));

  await seedCart(page, [
    { variantId: IDS.coqueStandard, quantity: 1 },
    { variantId: IDS.carnet, quantity: 1 },
  ]);
  await page.goto("/commande");

  await expect(page.getByRole("heading", { level: 1, name: "Finaliser la démonstration" })).toBeVisible();
  await expect(page.getByRole("note", { name: "Avertissement de simulation" })).toContainText(
    "Ceci est une commande de démonstration.",
  );
  await expect(page.getByLabel("Nom complet (fictif)")).toHaveValue("Camille Démo");
  await expect(page.getByLabel("E-mail (fictif)")).toHaveValue("camille.demo@example.invalid");
  await expect(page.getByLabel("Téléphone (fictif)")).toHaveValue("+216 00 000 000");
  await expect(page.getByLabel("Adresse (fictive)")).toHaveValue("12 rue des Exemples");
  await expect(page.getByLabel("Ville (fictive)")).toHaveValue("Tunis");
  await expect(page.getByLabel("Code postal (fictif)")).toHaveValue("1000");

  await expect(page.getByRole("radio", { name: /Livraison standard/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Livraison express/ })).not.toBeChecked();
  await expect(page.getByTestId("checkout-subtotal")).toHaveText("54,400 DT");
  await expect(page.getByTestId("checkout-shipping")).toHaveText("7,000 DT");
  await expect(page.getByTestId("checkout-total")).toHaveText("61,400 DT");
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Votre commande de démonstration est enregistrée." }),
  ).toBeVisible();

  const orderNumber = (await page.getByTestId("order-number").textContent())?.trim() ?? "";
  expect(orderNumber).toMatch(/^DIV-[0-9A-F]{12}$/);
  await expect(page.getByTestId("order-total")).toHaveText("61,400 DT");
  await expect(page.getByText("Coque Ondes Rose")).toBeVisible();
  await expect(page.getByText("Carnet Fleurs Pressées")).toBeVisible();
  await expect(page.getByText("Livraison · Livraison standard (fictive)")).toBeVisible();
  await expect(page.getByText("Camille Démo")).toHaveCount(0);
  await expect(page.getByText("camille.demo@example.invalid")).toHaveCount(0);
  await expect(page.getByText("12 rue des Exemples")).toHaveCount(0);
  await expect(page.getByTestId("cart-count")).toHaveCount(0);
  expect(page.url()).not.toMatch(/Camille|example\.invalid|@/);

  await expect
    .poll(async () => (await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))?.state.lines)
    .toEqual([]);
  const storedReceipt = await readSessionStorage<{
    orderNumber: string;
    totalMillimes: number;
    isTest: boolean;
    status: string;
    items: { productName: string }[];
    contact?: unknown;
  }>(page, RECEIPT_STORAGE_KEY);
  expect(storedReceipt).toMatchObject({
    orderNumber,
    totalMillimes: 61400,
    isTest: true,
    status: "PENDING",
  });
  expect(storedReceipt?.items.map((item) => item.productName).sort()).toEqual([
    "Carnet Fleurs Pressées",
    "Coque Ondes Rose",
  ]);
  expect(storedReceipt).not.toHaveProperty("contact");

  const receiptRaw = await page.evaluate(
    (key) => window.sessionStorage.getItem(key),
    RECEIPT_STORAGE_KEY,
  );
  const cartRaw = await page.evaluate((key) => window.localStorage.getItem(key), CART_STORAGE_KEY);
  for (const raw of [receiptRaw ?? "", cartRaw ?? ""]) {
    expect(raw).not.toContain("Camille");
    expect(raw).not.toContain("example.invalid");
    expect(raw).not.toContain("12 rue des Exemples");
  }

  const orders = await getFixtureOrders(request);
  expect(orders).toHaveLength(1);
  const order = orders[0];
  expect(order.receipt.orderNumber).toBe(orderNumber);
  expect(order.receipt.isTest).toBe(true);
  expect(order.receipt.status).toBe("PENDING");
  expect(order.receipt.totalMillimes).toBe(61400);
  expect(order.receipt.quoteFingerprint).toMatch(/^[a-f0-9]{64}$/);
  expect(order.idempotencyKey).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
  expect(order.contact.email).toBe("camille.demo@example.invalid");

  const fixtureRequests = await getFixtureRequests(request);
  const orderRequest = fixtureRequests.find(
    (entry) => entry.method === "POST" && entry.path === "/api/v1/public/orders/demo",
  );
  expect(orderRequest?.idempotencyKey).toBe(order.idempotencyKey);
  expect(orderRequest?.receivedCredentials).toBe(false);
  const orderBody = JSON.parse(orderRequest?.body ?? "{}") as Record<string, unknown>;
  expect(Object.keys(orderBody).sort()).toEqual([
    "contact",
    "deliveryOptionId",
    "items",
    "quoteFingerprint",
  ]);
  expect(orderBody.deliveryOptionId).toBe(IDS.deliveryStandard);
  expect(orderBody.quoteFingerprint).toBe(order.receipt.quoteFingerprint);
  expect(browserRequests.filter((url) => /pay|stripe|paypal/i.test(url))).toEqual([]);

  await page.reload();
  await expect(page.getByTestId("order-number")).toHaveText(orderNumber);
  await expect(page.getByTestId("order-total")).toHaveText("61,400 DT");
});

test("commande : panier vide, confirmation vide et options de livraison indisponibles", async ({
  page,
  request,
}) => {
  await failNext(request, "delivery-options");
  await page.goto("/commande");
  await expect(
    page.getByRole("heading", { name: "Options de livraison indisponibles" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Votre panier est vide" })).toBeVisible();
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toHaveCount(0);

  await page.goto("/commande/confirmation");
  await expect(page.getByRole("heading", { level: 1, name: "Aucune commande récente" })).toBeVisible();
  const browse = page.getByRole("link", { name: "Découvrir la boutique" });
  await expect(browse).toHaveAttribute("href", "/boutique");
  await browse.click();
  await expect(page).toHaveURL(/\/boutique$/);
});

test("commande : le choix de livraison met à jour le total et un prix modifié exige une reconfirmation", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  await expect(page.getByTestId("checkout-total")).toHaveText("36,900 DT");

  await setPrice(request, IDS.coqueStandard, 31900);
  await page.getByRole("radio", { name: /Livraison express/ }).check();

  await expect(page.getByText("Le récapitulatif a changé")).toBeVisible();
  await expect(page.getByTestId("checkout-subtotal")).toHaveText("31,900 DT");
  await expect(page.getByTestId("checkout-shipping")).toHaveText("12,000 DT");
  await expect(page.getByTestId("checkout-total")).toHaveText("43,900 DT");
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Livraison express/ })).toBeChecked();

  await page.getByRole("button", { name: "J’accepte le nouveau récapitulatif" }).click();
  await expect(page.getByText("Le récapitulatif a changé")).toHaveCount(0);
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(page.getByTestId("order-total")).toHaveText("43,900 DT");

  const orders = await getFixtureOrders(request);
  expect(orders).toHaveLength(1);
  expect(orders[0].receipt.totalMillimes).toBe(43900);
  expect(orders[0].receipt.deliveryOption.name).toBe("Livraison express (fictive)");
});

test("commande : un prix modifié avant l’envoi déclenche un nouveau devis et bloque l’envoi", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  await expect(page.getByTestId("checkout-total")).toHaveText("36,900 DT");

  await setPrice(request, IDS.coqueStandard, 30900);
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();

  await expect(page).toHaveURL(/\/commande$/);
  await expect(page.getByText("Le récapitulatif a changé")).toBeVisible();
  await expect(
    page.getByText(
      "Les prix, le stock ou la livraison ont changé. Vérifiez le nouveau récapitulatif avant de confirmer.",
    ),
  ).toBeVisible();
  await expect(page.getByTestId("checkout-total")).toHaveText("37,900 DT");
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeDisabled();
  expect(await getFixtureOrders(request)).toHaveLength(0);
  const beforeOrders = (await getFixtureRequests(request)).filter(
    (entry) => entry.method === "POST" && entry.path === "/api/v1/public/orders/demo",
  );
  expect(beforeOrders).toHaveLength(0);

  await page.getByRole("button", { name: "J’accepte le nouveau récapitulatif" }).click();
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(page.getByTestId("order-total")).toHaveText("37,900 DT");
  expect(await getFixtureOrders(request)).toHaveLength(1);
});

test("commande : un conflit QUOTE_CHANGED côté serveur recharge le récapitulatif puis permet de confirmer", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  await expect(page.getByTestId("checkout-total")).toHaveText("36,900 DT");

  let mutated = false;
  await page.route("**/api/v1/public/orders/demo", async (route) => {
    if (!mutated) {
      mutated = true;
      const response = await request.post(`${FIXTURE_ORIGIN}/__fixture/set-price`, {
        data: { variantId: IDS.coqueStandard, priceMillimes: 30900 },
      });
      expect(response.ok()).toBeTruthy();
    }
    await route.continue();
  });

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();

  await expect(page).toHaveURL(/\/commande$/);
  await expect(page.getByText("Le récapitulatif a changé")).toBeVisible();
  await expect(
    page.getByText(
      "Les prix, le stock ou la livraison ont changé. Vérifiez le nouveau récapitulatif avant de confirmer.",
    ),
  ).toBeVisible();
  await expect(page.getByTestId("checkout-total")).toHaveText("37,900 DT");
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeDisabled();
  expect(await getFixtureOrders(request)).toHaveLength(0);
  await expect
    .poll(async () => (await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))?.state.lines)
    .toEqual([{ variantId: IDS.coqueStandard, quantity: 1 }]);

  await page.getByRole("button", { name: "J’accepte le nouveau récapitulatif" }).click();
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(page.getByTestId("order-total")).toHaveText("37,900 DT");

  const orders = await getFixtureOrders(request);
  expect(orders).toHaveLength(1);
  expect(orders[0].receipt.totalMillimes).toBe(37900);
  const orderRequests = (await getFixtureRequests(request)).filter(
    (entry) => entry.method === "POST" && entry.path === "/api/v1/public/orders/demo",
  );
  expect(orderRequests.map((entry) => entry.status)).toEqual([409, 201]);
  expect(orderRequests[0].idempotencyKey).not.toBe(orderRequests[1].idempotencyKey);
});

test("commande : validation des coordonnées fictives sans aucun envoi", async ({ page, request }) => {
  await openCheckout(page);

  await page.getByLabel("Nom complet (fictif)").fill("");
  await page.getByLabel("E-mail (fictif)").fill("pas-un-email");
  await page.getByLabel("Téléphone (fictif)").fill("abcdef");
  await page.getByLabel("Code postal (fictif)").fill("!!!!");
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();

  await expect(page.locator("#contact-fullName-error")).toHaveText(
    "Indiquez au moins 2 caractères pour le nom fictif.",
  );
  await expect(page.locator("#contact-email-error")).toHaveText("Adresse e-mail invalide.");
  await expect(page.locator("#contact-phone-error")).toHaveText(
    "Chiffres, espaces et + ( ) . - uniquement.",
  );
  await expect(page.locator("#contact-postalCode-error")).toHaveText(
    "Lettres, chiffres, espaces et tirets uniquement.",
  );
  await expect(page.getByLabel("E-mail (fictif)")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("E-mail (fictif)")).toHaveAttribute(
    "aria-describedby",
    "contact-email-error",
  );
  await expect(page).toHaveURL(/\/commande$/);
  const requestsBefore = await getFixtureRequests(request);
  expect(
    requestsBefore.filter(
      (entry) => entry.method === "POST" && entry.path === "/api/v1/public/orders/demo",
    ),
  ).toHaveLength(0);

  await page.getByLabel("Nom complet (fictif)").fill("Camille Démo");
  await page.getByLabel("E-mail (fictif)").fill("camille.demo@example.invalid");
  await page.getByLabel("Téléphone (fictif)").fill("+216 00 000 000");
  await page.getByLabel("Code postal (fictif)").fill("1000");
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
});

test("commande : échec réseau conserve le panier et réutilise la même clé d’idempotence", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  await expect(page.getByTestId("checkout-total")).toHaveText("36,900 DT");

  const keys: string[] = [];
  let mode: "abort" | "continue" = "abort";
  await page.route("**/api/v1/public/orders/demo", async (route) => {
    keys.push(route.request().headers()["idempotency-key"] ?? "");
    if (mode === "abort") {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(
    page.getByText("Impossible de joindre la boutique. Vérifiez votre connexion puis réessayez."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/commande$/);
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();
  await expect
    .poll(async () => (await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))?.state.lines)
    .toEqual([{ variantId: IDS.coqueStandard, quantity: 1 }]);
  expect(await getFixtureOrders(request)).toHaveLength(0);

  mode = "continue";
  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(page.getByTestId("order-total")).toHaveText("36,900 DT");

  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
  expect(keys[1]).toBe(keys[0]);
  const orders = await getFixtureOrders(request);
  expect(orders).toHaveLength(1);
  expect(orders[0].idempotencyKey).toBe(keys[0]);
});

test("commande : réponse perdue après création, le nouvel essai rejoue la même commande sans doublon", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  await failNext(request, "order", { mode: "after-create-500" });

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(
    page.getByText(
      "Le service est momentanément indisponible. Votre panier est conservé, vous pouvez réessayer.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/commande$/);
  await expect(page.getByRole("button", { name: CONFIRM_LABEL })).toBeEnabled();
  const ordersAfterFailure = await getFixtureOrders(request);
  expect(ordersAfterFailure).toHaveLength(1);
  const orderNumber = ordersAfterFailure[0].receipt.orderNumber;

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  await expect(page.getByTestId("order-number")).toHaveText(orderNumber);
  await expect(page.getByTestId("order-total")).toHaveText("36,900 DT");

  const ordersAfterRetry = await getFixtureOrders(request);
  expect(ordersAfterRetry).toHaveLength(1);
  const orderRequests = (await getFixtureRequests(request)).filter(
    (entry) => entry.method === "POST" && entry.path === "/api/v1/public/orders/demo",
  );
  expect(orderRequests.map((entry) => entry.status)).toEqual([500, 200]);
  expect(orderRequests[0].idempotencyKey).toBe(orderRequests[1].idempotencyKey);
});

test("commande : double clic protégé, une seule commande est envoyée", async ({ page, request }) => {
  await openCheckout(page);
  expect(await getFixtureOrders(request)).toHaveLength(0);
  let orderRequestsSeen = 0;
  await page.route("**/api/v1/public/orders/demo", async (route) => {
    orderRequestsSeen += 1;
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });

  const button = page.getByRole("button", { name: CONFIRM_LABEL });
  await button.evaluate((node) => {
    const element = node as HTMLButtonElement;
    element.click();
    element.click();
  });

  await expect(page).toHaveURL(/\/commande\/confirmation$/, { timeout: 15_000 });
  expect(orderRequestsSeen).toBe(1);
  expect(await getFixtureOrders(request)).toHaveLength(1);
});

test("commande : conflit d’idempotence signalé, nouvelle clé au nouvel essai", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  const keys: string[] = [];
  let intercepted = false;
  await page.route("**/api/v1/public/orders/demo", async (route) => {
    keys.push(route.request().headers()["idempotency-key"] ?? "");
    if (!intercepted) {
      intercepted = true;
      await route.fulfill({
        status: 409,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "IDEMPOTENCY_CONFLICT",
            message: "Conflit d’idempotence.",
            requestId: "test",
            fieldErrors: [],
          },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(
    page.getByText(
      "Cette commande a déjà été envoyée avec des informations différentes. Vérifiez votre panier puis réessayez.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/commande$/);
  expect(await getFixtureOrders(request)).toHaveLength(0);

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  expect(keys).toHaveLength(2);
  expect(keys[1]).not.toBe(keys[0]);
  const orders = await getFixtureOrders(request);
  expect(orders).toHaveLength(1);
  expect(orders[0].idempotencyKey).toBe(keys[1]);
});

test("commande : erreurs de champ serveur INVALID_INPUT associées aux champs concernés", async ({
  page,
  request,
}) => {
  await openCheckout(page);
  let intercepted = false;
  await page.route("**/api/v1/public/orders/demo", async (route) => {
    if (!intercepted) {
      intercepted = true;
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "INVALID_INPUT",
            message: "Requête invalide.",
            requestId: "test",
            fieldErrors: [
              { field: "contact.email", code: "invalid_format" },
              { field: "contact.phone", code: "invalid_format" },
            ],
          },
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(
    page.getByText(
      "Certaines informations ont été refusées par la boutique. Corrigez les champs signalés.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Valeur refusée par la boutique. Vérifiez ce champ.")).toHaveCount(2);
  await expect(page.getByLabel("E-mail (fictif)")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Téléphone (fictif)")).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/commande$/);
  await expect
    .poll(async () => (await readLocalStorage<StoredCart>(page, CART_STORAGE_KEY))?.state.lines)
    .toEqual([{ variantId: IDS.coqueStandard, quantity: 1 }]);
  expect(await getFixtureOrders(request)).toHaveLength(0);

  await page.getByRole("button", { name: CONFIRM_LABEL }).click();
  await expect(page).toHaveURL(/\/commande\/confirmation$/);
  expect(await getFixtureOrders(request)).toHaveLength(1);
});
