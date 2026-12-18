// Réponses à traiter d'une journée, rangées par personne : chaque personne qui a répondu porte une bulle au-dessus de sa
// carte (18/12/2026, Loïc : « des bulles au-dessus des cartes plutôt » que la grande liste en haut de page).
// Fichier sans dépendance : lu tel quel par les tests.

export type ReponseATraiter = {
  messageId: string;
  figurantId: string;
  sujet: string | null;
  corps: string;
  recuLe?: string;
};

// Par personne, de la plus ancienne à la plus récente (l'ordre de lecture d'une conversation).
export function grouperReponses<R extends ReponseATraiter>(reponses: R[]): Map<string, R[]> {
  const parPersonne = new Map<string, R[]>();
  for (const r of reponses) {
    const liste = parPersonne.get(r.figurantId);
    if (liste) liste.push(r);
    else parPersonne.set(r.figurantId, [r]);
  }
  for (const liste of parPersonne.values()) {
    liste.sort((a, b) => (a.recuLe ?? "").localeCompare(b.recuLe ?? "") || a.messageId.localeCompare(b.messageId));
  }
  return parPersonne;
}

// Début du texte cité par les messageries (« Le 12 déc. à 10:02, X a écrit : », « > … », « -----Message d'origine----- ») :
// tout ce qui suit est le message auquel la personne répond, pas sa réponse.
const DEBUT_CITATION = [
  /^\s*>/,
  /^\s*le .{4,80} a [ée]crit\s*:?\s*$/i,
  /^\s*on .{4,80} wrote\s*:?\s*$/i,
  /^\s*-{2,}\s*(message d'origine|original message|message transf[ée]r[ée]|forwarded message)/i,
  /^\s*de\s*:\s.+@/i,
  /^\s*from\s*:\s.+@/i,
  /^\s*envoy[ée] (de|depuis) mon /i,
  /^\s*sent from my /i,
];

// Ce que la personne a vraiment écrit, sans le message cité en dessous. Si tout le message est une citation (réponse
// vide au-dessus d'un mail recopié), on garde le texte entier plutôt que rien.
export function texteSansCitation(corps: string): string {
  const lignes = corps.replace(/\r\n?/g, "\n").split("\n");
  const fin = lignes.findIndex((l) => DEBUT_CITATION.some((re) => re.test(l)));
  const garde = (fin === -1 ? lignes : lignes.slice(0, fin)).join("\n").trim();
  return garde || corps.trim();
}

// Résumé d'une bulle : le début de la réponse, sur une ligne, coupé à un mot près.
// Notes ajoutées par le site en tête d'une réponse (autre adresse, expéditeur non vérifié) : utiles dans la fenêtre,
// mais ni dans l'extrait de la bulle, ni dans la citation d'une réponse par mail.
export function sansNotesDuSite(corps: string): string {
  return corps.replace(/^(?:(?:ℹ Réponse envoyée depuis une autre adresse : [^\n]*|⚠️ Expéditeur non vérifié :[^\n]*)\n*)+/, "").trim() || corps.trim();
}

export function extraitReponse(corps: string, max = 90): string {
  const texte = texteSansCitation(sansNotesDuSite(corps)).replace(/\s+/g, " ").trim();
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  const dernierEspace = coupe.lastIndexOf(" ");
  return `${(dernierEspace > max * 0.6 ? coupe.slice(0, dernierEspace) : coupe).replace(/[\s,;:.!?-]+$/, "")}…`;
}

// Personne suivante à traiter, dans l'ordre où les cartes sont affichées ; après la dernière, on repart du début.
// `actuelle` peut déjà être sortie de `avecReponses` (on vient de la marquer traitée) : sa place dans l'affichage sert
// quand même de point de départ. null quand il ne reste personne d'autre.
export function personneSuivante(ordreAffiche: string[], avecReponses: Set<string>, actuelle: string | null): string | null {
  const ordre = [...new Set(ordreAffiche)];
  // Personne absente de l'affichage (filtre, recherche, statut archivé) mais avec une réponse : elle passe après les autres.
  for (const id of avecReponses) if (!ordre.includes(id)) ordre.push(id);
  const candidates = ordre.filter((id) => avecReponses.has(id) && id !== actuelle);
  if (candidates.length === 0) return null;
  const position = actuelle ? ordre.indexOf(actuelle) : -1;
  if (position === -1) return candidates[0];
  return ordre.slice(position + 1).find((id) => candidates.includes(id)) ?? candidates[0];
}
