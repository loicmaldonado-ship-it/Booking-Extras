"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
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
import { MemoireSections } from "@/components/memoire-sections";
import { derniereUrl, sectionDe } from "@/lib/memoire-sections";
import { ReconnexionSession } from "@/components/auth/reconnexion-session";

const NAV_ITEMS: { label: string; href: string; enabled: boolean; icon: LucideIcon }[] = [
  { label: "Tableau de bord", href: "/", enabled: true, icon: LayoutDashboard },
  { label: "Base Profils", href: "/figurants", enabled: true, icon: Users },
  { label: "Projets", href: "/projets", enabled: true, icon: Clapperboard },
  { label: "Annonces & candidatures", href: "/annonces", enabled: true, icon: Megaphone },
  { label: "Candidatures", href: "/candidatures", enabled: true, icon: FileText },
  { label: "Bookings", href: "/bookings", enabled: true, icon: BookOpen },
  { label: "Essayages", href: "/essayages", enabled: true, icon: Shirt },
  { label: "Casting", href: "/casting", enabled: true, icon: Video },
  { label: "Partage", href: "/partage", enabled: true, icon: Share2 },
  { label: "Modèles", href: "/modeles", enabled: true, icon: Mail },
  { label: "Barème", href: "/bareme", enabled: true, icon: Calculator },
  { label: "Mineurs / DRIEETS", href: "/mineurs", enabled: true, icon: ShieldCheck },
  { label: "RGPD", href: "/rgpd", enabled: true, icon: ShieldCheck },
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
  const [menuOpen, setMenuOpen] = useState(false);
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
      ? [{ label: "Équipe", href: "/equipe", enabled: true, icon: UsersRound }]
      : []),
    ...(isOwner(profile) ? [{ label: "Admin", href: "/admin", enabled: true, icon: Crown }] : []),
  ];

  // Le menu ramène à la dernière page vue de la section (ex. Casting › silhouettes › boulangers). Depuis la section
  // elle-même, il ramène à son accueil : c'est le moyen de repartir de zéro. Lu seulement menu ouvert (jamais au rendu serveur).
  const hrefsMenu = navItems.map((i) => i.href);
  const lienSection = (href: string) => {
    if (!profile || href === "/" || sectionDe(pathname ?? "", hrefsMenu) === href) return href;
    return derniereUrl(profile.id, href) ?? href;
  };

  const current =
    navItems.find((item) => (item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href))) ??
    (pathname?.startsWith("/candidatures") ? navItems.find((item) => item.href === "/annonces") : undefined);
  const CurrentIcon = current?.icon;

  return (
    <div className="flex min-h-screen w-full flex-col">
      <header data-barre-equipe className="print:hidden relative z-50 flex items-center justify-between border-b border-border bg-ink-raised px-3 py-4 sm:px-6">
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

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`Navigation : ${current?.label ?? "Menu"}`}
              aria-expanded={menuOpen}
              className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium text-text transition-colors hover:border-coral/60"
            >
              {CurrentIcon && <CurrentIcon size={16} strokeWidth={1.75} />}
              <span className="hidden sm:inline">{current?.label ?? "Menu"}</span>
              <span className={cn("text-text-muted transition-transform", menuOpen && "rotate-180")}>▾</span>
            </button>

            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <nav className="absolute left-0 top-full z-50 mt-2 flex w-64 flex-col gap-1 rounded-xl border border-border bg-ink-raised-2 p-2 shadow-xl">
                  {navItems.map((item) =>
                    item.enabled ? (
                      <Link
                        key={item.href}
                        href={lienSection(item.href)}
                        onClick={() => setMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-ink-raised hover:text-text",
                          item === current ? "bg-ink-raised text-coral" : "text-text-muted"
                        )}
                      >
                        <item.icon size={16} strokeWidth={1.75} />
                        {item.label}
                      </Link>
                    ) : (
                      <span
                        key={item.href}
                        className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-text-muted/40"
                        title="Bientôt disponible"
                      >
                        {item.label}
                        <span className="rounded-full bg-ink-raised px-2 py-0.5 text-[10px] uppercase tracking-wide">
                          bientôt
                        </span>
                      </span>
                    )
                  )}
                </nav>
              </>
            )}
          </div>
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
      <main className="flex-1 px-6 py-8 md:px-10 md:py-10 print:p-0">{children}</main>
    </div>
  );
}
