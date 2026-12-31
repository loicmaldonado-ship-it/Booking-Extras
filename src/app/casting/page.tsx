import { BoutonActivite } from "@/components/equipe-fil/bouton-activite";
import { TitreOnglet } from "@/components/titre-onglet";
import { titrePage } from "@/lib/onglet/titre-regles";
import { compterAvisProfils } from "@/lib/casting/avis";
import { nomComplet } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import { getModelesEquipe } from "@/lib/templates/equipe";
import { Card } from "@/components/ui/card";
import { AnchorButton, Button, ButtonLink } from "@/components/ui/button";
import { BoutonCorbeille } from "@/components/corbeille/bouton-corbeille";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { PartageCard } from "@/components/partage/partage-card";
import { compterPropositionsEnAttente } from "@/lib/casting/agents-data";
import { getPartageToken, getPartageTitre } from "@/lib/partage/actions";
import { getSiteOrigin, getCastingDocsVisibility } from "@/lib/partage/data";
import { CastingDocsVisibilityToggle } from "@/components/casting/casting-docs-visibility-toggle";
import { CastingReelOptions } from "@/components/casting/casting-reel-options";
import { getReelOptions } from "@/lib/partage/data";
import { lireParLots } from "@/lib/supabase/par-lots";
import { indisposDuRole, phraseIndispo } from "@/lib/casting/casting-plus-regles";
import { getRetourReel } from "@/lib/casting/reel-data";
import { getOriginesEntrees } from "@/lib/casting/origine-data";
import { getHomonymesEntrees } from "@/lib/casting/homonymes";
import {
  getCastingRoles,
  getCastingOnglets,
  getCastingEntries,
  getCastingVideoUrlPairsByEntries,
  getCastingEntryPhotos,
} from "@/lib/casting/data";
import { getPresentielJourneesWithCreneaux, getPresentielAssignmentsByRole } from "@/lib/casting-presentiel/journees";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { photoCarteCasting, photosPourVignette } from "@/lib/casting/vignette";
import { MenuDeroulant } from "@/components/ui/menu-deroulant";
import { CastingRoleSection } from "@/components/casting/casting-role-section";
import { CastingRolesListe, type EtatRole } from "@/components/casting/casting-roles-liste";
import { getCurrentProjetId, setCurrentProjet } from "@/lib/projet-context";
import { selftapesARegarder } from "@/lib/casting/selftapes-vues";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { hasSectionAccess } from "@/lib/auth/sections";
import { galeriePartenaire } from "@/lib/candidatures/galerie-partenaire";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { CASTING_MODE_LABELS, CASTING_STATUTS, CATEGORIE_CACHET_LABELS, type CategorieCachet } from "@/lib/casting/types";
import Link from "@/components/ui/lien";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { CastingOngletsNav } from "@/components/casting/casting-onglets-nav";
import { jourCourt } from "@/lib/casting-presentiel/jour-court";
import { ListeJourneesPresentiel } from "@/components/casting/panneau-presentiel";
import { VoletAdresse } from "@/components/casting/volet-adresse";
import { JourneePresentielContenu } from "@/components/casting-presentiel/journee-contenu";
import { cn } from "@/lib/cn";
import { derniersEchanges } from "@/lib/messages/derniers-echanges";
import { lireMailsRevenus, mailRevenuDe } from "@/lib/email/mails-revenus";
import { echeanceDuRole } from "@/lib/casting/echeance-regles";
import { attendSelftape } from "@/lib/casting/vue-globale";
import type { SuiviCarte } from "@/components/messages/dernier-echange";

export const dynamic = "force-dynamic";

export default async function CastingPage({
  searchParams,
}: {
  searchParams: Promise<{ switch?: string; mode?: string; statut?: string; cat?: string; presentiel?: string; journee?: string; profil?: string; role?: string }>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();
  const currentProjetId = await getCurrentProjetId();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  async function accessibleProjets() {
    let q = supabase.from("projets").select("id, nom, confidentiel").eq("archive", false).order("nom");
    if (accessibleIds !== null) q = q.in("id", idsOrNone(accessibleIds));
    const { data } = await q;
    return data ?? [];
  }

  if (!currentProjetId || params.switch) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting" sectionLabel="Casting" />;
  }
  if (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(currentProjetId)) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting" sectionLabel="Casting" />;
  }

  // Onglet ouvert : une catégorie à la fois (rôles, silhouettes, doublures).
  const CATEGORIES = Object.keys(CATEGORIE_CACHET_LABELS) as CategorieCachet[];

  // La liste des profils pour « + Ajouter un profil depuis la base » n'est plus chargée ici : seulement à l'ouverture
  // de la recherche (src/lib/figurants/choix-actions.ts).

  // Vitesse (12/12/2026) : le projet est lu dans la même vague que tout le reste, plus avant.
  const [
    { data: projet },
    roles,
    onglets,
    nbPropositions,
    entries,
    origin,
    { data: templates },
    signature,
    presentielJournees,
    presentielAssignments,
    retourReel,
  ] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel").eq("id", currentProjetId).single(),
    getCastingRoles(currentProjetId),
    getCastingOnglets(currentProjetId),
    compterPropositionsEnAttente(currentProjetId),
    getCastingEntries(currentProjetId),
    getSiteOrigin(),
    getModelesEquipe().then((data) => ({ data })),
    getProjetSignatureOrOwnerName(supabase, currentProjetId),
    getPresentielJourneesWithCreneaux(currentProjetId),
    getPresentielAssignmentsByRole(currentProjetId),
    getRetourReel(currentProjetId),
  ]);
  if (!projet) {
    return <ProjetPicker projets={await accessibleProjets()} redirectTo="/casting" sectionLabel="Casting" />;
  }

  const roleIdsParCategorie = new Map<CategorieCachet, Set<string>>(CATEGORIES.map((c) => [c, new Set<string>()]));
  for (const role of roles) roleIdsParCategorie.get(role.categorie_cachet)?.add(role.id);
  // ?profil=<id> (notification d'envoi, « aller à la fiche ») : on ouvre la catégorie du rôle où se trouve la personne.
  // &role=<id> précise le rôle quand la personne est dans plusieurs (avis du réal) ; sinon le premier trouvé.
  const entreeCiblee = params.profil
    ? (entries.find((e) => e.figurant_id === params.profil && e.role_id === params.role) ?? entries.find((e) => e.figurant_id === params.profil))
    : undefined;
  const categorieCiblee = entreeCiblee ? CATEGORIES.find((c) => roleIdsParCategorie.get(c)!.has(entreeCiblee.role_id)) : undefined;
  const categorie: CategorieCachet =
    categorieCiblee ??
    CATEGORIES.find((c) => c === params.cat) ??
    CATEGORIES.find((c) => roleIdsParCategorie.get(c)!.size > 0) ??
    "role";
  const rolesCategorie = roles.filter((role) => role.categorie_cachet === categorie);
  const comptes = Object.fromEntries(
    CATEGORIES.map((c) => [
      c,
      { roles: roleIdsParCategorie.get(c)!.size, profils: entries.filter((e) => roleIdsParCategorie.get(c)!.has(e.role_id)).length },
    ])
  ) as Record<CategorieCachet, { roles: number; profils: number }>;

  // Filtre appliqué avant même de récupérer photos/vidéos des entrées
  // écartées — pas la peine de les signer si elles ne s'affichent pas.
  let filteredEntries = entries.filter((e) => roleIdsParCategorie.get(categorie)!.has(e.role_id));
  if (params.mode === "selftape" || params.mode === "presentiel") {
    filteredEntries = filteredEntries.filter((e) => e.mode === params.mode);
  }
  if (params.statut) filteredEntries = filteredEntries.filter((e) => e.statut === params.statut);
  // Volet « 📅 Présentiel » ouvert sur le côté (09/12/2026) : ?presentiel=1 (les journées) ou ?journee=AAAA-MM-JJ.
  const journeeOuverte = presentielJournees.some((j) => j.date === params.journee) ? params.journee! : null;
  const voletPresentiel = Boolean(journeeOuverte || params.presentiel);
  // Adresse du Casting tel qu'il est affiché, avec le volet ouvert sur autre chose (ou fermé).
  const adresseCasting = (volet: { presentiel?: boolean; journee?: string }) => {
    const sp = new URLSearchParams();
    for (const cle of ["cat", "mode", "statut"] as const) if (params[cle]) sp.set(cle, params[cle]!);
    if (volet.journee) sp.set("journee", volet.journee);
    else if (volet.presentiel) sp.set("presentiel", "1");
    const q = sp.toString();
    return q ? `/casting?${q}` : "/casting";
  };
  const entriesFiltered = params.mode || params.statut;
  const totalCategorie = comptes[categorie].profils;

  // + les partenaires des couples, pour « 📷 Ses photos » sur la carte.
  const figurantIds = [
    ...new Set([...filteredEntries.map((e) => e.figurant_id), ...filteredEntries.flatMap((e) => (e.partenaire_id ? [e.partenaire_id] : []))]),
  ];
  const entryIds = filteredEntries.map((e) => e.id);
  // Vitesse (12/12/2026) : tout ce qui ne dépend que des rôles et des profils déjà lus part ensemble — photos, vidéos,
  // liens de partage, équipes des comédien·nes, bac des vidéos. Avant : quatre lectures l'une après l'autre.
  // Comédien·nes privé·es à une autre équipe (projet partagé entre équipes) : visibles sur le rôle, mais on ne peut pas
  // leur écrire — même règle que le serveur (requireStaffMessageAccess, recordFigurantMessage). La fenêtre d'envoi le
  // dit tout de suite au lieu d'échouer sur « Profil introuvable ».
  const idsComediens = isOwner(profile) ? [] : [...new Set(entries.filter((e) => e.figurants?.est_comedien).map((e) => e.figurant_id))];
  // Vidéos à ranger par journée (bac des vidéos), seulement quand le volet des journées est ouvert.
  const lireBac = voletPresentiel && !journeeOuverte && presentielJournees.length > 0;
  // Dates de tournage des rôles affichés : la fenêtre dans laquelle chercher les indisponibilités déclarées.
  const joursRoles = roles.flatMap((r) => (r.date_tournage ? [r.date_tournage, r.date_tournage_fin ?? r.date_tournage] : []));
  const premierJour = joursRoles.length > 0 ? joursRoles.reduce((a, b) => (a < b ? a : b)) : null;
  const dernierJour = joursRoles.length > 0 ? joursRoles.reduce((a, b) => (a > b ? a : b)) : null;
  const [
    photosByFigurant,
    videoPairsByEntry,
    entryPhotosByEntry,
    origineByEntry,
    homonymesByEntry,
    [liensCategorie, lienTout],
    { data: fichesComediens },
    { data: bac },
    { data: indisposLues },
    echanges,
    mailsRevenus,
    aRegarder,
  ] = await Promise.all([
    getPhotosByFigurantId(figurantIds),
    getCastingVideoUrlPairsByEntries(
      filteredEntries.map((e) => ({ id: e.id, video_storage_paths: e.video_storage_paths, video_labels: e.video_labels }))
    ),
    getCastingEntryPhotos(entryIds),
    getOriginesEntrees(entryIds),
    // Fiches de rôle sans compte qui portent le nom d'un profil de la base (proposition d'agent, par exemple).
    getHomonymesEntrees(filteredEntries, !!profile && (profile.isOwner || profile.role === "chef")),
    // Un lien pour la catégorie ouverte, un autre pour tout le casting.
    Promise.all(
      [categorie, null].map(async (cat) => {
        const [token, titre, docs, options] = await Promise.all([
          getPartageToken(currentProjetId, "casting", cat),
          getPartageTitre(currentProjetId, "casting", cat),
          getCastingDocsVisibility(currentProjetId, cat),
          getReelOptions({ projetId: currentProjetId, categorie: cat }),
        ]);
        return { cat, token, titre, docs, options };
      })
    ),
    idsComediens.length > 0
      ? supabase.from("figurants").select("id, comedien_pool_id").in("id", idsComediens)
      : Promise.resolve({ data: [] as { id: string; comedien_pool_id: string | null }[] }),
    lireBac
      ? supabase.from("casting_presentiel_videos_bac").select("journee_id").eq("projet_id", currentProjetId).limit(5000)
      : Promise.resolve({ data: [] as { journee_id: string }[] }),
    // Indisponibilités déclarées pendant les dates de tournage des rôles affichés (30/12/2026).
    premierJour && dernierJour
      ? lireParLots<{ figurant_id: string; date: string }>([...new Set(filteredEntries.map((e) => e.figurant_id))], (lot, from, to) =>
          supabase
            .from("figurant_indisponibilites")
            .select("figurant_id, date")
            .in("figurant_id", lot)
            .gte("date", premierJour)
            .lte("date", dernierJour)
            .order("figurant_id")
            .order("date")
            .range(from, to)
        )
      : Promise.resolve({ data: [] as { figurant_id: string; date: string }[] }),
    // Sur chaque carte : « Éléa lui a écrit il y a 2 jours » et « ⚠️ Mail revenu » (30/12/2026).
    derniersEchanges(currentProjetId, figurantIds),
    lireMailsRevenus(filteredEntries.flatMap((e) => [e.figurants?.email, e.figurants?.agent_email])),
    selftapesARegarder(profile?.id ?? null, filteredEntries),
  ]);
  // Par fiche : « Indisponible le 14/01 » quand une indisponibilité tombe dans les dates de tournage de son rôle.
  const indisposParPersonne = new Map<string, string[]>();
  for (const i of indisposLues ?? []) indisposParPersonne.set(i.figurant_id, [...(indisposParPersonne.get(i.figurant_id) ?? []), i.date]);
  const roleParId = new Map(roles.map((r) => [r.id, r]));
  const indisposByEntry: Record<string, string> = {};
  for (const e of filteredEntries) {
    const role = roleParId.get(e.role_id);
    const jours = role ? indisposDuRole(indisposParPersonne.get(e.figurant_id) ?? [], role.date_tournage, role.date_tournage_fin) : [];
    if (jours.length > 0) indisposByEntry[e.id] = phraseIndispo(jours);
  }
  const suiviByEntry: Record<string, SuiviCarte> = {};
  const maintenant = new Date().toISOString();
  for (const e of filteredEntries) {
    suiviByEntry[e.id] = { echange: echanges.get(e.figurant_id) ?? null, mailRevenu: mailRevenuDe(mailsRevenus, e.figurants), maintenant };
  }
  if (idsComediens.length > 0) {
    const pool = comedienPoolIdFor(profile);
    const autres = new Set((fichesComediens ?? []).filter((f) => f.comedien_pool_id !== pool).map((f) => f.id));
    for (const e of entries) if (autres.has(e.figurant_id)) e.hors_equipe = true;
  }
  const videosARanger: Record<string, number> = {};
  for (const v of bac ?? []) videosARanger[v.journee_id as string] = (videosARanger[v.journee_id as string] ?? 0) + 1;
  const vignetteByEntry = new Map(
    filteredEntries.map((e) => [e.id, photoCarteCasting(e, photosByFigurant.get(e.figurant_id), currentProjetId)])
  );
  const photosVignetteByEntry = new Map(
    filteredEntries.map((e) => [e.id, photosPourVignette(e, photosByFigurant.get(e.figurant_id), currentProjetId)])
  );
  const videoUrlsByEntry = new Map(filteredEntries.map((e) => [e.id, videoPairsByEntry.get(e.id) ?? []]));
  const photosPartenaireByEntry = new Map(
    filteredEntries
      .filter((e) => e.partenaire_id)
      .map((e) => [e.id, galeriePartenaire(photosByFigurant.get(e.partenaire_id!), currentProjetId)])
  );

  const entriesByRole = new Map<string, typeof filteredEntries>();
  for (const e of filteredEntries) {
    const list = entriesByRole.get(e.role_id) ?? [];
    list.push(e);
    entriesByRole.set(e.role_id, list);
  }

  return (
    <div className="flex flex-col gap-6">
      <TitreOnglet titre={titrePage("Casting", projet?.nom)} />
      <BandeauProjet
        surtitre={
          <>
            🎬 Casting
            <AnchorButton variant="secondary" taille="petit" className="normal-case tracking-normal" href="/casting?switch=1">
              Changer de projet
            </AnchorButton>
          </>
        }
        nom={projet.nom}
        infos={
          <span>
            {rolesCategorie.length} casting{rolesCategorie.length > 1 ? "s" : ""} · {filteredEntries.length} profil
            {filteredEntries.length > 1 ? "s" : ""}
            {entriesFiltered ? ` sur ${totalCategorie}` : ""}
          </span>
        }
        actions={
          <>
        {/* Le panneau « Partager au réal » s'ancre sur toute la rangée de boutons (relative ici) et non sur son bouton :
            ancré à droite du bouton, qui n'est pas le dernier de la rangée, il sortait de l'écran par la gauche. */}
        <div className="relative flex flex-wrap items-start justify-start gap-2 sm:justify-end">
          <BoutonActivite projetId={currentProjetId} section="casting" />
          <ButtonLink href="/casting/vue-globale" variant="secondary">
            📊 Vue globale
          </ButtonLink>
          <ButtonLink href={adresseCasting({ presentiel: true })} scroll={false} variant="secondary">
            📅 Présentiel{presentielJournees.length > 0 ? ` · ${presentielJournees.length} jour${presentielJournees.length > 1 ? "s" : ""}` : ""}
          </ButtonLink>
          <MenuDeroulant>
            <summary className="inline-flex cursor-pointer list-none items-center justify-center gap-2 rounded-full border-2 border-text bg-ink px-5 py-2.5 text-sm font-semibold text-coral shadow-sm hover:bg-coral/10 [&::-webkit-details-marker]:hidden">Partager au réal</summary>
            <div className="absolute right-0 top-full z-40 mt-2 flex w-[min(44rem,100%)] flex-col gap-4 rounded-[10px] border border-border-strong bg-bande p-4 shadow-lg">
              <div className="flex flex-wrap items-center gap-2">
                <ButtonLink href={`/casting/apercu?cat=${categorie}`} variant="secondary">
                  👁️ Aperçu du lien : {CATEGORIE_CACHET_LABELS[categorie]}s
                </ButtonLink>
                <ButtonLink href="/casting/apercu" variant="secondary">
                  👁️ Aperçu : tout le casting
                </ButtonLink>
                <span className="text-xs text-text-muted">Ce que voit le·la réal, et retirer une photo ou une vidéo du lien.</span>
              </div>
              {roles.length > 0 && [liensCategorie, lienTout].map((lien) => (
                <PartageCard
                  key={lien.cat ?? "tout"}
                  projetId={currentProjetId}
                  type="casting"
                  categorie={lien.cat}
                  label={
                    lien.cat
                      ? `Partage réal — ${CATEGORIE_CACHET_LABELS[lien.cat]}s « ${projet.nom} »`
                      : `Partage réal — Tout le casting « ${projet.nom} »`
                  }
                  description={
                    lien.cat
                      ? `Lien séparé : uniquement les ${CATEGORIE_CACHET_LABELS[lien.cat].toLowerCase()}s, classées par rôle.`
                      : "Un seul lien pour les rôles, les silhouettes et les doublures, rangés par catégorie."
                  }
                  token={lien.token}
                  publicBaseUrl={`${origin}/partage/casting`}
                  titre={lien.titre}
                  titrePlaceholder={lien.cat ? `${CATEGORIE_CACHET_LABELS[lien.cat]}s — ${projet.nom}` : `Casting — ${projet.nom}`}
                >
                  <CastingDocsVisibilityToggle
                    projetId={currentProjetId}
                    categorie={lien.cat}
                    listeArtistique={lien.docs.listeArtistique}
                    fichesRoles={lien.docs.fichesRoles}
                    distribution={lien.docs.distribution}
                    fichesRolesMasquerContact={lien.docs.fichesRolesMasquerContact}
                  />
                  <CastingReelOptions projetId={currentProjetId} categorie={lien.cat} options={lien.options} />
                </PartageCard>
              ))}
            </div>
          </MenuDeroulant>
          <MenuDeroulant className="relative">
            <summary className="inline-flex cursor-pointer list-none items-center justify-center gap-2 rounded-full border-2 border-text bg-ink px-5 py-2.5 text-sm font-semibold text-coral shadow-sm hover:bg-coral/10 [&::-webkit-details-marker]:hidden">Documents ▾</summary>
            <div className="absolute right-0 top-12 z-20 flex min-w-52 flex-col gap-1 rounded-[10px] border border-border-strong bg-bande p-2 shadow-lg">
              <Link href="/casting/trombis" className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-white/45">
                🖼️ Trombis
              </Link>
              <Link href="/casting/liste-artistique" className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-white/45">
                📋 Liste artistique
              </Link>
              <Link href="/casting/fiches-roles" className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-white/45">
                🪪 Fiches rôles validés
              </Link>
              <Link href="/casting/distribution" className="rounded-md px-3 py-2 text-sm font-semibold hover:bg-white/45">
                🎬 Distribution
              </Link>
            </div>
          </MenuDeroulant>
          <ButtonLink href="/casting/agents" variant="secondary">
            🤝 Agents{nbPropositions > 0 ? ` · ${nbPropositions} à traiter` : ""}
          </ButtonLink>
          <ButtonLink
            href="/figurants?profil=comediens&vue=liste"
            variant="secondary"
            title="Ta base privée : comédien·nes et personnes venues par un lien de casting sans compte"
          >
            📇 Base casting
          </ButtonLink>
          {hasSectionAccess(profile, "/candidatures") && (
            <ButtonLink href={`/candidatures?projet_id=${currentProjetId}`} variant="secondary">
              📥 Candidatures
            </ButtonLink>
          )}
          <form action={setCurrentProjet.bind(null, currentProjetId, "/bookings")}>
            <Button type="submit" variant="secondary">
              📋 Bookings
            </Button>
          </form>
          {/* Corbeille de 30 jours : un rôle supprimé se restaure d'ici, avec ses profils, ses avis et ses vidéos. */}
          <BoutonCorbeille projetId={currentProjetId} contenu="Rôles, journées et personnes retirées de ce projet" />
        </div>
          </>
        }
      />

      <CastingOngletsNav
        actif={categorie}
        comptes={comptes}
        nbJourneesPresentiel={presentielJournees.length}
        lienJournees={false}
      />

      <details className="group" open={Boolean(params.mode || params.statut)}>
        <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-sm font-semibold hover:border-coral [&::-webkit-details-marker]:hidden">
          Filtres des profils{params.mode || params.statut ? " · actifs" : ""}
        </summary>
        <div className="mt-3 flex flex-col gap-3">
      {[
        {
          cle: "mode" as const,
          titre: "Mode",
          options: [
            { value: "selftape", label: CASTING_MODE_LABELS.selftape },
            { value: "presentiel", label: CASTING_MODE_LABELS.presentiel },
          ],
        },
        { cle: "statut" as const, titre: "Statut", options: CASTING_STATUTS.map((s) => ({ value: s.value as string, label: s.label })) },
      ].map((groupe) => {
        const actuel = params[groupe.cle] ?? "";
        const lien = (valeur: string) => {
          const sp = new URLSearchParams({ cat: categorie });
          const autre = groupe.cle === "mode" ? "statut" : "mode";
          if (params[autre]) sp.set(autre, params[autre]!);
          if (valeur) sp.set(groupe.cle, valeur);
          return `/casting?${sp.toString()}`;
        };
        return (
          <div key={groupe.cle} className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">{groupe.titre} :</span>
            {[{ value: "", label: "Tous" }, ...groupe.options].map((o) => (
              <Link
                key={o.value || "tous"}
                href={lien(o.value)}
                aria-pressed={actuel === o.value}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold",
                  actuel === o.value ? "border-coral bg-coral text-ink" : "border-border-strong text-text hover:border-coral"
                )}
              >
                {o.label}
              </Link>
            ))}
          </div>
        );
      })}
      {entriesFiltered && (
        <ButtonLink variant="ghost" taille="petit" className="self-start" href={`/casting?cat=${categorie}`}>
          Réinitialiser les filtres
        </ButtonLink>
      )}

        </div>
      </details>

      <CastingRolesListe
        projetId={currentProjetId}
        categorie={categorie}
        profilCible={entreeCiblee ? { roleId: entreeCiblee.role_id, figurantId: entreeCiblee.figurant_id } : null}
        onglets={onglets.map((o) => ({ id: o.id, nom: o.nom }))}
        items={rolesCategorie.map((role, i) => {
          const profils = entries.filter((e) => e.role_id === role.id);
          const etat: EtatRole =
            profils.length === 0
              ? "sans_profil"
              : profils.some((e) => e.statut === "envoyé")
                ? "a_traiter"
                : profils.some((e) => e.statut === "valide" || e.statut === "confirmé")
                  ? "valide"
                  : "en_attente";
          return {
            id: role.id,
            nom: role.nom,
            nbProfils: profils.length,
            etat,
            ongletId: role.onglet_id,
            position: i + 1,
            mode: role.mode,
            visible: role.visible_partage,
            ouvertAgents: role.ouvert_agents,
            pdfFilename: role.pdf_filename,
            nomsProfils: profils.flatMap((e) => (e.figurants ? [nomComplet(e.figurants)] : [])),
            profils: profils.flatMap((e) => (e.figurants ? [{ figurantId: e.figurant_id, nom: nomComplet(e.figurants) }] : [])),
            // Les 5 premiers portraits de la carte repliée (même photo que la carte du profil, déjà signée pour la page).
            visages: profils.slice(0, 5).map((e) => ({
              figurantId: e.figurant_id,
              nom: e.figurants ? nomComplet(e.figurants) : "",
              initiales: `${(e.figurants?.prenom ?? "?")[0] ?? ""}${(e.figurants?.nom ?? "")[0] ?? ""}`.toUpperCase(),
              photo: vignetteByEntry.get(e.id) ?? null,
            })),
            // Où en sont les profils du rôle, en chiffres, pour la carte repliée.
            compte: {
              aTraiter: profils.filter((e) => e.statut === "envoyé").length,
              valides: profils.filter((e) => e.statut === "valide" || e.statut === "confirmé").length,
            },
            echeance: echeanceDuRole(
              role.date_limite_envoi,
              profils.map((e) => ({ recue: !!e.submitted_at, attendue: attendSelftape(e), datePerso: e.date_limite_perso })),
              maintenant.slice(0, 10)
            ),
            aRegarder: (entriesByRole.get(role.id) ?? []).flatMap((e) => (e.submitted_at && aRegarder.includes(e.id) ? [{ entryId: e.id, envoiDu: e.submitted_at }] : [])),
            avisReel: compterAvisProfils(profils.map((e) => retourReel.avisParEntry[e.id] ?? [])),
            // Clé obligatoire : la carte part du serveur comme un morceau à part et s'affiche au milieu d'autres
            // éléments ; sans elle, React signale une « key » manquante dans la liste des rôles.
            carte: (
              <CastingRoleSection
                key={role.id}
                projetId={currentProjetId}
                projetNom={projet.nom}
                origin={origin}
                signature={signature}
                role={role}
                entries={entriesByRole.get(role.id) ?? []}
                vignetteByEntry={vignetteByEntry}
                photosVignetteByEntry={photosVignetteByEntry}
                photosPartenaireByEntry={photosPartenaireByEntry}
                videoUrlsByEntry={videoUrlsByEntry}
                entryPhotosByEntry={entryPhotosByEntry}
                templates={templates ?? []}
                presentielJournees={presentielJournees}
                presentielAssignments={presentielAssignments.get(role.id) ?? new Map()}
                avisReelByEntry={retourReel.avisParEntry}
                commentairesReelByEntry={retourReel.commentairesParEntry}
                origineByEntry={origineByEntry}
                homonymesByEntry={homonymesByEntry}
                indisposByEntry={indisposByEntry}
                suiviByEntry={suiviByEntry}
                aRegarder={aRegarder}
                position={i + 1}
                defaultOpen
              />
            ),
          };
        })}
      />

      {rolesCategorie.length === 0 && (
        <Card>
          <p className="liste-vide text-sm text-text-muted">
            Aucun casting dans « {CATEGORIE_CACHET_LABELS[categorie]}s » pour l&apos;instant — crée-en un ci-dessus, ou
            envoie une sélection depuis Base Profils, Bookings ou Candidatures (bouton « Envoyer au casting »).
          </p>
        </Card>
      )}

      {voletPresentiel && (
        <VoletAdresse
          titre={journeeOuverte ? `📅 ${jourCourt(journeeOuverte)} · casting présentiel` : "📅 Casting présentiel"}
          sousTitre={projet.nom}
          fermerHref={adresseCasting({})}
          large={Boolean(journeeOuverte)}
        >
          {journeeOuverte ? (
            <div className="flex flex-col gap-4">
              <div>
                <ButtonLink href={adresseCasting({ presentiel: true })} scroll={false} variant="secondary" taille="petit">
                  ← Toutes les journées
                </ButtonLink>
              </div>
              <JourneePresentielContenu projetId={currentProjetId} date={journeeOuverte} lienJour={(d) => adresseCasting({ journee: d })} />
            </div>
          ) : (
            <ListeJourneesPresentiel
              projetId={currentProjetId}
              journees={presentielJournees}
              lienJournee={(d) => adresseCasting({ journee: d })}
              videosARanger={videosARanger}
            />
          )}
        </VoletAdresse>
      )}
    </div>
  );
}
