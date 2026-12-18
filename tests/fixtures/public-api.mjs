import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(join(here, "catalog.json"), "utf8"));
const heroBytes = readFileSync(join(here, "../../public/brand/hero.webp"));
const PREVIEW_MEDIA_KEY =
  process.env.PREVIEW_MEDIA_KEY ?? "test-preview-media-key-0123456789abcdef";
const PORT = Number(process.env.FIXTURE_PORT ?? 4100);

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]{1,160}(?:-[a-z0-9]{1,160})*$/;
const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const SORTS = new Set(["newest", "price_asc", "price_desc", "name_asc"]);
const FAILURE_ROUTES = new Set([
  "quote",
  "order",
  "products",
  "product",
  "categories",
  "delivery-options",
  "media",
]);

// ---------------------------------------------------------------------------
// État mutable de la fixture (réinitialisé par POST /__fixture/reset)
// ---------------------------------------------------------------------------

function createState() {
  const products = structuredClone(catalog.products);
  const variants = new Map();
  for (const product of products) {
    for (const variant of product.variants) {
      variants.set(variant.id, { variant, product });
    }
  }
  const categories = structuredClone(catalog.categories);
  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
  const deliveryOptions = structuredClone(catalog.deliveryOptions).filter(
    (option) => option.enabled !== false,
  );
  const mediaIds = new Set();
  for (const category of categories) {
    if (category.imageId) mediaIds.add(category.imageId);
  }
  for (const product of products) {
    for (const image of product.images) mediaIds.add(image.id);
  }

  return {
    products,
    variants,
    categories,
    categoryBySlug,
    deliveryOptions,
    mediaIds,
    orders: [],
    ordersByKey: new Map(),
    requests: [],
    failNext: {
      quote: 0,
      order: 0,
      orderMode: null,
      products: 0,
      product: 0,
      categories: 0,
      "delivery-options": 0,
      media: 0,
    },
  };
}

let state = createState();

// ---------------------------------------------------------------------------
// Utilitaires HTTP et validation
// ---------------------------------------------------------------------------

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value) {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function isSlug(value) {
  return typeof value === "string" && SLUG_PATTERN.test(value);
}

function errorBody(code, message, fieldErrors = []) {
  return {
    error: {
      code,
      message,
      requestId: "fixture",
      fieldErrors,
    },
  };
}

function sendJson(response, record, status, payload, headers = {}) {
  if (record) record.status = status;
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Request-Id": "fixture-request-id",
    ...headers,
  });
  response.end(body);
}

function sendError(response, record, status, code, message, fieldErrors = []) {
  sendJson(response, record, status, errorBody(code, message, fieldErrors));
}

function takeFailure(route) {
  if (state.failNext[route] > 0) {
    state.failNext[route] -= 1;
    return true;
  }
  return false;
}

function parseJson(rawBody) {
  if (!rawBody) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(rawBody) };
  } catch {
    return { ok: false };
  }
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function fold(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function variantLabel(attributes) {
  if (!isObject(attributes)) return "Version standard";
  const entries = Object.entries(attributes).filter(
    ([, value]) => typeof value === "string" && value.length > 0,
  );
  if (entries.length === 0) return "Version standard";
  const capitalize = (text) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);
  return entries
    .sort(([left], [right]) => compareText(left, right))
    .map(([key, value]) => `${capitalize(key)} : ${capitalize(value)}`)
    .join(" · ");
}

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

function presentProduct(product) {
  const category = state.categoryBySlug.get(product.categorySlug);
  const prices = product.variants.map((variant) => variant.priceMillimes);
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    isFeatured: product.isFeatured,
    category: { slug: category.slug, name: category.name },
    currency: "TND",
    minPriceMillimes: Math.min(...prices),
    maxPriceMillimes: Math.max(...prices),
    available: product.variants.some((variant) => variant.stockQuantity > 0),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      attributes: variant.attributes,
      priceMillimes: variant.priceMillimes,
      available: variant.stockQuantity > 0,
    })),
    images: product.images.map((image) => ({ id: image.id, altText: image.altText })),
  };
}

function parsePositiveQuery(value, fallback, maximum) {
  if (value === null) return { ok: true, value: fallback };
  if (!/^[1-9]\d{0,5}$/.test(value)) return { ok: false };
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) return { ok: false };
  return { ok: true, value: parsed };
}

function parsePriceQuery(value) {
  if (value === null) return { ok: true, value: undefined };
  if (!/^\d{1,10}$/.test(value)) return { ok: false };
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 2147483647) {
    return { ok: false };
  }
  return { ok: true, value: parsed };
}

function parseProductsQuery(searchParams) {
  const allowed = new Set([
    "page",
    "limit",
    "q",
    "category",
    "minPrice",
    "maxPrice",
    "available",
    "sort",
  ]);
  for (const key of searchParams.keys()) {
    if (!allowed.has(key)) return { error: "Paramètre inconnu." };
  }
  const page = parsePositiveQuery(searchParams.get("page"), 1, 10000);
  const limit = parsePositiveQuery(searchParams.get("limit"), 24, 50);
  const minPrice = parsePriceQuery(searchParams.get("minPrice"));
  const maxPrice = parsePriceQuery(searchParams.get("maxPrice"));
  if (!page.ok || !limit.ok || !minPrice.ok || !maxPrice.ok) {
    return { error: "Paramètres de pagination ou de prix invalides." };
  }
  if (
    minPrice.value !== undefined &&
    maxPrice.value !== undefined &&
    minPrice.value > maxPrice.value
  ) {
    return { error: "Plage de prix invalide." };
  }
  const qRaw = searchParams.get("q");
  const q = qRaw === null ? undefined : qRaw.trim();
  if (q !== undefined && (q.length < 1 || q.length > 100)) {
    return { error: "Recherche invalide." };
  }
  const category = searchParams.get("category") ?? undefined;
  if (category !== undefined && (category.length > 120 || !isSlug(category))) {
    return { error: "Collection invalide." };
  }
  const availableRaw = searchParams.get("available");
  if (availableRaw !== null && availableRaw !== "true" && availableRaw !== "false") {
    return { error: "Filtre de disponibilité invalide." };
  }
  const sort = searchParams.get("sort") ?? "newest";
  if (!SORTS.has(sort)) return { error: "Tri invalide." };
  return {
    query: {
      page: page.value,
      limit: limit.value,
      q,
      category,
      minPrice: minPrice.value,
      maxPrice: maxPrice.value,
      available: availableRaw === null ? undefined : availableRaw === "true",
      sort,
    },
  };
}

function matchesCatalogQuery(product, query) {
  if (query.category !== undefined && product.categorySlug !== query.category) return false;
  const variantMatches = product.variants.some((variant) => {
    if (query.minPrice !== undefined && variant.priceMillimes < query.minPrice) return false;
    if (query.maxPrice !== undefined && variant.priceMillimes > query.maxPrice) return false;
    if (query.available === true && variant.stockQuantity <= 0) return false;
    if (query.available === false && variant.stockQuantity !== 0) return false;
    return true;
  });
  if (!variantMatches) return false;
  if (query.q !== undefined) {
    const needle = fold(query.q);
    if (!needle) return false;
    const haystack = fold(`${product.name} ${product.description}`);
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function listProducts(query) {
  const matched = state.products.filter((product) => matchesCatalogQuery(product, query));
  const minimum = (product) =>
    Math.min(...product.variants.map((variant) => variant.priceMillimes));
  if (query.sort === "price_asc" || query.sort === "price_desc") {
    const multiplier = query.sort === "price_asc" ? 1 : -1;
    matched.sort(
      (left, right) =>
        multiplier * (minimum(left) - minimum(right)) ||
        left.id.localeCompare(right.id),
    );
  } else if (query.sort === "name_asc") {
    matched.sort(
      (left, right) =>
        left.name.localeCompare(right.name, "fr") || left.id.localeCompare(right.id),
    );
  } else {
    matched.sort(
      (left, right) =>
        compareText(right.createdAt, left.createdAt) || left.id.localeCompare(right.id),
    );
  }
  const total = matched.length;
  const start = (query.page - 1) * query.limit;
  return {
    data: matched.slice(start, start + query.limit).map(presentProduct),
    meta: { total, page: query.page, limit: query.limit },
  };
}

// ---------------------------------------------------------------------------
// Devis et commandes de démonstration
// ---------------------------------------------------------------------------

function aggregateItems(items) {
  const totals = new Map();
  for (const item of items) {
    const total = (totals.get(item.variantId) ?? 0) + item.quantity;
    if (total > 99) return null;
    totals.set(item.variantId, total);
  }
  return [...totals.entries()]
    .map(([variantId, quantity]) => ({ variantId, quantity }))
    .sort((left, right) => compareText(left.variantId, right.variantId));
}

function parseQuoteInput(value) {
  if (!isObject(value)) return { ok: false, error: "Corps invalide." };
  if (Object.keys(value).some((key) => key !== "items" && key !== "deliveryOptionId")) {
    return { ok: false, error: "Champ inconnu." };
  }
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 50) {
    return { ok: false, error: "Articles invalides." };
  }
  for (const item of value.items) {
    if (!isObject(item)) return { ok: false, error: "Article invalide." };
    if (Object.keys(item).some((key) => key !== "variantId" && key !== "quantity")) {
      return { ok: false, error: "Champ d’article inconnu." };
    }
    if (!isUuid(item.variantId)) return { ok: false, error: "Variante invalide." };
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      return { ok: false, error: "Quantité invalide." };
    }
  }
  if (
    value.deliveryOptionId !== undefined &&
    !isUuid(value.deliveryOptionId)
  ) {
    return { ok: false, error: "Option de livraison invalide." };
  }
  const items = aggregateItems(value.items);
  if (!items) return { ok: false, error: "Quantité cumulée supérieure à 99." };
  return { ok: true, items, deliveryOptionId: value.deliveryOptionId };
}

function buildQuote(items, deliveryOptionId) {
  let deliveryOption = null;
  if (deliveryOptionId !== undefined) {
    const found = state.deliveryOptions.find((option) => option.id === deliveryOptionId);
    if (!found) return { optionError: true };
    deliveryOption = { id: found.id, name: found.name, feeMillimes: found.feeMillimes };
  }

  const lines = [];
  const issues = [];
  let subtotalMillimes = 0;
  for (const line of items) {
    const entry = state.variants.get(line.variantId);
    if (!entry) {
      lines.push({
        variantId: line.variantId,
        productId: null,
        productSlug: null,
        productName: null,
        variantLabel: null,
        variantAttributes: null,
        image: null,
        unitPriceMillimes: null,
        quantity: line.quantity,
        lineTotalMillimes: 0,
        available: false,
        issue: "UNAVAILABLE",
      });
      issues.push({ variantId: line.variantId, code: "UNAVAILABLE" });
      continue;
    }
    const { variant, product } = entry;
    const cover = product.images[0];
    const lineTotal = variant.priceMillimes * line.quantity;
    const available = variant.stockQuantity >= line.quantity;
    lines.push({
      variantId: variant.id,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantLabel: variantLabel(variant.attributes),
      variantAttributes: variant.attributes,
      image: cover ? { id: cover.id, altText: cover.altText } : null,
      unitPriceMillimes: variant.priceMillimes,
      quantity: line.quantity,
      lineTotalMillimes: lineTotal,
      available,
      issue: available ? null : "OUT_OF_STOCK",
    });
    if (available) subtotalMillimes += lineTotal;
    else issues.push({ variantId: line.variantId, code: "OUT_OF_STOCK" });
  }

  const valid = issues.length === 0;
  const shippingMillimes = deliveryOption ? deliveryOption.feeMillimes : null;
  const totalMillimes =
    valid && deliveryOption ? subtotalMillimes + deliveryOption.feeMillimes : null;
  let fingerprint = null;
  if (valid) {
    const canonical = JSON.stringify({
      version: 1,
      currency: "TND",
      items: lines.map((line) => [
        line.variantId,
        line.quantity,
        line.unitPriceMillimes ?? 0,
      ]),
      deliveryOptionId: deliveryOption?.id ?? null,
      shippingMillimes,
    });
    fingerprint = createHash("sha256").update(canonical).digest("hex");
  }
  return {
    quote: {
      currency: "TND",
      items: lines,
      subtotalMillimes,
      shippingMillimes,
      totalMillimes,
      deliveryOption,
      valid,
      issues,
      fingerprint,
    },
  };
}

const CONTACT_FIELDS = ["fullName", "email", "phone", "address", "city", "postalCode"];

function parseOrderInput(value) {
  const fieldErrors = [];
  if (!isObject(value)) {
    return { ok: false, fieldErrors: [{ field: "body", code: "invalid" }] };
  }
  if (Object.keys(value).some((key) => !["items", "deliveryOptionId", "quoteFingerprint", "contact"].includes(key))) {
    return { ok: false, fieldErrors: [{ field: "body", code: "unrecognized_keys" }] };
  }
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 50) {
    fieldErrors.push({ field: "items", code: "invalid" });
  } else {
    for (const item of value.items) {
      if (!isObject(item)) {
        fieldErrors.push({ field: "items", code: "invalid" });
        break;
      }
      if (Object.keys(item).some((key) => key !== "variantId" && key !== "quantity")) {
        fieldErrors.push({ field: "items", code: "unrecognized_keys" });
        break;
      }
      if (!isUuid(item.variantId)) {
        fieldErrors.push({ field: "items.variantId", code: "invalid_format" });
        break;
      }
      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
        fieldErrors.push({ field: "items.quantity", code: "invalid" });
        break;
      }
    }
  }
  if (!isUuid(value.deliveryOptionId)) {
    fieldErrors.push({ field: "deliveryOptionId", code: "invalid_format" });
  }
  if (typeof value.quoteFingerprint !== "string" || !/^[a-f0-9]{64}$/.test(value.quoteFingerprint)) {
    fieldErrors.push({ field: "quoteFingerprint", code: "invalid_format" });
  }
  let contact = null;
  if (!isObject(value.contact)) {
    fieldErrors.push({ field: "contact", code: "invalid" });
  } else {
    if (Object.keys(value.contact).some((key) => !CONTACT_FIELDS.includes(key))) {
      fieldErrors.push({ field: "contact", code: "unrecognized_keys" });
    }
    const cleaned = {};
    for (const field of CONTACT_FIELDS) {
      const raw = value.contact[field];
      if (typeof raw !== "string") {
        fieldErrors.push({ field: `contact.${field}`, code: "invalid" });
        continue;
      }
      const trimmed = raw.trim();
      cleaned[field] = trimmed;
    }
    const checks = [
      ["fullName", cleaned.fullName && cleaned.fullName.length >= 2 && cleaned.fullName.length <= 120],
      ["email", cleaned.email && cleaned.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned.email)],
      ["phone", cleaned.phone && cleaned.phone.length >= 6 && cleaned.phone.length <= 30 && /^[0-9+().\s-]+$/.test(cleaned.phone)],
      ["address", cleaned.address && cleaned.address.length >= 5 && cleaned.address.length <= 200],
      ["city", cleaned.city && cleaned.city.length >= 2 && cleaned.city.length <= 100],
      ["postalCode", cleaned.postalCode && cleaned.postalCode.length >= 4 && cleaned.postalCode.length <= 12 && /^[0-9A-Za-z -]+$/.test(cleaned.postalCode)],
    ];
    for (const [field, ok] of checks) {
      if (cleaned[field] !== undefined && !ok) {
        fieldErrors.push({ field: `contact.${field}`, code: "invalid_format" });
      }
    }
    contact = cleaned;
  }
  if (fieldErrors.length > 0) return { ok: false, fieldErrors };
  const items = aggregateItems(value.items);
  if (!items) return { ok: false, fieldErrors: [{ field: "items", code: "too_big" }] };
  return {
    ok: true,
    items,
    deliveryOptionId: value.deliveryOptionId,
    quoteFingerprint: value.quoteFingerprint,
    contact,
  };
}

function requestHash(input) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        items: input.items.map(({ variantId, quantity }) => [variantId, quantity]),
        deliveryOptionId: input.deliveryOptionId,
        quoteFingerprint: input.quoteFingerprint,
        contact: input.contact,
      }),
    )
    .digest("hex");
}

function publicReceipt(internal) {
  return internal.receipt;
}

function handleOrder(response, record, rawBody) {
  const key = record.idempotencyKey;
  if (typeof key !== "string" || !IDEMPOTENCY_PATTERN.test(key)) {
    sendError(response, record, 400, "INVALID_INPUT", "Clé d’idempotence invalide.", [
      { field: "Idempotency-Key", code: "invalid_format" },
    ]);
    return;
  }
  const parsedBody = parseJson(rawBody);
  if (!parsedBody.ok) {
    sendError(response, record, 400, "INVALID_INPUT", "Corps JSON invalide.");
    return;
  }
  const parsed = parseOrderInput(parsedBody.value);
  if (!parsed.ok) {
    sendError(
      response,
      record,
      400,
      "INVALID_INPUT",
      "Commande de démonstration invalide.",
      parsed.fieldErrors,
    );
    return;
  }
  const hash = requestHash(parsed);

  let failMode = null;
  if (state.failNext.order > 0) {
    state.failNext.order -= 1;
    failMode = state.failNext.orderMode ?? "before-create-503";
    if (state.failNext.order === 0) state.failNext.orderMode = null;
  }
  if (failMode === "before-create-503") {
    sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée avant création.");
    return;
  }

  const existing = state.ordersByKey.get(key);
  if (existing) {
    if (existing.hash !== hash) {
      sendError(
        response,
        record,
        409,
        "IDEMPOTENCY_CONFLICT",
        "Clé d’idempotence réutilisée avec une requête différente.",
      );
      return;
    }
    sendJson(response, record, 200, { data: publicReceipt(existing) });
    return;
  }

  const built = buildQuote(parsed.items, parsed.deliveryOptionId);
  if (built.optionError) {
    sendError(response, record, 400, "INVALID_INPUT", "Option de livraison invalide.");
    return;
  }
  const quote = built.quote;
  if (!quote.valid || !quote.fingerprint) {
    const unavailable = quote.issues.some((issue) => issue.code === "UNAVAILABLE");
    sendError(
      response,
      record,
      409,
      unavailable ? "ITEM_UNAVAILABLE" : "OUT_OF_STOCK",
      "Un article n’est plus disponible.",
    );
    return;
  }
  if (quote.fingerprint !== parsed.quoteFingerprint) {
    sendError(
      response,
      record,
      409,
      "QUOTE_CHANGED",
      "Le panier a changé. Confirmez le nouveau récapitulatif.",
    );
    return;
  }

  const orderId = randomUUID();
  const orderNumber = `DIV-${randomBytes(6).toString("hex").toUpperCase()}`;
  for (const line of quote.items) {
    const entry = state.variants.get(line.variantId);
    entry.variant.stockQuantity -= line.quantity;
  }
  const receipt = {
    orderNumber,
    isTest: true,
    status: "PENDING",
    currency: "TND",
    subtotalMillimes: quote.subtotalMillimes,
    shippingMillimes: quote.shippingMillimes ?? 0,
    totalMillimes: quote.totalMillimes ?? quote.subtotalMillimes,
    quoteFingerprint: quote.fingerprint,
    createdAt: new Date().toISOString(),
    deliveryOption: {
      name: quote.deliveryOption.name,
      feeMillimes: quote.deliveryOption.feeMillimes,
    },
    items: quote.items
      .map((line) => ({
        productName: line.productName,
        variantLabel: line.variantLabel,
        quantity: line.quantity,
        unitPriceMillimes: line.unitPriceMillimes,
        lineTotalMillimes: line.lineTotalMillimes,
      }))
      .sort(
        (left, right) =>
          left.productName.localeCompare(right.productName, "fr") ||
          compareText(left.variantLabel, right.variantLabel),
      ),
  };
  const internal = {
    id: orderId,
    receipt,
    contact: parsed.contact,
    idempotencyKey: key,
    hash,
    items: parsed.items,
  };
  state.orders.push(internal);
  state.ordersByKey.set(key, internal);

  if (failMode === "after-create-500") {
    sendError(response, record, 500, "INTERNAL_ERROR", "Réponse perdue simulée après création.");
    return;
  }
  sendJson(response, record, 201, { data: receipt });
}

// ---------------------------------------------------------------------------
// Routes publiques
// ---------------------------------------------------------------------------

function handlePublic(request, response, url, rawBody, record) {
  const method = request.method ?? "GET";
  const path = url.pathname;

  // Fixture historique de la phase 1B : écho pour la frontière du proxy.
  if (method === "GET" && path === "/api/v1/public/products" && url.search === "?q=coque") {
    record.status = 200;
    response.writeHead(200, {
      "Content-Type": "application/json",
      "Set-Cookie": "fixture=1",
      "X-Request-Id": "phase-1b-fixture",
    });
    response.end(
      JSON.stringify({
        path,
        query: Object.fromEntries(url.searchParams),
        receivedCredentials: record.receivedCredentials,
      }),
    );
    return;
  }

  if (method === "GET" && path === "/api/v1/public/products/redirect-fixture") {
    record.status = 302;
    response.writeHead(302, { Location: "/api/v1/admin/products" }).end();
    return;
  }

  if (method === "GET" && path === "/api/v1/public/categories") {
    if (takeFailure("categories")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    sendJson(response, record, 200, { data: state.categories });
    return;
  }

  if (method === "GET" && path === "/api/v1/public/delivery-options") {
    if (takeFailure("delivery-options")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    sendJson(response, record, 200, {
      data: state.deliveryOptions.map(({ id, name, feeMillimes }) => ({
        id,
        name,
        feeMillimes,
      })),
    });
    return;
  }

  if (method === "GET" && path === "/api/v1/public/products") {
    if (takeFailure("products")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    const parsed = parseProductsQuery(url.searchParams);
    if (parsed.error) {
      sendError(response, record, 400, "INVALID_INPUT", parsed.error);
      return;
    }
    sendJson(response, record, 200, listProducts(parsed.query));
    return;
  }

  const productMatch = /^\/api\/v1\/public\/products\/([^/]+)$/.exec(path);
  if (method === "GET" && productMatch) {
    if (takeFailure("product")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    const slug = productMatch[1];
    const product = isSlug(slug)
      ? state.products.find((candidate) => candidate.slug === slug)
      : undefined;
    if (!product) {
      sendError(response, record, 404, "NOT_FOUND", "Produit introuvable.");
      return;
    }
    sendJson(response, record, 200, { data: presentProduct(product) });
    return;
  }

  const mediaMatch = /^\/api\/v1\/public\/media\/([^/]+)$/.exec(path);
  if (method === "GET" && mediaMatch) {
    if (takeFailure("media")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    const mediaId = mediaMatch[1];
    if (request.headers["x-preview-media-key"] !== PREVIEW_MEDIA_KEY) {
      sendError(response, record, 403, "FORBIDDEN", "Clé de prévisualisation requise.");
      return;
    }
    if (!isUuid(mediaId) || !state.mediaIds.has(mediaId)) {
      sendError(response, record, 404, "NOT_FOUND", "Média introuvable.");
      return;
    }
    record.status = 200;
    response.writeHead(200, {
      "Content-Type": "image/webp",
      "Content-Length": heroBytes.length,
      "Cache-Control": "private, max-age=3600",
    });
    response.end(heroBytes);
    return;
  }

  if (method === "POST" && path === "/api/v1/public/checkout/quote") {
    if (takeFailure("quote")) {
      sendError(response, record, 503, "INTERNAL_ERROR", "Panne simulée.");
      return;
    }
    const parsedBody = parseJson(rawBody);
    if (!parsedBody.ok) {
      sendError(response, record, 400, "INVALID_INPUT", "Corps JSON invalide.");
      return;
    }
    const parsed = parseQuoteInput(parsedBody.value);
    if (!parsed.ok) {
      sendError(response, record, 400, "INVALID_INPUT", parsed.error);
      return;
    }
    const built = buildQuote(parsed.items, parsed.deliveryOptionId);
    if (built.optionError) {
      sendError(response, record, 400, "INVALID_INPUT", "Option de livraison indisponible.");
      return;
    }
    sendJson(response, record, 200, { data: built.quote });
    return;
  }

  if (method === "POST" && path === "/api/v1/public/orders/demo") {
    handleOrder(response, record, rawBody);
    return;
  }

  sendError(response, record, 404, "NOT_FOUND", "Route de fixture inconnue.");
}

// ---------------------------------------------------------------------------
// Routes de contrôle (test-only)
// ---------------------------------------------------------------------------

function readControlBody(rawBody) {
  if (!rawBody) return { ok: true, value: {} };
  return parseJson(rawBody);
}

function handleControl(request, response, url, rawBody) {
  const method = request.method ?? "GET";
  if (method === "POST" && url.pathname === "/__fixture/reset") {
    state = createState();
    sendJson(response, null, 200, { ok: true });
    return;
  }
  if (method === "GET" && url.pathname === "/__fixture/state") {
    sendJson(response, null, 200, {
      variants: [...state.variants.values()].map(({ variant }) => ({
        id: variant.id,
        priceMillimes: variant.priceMillimes,
        stockQuantity: variant.stockQuantity,
      })),
      ordersCount: state.orders.length,
    });
    return;
  }
  if (method === "GET" && url.pathname === "/__fixture/orders") {
    sendJson(response, null, 200, {
      data: state.orders.map((order) => ({
        receipt: order.receipt,
        contact: order.contact,
        idempotencyKey: order.idempotencyKey,
      })),
    });
    return;
  }
  if (method === "GET" && url.pathname === "/__fixture/requests") {
    sendJson(response, null, 200, { data: state.requests });
    return;
  }
  if (method === "POST" && url.pathname === "/__fixture/set-price") {
    const parsed = readControlBody(rawBody);
    const body = parsed.ok ? parsed.value : null;
    if (!isObject(body) || !isUuid(body.variantId) || !Number.isInteger(body.priceMillimes) || body.priceMillimes < 1) {
      sendError(response, null, 400, "INVALID_INPUT", "Paramètres invalides.");
      return;
    }
    const entry = state.variants.get(body.variantId);
    if (!entry) {
      sendError(response, null, 404, "NOT_FOUND", "Variante inconnue.");
      return;
    }
    entry.variant.priceMillimes = body.priceMillimes;
    sendJson(response, null, 200, { ok: true });
    return;
  }
  if (method === "POST" && url.pathname === "/__fixture/set-stock") {
    const parsed = readControlBody(rawBody);
    const body = parsed.ok ? parsed.value : null;
    if (
      !isObject(body) ||
      !isUuid(body.variantId) ||
      !Number.isInteger(body.stockQuantity) ||
      body.stockQuantity < 0
    ) {
      sendError(response, null, 400, "INVALID_INPUT", "Paramètres invalides.");
      return;
    }
    const entry = state.variants.get(body.variantId);
    if (!entry) {
      sendError(response, null, 404, "NOT_FOUND", "Variante inconnue.");
      return;
    }
    entry.variant.stockQuantity = body.stockQuantity;
    sendJson(response, null, 200, { ok: true });
    return;
  }
  if (method === "POST" && url.pathname === "/__fixture/add-products") {
    const parsed = readControlBody(rawBody);
    const body = parsed.ok ? parsed.value : null;
    if (!isObject(body) || !Number.isInteger(body.count) || body.count < 1 || body.count > 30) {
      sendError(response, null, 400, "INVALID_INPUT", "Nombre de produits invalide.");
      return;
    }
    for (let index = 1; index <= body.count; index += 1) {
      const suffix = String(index).padStart(12, "0");
      const productId = `90000000-0000-4000-8000-${suffix}`;
      if (state.variants.has(`90000000-0000-4000-9000-${suffix}`)) continue;
      const label = String(index).padStart(2, "0");
      const variant = {
        id: `90000000-0000-4000-9000-${suffix}`,
        attributes: {},
        priceMillimes: 1500 + index * 100,
        stockQuantity: 5,
      };
      const product = {
        id: productId,
        slug: `article-test-${label}`,
        name: `Article test ${label}`,
        description: "Un article fictif supplémentaire pour vérifier la pagination du catalogue.",
        categorySlug: "papeterie",
        isFeatured: false,
        createdAt: `2026-01-${String((index % 28) + 1).padStart(2, "0")}T10:00:00.000Z`,
        variants: [variant],
        images: [],
      };
      state.products.push(product);
      state.variants.set(variant.id, { variant, product });
    }
    sendJson(response, null, 200, { ok: true, total: state.products.length });
    return;
  }
  if (method === "POST" && url.pathname === "/__fixture/fail-next") {
    const parsed = readControlBody(rawBody);
    const body = parsed.ok ? parsed.value : null;
    if (!isObject(body) || !FAILURE_ROUTES.has(body.route)) {
      sendError(response, null, 400, "INVALID_INPUT", "Route de panne invalide.");
      return;
    }
    const count = body.count === undefined ? 1 : body.count;
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      sendError(response, null, 400, "INVALID_INPUT", "Nombre de pannes invalide.");
      return;
    }
    if (body.route === "order") {
      const mode = body.mode ?? "before-create-503";
      if (mode !== "before-create-503" && mode !== "after-create-500") {
        sendError(response, null, 400, "INVALID_INPUT", "Mode de panne invalide.");
        return;
      }
      state.failNext.order = count;
      state.failNext.orderMode = mode;
    } else {
      state.failNext[body.route] = count;
    }
    sendJson(response, null, 200, { ok: true });
    return;
  }
  sendError(response, null, 404, "NOT_FOUND", "Route de contrôle inconnue.");
}

// ---------------------------------------------------------------------------
// Serveur
// ---------------------------------------------------------------------------

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (url.pathname === "/ready") {
      response.writeHead(204).end();
      return;
    }

    const chunks = [];
    let size = 0;
    let tooLarge = false;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 65536) {
        tooLarge = true;
        break;
      }
      chunks.push(chunk);
    }
    if (tooLarge) {
      sendError(response, null, 413, "TOO_LARGE", "Corps trop volumineux.");
      return;
    }
    const rawBody = Buffer.concat(chunks).toString("utf8");

    if (url.pathname.startsWith("/__fixture/")) {
      handleControl(request, response, url, rawBody);
      return;
    }

    const record = {
      method: request.method ?? "GET",
      path: url.pathname,
      search: url.search,
      query: Object.fromEntries(url.searchParams),
      body: rawBody || null,
      idempotencyKey: request.headers["idempotency-key"] ?? null,
      receivedCredentials: Boolean(request.headers.cookie || request.headers.authorization),
      status: 0,
    };
    state.requests.push(record);
    handlePublic(request, response, url, rawBody, record);
  } catch {
    if (!response.headersSent) {
      sendJson(response, null, 500, errorBody("INTERNAL_ERROR", "Erreur interne de la fixture."));
    } else {
      response.end();
    }
  }
});

server.listen(PORT, "127.0.0.1");
