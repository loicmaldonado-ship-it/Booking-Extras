import { BoutonEnvoiConfirme } from "@/components/ui/confirmation";
import { nomComplet } from "@/lib/noms";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { BackLink } from "@/components/ui/back-link";
import { deleteEssayage } from "@/lib/essayages/actions";
import { formatDateShort } from "@/lib/format-date";
import { requireProjetAccess } from "@/lib/auth/session";
import { getEssayageLieuProjet } from "@/lib/essayages/lieu";

export default async function EssayageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = createAdminClient();

  const { data: essayage } = await supabase
    .from("essayages")
    .select("*, figurants(id, prenom, nom, telephone, email), projets(id, nom, confidentiel)")
    .eq("id", id)
    .single();

  if (!essayage) notFound();
  await requireProjetAccess(essayage.projet_id);

  const boundDelete = deleteEssayage.bind(null, id);
  const lieuProjet = await getEssayageLieuProjet(essayage.projet_id);
  const lieu = essayage.lieu ?? lieuProjet.nom;
  const adresse = essayage.lieu ? essayage.adresse : lieuProjet.adresse;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <BackLink href="/essayages" label="Essayages" />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">
            Essayage — {nomComplet(essayage.figurants)}
          </h1>
          <p className="mt-1 text-text-muted">
            {essayage.projets?.nom}
            {essayage.date ? ` · ${formatDateShort(essayage.date)}` : ""}
            {essayage.heure ? ` · ${essayage.heure.slice(0, 5)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/essayages/${id}/modifier`} variant="secondary">
            Modifier
          </ButtonLink>
          <form action={boundDelete}>
            <BoutonEnvoiConfirme variant="ghost" demande={{ titre: "Supprimer cet essayage ?" }}>
              Supprimer
            </BoutonEnvoiConfirme>
          </form>
        </div>
      </div>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <Badge tone={essayage.statut === "fait" ? "turquoise" : essayage.statut === "confirmé" ? "coral" : "yellow"}>{essayage.statut}</Badge>
          {essayage.numero_costume && <Badge tone="coral">Costume {essayage.numero_costume}</Badge>}
        </div>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><span className="text-text-muted">Lieu : </span>{lieu ?? "—"}{adresse ? ` — ${adresse}` : ""}</div>
        </div>
        {essayage.date && essayage.essayage_journee_id && (
          <ButtonLink variant="ghost" taille="petit" className="w-fit" href={`/essayages/journee?projet_id=${essayage.projet_id}&date=${essayage.date}`}>
            Ouvrir la journée d&apos;essayage du {formatDateShort(essayage.date)}
          </ButtonLink>
        )}
      </Card>

      {essayage.notes && (
        <Card className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Notes</h2>
          <p className="text-sm whitespace-pre-wrap">{essayage.notes}</p>
        </Card>
      )}

      <div className="flex gap-4 text-sm text-text-muted">
        <ButtonLink variant="ghost" taille="petit" href={`/figurants/${essayage.figurants?.id}`}>
          Voir le profil →
        </ButtonLink>
        <ButtonLink variant="ghost" taille="petit" href={`/projets/${essayage.projets?.id}`}>
          Voir le projet →
        </ButtonLink>
      </div>
    </div>
  );
}
