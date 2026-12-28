// Boutons visibles (demande de Loïc, 05/12/2026) : plus de petits liens en simple texte pour les actions (« Changer de
// projet », « Annuler », « Modifier », ×…). Tout passe par Button / ButtonLink / AnchorButton (contour, texte franc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('le bouton a une taille « petit » et « icône », et un style cerclé rouge pour retirer', () => {
  const src = lire('src/components/ui/button.tsx');
  assert.match(src, /petit: "text-xs px-3 py-1 gap-1"/);
  assert.match(src, /icone: "text-xs h-6 w-6 p-0"/);
  assert.match(src, /ghostDanger: "[^"]*border border-border-strong[^"]*"/);
});

// Annonces + Candidatures fusionnées (09/12/2026) : « Changer d'annonce » est devenu « ← Toutes les annonces » (BackLink,
// un ButtonLink) dans l'en-tête commun de l'annonce.
test('« ← Toutes les annonces » est un vrai bouton dans l\'en-tête de l\'annonce', () => {
  const src = lire('src/app/candidatures/page.tsx');
  assert.match(src, /<BackLink href=\{accesAnnonce \? "\/annonces" : "\/candidatures"\} label="Toutes les annonces" \/>/);
  assert.match(lire('src/components/ui/back-link.tsx'), /<ButtonLink/);
});

test('« Changer de projet » / « Changer d\'annonce » sont de vrais boutons partout', () => {
  for (const f of [
    // La journée de tournage reprend ce bandeau (Bookings en une seule page, 12/12/2026).
    'src/components/bookings/entete-projet.tsx',
    'src/app/casting/page.tsx',
    'src/app/casting/presentiel/page.tsx',
  ]) {
    const src = lire(f);
    const m = src.match(/<(\w+)[^>]*>\s*Changer d(?:e projet|&apos;annonce)/);
    assert.ok(m, f);
    assert.match(m[1], /^(ButtonLink|AnchorButton)$/, f);
  }
});

test('retours de page et boutons ✎ / × : composant bouton', () => {
  assert.match(lire('src/components/ui/back-link.tsx'), /<ButtonLink variant="ghost" taille="petit"/);
  assert.match(lire('src/components/documents/back-to-journee.tsx'), /<ButtonLink variant="ghost" taille="petit"/);
  const besoins = lire('src/components/bookings/besoins-panel.tsx');
  assert.ok(!/<button[^>]*className="text-text hover:text-coral"/.test(besoins));
  assert.match(besoins, /variant="ghostDanger" taille="icone"/);
});

// 10/12/2026 : style « Relief » ; 28/12/2026 : finition « Satin » choisie par Loïc parmi quatre essayées sur le site local.
test('boutons « Satin » : reflet, trait d\'un pixel, ombre courte ; ne bougent pas ; choix à coche et onglets épargnés', () => {
  const src = lire('src/components/ui/button.tsx');
  assert.match(src, /"btn inline-flex/);
  for (const v of ['primary', 'turquoise', 'danger']) assert.match(src, new RegExp(`${v}: "btn-plein `));
  assert.doesNotMatch(src, /bg-ink\/70/);
  const css = lire('src/app/globals.css');
  const bloc = css.slice(css.indexOf('Boutons « Satin »'));
  assert.match(bloc, /@layer components \{/);
  const actions = ':is(.btn, :is(button, a)[class*="border-border-strong"]):not([aria-pressed], [class*="rounded-t-"], [role="tab"])';
  // Reflet + ombre dans la couche : une classe utilitaire (ombre, anneau de sélection) garde la priorité.
  assert.ok(bloc.includes(`${actions} {\n    background-image: linear-gradient(`));
  assert.match(bloc, /box-shadow: inset 0 1px 0 rgb\(255 255 255 \/ 0\.9\), 0 1px 1\.5px rgb\(24 15 38 \/ 0\.18\);/);
  // Plus de soulèvement au survol ; au clic le bouton se creuse sans bouger.
  const satin = bloc.slice(0, bloc.indexOf('Raccourcis du bandeau'));
  assert.doesNotMatch(satin.replace(/:is\(\[aria-pressed\], \[class\*="rounded-t-"\], \[role="tab"\]\)[^{]*\{[^}]*\}/g, ''), /translateY/);
  // Onglets et liens de choix : relief d'avant, inchangé.
  assert.ok(bloc.includes(':is([aria-pressed], [class*="rounded-t-"], [role="tab"]):hover:not(:disabled) {\n      transform: translateY(-1.5px);'));
  assert.ok(bloc.includes(`${actions}:active:not(:disabled) {\n    transform: none;`));
  assert.match(bloc, /button:active:not\(:disabled\) \{ transform: scale\(0\.97\); \}/);
  // Trait d'un pixel, hors couche ; seuls les contours entiers de 2 px sont affinés ; le survol garde ses couleurs.
  assert.match(css, /:root \{ --satin-trait: #6f58a3; \}/);
  assert.match(bloc, /\[class~="border-2"\]:not\(\[aria-pressed\], \[class\*="rounded-t-"\], \[role="tab"\]\) \{ border-width: 1px; \}/);
  for (const c of ['text', 'danger', 'coral']) assert.match(bloc, new RegExp(`\\[class\\*="hover:border-${c}"\\][^{]*:hover \\{ border-color: var\\(--color-${c}\\); \\}`));
  assert.match(bloc, /\.bandeau-actions [^{]*\{[^}]*border: 1px solid var\(--satin-trait\);/);
  assert.match(bloc, /prefers-reduced-motion: reduce[^}]*\{[^}]*transition: none !important; transform: none !important/);
});
