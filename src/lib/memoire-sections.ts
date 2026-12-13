// Mémoire de « là où on en était » dans chaque section : en revenant dans Casting depuis Annonces, on retombe sur
// la page quittée (silhouettes, boulangers…) plutôt que sur l'accueil de la section. Stockée dans le navigateur.

// 14/12/2026, Loïc : « ne l'applique pas à Base Profils, c'est chiant » — Base Profils rouvre toujours sur son
// accueil. Et dans Casting : « sur le rôle oui, mais pas le profil où on était » — la page mémorisée ne garde pas le
// profil visé (?profil=…, qui fait redescendre l'écran jusqu'à sa carte) ; les rôles ouverts, eux, restent ouverts
// (mémoire de l'écran du Casting).
export const SECTIONS_SANS_MEMOIRE = ["/figurants"];

const PREFIXE = "section-derniere:";
export const MEMOIRE_DUREE_MS = 12 * 60 * 60 * 1000;

type Stocke = { t: number; url: string };

/** Section (adresse du menu) à laquelle appartient une page, ou null (accueil, pages hors menu). */
export function sectionDe(pathname: string, hrefs: string[]): string | null {
  const candidates = hrefs.filter((h) => h !== "/" && (pathname === h || pathname.startsWith(`${h}/`)));
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => b.length - a.length)[0];
}

/** Adresse à mémoriser pour une page, ou null si elle ne doit pas être rouverte telle quelle. */
export function urlAMemoriser(pathname: string, search: string): string | null {
  // Création vide ou choix de projet : à rouvrir, ce serait un écran vide ou une demande déjà traitée.
  if (pathname.includes("/nouveau")) return null;
  const params = new URLSearchParams(search);
  if (params.has("switch")) return null;
  if (pathname === "/casting") params.delete("profil");
  const s = params.toString();
  return s ? `${pathname}?${s}` : pathname;
}

/** Une adresse déjà mémorisée, relue avec les règles d'aujourd'hui (profil visé du Casting retiré). */
function sansProfilVise(url: string): string {
  const [chemin, recherche = ""] = url.split("?");
  return urlAMemoriser(chemin, recherche) ?? chemin;
}

export function memoriserSection(utilisateur: string, section: string, url: string) {
  if (SECTIONS_SANS_MEMOIRE.includes(section)) return;
  try {
    const valeur: Stocke = { t: Date.now(), url };
    window.localStorage.setItem(`${PREFIXE}${utilisateur}:${section}`, JSON.stringify(valeur));
  } catch {
    // stockage indisponible : le menu garde simplement l'adresse habituelle de la section
  }
}

export function derniereUrl(utilisateur: string, section: string): string | null {
  if (SECTIONS_SANS_MEMOIRE.includes(section)) return null;
  try {
    const brut = window.localStorage.getItem(`${PREFIXE}${utilisateur}:${section}`);
    if (!brut) return null;
    const s = JSON.parse(brut) as Stocke;
    if (Date.now() - s.t > MEMOIRE_DUREE_MS) return null;
    // Même contrôle que la redirection après connexion : jamais une adresse extérieure au site.
    if (typeof s.url !== "string" || !s.url.startsWith("/") || s.url.startsWith("//")) return null;
    return sansProfilVise(s.url);
  } catch {
    return null;
  }
}
