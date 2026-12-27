import type { Metadata } from "next";
import { apercuProjet } from "@/lib/apercu-lien";
import { nomComplet } from "@/lib/noms";
import { PresencePartage } from "@/components/partage/presence-partage";
import { resolvePartageToken, getPartageTitreByToken, getCastingDocsVisibilityByToken, getCategorieLienCasting, getReelOptions } from "@/lib/partage/data";
import {
  getCastingRoles,
  getCastingOnglets,
  ongletDemande,
  SANS_ONGLET,
  getCastingEntries,
  getCastingVideoUrlPairsByEntries,
  getCastingEntryPhotos,
} from "@/lib/casting/data";
import { getPhotosByFigurantId, pickPortrait } from "@/lib/documents/data";
import { Badge } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";
import { CastingRealEntryCard, type CastingRealEntryItem } from "@/components/casting/casting-real-entry-card";
import { ReelProvider } from "@/components/casting/reel-context";
import { LangToggle } from "@/components/partage/lang-toggle";
import { t, parseLang } from "@/lib/i18n/partage";
import { computeAge } from "@/lib/documents/fields";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATEGORIE_CACHET_LABELS, type CategorieCachet } from "@/lib/casting/types";
import { partieAffichee, partiesVisibles } from "@/lib/casting/parties-lien";
import { formatDateLong, formatDateShort } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";
import { clePhotoReel, cleVideoReel, mensurationsDe, photosDuProfil, vignetteReel } from "@/lib/casting/reel-affichage";
import { ordonnerPhotos } from "@/lib/casting/ordre-photos";
import { getAvisDuLien } from "@/lib/casting/reel-data";
import { trierParAvis, type Avis } from "@/lib/casting/avis";

// Salle de visionnage : thème « Tamisé » propre à cette page (14/12/2026, choix de Loïc sur le prototype : le
// nouveau design du site, « un poil moins clair »). Les couleurs du site sont des variables, redéfinies ici seulement
// (la fenêtre de profil, rendue dans le body, en profite aussi) : les mêmes teintes, un cran plus soutenues, et le
// fond à taches du site en lavande. Le texte reste foncé sur des cadres clairs ; les vidéos et les photos s'ouvrent
// toujours sur fond noir dans la fenêtre de profil.
const THEME_VISIONNAGE = `
:root {
  --color-ink: #f4effb;
  --color-ink-raised: #e2d7f4;
  --color-ink-raised-2: #d0c0eb;
  --color-border: #b6a0db;
  --color-border-strong: #7b63b0;
  --color-text: #180f26;
  --color-text-muted: #463a61;
  --color-coral: #435840;
  --color-coral-hover: #35462f;
  --color-turquoise: #14592e;
  --color-yellow: #8a3b0c;
  --color-danger: #c81e1e;
  --color-danger-hover: #a51616;
}
html body {
  background:
    radial-gradient(ellipse 34vw 30vh at 0% 100%, #c6b3e8 99.5%, #0000 100%) fixed,
    radial-gradient(ellipse 22vw 34vh at 9% 96%, #c6b3e8 99.5%, #0000 100%) fixed,
    radial-gradient(ellipse 26vw 46vh at 100% 30%, #bccbb3 99.5%, #0000 100%) fixed,
    radial-gradient(ellipse 18vw 28vh at 96% 58%, #bccbb3 99.5%, #0000 100%) fixed,
    radial-gradient(ellipse 30vw 16vh at 62% 0%, #cfbfec 99.5%, #0000 100%) fixed,
    #d9cdef;
}
@media (hover: hover) and (pointer: fine) {
  html body { background: #d9cdef; }
  html body::before {
    background:
      radial-gradient(ellipse 34vw 30vh at 0% 100%, #c6b3e8 99.5%, #0000 100%),
      radial-gradient(ellipse 22vw 34vh at 9% 96%, #c6b3e8 99.5%, #0000 100%),
      radial-gradient(ellipse 26vw 46vh at 100% 30%, #bccbb3 99.5%, #0000 100%),
      radial-gradient(ellipse 18vw 28vh at 96% 58%, #bccbb3 99.5%, #0000 100%),
      radial-gradient(ellipse 30vw 16vh at 62% 0%, #cfbfec 99.5%, #0000 100%);
  }
}
@media print { html body { background: white; } }
`;


export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const projet = await resolvePartageToken(token, "casting");
  return apercuProjet(projet?.id, { quoi: "Casting", description: "Les profils proposés pour le casting.", robots: { index: false, follow: false } });
}

export default async function PartageCastingPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string; onglet?: string; partie?: string }>;
}) {
  const { token } = await params;
  const requete = await searchParams;
  const lang = parseLang(requete.lang);
  const projet = await resolvePartageToken(token, "casting");

  if (!projet) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t(lang, "lien_introuvable")}</h1>
        <p className="text-text-muted">{t(lang, "lien_invalide")}</p>
      </div>
    );
  }

  // Lien limité à une catégorie (rôles, silhouettes ou doublures), ou null
  // pour tout le casting : dans ce cas les profils sont rangés par catégorie.
  const categorieLien = await getCategorieLienCasting(token);
  const [roles, onglets, entries, titre, docsVisibility, documentTemplate, options] = await Promise.all([
    getCastingRoles(projet.id, categorieLien),
    getCastingOnglets(projet.id),
    getCastingEntries(projet.id),
    getPartageTitreByToken(token, "casting"),
    getCastingDocsVisibilityByToken(token),
    getDocumentTemplate(createAdminClient(), projet.id),
    getReelOptions({ token }),
  ]);
  // Le staff décide seul de la visibilité — dès qu'un profil ou un rôle est
  // coché visible, il apparaît, même sans vidéo envoyée ou sans aucun
  // profil dedans pour l'instant (pas de condition automatique en plus du
  // choix du staff).
  const CATEGORIES: CategorieCachet[] = ["role", "silhouette", "doublure"];
  // Rangés par catégorie (rôles, puis silhouettes, puis doublures), dans
  // l'ordre voulu par l'équipe à l'intérieur de chacune.
  const tousRolesVisibles = CATEGORIES.flatMap((c) => roles.filter((r) => r.visible_partage && r.categorie_cachet === c));
  // Lien « tout le casting » : boutons Rôles / Silhouettes / Doublures, une partie à la fois (22/12/2026). Une partie
  // n'apparaît qu'avec au moins un rôle visible ; par défaut la première (les rôles s'il y en a).
  const parties = categorieLien === null ? partiesVisibles(tousRolesVisibles) : [];
  const partieChoisie = partieAffichee(requete.partie, parties);
  const rolesDeLaPartie = partieChoisie ? tousRolesVisibles.filter((r) => r.categorie_cachet === partieChoisie) : tousRolesVisibles;

  // Onglets de l'équipe (épisodes, sessions…) : s'il y en a, le lien les propose en haut pour ne voir qu'un épisode
  // à la fois — validés et profils à valider de cet épisode seulement. Sans onglet créé, la page reste inchangée.
  const idsOnglets = new Set(onglets.map((o) => o.id));
  const ongletDuRole = (r: (typeof roles)[number]) => (r.onglet_id && idsOnglets.has(r.onglet_id) ? r.onglet_id : null);
  const ongletsUtiles = onglets.filter((o) => rolesDeLaPartie.some((r) => ongletDuRole(r) === o.id));
  const aDesRolesSansOnglet = rolesDeLaPartie.some((r) => !ongletDuRole(r));
  const avecOnglets = ongletsUtiles.length > 0;
  const demande = ongletDemande(requete.onglet);
  const ongletChoisi =
    avecOnglets && demande && (demande === SANS_ONGLET ? aDesRolesSansOnglet : ongletsUtiles.some((o) => o.id === demande)) ? demande : null;
  const rolesAvecProfils = rolesDeLaPartie.filter(
    (r) => !ongletChoisi || (ongletChoisi === SANS_ONGLET ? !ongletDuRole(r) : ongletDuRole(r) === ongletChoisi)
  );
  const idsRolesAffiches = new Set(rolesAvecProfils.map((r) => r.id));
  // Seuls les profils de l'épisode affiché sont chargés (photos, vidéos) : la page reste légère même avec beaucoup de monde.
  const visibleEntries = entries.filter((e) => e.visible_partage && idsRolesAffiches.has(e.role_id));
  const entriesByRole = new Map<string, typeof visibleEntries>();
  for (const e of visibleEntries) {
    const list = entriesByRole.get(e.role_id) ?? [];
    list.push(e);
    entriesByRole.set(e.role_id, list);
  }
  const nbProfilsVisibles = (ids: Set<string>) => entries.filter((e) => e.visible_partage && ids.has(e.role_id)).length;
  const lienOnglet = (id: string | null, partie: CategorieCachet | null = partieChoisie) => {
    const p = new URLSearchParams();
    if (partie && parties.length > 1) p.set("partie", partie);
    if (id) p.set("onglet", id);
    if (lang === "en") p.set("lang", "en");
    const s = p.toString();
    return `/partage/casting/${token}${s ? `?${s}` : ""}`;
  };
  const nomOngletChoisi =
    ongletChoisi === SANS_ONGLET ? t(lang, "onglet_aucun") : (ongletsUtiles.find((o) => o.id === ongletChoisi)?.nom ?? null);
  // Les documents (liste artistique, distribution, fiches rôles) suivent l'onglet affiché.
  const suiteOnglet = ongletChoisi ? `?onglet=${ongletChoisi}` : "";

  const entryIds = visibleEntries.map((e) => e.id);
  // + les partenaires des couples : le·la réal voit aussi ses photos (« 📷 Photos de … »).
  const figurantIds = [
    ...new Set([...visibleEntries.map((e) => e.figurant_id), ...visibleEntries.flatMap((e) => (e.partenaire_id ? [e.partenaire_id] : []))]),
  ];
  const [photosByFigurant, videoPairsByEntry, entryPhotosByEntry] = await Promise.all([
    getPhotosByFigurantId(figurantIds),
    getCastingVideoUrlPairsByEntries(
      visibleEntries.map((e) => ({ id: e.id, video_storage_paths: e.video_storage_paths, video_labels: e.video_labels }))
    ),
    getCastingEntryPhotos(entryIds),
  ]);
  // Photos et vidéos que l'équipe a retirées du lien (jamais supprimées).
  const masquesDe = new Map(visibleEntries.map((e) => [e.id, new Set(e.medias_masques ?? [])]));
  const videoUrlsByEntry = new Map(
    visibleEntries.map((e) => [
      e.id,
      (videoPairsByEntry.get(e.id) ?? []).filter((p) => !masquesDe.get(e.id)!.has(cleVideoReel(p.path))).map((p) => ({ url: p.url, label: p.label })),
    ])
  );

  const dateDuRole = (role: (typeof rolesAvecProfils)[number]) =>
    role.date_tournage
      ? role.date_tournage_fin && role.date_tournage_fin !== role.date_tournage
        ? t(lang, "tournage_du_au", { debut: formatDateShort(role.date_tournage), fin: formatDateShort(role.date_tournage_fin) })
        : formatDateLong(role.date_tournage, lang === "en" ? "en-US" : "fr-FR")
      : null;

  // Photos envoyées (ou reprises) pour le rôle, puis celles du profil — sans montrer deux fois le même fichier.
  const photosDeLEntree = (entry: (typeof visibleEntries)[number], l: "fr" | "en") => {
    const pourLeRole = entryPhotosByEntry.get(entry.id) ?? [];
    const dejaVues = new Set(pourLeRole.map((p) => p.url));
    return ordonnerPhotos(
      [...pourLeRole, ...photosDuProfil(photosByFigurant.get(entry.figurant_id), projet.id, l).filter((p) => !dejaVues.has(p.url))],
      entry.ordre_photos
    );
  };

  const portraitPartenaire = (entry: (typeof visibleEntries)[number]) => {
    if (!entry.partenaire_id) return null;
    const p = pickPortrait(photosByFigurant.get(entry.partenaire_id), projet.id);
    return p && !masquesDe.get(entry.id)!.has(clePhotoReel(p.id)) ? p.url : null;
  };

  // Un profil du lien, avec seulement ce que l'équipe a choisi de montrer.
  // Dans la section « Profils validés » (avecRole), le rôle et sa date
  // s'affichent sur chaque profil.
  const construire = (
    entry: (typeof visibleEntries)[number],
    role: (typeof rolesAvecProfils)[number],
    avecRole: boolean
  ): CastingRealEntryItem => ({
    id: entry.id,
    nom: nomComplet(entry.figurants).trim(),
    partenaire: entry.partenaire ?? null,
    // Retirées du lien depuis l'aperçu : ni dans ses photos, ni sur la vignette.
    partenairePhotos: entry.partenaire_id
      ? photosDuProfil(photosByFigurant.get(entry.partenaire_id), projet.id, lang).filter((p) => !masquesDe.get(entry.id)!.has(clePhotoReel(p.id)))
      : [],
    // Sa photo à côté de celle du profil, sur la vignette du lien (demande de Loïc, 07/12/2026).
    partenairePortraitUrl: portraitPartenaire(entry),
    valide: entry.statut === "valide",
    role: avecRole ? role.nom : null,
    roleDate: avecRole ? dateDuRole(role) : null,
    portraitUrl: vignetteReel(entry, photosByFigurant.get(entry.figurant_id), projet.id),
    videoUrls: videoUrlsByEntry.get(entry.id) ?? [],
    photos: photosDeLEntree(entry, lang).filter((p) => !masquesDe.get(entry.id)!.has(clePhotoReel(p.id))),
    age: options.age ? computeAge(entry.figurants?.date_naissance ?? null) : null,
    ville: options.ville ? (entry.figurants?.ville?.trim() || null) : null,
    langues: options.langues ? (entry.figurants?.langues ?? []).map((l) => l.trim()).filter(Boolean) : [],
    mensurations: mensurationsDe(entry.figurants, options),
    reponses: options.reponses ? (entry.reponses ?? []) : [],
  });

  // Une sous-section par catégorie quand le lien couvre tout le casting.
  const parCategorie = (items: CastingRealEntryItem[], roleParId: Map<string, CategorieCachet>) => {
    const groupes: { cat: CategorieCachet; debut: number; items: CastingRealEntryItem[] }[] = [];
    let debut = 0;
    for (const cat of CATEGORIES) {
      const dans = items.filter((it) => roleParId.get(it.id) === cat);
      if (dans.length > 0) groupes.push({ cat, debut, items: dans });
      debut += dans.length;
    }
    return groupes;
  };
  const categorieDuProfil = new Map<string, CategorieCachet>(
    rolesAvecProfils.flatMap((role) => (entriesByRole.get(role.id) ?? []).map((e) => [e.id, role.categorie_cachet] as const))
  );

  // Profils validés de tous les rôles visibles, dans l'ordre des rôles.
  const valides = rolesAvecProfils.flatMap((role) =>
    (entriesByRole.get(role.id) ?? []).filter((e) => e.statut === "valide").map((e) => construire(e, role, true))
  );
  // Dans chaque rôle : les « Oui » d'abord, puis les « Peut-être », puis sans avis, puis les « Non » (27/12/2026).
  // Rangé à l'ouverture de la page : un avis donné pendant le visionnage ne déplace rien sous les doigts du réal.
  const avisDuLien = options.avis ? await getAvisDuLien(token) : new Map<string, Avis[]>();
  const enCours = rolesAvecProfils.flatMap((role) =>
    trierParAvis(
      (entriesByRole.get(role.id) ?? []).filter((e) => e.statut !== "valide"),
      (e) => avisDuLien.get(e.id) ?? []
    ).map((e) => construire(e, role, true))
  );
  const groupesValides = parCategorie(valides, categorieDuProfil);
  // « Profils à valider » reste en mode casting : un bloc par rôle (nom, date)
  // avec ses profils dessous, rangés par catégorie quand le lien couvre tout.
  let debutRole = 0;
  const rolesEnCours = rolesAvecProfils.flatMap((role) => {
    const n = (entriesByRole.get(role.id) ?? []).filter((e) => e.statut !== "valide").length;
    if (n === 0) return [];
    const bloc = { role, debut: debutRole, items: enCours.slice(debutRole, debutRole + n) };
    debutRole += n;
    return [bloc];
  });
  const groupesEnCours = CATEGORIES.map((cat) => ({ cat, roles: rolesEnCours.filter((b) => b.role.categorie_cachet === cat) })).filter(
    (g) => g.roles.length > 0
  );
  const sousTitres = categorieLien === null && new Set([...groupesValides, ...groupesEnCours].map((g) => g.cat)).size > 1;
  const grille = (items: CastingRealEntryItem[], groupes: typeof groupesValides) =>
    groupes.map((g) => (
      <div key={g.cat} className="flex flex-col gap-3">
        {sousTitres && (
          <h3 className="text-sm font-semibold uppercase tracking-wide text-text-muted">
            {CATEGORIE_CACHET_LABELS[g.cat]}s <span className="font-normal">({g.items.length})</span>
          </h3>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,15rem))] sm:gap-4">
          {g.items.map((item, i) => (
            <CastingRealEntryCard key={item.id} items={items} index={g.debut + i} lang={lang} afficherStatut={false} />
          ))}
        </div>
      </div>
    ));

  // Rôles visibles sans aucun profil pour l'instant : cités sous les sections.
  const rolesSansProfil = rolesAvecProfils.filter((r) => (entriesByRole.get(r.id) ?? []).length === 0);
  const rolesMensuration = (statutValide: boolean) =>
    rolesAvecProfils.filter(
      (r) =>
        (r.categorie_cachet === "silhouette" || r.categorie_cachet === "doublure") &&
        (entriesByRole.get(r.id) ?? []).some((e) => (e.statut === "valide") === statutValide)
    );
  const liensMensuration = (roles: typeof rolesAvecProfils) =>
    roles.map((role) => (
      <a
        key={role.id}
        href={`/partage/casting/${token}/fiches-mensuration?role=${role.id}${lang === "en" ? "&lang=en" : ""}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full border border-coral/60 bg-coral/10 px-3.5 py-2 text-sm font-medium text-coral hover:bg-coral/20 sm:py-1.5 sm:text-xs"
      >
        📏 {t(lang, "fiches_mensuration_titre")} — {role.nom}
      </a>
    ));

  return (
    <ReelProvider token={token} lang={lang} avisActifs={options.avis} commentairesActifs={options.commentairesProfil}>
    <style>{THEME_VISIONNAGE}</style>
    <div className="flex flex-col gap-8">
      <PresencePartage token={token} demander="commentaire" lang={lang} />
      <div>
        <div className="flex items-center justify-between gap-3">
          <Logo iconSize={44} />
          <LangToggle lang={lang} basePath={`/partage/casting/${token}`} />
        </div>
        {(documentTemplate.logoUrl || projet.societe_production) && (
          <div className="mt-5 flex items-center gap-3">
            {documentTemplate.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- logo de la production (URL signée)
              <img
                src={documentTemplate.logoUrl}
                alt={projet.societe_production ?? ""}
                className="h-14 w-auto max-w-[220px] rounded-lg bg-white object-contain p-1.5"
              />
            )}
            {projet.societe_production && (
              <span className="text-sm font-semibold uppercase tracking-wide text-text-muted">{projet.societe_production}</span>
            )}
          </div>
        )}
        <h1 className="mt-4 text-2xl font-semibold">{titre || (categorieLien ? `${CATEGORIE_CACHET_LABELS[categorieLien]}s — ${projetNomPublic(projet)}` : `Casting — ${projetNomPublic(projet)}`)}{nomOngletChoisi && <span className="text-text-muted"> · {nomOngletChoisi}</span>}</h1>
        <p className="mt-1 text-sm text-text-muted">{t(lang, "clique_profil")}</p>
        {parties.length > 0 && (
          <nav aria-label="Parties du casting" className="mt-4 flex flex-wrap gap-2">
            {parties.map((p) => {
              const actif = p === partieChoisie;
              const n = nbProfilsVisibles(new Set(tousRolesVisibles.filter((r) => r.categorie_cachet === p).map((r) => r.id)));
              return (
                <a
                  key={p}
                  href={lienOnglet(null, p)}
                  aria-current={actif ? "page" : undefined}
                  className={
                    actif
                      ? "rounded-full border-2 border-text bg-text px-5 py-2 text-base font-bold text-ink"
                      : "rounded-full border-2 border-border-strong px-5 py-2 text-base font-semibold text-text hover:border-text"
                  }
                >
                  {t(lang, `partie_${p}`)} <span className="font-normal">({n})</span>
                </a>
              );
            })}
          </nav>
        )}
        {avecOnglets && (
          <nav aria-label="Onglets" className="mt-4 flex flex-wrap gap-2">
            {[
              { id: null as string | null, nom: t(lang, "onglet_tous"), n: nbProfilsVisibles(new Set(rolesDeLaPartie.map((r) => r.id))) },
              ...ongletsUtiles.map((o) => ({
                id: o.id as string | null,
                nom: o.nom,
                n: nbProfilsVisibles(new Set(rolesDeLaPartie.filter((r) => ongletDuRole(r) === o.id).map((r) => r.id))),
              })),
              ...(aDesRolesSansOnglet
                ? [{ id: SANS_ONGLET as string | null, nom: t(lang, "onglet_aucun"), n: nbProfilsVisibles(new Set(rolesDeLaPartie.filter((r) => !ongletDuRole(r)).map((r) => r.id))) }]
                : []),
            ].map((o) => {
              const actif = (o.id ?? null) === ongletChoisi;
              return (
                <a
                  key={o.id ?? "tous"}
                  href={lienOnglet(o.id)}
                  aria-current={actif ? "page" : undefined}
                  className={
                    actif
                      ? "rounded-full border-2 border-coral bg-coral px-4 py-1.5 text-sm font-semibold text-ink"
                      : "rounded-full border-2 border-border-strong px-4 py-1.5 text-sm font-semibold text-text hover:border-text"
                  }
                >
                  {o.nom} <span className={actif ? "font-normal" : "font-normal text-text-muted"}>({o.n})</span>
                </a>
              );
            })}
          </nav>
        )}
        {(docsVisibility.listeArtistique || docsVisibility.fichesRoles || docsVisibility.distribution) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {docsVisibility.listeArtistique && (
              <a
                href={`/partage/casting/${token}/liste-artistique${suiteOnglet}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-coral/60 bg-coral/10 px-3.5 py-2 text-sm font-medium text-coral hover:bg-coral/20 sm:py-1.5 sm:text-xs"
              >
                📋 Liste artistique
              </a>
            )}
            {docsVisibility.fichesRoles && (
              <a
                href={`/partage/casting/${token}/fiches-roles${suiteOnglet}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-coral/60 bg-coral/10 px-3.5 py-2 text-sm font-medium text-coral hover:bg-coral/20 sm:py-1.5 sm:text-xs"
              >
                🪪 Fiches rôles validés
              </a>
            )}
            {docsVisibility.distribution && (
              <a
                href={`/partage/casting/${token}/distribution${suiteOnglet}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-coral/60 bg-coral/10 px-3.5 py-2 text-sm font-medium text-coral hover:bg-coral/20 sm:py-1.5 sm:text-xs"
              >
                🎬 Distribution
              </a>
            )}
          </div>
        )}
      </div>

      {valides.length > 0 && (
        <section className="flex flex-col gap-4 sm:rounded-2xl sm:border sm:border-border sm:bg-ink-raised sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">
              {t(lang, "profils_valides")} <span className="text-text-muted">({valides.length})</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">{liensMensuration(rolesMensuration(true))}</div>
          </div>
          {grille(valides, groupesValides)}
        </section>
      )}

      {/* Profils pas encore validés : sous les validés, en mode casting (un
          bloc par rôle avec ses profils), tant que l'équipe ne les a pas mis
          en invisible. Le bloc prend toute la largeur : la grille de profils
          s'y étale en colonnes comme celle des profils validés (un bloc
          « à la largeur du contenu » la réduisait à une seule colonne). */}
      {enCours.length > 0 && (
        <section className="flex flex-col gap-4 sm:rounded-2xl sm:border sm:border-border sm:bg-ink-raised sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">
              {t(lang, "profils_a_valider")} <span className="text-text-muted">({enCours.length})</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">{liensMensuration(rolesMensuration(false))}</div>
          </div>
          {groupesEnCours.map((g) => (
            <div key={g.cat} className="flex flex-col gap-3">
              {sousTitres && (
                <h3 className="text-sm font-semibold uppercase tracking-wide text-text-muted">{CATEGORIE_CACHET_LABELS[g.cat]}s</h3>
              )}
              {g.roles.map((b) => (
                <div key={b.role.id} className="flex w-full flex-col gap-3 sm:rounded-xl sm:border sm:border-border sm:bg-ink sm:p-4">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border pb-2 sm:border-0 sm:pb-0">
                    <h3 className="text-lg font-semibold">{b.role.nom}</h3>
                    {dateDuRole(b.role) && <span className="text-xs text-text-muted">{dateDuRole(b.role)}</span>}
                    <span className="text-xs text-text-muted">({b.items.length})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(8.5rem,15rem))] sm:gap-4">
                    {b.items.map((item, i) => (
                      <CastingRealEntryCard key={item.id} items={enCours} index={b.debut + i} lang={lang} afficherStatut={false} masquerRole />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}

      {rolesSansProfil.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
          {t(lang, "roles_a_venir")}
          {rolesSansProfil.map((r) => (
            <Badge key={r.id}>{r.nom}</Badge>
          ))}
        </p>
      )}

      {valides.length === 0 && enCours.length === 0 && rolesSansProfil.length === 0 && (
        <p className="text-text-muted">{t(lang, "aucun_profil_disponible")}</p>
      )}
    </div>
    </ReelProvider>
  );
}
