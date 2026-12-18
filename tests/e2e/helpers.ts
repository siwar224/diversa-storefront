import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const FIXTURE_ORIGIN = "http://127.0.0.1:4100";
// Node's HTTP client needs a loopback address on hosts without wildcard localhost DNS.
export const SHOP_ORIGIN = "http://127.0.0.1:3000";

export const CART_STORAGE_KEY = "diversa-cart";
export const RECEIPT_STORAGE_KEY = "diversa:demo-receipt:v1";

export const IDS = {
  coqueStandard: "20000000-0000-4000-8000-000000000101",
  coqueLarge: "20000000-0000-4000-8000-000000000102",
  carnet: "20000000-0000-4000-8000-000000000201",
  tasseCreme: "20000000-0000-4000-8000-000000000301",
  tasseRose: "20000000-0000-4000-8000-000000000302",
  sac: "20000000-0000-4000-8000-000000000401",
  bougie: "20000000-0000-4000-8000-000000000501",
  plateau: "20000000-0000-4000-8000-000000000601",
  marquePage: "20000000-0000-4000-8000-000000000701",
  unknownVariant: "20000000-0000-4000-8000-000000000999",
  deliveryStandard: "40000000-0000-4000-8000-000000000001",
  deliveryExpress: "40000000-0000-4000-8000-000000000002",
  mediaCoque: "30000000-0000-4000-8000-000000000101",
  mediaCarnet1: "30000000-0000-4000-8000-000000000201",
  mediaCarnet2: "30000000-0000-4000-8000-000000000202",
  mediaUnknown: "30000000-0000-4000-8000-000000000999",
} as const;

export type CartSeedLine = { variantId: string; quantity: number };

export type FixtureFailureRoute =
  | "quote"
  | "order"
  | "products"
  | "product"
  | "categories"
  | "delivery-options"
  | "media";

export type FixtureOrder = {
  receipt: {
    orderNumber: string;
    isTest: boolean;
    status: string;
    currency: string;
    subtotalMillimes: number;
    shippingMillimes: number;
    totalMillimes: number;
    quoteFingerprint: string;
    createdAt: string;
    deliveryOption: { name: string; feeMillimes: number };
    items: {
      productName: string;
      variantLabel: string;
      quantity: number;
      unitPriceMillimes: number;
      lineTotalMillimes: number;
    }[];
  };
  contact: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    postalCode: string;
  };
  idempotencyKey: string;
};

export type FixtureRequest = {
  method: string;
  path: string;
  search: string;
  body: string | null;
  idempotencyKey: string | null;
  receivedCredentials: boolean;
  status: number;
};

export async function resetFixture(request: APIRequestContext): Promise<void> {
  const response = await request.post(`${FIXTURE_ORIGIN}/__fixture/reset`);
  expect(response.ok(), "réinitialisation de la fixture").toBeTruthy();
}

export async function fixtureControl(
  request: APIRequestContext,
  path: string,
  data: Record<string, unknown> = {},
): Promise<void> {
  const response = await request.post(`${FIXTURE_ORIGIN}${path}`, { data });
  expect(response.ok(), `contrôle fixture ${path} (${response.status()})`).toBeTruthy();
}

export function setPrice(
  request: APIRequestContext,
  variantId: string,
  priceMillimes: number,
): Promise<void> {
  return fixtureControl(request, "/__fixture/set-price", { variantId, priceMillimes });
}

export function setStock(
  request: APIRequestContext,
  variantId: string,
  stockQuantity: number,
): Promise<void> {
  return fixtureControl(request, "/__fixture/set-stock", { variantId, stockQuantity });
}

export function addProducts(request: APIRequestContext, count: number): Promise<void> {
  return fixtureControl(request, "/__fixture/add-products", { count });
}

export async function failNext(
  request: APIRequestContext,
  route: FixtureFailureRoute,
  options: { count?: number; mode?: "before-create-503" | "after-create-500" } = {},
): Promise<void> {
  await fixtureControl(request, "/__fixture/fail-next", { route, ...options });
}

export async function getFixtureOrders(request: APIRequestContext): Promise<FixtureOrder[]> {
  const response = await request.get(`${FIXTURE_ORIGIN}/__fixture/orders`);
  expect(response.ok()).toBeTruthy();
  const payload = (await response.json()) as { data: FixtureOrder[] };
  return payload.data;
}

export async function getFixtureRequests(request: APIRequestContext): Promise<FixtureRequest[]> {
  const response = await request.get(`${FIXTURE_ORIGIN}/__fixture/requests`);
  expect(response.ok()).toBeTruthy();
  const payload = (await response.json()) as { data: FixtureRequest[] };
  return payload.data;
}

export async function seedCart(
  page: Page,
  lines: CartSeedLine[],
  options: { version?: number } = {},
): Promise<void> {
  const value = JSON.stringify({
    state: { lines },
    version: options.version ?? 1,
  });
  await page.addInitScript(
    ({ key, raw }) => {
      window.localStorage.setItem(key, raw);
    },
    { key: CART_STORAGE_KEY, raw: value },
  );
}

export async function seedRawLocalStorage(page: Page, raw: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, value);
    },
    { key: CART_STORAGE_KEY, value: raw },
  );
}

export async function seedReceipt(page: Page, receipt: Record<string, unknown>): Promise<void> {
  const value = JSON.stringify(receipt);
  await page.addInitScript(
    ({ key, raw }) => {
      window.sessionStorage.setItem(key, raw);
    },
    { key: RECEIPT_STORAGE_KEY, raw: value },
  );
}

export async function readLocalStorage<T>(page: Page, key: string): Promise<T | null> {
  const raw = await page.evaluate((storageKey) => window.localStorage.getItem(storageKey), key);
  return raw === null ? null : (JSON.parse(raw) as T);
}

export async function readSessionStorage<T>(page: Page, key: string): Promise<T | null> {
  const raw = await page.evaluate((storageKey) => window.sessionStorage.getItem(storageKey), key);
  return raw === null ? null : (JSON.parse(raw) as T);
}

export const STANDARD_RECEIPT = {
  orderNumber: "DIV-0123456789AB",
  isTest: true,
  status: "PENDING",
  currency: "TND",
  subtotalMillimes: 54400,
  shippingMillimes: 7000,
  totalMillimes: 61400,
  quoteFingerprint: "b".repeat(64),
  createdAt: "2026-12-18T12:30:00.000Z",
  deliveryOption: { name: "Livraison standard (fictive)", feeMillimes: 7000 },
  items: [
    {
      productName: "Coque Ondes Rose",
      variantLabel: "Taille : Standard",
      quantity: 1,
      unitPriceMillimes: 29900,
      lineTotalMillimes: 29900,
    },
    {
      productName: "Carnet Fleurs Pressées",
      variantLabel: "Version standard",
      quantity: 1,
      unitPriceMillimes: 24500,
      lineTotalMillimes: 24500,
    },
  ],
};
