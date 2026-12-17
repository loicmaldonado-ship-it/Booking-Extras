// 14/12/2026 — Loïc, devant le prototype local : le lien réal dans le nouveau design, « un poil moins clair »
// (réglage « Tamisé »), « Parfait on part là-dessus ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../src/app/partage/casting/[token]/page.tsx', import.meta.url), 'utf8');

test('lien réal : thème « Tamisé », plus de salle sombre', () => {
  assert.match(page, /const THEME_VISIONNAGE = `/);
  assert.match(page, /<style>\{THEME_VISIONNAGE\}<\/style>/);
  assert.doesNotMatch(page, /THEME_SOMBRE|color-scheme: dark|logo-sombre/);
  // Texte foncé sur cadres clairs : les couleurs du site, un cran plus soutenues.
  assert.match(page, /--color-ink: #f4effb;/);
  assert.match(page, /--color-text: #180f26;/);
  // Fond à taches en lavande, qui ne bouge pas quand la page défile ; papier blanc à l'impression.
  assert.match(page, /html body \{\s+background:\s+radial-gradient\(ellipse 34vw 30vh at 0% 100%, #c6b3e8 99\.5%, #0000 100%\) fixed,/);
  assert.match(page, /@media print \{ html body \{ background: white; \} \}/);
  // Sur ordinateur, mêmes formes sur la couche fixée à l'écran du site (défilement fluide, 17/12/2026).
  assert.match(page, /@media \(hover: hover\) and \(pointer: fine\) \{\s+html body \{ background: #d9cdef; \}\s+html body::before \{\s+background:\s+radial-gradient\(ellipse 34vw 30vh at 0% 100%, #c6b3e8 99\.5%, #0000 100%\),/);
});

test('lien réal : le texte reste lisible sur les cadres et sur le fond (contraste AA)', () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const v = (nom) => page.match(new RegExp(`--color-${nom}: (#[0-9a-f]{6});`))[1];
  for (const fond of [v('ink'), v('ink-raised'), v('ink-raised-2'), '#d9cdef', '#c6b3e8', '#bccbb3']) {
    assert.ok(contraste(v('text'), fond) >= 7, `texte sur ${fond}`);
    assert.ok(contraste(v('text-muted'), fond) >= 4.5, `texte discret sur ${fond}`);
  }
  // Textes de statut posés sur un cadre clair.
  for (const nom of ['coral', 'turquoise', 'yellow', 'danger']) {
    assert.ok(contraste(v(nom), v('ink')) >= 4.5, `${nom} sur cadre`);
  }
});
