"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, LockKeyhole } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { requestQuote, submitDemoOrder } from "@/lib/api/client";
import { frenchErrorMessage, PublicApiError } from "@/lib/api/errors";
import type {
  DeliveryOption,
  DemoOrderContact,
  DemoOrderRequest,
  Quote,
  Receipt,
} from "@/lib/api/types";
import { useCartStore } from "@/lib/cart-store";
import { mediaUrl } from "@/lib/catalog";
import { formatMillimes } from "@/lib/money";
import { saveReceipt } from "@/lib/receipt";
import { useCartHydrated } from "@/lib/use-cart-hydrated";

export const SYNTHETIC_CONTACT: DemoOrderContact = {
  fullName: "Camille Démo",
  email: "camille.demo@example.invalid",
  phone: "+216 00 000 000",
  address: "12 rue des Exemples",
  city: "Tunis",
  postalCode: "1000",
};

const contactSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Indiquez au moins 2 caractères pour le nom fictif.")
    .max(120, "120 caractères maximum."),
  email: z
    .string()
    .trim()
    .min(1, "Renseignez une adresse e-mail fictive.")
    .max(254, "254 caractères maximum.")
    .pipe(z.email("Adresse e-mail invalide.")),
  phone: z
    .string()
    .trim()
    .min(6, "Indiquez un téléphone fictif (6 caractères minimum).")
    .max(30, "30 caractères maximum.")
    .regex(/^[0-9+().\s-]+$/, "Chiffres, espaces et + ( ) . - uniquement."),
  address: z
    .string()
    .trim()
    .min(5, "Indiquez une adresse fictive (5 caractères minimum).")
    .max(200, "200 caractères maximum."),
  city: z
    .string()
    .trim()
    .min(2, "Indiquez une ville fictive (2 caractères minimum).")
    .max(100, "100 caractères maximum."),
  postalCode: z
    .string()
    .trim()
    .min(4, "Indiquez un code postal fictif (4 caractères minimum).")
    .max(12, "12 caractères maximum.")
    .regex(/^[0-9A-Za-z -]+$/, "Lettres, chiffres, espaces et tirets uniquement."),
});

type ContactForm = z.infer<typeof contactSchema>;

const CONTACT_FIELDS: (keyof ContactForm)[] = [
  "fullName",
  "email",
  "phone",
  "address",
  "city",
  "postalCode",
];

const ISSUE_SUMMARY = {
  UNAVAILABLE: "Un article n’est plus disponible.",
  OUT_OF_STOCK: "Le stock est insuffisant pour un article.",
} as const;

type QuoteOutcome =
  | { key: string; status: "success"; quote: Quote }
  | { key: string; status: "error"; message: string };

type Acceptance = { everAccepted: boolean; acceptedFingerprint: string | null };

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function cleanContact(values: ContactForm): DemoOrderContact {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim(),
    phone: values.phone.trim(),
    address: values.address.trim(),
    city: values.city.trim(),
    postalCode: values.postalCode.trim(),
  };
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function payloadSignature(payload: DemoOrderRequest): string {
  return JSON.stringify({
    items: [...payload.items].sort((a, b) => compareIds(a.variantId, b.variantId)),
    deliveryOptionId: payload.deliveryOptionId,
    quoteFingerprint: payload.quoteFingerprint,
    contact: payload.contact,
  });
}

export function CheckoutFlow({ deliveryOptions }: { deliveryOptions: DeliveryOption[] }) {
  const router = useRouter();
  const hydrated = useCartHydrated();
  const lines = useCartStore((state) => state.lines);
  const clearCart = useCartStore((state) => state.clearCart);

  const [deliveryOptionId, setDeliveryOptionId] = useState(deliveryOptions[0]?.id ?? "");
  const [outcome, setOutcome] = useState<QuoteOutcome | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [acceptance, setAcceptance] = useState<Acceptance>({
    everAccepted: false,
    acceptedFingerprint: null,
  });
  const [reconfirmationMessage, setReconfirmationMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState<Receipt | null>(null);

  const submittingLock = useRef(false);
  const keyRef = useRef<{ signature: string; key: string } | null>(null);

  const {
    register,
    trigger,
    getValues,
    setError,
    formState: { errors },
  } = useForm<ContactForm>({
    resolver: zodResolver(contactSchema),
    defaultValues: SYNTHETIC_CONTACT,
    mode: "onTouched",
  });

  const requestKey =
    hydrated && lines.length > 0 && deliveryOptionId
      ? JSON.stringify({ lines, deliveryOptionId, reloadToken })
      : null;

  useEffect(() => {
    if (!requestKey || !deliveryOptionId) return;
    const controller = new AbortController();
    let cancelled = false;
    const items = lines.map(({ variantId, quantity }) => ({ variantId, quantity }));

    requestQuote({ items, deliveryOptionId }, controller.signal)
      .then((next) => {
        if (cancelled) return;
        setOutcome({ key: requestKey, status: "success", quote: next });
        const fingerprint = next.fingerprint;
        if (next.valid && fingerprint) {
          setAcceptance((current) =>
            current.everAccepted
              ? current
              : { everAccepted: true, acceptedFingerprint: fingerprint },
          );
        }
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        const code = reason instanceof PublicApiError ? reason.code : "NETWORK_ERROR";
        setOutcome({ key: requestKey, status: "error", message: frenchErrorMessage(code) });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [requestKey, lines, deliveryOptionId]);

  const noDelivery = hydrated && lines.length > 0 && !deliveryOptionId;
  const settled = requestKey !== null && outcome?.key === requestKey ? outcome : null;
  const settledQuote = settled?.status === "success" ? settled.quote : null;
  const lastQuote = outcome?.status === "success" ? outcome.quote : null;
  const quoteLoading = requestKey !== null && settled === null;
  const quoteError = noDelivery
    ? "Aucune option de livraison n’est disponible pour le moment."
    : settled?.status === "error"
      ? settled.message
      : null;
  const quote = settledQuote ?? (quoteLoading ? lastQuote : null);

  const needsReconfirmation = Boolean(
    settledQuote &&
      settledQuote.valid &&
      settledQuote.fingerprint &&
      acceptance.everAccepted &&
      acceptance.acceptedFingerprint !== settledQuote.fingerprint,
  );
  const quoteIsValid = Boolean(
    settledQuote &&
      settledQuote.valid &&
      settledQuote.fingerprint &&
      settledQuote.issues.length === 0,
  );
  const canSubmit = Boolean(
    hydrated &&
      lines.length > 0 &&
      deliveryOptionId &&
      quoteIsValid &&
      !needsReconfirmation &&
      !quoteLoading &&
      !quoteError &&
      !submitting,
  );

  function acceptUpdatedQuote() {
    if (!settledQuote?.fingerprint || quoteLoading || quoteError) return;
    setAcceptance({ everAccepted: true, acceptedFingerprint: settledQuote.fingerprint });
    setReconfirmationMessage(null);
    setSubmitError(null);
    keyRef.current = null;
  }

  function handleDeliveryChange(nextId: string) {
    if (nextId === deliveryOptionId || submitting) return;
    setDeliveryOptionId(nextId);
    setReconfirmationMessage(null);
    setSubmitError(null);
  }

  function keyFor(payload: DemoOrderRequest): string {
    const signature = payloadSignature(payload);
    if (!keyRef.current || keyRef.current.signature !== signature) {
      keyRef.current = { signature, key: createIdempotencyKey() };
    }
    return keyRef.current.key;
  }

  function applyServerFieldErrors(error: PublicApiError) {
    let mapped = false;
    for (const fieldError of error.fieldErrors) {
      const field = fieldError.field.replace(/^contact\./, "") as keyof ContactForm;
      if (CONTACT_FIELDS.includes(field)) {
        setError(field, {
          type: "server",
          message: "Valeur refusée par la boutique. Vérifiez ce champ.",
        });
        mapped = true;
      }
    }
    return mapped;
  }

  function handleOrderError(error: PublicApiError) {
    if (
      error.code === "QUOTE_CHANGED" ||
      error.code === "OUT_OF_STOCK" ||
      error.code === "ITEM_UNAVAILABLE"
    ) {
      setAcceptance((current) => ({
        everAccepted: current.everAccepted,
        acceptedFingerprint: null,
      }));
      keyRef.current = null;
      setSubmitError(null);
      setReconfirmationMessage(frenchErrorMessage(error.code));
      setReloadToken((value) => value + 1);
      return;
    }
    if (error.code === "IDEMPOTENCY_CONFLICT") {
      keyRef.current = null;
    }
    if (error.code === "INVALID_INPUT") {
      const mapped = applyServerFieldErrors(error);
      setSubmitError(
        mapped
          ? "Certaines informations ont été refusées par la boutique. Corrigez les champs signalés."
          : frenchErrorMessage("INVALID_INPUT"),
      );
      return;
    }
    setSubmitError(frenchErrorMessage(error.code));
  }

  async function submitOrder() {
    if (submittingLock.current) return;
    if (
      !requestKey ||
      !settledQuote ||
      !settledQuote.valid ||
      !settledQuote.fingerprint ||
      needsReconfirmation ||
      quoteLoading ||
      quoteError ||
      !deliveryOptionId
    ) {
      return;
    }

    const validFields = await trigger();
    if (!validFields) return;
    if (submittingLock.current) return;

    submittingLock.current = true;
    setSubmitting(true);
    setSubmitError(null);

    const items = lines.map(({ variantId, quantity }) => ({ variantId, quantity }));
    const contact = cleanContact(getValues());

    try {
      let fresh: Quote;
      try {
        fresh = await requestQuote({ items, deliveryOptionId });
      } catch (reason) {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        const code = reason instanceof PublicApiError ? reason.code : "NETWORK_ERROR";
        setSubmitError(frenchErrorMessage(code));
        return;
      }

      if (!fresh.valid || !fresh.fingerprint) {
        setOutcome({ key: requestKey, status: "success", quote: fresh });
        setAcceptance((current) => ({
          everAccepted: current.everAccepted,
          acceptedFingerprint: null,
        }));
        keyRef.current = null;
        setReconfirmationMessage(
          "Le panier a changé avant la confirmation : vérifiez les avertissements puis ajustez votre panier.",
        );
        return;
      }

      if (fresh.fingerprint !== settledQuote.fingerprint || fresh.fingerprint !== acceptance.acceptedFingerprint) {
        setOutcome({ key: requestKey, status: "success", quote: fresh });
        setAcceptance((current) => ({
          everAccepted: current.everAccepted,
          acceptedFingerprint: null,
        }));
        keyRef.current = null;
        setReconfirmationMessage(frenchErrorMessage("QUOTE_CHANGED"));
        return;
      }

      const payload: DemoOrderRequest = {
        items,
        deliveryOptionId,
        quoteFingerprint: fresh.fingerprint,
        contact,
      };
      const key = keyFor(payload);
      const receipt = await submitDemoOrder(payload, key);
      const stored = saveReceipt(receipt);
      setCompletedReceipt(receipt);
      clearCart();
      keyRef.current = null;
      if (stored) router.replace("/commande/confirmation");
    } catch (reason) {
      if (reason instanceof PublicApiError) {
        handleOrderError(reason);
      } else {
        setSubmitError(frenchErrorMessage("NETWORK_ERROR"));
      }
    } finally {
      submittingLock.current = false;
      setSubmitting(false);
    }
  }

  if (!hydrated) {
    return (
      <div role="status" className="surface-card mt-8 flex items-center gap-3 p-6 text-muted">
        <LoaderCircle aria-hidden="true" size={20} className="text-accent motion-safe:animate-spin" />
        Chargement de votre panier…
      </div>
    );
  }

  if (completedReceipt) {
    return (
      <div className="surface-card mt-8 p-7 sm:p-10" role="status">
        <p className="eyebrow">Simulation terminée</p>
        <h2 className="section-title mt-2">Commande de démonstration confirmée</h2>
        <p className="mt-4 leading-relaxed text-muted">
          Aucun paiement réel n’a été effectué. Votre panier a été vidé après la confirmation de
          la boutique.
        </p>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">Référence</dt>
            <dd className="font-semibold text-ink">{completedReceipt.orderNumber}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Total</dt>
            <dd className="font-semibold text-ink">{formatMillimes(completedReceipt.totalMillimes)}</dd>
          </div>
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/commande/confirmation" className="action">Voir la confirmation</Link>
          <Link href="/boutique" className="action-secondary">Continuer la découverte</Link>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="surface-card mt-8 p-7 sm:p-10">
        <h2 className="font-display text-2xl">Votre panier est vide</h2>
        <p className="mt-3 leading-relaxed text-muted">
          Ajoutez au moins un article à votre panier pour lancer une commande de démonstration.
        </p>
        <Link href="/boutique" className="action mt-5">Découvrir la boutique</Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submitOrder();
      }}
      aria-busy={submitting}
      className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]"
    >
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="livraison-titre" className="surface-card p-5 sm:p-6">
          <h2 id="livraison-titre" className="font-display text-2xl">Livraison (démonstration)</h2>
          <p className="mt-2 text-sm text-muted">
            Options et frais fictifs fournis par la boutique pour la simulation.
          </p>
          {deliveryOptions.length === 0 ? (
            <p role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
              Aucune option de livraison n’est disponible pour le moment.
            </p>
          ) : (
            <fieldset
              disabled={submitting}
              aria-labelledby="livraison-titre"
              className="mt-4 min-w-0 space-y-3 border-0 p-0"
            >
              <legend className="sr-only">Choisir une option de livraison</legend>
              {deliveryOptions.map((option) => {
                const active = deliveryOptionId === option.id;
                return (
                  <label
                    key={option.id}
                    className={
                      active
                        ? "flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-accent bg-powder/40 px-4 py-3"
                        : "flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-3 hover:border-accent"
                    }
                  >
                    <input
                      type="radio"
                      name="deliveryOptionId"
                      value={option.id}
                      checked={active}
                      onChange={() => handleDeliveryChange(option.id)}
                      className="h-4 w-4 accent-[#75484b]"
                    />
                    <span className="grow text-sm font-medium text-ink">{option.name}</span>
                    <span className="text-sm font-semibold text-ink">
                      {formatMillimes(option.feeMillimes)}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
        </section>

        <section aria-labelledby="recap-panier-titre" className="surface-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="recap-panier-titre" className="font-display text-2xl">Récapitulatif du panier</h2>
            <Link href="/panier" className="nav-link text-sm">Modifier le panier</Link>
          </div>

          {quoteError && (
            <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
              <p className="font-semibold">Vérification impossible</p>
              <p className="mt-1 text-muted">{quoteError}</p>
              {!noDelivery && (
                <button
                  type="button"
                  className="action-secondary mt-3"
                  onClick={() => setReloadToken((value) => value + 1)}
                >
                  Réessayer la vérification
                </button>
              )}
            </div>
          )}

          {quoteLoading && quote && (
            <p role="status" className="mt-4 flex items-center gap-2 text-sm text-muted">
              <LoaderCircle aria-hidden="true" size={16} className="text-accent motion-safe:animate-spin" />
              Mise à jour du récapitulatif…
            </p>
          )}

          {!quote && quoteLoading && (
            <div role="status" className="mt-4 space-y-3">
              <p className="flex items-center gap-2 text-sm text-muted">
                <LoaderCircle aria-hidden="true" size={16} className="text-accent motion-safe:animate-spin" />
                Vérification des prix et disponibilités…
              </p>
              <div className="h-16 rounded-2xl bg-powder" aria-hidden="true" />
            </div>
          )}

          {!quote && !quoteLoading && !quoteError && (
            <p className="mt-4 text-sm text-muted">Le récapitulatif sera affiché dès la vérification terminée.</p>
          )}

          {quote && (
            <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-paper">
              {quote.items.map((item) => (
                <li key={item.variantId} className="flex items-start gap-4 p-4">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-powder">
                    {item.image ? (
                      <Image
                        src={mediaUrl(item.image.id)}
                        alt={item.image.altText}
                        fill
                        unoptimized
                        sizes="56px"
                        className="object-cover"
                      />
                    ) : (
                      <div aria-hidden="true" className="flex h-full w-full items-center justify-center font-display text-accent/70">
                        D
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 grow">
                    <p className="font-medium text-ink">{item.productName ?? "Article indisponible"}</p>
                    <p className="text-sm text-muted">
                      {item.variantLabel ?? "Référence retirée du catalogue"}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      Quantité : {item.quantity}
                      {item.unitPriceMillimes !== null
                        ? ` · ${formatMillimes(item.unitPriceMillimes)} l’unité`
                        : ""}
                    </p>
                    {item.issue && (
                      <p className="mt-2 text-sm font-medium text-danger">
                        {item.issue === "UNAVAILABLE"
                          ? "Cet article n’est plus disponible."
                          : "Stock insuffisant pour la quantité demandée."}
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-ink">
                    {item.issue === "UNAVAILABLE" ? "—" : formatMillimes(item.lineTotalMillimes)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="coordonnees-titre" className="surface-card p-5 sm:p-6">
          <h2 id="coordonnees-titre" className="font-display text-2xl">Vos coordonnées fictives</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Ces champs sont préremplis avec une identité de test. N’utilisez pas de vraies données
            personnelles : elles ne sont ni affichées dans l’URL, ni conservées dans le navigateur.
          </p>
          <fieldset disabled={submitting} className="mt-4 min-w-0 border-0 p-0">
            <legend className="sr-only">Coordonnées fictives de démonstration</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-fullName" className="field-label">Nom complet (fictif)</label>
                <input
                  id="contact-fullName"
                  type="text"
                  autoComplete="off"
                  aria-invalid={errors.fullName ? "true" : undefined}
                  aria-describedby={errors.fullName ? "contact-fullName-error" : undefined}
                  className="field-input"
                  {...register("fullName")}
                />
                {errors.fullName && (
                  <p id="contact-fullName-error" role="alert" className="field-error">
                    {errors.fullName.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="contact-email" className="field-label">E-mail (fictif)</label>
                <input
                  id="contact-email"
                  type="email"
                  autoComplete="off"
                  aria-invalid={errors.email ? "true" : undefined}
                  aria-describedby={errors.email ? "contact-email-error" : undefined}
                  className="field-input"
                  {...register("email")}
                />
                {errors.email && (
                  <p id="contact-email-error" role="alert" className="field-error">
                    {errors.email.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="contact-phone" className="field-label">Téléphone (fictif)</label>
                <input
                  id="contact-phone"
                  type="tel"
                  autoComplete="off"
                  aria-invalid={errors.phone ? "true" : undefined}
                  aria-describedby={errors.phone ? "contact-phone-error" : undefined}
                  className="field-input"
                  {...register("phone")}
                />
                {errors.phone && (
                  <p id="contact-phone-error" role="alert" className="field-error">
                    {errors.phone.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="contact-postalCode" className="field-label">Code postal (fictif)</label>
                <input
                  id="contact-postalCode"
                  type="text"
                  autoComplete="off"
                  aria-invalid={errors.postalCode ? "true" : undefined}
                  aria-describedby={errors.postalCode ? "contact-postalCode-error" : undefined}
                  className="field-input"
                  {...register("postalCode")}
                />
                {errors.postalCode && (
                  <p id="contact-postalCode-error" role="alert" className="field-error">
                    {errors.postalCode.message}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="contact-address" className="field-label">Adresse (fictive)</label>
                <input
                  id="contact-address"
                  type="text"
                  autoComplete="off"
                  aria-invalid={errors.address ? "true" : undefined}
                  aria-describedby={errors.address ? "contact-address-error" : undefined}
                  className="field-input"
                  {...register("address")}
                />
                {errors.address && (
                  <p id="contact-address-error" role="alert" className="field-error">
                    {errors.address.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="contact-city" className="field-label">Ville (fictive)</label>
                <input
                  id="contact-city"
                  type="text"
                  autoComplete="off"
                  aria-invalid={errors.city ? "true" : undefined}
                  aria-describedby={errors.city ? "contact-city-error" : undefined}
                  className="field-input"
                  {...register("city")}
                />
                {errors.city && (
                  <p id="contact-city-error" role="alert" className="field-error">
                    {errors.city.message}
                  </p>
                )}
              </div>
            </div>
          </fieldset>
        </section>
      </div>

      <aside aria-labelledby="total-titre" className="lg:sticky lg:top-6 lg:self-start">
        <div className="surface-card p-5 sm:p-6">
          <h2 id="total-titre" className="font-display text-2xl">Total de la démonstration</h2>

          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Sous-total</dt>
              <dd className="font-semibold text-ink" data-testid="checkout-subtotal">
                {quote ? formatMillimes(quote.subtotalMillimes) : "…"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">
                Livraison{quote?.deliveryOption ? ` · ${quote.deliveryOption.name}` : ""}
              </dt>
              <dd className="font-semibold text-ink" data-testid="checkout-shipping">
                {quote && quote.shippingMillimes !== null
                  ? formatMillimes(quote.shippingMillimes)
                  : "…"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-lg font-semibold text-ink" data-testid="checkout-total">
                {quote && quote.totalMillimes !== null
                  ? formatMillimes(quote.totalMillimes)
                  : "…"}
              </dd>
            </div>
          </dl>

          {settledQuote && !settledQuote.valid && (
            <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
              <p className="font-semibold">La commande ne peut pas être confirmée</p>
              {reconfirmationMessage && <p className="mt-1 text-muted">{reconfirmationMessage}</p>}
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                {settledQuote.issues.map((issue) => (
                  <li key={`${issue.variantId}-${issue.code}`}>{ISSUE_SUMMARY[issue.code]}</li>
                ))}
              </ul>
              <Link href="/panier" className="action-secondary mt-3 w-full">Ajuster le panier</Link>
            </div>
          )}

          {needsReconfirmation && settledQuote?.fingerprint && (
            <div role="alert" className="mt-4 rounded-2xl border border-accent bg-powder/60 p-4 text-sm text-ink">
              <p className="font-semibold">Le récapitulatif a changé</p>
              <p className="mt-1">
                {reconfirmationMessage ??
                  "Les prix, la livraison ou la disponibilité ont été mis à jour. Vérifiez le nouveau total puis confirmez-le à nouveau."}
              </p>
              <button
                type="button"
                className="action-secondary mt-3 w-full"
                onClick={acceptUpdatedQuote}
                disabled={quoteLoading || Boolean(quoteError)}
              >
                J’accepte le nouveau récapitulatif
              </button>
            </div>
          )}

          {submitError && (
            <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-paper p-4 text-sm text-ink">
              {submitError}
            </div>
          )}

          <div className="mt-5">
            <button
              type="submit"
              className="action w-full"
              disabled={!canSubmit}
              aria-busy={submitting}
            >
              {submitting ? (
                <>
                  <LoaderCircle aria-hidden="true" size={16} className="motion-safe:animate-spin" />
                  Envoi de la commande de démonstration…
                </>
              ) : (
                "Confirmer la commande de démonstration"
              )}
            </button>
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
              <LockKeyhole aria-hidden="true" size={14} className="mt-0.5 shrink-0" />
              Aucun paiement ne sera demandé et aucune commande réelle ne sera passée. Le bouton
              reste désactivé tant que le récapitulatif n’est pas vérifié et accepté.
            </p>
          </div>
        </div>
      </aside>
    </form>
  );
}
