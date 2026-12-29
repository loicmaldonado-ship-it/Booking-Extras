// Pointage le jour J (29/12/2026) : règles pures, sans import, pour être testées telles quelles.

// Qui ne vient plus : jamais dans la liste du pointage.
const SORTIS = new Set(["indisponible", "a_annuler", "annulé", "a_rebooker"]);

export type LignePointage = {
  id: string;
  statut: string;
  prenom: string;
  nom: string;
  arriveLe: string | null;
};

// Deux listes : les personnes attendues (confirmées) et les autres encore en cours (pas de réponse, à relancer…),
// qu'on peut pointer aussi si elles se présentent. Dans chacune : qui n'est pas arrivé d'abord, puis par nom, prénom.
export function rangerPointage<T extends LignePointage>(lignes: T[]): { attendus: T[]; autres: T[] } {
  const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
  const ordre = (a: T, b: T) =>
    Number(Boolean(a.arriveLe)) - Number(Boolean(b.arriveLe)) || collator.compare(a.nom, b.nom) || collator.compare(a.prenom, b.prenom);
  const presents = lignes.filter((l) => !SORTIS.has(l.statut));
  return {
    attendus: presents.filter((l) => l.statut === "confirmé").sort(ordre),
    autres: presents.filter((l) => l.statut !== "confirmé").sort(ordre),
  };
}

// « 07h42 », à l'heure de Paris (le serveur et le téléphone n'ont pas forcément le même fuseau).
export function heurePointage(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(d).replace(":", "h");
}

// Recherche tolérante : sans accents ni majuscules, sur le prénom et le nom.
export function correspondPointage(l: { prenom: string; nom: string }, recherche: string): boolean {
  const cle = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr-FR").trim();
  const mots = cle(recherche).split(/\s+/).filter(Boolean);
  const cible = cle(`${l.prenom} ${l.nom}`);
  return mots.every((m) => cible.includes(m));
}
