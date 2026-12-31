import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { lireParLots } from "@/lib/supabase/par-lots";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { getAccessibleProjetIds, getCurrentProfile } from "@/lib/auth/session";
import { JAMAIS_VENU, habitudeDe, type Habitude, type JourneeConfirmee } from "./deja-venu-regles";
import type { CandidatureOnglet } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Onglets communs + ceux propres à cette annonce. L'id vient de l'URL et
// finit dans un filtre PostgREST `.or()` : validé en UUID avant.
export async function getOngletsForAnnonce(annonceId: string | null | undefined): Promise<CandidatureOnglet[]> {
  const supabase = createAdminClient();
  let query = supabase.from("candidature_onglets").select("id, nom, couleur, fixe, ordre, annonce_id, annonce_date_id").order("ordre");
  query =
    annonceId && UUID_RE.test(annonceId)
      ? query.or(`annonce_id.is.null,annonce_id.eq.${annonceId}`)
      : query.is("annonce_id", null);
  const { data } = await query.returns<CandidatureOnglet[]>();
  const tous = data ?? [];
  // Ordre du classeur : les onglets de rangement, les journées par date,
  // puis OUT.
  return [
    ...tous.filter((o) => !o.fixe && !o.annonce_date_id),
    ...tous.filter((o) => !o.fixe && o.annonce_date_id),
    ...tous.filter((o) => o.fixe),
  ];
}

// Ce que chaque personne a déjà fait (journées confirmées). Lu par paquets et jusqu'au bout : la base s'arrête à
// 1000 lignes par lecture, et des centaines d'identifiants dépassent la longueur d'adresse acceptée.
export async function getHabitudes(figurantIds: string[], accessibles: string[] | null): Promise<Map<string, Habitude>> {
  if (figurantIds.length === 0) return new Map();
  const supabase = createAdminClient();
  type Ligne = { figurant_id: string; projet_id: string; date: string; projets: { nom: string; nom_code: string | null } | null };
  const { data } = await lireParLots<Ligne>(figurantIds, (lot, from, to) =>
    supabase
      .from("bookings")
      .select("figurant_id, projet_id, date, projets(nom, nom_code)")
      .eq("statut", "confirmé")
      .in("figurant_id", lot)
      .order("id")
      .range(from, to)
      .returns<Ligne[]>()
  );
  const parPersonne = new Map<string, JourneeConfirmee[]>();
  for (const b of data) {
    const jours = parPersonne.get(b.figurant_id) ?? [];
    jours.push({ projet_id: b.projet_id, date: b.date, projet: b.projets?.nom_code || b.projets?.nom || null });
    parPersonne.set(b.figurant_id, jours);
  }
  const aujourdhui = aujourdhuiIsoParis();
  return new Map(Array.from(parPersonne, ([id, jours]) => [id, habitudeDe(jours, accessibles, aujourdhui)]));
}

// La même chose pour une seule personne (tri rapide), vue par la personne connectée.
export async function getHabitudeDe(figurantId: string): Promise<Habitude> {
  const profile = await getCurrentProfile();
  const accessibles = profile ? await getAccessibleProjetIds(profile) : [];
  return (await getHabitudes([figurantId], accessibles)).get(figurantId) ?? JAMAIS_VENU;
}
