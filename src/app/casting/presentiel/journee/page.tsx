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
  generatePresentielCreneaux,
  assignPresentielEntryToCreneau,
} from "@/lib/casting-presentiel/actions";
import { getPhotosByFigurantId } from "@/lib/documents/data";
import { portraitPresentiel } from "@/lib/casting-presentiel/portrait";
import type { PresentielEntry } from "@/lib/casting-presentiel/types";
import { formatDateLong } from "@/lib/format-date";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { requireProjetAccess } from "@/lib/auth/session";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { getAdjacentPresentielDates } from "@/lib/casting-presentiel/journees";
import { getModelesEquipe } from "@/lib/templates/equipe";
import { getOriginesEntrees } from "@/lib/casting/origine-data";
import { libelleMisAuPresentiel } from "@/lib/casting/origine";
import { getSiteOrigin } from "@/lib/partage/data";

export const dynamic = "force-dynamic";

export default async function CastingPresentielJourneePage({
  searchParams,
}: {
  searchParams: Promise<{ projet_id?: string; date?: string }>;
}) {
  const { projet_id, date } = await searchParams;

  if (!projet_id || !date) {
    return <p className="text-text-muted">Choisis un projet et une date.</p>;
  }
  await requireProjetAccess(projet_id);

  const supabase = createAdminClient();

  const [{ data: projet }, { data: journee }] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel").eq("id", projet_id).single(),
    supabase.from("casting_presentiel_journees").select("id, lieu").eq("projet_id", projet_id).eq("date", date).single(),
  ]);

  if (!journee) {
    return <p className="text-text-muted">Cette journée de casting présentiel n&apos;existe pas.</p>;
  }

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
      .select("id, role_id, statut, figurants(id, prenom, nom)")
      .eq("projet_id", projet_id)
      .returns<{ id: string; role_id: string; statut: string; figurants: { id: string; prenom: string; nom: string } | null }[]>(),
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
    portraitUrl: portraitPresentiel(photosByFigurant.get(e.figurant_id), projet_id, entreesDuProjet),
    photos: photosByFigurant.get(e.figurant_id) ?? [],
  }));
  const planningRows: PlanningRow[] = rows.map((r) => ({
    id: r.id,
    figurant_id: r.figurant_id,
    creneau_id: r.creneau_id ?? null,
    figurants: r.figurants,
    portraitUrl: r.portraitUrl,
  }));

  return (
    <div className="flex flex-col gap-6">
      <BandeauProjet
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/casting/presentiel">
              ← Casting présentiel
            </ButtonLink>
            📅 Journée de casting
            <ButtonLink variant="secondary" taille="petit" className="normal-case tracking-normal" href="/casting">
              🎬 Casting
            </ButtonLink>
          </>
        }
        nom={projet?.nom ?? ""}
        infos={
          <>
            <span className="text-xl font-semibold text-text first-letter:uppercase">📅 {formatDateLong(date)}</span>
            <span className="flex flex-wrap items-center gap-1">
              <PresentielLieuField journeeId={journee.id} lieu={journee.lieu} /> · {rows.length} profil
              {rows.length > 1 ? "s" : ""}
            </span>
            <span className="flex flex-wrap gap-1.5">
              <Badge tone="yellow">{rows.filter((r) => r.statut === "proposé").length} proposé·e</Badge>
              <Badge tone="coral">{rows.filter((r) => r.statut === "valide").length} validé·e</Badge>
              <Badge tone="turquoise">{rows.filter((r) => r.statut === "confirmé").length} confirmé·e</Badge>
            </span>
          </>
        }
        actions={
          <>
          <ButtonLink href={`/casting/presentiel/journee/planning?projet_id=${projet_id}&date=${date}`} variant="secondary">
              📄 Planning (PDF)
            </ButtonLink>
            <QuickAddFigurantPresentiel
              journeeId={journee.id}
              projetId={projet_id}
              figurants={roleFigurants}
              roles={roles ?? []}
              alreadyAddedIds={figurantIds}
            />
          </>
        }
        dessous={
          <nav aria-label="Journées de casting présentiel" className="flex items-center justify-between gap-2">
            {adjacentDates.prev ? (
              <ButtonLink variant="secondary" taille="petit" href={`/casting/presentiel/journee?projet_id=${projet_id}&date=${adjacentDates.prev}`}>
                ← Journée précédente
              </ButtonLink>
            ) : (
              <span className="text-sm text-text-muted">Première journée</span>
            )}
            {adjacentDates.next ? (
              <ButtonLink variant="secondary" taille="petit" href={`/casting/presentiel/journee?projet_id=${projet_id}&date=${adjacentDates.next}`}>
                Journée suivante →
              </ButtonLink>
            ) : (
              <span className="text-sm text-text-muted">Dernière journée</span>
            )}
          </nav>
        }
      />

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
