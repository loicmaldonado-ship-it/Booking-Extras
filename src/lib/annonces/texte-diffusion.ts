import { formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";

// Texte qui accompagne l'annonce quand on la partage (copier le texte, partager l'affiche) : titre, projet (nom public),
// lieu, date, description puis le lien pour postuler. Le même sur la page de l'annonce et dans son détail aux Candidatures.
export function texteDiffusionAnnonce(
  annonce: {
    titre: string;
    lieu: string | null;
    date_recherchee: string | null;
    description: string | null;
    projets: { nom: string; confidentiel: boolean; nom_code?: string | null } | null;
  },
  lienPublic: string
): string {
  const lignes = [
    annonce.titre,
    [projetNomPublic(annonce.projets), annonce.lieu, annonce.date_recherchee ? formatDateShort(annonce.date_recherchee) : null]
      .filter(Boolean)
      .join(" · "),
  ];
  if (annonce.description) lignes.push("", annonce.description);
  lignes.push("", `Merci de suivre ce lien pour postuler : ${lienPublic}`);
  return lignes.join("\n");
}
