// Recherche d'un profil par son nom dans les listes « + Ajouter un profil » (Casting, Bookings, Essayages).
//
// Avant (10/12/2026) : la liste s'arrêtait aux 12 premiers noms par ordre alphabétique, sans le dire. Avec plus de
// 2 000 profils, taper « Marie » ne montrait que les 12 premières Marie : toutes les autres « n'apparaissaient pas ».
// Ici : chaque mot tapé doit se retrouver dans le prénom ou le nom (ordre libre, sans accents, tirets ni apostrophes),
// les noms qui COMMENCENT par ce qui est tapé passent devant, et on rend le nombre total de profils trouvés.

export type ProfilCherchable = { id: string; prenom: string; nom: string };

// Sans accents, majuscules, tirets ni apostrophes : « Zoé », « jean pierre » et « d'angelo » se retrouvent.
export function simplifierNom(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function chercherProfils<T extends ProfilCherchable>(profils: T[], recherche: string, limite = 60): { resultats: T[]; total: number } {
  const mots = simplifierNom(recherche).split(" ").filter(Boolean);
  if (mots.length === 0) return { resultats: [], total: 0 };
  const trouves: { profil: T; rang: number; cle: string }[] = [];
  for (const profil of profils) {
    const prenom = simplifierNom(profil.prenom ?? "");
    const nom = simplifierNom(profil.nom ?? "");
    const parties = `${prenom} ${nom}`.split(" ").filter(Boolean);
    // Chaque mot tapé doit être dans le nom complet (« marie dup » trouve « Marie-Anne DUPONT »).
    const complet = parties.join(" ");
    // Collé aussi : « dangelo » trouve « D'ANGELO », « jeanpierre » trouve « Jean-Pierre ».
    const colle = parties.join("");
    if (!mots.every((m) => complet.includes(m) || colle.includes(m))) continue;
    // 0 : tous les mots tapés sont un début de prénom ou de nom ; 1 : le reste (au milieu d'un mot).
    const debut = mots.every((m) => parties.some((p) => p.startsWith(m)));
    trouves.push({ profil, rang: debut ? 0 : 1, cle: `${nom} ${prenom}` });
  }
  trouves.sort((a, b) => a.rang - b.rang || a.cle.localeCompare(b.cle, "fr") || a.profil.id.localeCompare(b.profil.id));
  return { resultats: trouves.slice(0, limite).map((t) => t.profil), total: trouves.length };
}
