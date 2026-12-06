import { trierParNom } from "@/lib/noms";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { EssayageJourneeTable, type EssayageRow } from "@/components/essayages/essayage-journee-table";
import { QuickAddFigurantEssayage } from "@/components/essayages/quick-add-figurant-essayage";
import { CreneauxPanel, type Creneau } from "@/components/essayages/creneaux-panel";
import { addCreneau, removeCreneau, generateCreneaux, assignFigurantToCreneau } from "@/lib/essayages/actions";
import { EssayagePlanningBoard, type PlanningRow } from "@/components/essayages/essayage-planning-board";
import { getPhotosByFigurantId, pickPortrait } from "@/lib/documents/data";
import { getEssayageJournees } from "@/lib/essayages/journees";
import { getEssayageLieuProjet } from "@/lib/essayages/lieu";
import { formatDateLong } from "@/lib/format-date";
import { requireProjetAccess, getCurrentProfile } from "@/lib/auth/session";
import { getProjetSignatureOrOwnerName } from "@/lib/projets/signature";
import { comedienPoolClause } from "@/lib/figurants/comedien-privacy";
import { completerChoix } from "@/lib/figurants/choix";
import { fetchAll } from "@/lib/supabase/fetch-all";

export const dynamic = "force-dynamic";

export default async function EssayageJourneePage({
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

  const [{ data: projet }, { data: journee }, essayageLieu, resolvedSignature] = await Promise.all([
    supabase.from("projets").select("nom, confidentiel, signature").eq("id", projet_id).single(),
    supabase.from("essayage_journees").select("id").eq("projet_id", projet_id).eq("date", date).single(),
    getEssayageLieuProjet(projet_id),
    getProjetSignatureOrOwnerName(supabase, projet_id),
  ]);

  if (!journee) {
    return <p className="text-text-muted">Cette journée d&apos;essayage n&apos;existe pas.</p>;
  }

  const profile = await getCurrentProfile();
  // Liste soumise à la RLS (SEC-04/CAN-02) : profils sans compte et comédiens privés des autres équipes exclus.
  let figurantsQuery = (await createServerSupabaseClient()).from("figurants").select("id, prenom, nom").order("nom").order("prenom").order("id");
  const comedienClause = comedienPoolClause(profile);
  if (comedienClause) figurantsQuery = figurantsQuery.or(comedienClause);

  const [{ data: essayagesRaw }, { data: allFigurantsRls }, { data: creneaux }] = await Promise.all([
    supabase
      .from("essayages")
      .select(
        "id, statut, heure, notes, reponse_recue, creneau_id, numero_costume, figurant_id, lieu, adresse, figurants(prenom, nom, telephone, email, genre)"
      )
      .eq("essayage_journee_id", journee.id)
      .returns<Omit<EssayageRow, "portraitUrl">[]>(),
    fetchAll((a, b) => figurantsQuery.range(a, b)),
    supabase
      .from("essayage_creneaux")
      .select("id, heure_debut, heure_fin, capacite")
      .eq("essayage_journee_id", journee.id)
      .order("heure_debut")
      .returns<Creneau[]>(),
  ]);
  const allFigurants = await completerChoix(allFigurantsRls, profile, (c) => ({ id: c.id, prenom: c.prenom, nom: c.nom }));

  const figurantIds = (essayagesRaw ?? []).map((e) => e.figurant_id);
  const photosByFigurant = await getPhotosByFigurantId(figurantIds);
  const autresJournees = (await getEssayageJournees(projet_id)).filter((j) => j.id !== journee.id);
  const rows: EssayageRow[] = trierParNom(essayagesRaw ?? [], (e) => e.figurants).map((e) => ({
    ...e,
    portraitUrl: pickPortrait(photosByFigurant.get(e.figurant_id), projet_id)?.url ?? null,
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
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/essayages">
              ← Essayages
            </ButtonLink>
            👗 Journée d&apos;essayage
          </>
        }
        nom={projet?.nom ?? ""}
        infos={
          <>
            <span className="text-xl font-semibold text-text first-letter:uppercase">👗 Essayage · {formatDateLong(date)}</span>
            <span>
              📍 {essayageLieu.nom ?? "Lieu non calibré"} · {rows.length} profil{rows.length > 1 ? "s" : ""}
            </span>
            <span className="flex flex-wrap gap-1.5">
              <Badge tone="yellow">{rows.filter((r) => r.statut === "proposé").length} proposé·e</Badge>
              <Badge tone="coral">{rows.filter((r) => r.statut === "confirmé").length} confirmé·e</Badge>
              <Badge tone="turquoise">{rows.filter((r) => r.statut === "fait").length} fait·e</Badge>
            </span>
          </>
        }
        actions={
          <>
            <ButtonLink href={`/essayages/documents/suivi?projet_id=${projet_id}`} variant="secondary">
              Doc de suivi
            </ButtonLink>
            <QuickAddFigurantEssayage
              essayageJourneeId={journee.id}
              projetId={projet_id}
              date={date}
              figurants={allFigurants ?? []}
              alreadyAddedIds={figurantIds}
            />
          </>
        }
      />

      <Card>
        <EssayageJourneeTable
          rows={rows}
          projetId={projet_id}
          projetNom={projet?.nom ?? ""}
          signature={projet?.signature || resolvedSignature}
          journeeDate={date}
          journeeLieu={essayageLieu.nom}
          journeeAdresse={essayageLieu.adresse}
          creneaux={creneaux ?? []}
          autresJournees={autresJournees}
        />
      </Card>

      <CreneauxPanel
        creneaux={creneaux ?? []}
        assignments={rows.map((r) => ({ creneau_id: r.creneau_id ?? null, genre: r.figurants?.genre ?? null }))}
        generateCreneaux={generateCreneaux.bind(null, journee.id)}
        addCreneau={addCreneau.bind(null, journee.id)}
        removeCreneau={removeCreneau}
      />

      <Card>
        <h2 className="mb-3 text-sm font-semibold text-text-muted">Planning par créneaux</h2>
        <EssayagePlanningBoard
          creneaux={creneaux ?? []}
          rows={planningRows}
          assignToCreneau={assignFigurantToCreneau}
        />
      </Card>
    </div>
  );
}
