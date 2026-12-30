import type { CSSProperties } from "react";
import { nomComplet } from "@/lib/noms";
import { getValeursAptitudes } from "@/lib/figurants/aptitudes-data";
import { CHAMPS_APTITUDES, PARAM_APTITUDE, doublonsAptitude, resumeAptitudes } from "@/lib/figurants/aptitudes";
import { AptitudesDoublonsPanel } from "@/components/figurants/aptitudes-doublons-panel";
import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GENRES, type Figurant } from "@/lib/figurants/types";
import { buildFigurantsQuery } from "@/lib/figurants/query";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { getPhotosByFigurantId, getPortraitsByFigurantId, pickPortrait } from "@/lib/documents/data";
import { computeAge } from "@/lib/documents/fields";
import { alerteCourte } from "@/lib/minors/seize-ans-regles";
import { todayInParis } from "@/lib/minors/model";
import { FigurantsTrombiGrid } from "@/components/figurants/figurants-trombi-grid";
import { FigurantsCarte } from "@/components/figurants/figurants-carte";
import { geoAJour } from "@/lib/geo/geocode";
import { tracesCasting } from "@/lib/casting/traces";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { RECHERCHE_MIN } from "@/lib/figurants/search-required";
import { MENSURATION_RANGE_FIELDS, MENSURATION_TEXT_FIELDS } from "@/lib/figurants/mensuration-filters";
import { RechercheProfils } from "@/components/figurants/recherche-profils";
import { RecherchesEnregistrees } from "@/components/figurants/recherches-enregistrees";
import { recherchesDe } from "@/lib/figurants/recherches";
import { requeteAGarder } from "@/lib/figurants/recherches-regles";
import { RangeeListes } from "@/components/figurants/listes-profils";
import { listesEquipe } from "@/lib/figurants/listes";
import { BoutonCorbeille } from "@/components/corbeille/bouton-corbeille";
import { FIGURANTS_PAR_PAGE, RESULTATS_MAX, lireContexteListe, queryListe, type ParamsListe } from "@/lib/figurants/contexte-liste";
import { ContactIcons } from "@/components/ui/contact-icons";
import { PreviewButton } from "@/components/figurants/figurant-preview-modal";
import { DoublonsPanel, type DoublonGroupe } from "@/components/figurants/doublons-panel";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner, aAccesComplet } from "@/lib/auth/owner";
import { getCurrentProjetId, setCurrentProjet } from "@/lib/projet-context";
import { Users } from "lucide-react";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Base Profils" };

type SearchParams = ParamsListe;

// Onglets « type de profil » et « affichage » : un groupe de boutons, celui en cours en couleur pleine.
const GROUPE_ONGLETS = "flex overflow-hidden rounded-full border-2 border-border-strong";
const ongletListe = (actif: boolean) =>
  cn(
    "border-r border-border-strong px-3.5 py-1.5 text-sm font-semibold transition-colors last:border-r-0",
    actif ? "bg-coral text-ink" : "bg-ink text-text hover:bg-ink-raised"
  );

// Nombre maximal de repères chargés sur la carte.
const CARTE_MAX = 3000;

export default async function FigurantsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const contexte = lireContexteListe(params);
  const { filters, vue, page: pageParam, recherche, parCriteres, typeRecherche } = contexte;
  const isCarte = vue === "carte";
  // Moins de 16 ans : alerte sur les cartes et les lignes (DRIEETS obligatoire jusqu'à la veille des 16 ans).
  const aujourdhui = todayInParis();
  const isTrombi = vue !== "liste" && !isCarte;
  // Paramètre de vue à garder dans les liens (la liste et la carte ont le leur ; le trombinoscope est la vue par défaut).
  const vueParam = isCarte ? "carte" : !isTrombi ? "liste" : null;
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;
  const currentProjetId = await getCurrentProjetId();
  // Pagination — le pool de figurant·es est partagé entre tous les comptes,
  // donc potentiellement des milliers de profils : jamais tout charger (et
  // surtout jamais générer les URL signées des photos) d'un coup. Le
  // compte total vient du même aller-retour que la page (Content-Range),
  // pas d'une requête séparée.
  const libreService = aAccesComplet(profile);
  // Accès complet (Loïc, Mathieu, Éléa) : la liste s'affiche sans recherche ; les autres comptes doivent chercher.
  const peutChercher = libreService || contexte.peutChercherSansAccesComplet;
  const criteresActifs = Boolean(recherche || parCriteres || filters.genre);
  const pageParamNum = libreService ? Math.max(1, Number(pageParam) || 1) : 1;
  const parPage = libreService ? FIGURANTS_PAR_PAGE : RESULTATS_MAX;

  let projetsQuery = supabase.from("projets").select("id, nom").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  let doublonsQuery = supabase
    .from("figurants")
    .select("id, prenom, nom, telephone, email, created_at, est_comedien")
    .not("telephone", "is", null)
    .order("created_at", { ascending: true });
  const doublonsComedienClause = comedienPoolClause(profile);
  if (doublonsComedienClause) doublonsQuery = doublonsQuery.or(doublonsComedienClause);

  // Vitesse (11/12/2026) : ces lectures ne dépendent pas les unes des autres — lancées ensemble, en un seul
  // aller-retour d'attente, au lieu de cinq à la suite.
  const [
    // Menus « Langue / Sport / Aptitude » : seulement les valeurs déjà présentes dans la base.
    valeursAptitudes,
    { data: currentProjet },
    // La carte montre tous les profils qui correspondent (jusqu'à CARTE_MAX), pas une page : la zone visible se choisit
    // sur la carte. Hors accès complet, la limite des résultats reste celle de la liste.
    { data: figurantsLus, error, count: totalLu },
    { data: projets },
    { data: tousLesFigurants },
    // Recherches gardées par ce compte (« ⭐ Mes recherches »).
    recherchesGardees,
    // Listes de profils de l'équipe (« ⭐ Listes de l'équipe »).
    listesProfils,
  ] = await Promise.all([
    getValeursAptitudes(),
    currentProjetId
      ? supabase.from("projets").select("nom").eq("id", currentProjetId).single()
      : { data: null },
    !peutChercher
      ? { data: [] as Figurant[], error: null, count: 0 }
      : isCarte && libreService
        ? (async () => {
            const tout = await fetchAll<Figurant>((from, to) =>
              buildFigurantsQuery(supabase, filters, { profile }).range(from, Math.min(to, CARTE_MAX - 1)).returns<Figurant[]>()
            );
            const lignes = tout.data.slice(0, CARTE_MAX);
            return { data: lignes, error: tout.error, count: lignes.length };
          })()
        : buildFigurantsQuery(supabase, filters, { withCount: true, profile })
            .range((pageParamNum - 1) * parPage, pageParamNum * parPage - 1)
            .returns<Figurant[]>(),
    isTrombi || isCarte ? projetsQuery : { data: [] },
    !libreService || !peutChercher
      ? { data: [] }
      : doublonsQuery.returns<
          { id: string; prenom: string; nom: string; telephone: string | null; email: string | null; created_at: string; est_comedien: boolean }[]
        >(),
    recherchesDe(profile?.id),
    listesEquipe(profile),
  ]);
  // Liste ouverte : elle doit être à l'équipe. Sinon (adresse recopiée d'une autre équipe, liste supprimée), rien
  // n'est montré — la vérification se fait après coup pour ne pas ajouter une lecture avant la liste des profils.
  const listeOuverte = filters.dans_liste ? (listesProfils.find((l) => l.id === filters.dans_liste) ?? null) : null;
  const listeRefusee = Boolean(filters.dans_liste) && !listeOuverte;
  const figurants = listeRefusee ? [] : figurantsLus;
  const totalCount = listeRefusee ? 0 : totalLu;
  const totalPages = libreService && !isCarte ? Math.max(1, Math.ceil((totalCount ?? 0) / FIGURANTS_PAR_PAGE)) : 1;
  const page = Math.min(totalPages, pageParamNum);

  // Photos, traces de casting et repères de la carte : ensemble aussi, une fois la liste connue.
  const idsListe = (figurants ?? []).map((f) => f.id);
  const [portraitByFigurant, traces, portraitsCarte] = await Promise.all([
    isTrombi ? getPhotosByFigurantId(idsListe) : new Map(),
    isTrombi ? tracesCasting(idsListe, profile ? accessibleIds : []) : new Map<string, string[]>(),
    isCarte ? getPortraitsByFigurantId(idsListe) : new Map<string, string>(),
  ]);

  const query = queryListe(filters, typeRecherche);
  // Suffixe des liens vers une fiche : elle garde les filtres et la vue, pour proposer Précédent / Suivant dans la même
  // liste et revenir au bon endroit.
  const ficheSuffixe = (() => {
    const sp = new URLSearchParams(query);
    if (vueParam) sp.set("vue", vueParam);
    sp.set("liste", "1");
    return `?${sp.toString()}`;
  })();

  const isComediens = filters.profil === "comediens";
  function profilHref(profil: "figurants" | "comediens") {
    const sp = new URLSearchParams(query);
    sp.set("profil", profil);
    if (vueParam) sp.set("vue", vueParam);
    const qs = sp.toString();
    return `/figurants${qs ? `?${qs}` : ""}`;
  }

  function pageHref(p: number) {
    const sp = new URLSearchParams(query);
    if (vueParam) sp.set("vue", vueParam);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return `/figurants${qs ? `?${qs}` : ""}`;
  }

  // Une fiche comédien·ne et une fiche figurant·e peuvent légitimement
  // partager nom+téléphone (même personne, deux profils voulus — voir
  // comedien-privacy.ts) : la clé inclut est_comedien pour ne pas les
  // signaler comme doublon à fusionner.
  const groupesParCle = new Map<string, DoublonGroupe>();
  for (const f of tousLesFigurants ?? []) {
    const telephoneNormalise = (f.telephone ?? "").replace(/\s+/g, "");
    if (!telephoneNormalise) continue;
    const cle = `${f.nom.trim().toLowerCase()}::${telephoneNormalise}::${f.est_comedien}`;
    const groupe = groupesParCle.get(cle) ?? { key: cle, nom: f.nom, telephone: telephoneNormalise, profils: [] };
    groupe.profils.push({ id: f.id, prenom: f.prenom, email: f.email, created_at: f.created_at });
    groupesParCle.set(cle, groupe);
  }
  const doublons: DoublonGroupe[] = Array.from(groupesParCle.values()).filter((g) => g.profils.length > 1);
  const previewItems = (figurants ?? []).map((g) => ({
    id: g.id, prenom: g.prenom, nom: g.nom, ville: g.ville, portraitUrl: null,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold"><Users size={28} strokeWidth={1.75} />Base Profils</h1>
          <p className="mt-1 text-text-muted">
            {libreService && peutChercher
              ? `${totalCount ?? 0} profil${(totalCount ?? 0) > 1 ? "s" : ""}${isComediens ? " Rôle" : ""}`
              : "Cherche un profil par son nom, ou par critères (âge, taille, poids…)."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {currentProjetId && currentProjet && (
            <form action={setCurrentProjet.bind(null, currentProjetId, "/bookings")}>
              <Button type="submit" variant="secondary">
                📋 Bookings — {currentProjet.nom}
              </Button>
            </form>
          )}
          <ButtonLink href="/figurants/nouveau">+ Nouveau profil</ButtonLink>
          {/* Corbeille de 30 jours : fiches supprimées (compte propriétaire, comme la suppression elle-même). */}
          {profile?.isOwner && <BoutonCorbeille fiches contenu="Fiches supprimées de la Base Profils" />}
        </div>
      </div>

        {libreService && peutChercher && <DoublonsPanel groupes={doublons} canDelete={isOwner(profile)} />}
        {libreService && (
          <AptitudesDoublonsPanel
            champs={CHAMPS_APTITUDES.map((c) => ({
              cle: c.cle,
              label: c.label,
              groupes: doublonsAptitude(c.suggestions, valeursAptitudes[c.cle]),
            }))}
          />
        )}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <nav className={GROUPE_ONGLETS} aria-label="Type de profil">
          <Link href={profilHref("figurants")} aria-current={!isComediens ? "page" : undefined} className={ongletListe(!isComediens)}>
            Profils
          </Link>
          <Link href={profilHref("comediens")} aria-current={isComediens ? "page" : undefined} className={ongletListe(isComediens)}>
            Rôle &amp; casting
          </Link>
        </nav>
        <nav className={GROUPE_ONGLETS} aria-label="Affichage">
          <Link href={`/figurants${query ? `?${query}` : ""}`} aria-current={isTrombi ? "page" : undefined} className={ongletListe(isTrombi)}>
            🖼️ Trombinoscope
          </Link>
          <Link href={`/figurants?${query ? `${query}&` : ""}vue=liste`} aria-current={!isTrombi && !isCarte ? "page" : undefined} className={ongletListe(!isTrombi && !isCarte)}>
            ≡ Liste
          </Link>
          <Link href={`/figurants?${query ? `${query}&` : ""}vue=carte`} aria-current={isCarte ? "page" : undefined} className={ongletListe(isCarte)}>
            📍 Carte
          </Link>
        </nav>
      </div>

      <RechercheProfils
        key={query}
        valeurs={filters as Record<string, string | undefined>}
        fixes={{ profil: ["figurants", "comediens"].includes(filters.profil ?? "") ? filters.profil : null, vue: vueParam }}
        genres={GENRES}
        menus={[
          {
            param: "myrole",
            label: "Compte Myrole",
            options: [
              { value: "", label: "Compte Myrole : tous" },
              { value: "oui", label: "Avec compte Myrole" },
              { value: "non", label: "Sans compte Myrole" },
            ],
          },
          {
            param: "vehicule",
            label: "Véhicule",
            options: [
              { value: "", label: "Véhicule : tous" },
              { value: "oui", label: "A un véhicule" },
              { value: "non", label: "Sans véhicule" },
              { value: "voiture", label: "Voiture" },
              { value: "velo", label: "Vélo" },
              { value: "moto", label: "Moto" },
              { value: "scooter", label: "Scooter" },
            ],
          },
          ...CHAMPS_APTITUDES.map((champ) => {
            const param = PARAM_APTITUDE[champ.cle];
            const choisi = params[param];
            const valeurs = valeursAptitudes[champ.cle];
            return {
              param,
              label: champ.label,
              options: [
                { value: "", label: champ.tous },
                // Valeur de l'adresse qui n'est plus dans la base : elle reste choisie, pour pouvoir la retirer.
                ...(choisi && !valeurs.some((v) => v.valeur === choisi) ? [{ value: choisi, label: choisi }] : []),
                ...valeurs.map((v) => ({ value: v.valeur, label: `${v.valeur} (${v.nombre})` })),
              ],
            };
          }),
        ]}
        plages={MENSURATION_RANGE_FIELDS.filter((field) => field.key !== "taille" && field.key !== "poids").map((f) => ({ key: f.key, label: f.label }))}
        textes={MENSURATION_TEXT_FIELDS}
        reinitHref={`/figurants${isComediens ? "?profil=comediens" : ""}${vueParam ? (isComediens ? `&vue=${vueParam}` : `?vue=${vueParam}`) : ""}`}
      />

      <RecherchesEnregistrees recherches={recherchesGardees} requeteCourante={peutChercher && !error ? requeteAGarder(query) : null} vue={vueParam} />
      <RangeeListes key={listeOuverte ? `${listeOuverte.id}:${listeOuverte.nom}` : "aucune"} listes={listesProfils} ouverteId={listeOuverte?.id ?? null} vue={vueParam} />

      {/* 20/12/2026 — Loïc : « un compteur quand on fait une recherche dans Base Profils ». */}
      {peutChercher && (criteresActifs || typeRecherche) && !error && (
        <p role="status" className="flex flex-wrap items-baseline gap-x-2 text-text">
          {isCarte && libreService && (totalCount ?? 0) >= CARTE_MAX ? (
            <span className="text-2xl font-bold tabular-nums">{CARTE_MAX}+</span>
          ) : (
            // Le nombre défile jusqu'au nouveau chiffre quand la recherche change (compteur CSS, voir globals.css) ;
            // le vrai nombre est écrit à côté pour les lecteurs d'écran.
            <>
              <span aria-hidden="true" className="nombre-defile text-2xl font-bold tabular-nums" style={{ "--nombre": totalCount ?? 0 } as CSSProperties} />
              <span className="sr-only">{totalCount ?? 0}</span>
            </>
          )}
          <span className="font-semibold">
            {(totalCount ?? 0) > 1 ? "profils trouvés" : "profil trouvé"}
            {isComediens ? " (Rôle)" : ""}
          </span>
          {libreService && !isCarte && totalPages > 1 && (
            <span className="text-sm text-text-muted">
              · page {page} sur {totalPages}
            </span>
          )}
        </p>
      )}

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error.message}
        </div>
      )}

      {!peutChercher && (
        <Card className="py-10 text-center text-sm text-text-muted">
          🔎 Cherche un profil par son nom (au moins {RECHERCHE_MIN} lettres du nom, du prénom, de l&apos;email ou du
          téléphone), ou par critères : type, genre, âge, taille, poids, ville…
        </Card>
      )}
      {!libreService && peutChercher && (totalCount ?? 0) > RESULTATS_MAX && (
        <p className="text-sm text-text-muted">
          {totalCount} profils correspondent : seuls les {RESULTATS_MAX} premiers s&apos;affichent, précise ta recherche.
        </p>
      )}

      {!peutChercher ? null : isCarte ? (
        <FigurantsCarte
          profils={(figurants ?? []).map((f) => ({
            id: f.id,
            prenom: f.prenom,
            nom: f.nom,
            ville: f.ville,
            age: computeAge(f.date_naissance),
            moins16: alerteCourte(f.date_naissance, aujourdhui),
            tailleCm: f.taille_cm,
            poidsKg: f.poids_kg,
            portraitUrl: portraitsCarte.get(f.id) ?? null,
            lat: f.lat ?? null,
            lng: f.lng ?? null,
            aLocaliser: !geoAJour(f),
          }))}
          projets={projets ?? []}
          criteresActifs={criteresActifs}
          ficheSuffixe={ficheSuffixe}
        />
      ) : isTrombi ? (
        <FigurantsTrombiGrid
          figurants={(figurants ?? []).map((f) => ({
            id: f.id,
            prenom: f.prenom,
            nom: f.nom,
            ville: f.ville,
            age: computeAge(f.date_naissance),
            moins16: alerteCourte(f.date_naissance, aujourdhui),
            tailleCm: f.taille_cm,
            poidsKg: f.poids_kg,
            telephone: f.telephone,
            email: f.email,
            portraitUrl: pickPortrait(portraitByFigurant.get(f.id))?.url ?? null,
            photos: portraitByFigurant.get(f.id) ?? [],
            aptitudes: resumeAptitudes(f),
            castings: traces.get(f.id) ?? [],
          }))}
          projets={projets ?? []}
          criteresActifs={criteresActifs}
          canSelectAll={isOwner(profile)}
          ficheSuffixe={ficheSuffixe}
          listes={listesProfils}
          listeOuverte={listeOuverte}
        />
      ) : (
      <>
      <div className="flex flex-col gap-3 md:hidden" aria-label="Liste des profils">
        {(figurants ?? []).map((f, i) => (
          <Card key={f.id} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Link href={`/figurants/${f.id}${ficheSuffixe}`} className="min-w-0 break-words font-medium hover:text-coral">{nomComplet(f)}</Link>
              <PreviewButton items={previewItems} index={i} ficheSuffixe={ficheSuffixe} />
            </div>
            {f.cree_via_casting && <Badge tone="coral">Lien casting</Badge>}
            {alerteCourte(f.date_naissance, aujourdhui) && (
              <span className="w-fit rounded-full border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text">⚠️ {alerteCourte(f.date_naissance, aujourdhui)}</span>
            )}
            <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-sm">
              <dt className="text-text-muted">Âge</dt><dd>{computeAge(f.date_naissance) != null ? `${computeAge(f.date_naissance)} ans` : "—"}</dd>
              <dt className="text-text-muted">Taille</dt><dd>{f.taille_cm ? `${f.taille_cm} cm` : "—"}</dd>
              <dt className="text-text-muted">Poids</dt><dd>{f.poids_kg ? `${f.poids_kg} kg` : "—"}</dd>
              <dt className="text-text-muted">Ville</dt><dd className="break-words">{f.ville ?? "—"}</dd>
              <dt className="text-text-muted">Myrole</dt><dd>{f.compte_myrole ? "Oui" : "Non"}</dd>
              <dt className="text-text-muted">Contact</dt><dd className="min-w-0 break-all">{f.email ?? f.telephone ?? "—"}</dd>
            </dl>
            <ContactIcons telephone={f.telephone} email={f.email} variant="inline" />
            {resumeAptitudes(f) && <p className="text-sm">{resumeAptitudes(f)}</p>}
            {f.tags.length > 0 && <div className="flex flex-wrap gap-1">{f.tags.map((t) => <Badge key={t} tone="yellow">{t}</Badge>)}</div>}
          </Card>
        ))}
        {(figurants ?? []).length === 0 && !error && <p className="liste-vide py-10 text-center text-text-muted">{criteresActifs ? "Aucun profil ne correspond à ces critères." : "Aucun profil pour l'instant."}</p>}
      </div>
      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className="w-full min-w-[740px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-text-muted">
              <th className="px-6 py-3 font-medium"></th>
              <th className="px-6 py-3 font-medium">Nom</th>
              <th className="px-6 py-3 font-medium">Âge</th>
              <th className="px-6 py-3 font-medium">Taille</th>
              <th className="px-6 py-3 font-medium">Poids</th>
              <th className="px-6 py-3 font-medium">Ville</th>
              <th className="px-6 py-3 font-medium">Contact</th>
              <th className="px-6 py-3 font-medium">Myrole</th>
              <th className="px-6 py-3 font-medium">Aptitudes · tags</th>
            </tr>
          </thead>
          <tbody>
            {(figurants ?? []).map((f, i) => (
              <tr
                key={f.id}
                className="border-b border-border last:border-0 hover:bg-ink-raised-2"
              >
                <td className="px-3 py-3">
                  <PreviewButton
                    items={previewItems}
                    index={i}
                    ficheSuffixe={ficheSuffixe}
                  />
                </td>
                <td className="px-6 py-3">
                  <Link href={`/figurants/${f.id}${ficheSuffixe}`} className="font-medium hover:text-coral">
                    {nomComplet(f)}
                  </Link>
                  {f.cree_via_casting && (
                    <span className="ml-2" title="Venu·e par un lien de casting, sans compte">
                      <Badge tone="coral">Lien casting</Badge>
                    </span>
                  )}
                </td>
                <td className="px-6 py-3 text-text-muted tabular-nums">
                  {computeAge(f.date_naissance) != null ? `${computeAge(f.date_naissance)} ans` : "—"}
                  {alerteCourte(f.date_naissance, aujourdhui) && (
                    <span className="ml-2 whitespace-nowrap rounded-full border-2 border-text bg-ink px-2 py-0.5 text-[11px] font-bold text-text" title="Autorisation DRIEETS obligatoire avant ses 16 ans">
                      ⚠️ {alerteCourte(f.date_naissance, aujourdhui)}
                    </span>
                  )}
                </td>
                <td className="px-6 py-3 text-text-muted tabular-nums">{f.taille_cm ? `${f.taille_cm} cm` : "—"}</td>
                <td className="px-6 py-3 text-text-muted tabular-nums">{f.poids_kg ? `${f.poids_kg} kg` : "—"}</td>
                <td className="px-6 py-3 text-text-muted">{f.ville ?? "—"}</td>
                <td className="px-6 py-3 text-text-muted">
                  <div className="flex items-center gap-2">
                    <span className="truncate">{f.email ?? f.telephone ?? "—"}</span>
                    <ContactIcons telephone={f.telephone} email={f.email} variant="inline" />
                  </div>
                </td>
                <td className="px-6 py-3">
                  {f.compte_myrole ? (
                    <Badge tone="turquoise">Oui</Badge>
                  ) : (
                    <Badge>Non</Badge>
                  )}
                </td>
                <td className="px-6 py-3">
                  {resumeAptitudes(f) && <p className="mb-1 text-xs">{resumeAptitudes(f)}</p>}
                  <div className="flex flex-wrap gap-1">
                    {f.tags.map((t) => (
                      <Badge key={t} tone="yellow">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
            {(figurants ?? []).length === 0 && !error && (
              <tr>
                <td colSpan={9} className="liste-vide px-6 py-10 text-center text-text-muted">
                  {criteresActifs ? "Aucun profil ne correspond à ces critères." : "Aucun profil pour l'instant."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      </>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Link
            href={pageHref(page - 1)}
            aria-disabled={page <= 1}
            className={cn(
              "rounded-full border border-border px-4 py-2 font-medium transition-colors",
              page <= 1 ? "pointer-events-none opacity-40" : "hover:border-coral/60 hover:text-text"
            )}
          >
            ← Précédent
          </Link>
          <span className="text-text-muted">
            Page {page} / {totalPages}
          </span>
          <Link
            href={pageHref(page + 1)}
            aria-disabled={page >= totalPages}
            className={cn(
              "rounded-full border border-border px-4 py-2 font-medium transition-colors",
              page >= totalPages ? "pointer-events-none opacity-40" : "hover:border-coral/60 hover:text-text"
            )}
          >
            Suivant →
          </Link>
        </div>
      )}
    </div>
  );
}
