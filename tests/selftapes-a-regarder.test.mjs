import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as r from '../src/lib/casting/selftapes-vues-regles.ts';

const lire = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8');
const compte = '2026-10-01T00:00:00+00:00';
const e = (submitted_at) => ({ id: 'a', submitted_at });

test('à regarder : reçue, pas ouverte ; une nouvelle version le redevient', () => {
  assert.equal(r.aRegarder(e(null), new Map(), compte), false);
  assert.equal(r.aRegarder(e('2026-12-30T10:00:00+00:00'), new Map(), compte), true);
  const vues = new Map([['a', '2026-12-30T10:00:00+00:00']]);
  assert.equal(r.aRegarder(e('2026-12-30T10:00:00+00:00'), vues, compte), false);
  assert.equal(r.aRegarder(e('2026-12-31T09:00:00+00:00'), vues, compte), true);
});

test('une personne qui arrive dans l\'équipe ne reçoit pas tout l\'historique', () => {
  assert.equal(r.aRegarder(e('2026-09-15T10:00:00+00:00'), new Map(), compte), false);
});

test('la phrase s\'accorde, et ne dit rien à zéro', () => {
  assert.equal(r.phraseARegarder(0), null);
  assert.equal(r.phraseARegarder(1), '1 selftape à regarder');
  assert.equal(r.phraseARegarder(3), '3 selftapes à regarder');
});

test('l\'accès au projet est vérifié avant de noter ; l\'historique est repris ; table fermée au public', () => {
  const a = lire('src/lib/casting/selftapes-vues-actions.ts');
  assert.ok(a.indexOf('checkProjetAccess(e.projet_id)') < a.indexOf('await noterSelftapeVue('));
  const f = lire('src/lib/casting/fiche-rapide.ts');
  assert.ok(f.indexOf('if (refus) return') < f.indexOf('await noterSelftapeVue('));
  const m = lire('supabase/migrations/20261231000004_selftapes_vues.sql');
  assert.match(m, /cross join public\.profiles/);
  assert.match(m, /revoke all .* from public, anon, authenticated/);
  assert.match(m, /grant all on public\.casting_selftapes_vues to service_role/);
});

test('lecture ratée : rien n\'est déclaré à regarder', () => {
  assert.match(lire('src/lib/casting/selftapes-vues.ts'), /if \(error \|\| !compte\) return \[\];/);
});
