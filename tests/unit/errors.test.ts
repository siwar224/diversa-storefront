import { describe, expect, it } from "vitest";
import { frenchErrorMessage, parseErrorEnvelope, PublicApiError } from "@/lib/api/errors";

describe("parseErrorEnvelope", () => {
  it("extrait le code, le message et les erreurs de champ", () => {
    expect(
      parseErrorEnvelope({
        error: {
          code: "INVALID_INPUT",
          message: "Requête invalide",
          requestId: "req-1",
          fieldErrors: [
            { field: "contact.email", code: "invalid_format" },
            { field: 42, code: "invalid" },
            null,
          ],
        },
      }),
    ).toEqual({
      code: "INVALID_INPUT",
      message: "Requête invalide",
      fieldErrors: [{ field: "contact.email", code: "invalid_format" }],
    });
  });

  it("retombe sur SERVICE_UNAVAILABLE pour une enveloppe inconnue", () => {
    expect(parseErrorEnvelope(null)).toEqual({
      code: "SERVICE_UNAVAILABLE",
      message: "SERVICE_UNAVAILABLE",
      fieldErrors: [],
    });
    expect(parseErrorEnvelope({ error: { code: 500 } }).code).toBe("SERVICE_UNAVAILABLE");
  });
});

describe("frenchErrorMessage", () => {
  it("renvoie un message français pour les codes connus", () => {
    expect(frenchErrorMessage("QUOTE_CHANGED")).toContain("récapitulatif");
    expect(frenchErrorMessage("IDEMPOTENCY_CONFLICT")).toContain("déjà été envoyée");
    expect(frenchErrorMessage("OUT_OF_STOCK")).toContain("Stock insuffisant");
  });

  it("renvoie un message générique pour un code inconnu", () => {
    expect(frenchErrorMessage("CODE_INCONNU")).toContain("erreur inattendue");
  });
});

describe("PublicApiError", () => {
  it("conserve le statut, le code et les erreurs de champ", () => {
    const error = new PublicApiError(409, "QUOTE_CHANGED", "message serveur", [
      { field: "contact.email", code: "invalid_format" },
    ]);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("PublicApiError");
    expect(error.status).toBe(409);
    expect(error.code).toBe("QUOTE_CHANGED");
    expect(error.fieldErrors).toHaveLength(1);
  });
});
