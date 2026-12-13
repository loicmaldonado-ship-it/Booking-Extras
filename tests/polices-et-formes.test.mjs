// 13/12/2026 — choix de Loïc sur le prototype : polices « Studio » (Clash Display + Satoshi) et boutons « Formes A ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const css = lire('src/app/globals.css');

test('polices : Clash Display et Satoshi hébergées dans le site, jamais chargées chez un tiers', () => {
  const page = lire('src/app/layout.tsx');
  assert.match(page, /path: "\.\/fonts\/ClashDisplay-variable\.woff2", weight: "200 700"/);
  assert.match(page, /path: "\.\/fonts\/Satoshi-variable\.woff2", weight: "300 900"/);
  for (const f of ['ClashDisplay-variable.woff2', 'Satoshi-variable.woff2']) {
    assert.ok(existsSync(new URL(`../src/app/fonts/${f}`, import.meta.url)), `${f} manque`);
  }
  assert.match(css, /--font-display: var\(--font-clash-display\);\s+--font-sans: var\(--font-satoshi\);/);
  assert.doesNotMatch(page + css, /fontshare\.com|fonts\.googleapis\.com/);
  // La règle de sécurité du site n'autorise que ses propres polices.
  assert.match(lire('src/lib/securite/csp.ts'), /font-src 'self' data:/);
});

test('titres : tailles franches, et le titre de projet garde sa police et sa taille', () => {
  assert.match(css, /h1, h2, h3 \{ font-weight: 600; overflow-wrap: break-word; \}/);
  assert.match(css, /h1:not\(\[class\*="__className"\], \[data-titres="libres"\] \*\) \{ font-size: clamp\(/);
  assert.match(css, /h2:not\(\[data-titres="libres"\] \*\) \{ font-size: 1\.5rem;/);
  // L'accueil public règle son titre pour tenir sur une ligne : il garde ses tailles (sinon la page déborde).
  assert.match(lire('src/components/accueil/accueil-public.tsx'), /<div data-titres="libres"/);
});

test('formes : action ronde, choix rectangulaire coché, étiquette à coins droits', () => {
  assert.match(css, /button\[aria-pressed\]:not\(\[class\*="rounded-t-"\], \[data-forme="libre"\]\) \{ border-radius: 7px; box-shadow: none; transform: none; \}/);
  // Le choix actif se lit sans la couleur : une coche écrite devant.
  assert.match(css, /button\[aria-pressed="true"\]:not\(\[class\*="rounded-t-"\], \[class\*="flex-col"\], \[data-forme="libre"\]\)::before \{ content: "✓ "/);
  assert.match(css, /span\[class\*="rounded-full"\]\[class\*="px-"\]:not\(button span, a span\) \{ border-radius: 4px; \}/);
});

test('formes : cases à cocher, jours de calendrier, vignettes, couleurs et réactions restent hors de la règle', () => {
  for (const f of [
    'src/components/ui/case-selection.tsx',
    'src/components/bookings/reserve-panel.tsx',
    'src/components/bookings/calendrier-journees.tsx',
    'src/components/candidatures/calendrier-indispos.tsx',
    'src/components/documents/choix-photos-fiche.tsx',
    'src/components/annonces/affiche-editor.tsx',
    'src/components/equipe-fil/discussion-equipe.tsx',
    'src/components/casting/creneau-presentiel.tsx',
  ]) {
    assert.match(lire(f), /data-forme="libre"/, f);
  }
});
