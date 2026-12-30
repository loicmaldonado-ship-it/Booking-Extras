"use server";

import { revalidatePath } from "next/cache";
import { comparerNoms, formatPrenom } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { recordFigurantMessage } from "@/lib/candidats/messaging";
import { getSiteOrigin } from "@/lib/partage/data";
import { projetNomPublic } from "@/lib/projets/types";
import {
  SONDAGE_DATES_MAX,
  SONDAGE_DESTINATAIRES_MAX,
  SONDAGE_MESSAGE_MAX,
  bilanEnvoiSondage,
  datesValides,
  mailSondage,
  reponseValide,
  type Sondage,
} from "@/lib/sondages/sondage-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type LigneDestinataire = {
  id: string;
  figurant_id: string;
  token: string;
  envoye_le: string | null;
  erreur: string | null;
  relances: number;
  repondu_le: string | null;
  dispos: string[] | null;
  figurants: { prenom: string; nom: string; email: string | null } | null;
};

async function projetDuSondage(sondageId: string) {
  if (!UUID.test(sondageId)) return null;
  const { data } = await createAdminClient()
    .from("sondages_dispos")
    .select("id, projet_id, dates, message, projets(nom, confidentiel, nom_code)")
    .eq("id", sondageId)
    .maybeSingle<{ id: string; projet_id: string; dates: string[]; message: string | null; projets: { nom: string; confidentiel: boolean; nom_code: string | null } | null }>();
  return data ?? null;
}

// Envoie le mail du sondage à une liste de destinataires (premier envoi ou relance) et note le suivi de chacun.
async function envoyerAux(
  sondage: { id: string; projet_id: string; dates: string[]; message: string | null },
  projetNom: string,
  lignes: LigneDestinataire[],
  relance: boolean
) {
  const supabase = createAdminClient();
  const origine = await getSiteOrigin();
  const bilan = { envoyes: 0, sansEmail: 0, echecs: 0 };
  for (const l of lignes) {
    const email = l.figurants?.email ?? null;
    if (!email) {
      bilan.sansEmail++;
      await supabase.from("sondage_dispos_destinataires").update({ erreur: "Pas d'email" }).eq("id", l.id);
      continue;
    }
    const { sujet, corps } = mailSondage(formatPrenom(l.figurants?.prenom ?? ""), projetNom, sondage.dates, `${origine}/sondage/${l.token}`, sondage.message);
    const res = await recordFigurantMessage({ figurantId: l.figurant_id, corps, categorie: "libre", email, subject: sujet, projetId: sondage.projet_id });
    if (res.error) {
      bilan.echecs++;
      await supabase.from("sondage_dispos_destinataires").update({ erreur: res.error }).eq("id", l.id);
      continue;
    }
    bilan.envoyes++;
    await supabase
      .from("sondage_dispos_destinataires")
      .update(relance ? { relances: l.relances + 1, erreur: null } : { envoye_le: new Date().toISOString(), erreur: null })
      .eq("id", l.id);
  }
  return bilan;
}

// « 📅 Demander les disponibilités » : crée la demande, ses destinataires, et envoie un mail à chacun.
export async function creerEtEnvoyerSondage(params: {
  projetId: string;
  dates: string[];
  message: string | null;
  figurantIds: string[];
}): Promise<{ error?: string; message?: string }> {
  if (!UUID.test(params.projetId)) return { error: "Choisis un projet." };
  const refus = await checkProjetAccess(params.projetId);
  if (refus) return { error: refus };
  const dates = datesValides(params.dates);
  if (dates.length === 0) return { error: "Choisis au moins une date." };
  if (dates.length > SONDAGE_DATES_MAX) return { error: `Pas plus de ${SONDAGE_DATES_MAX} dates par demande.` };
  const message = params.message?.trim() || null;
  if (message && message.length > SONDAGE_MESSAGE_MAX) return { error: `Le mot ajouté est trop long (${SONDAGE_MESSAGE_MAX} caractères au plus).` };
  const ids = [...new Set(params.figurantIds)].filter((id) => UUID.test(id));
  if (ids.length === 0) return { error: "Aucun profil choisi." };
  if (ids.length > SONDAGE_DESTINATAIRES_MAX) return { error: `Pas plus de ${SONDAGE_DESTINATAIRES_MAX} profils par demande : envoie en plusieurs fois.` };

  const supabase = createAdminClient();
  const acteur = await getCurrentProfile();
  const [{ data: projet }, { data: fiches }] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel, nom_code").eq("id", params.projetId).maybeSingle(),
    // Jamais de fiche « Rôle » ici : la figuration seulement (les rôles passent par le Casting et leurs agents).
    supabase.from("figurants").select("id").in("id", ids).eq("est_comedien", false),
  ]);
  if (!projet) return { error: "Projet introuvable." };
  if (!fiches || fiches.length === 0) return { error: "Aucun profil à qui écrire." };

  const { data: sondage, error } = await supabase
    .from("sondages_dispos")
    .insert({ projet_id: params.projetId, dates, message, cree_par: acteur?.id ?? null })
    .select("id, projet_id, dates, message")
    .single();
  if (error || !sondage) return { error: "Demande impossible à créer, réessaie." };
  const { data: lignes, error: errLignes } = await supabase
    .from("sondage_dispos_destinataires")
    .insert(fiches.map((f) => ({ sondage_id: sondage.id, figurant_id: f.id })))
    .select("id, figurant_id, token, envoye_le, erreur, relances, repondu_le, dispos, figurants(prenom, nom, email)")
    .returns<LigneDestinataire[]>();
  if (errLignes || !lignes) {
    await supabase.from("sondages_dispos").delete().eq("id", sondage.id);
    return { error: "Destinataires impossibles à enregistrer, réessaie." };
  }

  const bilan = await envoyerAux(sondage, projetNomPublic(projet), lignes, false);
  revalidatePath("/bookings/documents");
  return { message: `${bilanEnvoiSondage(bilan)} Les réponses arrivent dans Bookings, bouton « 📅 Disponibilités ».` };
}

// Les demandes d'un projet et leurs réponses (lues à l'ouverture de la fenêtre « 📅 Disponibilités »).
export async function lireSondages(projetId: string): Promise<{ error?: string; sondages?: Sondage[] }> {
  if (!UUID.test(projetId)) return { error: "Projet introuvable." };
  const refus = await checkProjetAccess(projetId);
  if (refus) return { error: refus };
  const { data, error } = await createAdminClient()
    .from("sondages_dispos")
    .select("id, projet_id, dates, message, created_at, sondage_dispos_destinataires(id, figurant_id, token, envoye_le, erreur, relances, repondu_le, dispos, figurants(prenom, nom, email))")
    .eq("projet_id", projetId)
    .order("created_at", { ascending: false })
    .limit(30)
    .returns<{ id: string; projet_id: string; dates: string[]; message: string | null; created_at: string; sondage_dispos_destinataires: LigneDestinataire[] }[]>();
  if (error) return { error: "Impossible de lire les demandes. Réessaie." };
  return {
    sondages: (data ?? []).map((s) => ({
      id: s.id,
      projetId: s.projet_id,
      dates: [...s.dates].sort(),
      message: s.message,
      createdAt: s.created_at,
      destinataires: s.sondage_dispos_destinataires
        .map((d) => ({
          id: d.id,
          figurantId: d.figurant_id,
          prenom: d.figurants?.prenom ?? "",
          nom: d.figurants?.nom ?? "",
          email: d.figurants?.email ?? null,
          envoyeLe: d.envoye_le,
          erreur: d.erreur,
          relances: d.relances,
          reponduLe: d.repondu_le,
          dispos: d.dispos ?? [],
        }))
        .sort(comparerNoms),
    })),
  };
}

// « 🔔 Relancer » : le même mail, seulement aux personnes qui n'ont pas encore répondu.
export async function relancerSondage(sondageId: string): Promise<{ error?: string; message?: string }> {
  const sondage = await projetDuSondage(sondageId);
  if (!sondage) return { error: "Demande introuvable." };
  const refus = await checkProjetAccess(sondage.projet_id);
  if (refus) return { error: refus };
  const { data: lignes, error } = await createAdminClient()
    .from("sondage_dispos_destinataires")
    .select("id, figurant_id, token, envoye_le, erreur, relances, repondu_le, dispos, figurants(prenom, nom, email)")
    .eq("sondage_id", sondageId)
    .is("repondu_le", null)
    .returns<LigneDestinataire[]>();
  if (error) return { error: "Impossible de lire les destinataires. Réessaie." };
  if (!lignes || lignes.length === 0) return { message: "Tout le monde a déjà répondu." };
  const bilan = await envoyerAux(sondage, projetNomPublic(sondage.projets), lignes, true);
  return { message: bilanEnvoiSondage(bilan).replace("demande", "relance") };
}

// Supprime une demande et ses réponses (les indisponibilités déjà notées sur les fiches restent).
export async function supprimerSondage(sondageId: string): Promise<{ error?: string }> {
  const sondage = await projetDuSondage(sondageId);
  if (!sondage) return { error: "Demande introuvable." };
  const refus = await checkProjetAccess(sondage.projet_id);
  if (refus) return { error: refus };
  const { error } = await createAdminClient().from("sondages_dispos").delete().eq("id", sondageId);
  return error ? { error: "Suppression impossible, réessaie." } : {};
}

// Page publique /sondage/<token> : la personne enregistre (ou corrige) sa réponse. Pas de compte : le lien personnel
// fait foi. Ses « pas disponible » sont aussi notés dans son calendrier d'indisponibilités, ses « disponible » en
// retirent le jour : la fiche et les alertes « ⚠️ Indisponible le … » restent justes.
export async function repondreSondage(token: string, reponses: Record<string, boolean>): Promise<{ error?: string }> {
  if (!UUID.test(token)) return { error: "Lien invalide." };
  const supabase = createAdminClient();
  const { data: ligne, error } = await supabase
    .from("sondage_dispos_destinataires")
    .select("id, figurant_id, sondages_dispos(dates)")
    .eq("token", token)
    .maybeSingle<{ id: string; figurant_id: string; sondages_dispos: { dates: string[] } | null }>();
  if (error) return { error: "Impossible de vérifier le lien. Réessaie." };
  if (!ligne?.sondages_dispos) return { error: "Lien invalide ou demande retirée." };
  const dates = ligne.sondages_dispos.dates;
  const lue = reponseValide(dates, reponses ?? {});
  if (!lue.ok) return { error: lue.erreur };

  const { error: ecriture } = await supabase
    .from("sondage_dispos_destinataires")
    .update({ dispos: lue.dispos, repondu_le: new Date().toISOString() })
    .eq("id", ligne.id);
  if (ecriture) return { error: "Impossible d'enregistrer ta réponse. Réessaie." };

  const indispos = dates.filter((d) => !lue.dispos.includes(d));
  if (indispos.length > 0) {
    await supabase
      .from("figurant_indisponibilites")
      .upsert(indispos.map((date) => ({ figurant_id: ligne.figurant_id, date })), { onConflict: "figurant_id,date", ignoreDuplicates: true });
  }
  if (lue.dispos.length > 0) {
    await supabase.from("figurant_indisponibilites").delete().eq("figurant_id", ligne.figurant_id).in("date", lue.dispos);
  }
  return {};
}
