export type PublicErrorPayload = {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    fieldErrors?: { field: string; code: string }[];
  };
};

export class PublicApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: { field: string; code: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: { field: string; code: string }[] = [],
  ) {
    super(message);
    this.name = "PublicApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

const MESSAGES: Record<string, string> = {
  INVALID_INPUT: "Certaines informations saisies sont invalides. Vérifiez les champs puis réessayez.",
  NOT_FOUND: "Cet élément n’est plus disponible.",
  FORBIDDEN: "Cette action n’est pas autorisée.",
  TOO_LARGE: "La requête est trop volumineuse.",
  UNSUPPORTED_MEDIA: "Format de requête non pris en charge.",
  RATE_LIMITED: "Trop de tentatives. Patientez un instant avant de réessayer.",
  OUT_OF_STOCK: "Stock insuffisant : un article de votre panier n’est plus disponible en quantité suffisante.",
  ITEM_UNAVAILABLE: "Un article de votre panier n’est plus disponible.",
  QUOTE_CHANGED: "Les prix, le stock ou la livraison ont changé. Vérifiez le nouveau récapitulatif avant de confirmer.",
  IDEMPOTENCY_CONFLICT: "Cette commande a déjà été envoyée avec des informations différentes. Vérifiez votre panier puis réessayez.",
  CONFLICT: "La commande n’a pas pu être créée. Réessayez dans un instant.",
  INTERNAL_ERROR: "Le service est momentanément indisponible. Votre panier est conservé, vous pouvez réessayer.",
  NETWORK_ERROR: "Impossible de joindre la boutique. Vérifiez votre connexion puis réessayez.",
  SERVICE_UNAVAILABLE: "Le service est momentanément indisponible. Réessayez dans un instant.",
};

export function frenchErrorMessage(code: string): string {
  return MESSAGES[code] ?? "Une erreur inattendue est survenue. Réessayez dans un instant.";
}

export function parseErrorEnvelope(value: unknown): {
  code: string;
  message: string;
  fieldErrors: { field: string; code: string }[];
} {
  const payload = value as PublicErrorPayload | null;
  const error = payload && typeof payload === "object" ? payload.error : undefined;
  const code = typeof error?.code === "string" ? error.code : "SERVICE_UNAVAILABLE";
  const message = typeof error?.message === "string" ? error.message : code;
  const fieldErrors = Array.isArray(error?.fieldErrors)
    ? error.fieldErrors.filter(
        (item): item is { field: string; code: string } =>
          Boolean(item) && typeof item.field === "string" && typeof item.code === "string",
      )
    : [];
  return { code, message, fieldErrors };
}
