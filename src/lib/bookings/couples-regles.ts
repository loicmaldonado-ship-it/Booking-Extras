// Couples dans une journée de Bookings (30/12/2026) — règles pures, sans import, pour être testées telles quelles.
// Loïc : « Quand un couple est envoyé en booking il faut qu'on ait la fiche du 2ème aussi », « des warning, attention
// il manque le/la partenaire », « une option où on peut mettre nous les couples aussi ».

// Qui ne vient plus (mêmes statuts que le reste du site).
const ABSENTS = new Set(["annulé", "indisponible", "a_annuler", "a_rebooker"]);

export const neVientPlus = (statut: string | null | undefined): boolean => ABSENTS.has(statut ?? "");

// Où en est le ou la partenaire dans la journée : là, pas dans la journée, ou dans la journée mais ne vient plus.
export type EtatPartenaire = "present" | "absent" | "sorti";
export function etatPartenaire(statutDuPartenaire: string | null | undefined): EtatPartenaire {
  if (statutDuPartenaire === null || statutDuPartenaire === undefined) return "absent";
  return neVientPlus(statutDuPartenaire) ? "sorti" : "present";
}

export type LigneCouple = {
  id: string;
  figurantId: string | null;
  statut: string;
  nom: string;
  partenaire: { id: string; nom: string; manuel: boolean } | null;
};

export type CoupleIncomplet = { id: string; personne: string; partenaire: string; etat: "absent" | "sorti" };

// Les couples incomplets de la journée : une personne qui vient, dont le ou la partenaire manque ou ne vient plus.
// Une personne qui ne vient plus elle-même n'avertit de rien. Par ordre des noms.
export function couplesIncomplets(lignes: readonly LigneCouple[]): CoupleIncomplet[] {
  const statutPar = new Map(lignes.filter((l) => l.figurantId).map((l) => [l.figurantId as string, l.statut]));
  return lignes
    .filter((l) => l.partenaire && !neVientPlus(l.statut))
    .map((l) => ({ l, etat: etatPartenaire(statutPar.get(l.partenaire!.id)) }))
    .filter((x): x is { l: LigneCouple; etat: "absent" | "sorti" } => x.etat !== "present")
    .map(({ l, etat }) => ({ id: l.id, personne: l.nom, partenaire: l.partenaire!.nom, etat }))
    .sort((a, b) => a.personne.localeCompare(b.personne, "fr"));
}

// « ⚠️ 2 couples incomplets dans cette journée : il manque A (partenaire de B) ; C ne vient plus (partenaire de D). »
export function phraseIncomplets(liste: readonly CoupleIncomplet[]): string {
  if (liste.length === 0) return "";
  const details = liste.map((c) =>
    c.etat === "absent" ? `il manque ${c.partenaire} (partenaire de ${c.personne})` : `${c.partenaire} ne vient plus (partenaire de ${c.personne})`
  );
  return `${liste.length} couple${liste.length > 1 ? "s" : ""} incomplet${liste.length > 1 ? "s" : ""} dans cette journée : ${details.join(" ; ")}.`;
}

// Ce que la sélection permet : former un couple (exactement deux personnes, aucune déjà en couple), ou séparer
// un couple posé par l'équipe (un couple venu d'une candidature à deux ne se sépare pas ici).
export function choixCouple(selection: readonly LigneCouple[]): { former: boolean; separer: LigneCouple[] } {
  const personnes = selection.filter((l) => l.figurantId);
  const former =
    selection.length === 2 && personnes.length === 2 && personnes[0].figurantId !== personnes[1].figurantId && personnes.every((l) => !l.partenaire);
  // Une seule ligne par couple : si les deux sont cochés, on ne garde que la première.
  const vus = new Set<string>();
  const separer = personnes.filter((l) => {
    if (!l.partenaire?.manuel || vus.has(l.figurantId as string)) return false;
    vus.add(l.figurantId as string);
    vus.add(l.partenaire.id);
    return true;
  });
  return { former, separer };
}

// Dans une liste déjà triée : le ou la partenaire vient juste après la première des deux personnes (les autres ne
// bougent pas). Sans effet quand l'autre n'est pas dans la liste. Sert au trombi, où un couple sort côte à côte.
export function rapprocherPartenaires<T>(items: readonly T[], idDe: (item: T) => string, partenaireDe: (id: string) => string | undefined): T[] {
  const parId = new Map(items.map((i) => [idDe(i), i]));
  const places = new Set<T>();
  const resultat: T[] = [];
  for (const item of items) {
    if (places.has(item)) continue;
    places.add(item);
    resultat.push(item);
    const autreId = partenaireDe(idDe(item));
    const autre = autreId ? parId.get(autreId) : undefined;
    if (autre && !places.has(autre)) {
      places.add(autre);
      resultat.push(autre);
    }
  }
  return resultat;
}
