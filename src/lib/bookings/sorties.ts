import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { lireParLots } from "@/lib/supabase/par-lots";
import { nomComplet } from "@/lib/noms";
import { calculerSorties, type MotifSortie, type Sorties } from "@/lib/bookings/sorties-regles";

// Qui ne vient plus sur un projet. À n'appeler qu'après une vérification d'accès (compte de l'équipe ou lien valide) :
// lecture serveur, hors RLS. Lu par paquets : un gros projet dépasse vite 1000 bookings.
export type SortiesProjet = Sorties & {
  // Par journée, pour l'affichage : « Prénom NOM », triés par nom.
  nomsParDate: Map<string, { figurantId: string; nom: string; motif: MotifSortie; le: string }[]>;
};

export async function sortiesDuProjet(projetId: string): Promise<SortiesProjet> {
  const supabase = createAdminClient();
  const [bookings, traces] = await Promise.all([
    fetchAll<{ figurant_id: string; date: string; statut: string }>((from, to) =>
      supabase.from("bookings").select("figurant_id, date, statut").eq("projet_id", projetId).order("id").range(from, to)
    ),
    fetchAll<{ figurant_id: string; date: string; statut_avant: string; motif: MotifSortie; le: string }>((from, to) =>
      supabase.from("booking_sorties").select("figurant_id, date, statut_avant, motif, le").eq("projet_id", projetId).order("le").order("id").range(from, to)
    ),
  ]);
  if (bookings.error || traces.error) throw new Error("Impossible de lire les annulations du projet.");

  const sorties = calculerSorties(
    bookings.data.map((b) => ({ figurantId: b.figurant_id, date: b.date, statut: b.statut })),
    traces.data.map((t) => ({ figurantId: t.figurant_id, date: t.date, statutAvant: t.statut_avant, motif: t.motif, le: t.le }))
  );

  const ids = Array.from(new Set(Array.from(sorties.confirmesSortis.values()).flatMap((l) => l.map((s) => s.figurantId))));
  const { data: fiches } = await lireParLots<{ id: string; prenom: string; nom: string }>(ids, (lot, from, to) =>
    supabase.from("figurants").select("id, prenom, nom").in("id", lot).order("id").range(from, to)
  );
  const fiche = new Map(fiches.map((f) => [f.id, f]));
  const nomsParDate: SortiesProjet["nomsParDate"] = new Map();
  for (const [date, liste] of sorties.confirmesSortis) {
    nomsParDate.set(
      date,
      liste
        .filter((s) => fiche.has(s.figurantId))
        .sort((a, b) => {
          const fa = fiche.get(a.figurantId)!;
          const fb = fiche.get(b.figurantId)!;
          return fa.nom.localeCompare(fb.nom, "fr") || fa.prenom.localeCompare(fb.prenom, "fr");
        })
        .map((s) => ({ ...s, nom: nomComplet(fiche.get(s.figurantId)!) }))
    );
  }
  return { ...sorties, nomsParDate };
}
