// Rapprochements du covoiturage : qui est proposé avec qui selon la distance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

function charger(chemin, mocks = {}) {
  const code = ts.transpileModule(readFileSync(new URL(chemin, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', code)((n) => { if (!(n in mocks)) throw new Error('import non prévu : ' + n); return mocks[n]; }, exports);
  return exports;
}

const distance = charger('../src/lib/geo/distance.ts');
const { suggererRapprochements } = charger('../src/lib/geo/rapprochement.ts', { './distance': distance });

const p = (id, lat, lng, extra = {}) => ({ id, point: lat == null ? null : { lat, lng }, role: null, conducteurId: null, places: null, aVoiture: false, ...extra });
// ~0,01° de latitude = 1,1 km
const PARIS = [48.859, 2.347];
const LYON = [45.764, 4.835];

test('une personne proche d\'un·e conducteur·rice est proposée dans sa voiture', () => {
  const s = suggererRapprochements([p('c', ...PARIS, { role: 'conducteur' }), p('a', 48.87, 2.35), p('lointain', ...LYON)], 15);
  assert.equal(s.length, 1);
  assert.equal(s[0].type, 'voiture');
  assert.equal(s[0].conducteurId, 'c');
  assert.deepEqual(s[0].passagers.map((x) => x.id), ['a']);
});

test('la voiture pleine n\'accepte plus personne', () => {
  const s = suggererRapprochements(
    [p('c', ...PARIS, { role: 'conducteur', places: 1 }), p('x', 48.86, 2.35, { role: 'passager', conducteurId: 'c' }), p('a', 48.87, 2.35)],
    15
  );
  assert.deepEqual(s.filter((x) => x.type === 'voiture'), []);
});

test('deux voisin·es sans conducteur·rice : un groupe, conduit par celui ou celle qui a une voiture', () => {
  const s = suggererRapprochements([p('a', 48.86, 2.35), p('b', 48.87, 2.36, { aVoiture: true }), p('lointain', ...LYON)], 15);
  assert.equal(s.length, 1);
  assert.equal(s[0].type, 'groupe');
  assert.deepEqual([...s[0].ids].sort(), ['a', 'b']);
  assert.equal(s[0].conducteurId, 'b');
});

test('personne sans adresse reconnue ou déjà rangée : jamais proposée', () => {
  const s = suggererRapprochements([p('a', 48.86, 2.35), p('sans', null), p('ppm', 48.861, 2.351, { role: 'ppm' })], 15);
  assert.deepEqual(s, []);
});

test('un groupe ne dépasse pas une voiture (5 personnes)', () => {
  const gens = Array.from({ length: 8 }, (_, i) => p('g' + i, 48.86 + i * 0.001, 2.35));
  const s = suggererRapprochements(gens, 15);
  assert.ok(s.every((x) => x.type === 'groupe' && x.ids.length <= 5));
  assert.ok(s.length >= 1);
});
