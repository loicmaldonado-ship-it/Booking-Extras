// Vue globale du Casting (16/12/2026, demande de Loïc : « un tableau récap, comme la vue globale de Booking : qui est
// dans tel rôle, combien, qui a envoyé sa selftape, qui est confirmé, qui est en attente »). Les quinze statuts du
// casting sont regroupés en sept étapes, de la sélection à la confirmation : une colonne par étape.
import type { BookingStatut } from "@/lib/bookings/types";

export type Etape = "selectionne" | "attente_selftape" | "recue" | "en_cours" | "valide" | "confirme" | "ecarte";

export const ETAPES: { cle: Etape; titre: string; aide: string }[] = [
  { cle: "selectionne", titre: "Sélectionné·es", aide: "Mis·es dans le rôle (statut Incomplet), rien reçu pour l'instant" },
  { cle: "attente_selftape", titre: "Selftape attendue", aide: "Statut « Attente de selftape »" },
  { cle: "recue", titre: "Selftape reçue", aide: "À traiter ou Complet" },
  { cle: "en_cours", titre: "En cours", aide: "Créneau proposé, à relancer, à rappeler, attente de réponse" },
  { cle: "valide", titre: "Validé·es", aide: "Statut « Validé »" },
  { cle: "confirme", titre: "CONFIRMÉ·ES", aide: "Statut « CONFIRMÉ »" },
  { cle: "ecarte", titre: "Indispo / annulé·es", aide: "Indisponible, à annuler, annulé, à rebooker" },
];

const PAR_STATUT: Record<BookingStatut, Etape> = {
  proposé: "selectionne",
  attente_selftape: "attente_selftape",
  envoyé: "recue",
  attente_validation: "recue",
  creneau_propose: "en_cours",
  attente_reponse_booking: "en_cours",
  a_relancer: "en_cours",
  doit_rappeler: "en_cours",
  a_rappeler: "en_cours",
  valide: "valide",
  confirmé: "confirme",
  indisponible: "ecarte",
  a_annuler: "ecarte",
  annulé: "ecarte",
  a_rebooker: "ecarte",
};

// Une selftape reçue fait passer « Sélectionné·e » ou « Selftape attendue » en « Selftape reçue », même si le statut n'a
// pas encore été changé à la main.
export function etapeDe(e: { statut: BookingStatut; submitted_at?: string | null }): Etape {
  const etape = PAR_STATUT[e.statut] ?? "en_cours";
  if (e.submitted_at && (etape === "selectionne" || etape === "attente_selftape")) return "recue";
  return etape;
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
