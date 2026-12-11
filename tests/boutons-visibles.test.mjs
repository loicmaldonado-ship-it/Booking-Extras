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

// 10/12/2026 : style « Relief » choisi par Loïc parmi quatre propositions essayées sur le site local.
test('boutons en relief : ombre douce, soulèvement au survol, enfoncement au clic, coupés si mouvement réduit', () => {
  const src = lire('src/components/ui/button.tsx');
  assert.match(src, /"btn inline-flex/);
  for (const v of ['primary', 'turquoise', 'danger']) assert.match(src, new RegExp(`${v}: "btn-plein `));
  assert.doesNotMatch(src, /bg-ink\/70/);
  const css = lire('src/app/globals.css');
  const bloc = css.slice(css.indexOf('Boutons en relief'));
  assert.match(bloc, /@layer components \{/);
  assert.match(bloc, /\.btn, :is\(button, a\)\[class\*="border-border-strong"\] \{\s*box-shadow:/);
  assert.match(bloc, /:hover:not\(:disabled\) \{\s*transform: translateY\(-1\.5px\)/);
  assert.match(bloc, /button:active:not\(:disabled\) \{ transform: scale\(0\.97\); \}/);
  assert.match(bloc, /prefers-reduced-motion: reduce[^}]*\{[^}]*transition: none !important; transform: none !important/);
});
