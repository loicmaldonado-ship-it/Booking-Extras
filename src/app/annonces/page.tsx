import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Badge } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { classeTitreProjet } from "@/components/projets/polices-titre";
import { grouperParProjet } from "@/lib/projets/grouper";
import { Input, Select } from "@/components/ui/field";
import type { AnnonceAvecProjet } from "@/lib/annonces/types";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { getSiteOrigin } from "@/lib/partage/data";
import { CopyLink } from "@/components/annonces/copy-link";
import { Megaphone } from "lucide-react";
import { formatDateShort } from "@/lib/format-date";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { hasSectionAccess } from "@/lib/auth/sections";

export const dynamic = "force-dynamic";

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
    .select("*, projets(nom, confidentiel)")
    .order("date_recherchee", { ascending: false, nullsFirst: false });

  if (accessibleIds !== null) query = query.in("projet_id", idsOrNone(accessibleIds));
  if (params.q) {
    query = query.ilike("titre", `%${params.q}%`);
  }
  if (params.statut) {
    query = query.eq("statut", params.statut);
  }
  if (params.projet_id) {
    query = query.eq("projet_id", params.projet_id);
  }

  let projetsQuery = supabase.from("projets").select("id, nom").order("nom");
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  const [{ data: annonces, error }, { data: projets }, origin] = await Promise.all([
    query.returns<AnnonceAvecProjet[]>(),
    projetsQuery,
    getSiteOrigin(),
  ]);

  // Annonces et Candidatures fusionnées : chaque annonce affiche ses candidatures (hors profils envoyés en booking ou en
  // réserve, comme le classeur) et s'ouvre sur l'onglet 📥 Candidatures.
  const accesCandidatures = hasSectionAccess(profile, "/candidatures");
  const annonceIds = (annonces ?? []).map((a) => a.id);
  const projetIds = [...new Set((annonces ?? []).map((a) => a.projet_id))];
  const [{ data: cands }, { data: reserve }] = accesCandidatures && annonceIds.length > 0
    ? await Promise.all([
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
    : [{ data: [] as { id: string; annonce_id: string; onglet_id: string | null; figurant_id: string }[] }, { data: [] as { projet_id: string; figurant_id: string }[] }];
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
  const libelleCandidatures = (id: string) => {
    const n = compte.get(id) ?? { total: 0, aTrier: 0 };
    return (
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="tabular-nums">{n.total}</span>
        {n.aTrier > 0 && (
          <span className="rounded-full border border-border-strong bg-ink px-2 py-0.5 text-xs font-semibold text-text">📥 {n.aTrier} à trier</span>
        )}
      </span>
    );
  };

  // Rangées par projet (ordre alphabétique), puis par date recherchée dans chaque projet.
  const groupes = grouperParProjet(annonces ?? [], (a) => ({ id: a.projet_id, nom: a.projets?.nom ?? null }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold"><Megaphone size={28} strokeWidth={1.75} />Annonces et candidatures</h1>
          <p className="mt-1 text-text-muted">
            {annonces?.length ?? 0} annonce{(annonces?.length ?? 0) > 1 ? "s" : ""}
          </p>
        </div>
        <ButtonLink href="/annonces/nouveau">+ Nouvelle annonce</ButtonLink>
      </div>

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-sm font-semibold">Espace candidat·es</h2>
          <p className="text-sm text-text-muted">
            Le lien à partager (Instagram, affiche, réseau...) pour que tout le monde retrouve toutes les
            annonces ouvertes du site, ou se connecte à son espace perso.
          </p>
        </div>
        <CopyLink url={`${origin}/compte/connexion`} />
      </Card>

      <Card>
        <form autoComplete="off" key={JSON.stringify(params)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4" method="get">
          <Input aria-label="Titre de l’annonce" name="q" placeholder="Titre..." defaultValue={params.q} />
          <Select aria-label="Projet" name="projet_id" defaultValue={params.projet_id ?? ""}>
            <option value="">Projet (tous)</option>
            {(projets ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </Select>
          <Select aria-label="Statut" name="statut" defaultValue={params.statut ?? ""}>
            <option value="">Statut (tous)</option>
            <option value="ouverte">Ouverte</option>
            <option value="fermée">Fermée</option>
          </Select>
          <Button type="submit" variant="secondary">
            Filtrer
          </Button>
          <ButtonLink href="/annonces" variant="ghost" className="sm:col-span-2 md:col-span-1">
            Réinitialiser
          </ButtonLink>
        </form>
      </Card>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error.message}
        </div>
      )}

      {(annonces ?? []).length === 0 && !error && (
        <Card className="py-8 text-center text-sm text-text-muted">Aucune annonce pour l&apos;instant.</Card>
      )}

      {groupes.map((g) => (
        <section key={g.projetId ?? "sans-projet"} className="flex flex-col gap-3" aria-label={`Annonces du projet ${g.nom}`}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-border-strong pb-2">
            <h2 className={classeTitreProjet("moyen")}>{g.nom}</h2>
            <span className="text-sm text-text-muted">
              {g.elements.length} annonce{g.elements.length > 1 ? "s" : ""}
            </span>
          </div>

          <div className="grid gap-3 md:hidden" aria-label="Liste des annonces">
            {g.elements.map((a) => (
              <Card key={a.id} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link href={hrefAnnonce(a.id)} className="min-w-0 flex-1 break-words font-semibold hover:text-coral">
                    {a.titre}
                  </Link>
                  <Badge tone={a.statut === "ouverte" ? "turquoise" : "default"}>
                    {a.statut === "ouverte" ? "Ouverte" : "Fermée"}
                  </Badge>
                  {a.en_ligne === false && <Badge tone="yellow">🙈 Masquée</Badge>}
                </div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                  {accesCandidatures && (
                    <>
                      <dt className="text-text-muted">Candidatures</dt>
                      <dd>{libelleCandidatures(a.id)}</dd>
                    </>
                  )}
                  <dt className="text-text-muted">Date recherchée</dt>
                  <dd>{a.date_recherchee ? formatDateShort(a.date_recherchee) : "—"}</dd>
                  <dt className="text-text-muted">Lieu</dt>
                  <dd className="min-w-0 break-words">{a.lieu ?? "—"}</dd>
                </dl>
              </Card>
            ))}
          </div>

          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="px-6 py-3 font-medium">Titre</th>
                  {accesCandidatures && <th className="w-44 px-6 py-3 font-medium">Candidatures</th>}
                  <th className="w-40 px-6 py-3 font-medium">Date recherchée</th>
                  <th className="w-56 px-6 py-3 font-medium">Lieu</th>
                  <th className="w-44 px-6 py-3 font-medium">Statut</th>
                </tr>
              </thead>
              <tbody>
                {g.elements.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0 hover:bg-ink-raised-2">
                    <td className="px-6 py-3">
                      <Link href={hrefAnnonce(a.id)} className="font-medium hover:text-coral">
                        {a.titre}
                      </Link>
                    </td>
                    {accesCandidatures && <td className="px-6 py-3">{libelleCandidatures(a.id)}</td>}
                    <td className="px-6 py-3 text-text-muted">
                      {a.date_recherchee ? formatDateShort(a.date_recherchee) : "—"}
                    </td>
                    <td className="px-6 py-3 text-text-muted">{a.lieu ?? "—"}</td>
                    <td className="px-6 py-3">
                      <Badge tone={a.statut === "ouverte" ? "turquoise" : "default"}>
                        {a.statut === "ouverte" ? "Ouverte" : "Fermée"}
                      </Badge>
                      {a.en_ligne === false && <Badge tone="yellow" className="ml-1">🙈 Masquée</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      ))}
    </div>
  );
}
