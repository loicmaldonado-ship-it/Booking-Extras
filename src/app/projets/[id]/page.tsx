import Link from "@/components/ui/lien";
import { TitreOnglet } from "@/components/titre-onglet";
import { titrePage } from "@/lib/onglet/titre-regles";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { projetSupprimableDepuis, projetEstSupprimable, type Projet } from "@/lib/projets/types";
import { countProjetTemporaires } from "@/lib/projets/actions";
import {
  ArchiverProjetButton,
  DesarchiverProjetButton,
  SupprimerProjetButton,
} from "@/components/projets/archiver-projet-button";
import { aujourdhuiIsoParis, formatDateShort } from "@/lib/format-date";
import { cn } from "@/lib/cn";
import { setCurrentProjet } from "@/lib/projet-context";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import { momentProjet, type Moment } from "@/lib/projets/rangement";
import { classeTitreProjet } from "@/components/projets/polices-titre";
import { ImageProjetModifiable } from "@/components/projets/image-projet-modifiable";
import { getCurrentProfile, requireProjetAccess } from "@/lib/auth/session";
import { getDocumentTemplate } from "@/lib/documents/templates";
import { DocumentTemplatePanel } from "@/components/projets/document-template-panel";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { AnnoncePhotoPanel } from "@/components/projets/annonce-photo-panel";

const PASTILLE_MOMENT: Record<Moment, string> = {
  tournage: "bg-turquoise text-white",
  preparation: "bg-[#4c3a78] text-white",
  termine: "bg-ink-raised-2 text-text",
  archive: "bg-ink-raised-2 text-text-muted",
};

// Bloc d'informations de la fiche : seules les lignes renseignées sont montrées ; ce qui manque est résumé en bas,
// avec un bouton pour compléter (plus de colonnes de « — »).
function BlocInfos({ titre, lignes, modifier }: { titre: string; lignes: [string, ReactNode][]; modifier: string }) {
  const remplies = lignes.filter(([, v]) => v);
  const manquantes = lignes.filter(([, v]) => !v).map(([l]) => l.toLocaleLowerCase("fr-FR"));
  return (
    <Card className="flex flex-col gap-4 border-border-strong bg-ink">
      <h2 className="text-lg font-bold text-text">{titre}</h2>
      {remplies.length > 0 && (
        <dl className="flex flex-col gap-3">
          {remplies.map(([label, valeur]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
              <dd className="break-words text-base font-medium text-text">{valeur}</dd>
            </div>
          ))}
        </dl>
      )}
      {manquantes.length > 0 && (
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-3 text-sm text-text-muted">
          <span>À compléter : {manquantes.join(", ")}</span>
          <ButtonLink href={modifier} variant="ghost" taille="petit">
            Compléter
          </ButtonLink>
        </div>
      )}
    </Card>
  );
}

export default async function ProjetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireProjetAccess(id);
  const supabase = createAdminClient();

  const { data: projet } = await supabase
    .from("projets")
    .select("*")
    .eq("id", id)
    .single<Projet>();

  if (!projet) notFound();

  const temporaireCount = await countProjetTemporaires(id);
  // MET-01 : archiver / désarchiver / supprimer réservés à la créatrice du projet (ou au compte propriétaire).
  const profile = await getCurrentProfile();
  const peutArchiver = !!profile && (profile.isOwner || projet.owner_id === profile.id);
  const supprimableDepuis = projetSupprimableDepuis(projet.archive_le);
  const supprimable = projetEstSupprimable(projet);
  const documentTemplate = await getDocumentTemplate(supabase, id);

  const aujourdhui = aujourdhuiIsoParis();
  const [carte] = await chargerCartesProjets(supabase, [projet], aujourdhui);
  const { moment, libelle: libelleMoment } = momentProjet(projet, aujourdhui);
  const dates = projet.date_debut
    ? `${formatDateShort(projet.date_debut)}${projet.date_fin && projet.date_fin !== projet.date_debut ? ` → ${formatDateShort(projet.date_fin)}` : ""}`
    : null;
  const production = [projet.societe_production, projet.diffuseur].filter(Boolean).join(" · ");
  const tuile =
    "flex w-full flex-col items-start gap-1 rounded-2xl border-2 border-border-strong bg-ink px-5 py-4 text-left hover:border-text";
  const chiffres = [
    { n: carte.annoncesEnLigne, un: "annonce en ligne", plusieurs: "annonces en ligne", vers: "📣 Ouvrir les annonces →", cible: null },
    { n: carte.roles, un: "rôle au casting", plusieurs: "rôles au casting", vers: "🎭 Ouvrir le casting →", cible: "/casting" },
    { n: carte.journeesAVenir, un: "journée à venir", plusieurs: "journées à venir", vers: "🎬 Ouvrir les bookings →", cible: "/bookings" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <TitreOnglet titre={titrePage("Projet", projet.nom)} />
      <header className="carte-cascade grid overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ImageProjetModifiable
          projetId={id}
          nom={projet.nom}
          image={carte.image}
          couleur={carte.couleur}
          sizes="(min-width: 1024px) 40vw, 92vw"
          retirable
          className="aspect-[16/9] lg:aspect-auto lg:min-h-[300px]"
        >
          {projet.type && <span className="rounded-full bg-text px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-ink">{projet.type}</span>}
          {projet.confidentiel && <span className="rounded-full bg-coral px-2.5 py-1 text-xs font-bold text-ink">🔒 Confidentiel</span>}
        </ImageProjetModifiable>

        <div className="flex min-w-0 flex-col gap-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xl font-bold uppercase tracking-wide text-text">
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/projets">
              ← Projets
            </ButtonLink>
            🗂️ Fiche projet
            {projet.archive && (
              <Badge title={projet.archive_le ? `Archivé le ${formatDateShort(projet.archive_le)}` : undefined}>
                Archivé
              </Badge>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className={cn("break-words text-text", classeTitreProjet("grand"))}>{projet.nom}</h1>
            {projet.confidentiel && projet.nom_code && <p className="text-sm font-semibold text-text">Nom de code : {projet.nom_code}</p>}
            {production && <p className="text-base font-medium text-text">{production}</p>}
            {projet.realisateur && <p className="text-sm text-text-muted">Réalisation : {projet.realisateur}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-text">
            <span className={cn("rounded-full px-3 py-1 text-xs font-bold", PASTILLE_MOMENT[moment])}>{libelleMoment}</span>
            {dates && <span>📅 {dates}</span>}
            {projet.lieu && <span>📍 {projet.lieu}</span>}
          </div>
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            <ButtonLink href={`/projets/${id}/modifier`}>✎ Modifier le projet</ButtonLink>
            <ButtonLink href={`/projets/${id}/mineurs`} variant="secondary">Mineurs / DRIEETS</ButtonLink>
            {peutArchiver && (projet.archive ? (
              <>
                <DesarchiverProjetButton projetId={id} />
                {temporaireCount > 0 && <ArchiverProjetButton projetId={id} temporaireCount={temporaireCount} dejaArchive />}
                {supprimable && <SupprimerProjetButton projetId={id} nom={projet.nom} />}
              </>
            ) : (
              <ArchiverProjetButton projetId={id} temporaireCount={temporaireCount} />
            ))}
          </div>
          {projet.archive && !supprimable && supprimableDepuis && (
            <p className="text-xs text-text-muted">
              Suppression définitive possible à partir du {formatDateShort(supprimableDepuis.toISOString())}.
            </p>
          )}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {chiffres.map((c) => {
          const contenu = (
            <>
              <span className="text-4xl font-bold leading-none text-text">{c.n}</span>
              <span className="text-sm font-medium text-text-muted">{c.n > 1 ? c.plusieurs : c.un}</span>
              <span className="mt-1 text-sm font-semibold text-coral">{c.vers}</span>
            </>
          );
          return c.cible ? (
            <form key={c.un} action={setCurrentProjet.bind(null, id, c.cible)} className="flex">
              <button type="submit" className={tuile}>{contenu}</button>
            </form>
          ) : (
            <Link key={c.un} href={`/candidatures?projet_id=${id}`} className={tuile}>{contenu}</Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <BlocInfos
          titre="🎞️ Identité"
          modifier={`/projets/${id}/modifier`}
          lignes={[
            ["Type", projet.type],
            ["Convention", projet.convention],
            ["Réalisation", projet.realisateur],
            ["Société de production", projet.societe_production],
            ["Diffuseur / chaîne", projet.diffuseur],
          ]}
        />
        <BlocInfos
          titre="📅 Tournage"
          modifier={`/projets/${id}/modifier`}
          lignes={[
            ["Début", projet.date_debut ? formatDateShort(projet.date_debut) : null],
            ["Fin", projet.date_fin ? formatDateShort(projet.date_fin) : null],
            ["Lieu", projet.lieu],
          ]}
        />
        <BlocInfos
          titre="☎️ Contact projet"
          modifier={`/projets/${id}/modifier`}
          lignes={[
            ["Nom", projet.contact_nom],
            [
              "Téléphone",
              projet.contact_telephone && (
                <a className="underline decoration-border-strong underline-offset-4 hover:text-coral" href={`tel:${projet.contact_telephone.replace(/\s+/g, "")}`}>
                  {projet.contact_telephone}
                </a>
              ),
            ],
            [
              "Email",
              projet.contact_email && (
                <a className="break-all underline decoration-border-strong underline-offset-4 hover:text-coral" href={`mailto:${projet.contact_email}`}>
                  {projet.contact_email}
                </a>
              ),
            ],
          ]}
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <DocumentTemplatePanel
          projetId={id}
          logoUrl={documentTemplate.logoUrl}
          accentColor={documentTemplate.accentColor}
        />
        <AnnoncePhotoPanel projetId={id} photoUrl={getAnnoncePhotoUrl(supabase, projet.annonce_photo_storage_path)} />
      </div>

      {(projet.besoins_figuration || projet.synopsis) && (
        <Card className="flex flex-col gap-3 border-border-strong bg-ink">
          <h2 className="text-lg font-bold text-text">🎭 Figuration</h2>
          {projet.besoins_figuration && (
            <div>
              <span className="text-xs font-medium text-text-muted">Besoins figuration</span>
              <p className="text-sm whitespace-pre-wrap">{projet.besoins_figuration}</p>
            </div>
          )}
          {projet.synopsis && (
            <div>
              <span className="text-xs font-medium text-text-muted">Synopsis</span>
              <p className="text-sm whitespace-pre-wrap">{projet.synopsis}</p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
