import Link from "next/link";
import { hasSectionAccess } from "@/lib/auth/sections";
import {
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
import { getCurrentProfile, getAccessibleProjetIds, idsOrNone } from "@/lib/auth/session";
import { projetNomPublic, type Projet } from "@/lib/projets/types";
import { aujourdhuiIsoParis, formatDateShort } from "@/lib/format-date";
import { chargerCartesProjets } from "@/lib/projets/cartes";
import { CarteProjet } from "@/components/projets/grille-projets";
import { VignetteProjet } from "@/components/projets/visuel-projet";
import { dansCombien, tuileDate } from "@/lib/accueil/tableau";
import { projetsEnCours } from "@/lib/projets/rangement";
import { cn } from "@/lib/cn";
import { AccueilPublic } from "@/components/accueil/accueil-public";
import { ToutMarquerLu } from "@/components/accueil/tout-marquer-lu";
import { getNotificationsPanel } from "@/lib/notifications/actions";
import type { NotificationGroup, NotificationType } from "@/lib/notifications/types";
import { formatDelai } from "@/lib/format-date";

import { ButtonLink } from "@/components/ui/button";
import { ChiffreDefilant } from "@/components/ui/chiffre-defilant";
export const dynamic = "force-dynamic";

export const metadata = { title: "Booking Extras — casting rôles et figuration" };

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
  const today = aujourdhuiIsoParis();

  // Tous les projets non archivés : les « en cours » ont leur carte, les autres prêtent leur image aux annonces.
  let projetsQuery = supabase.from("projets").select("*").eq("archive", false);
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
    projetsQuery.returns<Projet[]>(),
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
  // Mêmes cartes que la page Projets (image, moment du tournage, chiffres, accès directs), en plus petit : une rangée de quatre.
  const NB_PROJETS = 4;
  const cartes = await chargerCartesProjets(supabase, projets ?? [], today);
  const carteParId = new Map(cartes.map((c) => [c.id, c]));
  const { visibles: projetsVisibles, caches: projetsCaches } = projetsEnCours(cartes, today, NB_PROJETS);
  const nbProjetsEnCours = projetsVisibles.length + projetsCaches;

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

  const CARTE = "carte-survol carte-cascade flex items-center gap-3 rounded-2xl border-2 border-border-strong bg-ink p-3 shadow-sm";
  const PASTILLE = "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold";
  const VIDE = "rounded-2xl border border-border bg-ink-raised px-5 py-4 text-sm text-text-muted";
  const rang = (i: number) => ({ "--rang": Math.min(i, 8) }) as React.CSSProperties;
  // Même intertitre que les pages Projets, Équipe, Modèles : titre en noir, nombre en pastille, trait dessous.
  const titre = (texte: string, n: number | null, droite?: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border-strong pb-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-bold text-text">{texte}</h2>
        {n !== null && <span className="rounded-full bg-text px-2.5 py-0.5 text-xs font-bold text-ink">{n}</span>}
      </div>
      {droite}
    </div>
  );

  return (
    <div className="flex flex-col gap-7">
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

      {/* Sur écran étroit, les raccourcis passent tout en bas (order-last) ; sur grand écran, ils restent en haut. */}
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

      <section className="flex flex-col gap-4" aria-label="Projets en cours">
        {titre(
          "🎬 Projets en cours",
          nbProjetsEnCours,
          <ButtonLink variant="secondary" taille="petit" href="/projets">
            Tous les projets →
          </ButtonLink>
        )}
        {nbProjetsEnCours === 0 ? (
          <div className={cn(VIDE, "flex flex-wrap items-center justify-between gap-3")}>
            <span>Aucun projet en cours.</span>
            <ButtonLink taille="petit" href="/projets/nouveau">
              ＋ Nouveau projet
            </ButtonLink>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {projetsVisibles.map((p, i) => (
              <CarteProjet key={p.id} projet={p} moment={p.moment} libelleMoment={p.libelleMoment} rang={i} compacte />
            ))}
          </div>
        )}
        {projetsCaches > 0 && (
          <ButtonLink variant="ghost" taille="petit" className="self-start" href="/projets">
            Voir les {projetsCaches} autre{projetsCaches > 1 ? "s" : ""} projet{projetsCaches > 1 ? "s" : ""} en cours →
          </ButtonLink>
        )}
      </section>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-3">
        <div className="flex flex-col gap-7 lg:col-span-2">
          <section className="flex flex-col gap-4" aria-label="Annonces en cours">
            {titre(
              "📣 Annonces en cours",
              annoncesToutes.length,
              <ButtonLink variant="secondary" taille="petit" href="/annonces">
                Toutes les annonces →
              </ButtonLink>
            )}
            {annonces.length === 0 ? (
              <p className={VIDE}>Aucune annonce ouverte pour l&apos;instant.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {annonces.map((a, i) => {
                  const total = candidatureCounts.get(a.id) ?? 0;
                  const aTrier = aTrierParAnnonce.get(a.id) ?? 0;
                  const carte = carteParId.get(a.projet_id);
                  const nomProjet = projetNomPublic(a.projets, "Projet confidentiel");
                  return (
                    <Link key={a.id} href={`/candidatures?annonce_id=${a.id}`} className={CARTE} style={rang(i)}>
                      <VignetteProjet nom={nomProjet} image={carte?.image ?? null} couleur={carte?.couleur ?? null} className="h-14 w-14" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-text">{a.titre}</p>
                        <p className="truncate text-xs text-text-muted">
                          {nomProjet}
                          {a.date_recherchee ? ` · ${formatDateShort(a.date_recherchee)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn(PASTILLE, total > 0 ? "bg-turquoise text-white" : "bg-ink-raised-2 text-text-muted")}>
                          <ChiffreDefilant n={total} /> candidature{total > 1 ? "s" : ""}
                        </span>
                        {aTrier > 0 && (
                          <span className={cn(PASTILLE, "bg-coral text-ink")}>
                            <ChiffreDefilant n={aTrier} /> à trier
                          </span>
                        )}
                        {a.en_ligne === false && <span className={cn(PASTILLE, "bg-[#fde047] text-[#3f2d00]")}>🙈 Masquée</span>}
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
          </section>

          <section className="flex flex-col gap-4" aria-label="Prochains tournages">
            {titre("📅 Prochains tournages", journees.length)}
            {journees.length === 0 ? (
              <p className={VIDE}>Aucune journée à venir.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {journees.map((j, i) => {
                  const etat = bookingsParJournee.get(`${j.projet_id}|${j.date}`) ?? { confirmes: 0, aConvoquer: 0 };
                  const d = tuileDate(j.date);
                  return (
                    <Link key={j.id} href={`/bookings/documents?projet_id=${j.projet_id}&date=${j.date}`} className={CARTE} style={rang(i)}>
                      <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-border-strong bg-ink-raised leading-none" aria-hidden>
                        <span className="text-[10px] font-bold uppercase text-text-muted">{d.jourSemaine}</span>
                        <span className="text-xl font-bold text-text">{d.jour}</span>
                        <span className="text-[10px] font-bold uppercase text-text-muted">{d.mois}</span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-text">{projetNomPublic(j.projets, "Projet confidentiel")}</p>
                        <p className="truncate text-xs text-text-muted">
                          {formatDateShort(j.date)} · {dansCombien(j.date, today)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={cn(PASTILLE, etat.confirmes > 0 ? "bg-turquoise text-white" : "bg-ink-raised-2 text-text-muted")}>
                          <ChiffreDefilant n={etat.confirmes} />
                          {j.total_requis ? ` / ${j.total_requis}` : ""} confirmé{etat.confirmes > 1 ? "·es" : "·e"}
                        </span>
                        {etat.aConvoquer > 0 && <span className={cn(PASTILLE, "bg-coral text-ink")}>{etat.aConvoquer} à convoquer</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Grand écran : notifications dans la colonne de gauche. Téléphone : après les annonces et les tournages. */}
        <section id="notifications" className="flex flex-col gap-4 lg:order-first" aria-label="Notifications">
          {titre("🔔 Notifications", panneau.unreadCount > 0 ? panneau.unreadCount : null, panneau.unreadCount > 0 ? <ToutMarquerLu /> : undefined)}
          {activite.length === 0 ? (
            <p className={VIDE}>Rien de nouveau pour l&apos;instant : tout est à jour.</p>
          ) : (
            <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border-2 border-border-strong bg-ink shadow-sm">
              {activite.map((g) => {
                const meta = TYPE_ACTIVITE[g.type];
                const Icone = meta.icon;
                const delai = formatDelai(g.latestAt, maintenant);
                const contenu = (
                  <>
                    <Icone size={18} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${meta.tone}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${g.nonLu ? "font-semibold text-text" : "text-text-muted"}`}>{g.titre}</span>
                      <span className="block text-xs text-text-muted">{delai === "à l'instant" ? delai : `il y a ${delai}`}</span>
                    </span>
                    {g.nonLu && <span className={cn(PASTILLE, "mt-0.5 bg-coral text-ink")}>Nouveau</span>}
                  </>
                );
                return g.lien ? (
                  <Link key={g.key} href={g.lien} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-ink-raised">
                    {contenu}
                    <ChevronRight size={16} className="mt-0.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-coral" />
                  </Link>
                ) : (
                  <div key={g.key} className="flex items-start gap-3 px-4 py-3">
                    {contenu}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
