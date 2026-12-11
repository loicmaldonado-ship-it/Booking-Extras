"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getCurrentProfile, getAccessibleProjetIds, getSupportChefId, idsOrNone } from "@/lib/auth/session";
import type { AppNotification, CandidatureATrier, NotificationGroup, NotificationType } from "./types";
import { rangerNotifications, type AnnonceATrier, type PanneauRange } from "./rangement";

const RECENT_LIMIT = 150;

// Chaque équipe (les membres d'un projet) voit les événements de ses
// projets, et un "lu" vaut pour toute l'équipe — voir
// 20260924000002_notifications_par_equipe. Seuls restent visibles par tout
// le monde les rares événements sans aucun projet.
function visibleToProfileFilter(accessibleIds: string[]) {
  return `projet_id.is.null,projet_id.in.(${idsOrNone(accessibleIds).join(",")})`;
}

function plural(n: number, singulier: string, pluriel: string) {
  return `${n} ${n > 1 ? pluriel : singulier}`;
}

function groupTitre(type: NotificationType, count: number, nonLu: boolean, contexte: string | null) {
  const suffixe = contexte ? ` · « ${contexte} »` : "";
  if (type === "candidature") {
    return (nonLu ? plural(count, "nouvelle candidature", "nouvelles candidatures") : plural(count, "candidature", "candidatures")) + suffixe;
  }
  if (type === "casting") return plural(count, "envoi de casting", "envois de casting") + suffixe;
  if (type === "partage") return plural(count, "commentaire sur un lien partagé", "commentaires sur des liens partagés") + suffixe;
  if (type === "validation") return plural(count, "retour de la MES", "retours de la MES") + suffixe;
  if (type === "compte_cree") return plural(count, "compte candidat créé", "comptes candidat créés") + suffixe;
  return plural(count, "réponse", "réponses") + suffixe;
}

// Regroupe par type + annonce (candidatures) ou projet (le reste), sans
// jamais mêler non lus et lus. Un groupe d'un seul événement garde son
// titre et son lien d'origine.
function buildGroups(
  notifs: AppNotification[],
  annonceTitres: Map<string, string>,
  projetNoms: Map<string, string>
): NotificationGroup[] {
  const map = new Map<string, AppNotification[]>();
  for (const n of notifs) {
    const contexte = n.type === "candidature" && n.annonce_id ? `a:${n.annonce_id}` : `p:${n.projet_id ?? "global"}`;
    const key = `${n.type}|${contexte}|${n.lu_at ? "lu" : "nonlu"}`;
    const list = map.get(key) ?? [];
    list.push(n);
    map.set(key, list);
  }

  const groups: NotificationGroup[] = [];
  for (const [key, items] of map) {
    const first = items[0];
    const nonLu = !first.lu_at;
    if (items.length === 1) {
      groups.push({ key, type: first.type, titre: first.titre, lien: first.lien, nonLu, latestAt: first.created_at, items });
      continue;
    }
    const contexte =
      first.type === "candidature" && first.annonce_id
        ? (annonceTitres.get(first.annonce_id) ?? null)
        : first.projet_id
          ? (projetNoms.get(first.projet_id) ?? null)
          : null;
    const lien =
      first.type === "candidature" && first.annonce_id
        ? `/candidatures?annonce_id=${first.annonce_id}${nonLu ? "&onglet_id=a_trier" : ""}`
        : first.type === "casting"
          ? "/casting"
          : null;
    groups.push({
      key,
      type: first.type,
      titre: groupTitre(first.type, items.length, nonLu, contexte),
      lien,
      nonLu,
      latestAt: first.created_at,
      items,
    });
  }

  return groups.sort((a, b) => Number(b.nonLu) - Number(a.nonLu) || b.latestAt.localeCompare(a.latestAt));
}

export async function getNotificationsPanel(): Promise<{
  groups: NotificationGroup[];
  unreadCount: number;
  aTrier: CandidatureATrier[];
  // Cloche (10/12/2026) : À faire / Pour info, par projet, jour sur chaque ligne, « Plus ancien ».
  rangement: PanneauRange;
}> {
  const profile = await getCurrentProfile();
  if (!profile) return { groups: [], unreadCount: 0, aTrier: [], rangement: { aFaire: [], pourInfo: [], ancien: [] } };

  const supabase = createAdminClient();
  const accessibleIds = (await getAccessibleProjetIds(profile)) ?? [];
  const visibleFilter = visibleToProfileFilter(accessibleIds);

  const [{ data: notifs }, { count: unreadCount }, { data: annoncesOuvertes }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      // Ce qui a été marqué « Traité » ne revient plus dans la cloche ni sur le tableau de bord.
      .is("traite_at", null)
      .or(visibleFilter)
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT)
      .returns<AppNotification[]>(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("lu_at", null).is("traite_at", null).or(visibleFilter),
    supabase.from("annonces").select("id, titre, projet_id").eq("statut", "ouverte").in("projet_id", idsOrNone(accessibleIds)),
  ]);

  let aTrier: AnnonceATrier[] = [];
  const openIds = (annoncesOuvertes ?? []).map((a) => a.id);
  if (openIds.length > 0) {
    // Une candidature déjà envoyée en booking n'a plus besoin d'être
    // triée — même logique que la page /candidatures, sinon le chiffre
    // affiché ici ne correspond à rien d'actionnable.
    const { data: candidaturesRaw } = await fetchAll((from, to) =>
      supabase
        .from("candidatures")
        .select("id, annonce_id")
        .is("onglet_id", null)
        .is("envoyee_en_booking_le", null)
        .in("annonce_id", openIds)
        .order("id")
        .range(from, to)
    );
    const counts = new Map<string, number>();
    for (const c of candidaturesRaw ?? []) {
      counts.set(c.annonce_id, (counts.get(c.annonce_id) ?? 0) + 1);
    }

    aTrier = (annoncesOuvertes ?? [])
      .filter((a) => counts.has(a.id))
      .map((a) => ({ annonce_id: a.id, annonce_titre: a.titre, count: counts.get(a.id)!, projet_id: a.projet_id }));
  }

  // « X a envoyé sa vidéo » : le lien mène droit à sa carte dans le Casting (11/12/2026), y compris pour les
  // notifications déjà reçues, qui pointaient vers la page Casting en général.
  const list = (notifs ?? []).map((n) =>
    n.type === "casting" && n.lien === "/casting" && n.figurant_id
      ? { ...n, lien: `/casting/aller?profil=${n.figurant_id}${n.projet_id ? `&projet=${n.projet_id}` : ""}` }
      : n
  );
  const annonceIds = Array.from(new Set(list.map((n) => n.annonce_id).filter((id): id is string => !!id)));
  const projetIds = Array.from(
    new Set([...list.map((n) => n.projet_id), ...aTrier.map((a) => a.projet_id)].filter((id): id is string => !!id))
  );
  const [{ data: annonces }, { data: projets }] = await Promise.all([
    annonceIds.length > 0
      ? supabase.from("annonces").select("id, titre").in("id", annonceIds)
      : Promise.resolve({ data: [] as { id: string; titre: string }[] }),
    projetIds.length > 0
      ? supabase.from("projets").select("id, nom").in("id", projetIds)
      : Promise.resolve({ data: [] as { id: string; nom: string }[] }),
  ]);

  const annonceTitres = new Map((annonces ?? []).map((a) => [a.id, a.titre]));
  const projetNoms = new Map((projets ?? []).map((p) => [p.id, p.nom]));
  return {
    groups: buildGroups(list, annonceTitres, projetNoms),
    unreadCount: unreadCount ?? 0,
    aTrier,
    rangement: rangerNotifications(list, annonceTitres, projetNoms, aTrier, new Date()),
  };
}

// Ne marque que ce que l'équipe de la personne voit réellement : un id
// d'un autre projet passé à la main est simplement ignoré.
export async function markNotificationsLues(ids: string[]) {
  const profile = await getCurrentProfile();
  if (!profile || ids.length === 0) return {};
  // Mode support : on regarde sans toucher à ce que l'équipe de la cheffe a lu.
  if (await getSupportChefId(profile)) return {};

  const supabase = createAdminClient();
  const accessibleIds = (await getAccessibleProjetIds(profile)) ?? [];
  const { error } = await supabase
    .from("notifications")
    .update({ lu_at: new Date().toISOString() })
    .in("id", ids)
    .is("lu_at", null)
    .or(visibleToProfileFilter(accessibleIds));
  return error ? { error: "Les notifications n'ont pas pu être marquées comme lues." } : {};
}

// « Traité » : la notification sort du panneau, pour toute l'équipe (comme « lu »). Elle compte aussi comme lue.
// Rien n'est supprimé. Même garde que pour « lu » : un id d'un autre projet passé à la main est ignoré.
export async function markNotificationsTraitees(ids: string[]): Promise<{ error?: string }> {
  const profile = await getCurrentProfile();
  if (!profile || ids.length === 0) return {};
  if (await getSupportChefId(profile)) return {};

  const supabase = createAdminClient();
  const accessibleIds = (await getAccessibleProjetIds(profile)) ?? [];
  const visible = visibleToProfileFilter(accessibleIds);
  const maintenant = new Date().toISOString();
  const refus = { error: "Les notifications n'ont pas pu être marquées comme traitées." };
  // Par lots : une ligne de la cloche peut regrouper jusqu'à 150 notifications.
  for (let i = 0; i < ids.length; i += 100) {
    const lot = ids.slice(i, i + 100);
    const { error: erreurLu } = await supabase.from("notifications").update({ lu_at: maintenant }).in("id", lot).is("lu_at", null).or(visible);
    if (erreurLu) return refus;
    const { error } = await supabase.from("notifications").update({ traite_at: maintenant }).in("id", lot).is("traite_at", null).or(visible);
    if (error) return refus;
  }
  return {};
}

export async function markAllNotificationsLues() {
  const profile = await getCurrentProfile();
  if (!profile) return {};
  if (await getSupportChefId(profile)) return {};

  const supabase = createAdminClient();
  const accessibleIds = (await getAccessibleProjetIds(profile)) ?? [];
  const { error } = await supabase
    .from("notifications")
    .update({ lu_at: new Date().toISOString() })
    .is("lu_at", null)
    .or(visibleToProfileFilter(accessibleIds));
  return error ? { error: "Les notifications n'ont pas pu être marquées comme lues." } : {};
}
