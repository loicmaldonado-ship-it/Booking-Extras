import Link from "@/components/ui/lien";
import Image from "@/components/ui/image";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { getAnnonceDates } from "@/lib/annonces/data";
import { getProjetOwnerNames } from "@/lib/projets/signature";
import { getAnnoncePhotoUrl } from "@/lib/projets/annonce-photo";
import { formatAnnonceDatesLabel, intituleDatesAnnonce } from "@/lib/format-date";
import { projetNomPublic } from "@/lib/projets/types";

// 20/12/2026 — test à 30 annonces : la liste faisait 5 écrans et cachait les affiches. On montre les 6 plus proches,
// le reste derrière « Voir les N autres annonces ».
const PREMIERES = 6;
const GRILLE = "grid grid-cols-1 gap-4 @lg:grid-cols-2 @4xl:grid-cols-3";

type AnnonceOuverte = {
  id: string;
  titre: string;
  lieu: string | null;
  date_recherchee: string | null;
  public_token: string;
  types_cachet: string[];
  projet_id: string;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null; annonce_photo_storage_path: string | null } | null;
};

// Annonces ouvertes, publiques (accueil, espace candidat·es) : un clic mène
// au formulaire de candidature. 20/12/2026 — Loïc : « que les annonces apparaissent mieux présentées avec les images
// quand y'en a une et si pas d'image le logo du site ». L'image d'une carte : la première photo de l'annonce, sinon la
// photo d'annonce du projet, sinon le logo.
// `sauf` : annonces à ne pas montrer (dans l'espace candidat·e, celles où la personne a déjà postulé).
export async function AnnoncesOuvertes({ sauf = [], projetConfidentiel }: { sauf?: string[]; projetConfidentiel?: string } = {}) {
  const supabase = createAdminClient();

  const { data: annoncesRaw } = await supabase
    .from("annonces")
    .select(
      "id, titre, lieu, date_recherchee, public_token, types_cachet, projet_id, projets(nom, confidentiel, nom_code, annonce_photo_storage_path)"
    )
    .eq("statut", "ouverte")
    .eq("en_ligne", true)
    // VIP : seulement avec le lien, jamais dans les listes publiques.
    .eq("vip", false)
    .order("date_recherchee", { ascending: true, nullsFirst: false })
    .returns<AnnonceOuverte[]>();

  const exclues = new Set(sauf);
  const annonces = (annoncesRaw ?? []).filter((a) => !exclues.has(a.id));
  const ids = annonces.map((a) => a.id);
  const [ownerNames, datesEntries, { data: photos }] = await Promise.all([
    getProjetOwnerNames(supabase, annonces.map((a) => a.projet_id)),
    Promise.all(
      annonces.map(async (a) => {
        const jours = await getAnnonceDates(a.id);
        return [a.id, { texte: formatAnnonceDatesLabel(jours, a.date_recherchee), intitule: intituleDatesAnnonce(jours) }] as const;
      })
    ),
    // Une seule requête pour toutes les annonces : la plus ancienne photo de chacune.
    ids.length > 0
      ? supabase.from("annonce_photos").select("annonce_id, storage_path").in("annonce_id", ids).order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { annonce_id: string; storage_path: string }[] }),
  ]);
  const datesByAnnonce = new Map(datesEntries);
  const premierePhoto = new Map<string, string>();
  for (const p of photos ?? []) if (!premierePhoto.has(p.annonce_id)) premierePhoto.set(p.annonce_id, p.storage_path);
  const imageDe = (a: AnnonceOuverte): string | null => {
    const chemin = premierePhoto.get(a.id);
    if (chemin) return supabase.storage.from("annonce-medias").getPublicUrl(chemin).data.publicUrl;
    return getAnnoncePhotoUrl(supabase, a.projets?.annonce_photo_storage_path);
  };

  const carte = (a: AnnonceOuverte) => {
    const chef = ownerNames.get(a.projet_id);
    const dates = datesByAnnonce.get(a.id);
    const image = imageDe(a);
    return (
      <li key={a.id} className="flex">
        <Link
          href={`/postuler/${a.public_token}`}
          className="group flex w-full flex-col overflow-hidden rounded-2xl border border-border-strong bg-ink transition-colors hover:border-coral"
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-border-strong bg-ink-raised-2">
            {image ? (
              <Image
                src={image}
                alt=""
                fill
                sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
            ) : (
              // Pas d'image : le logo du site, sur le fond lavande.
              <div className="flex h-full w-full items-center justify-center bg-[#e6dcf5]">
                {/* eslint-disable-next-line @next/next/no-img-element -- logo statique du site */}
                <img src="/logo/clap.png" alt="" className="h-1/2 w-auto opacity-90" />
              </div>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5 px-4 py-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">{projetNomPublic(a.projets, projetConfidentiel)}</span>
            <span className="text-base font-semibold leading-snug [text-wrap:balance]">{a.titre}</span>
            <span className="text-sm text-text-muted">
              {[chef, a.lieu].filter(Boolean).join(" · ")}
            </span>
            {dates?.texte && (
              <span className="text-sm text-text-muted">
                <span className="font-medium text-text">{dates.intitule} : </span>
                {dates.texte}
              </span>
            )}
            {a.types_cachet.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {a.types_cachet.map((t) => (
                  <Badge key={t} tone="turquoise">
                    {t}
                  </Badge>
                ))}
              </div>
            )}
            {/* Même allure que « Créer mon compte » : on voit tout de suite où cliquer. */}
            <span className="mt-auto self-start pt-2">
              <span className="inline-block rounded-full bg-coral px-5 py-2 text-sm font-semibold text-ink transition-colors group-hover:bg-coral-hover">
                Postuler →
              </span>
            </span>
          </div>
        </Link>
      </li>
    );
  };

  return (
    // Colonnes selon la place disponible (accueil large, page de connexion étroite) : requêtes de conteneur.
    <div className="@container flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Annonces en cours</h2>
      {annonces.length === 0 ? (
        <Card>
          <p className="text-sm text-text-muted">Aucune annonce ouverte pour l&apos;instant.</p>
        </Card>
      ) : (
        <>
          <ul className={GRILLE}>{annonces.slice(0, PREMIERES).map(carte)}</ul>
          {annonces.length > PREMIERES && (
            // Le reste se déplie sur place, sans script : le bouton disparaît une fois ouvert.
            <details className="group/plus">
              <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-2 rounded-full border-2 border-border-strong bg-ink px-6 py-3 font-semibold transition-colors hover:border-coral group-open/plus:hidden [&::-webkit-details-marker]:hidden">
                {annonces.length - PREMIERES > 1
                  ? `Voir les ${annonces.length - PREMIERES} autres annonces ↓`
                  : "Voir l'autre annonce ↓"}
              </summary>
              <ul className={GRILLE}>{annonces.slice(PREMIERES).map(carte)}</ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
