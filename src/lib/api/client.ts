import { parseErrorEnvelope, PublicApiError } from "./errors";
import { PUBLIC_API_PREFIX, type PublicPostPath, type PublicReadPath } from "./public-paths";
import type { DemoOrderRequest, Quote, QuoteRequest, Receipt } from "./types";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new PublicApiError(502, "SERVICE_UNAVAILABLE", "Réponse illisible de la boutique.");
  }
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      cache: "no-store",
      ...init,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new PublicApiError(0, "NETWORK_ERROR", "La boutique est injoignable.");
  }

  const payload = await readJson(response);
  if (!response.ok) {
    const parsed = parseErrorEnvelope(payload);
    throw new PublicApiError(
      response.status,
      parsed.code,
      parsed.message,
      parsed.fieldErrors,
    );
  }
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    throw new PublicApiError(502, "SERVICE_UNAVAILABLE", "Réponse inattendue de la boutique.");
  }
  return (payload as { data: T }).data;
}

export function fetchPublicApi(
  path: PublicReadPath,
  query = new URLSearchParams(),
  signal?: AbortSignal,
): Promise<Response> {
  return fetch(`${PUBLIC_API_PREFIX}${path}?${query}`, {
    credentials: "omit",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });
}

async function postPublic<T>(
  path: PublicPostPath,
  body: unknown,
  options: { idempotencyKey?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  return requestJson<T>(`${PUBLIC_API_PREFIX}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: options.signal,
  });
}

export function requestQuote(request: QuoteRequest, signal?: AbortSignal): Promise<Quote> {
  return postPublic<Quote>("/checkout/quote", request, { signal });
}

export function submitDemoOrder(
  request: DemoOrderRequest,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<Receipt> {
  return postPublic<Receipt>("/orders/demo", request, { idempotencyKey, signal });
}
