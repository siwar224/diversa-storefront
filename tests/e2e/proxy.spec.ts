import { expect, test } from "@playwright/test";
import { failNext, IDS, resetFixture, SHOP_ORIGIN } from "./helpers";

const JSON_HEADERS = { "Content-Type": "application/json" };

test.beforeEach(async ({ request }) => {
  await resetFixture(request);
});

test("proxy public : lectures, médias et en-têtes de sécurité", async ({ request }) => {
  const categories = await request.get(`${SHOP_ORIGIN}/api/v1/public/categories`);
  expect(categories.status()).toBe(200);
  expect(categories.headers()["cache-control"]).toBe("no-store");
  expect(categories.headers()["x-request-id"]).toBe("fixture-request-id");
  expect(categories.headers()["set-cookie"]).toBeUndefined();
  expect(categories.headers()["content-type"]).toContain("application/json");
  const categoryPayload = (await categories.json()) as { data: { slug: string }[] };
  expect(categoryPayload.data.map((category) => category.slug)).toEqual([
    "accessoires",
    "papeterie",
    "cuisine-table",
    "maison",
  ]);

  const products = await request.get(
    `${SHOP_ORIGIN}/api/v1/public/products?page=1&limit=24&category=accessoires&sort=price_desc`,
  );
  expect(products.status()).toBe(200);
  expect(products.headers()["cache-control"]).toBe("no-store");
  const page = (await products.json()) as {
    data: { slug: string }[];
    meta: { total: number; page: number; limit: number };
  };
  expect(page.meta).toEqual({ total: 2, page: 1, limit: 24 });
  expect(page.data.map((product) => product.slug)).toEqual(["sac-toile-douce", "coque-ondes-rose"]);

  const product = await request.get(`${SHOP_ORIGIN}/api/v1/public/products/coque-ondes-rose`);
  expect(product.status()).toBe(200);
  expect(((await product.json()) as { data: { id: string } }).data.id).toBe(
    "11111111-1111-4111-8111-111111111101",
  );

  const missing = await request.get(`${SHOP_ORIGIN}/api/v1/public/products/produit-inconnu`);
  expect(missing.status()).toBe(404);
  expect(missing.headers()["cache-control"]).toBe("no-store");
  expect(((await missing.json()) as { error: { code: string } }).error.code).toBe("NOT_FOUND");

  const delivery = await request.get(`${SHOP_ORIGIN}/api/v1/public/delivery-options`);
  expect(delivery.status()).toBe(200);
  const deliveryPayload = (await delivery.json()) as {
    data: { id: string; feeMillimes: number }[];
  };
  expect(deliveryPayload.data).toEqual([
    { id: IDS.deliveryStandard, name: "Livraison standard (fictive)", feeMillimes: 7000 },
    { id: IDS.deliveryExpress, name: "Livraison express (fictive)", feeMillimes: 12000 },
  ]);

  const media = await request.get(`${SHOP_ORIGIN}/api/v1/public/media/${IDS.mediaCoque}`);
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toContain("image/webp");
  expect(media.headers()["cache-control"]).toBe("private, max-age=300");
  expect(media.headers()["set-cookie"]).toBeUndefined();
  const bytes = await media.body();
  expect(bytes.length).toBeGreaterThan(1000);
  expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");

  const missingMedia = await request.get(`${SHOP_ORIGIN}/api/v1/public/media/${IDS.mediaUnknown}`);
  expect(missingMedia.status()).toBe(404);
  expect(((await missingMedia.json()) as { error: { code: string } }).error.code).toBe("NOT_FOUND");
});

test("proxy public : pannes et erreurs amont transmises en JSON", async ({ request }) => {
  await failNext(request, "products");
  const failure = await request.get(`${SHOP_ORIGIN}/api/v1/public/products?page=1&limit=24`);
  expect(failure.status()).toBe(503);
  expect(failure.headers()["cache-control"]).toBe("no-store");
  expect(failure.headers()["x-request-id"]).toBe("fixture-request-id");
  const payload = (await failure.json()) as { error: { code: string; fieldErrors: unknown[] } };
  expect(payload.error.code).toBe("INTERNAL_ERROR");
  expect(payload.error.fieldErrors).toEqual([]);
});

test("proxy public : devis strict, types de contenu et taille limitée", async ({ request }) => {
  const quoteUrl = `${SHOP_ORIGIN}/api/v1/public/checkout/quote`;
  const quote = await request.post(quoteUrl, {
    headers: JSON_HEADERS,
    data: {
      items: [{ variantId: IDS.coqueStandard, quantity: 1 }],
      deliveryOptionId: IDS.deliveryStandard,
    },
  });
  expect(quote.status()).toBe(200);
  expect(quote.headers()["cache-control"]).toBe("no-store");
  expect(quote.headers()["set-cookie"]).toBeUndefined();
  const quoteBody = (await quote.json()) as {
    data: {
      valid: boolean;
      subtotalMillimes: number;
      shippingMillimes: number;
      totalMillimes: number;
      fingerprint: string;
    };
  };
  expect(quoteBody.data).toMatchObject({
    valid: true,
    subtotalMillimes: 29900,
    shippingMillimes: 7000,
    totalMillimes: 36900,
  });
  expect(quoteBody.data.fingerprint).toMatch(/^[a-f0-9]{64}$/);

  const unsupported = await request.post(quoteUrl, {
    headers: { "Content-Type": "text/plain" },
    data: JSON.stringify({ items: [] }),
  });
  expect(unsupported.status()).toBe(415);
  expect(((await unsupported.json()) as { error: { code: string } }).error.code).toBe(
    "UNSUPPORTED_MEDIA",
  );

  const malformed = await request.post(quoteUrl, {
    headers: JSON_HEADERS,
    data: '{"items":',
  });
  expect(malformed.status()).toBe(400);
  expect(((await malformed.json()) as { error: { code: string } }).error.code).toBe("INVALID_INPUT");

  const tooLarge = await request.post(quoteUrl, {
    headers: JSON_HEADERS,
    data: JSON.stringify({ items: [], padding: "x".repeat(33_000) }),
  });
  expect(tooLarge.status()).toBe(413);
  expect(tooLarge.headers()["cache-control"]).toBe("no-store");
  expect(((await tooLarge.json()) as { error: { code: string } }).error.code).toBe("TOO_LARGE");

  const invalidQuote = await request.post(quoteUrl, {
    headers: JSON_HEADERS,
    data: { items: [{ variantId: IDS.unknownVariant, quantity: 1 }] },
  });
  expect(invalidQuote.status()).toBe(200);
  const invalidBody = (await invalidQuote.json()) as {
    data: { valid: boolean; fingerprint: string | null; issues: { code: string }[] };
  };
  expect(invalidBody.data.valid).toBe(false);
  expect(invalidBody.data.fingerprint).toBeNull();
  expect(invalidBody.data.issues).toEqual([{ variantId: IDS.unknownVariant, code: "UNAVAILABLE" }]);
});

test("proxy public : commande de démonstration, clé d’idempotence et routes refusées", async ({
  request,
}) => {
  const orderUrl = `${SHOP_ORIGIN}/api/v1/public/orders/demo`;
  const missingKey = await request.post(orderUrl, { headers: JSON_HEADERS, data: {} });
  expect(missingKey.status()).toBe(400);
  expect(((await missingKey.json()) as { error: { code: string } }).error.code).toBe("INVALID_INPUT");

  const shortKey = await request.post(orderUrl, {
    headers: { ...JSON_HEADERS, "Idempotency-Key": "trop-courte" },
    data: {},
  });
  expect(shortKey.status()).toBe(400);

  const key = "proxytestkey_0123456789";
  const invalidBody = await request.post(orderUrl, {
    headers: { ...JSON_HEADERS, "Idempotency-Key": key },
    data: {},
  });
  expect(invalidBody.status()).toBe(400);
  const envelope = (await invalidBody.json()) as {
    error: { code: string; fieldErrors: { field: string; code: string }[] };
  };
  expect(envelope.error.code).toBe("INVALID_INPUT");
  expect(envelope.error.fieldErrors.length).toBeGreaterThan(0);

  expect((await request.get(`${SHOP_ORIGIN}/api/v1/public/orders/demo`)).status()).toBe(404);
  expect((await request.get(`${SHOP_ORIGIN}/api/v1/public/checkout/quote`)).status()).toBe(404);
  expect((await request.get(`${SHOP_ORIGIN}/api/v1/public/media/pas-un-uuid`)).status()).toBe(404);
  expect((await request.get(`${SHOP_ORIGIN}/api/v1/public/inconnue`)).status()).toBe(404);
  expect((await request.get(`${SHOP_ORIGIN}/api/v1/public/products/a/b`)).status()).toBe(404);

  const postProducts = await request.post(`${SHOP_ORIGIN}/api/v1/public/products`, {
    headers: JSON_HEADERS,
    data: {},
  });
  expect(postProducts.status()).toBe(405);
  expect(postProducts.headers()["allow"]).toBe("GET");
  expect(((await postProducts.json()) as { error: { code: string } }).error.code).toBe(
    "METHOD_NOT_ALLOWED",
  );

  const postCategories = await request.post(`${SHOP_ORIGIN}/api/v1/public/categories`, {
    headers: JSON_HEADERS,
    data: {},
  });
  expect(postCategories.status()).toBe(405);
  expect(postCategories.headers()["allow"]).toBe("GET");

  const postQuoteText = await request.post(`${SHOP_ORIGIN}/api/v1/public/checkout/quote`, {
    headers: { "Content-Type": "text/plain" },
    data: "{}",
  });
  expect(postQuoteText.status()).toBe(415);
});
