// « ✓ Déjà venu·e » sur une candidature (31/12/2026) : combien de journées confirmées sont déjà passées, et la dernière.
export type JourneeConfirmee = { projet_id: string; date: string; projet: string | null };
export type Habitude = {
  // Tournages différents où la personne a été confirmée, toutes équipes : c'est ce que range « habitué·es d'abord ».
  tournages: number;
  // Journées passées sur les projets que la personne connectée peut ouvrir (0 : on n'en dit pas plus).
  journees: number;
  derniere: { date: string; projet: string } | null;
};
export const JAMAIS_VENU: Habitude = { tournages: 0, journees: 0, derniere: null };

// `accessibles` : projets que la personne connectée peut ouvrir (null = tous). Un projet d'une autre équipe compte dans
// les tournages, comme avant, mais ni son nom ni ses dates ne sont montrés.
export function habitudeDe(jours: JourneeConfirmee[], accessibles: string[] | null, aujourdhui: string): Habitude {
  const visibles = accessibles === null ? null : new Set(accessibles);
  const passees = jours.filter((j) => j.date < aujourdhui && (!visibles || visibles.has(j.projet_id)));
  const derniere = passees.reduce<JourneeConfirmee | null>((d, j) => (!d || j.date > d.date ? j : d), null);
  return {
    tournages: new Set(jours.map((j) => j.projet_id)).size,
    journees: new Set(passees.map((j) => `${j.projet_id}|${j.date}`)).size,
    derniere: derniere ? { date: derniere.date, projet: derniere.projet ?? "un projet" } : null,
  };
}

// « Déjà venu·e : 4 journées, la dernière le 12/11 sur HG » ; l'année est écrite quand ce n'est pas celle en cours.
export function phraseHabitude(h: Habitude, aujourdhui: string): string | null {
  if (h.journees > 0 && h.derniere) {
    const [a, m, j] = h.derniere.date.split("-");
    const jour = a === aujourdhui.slice(0, 4) ? `${j}/${m}` : `${j}/${m}/${a}`;
    return `Déjà venu·e : ${h.journees} journée${h.journees > 1 ? "s, la dernière" : ","} le ${jour} sur ${h.derniere.projet}`;
  }
  return h.tournages > 0 ? `Habitué·e · ${h.tournages} tournage${h.tournages > 1 ? "s" : ""}` : null;
}
