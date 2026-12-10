// Page Modèles de messages : recherche sans accents ni majuscules dans le nom, le sujet et le corps, et ordre
// alphabétique des modèles.
type Cherchable = { nom: string; sujet: string; corps: string };

function sansAccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr-FR");
}

export function filtrerModeles<T extends Cherchable>(modeles: T[], recherche: string): T[] {
  const mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
  const tries = [...modeles].sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  if (mots.length === 0) return tries;
  return tries.filter((m) => {
    const texte = sansAccent(`${m.nom} ${m.sujet} ${m.corps}`);
    return mots.every((mot) => texte.includes(mot));
  });
}

// Un message long est replié sur la carte (« Voir tout le message »).
export function messageLong(corps: string): boolean {
  return corps.length > 320 || corps.split("\n").length > 6;
}
