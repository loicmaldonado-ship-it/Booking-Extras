import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/casting/data.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mocks = {
  '@/lib/noms': { trierParNom: (x) => x },
  '@/lib/supabase/admin': { createAdminClient: () => ({}) },
  '@/lib/supabase/signed-urls': { getCachedSignedUrls: async () => new Map() },
};
const lib = {};
new Function('require', 'exports', code)((n) => mocks[n], lib);

test('onglet demandé dans l’adresse : identifiant valide, « aucun », sinon rien (jamais de valeur libre)', () => {
  const id = '3f2b8a6e-1c4d-4e5f-8a9b-0c1d2e3f4a5b';
  assert.equal(lib.ongletDemande(id), id);
  assert.equal(lib.ongletDemande('aucun'), 'aucun');
  assert.equal(lib.ongletDemande(undefined), null);
  assert.equal(lib.ongletDemande(''), null);
  assert.equal(lib.ongletDemande("x' or 1=1"), null);
  assert.equal(lib.ongletDemande('tous'), null);
});

// Requête factice : enregistre les filtres demandés par getCastingRoles.
function requeteFactice(appels) {
  const q = { select: () => q, eq: (c, v) => (appels.push(['eq', c, v]), q), is: (c, v) => (appels.push(['is', c, v]), q), order: () => q, returns: async () => ({ data: [] }) };
  return q;
}
async function filtres(categorie, onglet) {
  const appels = [];
  const l = {};
  const m = { ...mocks, '@/lib/supabase/admin': { createAdminClient: () => ({ from: () => requeteFactice(appels) }) } };
  new Function('require', 'exports', code)((n) => m[n], l);
  await l.getCastingRoles('p1', categorie, onglet);
  return appels;
}

test('rôles filtrés par onglet : un épisode, les rôles sans onglet, ou tout', async () => {
  const id = '3f2b8a6e-1c4d-4e5f-8a9b-0c1d2e3f4a5b';
  assert.deepEqual(await filtres(null, id), [['eq', 'projet_id', 'p1'], ['eq', 'onglet_id', id]]);
  assert.deepEqual(await filtres(null, 'aucun'), [['eq', 'projet_id', 'p1'], ['is', 'onglet_id', null]]);
  assert.deepEqual(await filtres('silhouette', null), [['eq', 'projet_id', 'p1'], ['eq', 'categorie_cachet', 'silhouette']]);
});
