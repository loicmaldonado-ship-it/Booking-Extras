// Aides pour l'œil : ce qui touche à la page (voir aides-regard.tsx). Sans dépendance.

const CARTES = '[data-envol], [data-carte], .carte-survol, tr, li, article';
const CLE = "be:tu-etais-la";
const OUBLI_MS = 30 * 60_000;
const MONTRE_MS = 1900;

const doux = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const affiche = (e: Element) => e.getClientRects().length > 0;

function vide(e: Element): boolean {
  // Liste, calendrier, choix : le bloc dit lui-même qu'il attend quelque chose.
  if (e.getAttribute("data-requis") === "vide") return true;
  if (!(e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement)) return false;
  if (e.disabled) return false;
  return e instanceof HTMLInputElement && (e.type === "checkbox" || e.type === "radio") ? !e.checked : e.value.trim() === "";
}

const TEXTE = 'textarea, input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"]';

// Le champ oublié, quand on clique sur un bouton éteint : le premier champ marqué obligatoire et vide ; sinon, s'il n'y a
// qu'UN champ de texte vide autour du bouton, c'est lui. Dans le doute, rien : mieux vaut se taire que montrer le mauvais.
export function champManquant(cible: Element, x: number, y: number): HTMLElement | null {
  const bouton = [...(cible.closest("button") ? [cible.closest("button")!] : cible.querySelectorAll<HTMLButtonElement>("button:disabled"))].find((b) => {
    if (!(b as HTMLButtonElement).disabled) return false;
    const r = b.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
  if (!bouton) return null;
  let bloc = bouton.parentElement;
  for (let i = 0; bloc && bloc !== document.body && i < 8; i++, bloc = bloc.parentElement) {
    const obligatoires = [...bloc.querySelectorAll<HTMLElement>("[required], [data-requis]")].filter((e) => affiche(e) && vide(e));
    if (obligatoires.length > 0) return obligatoires[0];
    const textes = [...bloc.querySelectorAll<HTMLElement>(TEXTE)].filter(affiche);
    if (textes.length > 0) {
      const vides = textes.filter(vide);
      if (vides.length === 1 && textes.length === 1) return vides[0];
    }
    if (bloc.matches('form, [role="dialog"]')) return null;
  }
  return null;
}

// Va jusqu'au champ, l'encadre et l'écrit en toutes lettres.
export function montrerManque(champ: HTMLElement, avecFocus = true) {
  champ.scrollIntoView({ block: "center", behavior: doux() ? "smooth" : "auto" });
  if (avecFocus && champ.matches("input, textarea, select")) champ.focus({ preventScroll: true });
  champ.classList.remove("champ-manque");
  void champ.offsetWidth;
  champ.classList.add("champ-manque");
  document.querySelector(".manque-mot")?.remove();
  const mot = document.createElement("span");
  mot.className = "manque-mot";
  mot.setAttribute("role", "status");
  mot.textContent = "Il manque ça";
  document.body.append(mot);
  // L'étiquette suit le champ pendant que la page descend.
  const fin = performance.now() + MONTRE_MS;
  const suivre = () => {
    if (performance.now() > fin || !champ.isConnected) {
      mot.remove();
      champ.classList.remove("champ-manque");
      return;
    }
    const r = champ.getBoundingClientRect();
    // À droite : à gauche, elle cacherait le nom du champ.
    mot.style.left = `${Math.max(8, Math.min(r.right, window.innerWidth - 8) - mot.offsetWidth)}px`;
    mot.style.top = `${Math.max(8, r.top - 30)}px`;
    requestAnimationFrame(suivre);
  };
  suivre();
}

export function noterCarteOuverte(e: MouseEvent) {
  if (!(e.target instanceof Element)) return;
  const lien = e.target.closest<HTMLAnchorElement>("a[href]");
  // Nouvel onglet, lien extérieur ou lien hors d'une carte : rien à retrouver.
  if (!lien || lien.target === "_blank" || e.metaKey || e.ctrlKey || lien.origin !== location.origin) return;
  if (lien.pathname === location.pathname || !lien.closest(CARTES) || lien.closest("nav")) return;
  try {
    sessionStorage.setItem(CLE, JSON.stringify({ page: location.pathname, href: lien.getAttribute("href"), le: Date.now() }));
  } catch {}
}

export function retrouverCarte(chemin: string): (() => void) | undefined {
  let memo: { page: string; href: string; le: number } | null = null;
  try {
    memo = JSON.parse(sessionStorage.getItem(CLE) ?? "null");
  } catch {}
  if (!memo || memo.page !== chemin) return undefined;
  try {
    sessionStorage.removeItem(CLE);
  } catch {}
  if (Date.now() - memo.le > OUBLI_MS) return undefined;
  const { href } = memo;
  let essais = 0;
  // La page peut arriver un peu après l'adresse, et le navigateur remet d'abord le défilement où il était.
  const minuteur = setInterval(() => {
    essais += 1;
    const lien = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].find((a) => a.getAttribute("href") === href && affiche(a) && a.closest(CARTES));
    if (!lien && essais < 12) return;
    clearInterval(minuteur);
    const carte = lien?.closest<HTMLElement>(CARTES);
    if (!carte) return;
    const r = carte.getBoundingClientRect();
    if (r.bottom < 80 || r.top > window.innerHeight - 80) carte.scrollIntoView({ block: "center" });
    carte.classList.add("tu-etais-la");
    setTimeout(() => carte.classList.remove("tu-etais-la"), MONTRE_MS);
  }, 150);
  return () => clearInterval(minuteur);
}
