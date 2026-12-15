import { comparerNoms, trierParNom } from "@/lib/noms";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { PresentielJourneeTable } from "@/components/casting-presentiel/presentiel-journee-table";
import { QuickAddFigurantPresentiel } from "@/components/casting-presentiel/quick-add-figurant-presentiel";
import { PresentielLieuField } from "@/components/casting-presentiel/lieu-field";
import { CreneauxPanel, type Creneau } from "@/components/essayages/creneaux-panel";
import { EssayagePlanningBoard, type PlanningRow } from "@/components/essayages/essayage-planning-board";
import {
  addPresentielCreneau,
  removePresentielCreneau,
  enregistrerPausePresentiel,
  generatePresentielCreneaux,
  assignPresentielEntryToCreneau,
} from "@/lib/casting-presentiel/actions";
import { pauseDe } from "@/lib/casting-presentiel/pause";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { portraitPresentiel } from "@/lib/casting-presentiel/portrait";
import type { PresentielEntry } from "@/lib/casting-presentiel/types";
import { formatDateLong } from "@/lib/format-date";
import { BacVideos } from "@/components/casting-presentiel/bac-videos";
import { getCachedSignedUrls } from "@/lib/supabase/signed-urls";
import { BUCKET_BAC, cheminApercuBac } from "@/lib/casting-presentiel/videos-bac-chemins";
import { nomComplet } from "@/lib/noms";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { getAdjacentPresentielDates } from "@/lib/casting-presentiel/journees";
import { getModelesEquipe } from "@/lib/templates/equipe";
import { getOriginesEntrees } from "@/lib/casting/origine-data";
import { libelleMisAuPresentiel } from "@/lib/casting/origine";
import { getSiteOrigin } from "@/lib/partage/data";
import { TextesDuJour } from "@/components/casting-presentiel/textes-du-jour";
import { nomDocumentTextes, textesDuJour } from "@/lib/casting-presentiel/textes-du-jour";

// Tout le travail d'une journée de casting présentiel (09/12/2026) : utilisé par la page de la journée et par la
// fenêtre « 📅 Journée » ouverte depuis le Casting (Loïc : « qu'on ne parte plus du Casting »).
export async function JourneePresentielContenu({
  projetId,
  date,
  lienJour,
}: {
  projetId: string;
  date: string;
  // Adresse d'une autre journée (précédente / suivante) : page de la journée, ou fenêtre du Casting.
  lienJour: (date: string) => string;
}) {
  const supabase = createAdminClient();

  const [{ data: projet }, { data: journee }] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel").eq("id", projetId).single(),
    supabase.from("casting_presentiel_journees").select("id, lieu, pause_debut, pause_fin").eq("projet_id", projetId).eq("date", date).single(),
  ]);

  if (!journee) {
    return <p className="text-text-muted">Cette journée de casting présentiel n&apos;existe pas.</p>;
  }
  const projet_id = projetId;

  const adjacentDates = await getAdjacentPresentielDates(projet_id, date);

  const [{ data: entriesRaw }, { data: castingEntriesFigurants }, { data: roles }, { data: creneaux }] = await Promise.all([
    supabase
      .from("casting_presentiel_entries")
      .select(
        "id, statut, notes, creneau_id, figurant_id, role_id, convocation_envoyee_le, reponse_recue_le, reponse_token, created_at, mis_par:profiles!casting_presentiel_entries_ajoute_par_fkey(prenom, nom), figurants(prenom, nom, telephone, email, genre, agent_nom, agent_email, agent_telephone), casting_roles!casting_presentiel_entries_role_id_fkey(nom)"
      )
      .eq("journee_id", journee.id)
      .returns<Omit<PresentielEntry, "portraitUrl">[]>(),
    // Seulement les profils déjà ajoutés à un rôle de ce projet — le
    // casting présentiel programme des gens déjà en cours de casting, pas
    // n'importe qui de toute la base.
    supabase
      .from("casting_entries")
      .select("id, role_id, statut, photo_vignette_id, video_labels, figurants(id, prenom, nom)")
      .eq("projet_id", projet_id)
      .returns<
        {
          id: string;
          role_id: string;
          statut: string;
          photo_vignette_id: string | null;
          video_labels: string[] | null;
          figurants: { id: string; prenom: string; nom: string } | null;
        }[]
      >(),
    supabase
      .from("casting_roles")
      .select("id, nom, categorie_cachet, date_tournage, date_tournage_fin, pdf_storage_path, pdf_filename")
      .eq("projet_id", projet_id)
      .order("nom"),
    supabase
      .from("casting_presentiel_creneaux")
      .select("id, heure_debut, heure_fin, capacite")
      .eq("journee_id", journee.id)
      .order("heure_debut")
      .returns<Creneau[]>(),
  ]);

  // roleIds par figurant — pour que "+ Ajouter un profil" puisse proposer
  // directement les profils d'un rôle précis une fois choisi dans le
  // déroulant, sans devoir taper leur nom.
  const roleIdsByFigurant = new Map<string, string[]>();
  for (const e of castingEntriesFigurants ?? []) {
    if (!e.figurants) continue;
    const list = roleIdsByFigurant.get(e.figurants.id) ?? [];
    list.push(e.role_id);
    roleIdsByFigurant.set(e.figurants.id, list);
  }
  const roleFigurants = Array.from(
    new Map(
      (castingEntriesFigurants ?? []).filter((e) => e.figurants).map((e) => [e.figurants!.id, e.figurants!])
    ).values()
  )
    .map((f) => ({ ...f, roleIds: roleIdsByFigurant.get(f.id) ?? [] }))
    .sort(comparerNoms);

  const figurantIds = (entriesRaw ?? []).map((e) => e.figurant_id);
  const entreesDuProjet = new Set((castingEntriesFigurants ?? []).map((e) => e.id));
  // Entrée de casting de chaque carte (même personne, même rôle) : pour dire d'où vient le profil.
  const entreeCasting = new Map(
    (castingEntriesFigurants ?? []).filter((e) => e.figurants).map((e) => [`${e.figurants!.id}:${e.role_id}`, e.id])
  );
  const entreeDeLaCarte = (e: { figurant_id: string; role_id: string | null }) =>
    e.role_id ? (entreeCasting.get(`${e.figurant_id}:${e.role_id}`) ?? null) : null;
  // Pour la photo : la même que sur la carte du Casting (vignette choisie comprise).
  const vignetteParEntree = new Map((castingEntriesFigurants ?? []).map((e) => [e.id, e.photo_vignette_id]));
  const carteCasting = (e: { figurant_id: string; role_id: string | null }) => {
    const id = entreeDeLaCarte(e);
    return id ? { id, photo_vignette_id: vignetteParEntree.get(id) ?? null } : null;
  };
  const [photosByFigurant, signature, templates, publicOrigin, origineByEntry] = await Promise.all([
    getPhotosByFigurantId(figurantIds),
    getProjetSignatureOrOwnerName(supabase, projet_id),
    getModelesEquipe(),
    getSiteOrigin(),
    getOriginesEntrees((entriesRaw ?? []).flatMap((e) => entreeDeLaCarte(e) ?? [])),
  ]);
  // Statut de la personne dans son rôle au Casting, affiché sur sa carte à côté de celui de la journée.
  const statutCasting = new Map(
    (castingEntriesFigurants ?? []).filter((e) => e.figurants).map((e) => [`${e.figurants!.id}:${e.role_id}`, e.statut])
  );
  const rows: PresentielEntry[] = trierParNom(entriesRaw ?? [], (e) => e.figurants).map((e) => ({
    ...e,
    statutCasting: e.role_id ? (statutCasting.get(`${e.figurant_id}:${e.role_id}`) ?? null) : null,
    origineCasting: origineByEntry[entreeDeLaCarte(e) ?? ""] ?? null,
    misAuPresentiel: libelleMisAuPresentiel(e.mis_par ?? null, e.created_at ?? null),
    portraitUrl: portraitPresentiel(photosByFigurant.get(e.figurant_id), projet_id, entreesDuProjet, carteCasting(e)),
    photos: photosByFigurant.get(e.figurant_id) ?? [],
  }));
  // Bac des vidéos du jour (10/12/2026) : vidéos déposées, à ranger dans la carte du bon profil.
  const { data: bacRaw } = await supabase
    .from("casting_presentiel_videos_bac")
    .select("id, storage_path, nom_fichier, filmee_le, octets, created_at")
    .eq("journee_id", journee.id)
    .order("filmee_le", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
    .returns<{ id: string; storage_path: string; nom_fichier: string | null; filmee_le: string | null; octets: number | null }[]>();
  // Images d'aperçu déjà faites (16/12/2026) : une seule lecture du dossier de la journée, pour ne signer que celles qui existent.
  const apercusFaits = new Set(
    (bacRaw ?? []).length
      ? ((await supabase.storage.from(BUCKET_BAC).list(journee.id, { limit: 1000 })).data ?? []).map((o) => `${journee.id}/${o.name}`)
      : []
  );
  const apercuDe = (path: string) => (apercusFaits.has(cheminApercuBac(path)) ? cheminApercuBac(path) : null);
  const urlsBac = new Map(
    (
      await getCachedSignedUrls(
        BUCKET_BAC,
        (bacRaw ?? []).flatMap((v) => [v.storage_path, ...(apercuDe(v.storage_path) ? [apercuDe(v.storage_path)!] : [])])
      )
    ).map((u) => [u.path, u.signedUrl])
  );
  const videosBac = (bacRaw ?? []).map((v) => ({
    id: v.id,
    path: v.storage_path,
    url: urlsBac.get(v.storage_path) ?? null,
    apercuUrl: apercuDe(v.storage_path) ? (urlsBac.get(apercuDe(v.storage_path)!) ?? null) : null,
    nomFichier: v.nom_fichier,
    filmeeLe: v.filmee_le,
    octets: v.octets,
  }));
  const videosRangeesParEntree = new Map(
    (castingEntriesFigurants ?? []).map((e) => [e.id, (e.video_labels ?? []).filter((l) => l.startsWith("Casting présentiel")).length])
  );
  // Profils de la journée qu'on peut ranger : ceux qui ont une carte dans un rôle de ce projet.
  const creneauParId = new Map((creneaux ?? []).map((c) => [c.id, c]));
  const profilsBac = rows.flatMap((r) => {
    const entree = entreeDeLaCarte(r);
    if (!entree) return [];
    const c = r.creneau_id ? creneauParId.get(r.creneau_id) : null;
    const role = r.casting_roles?.nom;
    return [
      {
        castingEntryId: entree,
        nom: `${nomComplet(r.figurants)}${role ? ` — ${role}` : ""}`,
        heureDebut: c ? c.heure_debut.slice(0, 5) : null,
        heureFin: c ? c.heure_fin.slice(0, 5) : null,
        prenomNom: nomComplet(r.figurants),
        role: role ?? null,
        portraitUrl: r.portraitUrl,
        videosRangees: videosRangeesParEntree.get(entree) ?? 0,
      },
    ];
  });

  // Textes des rôles vus ce jour-là (rows est déjà dans l'ordre alphabétique), avec l'heure de passage de chacun·e.
  const textes = textesDuJour(
    roles ?? [],
    rows.map((r) => ({
      role_id: r.role_id,
      nom: nomComplet(r.figurants),
      heure: r.creneau_id ? (creneauParId.get(r.creneau_id)?.heure_debut.slice(0, 5) ?? null) : null,
    }))
  );

  const planningRows: PlanningRow[] = rows.map((r) => ({
    id: r.id,
    figurant_id: r.figurant_id,
    creneau_id: r.creneau_id ?? null,
    figurants: r.figurants,
    portraitUrl: r.portraitUrl,
  }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-semibold first-letter:uppercase">📅 {formatDateLong(date)}</span>
          <span className="flex flex-wrap items-center gap-1 text-sm">
            <PresentielLieuField journeeId={journee.id} lieu={journee.lieu} /> · {rows.length} profil
            {rows.length > 1 ? "s" : ""}
          </span>
        </div>
        <span className="flex flex-wrap gap-1.5">
          <Badge tone="yellow">{rows.filter((r) => r.statut === "proposé").length} proposé·e</Badge>
          <Badge tone="coral">{rows.filter((r) => r.statut === "valide").length} validé·e</Badge>
          <Badge tone="turquoise">{rows.filter((r) => r.statut === "confirmé").length} confirmé·e</Badge>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={`/casting/presentiel/journee/planning?projet_id=${projet_id}&date=${date}`} variant="secondary">
            📄 Planning (PDF)
          </ButtonLink>
          <TextesDuJour
            textes={textes}
            projetNom={projet?.nom ?? ""}
            dateLabel={formatDateLong(date)}
            lieu={journee.lieu}
            nomDocument={nomDocumentTextes(date)}
          />
          <QuickAddFigurantPresentiel
            journeeId={journee.id}
            projetId={projet_id}
            figurants={roleFigurants}
            roles={roles ?? []}
            alreadyAddedIds={figurantIds}
          />
          <span className="ml-auto flex gap-2">
            {adjacentDates.prev && (
              <ButtonLink variant="secondary" taille="petit" href={lienJour(adjacentDates.prev)} scroll={false}>
                ← Journée précédente
              </ButtonLink>
            )}
            {adjacentDates.next && (
              <ButtonLink variant="secondary" taille="petit" href={lienJour(adjacentDates.next)} scroll={false}>
                Journée suivante →
              </ButtonLink>
            )}
          </span>
        </div>
      </div>

      <BacVideos journeeId={journee.id} dateJournee={date} videos={videosBac} profils={profilsBac} />

      <Card>
        <PresentielJourneeTable
          rows={rows}
          roles={roles ?? []}
          creneaux={creneaux ?? []}
          lieu={journee.lieu}
          dateLabel={formatDateLong(date)}
          projetId={projet_id}
          projetNom={projet?.nom ?? ""}
          signature={signature}
          journeeId={journee.id}
          templates={templates}
          publicOrigin={publicOrigin}
        />
      </Card>

      <CreneauxPanel
        creneaux={creneaux ?? []}
        assignments={rows.map((r) => ({ creneau_id: r.creneau_id ?? null, genre: r.figurants?.genre ?? null }))}
        generateCreneaux={generatePresentielCreneaux.bind(null, journee.id)}
        addCreneau={addPresentielCreneau.bind(null, journee.id)}
        removeCreneau={removePresentielCreneau}
        pause={pauseDe(journee.pause_debut, journee.pause_fin)}
        enregistrerPause={enregistrerPausePresentiel.bind(null, journee.id)}
      />

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-text-muted">Planning par créneaux</h2>
        <EssayagePlanningBoard
          creneaux={creneaux ?? []}
          rows={planningRows}
          assignToCreneau={assignPresentielEntryToCreneau}
          dragDataKey="text/presentiel-entry-id"
        />
      </Card>
    </div>
  );
}
