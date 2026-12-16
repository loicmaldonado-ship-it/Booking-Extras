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
import { getCastingOnglets, getCastingRoles } from "@/lib/casting/data";
import type { CategorieCachet } from "@/lib/casting/types";
import type { BookingStatut } from "@/lib/bookings/types";
import { attendSelftape, etatSelftape, ORDRE_COLONNES, PARTIES_ROLE, partieRole } from "@/lib/casting/vue-globale";
import { castingStatutLabel, castingStatutTone, formatTournageLabel } from "@/lib/casting/types";
import { dateLimiteEffective, dateLimitePassee } from "@/lib/casting/date-limite";
import { getPhotosByFigurantId, pickPortrait } from "@/lib/documents/data";
import Image from "@/components/ui/image";
import { nomComplet, trierParNom } from "@/lib/noms";
import { formatDateShort, formatDayMonth } from "@/lib/format-date";
import { RafraichirAuto, RappelSelftape } from "@/components/casting/vue-globale-client";
import { LigneProfil, ListeRole, PartieListe } from "@/components/casting/vue-globale-fiche";
import { SelectionVueGlobale } from "@/components/casting/vue-globale-selection";
import { RechercheVueGlobale, SiTrouve, type IndexRole } from "@/components/casting/vue-globale-recherche";

export const dynamic = "force-dynamic";

// Vue globale du Casting (16/12/2026, demande de Loïc : « pas comme la vue globale de Booking, plus rangé, par ligne »).
// Un bloc par rôle : en tête le nombre de profils, les selftapes (reçues, pas reçues, à relancer) et le compte par statut ;
// dessous, une ligne par personne : photo, nom, statut, selftape. La page se met à jour toute seule (30 s).

type Ligne = {
  id: string;
  role_id: string;
  figurant_id: string;
  statut: BookingStatut;
  mode: string | null;
  visible_partage: boolean | null;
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

type ToneBadge = Parameters<typeof Badge>[0]["tone"];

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

  const [{ data: projet }, roles, onglets, { data: lignes }] = await Promise.all([
    supabase.from("projets").select("nom").eq("id", projetId).single(),
    getCastingRoles(projetId),
    getCastingOnglets(projetId),
    // Tout le projet : au-delà de 1000 profils dans le casting, une lecture simple serait tronquée en silence.
    fetchAll<Ligne>((from, to) =>
      supabase
        .from("casting_entries")
        .select(
          "id, role_id, figurant_id, statut, mode, visible_partage, submitted_at, date_limite_perso, rappel_selftape_le, rappels_selftape, figurants(prenom, nom, email, agent_email, est_comedien, comedien_pool_id)"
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
  // Dans un rôle : par statut (du début à la fin du casting), puis par ordre alphabétique (déjà trié).
  const rang = (st: BookingStatut) => {
    const i = ORDRE_COLONNES.indexOf(st);
    return i === -1 ? ORDRE_COLONNES.length : i;
  };
  const recues = lignes.filter((l) => etatSelftape(l) === "recue").length;
  const pasRecues = lignes.filter((l) => etatSelftape(l) === "pas_recue").length;
  const aRelancerTotal = lignes.filter((l) => attendSelftape(l) && !horsEquipe(l)).length;
  // Onglets (catégorie + onglet du classeur) et recherche par nom de profil ou de rôle : ce que chaque rôle contient.
  const indexDe = (r: { id: string; nom: string; categorie_cachet: CategorieCachet | null; onglet_id: string | null }): IndexRole => ({
    role: r.nom,
    personnes: (parRole.get(r.id) ?? []).map((l) => ({ nom: nomComplet(l.figurants), etat: etatSelftape(l), reel: !!l.visible_partage })),
    categorie: r.categorie_cachet ?? "role",
    ongletId: r.onglet_id,
  });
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
            Rôle par rôle : qui est dedans, où en est chaque personne, qui a envoyé sa selftape. <RafraichirAuto />
          </span>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge>
          {roles.length} rôle{roles.length > 1 ? "s" : ""} · {lignes.length} profil{lignes.length > 1 ? "s" : ""}
        </Badge>
        <Badge tone="turquoise">🎥 {recues} selftape{recues > 1 ? "s" : ""} reçue{recues > 1 ? "s" : ""}</Badge>
        <Badge tone="yellow">⏳ {pasRecues} pas encore reçue{pasRecues > 1 ? "s" : ""}</Badge>
        <Badge>🔔 {aRelancerTotal} à relancer</Badge>
      </div>

      {roles.length === 0 && (
        <p className="rounded-2xl border border-border-strong px-4 py-10 text-center text-text-muted">
          Aucun rôle dans ce casting pour l&apos;instant.
        </p>
      )}

      <SelectionVueGlobale>
      <RechercheVueGlobale index={roles.map(indexDe)} onglets={onglets.map((o) => ({ id: o.id, nom: o.nom }))}>
      {categories.map(({ c, roles: rolesCategorie }) => (
        <SiTrouve key={c} index={rolesCategorie.map(indexDe)}>
        <section className="flex flex-col gap-4">
          {categories.length > 1 && (
            <h2 className="text-sm font-semibold uppercase tracking-wide text-text">
              {/* Sans nombre : l'onglet ouvert peut n'en montrer qu'une partie (le nombre est sur les onglets). */}
              {TITRE_CATEGORIE[c]}
            </h2>
          )}
          {rolesCategorie.map((role) => {
            // Par partie (lien réal, selftape reçue, pas reçue, présentiel), puis par statut, puis par nom (déjà trié) :
            // l'ordre de la liste, que suivent aussi les flèches de la fiche.
            const ordrePartie = (p: Ligne) => PARTIES_ROLE.findIndex((x) => x.value === partieRole(p));
            const profils = [...(parRole.get(role.id) ?? [])].sort(
              (x, y) => ordrePartie(x) - ordrePartie(y) || rang(x.statut) - rang(y.statut)
            );
            const recuesRole = profils.filter((p) => etatSelftape(p) === "recue").length;
            const pasRecuesRole = profils.filter((p) => etatSelftape(p) === "pas_recue").length;
            const presentielRole = profils.filter((p) => etatSelftape(p) === "presentiel").length;
            const aRappeler = profils.filter((p) => attendSelftape(p) && !horsEquipe(p));
            const dejaRelances = aRappeler.filter((p) => p.rappel_selftape_le).length;
            const close = dateLimitePassee(role.date_limite_envoi);
            const statuts = [...new Set(profils.map((p) => p.statut))];
            return (
              <SiTrouve key={role.id} index={[indexDe(role)]}>
              <article className="flex flex-col gap-3 rounded-2xl border border-border-strong bg-ink p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <Link href={`/casting?cat=${role.categorie_cachet ?? "role"}`} className="text-lg font-semibold hover:underline">
                      {role.nom}
                    </Link>
                    {/* Date de tournage du rôle (16/12/2026, demande de Loïc). */}
                    <span className="text-sm font-semibold text-text">
                      🎬 {formatTournageLabel(role.date_tournage, role.date_tournage_fin) ?? "Date de tournage non définie"}
                    </span>
                    <span className="text-sm text-text">
                      {profils.length} profil{profils.length > 1 ? "s" : ""} dans le rôle
                      {role.date_limite_envoi &&
                        ` · ${close ? `envoi clos depuis le ${formatDateShort(role.date_limite_envoi)}` : `envoi avant le ${formatDateShort(role.date_limite_envoi)}`}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span>
                      🎥 <strong>{recuesRole}</strong> reçue{recuesRole > 1 ? "s" : ""}
                    </span>
                    <span>
                      ⏳ <strong>{pasRecuesRole}</strong> pas reçue{pasRecuesRole > 1 ? "s" : ""}
                      {pasRecuesRole > 0 &&
                        (aRappeler.length === 0
                          ? " · personne à relancer"
                          : ` · ${aRappeler.length} à relancer${dejaRelances > 0 ? ` (${dejaRelances} déjà relancé·e${dejaRelances > 1 ? "s" : ""})` : ""}`)}
                    </span>
                    {presentielRole > 0 && <span>📅 {presentielRole} en présentiel</span>}
                    {aRappeler.length > 0 && (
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
                    )}
                  </div>
                </div>

                {statuts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    {statuts.map((st) => (
                      <Badge key={st} tone={castingStatutTone(st) as ToneBadge}>
                        {castingStatutLabel(st)} : {profils.filter((p) => p.statut === st).length}
                      </Badge>
                    ))}
                  </div>
                )}

                {profils.length > 0 && (
                  <details open className="group">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-border-strong px-3 py-1 text-sm font-semibold hover:border-text [&::-webkit-details-marker]:hidden">
                      <span className="group-open:hidden">Voir les {profils.length} profils ▾</span>
                      <span className="hidden group-open:inline">Replier la liste ▴</span>
                    </summary>
                    {/* La liste du rôle, dans l'ordre affiché : les flèches de la fiche passent d'une personne à l'autre. */}
                    <ListeRole
                      roleId={role.id}
                      personnes={profils.map((p) => ({
                        entryId: p.id,
                        nom: nomComplet(p.figurants) || "—",
                        etat: etatSelftape(p),
                        reel: !!p.visible_partage,
                      }))}
                    >
                    {PARTIES_ROLE.map(({ value, titre }) => {
                      const dansPartie = profils.filter((p) => partieRole(p) === value);
                      if (dansPartie.length === 0) return null;
                      return (
                        <PartieListe key={value} titre={titre} personnes={dansPartie.map((p) => ({ entryId: p.id, nom: nomComplet(p.figurants) || "—" }))}>
                    <ul className="mt-1 grid gap-x-6 gap-y-1 lg:grid-cols-2">
                      {dansPartie.map((p) => {
                        const portrait = pickPortrait(photos.get(p.figurant_id), projetId);
                        const etat = etatSelftape(p);
                        const rappel = p.rappel_selftape_le && !p.submitted_at;
                        return (
                            <LigneProfil
                              key={p.id}
                              entryId={p.id}
                              nom={nomComplet(p.figurants) || "—"}
                              etat={etat}
                              reel={!!p.visible_partage}
                            >
                              <span className="relative h-9 w-9 overflow-hidden rounded-full border border-border-strong bg-ink-raised-2">
                                {portrait?.url ? (
                                  <Image src={portrait.url} alt="" fill sizes="36px" className="object-cover" />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center text-[11px] font-semibold text-text-muted">
                                    {(p.figurants?.prenom ?? "?").slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                              </span>
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate font-medium">{nomComplet(p.figurants) || "—"}</span>
                                <span className="truncate text-xs text-text-muted">
                                  {etat === "recue"
                                    ? `🎥 selftape reçue le ${formatDayMonth(p.submitted_at!)}`
                                    : etat === "presentiel"
                                      ? "📅 en présentiel"
                                      : rappel
                                        ? `⏳ pas reçue · 🔔 relancé·e le ${formatDayMonth(p.rappel_selftape_le!)}`
                                        : "⏳ selftape pas reçue"}
                                </span>
                              </span>
                              <Badge tone={castingStatutTone(p.statut) as ToneBadge}>{castingStatutLabel(p.statut)}</Badge>
                            </LigneProfil>
                        );
                      })}
                    </ul>
                        </PartieListe>
                      );
                    })}
                    </ListeRole>
                  </details>
                )}
              </article>
              </SiTrouve>
            );
          })}
        </section>
        </SiTrouve>
      ))}
      </RechercheVueGlobale>
      </SelectionVueGlobale>
    </div>
  );
}
