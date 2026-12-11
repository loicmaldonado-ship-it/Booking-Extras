import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAll } from '../src/lib/supabase/fetch-all.ts';

// Imite un builder Supabase : .range() modifie la requête partagée, la plage est lue au moment du .then().
function builderPartage(total) {
  const b = { de: 0, a: 0,
    range(de, a) { b.de = de; b.a = a; return b; },
    then(ok, ko) {
      const de = b.de, a = b.a;
      return new Promise((r) => setTimeout(r, 1)).then(() => ({ data: Array.from({ length: Math.max(0, Math.min(a, total - 1) - de + 1) }, (_, i) => de + i), error: null })).then(ok, ko);
    } };
  return b;
}

test('fetchAll : une requête partagée entre paquets lit bien toutes les lignes, sans trou ni doublon', async () => {
  const requete = builderPartage(4500);
  const { data } = await fetchAll((a, b) => requete.range(a, b));
  assert.equal(data.length, 4500);
  assert.equal(new Set(data).size, 4500);
});
