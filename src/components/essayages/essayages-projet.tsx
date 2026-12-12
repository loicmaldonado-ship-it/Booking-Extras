import Link from "@/components/ui/lien";
import { Card, Badge } from "@/components/ui/card";
import { PartageCard } from "@/components/partage/partage-card";
import { getPartageToken } from "@/lib/partage/actions";
import { getSiteOrigin, getDocOptions } from "@/lib/partage/data";
import { PartageDocOptions } from "@/components/partage/partage-doc-options";
import { getEssayageJournees } from "@/lib/essayages/journees";
import { createEssayageJournee } from "@/lib/essayages/actions";
import { getEssayageLieuProjet } from "@/lib/essayages/lieu";
import { EssayageLieuProjetPanel } from "@/components/essayages/essayage-lieu-projet-panel";
import { AjouterJourneesForm } from "@/components/essayages/ajouter-journees-form";
import { formatDateLong } from "@/lib/format-date";

// Contenu « Essayages » d'un projet : lieu, journées d'essayage, ajout de journées, lien de partage. Affiché dans
// l'onglet Essayages de Bookings.
export async function EssayagesProjet({ projetId, projetNom }: { projetId: string; projetNom: string }) {
  const [journees, essayageLieu, partageToken, origin] = await Promise.all([
    getEssayageJournees(projetId),
    getEssayageLieuProjet(projetId),
    getPartageToken(projetId, "essayages"),
    getSiteOrigin(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <EssayageLieuProjetPanel projetId={projetId} lieu={essayageLieu.nom} adresse={essayageLieu.adresse} />

      {journees.length > 0 && (
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Journées d&apos;essayage</h2>
          <p className="text-sm text-text-muted">
            Clique une journée pour y ajouter des profils et suivre leur essayage.
          </p>
          <div className="flex flex-wrap gap-3">
            {journees.map((j) => (
              <Link
                key={j.id}
                href={`/essayages/journee?projet_id=${j.projet_id}&date=${j.date}`}
                className="flex aspect-square w-52 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-ink px-3 text-center transition-colors hover:border-coral/60"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-text-muted">J{j.numero}</span>
                <span className="text-base font-semibold uppercase leading-tight">{formatDateLong(j.date)}</span>
                <Badge tone={j.fait > 0 ? "turquoise" : "default"}>{j.total} au total</Badge>
                <div className="flex gap-1.5">
                  <Badge tone="yellow">{j.propose} proposé{j.propose > 1 ? "s" : ""}</Badge>
                  <Badge tone="turquoise">{j.fait} fait{j.fait > 1 ? "s" : ""}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Ajouter des journées d&apos;essayage</h2>
        <p className="text-sm text-text-muted">
          Clique les jours voulus sur le calendrier (plusieurs à la fois, même sur des mois différents), puis
          valide une seule fois.
        </p>
        <AjouterJourneesForm
          action={createEssayageJournee.bind(null, projetId)}
          existingDates={journees.map((j) => j.date)}
        />
      </Card>

      <PartageCard
        projetId={projetId}
        type="essayages"
        label={`Partage — Planning essayages « ${projetNom} »`}
        description="Lien en lecture seule pour que la costumière (ou toute l'équipe) consulte le planning des essayages par jour, sans compte."
        token={partageToken}
        publicBaseUrl={`${origin}/partage/essayages`}
      >
        <PartageDocOptions projetId={projetId} type="essayages" options={await getDocOptions({ projetId, type: "essayages" })} />
      </PartageCard>
    </div>
  );
}
