export function parseHttpOrigin(value: string, variable: string): URL {
  const url = URL.parse(value);

  if (
    !url ||
    !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value) ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error(`${variable} doit être une origine HTTP(S) sans identifiants, chemin, requête ni fragment.`);
  }

  return url;
}
