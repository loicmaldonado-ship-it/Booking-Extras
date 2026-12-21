// Liste des annonces en cartes (10/12/2026) : recherche et filtres appliqués tout de suite, sans bouton « Filtrer ».
// Calculé ici, sans accès à la base, pour être testé.

export type AnnonceCarte = {
  id: string;
  titre: string;
  projetId: string;
  projetNom: string | null;
  ouverte: boolean;
  enLigne: boolean;
  // VIP : ouverte mais absente des listes publiques (lien seulement).
  vip?: boolean;
  date: string | null;
  lieu: string | null;
  // Candidatures de l'annonce (hors profils envoyés en booking ou en réserve), et celles pas encore rangées.
  total: number;
  aTrier: number;
  href: string;
};

export type EtatAnnonce = "toutes" | "ouvertes" | "a_trier" | "masquees" | "fermees";

export const ETATS: { cle: EtatAnnonce; label: string }[] = [
  { cle: "toutes", label: "Toutes" },
  { cle: "ouvertes", label: "Ouvertes" },
  { cle: "a_trier", label: "📥 À trier" },
  { cle: "masquees", label: "🙈 Masquées" },
  { cle: "fermees", label: "Fermées" },
];

const DANS_ETAT: Record<EtatAnnonce, (a: AnnonceCarte) => boolean> = {
  toutes: () => true,
  ouvertes: (a) => a.ouverte,
  a_trier: (a) => a.aTrier > 0,
  masquees: (a) => a.ouverte && !a.enLigne,
  fermees: (a) => !a.ouverte,
};

export function compterEtats(annonces: AnnonceCarte[]): Record<EtatAnnonce, number> {
  const n = { toutes: 0, ouvertes: 0, a_trier: 0, masquees: 0, fermees: 0 };
  for (const a of annonces) for (const e of ETATS) if (DANS_ETAT[e.cle](a)) n[e.cle]++;
  return n;
}

function sansAccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr-FR");
}

// Recherche sans accents ni majuscules dans le titre, le lieu et le nom du projet. Dans le résultat : les annonces
// ouvertes d'abord, puis la date recherchée la plus récente, puis le titre.
export function filtrerAnnonces(
  annonces: AnnonceCarte[],
  filtre: { recherche: string; etat: EtatAnnonce; projetId: string | null }
): AnnonceCarte[] {
  const mots = sansAccent(filtre.recherche).split(/\s+/).filter(Boolean);
  return annonces
    .filter((a) => {
      if (filtre.projetId && a.projetId !== filtre.projetId) return false;
      if (!DANS_ETAT[filtre.etat](a)) return false;
      if (mots.length === 0) return true;
      const texte = sansAccent([a.titre, a.lieu, a.projetNom].filter(Boolean).join(" "));
      return mots.every((m) => texte.includes(m));
    })
    .sort(
      (a, b) =>
        Number(b.ouverte) - Number(a.ouverte) ||
        (b.date ?? "").localeCompare(a.date ?? "") ||
        a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" })
    );
}

// L'état demandé dans l'adresse (?statut=ouverte) : on retombe sur « Toutes » si la valeur n'existe pas.
export function etatDepuisParam(statut: string | undefined): EtatAnnonce {
  if (statut === "ouverte") return "ouvertes";
  if (statut === "fermée") return "fermees";
  return ETATS.some((e) => e.cle === statut) ? (statut as EtatAnnonce) : "toutes";
}
