// Lien vers une page web saisi à la main (agent ou équipe) : « monsite.fr/xxx » devient « https://monsite.fr/xxx ».
// null = champ vide ; "invalide" = ce n'est pas une adresse web.
export function lienPropre(v: string): string | null | "invalide" {
  const t = v.trim();
  if (!t) return null;
  const avecProtocole = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(avecProtocole);
    if (!["http:", "https:"].includes(u.protocol) || !u.hostname.includes(".")) return "invalide";
    return u.toString().slice(0, 400);
  } catch {
    return "invalide";
  }
}
