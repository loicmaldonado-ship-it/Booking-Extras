// « ↩︎ Annuler » après une modification en masse (29/12/2026) : règles pures, sans import, pour être testées telles
// quelles. On ne remet en arrière que ce qui est encore tel qu'on l'a laissé : une ligne retouchée entre-temps (par
// toi ou un·e collègue) garde sa nouvelle valeur.

export type ValeursBooking = { statut: string; fonction: string | null; cachet: string | null; heure_convocation: string | null };
export type ChampModifie = keyof ValeursBooking;
export type Modification = Partial<Record<ChampModifie, string>>;

const CHAMPS: ChampModifie[] = ["statut", "fonction", "cachet", "heure_convocation"];
// « 08:00 » et « 08:00:00 » sont la même heure ; une fonction se compare sans ses espaces autour.
const cle = (champ: ChampModifie, valeur: string | null | undefined) =>
  valeur == null ? "" : champ === "heure_convocation" ? valeur.slice(0, 5) : valeur.trim();

export function lotsDeRetour(
  applique: Modification,
  avant: Record<string, ValeursBooking>,
  actuel: Record<string, ValeursBooking | undefined>
): { lots: { ids: string[]; changes: Partial<ValeursBooking> }[]; remis: number; laisses: number } {
  const groupes = new Map<string, { ids: string[]; changes: Partial<ValeursBooking> }>();
  let remis = 0;
  let laisses = 0;
  for (const [id, ancien] of Object.entries(avant)) {
    const ici = actuel[id];
    const changes: Partial<ValeursBooking> = {};
    let retouche = false;
    for (const champ of CHAMPS) {
      const pose = applique[champ];
      if (pose === undefined) continue;
      // Plus dans la journée, ou valeur changée depuis : on n'y touche pas.
      if (!ici || cle(champ, ici[champ]) !== cle(champ, pose)) {
        retouche = true;
        continue;
      }
      if (cle(champ, ancien[champ]) === cle(champ, pose)) continue;
      if (champ === "statut") changes.statut = ancien.statut;
      else changes[champ] = ancien[champ];
    }
    if (Object.keys(changes).length === 0) {
      if (retouche) laisses += 1;
      continue;
    }
    remis += 1;
    const signature = JSON.stringify(CHAMPS.map((c) => (c in changes ? [c, changes[c]] : null)));
    const groupe = groupes.get(signature) ?? { ids: [], changes };
    groupe.ids.push(id);
    groupes.set(signature, groupe);
  }
  return { lots: Array.from(groupes.values()), remis, laisses };
}

// « Statut → Confirmé, heure → 07h30 » : ce qui vient d'être posé, en clair.
export function resumeModification(applique: Modification, libelleStatut: (statut: string) => string): string {
  const morceaux: string[] = [];
  if (applique.statut !== undefined) morceaux.push(`statut → ${libelleStatut(applique.statut)}`);
  if (applique.fonction !== undefined) morceaux.push(`fonction → ${applique.fonction.trim()}`);
  if (applique.cachet !== undefined) morceaux.push(`cachet → ${applique.cachet}`);
  if (applique.heure_convocation !== undefined) morceaux.push(`heure → ${applique.heure_convocation.slice(0, 5).replace(":", "h")}`);
  return morceaux.join(", ");
}
