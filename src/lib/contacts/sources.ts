import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { checkVisibleFigurants } from "@/lib/figurants/access";
import { comparerNoms, formatNom, formatPrenom } from "@/lib/noms";
import { projetNomPublic } from "@/lib/projets/types";
import { telephoneInternational } from "@/lib/textos/telephone";

// Qui ajouter aux contacts du Mac : la sélection d'un rôle du casting, d'une journée de casting présentiel, ou les
// bookés d'une journée (mêmes personnes que les vCards correspondantes). Les droits sont vérifiés ici.
export type DemandeContacts =
  | { type: "casting" | "presentiel"; entryIds: string[] }
  // Une fiche, ou une sélection de la Base Profils / des Candidatures : groupe du projet s'il y en a un, sinon groupe
  // général « Booking Extras ».
  | { type: "profils"; figurantIds: string[]; projetId?: string | null }
  | { type: "journee"; projetId: string; date: string; confirmes?: boolean };

export type ContactAAjouter = {
  prenom: string;
  nom: string;
  telephone: string | null;
  email: string | null;
  note: string | null;
};

export type ContactsPrets = { groupe: string; contacts: ContactAAjouter[]; sansContact: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_CONTACTS = 500;

type Personne = {
  prenom: string;
  nom: string;
  telephone: string | null;
  email: string | null;
  agent_nom?: string | null;
  agent_agence?: string | null;
  agent_telephone?: string | null;
  agent_email?: string | null;
};
type ProjetNom = { nom: string; confidentiel: boolean; nom_code: string | null } | null;

// Groupe de l'app Contacts : un par projet. Un projet confidentiel garde son nom de code (le carnet se synchronise
// sur le téléphone).
export function nomDuGroupe(projet: ProjetNom): string {
  return `Booking Extras · ${projetNomPublic(projet)}`.slice(0, 120);
}

function versContact(p: Personne, details: (string | null | undefined)[]): ContactAAjouter | null {
  const telephone = telephoneInternational(p.telephone) ?? (p.telephone?.trim() || null);
  const email = p.email?.trim().toLowerCase() || null;
  if (!telephone && !email) return null;
  const agent = [p.agent_nom, p.agent_agence, p.agent_telephone, p.agent_email].filter((v): v is string => !!v);
  const note = [...details, agent.length > 0 ? `Agent : ${agent.join(", ")}` : null].filter((v): v is string => !!v).join(" — ");
  // « Prénom NOM », comme partout sur le site.
  return { prenom: formatPrenom(p.prenom), nom: formatNom(p.nom), telephone, email, note: note || null };
}

function assembler(groupe: string, personnes: { p: Personne; details: (string | null | undefined)[] }[]): ContactsPrets | { error: string } {
  const contacts: ContactAAjouter[] = [];
  let sansContact = 0;
  for (const { p, details } of [...personnes].sort((a, b) => comparerNoms(a.p, b.p))) {
    const c = versContact(p, details);
    if (c) contacts.push(c);
    else sansContact += 1;
  }
  if (contacts.length === 0) return { error: "Aucun de ces profils n'a de téléphone ni d'email : rien à ajouter." };
  return { groupe, contacts, sansContact };
}

const COLONNES_PERSONNE = "prenom, nom, telephone, email, agent_nom, agent_agence, agent_telephone, agent_email";

export async function contactsDeLaDemande(demande: DemandeContacts): Promise<ContactsPrets | { error: string }> {
  const supabase = createAdminClient();

  if (demande.type === "journee") {
    if (!UUID.test(demande.projetId ?? "") || !DATE.test(demande.date ?? "")) return { error: "Journée invalide." };
    const refus = await checkProjetAccess(demande.projetId);
    if (refus) return { error: refus };
    // Mêmes personnes que les vCards de la journée : tout le monde booké sauf indisponible/annulé, ou les confirmé·es.
    let requete = supabase
      .from("bookings")
      .select(`fonction, figurants!bookings_figurant_id_fkey(${COLONNES_PERSONNE})`)
      .eq("projet_id", demande.projetId)
      .eq("date", demande.date);
    requete = demande.confirmes ? requete.eq("statut", "confirmé") : requete.neq("statut", "indisponible").neq("statut", "annulé");
    const [{ data: projet }, { data: lignes, error }] = await Promise.all([
      supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", demande.projetId).maybeSingle<NonNullable<ProjetNom>>(),
      requete.returns<{ fonction: string | null; figurants: Personne | null }[]>(),
    ]);
    if (error || !lignes) return { error: "Journée introuvable. Recharge la page et réessaie." };
    if (lignes.length > MAX_CONTACTS) return { error: `${MAX_CONTACTS} profils au maximum à la fois.` };
    const [a, m, j] = demande.date.split("-");
    const personnes = lignes.flatMap((l) => (l.figurants ? [{ p: l.figurants, details: [l.fonction, `Booking du ${j}/${m}/${a}`] }] : []));
    if (personnes.length === 0) return { error: "Personne n'est booké·e ce jour-là." };
    return assembler(nomDuGroupe(projet ?? null), personnes);
  }

  if (demande.type === "profils") {
    const ids = Array.isArray(demande.figurantIds) ? Array.from(new Set(demande.figurantIds)) : [];
    if (ids.length === 0) return { error: "Aucun profil sélectionné." };
    if (ids.length > MAX_CONTACTS) return { error: `${MAX_CONTACTS} profils au maximum à la fois.` };
    if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) return { error: "Sélection invalide." };
    if (demande.projetId && !UUID.test(demande.projetId)) return { error: "Projet invalide." };
    const refusPersonnes = await checkVisibleFigurants(ids);
    if (refusPersonnes) return { error: refusPersonnes };
    let groupe = "Booking Extras";
    if (demande.projetId) {
      const refus = await checkProjetAccess(demande.projetId);
      if (refus) return { error: refus };
      const { data: projet } = await supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", demande.projetId).maybeSingle<NonNullable<ProjetNom>>();
      if (projet) groupe = nomDuGroupe(projet);
    }
    const { data, error } = await supabase.from("figurants").select(COLONNES_PERSONNE).in("id", ids).returns<Personne[]>();
    if (error || !data || data.length !== ids.length) return { error: "Profil introuvable. Recharge la page et réessaie." };
    return assembler(groupe, data.map((p) => ({ p, details: [] })));
  }

  const ids = Array.isArray(demande.entryIds) ? Array.from(new Set(demande.entryIds)) : [];
  if (ids.length === 0) return { error: "Aucun profil sélectionné." };
  if (ids.length > MAX_CONTACTS) return { error: `${MAX_CONTACTS} profils au maximum à la fois.` };
  if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) return { error: "Sélection invalide." };

  type Entree = { projet_id: string; figurant_id: string; casting_roles: { nom: string } | null; projets: ProjetNom; figurants: Personne | null };
  const suite = `projet_id, figurant_id, projets(nom, confidentiel, nom_code), figurants(${COLONNES_PERSONNE})`;
  const { data, error } =
    demande.type === "presentiel"
      ? await supabase
          .from("casting_presentiel_entries")
          .select(`casting_roles!casting_presentiel_entries_role_id_fkey(nom), ${suite}`)
          .in("id", ids)
          .returns<Entree[]>()
      : await supabase.from("casting_entries").select(`casting_roles(nom), ${suite}`).in("id", ids).returns<Entree[]>();
  if (error || !data || data.length !== ids.length) return { error: "Sélection introuvable. Recharge la page et réessaie." };

  for (const projetId of new Set(data.map((e) => e.projet_id))) {
    const refus = await checkProjetAccess(projetId);
    if (refus) return { error: refus };
  }
  const refusPersonnes = await checkVisibleFigurants(Array.from(new Set(data.map((e) => e.figurant_id))));
  if (refusPersonnes) return { error: refusPersonnes };

  const personnes = data.flatMap((e) =>
    e.figurants ? [{ p: e.figurants, details: [e.casting_roles?.nom ? `Rôle : ${e.casting_roles.nom}` : null] }] : []
  );
  return assembler(nomDuGroupe(data[0].projets), personnes);
}
