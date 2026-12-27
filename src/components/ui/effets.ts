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
  const avion = document.createElement("span");
  avion.className = "avion-envoi";
  avion.setAttribute("aria-hidden", "true");
  avion.style.left = `${x - 14}px`;
  avion.style.top = `${y - 14}px`;
  avion.innerHTML =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M21.5 2.5 2.5 10l7 3 3 7z"/><path d="M21.5 2.5 9.5 13"/></svg>';
  document.body.append(avion);
  window.setTimeout(() => avion.remove(), 1200);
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
