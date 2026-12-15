"use server";

// Rappel de selftape depuis la vue globale du Casting (16/12/2026, demande de Loïc : « un rappel, et dans le rappel ça
// renvoie le lien, même si le truc est fermé, comme ça il peut le faire quand même »).
// 1. La date limite de chaque personne relancée est repoussée à la date choisie (casting_entries.date_limite_perso) :
//    son lien se rouvre pour elle seule, le rôle reste fermé pour les autres.
// 2. Le message part par mail avec SON lien (agent en copie, comme les autres envois du Casting).
// 3. Le rappel est noté (date + nombre) et affiché dans la vue globale.
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { getSiteOrigin } from "@/lib/partage/data";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { substituteTokens, substituteTokensHtml } from "@/lib/bookings/convocation";
import { prenomPourMail, sujetPourMail } from "./nom-dans-mail";
import { formatTournageClause } from "./types";
import { formatDateLong } from "@/lib/format-date";
import { dateLimiteEffective } from "./date-limite";
import { attendSelftape } from "./vue-globale";
import { recordCastingMessagesBulk } from "./actions";
import { nomComplet } from "@/lib/noms";
import type { BookingStatut } from "@/lib/bookings/types";

const MAX_RAPPELS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Entree = {
  id: string;
  figurant_id: string;
  request_token: string;
  statut: BookingStatut;
  mode: string | null;
  submitted_at: string | null;
  date_limite_perso: string | null;
  rappels_selftape: number | null;
  figurants: { prenom: string | null; nom: string | null; email: string | null; agent_email: string | null } | null;
};

export type ResultatRappel = { entryId: string; nom: string; error?: string };

export async function envoyerRappelSelftape(input: {
  roleId: string;
  entryIds: string[];
  dateLimite: string | null;
  sujet: string;
  corps: string;
}): Promise<{ error?: string; resultats: ResultatRappel[] }> {
  if (!(await getCurrentProfile())) return { error: "Non autorisé.", resultats: [] };
  const { roleId, entryIds, dateLimite, sujet, corps } = input;
  if (!UUID.test(roleId) || !Array.isArray(entryIds) || entryIds.length === 0 || entryIds.length > MAX_RAPPELS || !entryIds.every((id) => UUID.test(id)))
    return { error: "Sélection invalide.", resultats: [] };
  if (typeof corps !== "string" || !corps.trim() || corps.length > 10000) return { error: "Message vide.", resultats: [] };
  if (!corps.includes("{lien}")) return { error: "Le message doit contenir {lien} : c'est le lien d'envoi de chaque personne.", resultats: [] };
  const aujourdhui = new Date().toISOString().slice(0, 10);
  if (dateLimite !== null && (!DATE.test(dateLimite) || dateLimite < aujourdhui))
    return { error: "La nouvelle date limite doit être aujourd'hui ou plus tard.", resultats: [] };

  const supabase = createAdminClient();
  const { data: role } = await supabase
    .from("casting_roles")
    .select("id, projet_id, nom, date_tournage, date_tournage_fin, date_limite_envoi, pdf_storage_path, pdf_filename, projets(nom)")
    .eq("id", roleId)
    .maybeSingle<{
      id: string;
      projet_id: string;
      nom: string;
      date_tournage: string | null;
      date_tournage_fin: string | null;
      date_limite_envoi: string | null;
      pdf_storage_path: string | null;
      pdf_filename: string | null;
      projets: { nom: string } | null;
    }>();
  if (!role) return { error: "Rôle introuvable.", resultats: [] };
  const refus = await checkProjetAccess(role.projet_id);
  if (refus) return { error: refus, resultats: [] };

  const { data: lignes, error } = await supabase
    .from("casting_entries")
    .select("id, figurant_id, request_token, statut, mode, submitted_at, date_limite_perso, rappels_selftape, figurants(prenom, nom, email, agent_email)")
    .eq("role_id", roleId)
    .in("id", entryIds)
    .returns<Entree[]>();
  if (error) return { error: "Lecture des profils impossible.", resultats: [] };

  const resultats: ResultatRappel[] = [];
  const aRelancer: Entree[] = [];
  for (const e of lignes ?? []) {
    const nom = nomComplet(e.figurants);
    if (!attendSelftape(e)) resultats.push({ entryId: e.id, nom, error: "a déjà envoyé sa selftape ou n'est plus en attente" });
    else if (!e.figurants?.email && !e.figurants?.agent_email) resultats.push({ entryId: e.id, nom, error: "pas d'email ni d'agent" });
    else aRelancer.push(e);
  }
  if (aRelancer.length === 0) return { resultats };

  // Lien rouvert AVANT l'envoi : la personne qui clique tout de suite trouve son dépôt ouvert. Seulement si le rôle a
  // une date limite (sans date, le lien est déjà ouvert) et si la nouvelle date est plus tardive.
  if (dateLimite && role.date_limite_envoi && dateLimite > role.date_limite_envoi) {
    const { error: majErreur } = await supabase
      .from("casting_entries")
      .update({ date_limite_perso: dateLimite })
      .in("id", aRelancer.map((e) => e.id))
      .eq("role_id", roleId);
    if (majErreur) return { error: "Impossible de rouvrir les liens : rien n'a été envoyé.", resultats };
  }

  const [origin, signature] = await Promise.all([getSiteOrigin(), getProjetSignatureOrOwnerName(supabase, role.projet_id)]);
  const envois = aRelancer.map((e) => {
    const limite = dateLimiteEffective(role.date_limite_envoi, dateLimite && role.date_limite_envoi && dateLimite > role.date_limite_envoi ? dateLimite : e.date_limite_perso);
    const tk = {
      prenom: prenomPourMail(e.figurants),
      projet: role.projets?.nom ?? "",
      role: role.nom,
      date: formatTournageClause(role.date_tournage, role.date_tournage_fin),
      deadline: limite ? formatDateLong(limite) : "",
      signature,
      lien: `${origin}/casting/upload/${e.request_token}`,
    };
    return {
      figurantId: e.figurant_id,
      email: e.figurants?.email ?? null,
      agentEmail: e.figurants?.agent_email,
      subject: sujetPourMail(substituteTokens(sujet || `Rappel : selftape pour « ${role.nom} »`, tk), e.figurants),
      corps: substituteTokens(corps, tk),
      html: substituteTokensHtml(corps, tk, { bold: ["role", "projet"], italic: ["signature"] }),
    };
  });

  const { results } = await recordCastingMessagesBulk(envois, role.projet_id, {
    rolePdfPath: role.pdf_storage_path,
    rolePdfFilename: role.pdf_filename,
  });
  const erreurParFigurant = new Map(results.map((r) => [r.figurantId, r.error]));
  const maintenant = new Date().toISOString();
  for (const e of aRelancer) {
    const erreur = erreurParFigurant.get(e.figurant_id);
    resultats.push({ entryId: e.id, nom: nomComplet(e.figurants), error: erreur });
    if (!erreur)
      await supabase
        .from("casting_entries")
        .update({ rappel_selftape_le: maintenant, rappels_selftape: (e.rappels_selftape ?? 0) + 1 })
        .eq("id", e.id);
  }
  revalidatePath("/casting");
  return { resultats };
}
