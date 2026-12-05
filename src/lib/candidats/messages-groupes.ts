import { FIGURANT_MESSAGE_CATEGORIES, type FigurantMessage, type FigurantMessageCategorie } from "@/lib/candidats/types";

// Espace perso : messages rangés par projet puis par type (chantier 3, 05/12/2026). Tout replié sauf ce qui reste à
// cocher « BIEN REÇU » — sinon tous les messages de tous les tournages s'empilent d'un coup.

export type GroupeType = {
  value: FigurantMessageCategorie;
  label: string;
  messages: FigurantMessage[];
  nonLus: number;
  dernier: string;
  ouvert: boolean;
};

export type GroupeProjetMessages = {
  projetId: string | null;
  label: string;
  archive: boolean;
  total: number;
  nonLus: number;
  dernier: string;
  types: GroupeType[];
  ouvert: boolean;
};

const nonLu = (m: FigurantMessage) => m.sender === "staff" && !m.bien_recu;

export function grouperMessagesEspacePerso(
  messages: FigurantMessage[],
  projetInfoById: Record<string, { label: string; archive: boolean }>
): GroupeProjetMessages[] {
  const parProjet = new Map<string, FigurantMessage[]>();
  for (const m of messages) {
    const cle = m.projet_id ?? "";
    parProjet.set(cle, [...(parProjet.get(cle) ?? []), m]);
  }

  const groupes: GroupeProjetMessages[] = [...parProjet.entries()].map(([cle, liste]) => {
    const tries = [...liste].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const presents = FIGURANT_MESSAGE_CATEGORIES.filter((c) => tries.some((m) => m.categorie === c.value));
    const types: GroupeType[] = presents.map((c) => {
      const ms = tries.filter((m) => m.categorie === c.value);
      const n = ms.filter(nonLu).length;
      // Un seul type dans le projet : rien à replier, on l'ouvre.
      return { value: c.value, label: c.label, messages: ms, nonLus: n, dernier: ms[0].created_at, ouvert: n > 0 || presents.length === 1 };
    });
    const info = cle ? projetInfoById[cle] : undefined;
    return {
      projetId: cle || null,
      label: cle ? info?.label ?? "Projet" : "Booking Extras",
      archive: info?.archive ?? false,
      total: tries.length,
      nonLus: tries.filter(nonLu).length,
      dernier: tries[0].created_at,
      types,
      ouvert: false,
    };
  });

  // Projets en cours d'abord (le plus récent en haut), projets archivés ensuite, messages généraux à la fin.
  groupes.sort((a, b) => {
    if (!a.projetId !== !b.projetId) return a.projetId ? -1 : 1;
    if (a.archive !== b.archive) return a.archive ? 1 : -1;
    return b.dernier.localeCompare(a.dernier);
  });

  // Ouvert : tout projet avec un message à cocher ; s'il n'y en a aucun, seulement le plus récent.
  const aCocher = groupes.some((g) => g.nonLus > 0);
  groupes.forEach((g, i) => (g.ouvert = aCocher ? g.nonLus > 0 : i === 0));
  return groupes;
}
