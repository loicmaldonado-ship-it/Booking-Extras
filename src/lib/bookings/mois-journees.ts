// Rangement des journées par mois (12/12/2026, Loïc : « automatiquement quand on dépasse plusieurs mois »). Tant que
// toutes les journées tiennent dans un seul mois, la rangée reste telle quelle. Partie pure, importable dans les tests.

const NOMS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

export type MoisDeJournees<J> = {
  // « 2026-12 »
  mois: string;
  // « Décembre 2026 »
  nom: string;
  // « J1 à J6 », ou « J7 » pour une seule journée
  etendue: string;
  journees: J[];
};

// « 2026-12-14 » → « 2026-12 »
export function moisDe(date: string): string {
  return date.slice(0, 7);
}

// « 2026-12 » → « Décembre 2026 »
export function nomDuMois(mois: string): string {
  const [annee, m] = mois.split("-");
  return `${NOMS[Number(m) - 1] ?? m} ${annee}`;
}

// Les journées regroupées par mois, dans l'ordre du calendrier.
export function grouperParMois<J extends { date: string; numero: number }>(journees: J[]): MoisDeJournees<J>[] {
  const parMois = new Map<string, J[]>();
  for (const j of [...journees].sort((a, b) => a.date.localeCompare(b.date))) {
    const cle = moisDe(j.date);
    parMois.set(cle, [...(parMois.get(cle) ?? []), j]);
  }
  return Array.from(parMois, ([mois, liste]) => {
    const premier = liste[0].numero;
    const dernier = liste[liste.length - 1].numero;
    return { mois, nom: nomDuMois(mois), etendue: premier === dernier ? `J${premier}` : `J${premier} à J${dernier}`, journees: liste };
  });
}
