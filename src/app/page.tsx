import Link from "next/link";
import { hasSectionAccess } from "@/lib/auth/sections";
import {
  ArrowRight,
  ChevronRight,
  Clapperboard as ClapIcon,
  MessageCircle,
  UserPlus,
  LayoutDashboard,
  Users,
  Clapperboard,
  Megaphone,
  FileText,
  BookOpen,
  Shirt,
  Share2,
  Mail,
  Calculator,
  ShieldCheck,
  UsersRound,
  BookOpenCheck,
  Video,
  type LucideIcon,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { Card, Badge } from "@/components/ui/card";
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { setCurrentProjet } from "@/lib/projet-context";
import { projetNomPublic } from "@/lib/projets/types";
import { formatDateShort } from "@/lib/format-date";
import { AccueilPublic } from "@/components/accueil/accueil-public";
import { ToutMarquerLu } from "@/components/accueil/tout-marquer-lu";
import { getNotificationsPanel } from "@/lib/notifications/actions";
import type { NotificationGroup, NotificationType } from "@/lib/notifications/types";
import { formatDelai } from "@/lib/format-date";

import { ButtonLink } from "@/components/ui/button";
import { ChiffreDefilant } from "@/components/ui/chiffre-defilant";
export const dynamic = "force-dynamic";

export const metadata = { title: "Booking Extras — casting rôles et figuration" };

type DashboardProjet = {
  id: string;
  nom: string;
  confidentiel: boolean;
  nom_code: string | null;
  lieu: string | null;
  date_debut: string | null;
  date_fin: string | null;
};

type DashboardAnnonce = {
  id: string;
  titre: string;
  lieu: string | null;
  date_recherchee: string | null;
  projet_id: string;
  en_ligne: boolean;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null; archive: boolean } | null;
};

// Prochaine journée de tournage d'un projet accessible, avec l'état de son booking.
type ProchaineJournee = {
  id: string;
  date: string;
  projet_id: string;
  total_requis: number | null;
  projets: { nom: string; confidentiel: boolean; nom_code: string | null; archive: boolean } | null;
};

const TYPE_ACTIVITE: Record<NotificationType, { icon: LucideIcon; tone: string }> = {
  candidature: { icon: FileText, tone: "text-coral" },
  reponse: { icon: MessageCircle, tone: "text-turquoise" },
  compte_cree: { icon: UserPlus, tone: "text-text" },
  casting: { icon: Video, tone: "text-yellow" },
  validation: { icon: ClapIcon, tone: "text-turquoise" },
  partage: { icon: Share2, tone: "text-coral" },
};

// Regroupements de la section « Aller à » : ce qu'on fait pour recruter, pour tourner, et les outils.
const GROUPES_SECTIONS: { titre: string; hrefs: string[] }[] = [
  { titre: "Recruter", hrefs: ["/annonces", "/candidatures", "/figurants", "/casting"] },
  { titre: "Tourner", hrefs: ["/projets", "/bookings", "/essayages", "/partage"] },
  { titre: "Outils", hrefs: ["/modeles", "/bareme", "/rgpd", "/equipe"] },
];

const SECTIONS: { label: string; href: string; description: string; icon: LucideIcon; chefOnly?: boolean }[] = [
  { label: "Base Profils", href: "/figurants", description: "Fiches figurant·es, photos, disponibilités", icon: Users },
  { label: "Projets", href: "/projets", description: "Tournages et infos production", icon: Clapperboard },
  { label: "Annonces & candidatures", href: "/annonces", description: "Publier, diffuser, trier les candidatures", icon: Megaphone },
  { label: "Candidatures", href: "/candidatures", description: "Trier, répondre, ajouter au booking", icon: FileText },
  { label: "Bookings", href: "/bookings", description: "Journées, convocations, messages", icon: BookOpen },
  { label: "Casting", href: "/casting", description: "Rôles, selftapes, lien réal", icon: Video },
  { label: "Essayages", href: "/essayages", description: "Planning essayages, mensurations", icon: Shirt },
  { label: "Partage", href: "/partage", description: "Liens publics documents & essayages", icon: Share2 },
  { label: "Modèles", href: "/modeles", description: "Modèles de messages", icon: Mail },
  { label: "Barème", href: "/bareme", description: "Cachets et majorations ACFDA", icon: Calculator },
  { label: "RGPD", href: "/rgpd", description: "Anonymisation, conformité", icon: ShieldCheck },
  { label: "Équipe", href: "/equipe", description: "Inviter des assistant·es", icon: UsersRound, chefOnly: true },
];

export default async function Home() {
  const profile = await getCurrentProfile();
  // Visiteur·se sans compte équipe : accueil public (inscription, connexion
  // candidat·e, annonces en cours).
  if (!profile) return <AccueilPublic />;
  const supabase = createAdminClient();
  const accessibleIds = profile ? await getAccessibleProjetIds(profile) : null;
  const today = new Date().toISOString().slice(0, 10);

  let projetsQuery = supabase
    .from("projets")
    .select("id, nom, confidentiel, nom_code, lieu, date_debut, date_fin")
    .eq("archive", false)
    .or(`date_fin.is.null,date_fin.gte.${today}`)
    .order("date_debut", { ascending: true, nullsFirst: false });
  if (accessibleIds !== null) projetsQuery = projetsQuery.in("id", idsOrNone(accessibleIds));

  let annoncesQuery = supabase
    .from("annonces")
    .select("id, titre, lieu, date_recherchee, projet_id, en_ligne, projets(nom, confidentiel, nom_code, archive)")
    .eq("statut", "ouverte")
    .order("date_recherchee", { ascending: true, nullsFirst: false });
  if (accessibleIds !== null) annoncesQuery = annoncesQuery.in("projet_id", idsOrNone(accessibleIds));

  let journeesQuery = supabase
    .from("journees")
    .select("id, date, projet_id, total_requis, projets(nom, confidentiel, nom_code, archive)")
    .gte("date", today)
    .order("date", { ascending: true })
    .limit(8);
  if (accessibleIds !== null) journeesQuery = journeesQuery.in("projet_id", idsOrNone(accessibleIds));

  const [{ data: projets }, { data: annoncesRaw }, { data: journeesRaw }, panneau] = await Promise.all([
    projetsQuery.returns<DashboardProjet[]>(),
    annoncesQuery.returns<DashboardAnnonce[]>(),
    journeesQuery.returns<ProchaineJournee[]>(),
    getNotificationsPanel(),
  ]);
  // Le projet peut être archivé après coup sans que l'annonce elle-même
  // change de statut — filtré ici plutôt que dans la requête (jointure
  // embarquée, plus simple à exclure côté JS qu'en syntaxe PostgREST).
  const annoncesToutes = (annoncesRaw ?? []).filter((a) => !a.projets?.archive);
  const journees = (journeesRaw ?? []).filter((j) => !j.projets?.archive).slice(0, 5);

  const annonceIds = annoncesToutes.map((a) => a.id);
  const { data: candidaturesRaw } =
    annonceIds.length > 0
      ? await fetchAll((from, to) =>
          supabase.from("candidatures").select("annonce_id, id").in("annonce_id", annonceIds).order("id").range(from, to)
        )
      : { data: [] as { annonce_id: string }[] };
  const candidatureCounts = new Map<string, number>();
  for (const c of candidaturesRaw ?? []) {
    candidatureCounts.set(c.annonce_id, (candidatureCounts.get(c.annonce_id) ?? 0) + 1);
  }
  const aTrierParAnnonce = new Map(panneau.aTrier.map((x) => [x.annonce_id, x.count]));
  // Beaucoup d'annonces ouvertes : on montre d'abord celles qui ont des candidatures à trier, puis les plus proches,
  // et seulement quelques-unes (le reste est dans la page Annonces).
  const NB_ANNONCES = 8;
  const annonces = [...annoncesToutes]
    .sort((a, b) => (aTrierParAnnonce.get(b.id) ?? 0) - (aTrierParAnnonce.get(a.id) ?? 0))
    .slice(0, NB_ANNONCES);
  const annoncesCachees = annoncesToutes.length - annonces.length;
  const NB_PROJETS = 5;
  const projetsVisibles = (projets ?? []).slice(0, NB_PROJETS);
  const projetsCaches = (projets ?? []).length - projetsVisibles.length;

  // Bookings des prochaines journées : confirmé·es et convocations pas encore parties.
  const bookingsParJournee = new Map<string, { confirmes: number; aConvoquer: number }>();
  if (journees.length > 0) {
    const { data: bookingsRaw } = await fetchAll((from, to) =>
      supabase
        .from("bookings")
        .select("id, projet_id, date, statut, convocation_envoyee")
        .in("projet_id", Array.from(new Set(journees.map((j) => j.projet_id))))
        .in("date", Array.from(new Set(journees.map((j) => j.date))))
        .order("id")
        .range(from, to)
    );
    for (const b of (bookingsRaw ?? []) as { projet_id: string; date: string; statut: string; convocation_envoyee: boolean }[]) {
      if (b.statut !== "confirmé") continue;
      const cle = `${b.projet_id}|${b.date}`;
      const cur = bookingsParJournee.get(cle) ?? { confirmes: 0, aConvoquer: 0 };
      cur.confirmes += 1;
      if (!b.convocation_envoyee) cur.aConvoquer += 1;
      bookingsParJournee.set(cle, cur);
    }
  }

  const maintenant = new Date().toISOString();
  const activite: NotificationGroup[] = [
    ...panneau.groups.filter((g) => g.nonLu),
    ...panneau.groups.filter((g) => !g.nonLu),
  ].slice(0, 10);

  const sections = SECTIONS.filter(
    (s) =>
      (s.href !== "/rgpd" || profile?.isOwner) &&
      (!s.chefOnly || profile?.role === "chef") &&
      // Annonces et Candidatures fusionnées : la tuile Candidatures ne reste que pour un compte sans Annonces.
      (s.href !== "/candidatures" || !hasSectionAccess(profile, "/annonces"))
  );
  const parHref = new Map(sections.map((s) => [s.href, s]));

  const LISTE = "flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border-strong bg-ink-raised";
  const LIGNE = "group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-ink-raised-2";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold">
            <LayoutDashboard size={28} strokeWidth={1.75} />
            Tableau de bord
          </h1>
          <p className="mt-1 text-text-muted">
            {profile?.nom ? `Bienvenue, ${profile.nom}.` : "Bienvenue sur Booking Extras."}
          </p>
        </div>
        <ButtonLink variant="ghost" taille="petit" href="/aide">
          <BookOpenCheck size={16} strokeWidth={1.75} />
          Prise en main
        </ButtonLink>
      </div>

      {/* Sur écran étroit, les notifications passent avant les raccourcis (order-last) ; sur grand écran, les raccourcis restent en haut. */}
      <div className="order-last grid grid-cols-1 gap-3 md:order-none md:grid-cols-3">
        {GROUPES_SECTIONS.map((g) => (
          <div key={g.titre} className="flex flex-col gap-1.5 rounded-2xl border border-border bg-ink-raised/60 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{g.titre}</p>
            <div className="grid grid-cols-2 gap-2">
              {g.hrefs
                .map((h) => parHref.get(h))
                .filter((x): x is NonNullable<typeof x> => !!x)
                .map((x) => (
                  <Link
                    key={x.href}
                    href={x.href}
                    title={x.description}
                    className="group flex items-center gap-2 rounded-xl border border-border-strong bg-ink-raised px-2.5 py-2 text-sm font-medium shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-coral hover:shadow-md active:translate-y-0"
                  >
                    <x.icon size={17} strokeWidth={1.75} className="shrink-0 text-coral" />
                    <span className="truncate">{x.label}</span>
                  </Link>
                ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex flex-col gap-5 md:col-span-2">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl font-semibold">
              Annonces en cours{annoncesToutes.length > NB_ANNONCES ? ` (${annoncesToutes.length})` : ""}
            </h2>
            {annonces.length === 0 ? (
              <Card>
                <p className="text-sm text-text-muted">Aucune annonce ouverte pour l&apos;instant.</p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {annonces.map((a) => {
                  const total = candidatureCounts.get(a.id) ?? 0;
                  const aTrier = aTrierParAnnonce.get(a.id) ?? 0;
                  return (
                    <Link
                      key={a.id}
                      href={`/candidatures?annonce_id=${a.id}`}
                      className="group flex items-start justify-between gap-3 rounded-2xl border border-border-strong bg-ink-raised px-4 py-3.5 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-coral hover:shadow-md"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold">{a.titre}</p>
                        <p className="truncate text-xs text-text-muted">
                          {projetNomPublic(a.projets, "Projet confidentiel")}
                          {a.date_recherchee ? ` · ${formatDateShort(a.date_recherchee)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <Badge tone="turquoise">
                          <span>
                            <ChiffreDefilant n={total} /> candidature{total > 1 ? "s" : ""}
                          </span>
                        </Badge>
                        {aTrier > 0 && (
                          <span className="text-xs text-coral">
                            <ChiffreDefilant n={aTrier} /> à trier
                          </span>
                        )}
                        {a.en_ligne === false && <span className="text-xs font-medium text-yellow">🙈 Masquée</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
            {annoncesCachees > 0 && (
              <ButtonLink variant="ghost" taille="petit" className="self-start" href="/annonces">
                Voir les {annoncesCachees} autre{annoncesCachees > 1 ? "s" : ""} annonce{annoncesCachees > 1 ? "s" : ""} →
              </ButtonLink>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Prochains tournages</h2>
            {journees.length === 0 ? (
              <Card>
                <p className="text-sm text-text-muted">Aucune journée à venir.</p>
              </Card>
            ) : (
              <div className={LISTE}>
                {journees.map((j) => {
                  const etat = bookingsParJournee.get(`${j.projet_id}|${j.date}`) ?? { confirmes: 0, aConvoquer: 0 };
                  return (
                    <Link key={j.id} href={`/bookings/documents?projet_id=${j.projet_id}&date=${j.date}`} className={LIGNE}>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{projetNomPublic(j.projets, "Projet confidentiel")}</p>
                        <p className="text-xs text-text-muted">{formatDateShort(j.date)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <Badge tone="turquoise">
                          <span>
                            <ChiffreDefilant n={etat.confirmes} />
                            {j.total_requis ? ` / ${j.total_requis}` : ""} confirmé{etat.confirmes > 1 ? "·es" : "·e"}
                          </span>
                        </Badge>
                        {etat.aConvoquer > 0 && <span className="text-xs text-coral">{etat.aConvoquer} à convoquer</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        {/* Grand écran : colonne de gauche (notifications puis projets). Téléphone : le conteneur s'efface (contents) et l'ordre est annonces, tournages, projets, notifications. */}
        <div className="contents md:order-first md:flex md:flex-col md:gap-5">
          <div className="order-2 flex flex-col gap-2 md:order-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Notifications</h2>
              {panneau.unreadCount > 0 && <Badge tone="coral" className="whitespace-nowrap">{panneau.unreadCount} non lue{panneau.unreadCount > 1 ? "s" : ""}</Badge>}
            </div>
            {panneau.unreadCount > 0 && <ToutMarquerLu />}
          </div>
          {activite.length === 0 ? (
            <Card>
              <p className="text-sm text-text-muted">Rien de nouveau pour l&apos;instant : tout est à jour.</p>
            </Card>
          ) : (
            <div className={LISTE}>
              {activite.map((g) => {
                const meta = TYPE_ACTIVITE[g.type];
                const Icone = meta.icon;
                const delai = formatDelai(g.latestAt, maintenant);
                const contenu = (
                  <>
                    <Icone size={18} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${meta.tone}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${g.nonLu ? "font-medium" : "text-text-muted"}`}>{g.titre}</span>
                      <span className="block text-xs text-text-muted">{delai === "à l'instant" ? delai : `il y a ${delai}`}</span>
                    </span>
                    {g.nonLu && <span aria-label="Non lu" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-coral" />}
                  </>
                );
                return g.lien ? (
                  <Link key={g.key} href={g.lien} className="group flex items-start gap-3 px-3 py-2.5 transition-colors hover:bg-ink-raised-2">
                    {contenu}
                    <ChevronRight size={16} className="mt-0.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-coral" />
                  </Link>
                ) : (
                  <div key={g.key} className="flex items-start gap-3 px-3 py-2.5">
                    {contenu}
                  </div>
                );
              })}
            </div>
          )}
          </div>

          <div className="order-1 flex flex-col gap-2 md:order-none">
            <h2 className="text-lg font-semibold">Projets en cours</h2>
            {(projets ?? []).length === 0 ? (
              <Card>
                <p className="text-sm text-text-muted">
                  Aucun projet en cours.{" "}
                  <Link href="/projets/nouveau" className="text-coral hover:underline">
                    Créer un projet
                  </Link>
                </p>
              </Card>
            ) : (
              <div className={LISTE}>
                {projetsVisibles.map((p) => (
                  <form key={p.id} action={setCurrentProjet.bind(null, p.id, "/bookings")}>
                    <button type="submit" className={`${LIGNE} w-full text-left`}>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{projetNomPublic(p)}</span>
                          {p.confidentiel && <Badge tone="coral">Confidentiel</Badge>}
                        </span>
                        <span className="block truncate text-xs text-text-muted">
                          {p.date_debut
                            ? `${formatDateShort(p.date_debut)}${p.date_fin ? ` → ${formatDateShort(p.date_fin)}` : ""}`
                            : "Dates à définir"}
                          {p.lieu ? ` · ${p.lieu}` : ""}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-coral px-3 py-1 text-xs font-semibold text-ink transition-colors group-hover:bg-coral-hover">
                        Booking
                        <ArrowRight size={13} />
                      </span>
                    </button>
                  </form>
                ))}
              </div>
            )}
            {projetsCaches > 0 && (
              <ButtonLink variant="ghost" taille="petit" className="self-start" href="/projets">
                Voir les {projetsCaches} autre{projetsCaches > 1 ? "s" : ""} projet{projetsCaches > 1 ? "s" : ""} →
              </ButtonLink>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
