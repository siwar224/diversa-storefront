import { type NextRequest } from "next/server";
import {
  isPublicMediaPath,
  isPublicPostPath,
  isPublicReadPath,
  type PublicPostPath,
  type PublicReadPath,
} from "@/lib/api/public-paths";
import {
  fetchInternalPublicApi,
  fetchInternalPublicMedia,
  getInternalApiOrigin,
  postInternalPublicApi,
} from "@/lib/api/server";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 32_768;
const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

function apiError(status: number, code: string, message: string, headers: Record<string, string> = {}) {
  return Response.json(
    { error: { code, message, requestId: "proxy", fieldErrors: [] } },
    { status, headers: { ...NO_STORE, ...headers } },
  );
}

function resolveOrigin() {
  try {
    return getInternalApiOrigin();
  } catch {
    return undefined;
  }
}

function requestPath(segments: string[]): string | undefined {
  if (segments.length === 0 || segments.some((segment) => segment === "" || segment.includes("/"))) {
    return undefined;
  }
  return `/${segments.join("/")}`;
}

function forwardJsonHeaders(upstream: Response, contentType: string) {
  const headers = new Headers({ "Cache-Control": "no-store", "Content-Type": contentType });
  const requestId = upstream.headers.get("x-request-id");
  if (requestId) headers.set("X-Request-Id", requestId);
  return headers;
}

export async function GET(request: NextRequest, context: RouteContext<"/api/v1/public/[...segments]">) {
  const { segments } = await context.params;
  const path = requestPath(segments);

  if (!path || !isPublicReadPath(path)) {
    return apiError(404, "NOT_FOUND", "Route publique introuvable.");
  }

  const origin = resolveOrigin();
  if (!origin) {
    return apiError(503, "SERVICE_UNAVAILABLE", "API indisponible.");
  }

  if (isPublicMediaPath(path)) {
    const mediaId = path.slice("/media/".length);
    try {
      const upstream = await fetchInternalPublicMedia(origin, mediaId, request.signal);
      if (upstream.status === 200) {
        const contentType = upstream.headers.get("content-type") ?? "";
        if (!/^image\/webp(?:\s*;|$)/i.test(contentType)) {
          await upstream.body?.cancel();
          return apiError(502, "SERVICE_UNAVAILABLE", "Réponse inattendue de l’API.");
        }
        const headers = new Headers({
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=300",
        });
        const requestId = upstream.headers.get("x-request-id");
        if (requestId) headers.set("X-Request-Id", requestId);
        return new Response(upstream.body, { status: 200, headers });
      }
      await upstream.body?.cancel();
      if (upstream.status === 403 || upstream.status === 404) {
        return apiError(upstream.status, "NOT_FOUND", "Média indisponible.");
      }
      return apiError(502, "SERVICE_UNAVAILABLE", "Impossible de charger le média.");
    } catch {
      return apiError(502, "SERVICE_UNAVAILABLE", "Impossible de charger le média.");
    }
  }

  try {
    const upstream = await fetchInternalPublicApi(
      origin,
      path as PublicReadPath,
      request.nextUrl.searchParams,
      request.signal,
    );
    const contentType = upstream.headers.get("content-type") ?? "";
    const empty = upstream.status === 204 || upstream.status === 205;
    const isJson = /^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(contentType);

    if ((upstream.status >= 300 && upstream.status < 400) || (!empty && !isJson)) {
      await upstream.body?.cancel();
      return apiError(502, "SERVICE_UNAVAILABLE", "Réponse inattendue de l’API.");
    }

    const headers = new Headers({ "Cache-Control": "no-store" });
    if (isJson) headers.set("Content-Type", contentType);
    const requestId = upstream.headers.get("x-request-id");
    if (requestId) headers.set("X-Request-Id", requestId);

    return new Response(empty ? null : upstream.body, { status: upstream.status, headers });
  } catch {
    return apiError(502, "SERVICE_UNAVAILABLE", "Impossible de joindre l’API.");
  }
}

export async function POST(request: NextRequest, context: RouteContext<"/api/v1/public/[...segments]">) {
  const { segments } = await context.params;
  const path = requestPath(segments);

  if (path && isPublicReadPath(path)) {
    return apiError(405, "METHOD_NOT_ALLOWED", "Méthode non autorisée.", { Allow: "GET" });
  }
  if (!path || !isPublicPostPath(path)) {
    return apiError(404, "NOT_FOUND", "Route publique introuvable.");
  }
  const postPath: PublicPostPath = path;

  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return apiError(415, "UNSUPPORTED_MEDIA", "Utilisez une requête JSON.");
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return apiError(400, "INVALID_INPUT", "Corps de requête illisible.");
  }
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return apiError(413, "TOO_LARGE", "Requête trop volumineuse.");
  }
  try {
    JSON.parse(rawBody);
  } catch {
    return apiError(400, "INVALID_INPUT", "Corps JSON invalide.");
  }

  let idempotencyKey: string | undefined;
  if (postPath === "/orders/demo") {
    const header = request.headers.get("idempotency-key") ?? "";
    if (!IDEMPOTENCY_PATTERN.test(header)) {
      return apiError(400, "INVALID_INPUT", "Clé d’idempotence manquante ou invalide.");
    }
    idempotencyKey = header;
  }

  const origin = resolveOrigin();
  if (!origin) {
    return apiError(503, "SERVICE_UNAVAILABLE", "API indisponible.");
  }

  try {
    const upstream = await postInternalPublicApi(origin, postPath, rawBody, {
      idempotencyKey,
      signal: request.signal,
    });
    const upstreamType = upstream.headers.get("content-type") ?? "";
    const isJson = /^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(upstreamType);
    if ((upstream.status >= 300 && upstream.status < 400) || !isJson) {
      await upstream.body?.cancel();
      return apiError(502, "SERVICE_UNAVAILABLE", "Réponse inattendue de l’API.");
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: forwardJsonHeaders(upstream, upstreamType),
    });
  } catch {
    return apiError(502, "SERVICE_UNAVAILABLE", "Impossible de joindre l’API.");
  }
}
