import Link from "@/components/ui/lien";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { ProjetPicker } from "@/components/bookings/projet-picker";
import { BandeauProjet } from "@/components/projets/bandeau-projet";
import { getCurrentProjetId } from "@/lib/projet-context";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { isOwner } from "@/lib/auth/owner";
import { comedienPoolIdFor } from "@/lib/figurants/comedien-privacy";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getCastingRoles } from "@/lib/casting/data";
import type { CategorieCachet } from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import { ETAPES, etapeDe, attendSelftape, type Etape } from "@/lib/casting/vue-globale";
import { dateLimiteEffective, dateLimitePassee } from "@/lib/casting/date-limite";
import { getPhotosByFigurantId, pickPortrait } from "@/lib/documents/data";
import Image from "@/components/ui/image";
import { nomComplet, formatPrenom, trierParNom } from "@/lib/noms";
import { formatDateShort, formatDayMonth } from "@/lib/format-date";
import { RafraichirAuto, RappelSelftape } from "@/components/casting/vue-globale-client";

export const dynamic = "force-dynamic";

// Vue globale du Casting (16/12/2026, demande de Loïc) : un rôle par ligne, une étape par colonne (de « Sélectionné·es »
// à « CONFIRMÉ·ES »), les profils dans les cases. La page se met à jour toute seule (30 s) et propose, rôle par rôle,
// un rappel aux personnes qui n'ont pas encore envoyé leur selftape.

type Ligne = {
  id: string;
  role_id: string;
  figurant_id: string;
  statut: BookingStatut;
  mode: string | null;
  submitted_at: string | null;
  date_limite_perso: string | null;
  rappel_selftape_le: string | null;
  rappels_selftape: number | null;
  figurants: {
    prenom: string | null;
    nom: string | null;
    email: string | null;
    agent_email: string | null;
    est_comedien: boolean | null;
    comedien_pool_id: string | null;
  } | null;
};

const ORDRE_CATEGORIES: CategorieCachet[] = ["role", "silhouette", "doublure"];
const TITRE_CATEGORIE: Record<CategorieCachet, string> = { role: "Rôles", silhouette: "Silhouettes", doublure: "Doublures" };

const UNITE_PX = 44;
const MAX_PAR_LIGNE = 6;
const COLONNE_MIN_PX = 104;
const PREMIERE_COLONNE_PX = 240;

export default async function CastingVueGlobalePage() {
  const supabase = createAdminClient();
  const projetId = await getCurrentProjetId();
  const profile = await getCurrentProfile();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;
  async function choisir() {
    let q = supabase.from("projets").select("id, nom, confidentiel").eq("archive", false).order("nom");
    if (accessibleIds !== null) q = q.in("id", idsOrNone(accessibleIds));
    const { data } = await q;
    return <ProjetPicker projets={data ?? []} redirectTo="/casting/vue-globale" sectionLabel="Vue globale du casting" />;
  }
  if (!projetId) return choisir();
  if (!isOwner(profile) && accessibleIds !== null && !accessibleIds.includes(projetId)) return choisir();

  const [{ data: projet }, roles, { data: lignes }] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projetId).single(),
    getCastingRoles(projetId),
    // Tout le projet : au-delà de 1000 profils dans le casting, une lecture simple serait tronquée en silence.
    fetchAll<Ligne>((from, to) =>
      supabase
        .from("casting_entries")
        .select(
          "id, role_id, figurant_id, statut, mode, submitted_at, date_limite_perso, rappel_selftape_le, rappels_selftape, figurants(prenom, nom, email, agent_email, est_comedien, comedien_pool_id)"
        )
        .eq("projet_id", projetId)
        .order("id")
        .range(from, to)
        .returns<Ligne[]>()
    ),
  ]);
  if (!projet) return choisir();

  // Comédien·nes de la base privée d'une autre équipe : visibles dans le tableau, mais pas de rappel (comme la carte
  // du rôle, qui ne leur écrit pas).
  const pool = comedienPoolIdFor(profile);
  const horsEquipe = (l: Ligne) => !isOwner(profile) && !!l.figurants?.est_comedien && l.figurants.comedien_pool_id !== pool;

  const photos = await getPhotosByFigurantId([...new Set(lignes.map((l) => l.figurant_id))]);
  const parRole = new Map<string, Ligne[]>();
  for (const l of trierParNom(lignes, (x) => x.figurants)) {
    const liste = parRole.get(l.role_id) ?? [];
    liste.push(l);
    parRole.set(l.role_id, liste);
  }
  const cle = (roleId: string, etape: Etape) => `${roleId}|${etape}`;
  // Une case par rôle et par étape, dans l'ordre alphabétique des profils.
  const cases = new Map<string, Ligne[]>();
  for (const [roleId, liste] of parRole) {
    for (const l of liste) {
      const k = cle(roleId, etapeDe(l));
      cases.set(k, [...(cases.get(k) ?? []), l]);
    }
  }

  const totalEtape = (etape: Etape) => lignes.filter((l) => etapeDe(l) === etape).length;
  const largeur = (etape: Etape) => {
    const max = Math.max(0, ...roles.map((r) => cases.get(cle(r.id, etape))?.length ?? 0));
    return Math.max(Math.max(1, Math.min(max, MAX_PAR_LIGNE)) * UNITE_PX + 16, COLONNE_MIN_PX);
  };
  const largeurTotale = PREMIERE_COLONNE_PX + ETAPES.reduce((s, e) => s + largeur(e.cle), 0);
  const attendues = lignes.filter((l) => attendSelftape(l));
  const recues = lignes.filter((l) => l.submitted_at).length;
  const categories = ORDRE_CATEGORIES.map((c) => ({ c, roles: roles.filter((r) => (r.categorie_cachet ?? "role") === c) })).filter(
    (g) => g.roles.length > 0
  );

  return (
    <div className="flex flex-col gap-6">
      <BandeauProjet
        surtitre={
          <>
            <ButtonLink variant="ghost" taille="petit" className="normal-case tracking-normal" href="/casting">
              ← Casting
            </ButtonLink>
            Vue globale du casting
          </>
        }
        nom={projet.nom}
        infos={
          <span>
            Tous les rôles d&apos;un coup d&apos;œil : qui est où, qui a envoyé sa selftape. <RafraichirAuto />
          </span>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge>
          {roles.length} rôle{roles.length > 1 ? "s" : ""} · {lignes.length} profil{lignes.length > 1 ? "s" : ""}
        </Badge>
        <Badge tone="turquoise">🎥 {recues} selftape{recues > 1 ? "s" : ""} reçue{recues > 1 ? "s" : ""}</Badge>
        <Badge tone="yellow">
          ⏳ {attendues.length} selftape{attendues.length > 1 ? "s" : ""} pas encore reçue{attendues.length > 1 ? "s" : ""}
        </Badge>
        {ETAPES.filter((e) => e.cle === "valide" || e.cle === "confirme").map((e) => (
          <Badge key={e.cle} tone={e.cle === "confirme" ? "confirme" : "default"}>
            {totalEtape(e.cle)} {e.titre}
          </Badge>
        ))}
      </div>

      {roles.length === 0 ? (
        <p className="rounded-2xl border border-border-strong px-4 py-10 text-center text-text-muted">
          Aucun rôle dans ce casting pour l&apos;instant.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border-strong bg-ink">
          <table className="border-collapse text-sm" style={{ tableLayout: "fixed", width: largeurTotale }}>
            <colgroup>
              <col style={{ width: PREMIERE_COLONNE_PX }} />
              {ETAPES.map((e) => (
                <col key={e.cle} style={{ width: largeur(e.cle) }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-ink-raised px-4 py-3 text-left align-bottom">Rôle</th>
                {ETAPES.map((e) => (
                  <th key={e.cle} title={e.aide} className="border-l border-border bg-ink-raised px-2 py-3 text-center align-bottom">
                    <span className="block text-xs font-semibold text-text">{e.titre}</span>
                    <span className="block text-[10px] text-text-muted">{totalEtape(e.cle)} au total</span>
                  </th>
                ))}
              </tr>
            </thead>
            {categories.map(({ c, roles: rolesCategorie }) => (
              <tbody key={c}>
                {categories.length > 1 && (
                  <tr className="border-t border-border-strong">
                    <th
                      colSpan={ETAPES.length + 1}
                      className="sticky left-0 bg-ink-raised-2 px-4 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-text"
                    >
                      {TITRE_CATEGORIE[c]} · {rolesCategorie.length}
                    </th>
                  </tr>
                )}
                {rolesCategorie.map((role) => {
                  const profils = parRole.get(role.id) ?? [];
                  const enSelftape = profils.filter((p) => (p.mode ?? "selftape") === "selftape");
                  const recuesRole = enSelftape.filter((p) => p.submitted_at).length;
                  const aRappeler = profils.filter((p) => attendSelftape(p) && !horsEquipe(p));
                  const close = dateLimitePassee(role.date_limite_envoi);
                  return (
                    <tr key={role.id} className="border-t border-border">
                      <td className="sticky left-0 z-10 bg-ink px-4 py-3 align-top">
                        <Link href={`/casting?cat=${role.categorie_cachet ?? "role"}`} className="font-semibold hover:underline">
                          {role.nom}
                        </Link>
                        <div className="mt-0.5 text-xs text-text-muted">
                          {profils.length} profil{profils.length > 1 ? "s" : ""}
                          {enSelftape.length > 0 && ` · 🎥 ${recuesRole}/${enSelftape.length} selftape${enSelftape.length > 1 ? "s" : ""}`}
                        </div>
                        {role.date_limite_envoi && (
                          <div className="text-xs text-text-muted">
                            {close ? `Envoi clos depuis le ${formatDateShort(role.date_limite_envoi)}` : `Envoi avant le ${formatDateShort(role.date_limite_envoi)}`}
                          </div>
                        )}
                        {aRappeler.length > 0 && (
                          <div className="mt-2">
                            <RappelSelftape
                              role={{ id: role.id, nom: role.nom, dateLimite: role.date_limite_envoi }}
                              personnes={aRappeler.map((p) => ({
                                entryId: p.id,
                                nom: nomComplet(p.figurants),
                                joignable: !!(p.figurants?.email || p.figurants?.agent_email),
                                viaAgent: !p.figurants?.email && !!p.figurants?.agent_email,
                                rappelLe: p.rappel_selftape_le,
                                rappels: p.rappels_selftape ?? 0,
                                ouvertJusquau: dateLimiteEffective(role.date_limite_envoi, p.date_limite_perso),
                              }))}
                            />
                          </div>
                        )}
                      </td>
                      {ETAPES.map((e) => {
                        const dedans = cases.get(cle(role.id, e.cle)) ?? [];
                        return (
                          <td key={e.cle} className="border-l border-border px-1.5 py-2 align-top">
                            {dedans.length > 0 && <div className="mb-1 text-center text-[11px] font-semibold text-text">{dedans.length}</div>}
                            <div className="flex flex-wrap justify-center gap-1.5">
                              {dedans.map((p) => {
                                const portrait = pickPortrait(photos.get(p.figurant_id), projetId);
                                const rappel = p.rappel_selftape_le && !p.submitted_at;
                                const nom = nomComplet(p.figurants);
                                const details = [
                                  nom,
                                  p.submitted_at ? `selftape reçue le ${formatDayMonth(p.submitted_at)}` : null,
                                  rappel ? `rappel le ${formatDayMonth(p.rappel_selftape_le!)}${(p.rappels_selftape ?? 0) > 1 ? ` (${p.rappels_selftape} rappels)` : ""}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ");
                                return (
                                  <Link
                                    key={p.id}
                                    href={`/casting?profil=${p.figurant_id}`}
                                    title={details}
                                    className="flex w-10 shrink-0 flex-col items-center gap-0.5 rounded-md hover:bg-ink-raised-2"
                                  >
                                    <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-border-strong bg-ink-raised-2">
                                      {portrait?.url ? (
                                        <Image src={portrait.url} alt="" fill sizes="36px" className="object-cover" />
                                      ) : (
                                        <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-text-muted">
                                          {(p.figurants?.prenom ?? "?").slice(0, 1).toUpperCase()}
                                        </span>
                                      )}
                                    </span>
                                    <span className="w-full truncate text-center text-[9px] leading-tight text-text">
                                      {formatPrenom(p.figurants?.prenom) || "—"}
                                    </span>
                                    {p.submitted_at && <span className="text-[9px] leading-tight text-text-muted">🎥 reçue</span>}
                                    {rappel && <span className="text-[9px] leading-tight text-text-muted">🔔 {formatDayMonth(p.rappel_selftape_le!)}</span>}
                                  </Link>
                                );
                              })}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <p className="text-xs text-text-muted">
        Survole une photo pour le nom complet ; un clic ouvre la personne dans le Casting. Les colonnes regroupent les
        statuts : survole un titre pour voir lesquels.
      </p>
    </div>
  );
}
