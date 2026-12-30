import { titreAffiche } from "./titre-regles";

// Titre de l'onglet du navigateur, tenu côté navigateur : les pages donnent leur titre avec ce qu'elles ont déjà lu
// (aucune lecture de plus en base), la cloche donne son compteur. Le site (Next) garde la main sur son propre titre :
// dès qu'il le change — autre page, page publique avec son titre à elle —, ce titre-là redevient la base.

let titre: string | null = null;
let compteur = 0;
// Titre voulu par le site lui-même, et dernier titre posé ici.
let base: string | null = null;
let pose: string | null = null;
let veille: number | null = null;

function appliquer() {
  if (typeof document === "undefined") return;
  // Le site a changé le titre depuis notre dernier passage : c'est la nouvelle base.
  if (base === null || (pose !== null && document.title !== pose && document.title !== "")) base = document.title;
  if (titre === null && compteur === 0) {
    // Plus rien à dire : on rend le titre du site et on arrête de veiller.
    if (pose !== null && document.title === pose && base) document.title = base;
    pose = null;
    base = null;
    if (veille !== null) {
      window.clearInterval(veille);
      veille = null;
    }
    return;
  }
  const voulu = titreAffiche(base || "Booking Extras", titre, compteur);
  if (document.title !== voulu) document.title = voulu;
  pose = voulu;
  // Filet : le site peut reposer son titre sans prévenir (page rechargée par une action) — on le remet.
  if (veille === null) veille = window.setInterval(appliquer, 1500);
}

export function definirTitreOnglet(nouveau: string | null) {
  titre = nouveau && nouveau.trim() ? nouveau.trim() : null;
  appliquer();
}

export function definirCompteurOnglet(n: number) {
  compteur = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  appliquer();
}
