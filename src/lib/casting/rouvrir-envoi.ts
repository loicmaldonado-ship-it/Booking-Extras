// Rouvrir l'envoi d'un profil : une fois sa selftape transmise, le lien du figurant répond « Déjà envoyé » pour toujours
// (et la base refuse tout nouveau dépôt). Pour redemander un envoi (casting repris, nouvelle version demandée), l'équipe
// rouvre l'envoi : le même lien refonctionne, les fichiers déjà reçus restent visibles jusqu'à ce qu'ils soient remplacés.
import type { BookingStatut } from "@/lib/bookings/types";

// Le statut ne ferme plus le dépôt (13/12/2026) : seul un envoi déjà transmis le ferme, avec la date limite du rôle.
// Rouvrir n'est donc utile qu'après un envoi, et plus aucun statut ne l'empêche.
export type Reouverture = { action: "rien" } | { action: "rouvrir"; statut: BookingStatut | null };

export function decisionReouverture(entry: { submitted_at: string | null; statut: BookingStatut }): Reouverture {
  if (!entry.submitted_at) return { action: "rien" };
  // « À traiter » et « Complet » repassent en « Incomplet » : il manque de nouveau l'envoi de la personne. Les autres
  // statuts (validé, confirmé, à relancer…) sont conservés.
  return { action: "rouvrir", statut: entry.statut === "envoyé" || entry.statut === "attente_validation" ? "proposé" : null };
}
