// Formatage monétaire centralisé : les montants sont des entiers en millimes TND.
const MAX_MILLIMES = 2_147_483_647;

export function formatMillimes(millimes: number): string {
  if (!Number.isSafeInteger(millimes)) {
    throw new RangeError("Le montant doit être un entier de millimes.");
  }
  const sign = millimes < 0 ? "-" : "";
  const absolute = Math.abs(millimes);
  const dinars = Math.floor(absolute / 1000);
  const fraction = String(absolute % 1000).padStart(3, "0");
  const grouped = String(dinars).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${grouped},${fraction} DT`;
}

/** Convertit des millimes en saisie de dinar (sans unité) pour les filtres de prix. */
export function formatDinarsInput(millimes: number): string {
  if (!Number.isSafeInteger(millimes) || millimes < 0) return "";
  const dinars = Math.floor(millimes / 1000);
  const fraction = String(millimes % 1000).padStart(3, "0").replace(/0+$/, "");
  return fraction ? `${dinars}.${fraction}` : String(dinars);
}

export type DinarsParseResult =
  | { ok: true; value: number | undefined }
  | { ok: false };

/** Analyse une saisie en dinars (virgule ou point) sans passer par des flottants. */
export function parseDinarsToMillimes(input: string): DinarsParseResult {
  const normalized = input.trim().replace(",", ".");
  if (normalized === "") return { ok: true, value: undefined };
  const match = /^(\d{1,7})(?:\.(\d{1,3}))?$/.exec(normalized);
  if (!match) return { ok: false };
  const dinars = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(3, "0"));
  const millimes = dinars * 1000 + fraction;
  if (!Number.isSafeInteger(millimes) || millimes > MAX_MILLIMES) return { ok: false };
  return { ok: true, value: millimes };
}
