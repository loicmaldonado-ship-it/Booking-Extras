// Dernier échange avec une personne, écrit sur sa carte (30/12/2026) : « Éléa lui a écrit il y a 2 jours », pour ne pas
// écrire deux fois à la même personne. Fichier sans dépendance : lu tel quel par les tests.

export type DernierEchange = {
  sens: "envoi" | "reponse";
  canal: "message" | "texto";
  categorie: string | null;
  le: string;
  // Prénom de la personne de l'équipe (envois seulement).
  par: string | null;
};

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const jourParis = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

// « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours », puis la date au-delà d'un mois.
export function ilYA(iso: string, maintenant: string): string {
  const alors = new Date(iso);
  const ici = new Date(maintenant);
  const ecart = Math.max(0, ici.getTime() - alors.getTime());
  if (ecart < MINUTE) return "à l'instant";
  if (ecart < HEURE) return `il y a ${Math.floor(ecart / MINUTE)} min`;
  const jours = Math.round((Date.parse(jourParis(ici)) - Date.parse(jourParis(alors))) / (24 * HEURE));
  if (jours <= 0 || ecart < 12 * HEURE) return `il y a ${Math.floor(ecart / HEURE)} h`;
  if (jours === 1) return "hier";
  if (jours <= 31) return `il y a ${jours} jours`;
  return `le ${alors.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "2-digit" })}`;
}

export function phraseEchange(e: DernierEchange, maintenant: string): string {
  const quand = ilYA(e.le, maintenant);
  if (e.sens === "reponse") return `A répondu ${e.canal === "texto" ? "par texto " : ""}${quand}`;
  const quoi = e.canal === "texto" ? "un texto" : e.categorie === "convocation" ? "la convocation" : null;
  const par = (e.par ?? "").trim();
  if (!par) return `${quoi === "un texto" ? "Texto envoyé" : quoi ? "Convocation envoyée" : "Message envoyé"} ${quand}`;
  return `${par} lui a ${quoi ? `envoyé ${quoi}` : "écrit"} ${quand}`;
}
