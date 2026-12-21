// « Période : » au lieu de « Dates : » quand l'annonce porte sur une période (21/12/2026) : sinon les candidat·es
// croient tourner tous les jours du 15 février au 30 avril.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const code = ts.transpileModule(lire('../src/lib/format-date.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);
const jours = (...d) => d.map((date) => ({ date }));
const suite = (debut, n) => Array.from({ length: n }, (_, i) => {
  const d = new Date(`${debut}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + i);
  return { date: d.toISOString().slice(0, 10) };
});

test('quelques jours séparés : « Dates »', () => {
  assert.equal(lib.intituleDatesAnnonce(jours('2027-02-15', '2027-02-20')), 'Dates');
  assert.equal(lib.intituleDatesAnnonce(jours('2027-02-15', '2027-02-16')), 'Dates');
  assert.equal(lib.intituleDatesAnnonce([]), 'Dates');
});

test('une période (3 jours qui se suivent ou plus) : « Période »', () => {
  assert.equal(lib.intituleDatesAnnonce(suite('2027-02-15', 75)), 'Période');
  assert.match(lib.formatAnnonceDatesLabel(suite('2027-02-15', 75), null), /^du .* au /);
});

test('deux périodes : « Périodes »', () => {
  assert.equal(lib.intituleDatesAnnonce([...suite('2027-02-15', 5), ...suite('2027-03-10', 4)]), 'Périodes');
});

test('jours isolés et période : « Dates et période »', () => {
  assert.equal(lib.intituleDatesAnnonce([...jours('2026-12-25'), ...suite('2027-02-15', 75)]), 'Dates et période');
});

test('cartes, page pour postuler et affiche utilisent l’intitulé', () => {
  assert.match(lire('../src/components/candidats/annonces-ouvertes.tsx'), /\{dates\.intitule\} : /);
  assert.match(lire('../src/app/postuler/[token]/page.tsx'), /\{intituleDatesAnnonce\(annonceDates\)\} : /);
  assert.match(lire('../src/app/annonces/[id]/poster/route.tsx'), /intituleDatesAnnonce\(annonceDates\)/);
});
