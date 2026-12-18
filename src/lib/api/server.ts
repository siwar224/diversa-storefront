import "server-only";
import { parseHttpOrigin } from "../origin";
import { parseErrorEnvelope } from "./errors";
import {
  isPublicReadPath,
  PUBLIC_API_PREFIX,
  type PublicPostPath,
  type PublicReadPath,
} from "./public-paths";
import type {
  Category,
  DeliveryOption,
  ProductDetail,
  ProductPage,
} from "./types";

export function getInternalApiOrigin(): URL | undefined {
  const value = process.env.API_INTERNAL_URL ??
    (process.env.NODE_ENV === "development" ? "http://localhost:4000" : undefined);

  return value === undefined ? undefined : parseHttpOrigin(value, "API_INTERNAL_URL");
}

export function getPreviewMediaKey(): string | undefined {
  const value = process.env.PREVIEW_MEDIA_KEY?.trim();
  return value ? value : undefined;
}

function withTimeout(signal: AbortSignal | undefined, milliseconds: number) {
  const timeout = AbortSignal.timeout(milliseconds);
  return signal ? AbortSignal.any([timeout, signal]) : timeout;
}

export function fetchInternalPublicApi(
  origin: URL,
  path: PublicReadPath,
  query: URLSearchParams,
  signal?: AbortSignal,
): Promise<Response> {
  if (!isPublicReadPath(path)) {
    throw new Error("Route publique inconnue.");
  }

  const url = new URL(PUBLIC_API_PREFIX + path, origin);
  url.search = query.toString();

  return fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    redirect: "manual",
    signal: withTimeout(signal, 5000),
  });
}

export function fetchInternalPublicMedia(
  origin: URL,
  mediaId: string,
  signal?: AbortSignal,
): Promise<Response> {
  const url = new URL(`${PUBLIC_API_PREFIX}/media/${mediaId}`, origin);
  const headers: Record<string, string> = { Accept: "image/webp,image/*;q=0.8" };
  const previewKey = getPreviewMediaKey();
  if (previewKey) headers["X-Preview-Media-Key"] = previewKey;

  return fetch(url, {
    headers,
    cache: "no-store",
    redirect: "manual",
    signal: withTimeout(signal, 8000),
  });
}

export function postInternalPublicApi(
  origin: URL,
  path: PublicPostPath,
  body: string,
  options: { idempotencyKey?: string; signal?: AbortSignal } = {},
): Promise<Response> {
  const url = new URL(PUBLIC_API_PREFIX + path, origin);
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

  return fetch(url, {
    method: "POST",
    headers,
    body,
    cache: "no-store",
    redirect: "manual",
    signal: withTimeout(options.signal, 10000),
  });
}

export type ServerResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string };

async function readPublicEnvelope(path: PublicReadPath, query = new URLSearchParams()) {
  let origin: URL | undefined;
  try {
    origin = getInternalApiOrigin();
  } catch {
    origin = undefined;
  }
  if (!origin) {
    return { ok: false as const, status: 503, code: "SERVICE_UNAVAILABLE" };
  }

  try {
    const response = await fetchInternalPublicApi(origin, path, query);
    if (!response.ok) return { ok: false as const, status: response.status, code: "API_ERROR" };
    const payload = (await response.json()) as { data?: unknown } & Record<string, unknown>;
    if (!payload || typeof payload !== "object" || !("data" in payload)) {
      return { ok: false as const, status: 502, code: "SERVICE_UNAVAILABLE" };
    }
    return { ok: true as const, payload };
  } catch {
    return { ok: false as const, status: 503, code: "SERVICE_UNAVAILABLE" };
  }
}

async function readPublicJson<T>(
  path: PublicReadPath,
  query = new URLSearchParams(),
): Promise<ServerResult<T>> {
  const result = await readPublicEnvelope(path, query);
  if (!result.ok) return result;
  return { ok: true, data: result.payload.data as T };
}

export function getPublicCategories(): Promise<ServerResult<Category[]>> {
  return readPublicJson<Category[]>("/categories");
}

export function getPublicDeliveryOptions(): Promise<ServerResult<DeliveryOption[]>> {
  return readPublicJson<DeliveryOption[]>("/delivery-options");
}

export async function getPublicProducts(query: URLSearchParams): Promise<ServerResult<ProductPage>> {
  const result = await readPublicEnvelope("/products", query);
  if (!result.ok) return result;
  const { data, meta } = result.payload;
  if (
    !Array.isArray(data) ||
    !meta ||
    typeof meta !== "object" ||
    typeof (meta as { total?: unknown }).total !== "number"
  ) {
    return { ok: false, status: 502, code: "SERVICE_UNAVAILABLE" };
  }
  return { ok: true, data: result.payload as ProductPage };
}

export function getPublicProduct(slug: string): Promise<ServerResult<ProductDetail>> {
  if (!isPublicReadPath(`/products/${slug}`)) {
    return Promise.resolve({ ok: false, status: 404, code: "NOT_FOUND" });
  }
  return readPublicJson<ProductDetail>(`/products/${slug}`);
}

export function describeServerFailure(status: number): string {
  if (status === 404) return "Cette page n’existe pas ou n’est plus disponible.";
  if (status === 400) return "Les critères demandés sont invalides.";
  return "La boutique est momentanément indisponible. Réessayez dans un instant.";
}

export function errorCodeFromBody(value: unknown): string {
  return parseErrorEnvelope(value).code;
}
