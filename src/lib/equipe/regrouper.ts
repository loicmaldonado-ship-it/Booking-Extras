// Page Équipe (10/12/2026) : une carte par personne, avec les projets où elle est invitée — au lieu d'une ligne de
// tableau par invitation. Calculé ici, sans accès à la base, pour être testé.

export type PersonnePresence = {
  id: string;
  nom: string | null;
  email: string | null;
  role: "chef" | "assistant";
  avatarUrl: string | null;
  online: boolean;
};

export type Invitation = {
  id: string;
  created_at: string;
  projets: { id: string; nom: string } | null;
  profiles: { id: string; email: string | null; nom: string | null; sections_autorisees: string[] | null } | null;
};

export type PersonneEquipe = PersonnePresence & {
  // null = accès complet à toutes les sections.
  sections: string[] | null;
  acces: { invitationId: string; projetNom: string; depuis: string }[];
};

const parNom = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });

// Chef·fe d'abord, puis les assistant·es par ordre alphabétique ; les projets de chacun·e par ordre alphabétique.
export function regrouperEquipe(presence: PersonnePresence[], invitations: Invitation[]): PersonneEquipe[] {
  const parId = new Map<string, PersonneEquipe>();
  for (const p of presence) parId.set(p.id, { ...p, sections: null, acces: [] });
  for (const i of invitations) {
    if (!i.profiles) continue;
    let personne = parId.get(i.profiles.id);
    if (!personne) {
      // Invitation dont la personne n'est pas dans la présence (cas limite) : on la montre quand même.
      personne = { id: i.profiles.id, nom: i.profiles.nom, email: i.profiles.email, role: "assistant", avatarUrl: null, online: false, sections: null, acces: [] };
      parId.set(personne.id, personne);
    }
    personne.sections = i.profiles.sections_autorisees ?? null;
    personne.acces.push({ invitationId: i.id, projetNom: i.projets?.nom ?? "Projet supprimé", depuis: i.created_at });
  }
  const liste = [...parId.values()];
  for (const p of liste) p.acces.sort((a, b) => parNom(a.projetNom, b.projetNom));
  return liste.sort(
    (a, b) => Number(b.role === "chef") - Number(a.role === "chef") || parNom(a.nom || a.email || "", b.nom || b.email || "")
  );
}

export function libelleSections(sections: string[] | null, total: number): string {
  if (sections === null || sections.length >= total) return "Accès complet";
  if (sections.length === 0) return "Aucune section";
  return `${sections.length} section${sections.length > 1 ? "s" : ""} sur ${total}`;
}
