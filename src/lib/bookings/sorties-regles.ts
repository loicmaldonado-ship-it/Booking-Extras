// Qui ne vient plus (11/12/2026) : annulé·e, désisté·e, retiré·e d'une journée. Règles pures, sans import, pour être
// testées telles quelles. Sert à l'espace costume et aux liens Documents : ne plus contacter ces personnes.

export const STATUTS_SORTIE = ["annulé", "indisponible", "a_annuler", "a_rebooker"] as const;
export type MotifSortie = (typeof STATUTS_SORTIE)[number] | "supprimé";

const estSortie = (statut: string): statut is (typeof STATUTS_SORTIE)[number] => (STATUTS_SORTIE as readonly string[]).includes(statut);

// En toutes lettres, sans accord de genre à deviner.
export const LIBELLE_SORTIE: Record<MotifSortie, string> = {
  annulé: "annulé·e",
  indisponible: "désisté·e (indisponible)",
  a_annuler: "en cours d'annulation",
  a_rebooker: "à remplacer",
  supprimé: "retiré·e de la journée",
};

export type BookingVu = { figurantId: string; date: string; statut: string };
export type TraceSortie = { figurantId: string; date: string; statutAvant: string; motif: MotifSortie; le: string };

export type Sorties = {
  // Personne + journée où elle ne vient plus (clé « figurant|date »).
  parCle: Map<string, MotifSortie>;
  // Personnes qui n'ont plus aucune journée sur le projet alors qu'elles en ont eu une.
  duProjet: Map<string, MotifSortie>;
  // Par journée : celles et ceux qui étaient confirmé·es et ne viennent plus (ce que l'équipe costume a pu voir sur un
  // trombi), avec la date du changement.
  confirmesSortis: Map<string, { figurantId: string; motif: MotifSortie; le: string }[]>;
  // Confirmé·e sur une journée précise (clé « figurant|date »), ou sur au moins une journée du projet.
  confirmesParCle: Set<string>;
  confirmesProjet: Set<string>;
  // Toute personne qui a (ou a eu, d'après le journal) un booking sur le projet, quel que soit son statut.
  connusProjet: Set<string>;
};

// Espace costume : on n'y voit que les personnes confirmées (jamais quelqu'un en PER, proposé, en attente…), plus
// celles qui l'ont été puis ne viennent plus — pour qu'on sache ne plus les contacter. Quelqu'un sans aucun booking
// sur le projet (essayage seul) reste visible : il n'est en attente de rien.
export function visibleCostumeProjet(s: Sorties, figurantId: string): boolean {
  if (!s.connusProjet.has(figurantId) || s.confirmesProjet.has(figurantId)) return true;
  return Array.from(s.confirmesSortis.values()).some((l) => l.some((x) => x.figurantId === figurantId));
}

export function visibleCostumeJournee(s: Sorties, figurantId: string, date: string): boolean {
  return s.confirmesParCle.has(cleSortie(figurantId, date)) || (s.confirmesSortis.get(date) ?? []).some((x) => x.figurantId === figurantId);
}

export const cleSortie = (figurantId: string, date: string) => `${figurantId}|${date}`;

export function calculerSorties(bookings: BookingVu[], traces: TraceSortie[]): Sorties {
  // Quelqu'un de (re)booké activement sur une journée n'est jamais « sorti » de cette journée, quoi que dise le journal.
  const actifs = new Set(bookings.filter((b) => !estSortie(b.statut)).map((b) => cleSortie(b.figurantId, b.date)));
  const actifsProjet = new Set(bookings.filter((b) => !estSortie(b.statut)).map((b) => b.figurantId));

  const parCle = new Map<string, MotifSortie>();
  // Le statut actuel du booking fait foi ; à défaut (booking supprimé), la dernière trace.
  for (const b of bookings) {
    const cle = cleSortie(b.figurantId, b.date);
    if (estSortie(b.statut) && !actifs.has(cle)) parCle.set(cle, b.statut);
  }
  const recentes = [...traces].sort((a, b) => b.le.localeCompare(a.le));
  for (const t of recentes) {
    const cle = cleSortie(t.figurantId, t.date);
    if (!actifs.has(cle) && !parCle.has(cle)) parCle.set(cle, t.motif);
  }

  const duProjet = new Map<string, MotifSortie>();
  for (const [cle, motif] of parCle) {
    const figurantId = cle.split("|")[0];
    if (!actifsProjet.has(figurantId) && !duProjet.has(figurantId)) duProjet.set(figurantId, motif);
  }

  const confirmesSortis = new Map<string, { figurantId: string; motif: MotifSortie; le: string }[]>();
  const vus = new Set<string>();
  for (const t of recentes) {
    const cle = cleSortie(t.figurantId, t.date);
    if (t.statutAvant !== "confirmé" || actifs.has(cle) || vus.has(cle)) continue;
    vus.add(cle);
    const liste = confirmesSortis.get(t.date) ?? [];
    liste.push({ figurantId: t.figurantId, motif: parCle.get(cle) ?? t.motif, le: t.le });
    confirmesSortis.set(t.date, liste);
  }
  const confirmes = bookings.filter((b) => b.statut === "confirmé");
  return {
    parCle,
    duProjet,
    confirmesSortis,
    confirmesParCle: new Set(confirmes.map((b) => cleSortie(b.figurantId, b.date))),
    confirmesProjet: new Set(confirmes.map((b) => b.figurantId)),
    connusProjet: new Set([...bookings.map((b) => b.figurantId), ...traces.map((t) => t.figurantId)]),
  };
}
