"use client";

// Effets ponctuels posés par-dessus la page (animations, sixième série, 27/12/2026) : ils partent d'un élément (bouton,
// carte), vivent une seconde et se retirent seuls. Ils n'apportent aucune information : le texte de l'écran (« ✓ Envoyé »,
// « ✓ Validé », « ✓ Complet ») dit toujours ce qui s'est passé. Rien ne part si la personne a demandé moins de mouvement.

function calme(): boolean {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Confettis qui jaillissent du centre de l'élément puis retombent.
export function lancerConfettis(depuis: Element | null | undefined, nombre = 28) {
  if (!depuis || calme()) return;
  const r = depuis.getBoundingClientRect();
  const boite = document.createElement("div");
  boite.className = "confettis";
  boite.setAttribute("aria-hidden", "true");
  boite.style.left = `${r.left + r.width / 2}px`;
  boite.style.top = `${r.top + r.height / 2}px`;
  for (let i = 0; i < nombre; i++) {
    const c = document.createElement("span");
    const angle = ((i / nombre) * 360 + Math.random() * 24) * (Math.PI / 180);
    const portee = 60 + Math.random() * 120;
    c.style.setProperty("--x", `${Math.round(Math.cos(angle) * portee)}px`);
    c.style.setProperty("--y", `${Math.round(Math.sin(angle) * portee - 50)}px`);
    c.style.setProperty("--r", `${Math.round(Math.random() * 540 - 270)}deg`);
    c.style.setProperty("--d", `${Math.round(Math.random() * 110)}ms`);
    c.dataset.forme = String(i % 3);
    c.dataset.ton = String(i % 4);
    boite.append(c);
  }
  document.body.append(boite);
  window.setTimeout(() => boite.remove(), 1700);
}

// Avion en papier qui quitte le bouton d'envoi vers le haut de l'écran. Sans bouton sous la main (il a disparu avec
// la fin de l'envoi), l'avion part du bas de l'écran, au milieu.
export function lancerAvion(depuis?: Element | null) {
  if (calme()) return;
  const r = depuis && depuis !== document.body ? depuis.getBoundingClientRect() : null;
  const x = r && r.width > 0 ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r && r.width > 0 ? r.top + r.height / 2 : window.innerHeight * 0.72;
  poserAvion(x, y, 0);
}

function poserAvion(x: number, y: number, retard: number) {
  const avion = document.createElement("span");
  avion.className = "avion-envoi";
  avion.setAttribute("aria-hidden", "true");
  avion.style.left = `${x - 14}px`;
  avion.style.top = `${y - 14}px`;
  if (retard > 0) {
    avion.style.animationDelay = `${retard}ms`;
    avion.style.animationFillMode = "both";
  }
  avion.innerHTML =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M21.5 2.5 2.5 10l7 3 3 7z"/><path d="M21.5 2.5 9.5 13"/></svg>';
  document.body.append(avion);
  window.setTimeout(() => avion.remove(), 1200 + retard);
}

// Envoi groupé (convocations, message à plusieurs) : un avion décolle de la carte de chaque destinataire, l'un après
// l'autre (septième série, 28/12/2026). Les cartes sont désignées par `data-envol`, comme pour l'envol des photos. Si
// aucune n'est à l'écran, un seul avion part du bouton, comme avant.
const RAFALE_MAX = 10;
export function lancerAvions(ids: string[], depuis?: Element | null) {
  if (calme()) return;
  const voulus = new Set(ids);
  const vus = new Set<string>();
  const departs: { x: number; y: number }[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-envol]")) {
    const id = el.dataset.envol ?? "";
    if (!voulus.has(id) || vus.has(id) || departs.length >= RAFALE_MAX) continue;
    const image = Array.from(el.querySelectorAll("img")).find((i) => i.getBoundingClientRect().width > 0);
    const r = (image ?? el).getBoundingClientRect();
    if (r.width === 0 || r.bottom <= 0 || r.top >= window.innerHeight) continue;
    vus.add(id);
    // Sur une ligne de tableau, l'avion part du début de la ligne, pas de son milieu.
    departs.push({ x: image ? r.left + r.width / 2 : r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 });
  }
  if (departs.length === 0) {
    lancerAvion(depuis);
    return;
  }
  departs.sort((a, b) => a.y - b.y || a.x - b.x);
  departs.forEach((d, i) => poserAvion(d.x, d.y, i * 110));
}

// Changement de statut en masse : pendant quelques secondes, les pastilles de statut qui changent se posent l'une après
// l'autre, en vague, au lieu de toutes en même temps (voir menu-statut.tsx).
let vagueJusqua = 0;
// Place (à l'écran) de la première pastille de la vague : les suivantes se posent d'autant plus tard qu'elles en sont
// loin, vers le bas ou vers la droite.
let vagueDepart: number | null = null;
export function lancerVague() {
  vagueJusqua = Date.now() + 6000;
  vagueDepart = null;
}
export function retardDeVague(el: Element): number | null {
  if (Date.now() > vagueJusqua || calme()) return null;
  const r = el.getBoundingClientRect();
  const place = r.top * 0.5 + r.left * 0.2;
  vagueDepart ??= place;
  return Math.min(700, Math.max(0, Math.round(place - vagueDepart)));
}

// Envoi de profils en casting ou en booking (28/12/2026, choix de Loïc) : leurs photos s'envolent vers l'onglet de la
// barre de sections où ils viennent d'arriver, et l'onglet saute avec « +3 ». Les photos de départ sont désignées par
// l'écran : chaque carte ou ligne porte `data-envol="<id du profil>"`. Sans photo visible (fiche seule, cartes hors
// de l'écran), de petits jetons partent de `depuis` (le bouton d'envoi). `nombre` est ce que le serveur a vraiment
// ajouté : c'est lui qui est écrit sur l'onglet.
const ENVOL_MAX = 8;
const ENVOL_MS = 720;
const ENVOL_ECART_MS = 80;
export function lancerEnvol(vers: "casting" | "bookings" | "essayages", ids: string[], nombre: number, depuis?: Element | null) {
  lancerEnvolVers([`nav[aria-label="Sections"] a[href^="/${vers}"]`], ids, nombre, depuis);
}

// Même envol vers n'importe quel endroit de la page (animations, septième série, 28/12/2026) : onglet « Réserve » ou
// « Essayages » du classeur, onglet d'une autre journée, carte d'un autre rôle. `cibles` est une liste de sélecteurs
// essayés dans l'ordre : le premier qui existe à l'écran est l'arrivée (le dernier est en général l'onglet de la barre
// de sections, toujours là). Le nom écrit quand l'arrivée est hors de l'écran vient de `data-nom-envol`, sinon du texte.
export function lancerEnvolVers(cibles: string[], ids: string[], nombre: number, depuis?: Element | null) {
  if (nombre <= 0 || calme()) return;
  let onglet: HTMLElement | null = null;
  for (const selecteur of cibles) {
    onglet = Array.from(document.querySelectorAll<HTMLElement>(selecteur)).find((e) => e.getBoundingClientRect().width > 0) ?? null;
    if (onglet) break;
  }
  if (!onglet) return;
  const arrivee = onglet;
  const o = onglet.getBoundingClientRect();
  const aLEcran = o.bottom > 0 && o.top < window.innerHeight;
  const enDessous = o.top >= window.innerHeight;
  // Écran étroit : la barre défile de côté et l'onglet d'arrivée peut être caché. Elle glisse alors jusqu'à lui, et les
  // photos visent la place où il sera.
  let barre: HTMLElement | null = onglet.parentElement;
  while (barre && barre !== document.body && !/(auto|scroll)/.test(getComputedStyle(barre).overflowX)) barre = barre.parentElement;
  let decalage = 0;
  if (barre && barre !== document.body) {
    const b = barre.getBoundingClientRect();
    if (o.left < b.left + 8) decalage = o.left - b.left - 8;
    else if (o.right > b.right - 8) decalage = o.right - b.right + 8;
    if (decalage !== 0) barre.scrollBy({ left: decalage, behavior: "smooth" });
  }
  const cibleX = Math.min(window.innerWidth - 24, Math.max(24, o.left - decalage + o.width / 2));
  const cibleY = aLEcran ? o.top + o.height / 2 : enDessous ? window.innerHeight + 40 : -40;

  // Une photo de départ par profil. Carte visible à l'écran : la photo part de sa place. Carte plus bas dans la page,
  // ou sans photo : une vignette (la photo si elle existe, sinon une silhouette) part du bouton d'envoi.
  const b = depuis && depuis !== document.body ? depuis.getBoundingClientRect() : null;
  const boutonX = b && b.width > 0 ? b.left + b.width / 2 : window.innerWidth / 2;
  const boutonY = b && b.width > 0 ? b.top + b.height / 2 : window.innerHeight * 0.6;
  const combien = Math.min(nombre, ENVOL_MAX);
  const voulus = new Set(ids);
  const vus = new Set<string>();
  const departs: { boite: DOMRect; image: HTMLImageElement | null; surPlace: boolean }[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-envol]")) {
    const id = el.dataset.envol ?? "";
    if (!voulus.has(id) || vus.has(id) || departs.length >= combien) continue;
    // Seulement une photo déjà chargée : une carte loin dans la page n'a pas encore la sienne.
    const image = Array.from(el.querySelectorAll("img")).find((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 0) ?? null;
    if (!image) continue;
    vus.add(id);
    const boite = image.getBoundingClientRect();
    const surPlace = boite.bottom > 0 && boite.top < window.innerHeight;
    departs.push({ boite, image, surPlace });
  }
  // Profils sans photo : au plus trois silhouettes, pour que quelque chose parte toujours.
  for (let i = departs.length; i < Math.min(combien, Math.max(departs.length, 3)); i++) {
    departs.push({ boite: new DOMRect(0, 0, 44, 54), image: null, surPlace: false });
  }
  // Les vignettes qui partent du bouton s'étalent en éventail autour de lui.
  const duBouton = departs.filter((d) => !d.surPlace);
  duBouton.forEach((d, i) => {
    d.boite = new DOMRect(boutonX - 22 + (i - (duBouton.length - 1) / 2) * 34, boutonY - 27, 44, 54);
  });

  departs.forEach(({ boite, image }, i) => {
    // Une grande photo part en vignette : au plus 120 px de large, au milieu de la photo d'origine.
    const largeur = Math.min(boite.width, 120);
    const hauteur = largeur * Math.min(1.25, boite.height / boite.width);
    const x = boite.left + boite.width / 2;
    const y = boite.top + boite.height / 2;
    const photo = document.createElement("span");
    photo.className = "envol-photo";
    photo.setAttribute("aria-hidden", "true");
    photo.style.left = `${x - largeur / 2}px`;
    photo.style.top = `${y - hauteur / 2}px`;
    photo.style.width = `${largeur}px`;
    photo.style.height = `${hauteur}px`;
    const dedans = document.createElement("span");
    if (image) {
      const copie = document.createElement("img");
      copie.src = image.currentSrc || image.src;
      copie.alt = "";
      copie.decoding = "sync";
      dedans.append(copie);
    } else {
      dedans.innerHTML =
        '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
    }
    photo.append(dedans);
    document.body.append(photo);
    const retard = i * ENVOL_ECART_MS;
    const echelle = 26 / Math.max(largeur, hauteur);
    // Deux mouvements superposés pour une trajectoire courbe : la boîte file de côté, la photo monte et rapetisse.
    photo.animate([{ transform: "translateX(0)" }, { transform: `translateX(${cibleX - x}px)` }], {
      duration: ENVOL_MS, delay: retard, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both",
    });
    dedans.animate(
      [
        { transform: "translateY(0) scale(1)", opacity: 1 },
        { transform: "translateY(-12px) scale(1.08)", opacity: 1, offset: 0.16 },
        { transform: `translateY(${cibleY - y}px) scale(${echelle})`, opacity: 1, offset: 0.9 },
        { transform: `translateY(${cibleY - y}px) scale(${echelle * 0.5})`, opacity: 0 },
      ],
      { duration: ENVOL_MS, delay: retard, easing: "cubic-bezier(0.5, 0, 0.75, 0.6)", fill: "both" }
    );
    window.setTimeout(() => photo.remove(), retard + ENVOL_MS + 60);
  });

  // À l'arrivée de la première photo : l'onglet saute et le nombre s'écrit dessous. Page défilée, onglet hors de
  // l'écran : le nombre s'écrit en haut, là où les photos sortent, avec le nom de la section.
  window.setTimeout(() => {
    // Un onglet saute franchement ; une grande carte (rôle) ne fait qu'un léger sursaut.
    const saut = o.width > 220 ? "carte-recoit" : "onglet-recoit";
    if (aLEcran) {
      arrivee.classList.remove(saut);
      void arrivee.offsetWidth;
      arrivee.classList.add(saut);
    }
    const plus = document.createElement("span");
    plus.className = "plus-envol";
    plus.setAttribute("aria-hidden", "true");
    plus.textContent = aLEcran ? `+${nombre}` : `+${nombre} · ${(arrivee.dataset.nomEnvol ?? arrivee.textContent ?? "").trim()}`;
    plus.style.left = `${aLEcran ? cibleX : Math.min(window.innerWidth - 90, Math.max(90, cibleX))}px`;
    plus.style.top = `${aLEcran ? Math.min(window.innerHeight - 34, o.bottom - 6) : enDessous ? window.innerHeight - 34 : 6}px`;
    document.body.append(plus);
    window.setTimeout(() => {
      plus.remove();
      arrivee.classList.remove(saut);
    }, 1700 + departs.length * ENVOL_ECART_MS);
  }, ENVOL_MS * 0.9);
}

// « Tout sélectionner » (septième série, 28/12/2026) : les cases qui viennent d'être cochées se posent en vague, en
// diagonale à travers la grille, au lieu de toutes d'un coup. À appeler dans le clic du bouton, AVANT de changer la
// sélection : on retient les cases déjà cochées, puis, une fois l'écran à jour, seules les nouvelles sont animées.
const CASES_COCHEES =
  'input[type="checkbox"]:checked, button[aria-pressed="true"][aria-label^="Sélectionner"], button[aria-pressed="true"][aria-label^="Décocher"], [data-coche="true"]';
export function lancerVagueCoches() {
  if (calme()) return;
  const avant = new Set(document.querySelectorAll<HTMLElement>(CASES_COCHEES));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const nouvelles = Array.from(document.querySelectorAll<HTMLElement>(CASES_COCHEES))
        .filter((c) => !avant.has(c))
        .map((c) => ({ c, r: c.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight);
      if (nouvelles.length < 2) return;
      const haut = Math.min(...nouvelles.map(({ r }) => r.top));
      const gauche = Math.min(...nouvelles.map(({ r }) => r.left));
      for (const { c, r } of nouvelles) {
        const retard = `${Math.min(520, Math.round((r.top - haut) * 0.45 + (r.left - gauche) * 0.3))}ms`;
        const carte = c.closest<HTMLElement>("[data-envol]");
        for (const [el, classe] of [[c, "coche-vague"], [carte, "carte-vague"]] as const) {
          if (!el) continue;
          el.style.setProperty("--retard", retard);
          el.classList.add(classe);
          window.setTimeout(() => {
            el.classList.remove(classe);
            el.style.removeProperty("--retard");
          }, 1100);
        }
      }
    })
  );
}
