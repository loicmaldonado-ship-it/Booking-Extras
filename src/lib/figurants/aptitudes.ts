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

// Nombre de fautes de frappe tolérées (lettre en trop, en moins, remplacée ou deux lettres inversées) selon la
// longueur : aucune sous 5 lettres (« Golf », « Boxe », « Ski » se confondent trop facilement), une jusqu'à 8, deux
// au-delà. Assez pour « Fitnesss » → Fitness, « Fancais » → Français, sans rapprocher deux mots différents.
function fautesTolerees(longueur: number): number {
  return longueur < 5 ? 0 : longueur < 9 ? 1 : 2;
}

const motsCourts = (t: string) =>
  t
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length > 0 && (m.length <= 2 || /\d/.test(m)))
    .join(" ");

// Distance entre deux textes déjà simplifiés (Damerau-Levenshtein restreinte), arrêtée dès qu'elle dépasse max.
export function distanceAptitude(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = Array.from({ length: b.length + 1 }, (_, j) => j);
  let prec: number[] = [];
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let minLigne = i;
    for (let j = 1; j <= b.length; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + cout);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prec[j - 2] + 1);
      ligne.push(d);
      if (d < minLigne) minLigne = d;
    }
    if (minLigne > max) return max + 1;
    prec = avant;
    avant = ligne;
  }
  return avant[b.length];
}

// La valeur du vocabulaire qui correspond à un texte : même mot sans accent ni majuscule, sinon le plus proche à une
// ou deux fautes de frappe près (voir fautesTolerees). Le vocabulaire est rangé par priorité : à distance égale, la
// première valeur l'emporte. null si rien ne correspond.
export function valeurProche(texte: string, vocabulaire: string[]): string | null {
  const cle = simple(texte);
  if (!cle) return null;
  let meilleure: string | null = null;
  let meilleureDistance = Infinity;
  for (const v of vocabulaire) {
    const cv = simple(v);
    if (cv === cle) return v;
    const max = Math.min(fautesTolerees(cle.length), fautesTolerees(cv.length));
    // Les mots courts doivent être identiques : « Permis B » n'est pas une faute pour « Permis C ».
    if (max === 0 || motsCourts(cle) !== motsCourts(cv)) continue;
    const d = distanceAptitude(cle, cv, max);
    if (d <= max && d < meilleureDistance) {
      meilleure = v;
      meilleureDistance = d;
    }
  }
  return meilleure;
}

// Vocabulaire d'un champ : les suggestions, puis les valeurs déjà utilisées par plusieurs profils (les plus courantes
// d'abord). Une valeur courante qui n'est qu'une variante d'une valeur déjà retenue (« Fitnesss » après « Fitness »)
// est écartée, pour qu'une faute répandue ne devienne jamais une orthographe proposée.
export const PROFILS_MIN_VOCABULAIRE = 3;
export function vocabulaireAptitude(suggestions: string[], connues: { valeur: string; nombre: number }[] = []): string[] {
  const vocabulaire = [...suggestions];
  const courantes = connues
    .filter((c) => c.nombre >= PROFILS_MIN_VOCABULAIRE)
    .sort((a, b) => b.nombre - a.nombre || a.valeur.localeCompare(b.valeur, "fr"));
  for (const { valeur } of courantes) {
    if (!valeurProche(valeur, vocabulaire)) vocabulaire.push(valeur);
  }
  return vocabulaire;
}

// Nettoie une liste saisie : espaces, longueur, doublons, orthographe du vocabulaire (suggestions et valeurs
// courantes, fautes de frappe comprises), majuscule en tête.
export function normaliserAptitudes(valeurs: unknown[], vocabulaire: string[]): string[] {
  const vues = new Set<string>();
  const sortie: string[] = [];
  for (const brute of valeurs) {
    if (typeof brute !== "string") continue;
    const propre = brute.replace(/\s+/g, " ").trim().slice(0, LONGUEUR_MAX_APTITUDE).trim();
    if (!propre) continue;
    const valeur = valeurProche(propre, vocabulaire) ?? propre.charAt(0).toLocaleUpperCase("fr") + propre.slice(1);
    const cle = simple(valeur);
    if (vues.has(cle)) continue;
    vues.add(cle);
    sortie.push(valeur);
    if (sortie.length >= NOMBRE_MAX_APTITUDES) break;
  }
  return sortie;
}

// Doublons probables d'un champ dans la Base Profils (écran « Doublons » de l'équipe) : valeurs qui ne diffèrent que
// par les accents, les majuscules ou une faute de frappe. Chaque groupe propose une orthographe (celle des
// suggestions, sinon la plus utilisée) et liste ses variantes, de la plus utilisée à la moins utilisée.
export type GroupeDoublons = { proposee: string; valeurs: { valeur: string; nombre: number }[] };
export function doublonsAptitude(suggestions: string[], connues: { valeur: string; nombre: number }[]): GroupeDoublons[] {
  const parPriorite = [...connues].sort((a, b) => {
    const sa = suggestions.some((s) => s === a.valeur) ? 0 : 1;
    const sb = suggestions.some((s) => s === b.valeur) ? 0 : 1;
    return sa - sb || b.nombre - a.nombre || a.valeur.localeCompare(b.valeur, "fr");
  });
  const groupes: { tete: string; proposee: string; valeurs: { valeur: string; nombre: number }[] }[] = [];
  for (const c of parPriorite) {
    const tetes = groupes.map((g) => g.tete);
    const proche = valeurProche(c.valeur, tetes);
    const groupe = proche ? groupes.find((g) => g.tete === proche) : undefined;
    if (groupe) {
      groupe.valeurs.push(c);
      continue;
    }
    // Nouvelle tête : orthographe des suggestions si la valeur en est une variante.
    const suggestion = valeurProche(c.valeur, suggestions);
    groupes.push({ tete: c.valeur, proposee: suggestion ?? c.valeur, valeurs: [c] });
  }
  return groupes
    .filter((g) => g.valeurs.length > 1 || g.valeurs[0].valeur !== g.proposee)
    .map(({ proposee, valeurs }) => ({ proposee, valeurs: valeurs.sort((a, b) => b.nombre - a.nombre) }))
    .sort((a, b) => a.proposee.localeCompare(b.proposee, "fr"));
}

// Liste d'un profil après fusion : chaque variante choisie devient l'orthographe retenue, à la place de la
// première variante rencontrée ; rien d'autre ne bouge. null si le profil n'a aucune des variantes.
export function remplacerAptitude(liste: string[], variantes: string[], retenue: string): string[] | null {
  const aRemplacer = new Set(variantes);
  if (!liste.some((v) => aRemplacer.has(v))) return null;
  const sortie: string[] = [];
  for (const v of liste) {
    const nouvelle = aRemplacer.has(v) ? retenue : v;
    if (!sortie.includes(nouvelle)) sortie.push(nouvelle);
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

// Suggestions à proposer pendant la saisie : les valeurs du vocabulaire qui contiennent le texte tapé, puis celle
// qui lui ressemble à une faute près (« fitnes » → Fitness), sauf celles déjà choisies. Sans saisie : les suggestions.
export function suggestionsPour(champ: ChampAptitude, saisie: string, deja: string[], vocabulaire = champ.suggestions, max = 8): string[] {
  const pris = new Set(deja.map(simple));
  const q = simple(saisie);
  const libres = (q ? vocabulaire : champ.suggestions).filter((s) => !pris.has(simple(s)));
  const contenant = libres.filter((s) => !q || simple(s).includes(q));
  const proche = q ? valeurProche(saisie, libres) : null;
  const liste = proche && !contenant.includes(proche) ? [proche, ...contenant] : contenant;
  return liste.slice(0, max);
}
