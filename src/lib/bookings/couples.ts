import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { nomComplet } from "@/lib/noms";
import { partenairesDuProjet, type Partenaire } from "@/lib/casting/partenaires";

type Personne = { id: string; prenom: string; nom: string; ville: string | null };
type Ligne = { a: Personne | null; b: Personne | null };

const versPartenaire = (p: Personne): Partenaire => ({ id: p.id, nom: nomComplet(p), prenom: p.prenom, nomFamille: p.nom, ville: p.ville });

// Couples posés par l'équipe sur un projet (table projet_couples), dans les deux sens : personne → partenaire.
// Appelé APRÈS la vérification de l'accès au projet. En cas d'erreur de lecture : aucun couple (la journée s'affiche).
export async function couplesManuelsDuProjet(projetId: string): Promise<Map<string, Partenaire>> {
  const resultat = new Map<string, Partenaire>();
  if (!projetId) return resultat;
  const { data, error } = await createAdminClient()
    .from("projet_couples")
    .select(
      "a:figurants!projet_couples_figurant_a_id_fkey(id, prenom, nom, ville), b:figurants!projet_couples_figurant_b_id_fkey(id, prenom, nom, ville)"
    )
    .eq("projet_id", projetId)
    .limit(1000)
    .returns<Ligne[]>();
  if (error) {
    console.error("[couplesManuelsDuProjet]", error.message);
    return resultat;
  }
  for (const l of data ?? []) {
    if (!l.a || !l.b) continue;
    resultat.set(l.a.id, versPartenaire(l.b));
    resultat.set(l.b.id, versPartenaire(l.a));
  }
  return resultat;
}

// Tous les couples d'un projet, personne → partenaire : candidatures à deux d'abord, puis couples posés par l'équipe.
// `manuel` : le couple vient de l'équipe (il se sépare depuis Bookings).
export type PartenaireBooking = Partenaire & { manuel: boolean };
export async function couplesDuProjet(projetId: string): Promise<Map<string, PartenaireBooking>> {
  const [candidatures, manuels] = await Promise.all([partenairesDuProjet(projetId), couplesManuelsDuProjet(projetId)]);
  const resultat = new Map<string, PartenaireBooking>();
  for (const [id, p] of candidatures.parFigurant) resultat.set(id, { ...p, manuel: false });
  for (const [id, p] of manuels) if (!resultat.has(id)) resultat.set(id, { ...p, manuel: true });
  return resultat;
}
