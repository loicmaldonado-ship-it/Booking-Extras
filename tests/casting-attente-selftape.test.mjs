// « En attente de selftape » : statut du casting seulement (15/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const charger = (chemin, mocks = {}) => {
  const js = ts.transpileModule(lire(chemin), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const ex = {};
  new Function('require', 'exports', js)((n) => mocks[n], ex);
  return ex;
};
const bookingsTypes = charger('../src/lib/bookings/types.ts');
const castingTypes = charger('../src/lib/casting/types.ts', {
  '@/lib/bookings/types': bookingsTypes,
  '@/lib/format-date': { formatDateShort: (d) => d, formatDateLong: (d) => d },
});

test('le casting propose « En attente de selftape », juste après « Incomplet », en violet', () => {
  const valeurs = castingTypes.CASTING_STATUTS.map((s) => s.value);
  assert.equal(valeurs[valeurs.indexOf('proposé') + 1], 'attente_selftape');
  assert.equal(castingTypes.castingStatutLabel('attente_selftape'), 'En attente de selftape');
  assert.equal(castingTypes.castingStatutTone('attente_selftape'), 'violet');
  assert.equal(castingTypes.castingStatutTone('envoyé'), bookingsTypes.statutTone('envoyé'), 'les autres cartes gardent leur couleur');
  assert.equal(new Set(valeurs).size, valeurs.length);
});

test('les Bookings ne le proposent pas', () => {
  assert.ok(!bookingsTypes.STATUTS.some((s) => s.value === 'attente_selftape'));
});

test('le serveur accepte les statuts du casting et la base les autorise', () => {
  const actions = lire('../src/lib/casting/actions.ts');
  assert.match(actions, /validateCastingBulkStatusRequest\(entryIds, statut, CASTING_STATUTS\.map/);
  assert.match(actions, /if \(!CASTING_STATUTS\.some\(\(s\) => s\.value === statut\)\) return \{ error: "Statut invalide\." \};/);
  const migration = lire('../supabase/migrations/20261215000001_statut_attente_selftape.sql');
  for (const table of ['casting_entries', 'casting_presentiel_entries']) {
    assert.match(migration, new RegExp(`alter table public\\.${table} add constraint ${table}_statut_check check \\(statut = any \\(array\\[[^\\]]*'attente_selftape'`));
  }
  for (const v of castingTypes.CASTING_STATUTS.map((s) => s.value)) assert.ok(migration.includes(`'${v}'`), v);
});
