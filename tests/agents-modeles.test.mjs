import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/casting/agents-modeles.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function charger({ existant = null, echec = false } = {}) {
  const ecritures = [];
  const db = {
    from: (table) => {
      const q = {
        select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q, returns: async () => ({ data: [] }),
        maybeSingle: async () => ({ data: existant }),
        update: (v) => (ecritures.push(['update', table, v]), q),
        insert: async (v) => { if (echec) throw new Error('base indisponible'); ecritures.push(['insert', table, v]); return {}; },
      };
      return q;
    },
  };
  const lib = {};
  new Function('require', 'exports', code)((n) => (n === 'server-only' ? {} : { createAdminClient: () => db }), lib);
  return { lib, ecritures };
}
const base = { equipeId: 'eq1', projetId: 'p1', nomProjet: 'Heureux Gagnants', sujet: 'S', corps: 'C' };

test('nom automatique : projet, date et heure de Paris', () => {
  const { lib } = charger();
  assert.equal(lib.nomModeleAgent('Heureux Gagnants', new Date('2026-12-04T13:32:00Z')), 'Heureux Gagnants — 04/12/2026 14:32');
});

test('nouveau message : enregistré avec son projet et son équipe', async () => {
  const { lib, ecritures } = charger();
  await lib.enregistrerModeleAgent(base);
  assert.equal(ecritures.length, 1);
  assert.equal(ecritures[0][0], 'insert');
  assert.deepEqual({ ...ecritures[0][2], nom: undefined }, { equipe_id: 'eq1', projet_id: 'p1', nom: undefined, sujet: 'S', corps: 'C' });
  assert.match(ecritures[0][2].nom, /^Heureux Gagnants — \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('message identique déjà enregistré : pas de doublon, il remonte en tête', async () => {
  const { lib, ecritures } = charger({ existant: { id: 'm1' } });
  await lib.enregistrerModeleAgent(base);
  assert.equal(ecritures.length, 1);
  assert.equal(ecritures[0][0], 'update');
  assert.ok(ecritures[0][2].updated_at);
});

test('base indisponible : aucune erreur remontée (les mails sont déjà partis)', async () => {
  const { lib } = charger({ echec: true });
  await assert.doesNotReject(lib.enregistrerModeleAgent(base));
});

test('équipe inconnue : aucune requête', async () => {
  const { lib } = charger();
  assert.deepEqual(await lib.modelesAgentsEquipe([]), []);
});
