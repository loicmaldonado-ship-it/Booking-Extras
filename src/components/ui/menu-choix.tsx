"use client";

import {
  Children,
  Fragment,
  useCallback,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { TONE_CLASSES } from "@/components/ui/status-select";

// Menus déroulants au style du site, partout (demande de Loïc, 06/12/2026 : « applique la même chose à tous les
// déroulés comme cachet et fonction »), au lieu du menu natif du Mac, petit et gris. Chaque choix est une pastille de
// la même forme (pleine largeur, une seule ligne, EN MAJUSCULES, même typo) ; le choix en cours est marqué d'un ✓
// (jamais la couleur seule — Mathieu est daltonien). La liste s'ouvre par-dessus la page (portail), pour ne pas être
// coupée dans un tableau qui défile.

export type OptionMenu<V extends string = string> = {
  value: V;
  label: string;
  tone?: string;
  groupe?: string;
  disabled?: boolean;
};

// Couleur du ton seule, sans graisse : tout le menu est dans la même typo.
export function couleurTon(tone: string | undefined) {
  return (TONE_CLASSES[tone ?? "neutre"] ?? "bg-ink-raised-2 text-text").replace(/\bfont-\w+\b/g, "").trim();
}

// Nombre de choix au-delà duquel la liste a un champ de recherche.
const SEUIL_RECHERCHE = 10;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function MenuChoix<V extends string>({
  value,
  options,
  onChange,
  disabled = false,
  className,
  label,
  id,
  tonBouton,
  majuscules = true,
}: {
  value: V;
  options: OptionMenu<V>[];
  onChange: (value: V) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  id?: string;
  // Couleur du bouton (ex. le ton du statut en cours) ; sinon le style passé dans className.
  tonBouton?: string;
  majuscules?: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; minWidth: number; maxHeight: number } | null>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);
  const frappe = useRef({ texte: "", quand: 0 });
  // Recherche en haut des longues listes (11/12/2026, demande de Loïc : 80 rôles dans un projet, impossible d'y
  // retrouver le bon) : au-delà de SEUIL_RECHERCHE choix, on tape quelques lettres et la liste se resserre.
  const [recherche, setRecherche] = useState("");
  const avecRecherche = options.length > SEUIL_RECHERCHE;
  const q = sansAccents(recherche.trim());
  const optionsVisibles = q
    ? options.filter((o) => o.value !== "" && sansAccents(`${o.label} ${o.groupe ?? ""}`).includes(q))
    : options;
  const listeId = useId();
  const courant = options.find((o) => o.value === value);
  const casse = majuscules ? "uppercase tracking-wide" : "";

  // Sous le bouton s'il y a la place, sinon au-dessus. Recalculé quand la page défile (10/12/2026, demande de Loïc :
  // la liste reste ouverte tant qu'on n'a rien choisi) : elle suit son bouton et ne sort jamais de l'écran.
  const placer = useCallback(() => {
    if (!bouton.current) return;
    const r = bouton.current.getBoundingClientRect();
    const h = window.innerHeight;
    const minWidth = Math.max(r.width, 200);
    const left = Math.max(8, r.left);
    const dessous = h - r.bottom - 12;
    const dessus = r.top - 12;
    // Au moins 160 px de liste visibles, même si le bouton est sorti de l'écran.
    const borne = (v: number) => Math.min(Math.max(8, v), h - 160);
    if (dessous >= 320 || dessous >= dessus) {
      const top = borne(r.bottom + 4);
      setPosition({ left, top, minWidth, maxHeight: h - top - 12 });
    } else {
      const bottom = borne(h - r.top + 4);
      setPosition({ left, bottom, minWidth, maxHeight: h - bottom - 12 });
    }
  }, []);
  useLayoutEffect(() => {
    if (ouvert) placer();
  }, [ouvert, placer]);

  // La liste prend la largeur de son plus long choix (pastilles sur une ligne) : si elle dépasse à droite, on la décale.
  useLayoutEffect(() => {
    if (!ouvert || !position || !liste.current) return;
    const r = liste.current.getBoundingClientRect();
    const depasse = r.right - (window.innerWidth - 8);
    if (depasse > 0) setPosition((p) => (p ? { ...p, left: Math.max(8, p.left - depasse) } : p));
  }, [ouvert, position]);

  useEffect(() => {
    if (!ouvert) return;
    function fermer() {
      setOuvert(false);
    }
    function dehors(e: PointerEvent) {
      const cible = e.target as Node;
      if (bouton.current?.contains(cible) || liste.current?.contains(cible)) return;
      fermer();
    }
    function touche(e: KeyboardEvent) {
      if (e.key === "Escape") {
        fermer();
        bouton.current?.focus();
      }
    }
    // La page défile : la liste reste ouverte et suit son bouton (une fois par image affichée).
    let image = 0;
    function defilement(e: Event) {
      if (liste.current && e.target instanceof Node && liste.current.contains(e.target)) return;
      cancelAnimationFrame(image);
      image = requestAnimationFrame(placer);
    }
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", touche);
    window.addEventListener("scroll", defilement, true);
    window.addEventListener("resize", defilement);
    return () => {
      cancelAnimationFrame(image);
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", touche);
      window.removeEventListener("scroll", defilement, true);
      window.removeEventListener("resize", defilement);
    };
  }, [ouvert, placer]);

  // Le choix en cours reçoit le focus à l'ouverture, pour enchaîner au clavier (↑ ↓, Entrée, ou taper les premières
  // lettres comme dans le menu du Mac).
  const positionne = !!position;
  useEffect(() => {
    if (!ouvert || !positionne || !liste.current) return;
    if (avecRecherche) {
      liste.current.querySelector<HTMLInputElement>("input[type=search]")?.focus();
      liste.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
      return;
    }
    const actif = liste.current.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    (actif ?? liste.current.querySelector<HTMLButtonElement>("button:not(:disabled)"))?.focus();
    actif?.scrollIntoView({ block: "nearest" });
  }, [ouvert, positionne, avecRecherche]);

  return (
    <>
      <button
        ref={bouton}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => {
          setRecherche("");
          setOuvert((o) => !o);
        }}
        onKeyDown={(e) => {
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !ouvert) {
            e.preventDefault();
            setOuvert(true);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-controls={ouvert ? listeId : undefined}
        aria-label={label ? `${label} : ${courant?.label || "aucun"}` : undefined}
        className={cn(
          "flex min-w-0 max-w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60",
          // Téléphone : un statut long (« PER (pas encore de réponse) ») s'écrit sur plusieurs lignes au lieu d'être coupé.
          tonBouton !== undefined && cn("rounded-full border-2 border-text/15 px-3.5 py-1.5 text-sm font-medium max-sm:rounded-2xl max-sm:px-3 max-sm:leading-tight", couleurTon(tonBouton)),
          className
        )}
      >
        <span className={cn("min-w-0 truncate", tonBouton !== undefined && "max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]", casse)}>{courant?.label ?? value}</span>
        <span aria-hidden className="shrink-0 text-xs">
          {ouvert ? "▴" : "▾"}
        </span>
      </button>
      {ouvert &&
        position &&
        createPortal(
          <div
            ref={liste}
            id={listeId}
            role="listbox"
            aria-label={label}
            style={{
              left: position.left,
              top: position.top,
              bottom: position.bottom,
              minWidth: position.minWidth,
              maxHeight: position.maxHeight,
            }}
            className="menu-entree fixed z-[1000] flex w-max max-w-[calc(100vw-16px)] flex-col gap-1 overflow-y-auto rounded-[10px] border-2 border-border-strong bg-bande p-1.5 font-sans shadow-xl"
            onKeyDown={(e) => {
              // Dans le champ de recherche : ↓ descend dans la liste, Entrée choisit le premier résultat.
              if (e.target instanceof HTMLInputElement) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  e.currentTarget.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.querySelector<HTMLButtonElement>("button:not(:disabled)")?.click();
                }
                return;
              }
              const boutons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
              const i = boutons.indexOf(document.activeElement as HTMLButtonElement);
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                boutons[(i + (e.key === "ArrowDown" ? 1 : boutons.length - 1)) % boutons.length]?.focus();
                return;
              }
              if (e.key.length !== 1 || e.metaKey || e.ctrlKey || e.altKey) return;
              const maintenant = Date.now();
              frappe.current = {
                texte: (maintenant - frappe.current.quand < 700 ? frappe.current.texte : "") + sansAccents(e.key),
                quand: maintenant,
              };
              const trouve = boutons.find((b) => sansAccents(b.dataset.libelle ?? "").startsWith(frappe.current.texte));
              trouve?.focus();
              trouve?.scrollIntoView({ block: "nearest" });
            }}
          >
            {avecRecherche && (
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="🔍 Chercher…"
                aria-label={`Chercher dans ${label ?? "la liste"}`}
                className="sticky top-0 z-10 mb-1 rounded-lg border-2 border-border-strong bg-white px-3 py-1.5 text-sm text-text outline-none focus:border-text"
              />
            )}
            {avecRecherche && q && optionsVisibles.length === 0 && (
              <p className="px-2 py-1.5 text-sm text-text-muted">Aucun choix ne correspond.</p>
            )}
            {optionsVisibles.map((o, i) => {
              const actif = o.value === value;
              const entete = o.groupe && o.groupe !== optionsVisibles[i - 1]?.groupe ? o.groupe : null;
              return (
                <Fragment key={`${o.groupe ?? ""}:${o.value}`}>
                  {entete && (
                    <p className="px-2 pb-0.5 pt-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">{entete}</p>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={actif}
                    disabled={o.disabled}
                    data-libelle={o.label}
                    onClick={() => {
                      setOuvert(false);
                      bouton.current?.focus();
                      if (!actif) onChange(o.value);
                    }}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none decoration-bande-trait decoration-2 underline-offset-[5px] hover:bg-white/45 focus-visible:ring-2 focus-visible:ring-text disabled:cursor-not-allowed disabled:opacity-50 aria-selected:bg-ink aria-selected:underline"
                  >
                    <span aria-hidden className="w-4 shrink-0 text-center text-sm font-bold text-text">
                      {actif ? "✓" : ""}
                    </span>
                    {o.value === "" ? (
                      // Le titre du menu (« Cachet… », « Statut (inchangé) », « Tous »…) : du texte, pas une pastille
                      // violette qui ressemble à un choix (demande de Loïc, 06/12/2026 : « juste le titre »).
                      <span className={cn("flex-1 whitespace-nowrap px-1 py-1 text-xs font-semibold text-text-muted", casse)}>
                        {o.label || "—"}
                      </span>
                    ) : (
                      // Fond blanc sous la pastille : les tons clairs (couleur à 15 %) gardent sur la bande de couleur
                      // le même contraste que sur une page blanche.
                      <span className="flex flex-1 rounded-full bg-white">
                        <span
                          className={cn(
                            "flex-1 whitespace-nowrap rounded-full border-2 px-3 py-1 text-sm font-medium",
                            actif ? "border-text" : "border-transparent",
                            casse,
                            couleurTon(o.tone)
                          )}
                        >
                          {o.label}
                        </span>
                      </span>
                    )}
                  </button>
                </Fragment>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}

// Texte d'une <option> (« {c} », « Proposé {x} »…).
function texte(n: ReactNode): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(texte).join("");
  if (isValidElement<{ children?: ReactNode }>(n)) return texte(n.props.children);
  return "";
}

// Lit les <option> / <optgroup> écrits comme pour un <select>.
function lireOptions(children: ReactNode, groupe?: string): OptionMenu[] {
  const out: OptionMenu[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement<{ children?: ReactNode; value?: unknown; label?: string; disabled?: boolean }>(c)) return;
    if (c.type === Fragment) out.push(...lireOptions(c.props.children, groupe));
    else if (c.type === "optgroup") out.push(...lireOptions(c.props.children, c.props.label));
    else if (c.type === "option") {
      const libelle = texte(c.props.children);
      out.push({
        value: c.props.value === undefined ? libelle : String(c.props.value),
        label: libelle,
        groupe,
        disabled: !!c.props.disabled,
      });
    }
  });
  return out;
}

// Remplace un <select> tel quel (mêmes <option>, name, value/defaultValue, onChange, required) : un vrai <select>
// reste caché derrière pour les formulaires (envoi, champ obligatoire) et les onChange existants ; on montre le menu
// du site par-dessus.
export function SelectMenu({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  majuscules,
  "aria-label": ariaLabel,
  ...props
}: ComponentProps<"select"> & { majuscules?: boolean }) {
  const natif = useRef<HTMLSelectElement>(null);
  const options = lireOptions(children);
  const [actuelle, setActuelle] = useState<string>(
    value !== undefined ? String(value) : defaultValue !== undefined ? String(defaultValue) : (options.find((o) => !o.disabled)?.value ?? "")
  );

  // La valeur affichée est toujours celle du vrai <select> (contrôlé ou non, réinitialisé…).
  useLayoutEffect(() => {
    if (natif.current && natif.current.value !== actuelle) setActuelle(natif.current.value);
  }, [value, actuelle]);

  if (props.multiple) {
    return (
      <select ref={natif} id={id} className={className} value={value} defaultValue={defaultValue} onChange={onChange} disabled={disabled} aria-label={ariaLabel} {...props}>
        {children}
      </select>
    );
  }

  return (
    <>
      <select
        ref={natif}
        {...props}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-hidden
        aria-label={ariaLabel ?? props.name ?? "Choix"}
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => {
          onChange?.(e);
          // Après l'onChange : certains menus d'action se remettent à vide tout de suite (« Appliquer… »).
          setActuelle(e.currentTarget.value);
        }}
      >
        {children}
      </select>
      <MenuChoix
        id={id}
        value={actuelle}
        options={options}
        disabled={disabled}
        label={ariaLabel}
        majuscules={majuscules}
        className={className}
        onChange={(v) => {
          const el = natif.current;
          if (!el) return;
          // Passe par le vrai <select> : React (onChange), les formulaires et les écoutes natives voient le changement.
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(el, v);
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }}
      />
    </>
  );
}
