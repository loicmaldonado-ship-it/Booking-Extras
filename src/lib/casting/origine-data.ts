import { createAdminClient } from "@/lib/supabase/admin";
import { libelleOrigine, type OrigineCasting } from "./origine";

// Pages de l'équipe seulement (Casting, Présentiel) : jamais sur les liens de partage (noms de l'équipe et des agents).
type Ligne = {
  id: string;
  origine: OrigineCasting | null;
  created_at: string | null;
  candidature_id: string | null;
  booking_id: string | null;
  auteur: { prenom: string | null; nom: string | null } | null;
  casting_propositions_agents: { casting_agents: { nom: string; agence: string | null } | null }[] | null;
};

const PAQUET = 200;

// « 🤝 Proposé·e par … », « ➕ Ajouté·e par Mathieu … » par entrée de casting (id → texte).
export async function getOriginesEntrees(entryIds: string[]): Promise<Record<string, string>> {
  const ids = Array.from(new Set(entryIds));
  const resultat: Record<string, string> = {};
  if (ids.length === 0) return resultat;
  const supabase = createAdminClient();
  const paquets: string[][] = [];
  for (let i = 0; i < ids.length; i += PAQUET) paquets.push(ids.slice(i, i + PAQUET));
  const reponses = await Promise.all(
    paquets.map((paquet) =>
      supabase
        .from("casting_entries")
        .select(
          "id, origine, created_at, candidature_id, booking_id, auteur:profiles!casting_entries_ajoute_par_fkey(prenom, nom), casting_propositions_agents(casting_agents(nom, agence))"
        )
        .in("id", paquet)
        .returns<Ligne[]>()
    )
  );
  for (const { data } of reponses) {
    for (const l of data ?? []) {
      const agent = (l.casting_propositions_agents ?? []).find((p) => p.casting_agents)?.casting_agents ?? null;
      const texte = libelleOrigine({ ...l, agent });
      if (texte) resultat[l.id] = texte;
    }
  }
  return resultat;
}
