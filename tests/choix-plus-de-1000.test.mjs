// Les listes de choix (Casting, Bookings, Essayages) doivent contenir TOUTE la base, pas seulement les 1000 premières
// lignes : PostgREST coupe à 1000 sans erreur, et les noms de fin d'alphabet (Torres…) n'apparaissaient plus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const transpile = (path) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function charger(total) {
  const tous = Array.from({ length: total }, (_, i) => ({ id: `id${String(i).padStart(5, '0')}`, prenom: 'P', nom: `N${i}`, date_naissance: null }));
  const appels = [];
  const fetchAllExports = {};
  new Function('require', 'exports', transpile('../src/lib/supabase/fetch-all.ts'))(() => ({}), fetchAllExports);
  const mocks = {
    'server-only': {},
    '@/lib/supabase/server': {
      createServerSupabaseClient: async () => ({
        rpc: () => ({ range: async (a, b) => { appels.push([a, b]); return { data: tous.slice(a, b + 1), error: null }; } }),
      }),
    },
    '@/lib/supabase/fetch-all': fetchAllExports,
    '@/lib/auth/sections': { hasSectionAccess: () => false },
  };
  const exports = {};
  new Function('require', 'exports', transpile('../src/lib/figurants/choix.ts'))((n) => { assert.ok(n in mocks, n); return mocks[n]; }, exports);
  return { exports, appels };
}

test('1868 profils : tous sont renvoyés, en paquets de 1000', async () => {
  const { exports, appels } = charger(1868);
  const liste = await exports.figurantsChoix();
  assert.equal(liste.length, 1868);
  assert.equal(liste.at(-1).nom, 'N1867');
  // Paquets de 1000 dans l'ordre ; les paquets suivants peuvent être demandés en même temps (ils reviennent vides).
  assert.deepEqual(appels.slice(0, 2), [[0, 999], [1000, 1999]]);
  assert.equal(new Set(liste.map((p) => p.nom)).size, 1868);
});

test('moins de 1000 profils : une seule requête', async () => {
  const { exports, appels } = charger(12);
  assert.equal((await exports.figurantsChoix()).length, 12);
  assert.equal(appels.length, 1);
});

test('fetchAll : 3500 lignes lues en parallèle, dans l\'ordre, sans doublon ; une erreur garde ce qui précède', async () => {
  const ex = {};
  new Function('require', 'exports', transpile('../src/lib/supabase/fetch-all.ts'))(() => ({}), ex);
  const total = 3500;
  const tranche = async (from, to) => ({ data: Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, i) => from + i), error: null });
  const { data, error } = await ex.fetchAll(tranche);
  assert.equal(error, null);
  assert.equal(data.length, total);
  assert.ok(data.every((v, i) => v === i));
  const casse = async (from, to) => (from >= 2000 ? { data: null, error: { message: 'boom' } } : tranche(from, to));
  const r = await ex.fetchAll(casse);
  assert.equal(r.error.message, 'boom');
  assert.equal(r.data.length, 2000);
});
