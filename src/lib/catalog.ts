export function capitalizeFr(value: string): string {
  if (!value) return value;
  return value.charAt(0).toLocaleUpperCase("fr") + value.slice(1);
}

/** Libellé lisible d'une variante à partir de ses attributs normalisés. */
export function variantLabel(attributes: Record<string, string> | null | undefined): string {
  if (!attributes) return "Version standard";
  const entries = Object.entries(attributes).filter(([, value]) => value.length > 0);
  if (entries.length === 0) return "Version standard";
  return entries
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${capitalizeFr(key)} : ${capitalizeFr(value)}`)
    .join(" · ");
}

export function mediaUrl(id: string): string {
  return `/api/v1/public/media/${encodeURIComponent(id)}`;
}
