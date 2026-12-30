// Petites règles de la journée de Bookings (30/12/2026) — pures, sans import, pour être testées telles quelles.

// --- 1. Avant d'envoyer les convocations : ce qui manque, avec les noms.
export type LigneConvocation = { nom: string; heure: string | null | undefined; email: string | null | undefined; statut: string; dejaEnvoyee: boolean };
export type VerifConvocation = { sansHeure: string[]; sansEmail: string[]; neViennentPlus: string[] };

const SORTIS = new Set(["annulé", "indisponible", "a_annuler", "a_rebooker"]);
const parNom = (a: string, b: string) => a.localeCompare(b, "fr");

// sansEmail : dans la sélection mais ne recevront rien. sansHeure / neViennentPlus : parmi celles et ceux à qui la
// convocation partirait (un mail, pas encore convoqué·e).
export function verifierConvocations(selection: readonly LigneConvocation[]): VerifConvocation {
  const aEnvoyer = selection.filter((l) => !!l.email && !l.dejaEnvoyee);
  return {
    sansHeure: aEnvoyer.filter((l) => !l.heure).map((l) => l.nom).sort(parNom),
    sansEmail: selection.filter((l) => !l.email).map((l) => l.nom).sort(parNom),
    neViennentPlus: aEnvoyer.filter((l) => SORTIS.has(l.statut)).map((l) => l.nom).sort(parNom),
  };
}

export function rienAVerifier(v: VerifConvocation): boolean {
  return v.sansHeure.length === 0 && v.sansEmail.length === 0 && v.neViennentPlus.length === 0;
}

// « A, B, C et 4 autres » : jamais une liste interminable dans une fenêtre.
export function listeCourte(noms: readonly string[], max = 6): string {
  if (noms.length <= max) return noms.join(", ");
  const reste = noms.length - max;
  return `${noms.slice(0, max).join(", ")} et ${reste} autre${reste > 1 ? "s" : ""}`;
}

// --- 2. Déjà booké·e ailleurs ce jour-là : les autres projets que la personne connectée peut voir.
export type BookingAilleurs = { figurantId: string; projetId: string; projetNom: string; statut: string };

// Par personne : noms des autres projets où elle vient le même jour (triés, sans doublon). Un projet que la personne
// connectée ne peut pas voir n'est jamais nommé ; un booking annulé ou désisté là-bas ne compte pas.
export function ailleursParFigurant(lignes: readonly BookingAilleurs[], projetsVisibles: ReadonlySet<string> | null): Map<string, string[]> {
  const resultat = new Map<string, string[]>();
  for (const l of lignes) {
    if (SORTIS.has(l.statut)) continue;
    if (projetsVisibles && !projetsVisibles.has(l.projetId)) continue;
    const noms = resultat.get(l.figurantId) ?? [];
    if (!noms.includes(l.projetNom)) noms.push(l.projetNom);
    resultat.set(l.figurantId, noms);
  }
  for (const noms of resultat.values()) noms.sort(parNom);
  return resultat;
}

export function phraseAilleurs(projets: readonly string[]): string {
  return projets.length === 0 ? "" : `Aussi sur ${projets.join(", ")} ce jour-là`;
}

// --- 3. Femmes / hommes en tête de journée : parmi celles et ceux qui viennent.
const ORDRE_GENRES = ["Femme", "Homme", "Non-binaire", "Autre"];
const PLURIEL: Record<string, [string, string]> = {
  Femme: ["femme", "femmes"],
  Homme: ["homme", "hommes"],
  "Non-binaire": ["personne non binaire", "personnes non binaires"],
  Autre: ["autre", "autres"],
};

export function compterGenres(genres: readonly (string | null | undefined)[]): { genre: string; nombre: number; libelle: string }[] {
  const comptes = new Map<string, number>();
  for (const g of genres) {
    const cle = g && g.trim() ? g.trim() : "";
    comptes.set(cle, (comptes.get(cle) ?? 0) + 1);
  }
  const rang = (g: string) => (g === "" ? 99 : ORDRE_GENRES.indexOf(g) === -1 ? 50 : ORDRE_GENRES.indexOf(g));
  return Array.from(comptes, ([genre, nombre]) => {
    const mots = PLURIEL[genre];
    const libelle = genre === "" ? `${nombre} sans genre renseigné` : mots ? `${nombre} ${mots[nombre > 1 ? 1 : 0]}` : `${nombre} ${genre}`;
    return { genre, nombre, libelle };
  }).sort((a, b) => rang(a.genre) - rang(b.genre) || a.genre.localeCompare(b.genre, "fr"));
}
