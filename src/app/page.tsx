import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Bell,
  CalendarDays,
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
import { getNotificationsPanel } from "@/lib/notifications/actions";
import type { NotificationGroup, NotificationType } from "@/lib/notifications/types";
import { formatDelai } from "@/lib/format-date";

export const dynamic = "force-dynamic";

export const metadata = { title: "Booking Extras — casting rôles, silhouettes et figuration" };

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

// Style « console portable » des grands boutons : gros contour noir, ombre pleine dessous qui s'écrase au clic
// (le bouton s'enfonce), bulle ronde magenta façon boutons A/B, chiffres sur écran vert pâle façon LCD.
const BOUTON_CARTE =
  "group flex items-center gap-3 rounded-2xl border-[3px] border-text bg-ink-raised px-4 py-3 shadow-[0_5px_0_0_var(--color-text)] transition-all duration-100 hover:bg-ink-raised-2 active:translate-y-[5px] active:shadow-[0_0_0_0_var(--color-text)]";
const BULLE_AB =
  "flex shrink-0 items-center justify-center rounded-full border-[3px] border-text bg-[#9b2161] text-white shadow-[inset_0_-4px_0_rgba(0,0,0,0.28)]";
const ECRAN_LCD =
  "rounded-lg border-[3px] border-text bg-[#c7d29b] px-3 py-0.5 font-mono text-3xl font-bold leading-tight text-[#2c3a26] shadow-[inset_2px_2px_0_rgba(0,0,0,0.18)]";

const SECTIONS: { label: string; href: string; description: string; icon: LucideIcon; chefOnly?: boolean }[] = [
  { label: "Base Profils", href: "/figurants", description: "Fiches figurant·es, photos, disponibilités", icon: Users },
  { label: "Projets", href: "/projets", description: "Tournages et infos production", icon: Clapperboard },
  { label: "Annonces", href: "/annonces", description: "Offres publiées, candidatures reçues", icon: Megaphone },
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
    .select("id, titre, lieu, date_recherchee, projet_id, projets(nom, confidentiel, nom_code, archive)")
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
  const annonces = (annoncesRaw ?? []).filter((a) => !a.projets?.archive);
  const journees = (journeesRaw ?? []).filter((j) => !j.projets?.archive).slice(0, 5);

  const annonceIds = (annonces ?? []).map((a) => a.id);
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
  const totalATrier = panneau.aTrier.reduce((n, x) => n + x.count, 0);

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
  const aConvoquer = journees.reduce((n, j) => n + (bookingsParJournee.get(`${j.projet_id}|${j.date}`)?.aConvoquer ?? 0), 0);

  const maintenant = new Date().toISOString();
  const activite: NotificationGroup[] = [
    ...panneau.groups.filter((g) => g.nonLu),
    ...panneau.groups.filter((g) => !g.nonLu),
  ].slice(0, 8);

  const sections = SECTIONS.filter((s) => (s.href !== "/rgpd" || profile?.isOwner) && (!s.chefOnly || profile?.role === "chef"));
  const parHref = new Map(sections.map((s) => [s.href, s]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-semibold">
            <LayoutDashboard size={28} strokeWidth={1.75} />
            Tableau de bord
          </h1>
          <p className="mt-2 text-text-muted">
            {profile?.nom ? `Bienvenue, ${profile.nom}.` : "Bienvenue sur Booking Extras."}
          </p>
        </div>
        <Link href="/aide" className="flex items-center gap-1.5 text-sm font-medium text-coral hover:underline">
          <BookOpenCheck size={16} strokeWidth={1.75} />
          Prise en main
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 pb-1 sm:grid-cols-3">
        <Link href="/candidatures" className={BOUTON_CARTE}>
          <span className={`${BULLE_AB} h-12 w-12`}>
            <FileText size={22} strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`inline-block ${ECRAN_LCD}`}>{totalATrier}</span>
            <span className="mt-1.5 block text-sm font-semibold">candidature{totalATrier > 1 ? "s" : ""} à trier</span>
          </span>
          <ArrowRight size={20} strokeWidth={2.5} className="shrink-0 transition-transform group-hover:translate-x-1" />
        </Link>
        <Link href="/bookings" className={BOUTON_CARTE}>
          <span className={`${BULLE_AB} h-12 w-12`}>
            <CalendarDays size={22} strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`inline-block ${ECRAN_LCD}`}>{aConvoquer}</span>
            <span className="mt-1.5 block text-sm font-semibold">convocation{aConvoquer > 1 ? "s" : ""} à envoyer</span>
          </span>
          <ArrowRight size={20} strokeWidth={2.5} className="shrink-0 transition-transform group-hover:translate-x-1" />
        </Link>
        <div className="flex items-center gap-3 rounded-2xl border-[3px] border-border-strong bg-ink-raised px-4 py-3">
          <span className={`${BULLE_AB} h-12 w-12 opacity-60`}>
            <Bell size={22} strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`inline-block ${ECRAN_LCD}`}>{panneau.unreadCount}</span>
            <span className="mt-1.5 block text-sm font-semibold">nouveauté{panneau.unreadCount > 1 ? "s" : ""} non lue{panneau.unreadCount > 1 ? "s" : ""}</span>
            <span className="block text-xs text-text-muted">à retrouver dans la cloche en haut</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="flex flex-col gap-3 lg:col-span-3">
          <h2 className="text-lg font-semibold">Activité récente</h2>
          {activite.length === 0 ? (
            <Card>
              <p className="text-sm text-text-muted">Rien de nouveau pour l&apos;instant.</p>
            </Card>
          ) : (
            <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-ink-raised">
              {activite.map((g) => {
                const meta = TYPE_ACTIVITE[g.type];
                const Icone = meta.icon;
                const contenu = (
                  <>
                    <Icone size={18} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${meta.tone}`} />
                    <span className={`min-w-0 flex-1 text-sm ${g.nonLu ? "font-medium" : "text-text-muted"}`}>{g.titre}</span>
                    {g.nonLu && <span aria-label="Non lu" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-coral" />}
                    <span className="shrink-0 text-xs text-text-muted">{formatDelai(g.latestAt, maintenant) === "à l'instant" ? "à l'instant" : `il y a ${formatDelai(g.latestAt, maintenant)}`}</span>
                  </>
                );
                return g.lien ? (
                  <Link key={g.key} href={g.lien} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-ink-raised-2">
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
        </div>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Prochains tournages</h2>
            {journees.length === 0 ? (
              <Card>
                <p className="text-sm text-text-muted">Aucune journée à venir.</p>
              </Card>
            ) : (
              <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-ink-raised">
                {journees.map((j) => {
                  const etat = bookingsParJournee.get(`${j.projet_id}|${j.date}`) ?? { confirmes: 0, aConvoquer: 0 };
                  return (
                    <Link
                      key={j.id}
                      href={`/bookings/documents?projet_id=${j.projet_id}&date=${j.date}`}
                      className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-ink-raised-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{projetNomPublic(j.projets, "Projet confidentiel")}</p>
                        <p className="text-xs text-text-muted">{formatDateShort(j.date)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge tone="turquoise">
                          {etat.confirmes}
                          {j.total_requis ? ` / ${j.total_requis}` : ""} confirmé{etat.confirmes > 1 ? "·es" : "·e"}
                        </Badge>
                        {etat.aConvoquer > 0 && <span className="text-xs text-coral">{etat.aConvoquer} à convoquer</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Annonces en cours</h2>
            {annonces.length === 0 ? (
              <Card>
                <p className="text-sm text-text-muted">Aucune annonce ouverte pour l&apos;instant.</p>
              </Card>
            ) : (
              <div className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-ink-raised">
                {annonces.map((a) => {
                  const total = candidatureCounts.get(a.id) ?? 0;
                  const aTrier = aTrierParAnnonce.get(a.id) ?? 0;
                  return (
                    <Link key={a.id} href={`/annonces/${a.id}`} className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-ink-raised-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{a.titre}</p>
                        <p className="truncate text-xs text-text-muted">
                          {projetNomPublic(a.projets, "Projet confidentiel")}
                          {a.date_recherchee ? ` · ${formatDateShort(a.date_recherchee)}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge tone="turquoise">
                          {total} candidature{total > 1 ? "s" : ""}
                        </Badge>
                        {aTrier > 0 && <span className="text-xs text-coral">{aTrier} à trier</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projets!.map((p) => (
              <form key={p.id} action={setCurrentProjet.bind(null, p.id, "/bookings")}>
                <button
                  type="submit"
                  className={`${BOUTON_CARTE} w-full flex-col items-stretch gap-1.5 px-5 py-4 text-left`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{projetNomPublic(p)}</span>
                    {p.confidentiel && <Badge tone="coral">Confidentiel</Badge>}
                  </div>
                  <span className="text-xs text-text-muted">
                    {p.date_debut
                      ? `${formatDateShort(p.date_debut)}${p.date_fin ? ` → ${formatDateShort(p.date_fin)}` : ""}`
                      : "Dates à définir"}
                    {p.lieu ? ` · ${p.lieu}` : ""}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 self-start rounded-full border-[3px] border-text bg-[#9b2161] px-3 py-0.5 text-xs font-bold uppercase tracking-wide text-white shadow-[inset_0_-3px_0_rgba(0,0,0,0.28)]">
                    ▶ Ouvrir le booking
                  </span>
                </button>
              </form>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Aller à</h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {GROUPES_SECTIONS.map((g) => (
            <div key={g.titre} className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{g.titre}</p>
              <div className="flex flex-col gap-3 pb-1">
                {g.hrefs
                  .map((h) => parHref.get(h))
                  .filter((s): s is NonNullable<typeof s> => !!s)
                  .map((s) => (
                    <Link key={s.href} href={s.href} className={BOUTON_CARTE}>
                      <span className={`${BULLE_AB} h-10 w-10`}>
                        <s.icon size={18} strokeWidth={2} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{s.label}</span>
                        <span className="block truncate text-xs text-text-muted">{s.description}</span>
                      </span>
                      <ArrowRight size={18} strokeWidth={2.5} className="shrink-0 transition-transform group-hover:translate-x-1" />
                    </Link>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
