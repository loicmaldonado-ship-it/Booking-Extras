// Vue globale du Casting (16/12/2026, demande de Loïc : « un tableau récap, comme la vue globale de Booking : qui est
// dans tel rôle, combien, qui a envoyé sa selftape, qui est confirmé, qui est en attente »).
import type { BookingStatut } from "@/lib/bookings/types";

// Ordre des colonnes de statut, de gauche à droite comme l'avancement d'un profil (16/12/2026, Loïc : « première case
// qui on a dans le rôle […] et après toutes les autres cases c'est différents statuts ») : les statuts sont
// ceux des cartes du Casting, avec les mêmes noms, et seuls ceux où il y a quelqu'un s'affichent.
export const ORDRE_COLONNES: BookingStatut[] = [
  "proposé",
  "attente_selftape",
  "envoyé",
  "attente_validation",
  "a_relancer",
  "doit_rappeler",
  "a_rappeler",
  "creneau_propose",
  "attente_reponse_booking",
  "valide",
  "confirmé",
  "indisponible",
  "a_annuler",
  "annulé",
  "a_rebooker",
];

export function colonnesPresentes(lignes: { statut: BookingStatut }[]): BookingStatut[] {
  const presents = new Set(lignes.map((l) => l.statut));
  const connus = ORDRE_COLONNES.filter((s) => presents.has(s));
  // Un statut inconnu (ajouté plus tard) garde sa colonne, en fin de tableau.
  return [...connus, ...[...presents].filter((s) => !ORDRE_COLONNES.includes(s))];
}

// Où en est la selftape d'un profil, écrit sous sa photo.
export type EtatSelftape = "recue" | "pas_recue" | "presentiel";
export function etatSelftape(e: { submitted_at?: string | null; mode?: string | null }): EtatSelftape {
  if (e.submitted_at) return "recue";
  return (e.mode ?? "selftape") === "presentiel" ? "presentiel" : "pas_recue";
}

// Qui peut recevoir un rappel de selftape : profil en selftape, rien envoyé, pas encore validé, ni indisponible ou annulé.
const STATUTS_RAPPEL: BookingStatut[] = ["proposé", "attente_selftape", "a_relancer"];
export function attendSelftape(e: { statut: BookingStatut; submitted_at?: string | null; mode?: string | null }): boolean {
  return (e.mode ?? "selftape") === "selftape" && !e.submitted_at && STATUTS_RAPPEL.includes(e.statut);
}

// Date de rappel par défaut : le lien reste ouvert au moins 3 jours après le rappel (ou jusqu'à la date du rôle si elle
// est plus tardive).
export function dateRappelParDefaut(dateRole: string | null | undefined, aujourdhui: string): string {
  const d = new Date(`${aujourdhui}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 3);
  const dans3 = d.toISOString().slice(0, 10);
  return dateRole && dateRole > dans3 ? dateRole : dans3;
}

// Parties d'un rôle dans la vue globale (16/12/2026, demande de Loïc : « que ça se sépare dans la carte : dans le lien
// réal / pas présenté / selftape reçue ou pas reçue »). D'abord les personnes montrées au réal ; les autres, pas encore
// présentées, selon leur selftape.
export type PartieRole = "reel" | "recue" | "pas_recue" | "presentiel";
export const PARTIES_ROLE: { value: PartieRole; titre: string }[] = [
  { value: "reel", titre: "👁️ Dans le lien réal" },
  { value: "recue", titre: "🎥 Selftape reçue · pas présenté·es au réal" },
  { value: "pas_recue", titre: "⏳ Selftape pas reçue · pas présenté·es au réal" },
  { value: "presentiel", titre: "📅 Présentiel · pas présenté·es au réal" },
];
export function partieRole(e: { visible_partage?: boolean | null; mode?: string | null; submitted_at?: string | null }): PartieRole {
  if (e.visible_partage) return "reel";
  return etatSelftape(e);
}
