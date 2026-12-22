// Lien réal « tout le casting » : Rôles / Silhouettes / Doublures séparés, une partie à la fois, et un bouton
// seulement quand un rôle de la partie est visible (22/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const code = ts.transpileModule(lire('../src/lib/casting/parties-lien.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const lib = {};
new Function('require', 'exports', code)(() => ({}), lib);
const r = (...cats) => cats.map((categorie_cachet) => ({ categorie_cachet }));

test('une partie n’apparaît qu’avec au moins un rôle visible, dans l’ordre Rôles, Silhouettes, Doublures', () => {
  assert.deepEqual(lib.partiesVisibles(r()), []);
  assert.deepEqual(lib.partiesVisibles(r('silhouette')), ['silhouette']);
  assert.deepEqual(lib.partiesVisibles(r('doublure', 'role', 'doublure')), ['role', 'doublure']);
});

test('partie affichée : celle demandée si visible, sinon la première', () => {
  assert.equal(lib.partieAffichee('silhouette', ['role', 'silhouette']), 'silhouette');
  assert.equal(lib.partieAffichee('doublure', ['role', 'silhouette']), 'role');
  assert.equal(lib.partieAffichee(undefined, ['silhouette', 'doublure']), 'silhouette');
  assert.equal(lib.partieAffichee("x' or 1=1", ['role']), 'role');
  assert.equal(lib.partieAffichee('role', []), null);
});

test('la page filtre sur la partie choisie, seulement pour le lien « tout le casting »', () => {
  const page = lire('../src/app/partage/casting/[token]/page.tsx');
  assert.match(page, /const parties = categorieLien === null \? partiesVisibles\(tousRolesVisibles\) : \[\];/);
  assert.match(page, /const rolesAvecProfils = rolesDeLaPartie\.filter\(/);
  assert.match(page, /aria-label="Parties du casting"/);
});
