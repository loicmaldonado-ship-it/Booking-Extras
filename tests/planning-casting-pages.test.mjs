// Planning du casting présentiel : répartition des créneaux sur les feuilles (14/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
const js = ts.transpileModule(lire('src/lib/casting-presentiel/planning-pages.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { paginerPlanning, heureCourte } = ex;

const M = { premiere: 300, suivantes: 400, ligne: 100, vide: 50, entre: 10 };
const noms = (pages) => pages.map((p) => p.map((b) => `${b.cle}${b.suite ? '+' : ''}:${b.lignes.join('')}`));

test('tout tient sur une feuille : une seule page, rien de marqué « suite »', () => {
  assert.deepEqual(noms(paginerPlanning([{ cle: 'a', lignes: [1] }, { cle: 'b', lignes: [2] }], M)), [['a:1', 'b:2']]);
});

test('un créneau trop long continue sur la feuille suivante, marqué « suite », sans perdre personne', () => {
  const pages = paginerPlanning([{ cle: 'a', lignes: [1, 2, 3, 4, 5, 6, 7, 8] }], M);
  assert.deepEqual(noms(pages), [['a:123'], ['a+:4567'], ['a+:8']]);
  assert.equal(pages.flat().flatMap((b) => b.lignes).length, 8);
});

test('un créneau qui ne peut plus loger une seule ligne passe entier à la feuille suivante', () => {
  // a prend 200 ; pour b il reste 100 moins 10 d'écart : pas la place d'une ligne.
  assert.deepEqual(noms(paginerPlanning([{ cle: 'a', lignes: [1, 2] }, { cle: 'b', lignes: [3, 4] }], M)), [['a:12'], ['b:34']]);
});

test('un créneau vide garde sa place dans l’ordre de la journée', () => {
  assert.deepEqual(noms(paginerPlanning([{ cle: 'a', lignes: [1] }, { cle: 'vide', lignes: [] }, { cle: 'c', lignes: [2] }], M)), [['a:1', 'vide:', 'c:2']]);
});

test('l’ordre des créneaux et des profils n’est jamais changé', () => {
  const blocs = [{ cle: 'a', lignes: [1, 2] }, { cle: 'b', lignes: [3, 4, 5] }, { cle: 'c', lignes: [6] }];
  assert.deepEqual(paginerPlanning(blocs, M).flat().flatMap((b) => b.lignes), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(paginerPlanning([], M), []);
  assert.equal(heureCourte('10:00:00'), '10:00');
});

test('la feuille : fil de la journée avec une zone Notes, sans statut ni tableau', () => {
  const page = lire('src/app/casting/presentiel/journee/planning/page.tsx');
  assert.match(page, />Notes</);
  assert.match(page, /r\.notes/);
  assert.doesNotMatch(page, /r\.statut/);
  assert.doesNotMatch(page, /<table/);
});
