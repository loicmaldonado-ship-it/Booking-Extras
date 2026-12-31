import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as r from '../src/lib/candidatures/deja-venu-regles.ts';

const lire = (x) => readFileSync(new URL(`../${x}`, import.meta.url), 'utf8');
const auj = '2026-12-31';
const j = (projet_id, date, projet = projet_id.toUpperCase()) => ({ projet_id, date, projet });

test('journées passées, la dernière avec son projet ; l\'année seulement si elle change', () => {
  const h = r.habitudeDe([j('hg', '2026-11-12'), j('hg', '2026-11-03'), j('b', '2026-10-01'), j('hg', '2027-01-05')], ['hg', 'b'], auj);
  assert.deepEqual(h, { tournages: 2, journees: 3, derniere: { date: '2026-11-12', projet: 'HG' } });
  assert.equal(r.phraseHabitude(h, auj), 'Déjà venu·e : 3 journées, la dernière le 12/11 sur HG');
  assert.equal(r.phraseHabitude(r.habitudeDe([j('hg', '2025-03-02')], null, auj), auj), 'Déjà venu·e : 1 journée, le 02/03/2025 sur HG');
});

test('projet d\'une autre équipe : compté comme avant, jamais nommé ni daté', () => {
  const h = r.habitudeDe([j('secret', '2026-11-12'), j('hg', '2026-05-01')], ['hg'], auj);
  assert.equal(r.phraseHabitude(h, auj), 'Déjà venu·e : 1 journée, le 01/05 sur HG');
  const ailleurs = r.habitudeDe([j('secret', '2026-11-12')], ['hg'], auj);
  assert.equal(ailleurs.derniere, null);
  assert.equal(r.phraseHabitude(ailleurs, auj), 'Habitué·e · 1 tournage');
});

test('rien à dire pour une première fois ; à venir seulement : pas « déjà venu·e »', () => {
  assert.equal(r.phraseHabitude(r.JAMAIS_VENU, auj), null);
  assert.equal(r.phraseHabitude(r.habitudeDe([j('hg', auj), j('hg', '2027-02-01')], null, auj), auj), 'Habitué·e · 1 tournage');
});

test('lecture complète (au-delà de 1000 lignes), journées confirmées seulement, avec les accès de la personne', () => {
  const o = lire('src/lib/candidatures/onglets.ts');
  assert.match(o, /lireParLots<Ligne>\(figurantIds/);
  assert.match(o, /\.eq\("statut", "confirmé"\)/);
  assert.match(o, /\.order\("id"\)\s+\.range\(from, to\)/);
  assert.equal((lire('src/app/candidatures/page.tsx').match(/getHabitudes\(/g) ?? []).length, 2);
  assert.match(lire('src/app/candidatures/page.tsx'), /filter\(\(id\): id is string => !!id\),\s+accessibleIds\s+\)/);
});
