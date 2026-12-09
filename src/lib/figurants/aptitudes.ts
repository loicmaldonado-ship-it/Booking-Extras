// Langues parlées, sports pratiqués, aptitudes particulières d'un profil (09/12/2026, demande de Loïc) : listes libres
// avec suggestions, remplies par l'équipe (fiche) et par la personne (son espace, sa candidature), cherchables dans la
// Base Profils. Une valeur tapée qui correspond à une suggestion (sans accent ni majuscule) prend son orthographe, pour
// que « anglais », « ANGLAIS » et « Anglais » ne fassent qu'un dans la recherche.

export type CleAptitude = "langues" | "sports" | "aptitudes";

export type ChampAptitude = {
  cle: CleAptitude;
  label: string;
  // Libellé court (cartes) et choix « sans filtre » du menu de recherche de la Base Profils.
  court: string;
  tous: string;
  aide: string;
  exemple: string;
  suggestions: string[];
};

export const CHAMPS_APTITUDES: ChampAptitude[] = [
  {
    cle: "langues",
    label: "Langues parlées",
    court: "Langues",
    tous: "Toutes les langues",
    aide: "Les langues que tu parles couramment, en plus du français.",
    exemple: "Ex. wolof",
    suggestions: [
      "Anglais", "Espagnol", "Italien", "Allemand", "Portugais", "Arabe", "Wolof", "Bambara", "Lingala", "Créole",
      "Russe", "Polonais", "Roumain", "Turc", "Néerlandais", "Grec", "Hébreu", "Chinois", "Japonais", "Coréen",
      "Vietnamien", "Hindi", "Langue des signes (LSF)",
    ],
  },
  {
    cle: "sports",
    label: "Sports pratiqués",
    court: "Sports",
    tous: "Tous les sports",
    aide: "Les sports que tu pratiques ou as pratiqués à un bon niveau.",
    exemple: "Ex. escrime",
    suggestions: [
      "Football", "Basket", "Rugby", "Tennis", "Natation", "Course à pied", "Vélo", "Équitation", "Boxe", "Judo",
      "Karaté", "Arts martiaux", "Escrime", "Gymnastique", "Escalade", "Ski", "Snowboard", "Surf", "Skate",
      "Roller", "Patin à glace", "Golf", "Yoga", "Musculation",
    ],
  },
  {
    cle: "aptitudes",
    label: "Aptitudes particulières",
    court: "Aptitudes",
    tous: "Toutes les aptitudes",
    aide: "Ce que tu sais faire et qui peut servir sur un tournage : permis, instrument, danse, métier…",
    exemple: "Ex. jongler",
    suggestions: [
      "Permis B", "Permis moto", "Permis poids lourd", "Permis bateau", "Danse", "Chant", "Piano", "Guitare",
      "Batterie", "Violon", "Théâtre", "Cascade", "Acrobatie", "Jonglage", "Magie", "Service en salle", "Barman",
      "Cuisine", "Coiffure", "Maquillage", "Secourisme",
    ],
  },
];

// Résumé sur une ligne pour les cartes de la Base Profils : « Wolof, Anglais · Boxe · Permis B ».
export function resumeAptitudes(f: Partial<Record<CleAptitude, string[] | null>>): string | null {
  const parties = CHAMPS_APTITUDES.map((c) => (f[c.cle] ?? []).join(", ")).filter(Boolean);
  return parties.length > 0 ? parties.join(" · ") : null;
}

// Paramètre d'adresse de la recherche Base Profils pour chaque liste (voir buildFigurantsQuery).
export const PARAM_APTITUDE: Record<CleAptitude, "langue" | "sport" | "aptitude"> = {
  langues: "langue",
  sports: "sport",
  aptitudes: "aptitude",
};

export const LONGUEUR_MAX_APTITUDE = 60;
export const NOMBRE_MAX_APTITUDES = 30;

const simple = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// Nettoie une liste saisie : espaces, longueur, doublons, orthographe des suggestions, majuscule en tête.
export function normaliserAptitudes(valeurs: unknown[], suggestions: string[]): string[] {
  const parCle = new Map(suggestions.map((s) => [simple(s), s]));
  const vues = new Set<string>();
  const sortie: string[] = [];
  for (const brute of valeurs) {
    if (typeof brute !== "string") continue;
    const propre = brute.replace(/\s+/g, " ").trim().slice(0, LONGUEUR_MAX_APTITUDE).trim();
    if (!propre) continue;
    const cle = simple(propre);
    if (vues.has(cle)) continue;
    vues.add(cle);
    sortie.push(parCle.get(cle) ?? propre.charAt(0).toLocaleUpperCase("fr") + propre.slice(1));
    if (sortie.length >= NOMBRE_MAX_APTITUDES) break;
  }
  return sortie;
}

// Les trois listes d'un formulaire (un champ caché par valeur, même nom que la colonne).
export function lireAptitudes(fd: FormData): Record<CleAptitude, string[]> {
  return Object.fromEntries(
    CHAMPS_APTITUDES.map((c) => [c.cle, normaliserAptitudes(fd.getAll(c.cle), c.suggestions)])
  ) as Record<CleAptitude, string[]>;
}

// Listes de la fiche + celles d'un formulaire (candidature d'une personne connectée) : rien n'est retiré.
export function fusionnerAptitudes(
  actuelles: Partial<Record<CleAptitude, string[] | null>> | null | undefined,
  nouvelles: Record<CleAptitude, string[]>
): Record<CleAptitude, string[]> {
  return Object.fromEntries(
    CHAMPS_APTITUDES.map((c) => [c.cle, normaliserAptitudes([...(actuelles?.[c.cle] ?? []), ...nouvelles[c.cle]], c.suggestions)])
  ) as Record<CleAptitude, string[]>;
}

// Le formulaire contenait-il la section aptitudes ? (Sinon on ne touche pas aux listes déjà enregistrées.)
export function formulaireAvecAptitudes(fd: FormData): boolean {
  return fd.get("aptitudes_presentes") === "1";
}

// Suggestions à proposer pendant la saisie : celles qui contiennent le texte tapé, sauf celles déjà choisies.
export function suggestionsPour(champ: ChampAptitude, saisie: string, deja: string[], max = 8): string[] {
  const pris = new Set(deja.map(simple));
  const q = simple(saisie);
  return champ.suggestions.filter((s) => !pris.has(simple(s)) && (!q || simple(s).includes(q))).slice(0, max);
}
