// « Aujourd'hui » se calcule à Paris, pas en UTC : entre minuit et 1 h–2 h à Paris, toISOString() donne encore la veille
// (calendrier des indisponibilités de l'espace candidat).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/format-date.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);
const auj = (instantUtc) => lib.aujourdhuiIsoParis(new Date(instantUtc));

test('minuit passé à Paris, encore la veille en UTC : on est déjà le lendemain', () => {
  assert.equal(auj('2026-12-04T23:32:00Z'), '2026-12-05'); // hiver, UTC+1
  assert.equal(auj('2026-07-14T22:30:00Z'), '2026-07-15'); // été, UTC+2
});

test('en journée : même jour qu\'en UTC, au format AAAA-MM-JJ', () => {
  assert.equal(auj('2026-12-05T10:00:00Z'), '2026-12-05');
});

test('23h30 à Paris en été : toujours la veille', () => {
  assert.equal(auj('2026-07-14T21:30:00Z'), '2026-07-14');
});
