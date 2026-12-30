"use client";

import { HautDePage } from "@/components/haut-de-page";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import Link from "@/components/ui/lien";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LayoutGrid,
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
  Video,
  Crown,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { StaffLogoutForm } from "@/components/staff-logout-form";
import { quitterModeSupport } from "@/lib/auth/support";
import { CommandPalette } from "@/components/command-palette";
import { NotificationsBell } from "@/components/notifications-bell";
import { MyAvatarMenu } from "@/components/my-avatar-menu";
import { TeamPresenceStrip } from "@/components/team-presence-strip";
import { isOwner } from "@/lib/auth/owner";
import { hasSectionAccess, type SectionKey } from "@/lib/auth/sections";
import type { CurrentProfile } from "@/lib/auth/session";
import { Logo } from "@/components/ui/logo";
import { MemoireSections, useMemoireSectionsLisible } from "@/components/memoire-sections";
import { derniereUrl, sectionDe } from "@/lib/memoire-sections";
import { ReconnexionSession } from "@/components/auth/reconnexion-session";
import { FenetreEquipe } from "@/components/equipe-fil/fenetre-equipe";
import { BarreSections, Lanceur, frappeDansUnChamp, horsBarre } from "@/components/navigation-rapide";
import { TraitChargement } from "@/components/ui/lien";

const NAV_ITEMS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Tableau de bord", href: "/", icon: LayoutDashboard },
  { label: "Base Profils", href: "/figurants", icon: Users },
  // Ordre voulu par Loïc (11/12/2026) : Tableau de bord, Base Profils, Casting, Annonces, Bookings, Essayages, Projets.
  { label: "Casting", href: "/casting", icon: Video },
  { label: "Annonces & candidatures", href: "/annonces", icon: Megaphone },
  { label: "Candidatures", href: "/candidatures", icon: FileText },
  { label: "Bookings", href: "/bookings", icon: BookOpen },
  { label: "Essayages", href: "/essayages", icon: Shirt },
  { label: "Projets", href: "/projets", icon: Clapperboard },
  { label: "Partage", href: "/partage", icon: Share2 },
  { label: "Modèles", href: "/modeles", icon: Mail },
  { label: "Barème", href: "/bareme", icon: Calculator },
  { label: "Mineurs / DRIEETS", href: "/mineurs", icon: ShieldCheck },
  { label: "RGPD", href: "/rgpd", icon: ShieldCheck },
];

// Public pages (the annonce application link handed out to non-users, and
// the login screen itself) skip the internal admin chrome entirely — no
// nav, no mention of other sections. Note: only the /partage/documents and
// /partage/essayages sub-paths are public — /partage itself (link
// management) stays behind auth.
const PUBLIC_PREFIXES = [
  "/postuler",
  "/confidentialite",
  "/login",
  "/auth/invite",
  "/disponibilites",
  "/partage/validation",
  "/partage/documents",
  "/partage/essayages",
  "/partage/casting",
  "/partage/tenues",
  "/partage/costume",
  "/tenues/",
  "/casting/upload",
  "/casting/rejoindre",
  "/agent/",
  "/recu/",
  "/compte",
  "/mineurs/depot/",
  "/mineurs/partage/",
  "/mineurs/production/",
];

export function AppShell({
  children,
  profile,
  supportChef,
}: {
  children: React.ReactNode;
  profile: CurrentProfile | null;
  supportChef?: { id: string; nom: string } | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  // Changement de section (13/12/2026) : la page arrive en fondu. Deux classes jumelles qu'on alterne : changer de
  // nom d'animation la relance, sans remonter la page ni toucher à son état. Rien au premier affichage.
  const zonePage = useRef<HTMLElement>(null);
  const sectionOuverte = `/${pathname.split("/")[1] ?? ""}`;
  const sectionVue = useRef(sectionOuverte);
  useEffect(() => {
    if (sectionVue.current === sectionOuverte) return;
    sectionVue.current = sectionOuverte;
    const zone = zonePage.current;
    if (!zone) return;
    const suivante = zone.classList.contains("page-entree-a") ? "page-entree-b" : "page-entree-a";
    zone.classList.remove("page-entree-a", "page-entree-b");
    zone.classList.add(suivante);
  }, [sectionOuverte]);
  const [lanceurOuvert, setLanceurOuvert] = useState(false);
  const [enRoute, allerVers] = useTransition();
  // Faux sur le serveur et au tout premier rendu du navigateur, vrai ensuite (voir lienSection plus bas).
  const memoireLisible = useMemoireSectionsLisible();
  // Touche M (hors saisie) : ouvre ou ferme le lanceur de sections.
  useEffect(() => {
    if (!profile) return;
    function surTouche(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "m" || e.metaKey || e.ctrlKey || e.altKey || frappeDansUnChamp(e)) return;
      // Hors des pages de l'équipe (liens publics, connexion) : pas de navigation interne.
      if (!document.querySelector("[data-barre-equipe]")) return;
      // Aucune section hors de la barre pour ce compte : pas de bouton « Menus », donc pas de lanceur.
      if (!document.querySelector("[data-bouton-menus]")) return;
      // Une fenêtre déjà ouverte (envoi, fiche…) garde la main.
      if (!lanceurOuvert && document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setLanceurOuvert((o) => !o);
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [profile, lanceurOuvert]);
  // « / » sans compte équipe = accueil public, sans la navigation interne.
  const isAccueilPublic = pathname === "/" && !profile;
  const isPublic = isAccueilPublic || PUBLIC_PREFIXES.some((prefix) => pathname?.startsWith(prefix));
  // The documents/essayages share pages render full-width landscape PDF
  // sheets (up to 1123px) — they need a much wider container than the
  // narrow candidate-facing forms (postuler, disponibilites, login). Le lien
  // réal (/partage/casting) aussi : grandes vignettes de profils.
  const isWidePublic =
    pathname?.startsWith("/partage/documents") ||
    pathname?.startsWith("/partage/essayages") ||
    pathname?.startsWith("/partage/casting") ||
    pathname?.startsWith("/partage/validation") ||
    pathname?.startsWith("/partage/tenues") ||
    pathname?.startsWith("/partage/costume") ||
    pathname?.startsWith("/agent/");

  // Fiche membre obligatoire pour les cheffes (photo, nom, prénom,
  // téléphone) — tant qu'elle n'est pas complète, on bloque le reste de
  // l'appli plutôt que de laisser une fiche vide traîner indéfiniment.
  const needsProfileCompletion =
    !isPublic && profile?.role === "chef" && !profile.profileComplete && pathname !== "/mon-compte";
  useEffect(() => {
    if (needsProfileCompletion) router.replace("/mon-compte");
  }, [needsProfileCompletion, router]);

  // Filet de sécurité photos : une page restée ouverte longtemps peut garder
  // des URL signées expirées (« ? » à la place de la photo). Dès qu'une
  // photo du stockage ne charge pas, on recharge les données de la page une
  // fois (au plus toutes les 10 min, pour ne pas boucler sur une photo
  // vraiment absente), comme un rafraîchissement manuel.
  useEffect(() => {
    let dernier = 0;
    function surErreur(e: Event) {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      const src = img.currentSrc || img.src;
      if (!src.includes("/storage/v1/object/") && !src.includes("/_next/image")) return;
      if (Date.now() - dernier < 10 * 60 * 1000) return;
      dernier = Date.now();
      router.refresh();
    }
    window.addEventListener("error", surErreur, true);
    return () => window.removeEventListener("error", surErreur, true);
  }, [router]);

  if (isPublic) {
    return (
      <main
        className={cn(
          "mx-auto w-full px-6 py-10",
          isAccueilPublic ? "max-w-5xl" : isWidePublic ? "max-w-6xl" : pathname === "/compte" ? "max-w-4xl" : "max-w-2xl"
        )}
      >
        {children}
      </main>
    );
  }

  if (needsProfileCompletion) {
    return <main className="mx-auto w-full max-w-2xl px-6 py-10" />;
  }

  const navItems = [
    ...NAV_ITEMS.filter((item) => (item.href !== "/rgpd" || isOwner(profile)) && (item.href === "/" || hasSectionAccess(profile, item.href as SectionKey)))
      // Annonces et Candidatures fusionnées : une seule entrée quand le compte a les deux (sinon chacun garde la sienne).
      .filter((item) => item.href !== "/candidatures" || !hasSectionAccess(profile, "/annonces"))
      .map((item) => (item.href === "/annonces" && !hasSectionAccess(profile, "/candidatures") ? { ...item, label: "Annonces" } : item)),
    ...(profile?.role === "chef"
      ? [{ label: "Équipe", href: "/equipe", icon: UsersRound }]
      : []),
    ...(isOwner(profile) ? [{ label: "Admin", href: "/admin", icon: Crown }] : []),
  ];

  // La barre et le lanceur ramènent à la dernière page vue de la section (ex. Casting › silhouettes › boulangers).
  // Depuis la section elle-même, ils ramènent à son accueil : c'est le moyen de repartir de zéro.
  // La mémoire vit dans le navigateur : tant qu'elle n'est pas lisible (serveur, premier rendu), le lien reste l'adresse
  // habituelle de la section — les deux rendus écrivent le même href, la dernière page vue arrive juste après.
  const hrefsMenu = navItems.map((i) => i.href);
  const lienSection = (href: string) => {
    if (!memoireLisible || !profile || href === "/" || sectionDe(pathname ?? "", hrefsMenu) === href) return href;
    return derniereUrl(profile.id, href) ?? href;
  };

  const current =
    navItems.find((item) => (item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href))) ??
    (pathname?.startsWith("/candidatures") ? navItems.find((item) => item.href === "/annonces") : undefined);

  return (
    <div className="flex min-h-screen w-full flex-col">
      <header data-barre-equipe className="print:hidden relative z-50 flex items-center justify-between bg-ink-raised px-3 py-4 sm:px-6">
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href="/" aria-label="Accueil Booking Extras" className="shrink-0">
            <Logo iconSize={44} hideTextOnMobile />
          </Link>

          {pathname !== "/" && (
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Retour"
              className="flex items-center gap-1 rounded-xl border border-border-strong px-3 py-2 text-sm font-medium text-text transition-colors hover:border-coral/60 hover:text-text"
            >
              ← <span className="hidden sm:inline">Retour</span>
            </button>
          )}

          {/* En haut, à côté du logo : ouvre le lanceur (les sections qui ne sont pas dans la barre). Même effet que
              la touche M. Absent quand le compte n'a aucune autre section que celles de la barre. */}
          {horsBarre(navItems).length > 0 && (
            <button
              type="button"
              data-bouton-menus
              onClick={() => setLanceurOuvert(true)}
              aria-label="Menus : les autres sections"
              aria-haspopup="dialog"
              className="flex items-center gap-2 rounded-full border-2 border-border-strong bg-bande px-3 py-2 text-sm font-semibold text-text transition-colors hover:bg-ink"
            >
              <LayoutGrid size={16} strokeWidth={1.75} />
              Menus
              <kbd className="hidden rounded border border-text px-1 text-xs sm:inline">M</kbd>
            </button>
          )}
        </div>

        {profile && (
          <div className="flex items-center gap-2 sm:gap-3">
            <TeamPresenceStrip />
            <NotificationsBell />
            <CommandPalette />
            <div className="hidden text-right text-xs lg:block">
              <div className="truncate font-medium text-text">{profile.email}</div>
              <div className="text-text-muted">{profile.role === "chef" ? "Chef·fe" : "Assistant·e"}</div>
            </div>
            <MyAvatarMenu profile={profile} />
            <StaffLogoutForm />
          </div>
        )}
      </header>
      <BarreSections entrees={navItems} courante={current?.href} lien={lienSection} />
      {enRoute && <TraitChargement />}
      {lanceurOuvert && (
        <Lanceur
          entrees={navItems}
          courante={current?.href}
          lien={lienSection}
          aller={(href) => {
            setLanceurOuvert(false);
            // En transition : le trait de chargement passe en haut de l'écran jusqu'à l'arrivée de la section.
            allerVers(() => router.push(lienSection(href)));
          }}
          onClose={() => setLanceurOuvert(false)}
        />
      )}
      {supportChef && (
        // Mode support (compte propriétaire) : rappel permanent qu'on est
        // dans l'espace d'une autre cheffe, pas dans le sien.
        <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 bg-yellow px-6 py-2 text-sm text-white md:px-10 print:hidden">
          <p>
            <strong>Mode support</strong> · Tu vois l&apos;espace de <strong>{supportChef.nom}</strong>. Ce que tu
            modifies s&apos;applique à ses projets.
          </p>
          <div className="flex items-center gap-2">
            <Link href="/admin/support" className="rounded-full border border-white/80 px-3 py-1 text-xs font-semibold hover:bg-white/15">
              Autres cheffes
            </Link>
            <form action={quitterModeSupport}>
              <button type="submit" className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-yellow">
                Quitter le mode support
              </button>
            </form>
          </div>
        </div>
      )}
      {profile && (
        <Suspense fallback={null}>
          <MemoireSections utilisateur={profile.id} sections={hrefsMenu} />
        </Suspense>
      )}
      {profile && <ReconnexionSession email={profile.email} />}
      {profile && <FenetreEquipe />}
      {profile && <HautDePage />}
      <main ref={zonePage} className="flex-1 px-6 py-8 md:px-10 md:py-10 print:p-0">
        {children}
      </main>
    </div>
  );
}
