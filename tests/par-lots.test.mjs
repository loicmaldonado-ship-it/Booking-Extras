// Audit Booking du 05/12/2026 : une liste de plus de ~200 identifiants dans .in() est refusée (« URI too long ») et la
// page s'affichait sans photos, messages, raccords. lireParLots découpe en lots de 150 et lit chaque lot en entier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const compile = (f) => ts.transpileModule(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const fetchAllEx = {};
new Function('exports', compile('src/lib/supabase/fetch-all.ts'))(fetchAllEx);
const ex = {};
new Function('exports', 'require', compile('src/lib/supabase/par-lots.ts'))(ex, () => fetchAllEx);

const ids = Array.from({ length: 320 }, (_, i) => `id-${i}`);

test('lots de 150 au plus, doublons retirés, toutes les lignes rendues', async () => {
  const lots = [];
  const { data, error } = await ex.lireParLots([...ids, 'id-0'], async (lot, from) => {
    if (from === 0) lots.push(lot.length);
    return { data: from === 0 ? lot.map((id) => ({ id })) : [], error: null };
  });
  assert.equal(error, null);
  assert.deepEqual(lots, [150, 150, 20]);
  assert.equal(data.length, 320);
});

test('un lot de plus de 1000 lignes est lu jusqu’au bout', async () => {
  const { data } = await ex.lireParLots(['a'], async (_lot, from, to) => ({
    data: from >= 2500 ? [] : Array.from({ length: Math.min(to - from + 1, 2500 - from) }, (_, i) => from + i),
    error: null,
  }));
  assert.equal(data.length, 2500);
});

test('une erreur remonte (plus de page vide sans explication)', async () => {
  const { error } = await ex.lireParLots(ids, async (lot) => ({ data: null, error: lot[0] === 'id-150' ? { message: 'URI too long' } : null }));
  assert.equal(error?.message, 'URI too long');
});

test('liste vide : aucune requête', async () => {
  let appels = 0;
  const { data } = await ex.lireParLots([], async () => { appels++; return { data: [], error: null }; });
  assert.equal(appels, 0);
  assert.deepEqual(data, []);
});

test('la journée Bookings lit les listes de personnes par lots', () => {
  const page = readFileSync(new URL('../src/app/bookings/documents/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /\.in\("figurant_id", figurantIds\)/);
  assert.doesNotMatch(page, /\.in\("booking_id", bookingIds\)/);
  assert.doesNotMatch(page, /\.in\("id", geoIds\)/);
});
