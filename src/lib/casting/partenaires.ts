import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { nomComplet } from "@/lib/noms";

// Couples (candidature à deux) d'un projet, pour afficher « 👫 avec … » dans le casting.
// - parCandidature : la candidature à deux → le ou la partenaire (id + « Prénom NOM ») ;
// - parFigurant : dans les deux sens (la personne qui a postulé ↔ son ou sa partenaire), pour une fiche casting qui
//   n'a pas de candidature rattachée (ajout depuis Candidatures ou la base).
type Ligne = {
  candidature_id: string;
  partenaire: { id: string; prenom: string; nom: string; ville: string | null } | null;
  candidatures: { figurant_id: string; candidat: { prenom: string; nom: string; ville: string | null } | null } | null;
};
// `nom` : « Prénom NOM » ; `prenom` / `nomFamille` / `ville` : pour ouvrir son aperçu sur place.
export type Partenaire = { id: string; nom: string; prenom: string; nomFamille: string; ville: string | null };
export type CouplesProjet = { parCandidature: Map<string, Partenaire>; parFigurant: Map<string, Partenaire> };

export async function partenairesDuProjet(projetId: string): Promise<CouplesProjet> {
  const resultat: CouplesProjet = { parCandidature: new Map(), parFigurant: new Map() };
  if (!projetId) return resultat;
  const supabase = createAdminClient();
  const { data, error } = await fetchAll<Ligne>((a, b) =>
    supabase
      .from("candidature_partenaires")
      .select(
        "candidature_id, partenaire:figurants(id, prenom, nom, ville), candidatures!inner(figurant_id, candidat:figurants(prenom, nom, ville), annonces!inner(projet_id))"
      )
      .eq("candidatures.annonces.projet_id", projetId)
      .order("candidature_id")
      .range(a, b)
      .returns<Ligne[]>()
  );
  if (error) {
    console.error("[partenairesDuProjet]", error.message);
    return resultat;
  }
  for (const l of data) {
    const c = l.candidatures;
    if (!c || !l.partenaire) continue;
    const partenaire = { id: l.partenaire.id, nom: nomComplet(l.partenaire), prenom: l.partenaire.prenom, nomFamille: l.partenaire.nom, ville: l.partenaire.ville };
    resultat.parCandidature.set(l.candidature_id, partenaire);
    if (!resultat.parFigurant.has(c.figurant_id)) resultat.parFigurant.set(c.figurant_id, partenaire);
    if (c.candidat && !resultat.parFigurant.has(l.partenaire.id)) {
      resultat.parFigurant.set(l.partenaire.id, { id: c.figurant_id, nom: nomComplet(c.candidat), prenom: c.candidat.prenom, nomFamille: c.candidat.nom, ville: c.candidat.ville });
    }
  }
  return resultat;
}

/** Partenaire d'une fiche casting : par sa candidature si elle en a une, sinon par la personne. */
export function partenaireDeLEntree(couples: CouplesProjet, e: { candidature_id: string | null; figurant_id: string }): Partenaire | null {
  if (e.candidature_id) return couples.parCandidature.get(e.candidature_id) ?? null;
  return couples.parFigurant.get(e.figurant_id) ?? null;
}
