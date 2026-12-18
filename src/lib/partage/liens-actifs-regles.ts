// Page Partage (11/12/2026) : tous les liens ouverts d'un projet, quel que soit l'endroit où ils ont été créés.
// Règles pures (libellés, résumés, filtres) : aucun import, pour être testées telles quelles.

export type GenreLien = "costume" | "documents" | "journee" | "essayages" | "tenues" | "validation" | "casting";

// Ordre d'affichage dans un projet : le lien costume d'abord, puis les liens Booking, le Casting à part.
export const ORDRE_GENRES: GenreLien[] = ["costume", "documents", "journee", "essayages", "tenues", "validation", "casting"];

export const GENRES: Record<GenreLien, { icone: string; nom: string; pluriel: string; pour: string; famille: "booking" | "casting"; gerer: string }> = {
  costume: {
    icone: "🧵",
    nom: "Lien costume",
    pluriel: "Costume",
    pour: "Une seule page pour l'équipe costume, en trois onglets : trombis et fiches mensuration, propositions de tenues, essayages.",
    famille: "booking",
    gerer: "",
  },
  documents: {
    icone: "📄",
    nom: "Documents",
    pluriel: "Documents",
    pour: "Trombis et fiches mensuration de toutes les journées du projet.",
    famille: "booking",
    gerer: "",
  },
  journee: {
    icone: "📅",
    nom: "Journée",
    pluriel: "Journées",
    pour: "Trombis et fiches mensuration d'une seule journée.",
    famille: "booking",
    gerer: "Bookings",
  },
  essayages: {
    icone: "👗",
    nom: "Essayages",
    pluriel: "Essayages",
    pour: "Planning des essayages jour par jour, avec les fiches à télécharger.",
    famille: "booking",
    gerer: "Essayages",
  },
  tenues: {
    icone: "👚",
    nom: "Propositions de tenues",
    pluriel: "Tenues",
    pour: "Les tenues proposées en photo par les figurant·es, à valider par l'équipe costume.",
    famille: "booking",
    gerer: "Bookings",
  },
  validation: {
    icone: "✅",
    nom: "Validation",
    pluriel: "Validation",
    pour: "Une sélection de profils à faire valider (mise en scène, production).",
    famille: "booking",
    gerer: "Bookings",
  },
  casting: {
    icone: "🎬",
    nom: "Lien réal",
    pluriel: "Casting",
    pour: "Les profils du casting montrés à la réalisation.",
    famille: "casting",
    gerer: "Casting",
  },
};

export type OptionsDocRegles = { contacts: boolean; age: boolean; ville: boolean; autresDates: boolean; notes: boolean; commentairesProfil: boolean };
export type OptionsReelRegles = { age: boolean; ville: boolean; langues: boolean; taille: boolean; mensurations: boolean; reponses: boolean; avis: boolean; commentairesProfil: boolean };

export type LienActif = {
  cle: string;
  genre: GenreLien;
  projetId: string;
  titre: string;
  url: string;
  apercu: string;
  creeLe: string | null;
  // Ce que le lien montre / ne montre pas, en toutes lettres.
  montre: string[];
  masque: string[];
  visiteurs: number;
  enLigne: number;
  commentaires: number;
  derniereVisite: string | null;
  // Pour agir sur le lien.
  date?: string;
  categorie?: string | null;
  validationId?: string;
  avecContacts?: boolean;
  options?: OptionsDocRegles;
};

// Résumé d'un lien Documents, Essayages ou costume. Le nom, les photos et les mensurations sont toujours montrés.
export function resumeDoc(genre: "documents" | "essayages" | "costume", o: OptionsDocRegles): { montre: string[]; masque: string[] } {
  const lignes: [boolean, string][] = [
    [o.contacts, "téléphone et email"],
    [o.age, "âge"],
    [o.ville, "ville"],
    [o.autresDates, genre === "documents" ? "autres dates du projet" : "dates de tournage"],
  ];
  if (genre !== "documents") lignes.push([o.notes, "notes des essayages"]);
  lignes.push([o.commentairesProfil, "commentaires par profil"]);
  return {
    montre: ["nom, photos, mensurations", ...lignes.filter(([ok]) => ok).map(([, l]) => l)],
    masque: lignes.filter(([ok]) => !ok).map(([, l]) => l),
  };
}

// Lien d'une journée : seul le choix « avec / sans contacts » existe.
export function resumeJournee(avecContacts: boolean): { montre: string[]; masque: string[] } {
  return avecContacts
    ? { montre: ["nom, photos, mensurations", "téléphone et email"], masque: [] }
    : { montre: ["nom, photos, mensurations"], masque: ["téléphone et email"] };
}

export function resumeReel(o: OptionsReelRegles): { montre: string[]; masque: string[] } {
  const lignes: [boolean, string][] = [
    [o.age, "âge"],
    [o.ville, "ville"],
    [o.langues, "langues parlées"],
    [o.taille, "taille"],
    [o.mensurations, "mensurations"],
    [o.reponses, "réponses aux questions"],
    [o.avis, "avis Oui / Peut-être / Non"],
    [o.commentairesProfil, "commentaires par profil"],
  ];
  return {
    montre: ["nom, photos, vidéos", ...lignes.filter(([ok]) => ok).map(([, l]) => l)],
    masque: lignes.filter(([ok]) => !ok).map(([, l]) => l),
  };
}

const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

// Ce qui s'est passé sur le lien, en une phrase.
export function phraseActivite(l: Pick<LienActif, "visiteurs" | "enLigne" | "commentaires">): string {
  if (l.visiteurs === 0 && l.commentaires === 0) return "Personne ne l'a encore ouvert";
  const morceaux = [l.visiteurs === 0 ? "Personne ne l'a ouvert" : `Ouvert par ${pluriel(l.visiteurs, "personne", "personnes")}`];
  if (l.enLigne > 0) morceaux.push(`${l.enLigne} en ligne`);
  if (l.commentaires > 0) morceaux.push(pluriel(l.commentaires, "commentaire", "commentaires"));
  return morceaux.join(" · ");
}

export type ProjetLiens = { id: string; nom: string; archive: boolean; liens: LienActif[] };

const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Range les liens par projet (ordre alphabétique des projets, liens dans l'ordre des genres) et applique la
// recherche et le filtre. Sans « sansLien », un projet sans lien ouvert n'apparaît pas.
export function rangerLiens(
  projets: { id: string; nom: string; archive: boolean }[],
  liens: LienActif[],
  { recherche = "", genre = null, sansLien = false }: { recherche?: string; genre?: GenreLien | null; sansLien?: boolean } = {}
): ProjetLiens[] {
  const q = sansAccent(recherche.trim());
  return projets
    .filter((p) => !q || sansAccent(p.nom).includes(q))
    .map((p) => ({
      ...p,
      liens: liens
        .filter((l) => l.projetId === p.id && (!genre || l.genre === genre))
        .sort((a, b) => ORDRE_GENRES.indexOf(a.genre) - ORDRE_GENRES.indexOf(b.genre) || a.titre.localeCompare(b.titre, "fr")),
    }))
    // Un projet archivé n'apparaît que s'il lui reste un lien ouvert (à couper).
    .filter((p) => p.liens.length > 0 || (sansLien && !genre && !p.archive))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}
