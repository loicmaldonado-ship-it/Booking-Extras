"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth/session";
import { contactsDeLaDemande, type DemandeContacts } from "./sources";

export type EtatContactsMac = {
  // Pas de relais installé sur un Mac pour ce compte.
  sansRelais: boolean;
  // Relais installé, mais ancienne version (ne sait pas encore ranger les contacts) : à réinstaller.
  relaisAncien: boolean;
  // Le relais a contacté le site il y a moins de 2 minutes.
  relaisActif: boolean;
  enAttente: number;
  // Traités dans les dernières 24 h.
  faits: number;
  erreurs: number;
  derniereErreur: string | null;
};

export async function etatContactsMac(): Promise<EtatContactsMac | { error: string }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non connecté·e." };
  const supabase = createAdminClient();
  const depuis = new Date(Date.now() - 24 * 3600_000).toISOString();
  const compter = (statuts: string[], recents = false) => {
    let q = supabase.from("contacts_file").select("id", { count: "exact", head: true }).eq("profile_id", profile.id).in("statut", statuts);
    if (recents) q = q.gte("traite_le", depuis);
    return q;
  };
  const [{ data: relais }, { count: enAttente }, { count: faits }, { count: erreurs }, { data: erreur }] = await Promise.all([
    supabase.from("relais_textos").select("derniere_activite, contacts_le").eq("profile_id", profile.id).maybeSingle(),
    compter(["en_attente", "pris"]),
    compter(["fait"], true),
    compter(["erreur"], true),
    supabase
      .from("contacts_file")
      .select("resultat")
      .eq("profile_id", profile.id)
      .eq("statut", "erreur")
      .gte("traite_le", depuis)
      .order("traite_le", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const derniere = relais?.derniere_activite ?? null;
  return {
    sansRelais: !relais,
    relaisAncien: !!relais && !relais.contacts_le,
    relaisActif: !!derniere && Date.now() - new Date(derniere).getTime() < 2 * 60_000,
    enAttente: enAttente ?? 0,
    faits: faits ?? 0,
    erreurs: erreurs ?? 0,
    derniereErreur: erreur?.resultat ?? null,
  };
}

// Aperçu avant confirmation : combien de personnes, dans quel groupe (rien n'est mis en file).
export async function apercuContactsMac(demande: DemandeContacts): Promise<{ error?: string; groupe?: string; nombre?: number; sansContact?: number }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non connecté·e." };
  const prets = await contactsDeLaDemande(demande);
  if ("error" in prets) return { error: prets.error };
  return { groupe: prets.groupe, nombre: prets.contacts.length, sansContact: prets.sansContact };
}

// Met les fiches en file pour le relais Mac de la personne connectée (après confirmation).
export async function ajouterAuxContactsMac(demande: DemandeContacts): Promise<{ error?: string; nombre?: number; groupe?: string; sansContact?: number }> {
  const profile = await getCurrentProfile();
  if (!profile) return { error: "Non connecté·e." };
  const supabase = createAdminClient();
  const { data: relais } = await supabase.from("relais_textos").select("profile_id").eq("profile_id", profile.id).maybeSingle();
  if (!relais) return { error: "Installe d'abord le relais sur ton Mac (Mon compte → Textos)." };

  const prets = await contactsDeLaDemande(demande);
  if ("error" in prets) return { error: prets.error };

  const { error } = await supabase.from("contacts_file").insert(
    prets.contacts.map((c) => ({
      profile_id: profile.id,
      prenom: c.prenom,
      nom: c.nom,
      telephone: c.telephone,
      email: c.email,
      note: c.note,
      groupe: prets.groupe,
    }))
  );
  if (error) return { error: "Impossible de préparer les contacts. Réessaie." };
  return { nombre: prets.contacts.length, groupe: prets.groupe, sansContact: prets.sansContact };
}
