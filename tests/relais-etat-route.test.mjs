// Route /api/relais-textos/etat : le relais signale sa pause (ou sa reprise) ; seul le relais authentifié peut le faire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync(new URL('../src/app/api/relais-textos/etat/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function montage({ profil = 'p1', erreurBase = null } = {}) {
  const maj = [];
  const db = { from: (t) => ({ update: (v) => ({ eq: async (c, id) => { maj.push({ t, v, c, id }); return { error: erreurBase }; } }) }) };
  const mocks = {
    'next/server': { NextResponse: { json: (corps, init) => ({ corps, status: init?.status ?? 200 }) } },
    '@/lib/supabase/admin': { createAdminClient: () => db },
    '@/lib/textos/relais': { profilDuRelais: async () => profil },
  };
  const ex = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mocks, n); return mocks[n]; }, ex);
  const appeler = (corps) => ex.POST({ json: async () => corps });
  return { appeler, maj };
}

test('pause : date et raison enregistrées pour le profil du relais', async () => {
  const m = montage();
  const res = await m.appeler({ pause: true, raison: 'Messages ne répond plus' });
  assert.equal(res.status, 200);
  assert.equal(m.maj.length, 1);
  assert.equal(m.maj[0].id, 'p1');
  assert.equal(m.maj[0].v.pause_raison, 'Messages ne répond plus');
  assert.ok(!Number.isNaN(Date.parse(m.maj[0].v.pause_depuis)));
});

test('reprise : la pause est effacée', async () => {
  const m = montage();
  const res = await m.appeler({ pause: false });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(m.maj[0].v)), { pause_depuis: null, pause_raison: null });
});

test('raison trop longue tronquée à 300 caractères', async () => {
  const m = montage();
  await m.appeler({ pause: true, raison: 'x'.repeat(1000) });
  assert.equal(m.maj[0].v.pause_raison.length, 300);
});

test('refusé sans clé valide, sans champ pause, ou si la base échoue', async () => {
  const sans = montage({ profil: null });
  assert.equal((await sans.appeler({ pause: true })).status, 401);
  assert.equal(sans.maj.length, 0);
  assert.equal((await montage().appeler({})).status, 400);
  assert.equal((await montage().appeler({ pause: 'oui' })).status, 400);
  assert.equal((await montage({ erreurBase: { message: 'x' } }).appeler({ pause: true })).status, 503);
});
