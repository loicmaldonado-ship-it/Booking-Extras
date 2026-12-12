import Link from "@/components/ui/lien";
import { AjoutProfilsLienAgence } from "@/components/casting/ajout-profils-lien-agence";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { getCurrentProjetId } from "@/lib/projet-context";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { getSiteOrigin } from "@/lib/partage/data";
import { getCastingRoles } from "@/lib/casting/data";
import { getAgents, getPropositions } from "@/lib/casting/agents-data";
import { GestionAgents } from "@/components/casting/gestion-agents";
import { EnvoiAgents } from "@/components/casting/envoi-agents";
import { FenetreBouton } from "@/components/casting/fenetre-bouton";
import { corpsAgentParDefaut, SUJET_AGENT_PAR_DEFAUT } from "@/lib/casting/agents-mail";
import { dernierMessageAgents, modelesAgentsEquipe } from "@/lib/casting/agents-modeles";
import { equipesModeles } from "@/lib/templates/equipe";
import { BoiteReceptionAgents } from "@/components/casting/boite-reception-agents";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { RepertoireAgents } from "@/components/agents/repertoire-agents";
import { listAgents } from "@/lib/agents/actions";

import { ButtonLink } from "@/components/ui/button";
export const dynamic = "force-dynamic";
// Importer les photos de toutes les pages d'un agent peut prendre une minute.
export const maxDuration = 60;

// Lien spécial agent : un lien par agent, qui montre les rôles ouverts aux agents
// et reçoit leurs propositions de profils (photos, infos, lien vers leur page).
export default async function AgentsPage() {
  const supabase = createAdminClient();
  const projetId = await getCurrentProjetId();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  async function projets() {
    let q = supabase.from("projets").select("id, nom, confidentiel").eq("archive", false).order("nom");
    if (accessibleIds !== null) q = q.in("id", idsOrNone(accessibleIds));
    return (await q).data ?? [];
  }
  if (!projetId || (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(projetId))) {
    return <ProjetPicker projets={await projets()} redirectTo="/casting/agents" sectionLabel="Casting" />;
  }
  const { data: projet } = await supabase
    .from("projets")
    .select("nom, type, diffuseur, societe_production, date_debut, date_fin, lieu, confidentiel")
    .eq("id", projetId)
    .single();
  if (!projet) return <ProjetPicker projets={await projets()} redirectTo="/casting/agents" sectionLabel="Casting" />;

  const [agents, propositions, roles, origin, dernierMessage, modeles, repertoire] = await Promise.all([
    getAgents(projetId),
    getPropositions(projetId),
    getCastingRoles(projetId),
    getSiteOrigin(),
    dernierMessageAgents(projetId),
    equipesModeles(profile).then((e) => modelesAgentsEquipe(e.lecture)),
    listAgents(),
  ]);
  const ouverts = roles.filter((r) => r.ouvert_agents);
  const lignesGestion = agents.map((a) => ({
    id: a.id,
    nom: a.nom,
    agence: a.agence,
    email: a.email,
    token: a.token,
    actif: a.actif,
    afficherRepliques: a.afficher_repliques,
    dansLaBase: !!a.agent_id,
    nbPropositions: a.nbPropositions,
    nbEnAttente: a.nbEnAttente,
  }));

  return (
    <div className="flex flex-col gap-5">
      <BandeauProjet
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/casting">
              ← Casting
            </ButtonLink>
            🤝 Agents
          </>
        }
        nom={projet.nom}
        infos={
          <span>
            Un lien par agent : il voit les rôles que tu lui ouvres et te propose des profils (photos, infos,
            lien vers sa page de comédien). Il ne voit jamais les propositions des autres agents.
          </span>
        }
      />

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm">
            <strong>{ouverts.length}</strong> rôle{ouverts.length > 1 ? "s" : ""} ouvert{ouverts.length > 1 ? "s" : ""} aux agents sur {roles.length}.
          </span>
          <span className="text-xs text-text-muted">
            Tu les choisis dans Casting : bouton « 🤝 Agents » sur chaque carte, ou « 👁️ Visibilité au réal » pour tous les rôles affichés d&apos;un coup.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FenetreBouton principal libelle="✉️ Envoyer les liens par email" titre="✉️ Envoyer les liens par email">
            <EnvoiAgents
              dansFenetre
              projetId={projetId}
              sujetParDefaut={SUJET_AGENT_PAR_DEFAUT}
              corpsParDefaut={corpsAgentParDefaut(projet)}
              dernierMessage={dernierMessage ? { sujet: dernierMessage.sujet, corps: dernierMessage.corps, envoyeLe: dernierMessage.updated_at } : null}
              modeles={modeles.map((m) => ({ id: m.id, nom: m.nom, sujet: m.sujet, corps: m.corps }))}
              nbRolesOuverts={ouverts.length}
              pdfRoles={ouverts
                .filter((r) => r.pdf_storage_path)
                .map((r) => ({ roleId: r.id, nom: r.nom, fichier: r.pdf_filename ?? `${r.nom}.pdf` }))}
              liens={agents.map((a) => ({
                id: a.id,
                baseId: a.agent_id,
                nom: a.nom,
                agence: a.agence,
                email: a.email,
                actif: a.actif,
                dernierEnvoi: a.dernier_envoi_le,
              }))}
            />
          </FenetreBouton>
          <FenetreBouton libelle="🔗 Ajouter des profils par lien" titre="🔗 Ajouter des profils depuis le site de l'agence">
            <AjoutProfilsLienAgence
              projetId={projetId}
              agents={agents.map((a) => ({ id: a.id, nom: a.nom, agence: a.agence }))}
              roles={roles.map((r) => ({ id: r.id, nom: r.nom, categorie_cachet: r.categorie_cachet }))}
            />
          </FenetreBouton>
          <FenetreBouton libelle="➕ Nouvel agent" titre="➕ Nouvel agent" large={false}>
            <GestionAgents partie="nouveau" projetId={projetId} origin={origin} agents={lignesGestion} />
          </FenetreBouton>
          <FenetreBouton libelle={`🔗 Liens des agents (${agents.length})`} titre="🔗 Liens des agents">
            <GestionAgents partie="liens" projetId={projetId} origin={origin} agents={lignesGestion} />
          </FenetreBouton>
          <FenetreBouton libelle={`📒 Répertoire des agents (${repertoire.length})`} titre="📒 Répertoire des agents">
            <RepertoireAgents agents={repertoire} peutModifier peutSupprimer={isOwner(profile) || profile?.role === "chef"} />
          </FenetreBouton>
          <Link href="/casting" className="rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold hover:border-coral">
            Choisir les rôles
          </Link>
        </div>
      </Card>

      <BoiteReceptionAgents
        roles={roles.map((r) => ({ id: r.id, nom: r.nom }))}
        agents={agents.map((a) => ({ id: a.id, nom: a.nom, agence: a.agence, email: a.email, actif: a.actif, token: a.token, afficherRepliques: a.afficher_repliques }))}
        origin={origin}
        propositions={propositions.map((p) => ({
          id: p.id,
          agentId: p.agent_id,
          agentNom: p.agentNom,
          agentAgence: p.agentAgence,
          roleId: p.role_id,
          roleNom: p.roleNom,
          statut: p.statut,
          prenom: p.prenom,
          nom: p.nom,
          age: p.age,
          taille: p.taille,
          lienPage: p.lien_page,
          lienBandeDemo: p.lien_bande_demo,
          note: p.note,
          photos: p.photosAvecChemin,
          dansLeCasting: !!p.entry_id,
          creeLe: p.created_at,
          traiteLe: p.traite_le,
        }))}
      />
    </div>
  );
}
