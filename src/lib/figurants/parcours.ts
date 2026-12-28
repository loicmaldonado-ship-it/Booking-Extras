import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { idsOrNone } from "@/lib/auth/session";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { nomComplet } from "@/lib/noms";
import { castingStatutLabel } from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import { construireParcours, type DonneesParcours, type Parcours } from "./parcours-regles";

type Projet = { nom: string; nom_code: string | null } | null;
type Membre = { prenom: string | null; nom: string | null } | null;
const nomProjet = (p: Projet) => p?.nom_code || p?.nom || "Projet";
const nomMembre = (m: Membre) => (m && (m.prenom || m.nom) ? nomComplet({ prenom: m.prenom ?? "", nom: m.nom ?? "" }) : null);

// Parcours d'un profil : tout ce que la base sait de lui ou d'elle, projet par projet — et seulement dans les projets
// que la personne connectée peut ouvrir (`accessibleIds`, null = tous). Les messages sont ceux que la fiche a déjà lus,
// avec la même règle d'accès. Toutes les lectures partent ensemble.
export async function parcoursDuProfil(
  figurantId: string,
  accessibleIds: string[] | null,
  messages: DonneesParcours["messages"]
): Promise<Parcours> {
  const supabase = createAdminClient();
  const mesProjets = accessibleIds === null ? null : idsOrNone(accessibleIds);

  let qBookings = supabase
    .from("bookings")
    .select("id, projet_id, date, fonction, statut, created_at, updated_at, convocation_envoyee_le, reponse_recue_le, reponse_booking_le, projets(nom, nom_code)")
    .eq("figurant_id", figurantId);
  let qCandidatures = supabase
    .from("candidatures")
    .select("created_at, annonces!inner(titre, projet_id, projets(nom, nom_code))")
    .eq("figurant_id", figurantId);
  let qCastings = supabase
    .from("casting_entries")
    .select("projet_id, statut, created_at, submitted_at, casting_roles(nom), projets(nom, nom_code), ajoute:profiles!casting_entries_ajoute_par_fkey(prenom, nom)")
    .eq("figurant_id", figurantId);
  let qPresentiels = supabase
    .from("casting_presentiel_entries")
    // Plusieurs liens existent vers ces tables (clés composées par projet) : chaque jointure nomme le sien.
    .select(
      "projet_id, created_at, convocation_envoyee_le, casting_roles!casting_presentiel_entries_role_id_fkey(nom), casting_presentiel_journees!casting_presentiel_entries_journee_id_fkey(date), projets!casting_presentiel_entries_projet_id_fkey(nom, nom_code), ajoute:profiles!casting_presentiel_entries_ajoute_par_fkey(prenom, nom)"
    )
    .eq("figurant_id", figurantId);
  let qEssayages = supabase.from("essayages").select("projet_id, date, projets(nom, nom_code)").eq("figurant_id", figurantId);
  if (mesProjets) {
    qBookings = qBookings.in("projet_id", mesProjets);
    qCandidatures = qCandidatures.in("annonces.projet_id", mesProjets);
    qCastings = qCastings.in("projet_id", mesProjets);
    qPresentiels = qPresentiels.in("projet_id", mesProjets);
    qEssayages = qEssayages.in("projet_id", mesProjets);
  }

  const [bookings, candidatures, castings, presentiels, essayages] = await Promise.all([
    qBookings.returns<(DonneesParcours["bookings"][number] & { projets: Projet })[]>(),
    qCandidatures.returns<{ created_at: string; annonces: { titre: string; projet_id: string; projets: Projet } }[]>(),
    qCastings.returns<{ projet_id: string; statut: string; created_at: string; submitted_at: string | null; casting_roles: { nom: string } | null; projets: Projet; ajoute: Membre }[]>(),
    qPresentiels.returns<{ projet_id: string; created_at: string; convocation_envoyee_le: string | null; casting_roles: { nom: string } | null; casting_presentiel_journees: { date: string } | null; projets: Projet; ajoute: Membre }[]>(),
    qEssayages.returns<{ projet_id: string; date: string | null; projets: Projet }[]>(),
  ]);
  for (const r of [bookings, candidatures, castings, presentiels, essayages]) {
    if (r.error) console.error("[parcoursDuProfil]", r.error.message);
  }

  const projets: Record<string, string> = {};
  for (const l of [...(bookings.data ?? []), ...(castings.data ?? []), ...(presentiels.data ?? []), ...(essayages.data ?? [])]) {
    projets[l.projet_id] = nomProjet(l.projets);
  }
  for (const c of candidatures.data ?? []) projets[c.annonces.projet_id] = nomProjet(c.annonces.projets);

  return construireParcours({
    aujourdhui: aujourdhuiIsoParis(),
    projets,
    bookings: bookings.data ?? [],
    candidatures: (candidatures.data ?? []).map((c) => ({ projet_id: c.annonces.projet_id, annonce: c.annonces.titre, created_at: c.created_at })),
    castings: (castings.data ?? []).map((c) => ({
      projet_id: c.projet_id,
      role: c.casting_roles?.nom ?? "rôle",
      statut: c.statut,
      statutLabel: castingStatutLabel(c.statut as BookingStatut),
      created_at: c.created_at,
      submitted_at: c.submitted_at,
      ajoutePar: nomMembre(c.ajoute),
    })),
    presentiels: (presentiels.data ?? []).map((p) => ({
      projet_id: p.projet_id,
      role: p.casting_roles?.nom ?? null,
      jour: p.casting_presentiel_journees?.date ?? null,
      created_at: p.created_at,
      convocation_envoyee_le: p.convocation_envoyee_le,
      ajoutePar: nomMembre(p.ajoute),
    })),
    essayages: (essayages.data ?? []).map((e) => ({ projet_id: e.projet_id, date: e.date })),
    messages,
  });
}
