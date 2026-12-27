"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/ui/lien";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

// Navigation rapide (11/12/2026, choix de Loïc) : une barre de sections toujours visible sous le bandeau — un seul clic
// pour les sections du quotidien — et un lanceur en fenêtre pour tout le reste (bouton « Menus » du bandeau ou touche M).
export type EntreeNav = { label: string; href: string; icon: LucideIcon };

// 14/12/2026, Loïc : « du menu en haut enlève les onglets déjà présents sur la page principale » et « Partage peut se
// retrouver sur les onglets juste après Projets ». Le premier groupe est la barre ; le lanceur ne montre que les suivants.
const GROUPES: { titre: string; hrefs: string[] }[] = [
  { titre: "Au quotidien", hrefs: ["/", "/figurants", "/casting", "/annonces", "/candidatures", "/bookings", "/essayages", "/projets", "/partage"] },
  { titre: "Outils", hrefs: ["/modeles", "/bareme"] },
  { titre: "Cadre et équipe", hrefs: ["/mineurs", "/rgpd", "/equipe", "/admin"] },
];

// Vitesse (11/12/2026) : dès qu'une section est visée — pointeur posé un instant sur son onglet, doigt qui le touche,
// clavier qui s'y arrête — elle est demandée au serveur avec ses données, sans attendre le clic. Elle est alors souvent
// prête quand on clique. Dès qu'on s'en éloigne, le lien redevient ordinaire : rien n'est rechargé pour rien ensuite.
const POSE_MS = 70;
function LienSection({ ici, ...props }: ComponentProps<typeof Link> & { ici: boolean }) {
  const [visee, setVisee] = useState(false);
  const pose = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lacher = () => {
    if (pose.current) clearTimeout(pose.current);
    pose.current = null;
    setVisee(false);
  };
  useEffect(() => () => { if (pose.current) clearTimeout(pose.current); }, []);
  return (
    <Link
      {...props}
      prefetch={visee && !ici ? true : null}
      onMouseEnter={() => {
        if (pose.current) clearTimeout(pose.current);
        pose.current = setTimeout(() => setVisee(true), POSE_MS);
      }}
      onMouseLeave={lacher}
      onTouchStart={() => setVisee(true)}
      onFocus={() => setVisee(true)}
      onBlur={lacher}
    />
  );
}

// Sections du quotidien : celles de la barre (les autres restent à un clic, dans « Menus »).
export const estQuotidien = (href: string) => GROUPES[0].hrefs.includes(href);
// Sections du lanceur « Menus » : toutes celles qui ne sont pas déjà dans la barre.
export const horsBarre = (entrees: EntreeNav[]) => entrees.filter((e) => !estQuotidien(e.href));

// Une touche par section : 1 à 9, puis 0, puis A, B, C…
const TOUCHES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "A", "B", "C", "D", "E", "F"];

const TUILE = "rounded-2xl border-2 text-sm font-semibold transition-colors";
const ACTIVE = "border-text bg-coral text-ink";
const REPOS = "border-border-strong bg-ink text-text hover:border-text";

// Frappe dans un champ : jamais un raccourci.
export function frappeDansUnChamp(e: KeyboardEvent) {
  const c = e.target;
  return c instanceof HTMLElement && (c.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(c.tagName));
}

// Lanceur : une fenêtre au milieu de l'écran, les sections qui ne sont pas dans la barre en grandes tuiles. Un clic, ou la touche écrite
// sur la tuile, et on y est. Échap ou clic à côté pour fermer.
export function Lanceur({
  entrees,
  courante,
  lien,
  aller,
  onClose,
}: {
  entrees: EntreeNav[];
  courante?: string;
  lien: (href: string) => string;
  aller: (href: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rangees = GROUPES.slice(1).map((g) => ({ titre: g.titre, entrees: g.hrefs.map((h) => entrees.find((e) => e.href === h)).filter((e): e is EntreeNav => !!e) })).filter((g) => g.entrees.length > 0);
  const ordre = rangees.flatMap((g) => g.entrees);

  // Dernières valeurs lues par l'écoute du clavier, posée une seule fois à l'ouverture.
  const derniers = useRef({ ordre, aller, onClose });
  useEffect(() => {
    derniers.current = { ordre, aller, onClose };
  });

  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      const { ordre, aller, onClose } = derniers.current;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const liens = Array.from(ref.current?.querySelectorAll<HTMLAnchorElement>("a[data-tuile]") ?? []);
      const i = liens.indexOf(document.activeElement as HTMLAnchorElement);
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        liens[(i + 1) % liens.length]?.focus();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        liens[(i - 1 + liens.length) % liens.length]?.focus();
      } else {
        const n = TOUCHES.indexOf(e.key.toUpperCase());
        if (n >= 0 && ordre[n]) {
          e.preventDefault();
          aller(ordre[n].href);
        }
      }
    }
    document.addEventListener("keydown", surTouche, true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // La section où l'on est reçoit le curseur : les flèches partent de là.
    (ref.current?.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ?? ref.current?.querySelector<HTMLAnchorElement>("a[data-tuile]"))?.focus();
    return () => {
      document.removeEventListener("keydown", surTouche, true);
      document.body.style.overflow = overflow;
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Aller à une section" className="fond-entree fixed inset-0 z-[900] flex items-start justify-center bg-ink/70 p-4 pt-[8vh]" onClick={onClose}>
      <div ref={ref} className="fenetre-entree flex max-h-[84vh] w-full max-w-4xl flex-col gap-5 overflow-y-auto rounded-2xl border-2 border-border-strong bg-ink-raised p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold">Aller à…</h2>
          <p className="text-sm text-text-muted">
            Clique une section, ou tape sa touche. <kbd className="rounded border border-border-strong bg-ink px-1.5 font-semibold text-text">Échap</kbd> pour fermer.
          </p>
        </div>
        {rangees.map((g) => (
          <section key={g.titre} className="flex flex-col gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-text">{g.titre}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {g.entrees.map((e) => {
                const ici = e.href === courante;
                return (
                  <LienSection
                    key={e.href}
                    ici={ici}
                    data-tuile
                    href={lien(e.href)}
                    aria-current={ici ? "page" : undefined}
                    onClick={onClose}
                    style={{ "--rang": ordre.indexOf(e) } as CSSProperties}
                    className={cn(TUILE, "tuile-cascade relative flex flex-col items-center gap-2 px-3 py-5 text-center focus:outline-none focus-visible:ring-4 focus-visible:ring-text/40", ici ? ACTIVE : REPOS)}
                  >
                    <kbd className={cn("absolute right-2 top-2 rounded border px-1.5 text-xs font-bold", ici ? "border-ink text-ink" : "border-border-strong text-text-muted")}>
                      {TOUCHES[ordre.indexOf(e)]}
                    </kbd>
                    <e.icon size={30} strokeWidth={1.6} />
                    <span>{e.label}</span>
                    {ici && <span className="text-xs font-medium">Tu es ici</span>}
                  </LienSection>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>,
    document.body
  );
}

// Barre de sections : les sections du quotidien toujours sous la main, un seul clic, dans une bande de couleur. Le bouton « Menus » du bandeau
// (ou la touche M) ouvre le lanceur. Écran étroit : la barre tient sur une ligne qui défile du doigt.
export function BarreSections({
  entrees,
  courante,
  lien,
}: {
  entrees: EntreeNav[];
  courante?: string;
  lien: (href: string) => string;
}) {
  const quotidien = entrees.filter((e) => estQuotidien(e.href));
  const ailleurs = courante && !quotidien.some((e) => e.href === courante) ? entrees.find((e) => e.href === courante) : undefined;
  // Vitesse (12/12/2026) : l'onglet cliqué prend tout de suite la forme de l'onglet ouvert, sans attendre la réponse du
  // serveur. Le choix ne vaut que tant qu'on est encore sur la section d'où l'on a cliqué : dès que la page change, c'est
  // de nouveau la section réellement ouverte qui décide.
  const [choix, setChoix] = useState<{ href: string; depuis: string | undefined } | null>(null);
  const affichee = choix && choix.depuis === courante ? choix.href : courante;
  // Écran étroit : l'onglet de la section ouverte est amené à l'écran, la barre ne défile pas pour rien.
  const barre = useRef<HTMLElement>(null);
  useEffect(() => {
    barre.current?.querySelector('a[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [courante]);
  // Le bloc clair de la section ouverte est une pièce à part, qui glisse d'un onglet à l'autre (27/12/2026). Tant que
  // la page n'a pas mesuré l'onglet (premier affichage), c'est l'onglet lui-même qui porte le fond clair.
  const bloc = useRef<HTMLSpanElement>(null);
  const nbOnglets = quotidien.length + (ailleurs ? 1 : 0);
  useLayoutEffect(() => {
    const nav = barre.current;
    const piece = bloc.current;
    if (!nav || !piece) return;
    const placer = () => {
      const onglet = nav.querySelector<HTMLElement>("a[data-ici]");
      if (!onglet) {
        nav.removeAttribute("data-glissant");
        return;
      }
      piece.style.left = `${onglet.offsetLeft}px`;
      piece.style.width = `${onglet.offsetWidth}px`;
      nav.setAttribute("data-glissant", "");
    };
    placer();
    // Le glissement ne commence qu'après la première mise en place : rien ne bouge à l'ouverture de la page.
    const image = requestAnimationFrame(() => piece.classList.add("onglet-glissant"));
    const taille = new ResizeObserver(placer);
    taille.observe(nav);
    return () => {
      cancelAnimationFrame(image);
      taille.disconnect();
    };
  }, [affichee, nbOnglets]);
  return (
    <nav ref={barre} aria-label="Sections" className="print:hidden relative flex items-stretch overflow-x-auto bg-bande pl-2 sm:pl-5">
      <span ref={bloc} aria-hidden="true" className="bloc-onglet pointer-events-none absolute inset-y-0 hidden bg-ink" />
      {/* Bande de couleur sur toute la largeur (13/12/2026, choix de Loïc). La section ouverte se reconnaît à son bloc
          clair ET à son trait dessous : jamais à la seule couleur. */}
      {[...quotidien, ...(ailleurs ? [ailleurs] : [])].map((e) => {
        const ouverte = e.href === courante;
        const ici = e.href === affichee;
        return (
          <LienSection
            key={e.href}
            ici={ouverte}
            href={lien(e.href)}
            aria-current={ouverte ? "page" : undefined}
            data-ici={ici ? "" : undefined}
            onClick={(clic) => {
              // Clic simple seulement : avec une touche (nouvel onglet du navigateur), la page ne change pas ici.
              if (!ouverte && clic.button === 0 && !clic.metaKey && !clic.ctrlKey && !clic.shiftKey && !clic.altKey) {
                setChoix({ href: e.href, depuis: courante });
              }
            }}
            className={cn(
              "relative flex shrink-0 items-center gap-2 whitespace-nowrap px-[22px] py-3.5 text-[15px] font-bold text-text transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text max-sm:px-3.5 max-sm:py-3 max-sm:text-sm",
              ici ? "bg-ink underline decoration-bande-trait decoration-[3px] underline-offset-[7px]" : "hover:bg-white/45"
            )}
          >
            <e.icon size={16} strokeWidth={ici ? 2.25 : 1.75} />
            {e.label}
          </LienSection>
        );
      })}
    </nav>
  );
}
