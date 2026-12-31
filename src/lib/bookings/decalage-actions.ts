"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess } from "@/lib/auth/session";
import { formatDateLong } from "@/lib/format-date";
import { creerEnvoi } from "@/lib/messages/envois-actions";
import {
  MOT_DECALAGE_MAX,
  calculerDecalage,
  messageDecalage,
  statutHorsJournee,
  type CanalDecalage,
  type ModeDecalage,
} from "@/lib/bookings/decalage-regles";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^\d{2}:\d{2}$/;

export type DecalageFait = {
  // Le message suivi créé pour prévenir (null si personne n'était encore convoqué).
  envoiId: string | null;
  sujet: string;
  corps: string;
  // Toutes les lignes dont l'heure a changé, avec l'ancienne (pour pouvoir revenir en arrière).
  changements: { bookingId: string; ancienne: string | null; nouvelle: string }[];
  // Les personnes déjà convoquées, à prévenir : leur ligne de suivi et leur lien « Bien reçu ».
  aPrevenir: { bookingId: string; figurantId: string; destinataireId: string; token: string }[];
  sansHeure: number;
};

async function ecrireHeures(lignes: { bookingId: string; heure: string | null }[]): Promise<boolean> {
  const supabase = createAdminClient();
  const parHeure = new Map<string | null, string[]>();
  for (const l of lignes) parHeure.set(l.heure, [...(parHeure.get(l.heure) ?? []), l.bookingId]);
  for (const [heure, ids] of parHeure) {
    const { data, error } = await supabase.from("bookings").update({ heure_convocation: heure }).in("id", ids).select("id");
    if (error || !data || data.length !== ids.length) return false;
  }
  return true;
}

// « ⏱ Décaler la convocation » : change l'heure de convocation des personnes choisies ET prépare, dans le même geste,
// le message suivi (« Bien reçu ») pour celles qui sont déjà convoquées. Si le message ne peut pas être préparé, aucune
// heure ne bouge. L'envoi lui-même (mail par paquets, textos) est lancé aussitôt par la fenêtre.
export async function decalerConvocation(params: {
  projetId: string;
  date: string;
  bookingIds: string[];
  mode: ModeDecalage;
  canal: CanalDecalage;
  mot: string | null;
}): Promise<{ error?: string; fait?: DecalageFait }> {
  if (!UUID.test(params.projetId) || !JOUR.test(params.date)) return { error: "Journée introuvable." };
  const refus = await checkProjetAccess(params.projetId);
  if (refus) return { error: refus };
  const ids = [...new Set(params.bookingIds)].filter((id) => UUID.test(id));
  if (ids.length === 0 || ids.length > 500) return { error: "Sélection invalide." };
  if (params.canal !== "email" && params.canal !== "texto") return { error: "Choisis Mail ou Texto." };
  const mot = params.mot?.trim() || null;
  if (mot && mot.length > MOT_DECALAGE_MAX) return { error: `Le mot ajouté est trop long (${MOT_DECALAGE_MAX} caractères au plus).` };

  const supabase = createAdminClient();
  const { data: lus, error: lecture } = await supabase
    .from("bookings")
    .select("id, figurant_id, heure_convocation, convocation_envoyee, statut")
    .in("id", ids)
    .eq("projet_id", params.projetId)
    .eq("date", params.date)
    .returns<{ id: string; figurant_id: string | null; heure_convocation: string | null; convocation_envoyee: boolean; statut: string }[]>();
  if (lecture || !lus || lus.length !== ids.length) return { error: "La journée a changé entre-temps. Actualise la page et recommence." };
  const lignes = lus.filter((l) => !statutHorsJournee(l.statut));

  const calcul = calculerDecalage(lignes.map((l) => ({ id: l.id, heure: l.heure_convocation })), params.mode);
  if (calcul.erreur) return { error: calcul.erreur };
  if (calcul.changements.length === 0) return { error: "Aucune heure à changer : tout le monde est déjà à cette heure, ou personne n'a d'heure." };

  const change = new Map(calcul.changements.map((c) => [c.id, c]));
  const convoques = lignes.filter((l) => change.has(l.id) && l.convocation_envoyee && l.figurant_id);
  const message = messageDecalage({ dateLongue: formatDateLong(params.date), mode: params.mode, mot });

  // 1. Le message suivi d'abord : s'il ne se crée pas, rien ne change.
  let envoiId: string | null = null;
  let aPrevenir: DecalageFait["aPrevenir"] = [];
  if (convoques.length > 0) {
    const envoi = await creerEnvoi({
      projetId: params.projetId,
      date: params.date,
      titre: message.titre,
      sujet: message.sujet,
      corps: message.corps,
      canal: params.canal,
      avecAccuse: true,
      destinataires: convoques.map((l) => ({ figurantId: l.figurant_id!, bookingId: l.id, annonce: { heure: change.get(l.id)!.nouvelle } })),
    });
    if (envoi.error || !envoi.envoiId || !envoi.tokens) return { error: envoi.error ?? "Message impossible à préparer : aucune heure n'a été changée." };
    envoiId = envoi.envoiId;
    aPrevenir = convoques.map((l) => ({
      bookingId: l.id,
      figurantId: l.figurant_id!,
      destinataireId: envoi.tokens![l.figurant_id!].id,
      token: envoi.tokens![l.figurant_id!].token,
    }));
  }

  // 2. Les heures. En cas d'accroc, on remet les anciennes et on retire le message préparé.
  const ok = await ecrireHeures(calcul.changements.map((c) => ({ bookingId: c.id, heure: c.nouvelle })));
  if (!ok) {
    await ecrireHeures(calcul.changements.map((c) => ({ bookingId: c.id, heure: c.ancienne })));
    if (envoiId) await supabase.from("envois").delete().eq("id", envoiId);
    revalidatePath("/bookings/documents");
    return { error: "Les heures n'ont pas pu être changées : rien n'a été envoyé. Actualise la page et recommence." };
  }

  revalidatePath("/bookings");
  revalidatePath("/bookings/documents");
  return {
    fait: {
      envoiId,
      sujet: message.sujet,
      corps: message.corps,
      changements: calcul.changements.map((c) => ({ bookingId: c.id, ancienne: c.ancienne, nouvelle: c.nouvelle })),
      aPrevenir,
      sansHeure: calcul.sansHeure.length,
    },
  };
}

// « ↩️ Remettre les anciennes heures » : proposé seulement quand le message n'a pas pu partir. Les heures reviennent
// comme avant et le message préparé (jamais reçu par personne) est retiré.
export async function annulerDecalage(params: {
  projetId: string;
  date: string;
  envoiId: string | null;
  anciennes: { bookingId: string; heure: string | null }[];
}): Promise<{ error?: string }> {
  if (!UUID.test(params.projetId) || !JOUR.test(params.date)) return { error: "Journée introuvable." };
  const refus = await checkProjetAccess(params.projetId);
  if (refus) return { error: refus };
  const anciennes = params.anciennes ?? [];
  if (anciennes.length === 0 || anciennes.length > 500 || anciennes.some((a) => !UUID.test(a.bookingId) || (a.heure !== null && !HEURE.test(a.heure)))) {
    return { error: "Retour en arrière impossible : sélection invalide." };
  }
  const supabase = createAdminClient();
  const { data: lus, error } = await supabase
    .from("bookings")
    .select("id")
    .in("id", anciennes.map((a) => a.bookingId))
    .eq("projet_id", params.projetId)
    .eq("date", params.date);
  if (error || !lus || lus.length !== new Set(anciennes.map((a) => a.bookingId)).size) return { error: "La journée a changé entre-temps. Actualise la page." };

  if (params.envoiId) {
    if (!UUID.test(params.envoiId)) return { error: "Message introuvable." };
    const { data: envoi } = await supabase.from("envois").select("id, projet_id, date").eq("id", params.envoiId).maybeSingle();
    if (envoi && (envoi.projet_id !== params.projetId || envoi.date !== params.date)) return { error: "Message introuvable." };
    // Jamais de retour en arrière si quelqu'un a déjà reçu le message : il faudrait le prévenir une deuxième fois.
    const { count } = await supabase
      .from("envoi_destinataires")
      .select("id", { count: "exact", head: true })
      .eq("envoi_id", params.envoiId)
      .not("envoye_le", "is", null);
    if ((count ?? 0) > 0) return { error: "Le message est déjà parti à certaines personnes : refais plutôt un décalage dans l'autre sens, pour les prévenir." };
  }

  if (!(await ecrireHeures(anciennes))) return { error: "Les anciennes heures n'ont pas toutes été remises. Actualise la page et vérifie." };
  if (params.envoiId) await supabase.from("envois").delete().eq("id", params.envoiId);
  revalidatePath("/bookings");
  revalidatePath("/bookings/documents");
  return {};
}
