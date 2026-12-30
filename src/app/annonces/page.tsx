import { createAdminClient } from "@/lib/supabase/admin";
import { ButtonLink } from "@/components/ui/button";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";
import { etatDepuisParam, type AnnonceCarte } from "@/lib/annonces/liste";
import { GrilleAnnonces } from "@/components/annonces/grille-annonces";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import type { Projet } from "@/lib/projets/types";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { getSiteOrigin } from "@/lib/partage/data";
import { CopyLink } from "@/components/annonces/copy-link";
import { Megaphone } from "lucide-react";
import { aujourdhuiIsoParis } from "@/lib/format-date";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { hasSectionAccess } from "@/lib/auth/sections";

export const dynamic = "force-dynamic";
// Titre de l'onglet du navigateur (30/12/2026).
export const metadata = { title: "Annonces & candidatures" };

type SearchParams = {
  q?: string;
  statut?: string;
  projet_id?: string;
};

export default async function AnnoncesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const supabase = createAdminClient();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;

  let query = supabase
    .from("annonces")
    .select("*, projets!inner(nom, confidentiel)")
    // Projet archivé : ses annonces quittent la liste (elles restent ouvrables depuis la page du projet).
    .eq("projets.archive", false)
    .order("date_recherchee", { ascending: false, nullsFirst: false });

  // Toutes les annonces accessibles : la recherche et les filtres s'appliquent tout de suite dans la page.
  if (accessibleIds !== null) query = query.in("projet_id", idsOrNone(accessibleIds));

  const [{ data: annonces, error }, origin] = await Promise.all([query.returns<AnnonceAvecProjet[]>(), getSiteOrigin()]);

  // Annonces et Candidatures fusionnées : chaque annonce affiche ses candidatures (hors profils envoyés en booking ou en
  // réserve, comme le classeur) et s'ouvre sur l'onglet 📥 Candidatures.
  const accesCandidatures = hasSectionAccess(profile, "/candidatures");
  const annonceIds = (annonces ?? []).map((a) => a.id);
  const projetIds = [...new Set((annonces ?? []).map((a) => a.projet_id))];
  // Vitesse (11/12/2026) : les candidatures et les images des projets ne dépendent pas l'une de l'autre — lues ensemble.
  const lireCandidatures = async () =>
    accesCandidatures && annonceIds.length > 0
      ? Promise.all([
          fetchAll((from, to) =>
            supabase.from("candidatures").select("id, annonce_id, onglet_id, figurant_id").in("annonce_id", annonceIds)
              .is("envoyee_en_booking_le", null).order("id").range(from, to)
              .returns<{ id: string; annonce_id: string; onglet_id: string | null; figurant_id: string }[]>()
          ),
          fetchAll((from, to) =>
            supabase.from("reserve_profils").select("projet_id, figurant_id").in("projet_id", projetIds).order("id").range(from, to)
              .returns<{ projet_id: string; figurant_id: string }[]>()
          ),
        ])
      : ([{ data: [] as { id: string; annonce_id: string; onglet_id: string | null; figurant_id: string }[] }, { data: [] as { projet_id: string; figurant_id: string }[] }] as const);
  // Image de chaque projet (la sienne, sinon le logo de la production), comme sur la page Projets.
  const lireCartesProjets = async () => {
    const { data: projetsDesAnnonces } = projetIds.length
      ? await supabase.from("projets").select("*").in("id", projetIds).returns<Projet[]>()
      : { data: [] as Projet[] };
    return chargerCartesProjets(supabase, projetsDesAnnonces ?? [], aujourdhuiIsoParis(), { chiffres: false });
  };
  const [[{ data: cands }, { data: reserve }], cartesProjets] = await Promise.all([lireCandidatures(), lireCartesProjets()]);
  const enReserve = new Set((reserve ?? []).map((r) => `${r.projet_id}:${r.figurant_id}`));
  const projetDeLAnnonce = new Map((annonces ?? []).map((a) => [a.id, a.projet_id]));
  const compte = new Map<string, { total: number; aTrier: number }>();
  for (const c of cands ?? []) {
    if (enReserve.has(`${projetDeLAnnonce.get(c.annonce_id)}:${c.figurant_id}`)) continue;
    const n = compte.get(c.annonce_id) ?? { total: 0, aTrier: 0 };
    n.total++;
    if (c.onglet_id === null) n.aTrier++;
    compte.set(c.annonce_id, n);
  }
  const hrefAnnonce = (id: string) => (accesCandidatures ? `/candidatures?annonce_id=${id}` : `/annonces/${id}`);
  const visuels = Object.fromEntries(cartesProjets.map((c) => [c.id, { image: c.image, couleur: c.couleur }]));

  const cartes: AnnonceCarte[] = (annonces ?? []).map((a) => ({
    id: a.id,
    titre: a.titre,
    projetId: a.projet_id,
    projetNom: a.projets?.nom ?? null,
    ouverte: a.statut === "ouverte",
    enLigne: a.en_ligne !== false,
    vip: a.vip === true,
    date: a.date_recherchee,
    lieu: a.lieu,
    total: compte.get(a.id)?.total ?? 0,
    aTrier: compte.get(a.id)?.aTrier ?? 0,
    href: hrefAnnonce(a.id),
  }));
  const nbOuvertes = cartes.filter((a) => a.ouverte).length;
  const projetDepart = params.projet_id && cartes.some((a) => a.projetId === params.projet_id) ? params.projet_id : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold"><Megaphone size={28} strokeWidth={1.75} />Annonces et candidatures</h1>
          <p className="mt-1 text-text-muted">
            {cartes.length} annonce{cartes.length > 1 ? "s" : ""}, dont {nbOuvertes} ouverte{nbOuvertes > 1 ? "s" : ""}
          </p>
        </div>
        <ButtonLink href="/annonces/nouveau">+ Nouvelle annonce</ButtonLink>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border-2 border-border-strong bg-ink p-4 shadow-sm lg:flex-row lg:items-center">
        <div className="lg:max-w-md">
          <h2 className="text-base font-bold text-text">🔗 Espace candidat·es</h2>
          <p className="text-sm text-text-muted">
            Le lien à partager (Instagram, affiche, réseau…) : toutes les annonces en ligne, et la connexion à l&apos;espace perso.
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <CopyLink url={`${origin}/compte/connexion`} />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error.message}
        </div>
      )}

      {/* key : un lien venu d'ailleurs (?projet_id=…) repart de ses propres filtres. */}
      <GrilleAnnonces
        key={JSON.stringify(params)}
        annonces={cartes}
        visuels={visuels}
        accesCandidatures={accesCandidatures}
        depart={{ recherche: params.q ?? "", etat: etatDepuisParam(params.statut), projetId: projetDepart }}
      />
    </div>
  );
}
