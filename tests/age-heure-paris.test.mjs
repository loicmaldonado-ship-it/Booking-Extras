// L'âge se calcule avec la date du jour À PARIS, pas celle du serveur (UTC) : entre minuit et 1 h–2 h à Paris, un serveur
// en UTC retardait d'un jour, et une personne qui a 16 ans « aujourd'hui » était encore comptée 15 (seuil des annonces).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/documents/fields.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);
const age = (naissance, instantUtc) => lib.computeAge(naissance, new Date(instantUtc));

test('minuit passé à Paris, encore la veille en UTC : l\'anniversaire du jour compte', () => {
  // 4 décembre 23h32 UTC = 5 décembre 00h32 à Paris (hiver, UTC+1).
  assert.equal(age('2010-12-05', '2026-12-04T23:32:00Z'), 16);
  assert.equal(age('2010-12-06', '2026-12-04T23:32:00Z'), 15);
});

test('en été (UTC+2) : le décalage de deux heures est pris en compte', () => {
  // 14 juillet 22h30 UTC = 15 juillet 00h30 à Paris.
  assert.equal(age('2010-07-15', '2026-07-14T22:30:00Z'), 16);
  assert.equal(age('2010-07-15', '2026-07-14T21:30:00Z'), 15); // 23h30 à Paris : pas encore
});

test('journée ordinaire : anniversaire, veille et lendemain', () => {
  const midi = '2026-06-10T10:00:00Z';
  assert.equal(age('2010-06-10', midi), 16);
  assert.equal(age('2010-06-11', midi), 15);
  assert.equal(age('2010-06-09', midi), 16);
  assert.equal(age('1990-01-01', midi), 36);
});

test('date absente ou illisible : pas d\'âge', () => {
  assert.equal(lib.computeAge(null), null);
  assert.equal(lib.computeAge(''), null);
  assert.equal(lib.computeAge('pas une date'), null);
  assert.equal(lib.computeAge('2010-13-40'), null);
});
