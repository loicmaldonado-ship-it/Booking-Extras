import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const m = {};
new Function('exports', ts.transpileModule(lire('src/lib/bookings/cartes-trombi-regles.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m);
const table = lire('src/components/bookings/bookings-table.tsx');

// 30/12/2026, Loïc : « Garde les deux comme ça on a le choix d'adapter quand y'a du monde ».

test('trois styles de cartes, les classiques par défaut', () => {
  assert.deepEqual(m.STYLES_CARTES.map((s) => s.value), ['actuelles', 'portrait', 'visages']);
  assert.equal(m.styleCartesLu(null), 'actuelles');
  assert.equal(m.styleCartesLu('n-importe-quoi'), 'actuelles');
  assert.equal(m.styleCartesLu('portrait'), 'portrait');
  assert.equal(m.styleCartesLu('visages'), 'visages');
  // Sans choix retenu, la page s'ouvre comme avant.
  assert.match(table, /useState<StyleCartes>\("actuelles"\)/);
});

test('la grille : classiques inchangées, Visages huit par ligne', () => {
  assert.equal(m.grilleCartes('actuelles'), 'grid-cols-2 items-start gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5');
  assert.match(m.grilleCartes('visages'), /lg:grid-cols-8/);
  assert.match(m.grilleCartes('portrait'), /items-stretch .*lg:grid-cols-5/);
  assert.match(table, /<div className=\{cn\("grid", grilleCartes\(styleCartes\)\)\}>/);
});

test('le choix est retenu sur le navigateur, lu après l’affichage', () => {
  assert.match(table, /setStyleCartes\(styleCartesLu\(window\.localStorage\.getItem\(MEMOIRE_STYLE_CARTES\)\)\)/);
  assert.match(table, /window\.localStorage\.setItem\(MEMOIRE_STYLE_CARTES, style\)/);
  assert.match(table, /aria-pressed=\{styleCartes === c\.value\}/);
});

test('les nouvelles cartes gardent la case de sélection en premier et le statut en toutes lettres', () => {
  for (const nom of ['cartePortrait', 'carteVisage']) {
    const debut = table.indexOf(`function ${nom}(r: Row)`);
    assert.ok(debut > 0, nom);
    const corps = table.slice(debut, debut + 9000);
    // La sélection est la première case de la carte (barre du bas, envols, « Sélectionner le groupe »).
    const premiere = corps.indexOf('type="checkbox"');
    assert.match(corps.slice(premiere, premiere + 120), /checked=\{selected\.has\(r\.id\)\}/);
    assert.match(corps, /data-envol=\{r\.figurant_id\}/);
  }
  // Jamais la couleur seule : contour noir quand la carte est cochée, statut écrit sur la carte Visages.
  assert.match(table, /selected\.has\(r\.id\) \? "border-text ring-2 ring-text" : "border-border"/);
  assert.match(table, /\{libelleStatut\(r\)\}/);
  // Le détail d'une carte est le même bloc pour les classiques et Portrait.
  assert.equal(table.split('{ouverte && detailsCarte(r)}').length - 1, 2);
  assert.match(lire('src/app/aide/page.tsx'), /Trois styles de cartes\./);
});
