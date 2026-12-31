import "server-only";
import webpush from "web-push";
import { communicationsDesactivees } from "@/lib/communications-test";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { FIL_GENERAL, lienNotification } from "@/lib/equipe-fil/activite";
import { TYPES_A_FAIRE } from "@/lib/notifications/rangement";
import { pushConfigure } from "./send";
import {
  MARGE_MS,
  SORTES,
  enSilence,
  jourParis,
  matinParis,
  phraseAFaire,
  phraseEquipe,
  phraseReponses,
  porteeDuCompte,
  tropTot,
  type Adhesion,
  type Compte,
  type Envoi,
  type NotifAFaire,
  type ProjetNotif,
  type SorteNotif,
} from "./equipe-regles";

// Envoi des notifications aux téléphones de l'équipe (31/12/2026). Appelé chaque minute par la tâche planifiée
// /api/cron/notifs-telephone : elle regarde ce qui est arrivé depuis le dernier passage, retire ce qui a déjà été vu
// sur le site, et envoie une notification par sorte et par appareil. Un seul endroit envoie : les dépôts de selftapes
// créent leur notification directement en base, aucune action du site ne les voit passer.

type Appareil = {
  id: string;
  profile_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
} & Record<SorteNotif, boolean> &
  Record<`${SorteNotif}_jusqua`, string> &
  Record<`${SorteNotif}_envoye_le`, string | null>;

export type ResultatEnvoi = "envoye" | "perdu" | "a_refaire" | "refuse";
type Cible = { endpoint: string; p256dh: string; auth: string };

// Au-delà, une nouveauté n'en est plus une (tâche planifiée arrêtée plusieurs jours, par exemple).
const RATTRAPAGE_MAX_MS = 24 * 3600 * 1000;

export async function envoyerSurAppareil(cible: Cible, envoi: Envoi): Promise<ResultatEnvoi> {
  try {
    await webpush.sendNotification({ endpoint: cible.endpoint, keys: { p256dh: cible.p256dh, auth: cible.auth } }, JSON.stringify(envoi), {
      // Téléphone éteint : la notification l'attend 12 h, pas quatre semaines.
      TTL: 12 * 3600,
      urgency: "high",
      timeout: 10_000,
    });
    return "envoye";
  } catch (error: unknown) {
    const code = (error as { statusCode?: number }).statusCode;
    // Notifications coupées ou appli retirée du téléphone : l'abonnement n'existe plus.
    if (code === 404 || code === 410) return "perdu";
    // Refus définitif de CETTE notification : la renvoyer chaque minute n'y changerait rien.
    if (code && code >= 400 && code < 500 && code !== 429) return "refuse";
    return "a_refaire";
  }
}

export async function passageNotifsEquipe(
  maintenant = new Date(),
  envoyer: (cible: Cible, envoi: Envoi) => Promise<ResultatEnvoi> = envoyerSurAppareil
): Promise<{ envoyees: number; echecs: number }> {
  const rien = { envoyees: 0, echecs: 0 };
  // La nuit, rien ne part et rien n'est marqué comme traité : le premier passage après 8 h envoie tout, groupé.
  if (enSilence(maintenant) || communicationsDesactivees() || !pushConfigure()) return rien;

  const supabase = createAdminClient();
  const { data: tous, error } = await supabase.from("equipe_appareils").select("*").returns<Appareil[]>();
  if (error) throw new Error("Appareils de l'équipe illisibles.");
  if (!tous || tous.length === 0) return rien;

  const { data: actifs, error: erreurActifs } = await supabase.rpc("comptes_equipe_actifs", { p_ids: [...new Set(tous.map((a) => a.profile_id))] });
  if (erreurActifs) throw new Error("Comptes de l'équipe illisibles.");
  const comptesActifs = new Set((actifs ?? []) as string[]);
  const appareils = tous.filter((a) => comptesActifs.has(a.profile_id));
  const aTraiter = appareils.flatMap((appareil) =>
    SORTES.filter((sorte) => appareil[sorte] && !tropTot(appareil[`${sorte}_envoye_le`], sorte, maintenant)).map((sorte) => ({ appareil, sorte }))
  );
  if (aTraiter.length === 0) return rien;

  const jusqua = new Date(maintenant.getTime() - MARGE_MS).toISOString();
  const plancher = new Date(maintenant.getTime() - RATTRAPAGE_MAX_MS).toISOString();
  const debut = (sorte: SorteNotif) => {
    const reperes = aTraiter.filter((t) => t.sorte === sorte).map((t) => new Date(t.appareil[`${sorte}_jusqua`]).toISOString());
    if (reperes.length === 0) return null;
    const premier = reperes.sort()[0];
    return premier > plancher ? premier : plancher;
  };
  const [dAFaire, dReponses, dEquipe] = [debut("a_faire"), debut("reponses"), debut("equipe")];
  // Premier passage après 8 h pour cet appareil : les rappels dont c'est l'échéance partent, une seule fois.
  const matin = matinParis(maintenant);
  const auMatin = (repere: string) => Date.parse(repere) < matin && Date.parse(jusqua) >= matin;
  const matinPourQuelquun = aTraiter.some((t) => t.sorte === "equipe" && auMatin(t.appareil.equipe_jusqua));

  type Notif = NotifAFaire & { figurant_id: string | null; created_at: string };
  type Reponse = { figurant_id: string; projet_id: string | null; mail_message_id: string | null; arrive_le: string };
  type Message = { equipe_id: string | null; projet_id: string | null; auteur_id: string | null; created_at: string };
  type Rappel = { id: string; equipe_id: string | null; projet_id: string | null; cree_par: string | null; assigne_a: string | null; created_at: string };
  const vide = <T,>() => Promise.resolve({ data: [] as T[], error: null });
  const [notifs, reponses, messages, rappels, echeances] = await Promise.all([
    dAFaire
      ? supabase.from("notifications").select("type, titre, lien, projet_id, figurant_id, created_at").in("type", TYPES_A_FAIRE)
          .not("projet_id", "is", null).is("lu_at", null).is("traite_at", null).gt("created_at", dAFaire).lte("created_at", jusqua)
          .order("created_at", { ascending: false }).returns<Notif[]>()
      : vide<Notif>(),
    dReponses
      ? supabase.from("figurant_messages").select("figurant_id, projet_id, mail_message_id, arrive_le").eq("sender", "figurant")
          .not("projet_id", "is", null).is("reviewed_at", null).gt("arrive_le", dReponses).lte("arrive_le", jusqua)
          .order("arrive_le", { ascending: false }).returns<Reponse[]>()
      : vide<Reponse>(),
    dEquipe
      ? supabase.from("equipe_messages").select("equipe_id, projet_id, auteur_id, created_at").gt("created_at", dEquipe).lte("created_at", jusqua)
          .order("created_at", { ascending: false }).returns<Message[]>()
      : vide<Message>(),
    dEquipe
      ? supabase.from("equipe_rappels").select("id, equipe_id, projet_id, cree_par, assigne_a, created_at").not("assigne_a", "is", null)
          .is("fait_at", null).gt("created_at", dEquipe).lte("created_at", jusqua).order("created_at", { ascending: false }).returns<Rappel[]>()
      : vide<Rappel>(),
    matinPourQuelquun
      ? supabase.from("equipe_rappels").select("id, equipe_id, projet_id, cree_par, assigne_a, created_at").not("assigne_a", "is", null)
          .is("fait_at", null).eq("echeance", jourParis(maintenant)).order("created_at", { ascending: false }).returns<Rappel[]>()
      : vide<Rappel>(),
  ]);
  if (notifs.error || reponses.error || messages.error || rappels.error || echeances.error) throw new Error("Nouveautés illisibles.");
  // Les textos ne sont relevés que sur demande : la personne qui a cliqué les a déjà sous les yeux.
  const recues = (reponses.data ?? []).filter((r) => !r.mail_message_id?.startsWith("sms:"));
  if (!matinPourQuelquun && (notifs.data ?? []).length + recues.length + (messages.data ?? []).length + (rappels.data ?? []).length === 0) return rien;

  const profils = [...new Set(aTraiter.map((t) => t.appareil.profile_id))];
  type AdhesionLue = Adhesion & { projets: { profiles: { id: string; comedien_pool_id: string | null } | null } | null };
  const [comptes, projetsLus, adhesions, vues] = await Promise.all([
    supabase.from("profiles").select("id, role, comedien_pool_id").in("id", profils).returns<Compte[]>(),
    fetchAll<ProjetNotif>((from, to) => supabase.from("projets").select("id, nom, owner_id").eq("archive", false).order("id").range(from, to).returns<ProjetNotif[]>()),
    fetchAll<AdhesionLue>((from, to) =>
      supabase.from("projet_membres").select("profile_id, projet_id, created_at, projets(profiles!projets_owner_id_fkey(id, comedien_pool_id))")
        .in("profile_id", profils).order("id").range(from, to).returns<AdhesionLue[]>()
    ),
    fetchAll<{ profile_id: string; cle: string; vu_at: string }>((from, to) =>
      supabase.from("equipe_vues").select("profile_id, cle, vu_at").in("profile_id", profils).gte("vu_at", dEquipe ?? jusqua)
        .order("profile_id").order("cle").range(from, to).returns<{ profile_id: string; cle: string; vu_at: string }[]>()
    ),
  ]);
  if (comptes.error || projetsLus.error || adhesions.error || vues.error) throw new Error("Accès de l'équipe illisibles.");
  const projets = projetsLus.data ?? [];
  const noms = new Map(projets.map((p) => [p.id, p.nom]));
  const cheffes = new Map((adhesions.data ?? []).map((a) => [a.projet_id, a.projets?.profiles ? (a.projets.profiles.comedien_pool_id ?? a.projets.profiles.id) : null]));
  const portees = new Map((comptes.data ?? []).map((c) => [c.id, porteeDuCompte(c, projets, adhesions.data ?? [], cheffes)]));
  const vuLe = new Map((vues.data ?? []).map((v) => [`${v.profile_id}|${v.cle}`, Date.parse(v.vu_at)]));

  let envoyees = 0;
  let echecs = 0;
  await Promise.all(
    aTraiter.map(async ({ appareil, sorte }) => {
      const moi = appareil.profile_id;
      const portee = portees.get(moi);
      if (!portee) return;
      const repere = appareil[`${sorte}_jusqua`];
      const depuis = Date.parse(repere);
      const apres = (le: string) => Date.parse(le) > depuis;
      const dansMesProjets = (id: string | null) => !!id && portee.projets.has(id);
      const filVisible = (x: { equipe_id: string | null; projet_id: string | null }) => (x.projet_id ? portee.projets.has(x.projet_id) : x.equipe_id === portee.equipeId);
      const pasVu = (cle: string, le: string) => Date.parse(le) > (vuLe.get(`${moi}|${cle}`) ?? 0);
      const filDe = (x: { projet_id: string | null }) => ({ cle: x.projet_id ?? FIL_GENERAL });

      let nouveau: boolean;
      let envoi: Envoi | null;
      if (sorte === "a_faire") {
        const liste = (notifs.data ?? []).filter((n) => apres(n.created_at));
        nouveau = liste.length > 0;
        envoi = phraseAFaire(liste.filter((n) => dansMesProjets(n.projet_id)).map((n) => ({ ...n, lien: lienNotification(n) })), noms);
      } else if (sorte === "reponses") {
        const liste = recues.filter((r) => apres(r.arrive_le));
        nouveau = liste.length > 0;
        envoi = phraseReponses(liste.filter((r) => dansMesProjets(r.projet_id)), noms);
      } else {
        const m = (messages.data ?? []).filter((x) => apres(x.created_at));
        const r = (rappels.data ?? []).filter((x) => apres(x.created_at));
        // Le matin, le repère avance dans tous les cas : un rappel écrit plus tard pour le jour même ne sonne qu'une fois.
        const estMatin = auMatin(repere);
        nouveau = estMatin || m.length + r.length > 0;
        // Confiés à moi, même écrits par moi et même déjà vus : c'est aujourd'hui qu'il faut les faire.
        const duJour = estMatin ? (echeances.data ?? []).filter((x) => x.assigne_a === moi && filVisible(x)) : [];
        const dejaDits = new Set(duJour.map((x) => x.id));
        envoi = phraseEquipe(
          m.filter((x) => x.auteur_id !== moi && filVisible(x) && pasVu(`chat:${filDe(x).cle}`, x.created_at)).map(filDe),
          r.filter((x) => !dejaDits.has(x.id) && x.assigne_a === moi && x.cree_par !== moi && filVisible(x) && pasVu("rappels", x.created_at)).map(filDe),
          noms,
          duJour.map(filDe)
        );
      }
      if (!nouveau) return;

      // Réservé AVANT l'envoi, et seulement si le repère n'a pas bougé : deux passages en même temps n'envoient jamais
      // deux fois la même chose.
      const { data: reserve } = await supabase
        .from("equipe_appareils")
        .update({ [`${sorte}_jusqua`]: jusqua, ...(envoi ? { [`${sorte}_envoye_le`]: maintenant.toISOString() } : {}) })
        .eq("id", appareil.id)
        .eq(`${sorte}_jusqua`, repere)
        .select("id");
      if (!envoi || !reserve || reserve.length === 0) return;

      const resultat = await envoyer(appareil, envoi);
      if (resultat === "envoye") envoyees += 1;
      else echecs += 1;
      if (resultat === "perdu") await supabase.from("equipe_appareils").delete().eq("id", appareil.id);
      // Panne passagère : le repère revient en arrière, un prochain passage (après l'écart habituel) réessaie.
      if (resultat === "a_refaire") {
        await supabase.from("equipe_appareils").update({ [`${sorte}_jusqua`]: repere }).eq("id", appareil.id).eq(`${sorte}_jusqua`, jusqua);
      }
    })
  );
  return { envoyees, echecs };
}
