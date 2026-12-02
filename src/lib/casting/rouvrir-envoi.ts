// Rouvrir l'envoi d'un profil : une fois son selftape transmis, le lien du figurant répond « Déjà envoyé » pour toujours
// (et la base refuse tout nouveau dépôt). Pour redemander un envoi (casting repris, nouvelle version demandée), l'équipe
// rouvre l'envoi : le même lien refonctionne, les fichiers déjà reçus restent visibles jusqu'à ce qu'ils soient remplacés.
import type { BookingStatut } from "@/lib/bookings/types";

// Statuts qui verrouillent le dépôt côté base (voir isCastingSubmissionLocked et le verrou de stockage).
export const STATUTS_DEPOT_FERME: BookingStatut[] = ["attente_validation", "valide", "confirmé", "indisponible", "annulé"];
// Statuts qu'on ne rouvre pas d'office : la personne est validée, confirmée ou sortie du casting. À changer d'abord à la main.
const STATUTS_NON_ROUVERTS: BookingStatut[] = ["valide", "confirmé", "indisponible", "annulé"];

export type Reouverture =
  | { action: "rien" }
  | { action: "rouvrir"; statut: BookingStatut | null }
  | { action: "refuser"; raison: string };

export function decisionReouverture(entry: { submitted_at: string | null; statut: BookingStatut }): Reouverture {
  const ferme = !!entry.submitted_at || STATUTS_DEPOT_FERME.includes(entry.statut);
  if (!ferme) return { action: "rien" };
  if (STATUTS_NON_ROUVERTS.includes(entry.statut)) {
    return { action: "refuser", raison: "son statut est validé, confirmé, indisponible ou annulé : change d'abord son statut" };
  }
  // « À traiter » et « Complet » repassent en « Incomplet » : il manque de nouveau l'envoi de la personne.
  return { action: "rouvrir", statut: entry.statut === "envoyé" || entry.statut === "attente_validation" ? "proposé" : null };
}
