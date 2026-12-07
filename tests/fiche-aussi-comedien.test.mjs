import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('migration : colonne aussi_comedien (est_comedien et la visibilité ne changent pas)', () => {
  assert.match(lire('supabase/migrations/20261207000001_figurant_aussi_comedien.sql'), /add column if not exists aussi_comedien boolean not null default false/);
});

test('envoi vers un rôle : la personne reste sur SA fiche, cochée aussi comédien·ne (plus de deuxième fiche)', () => {
  const a = lire('src/lib/casting/actions.ts');
  assert.match(a, /const targetFigurantId = figurantId;/);
  assert.match(a, /update\(\{ aussi_comedien: true \}\)\.eq\("id", figurantId\)/);
  assert.doesNotMatch(a, /findOrCreateComedienTwin/);
  assert.match(lire('src/lib/casting/rejoindre-actions.ts'), /update\(\{ aussi_comedien: true \}\)/);
  assert.match(lire('src/app/candidatures/[id]/page.tsx'), /const bookingFigurantId = f\.id;/);
  assert.equal(existsSync(new URL('../src/lib/figurants/comedien-twin.ts', import.meta.url)), false);
});

test('Base Profils : onglet Comédien·nes = fiches comédien·nes du pool + figurant·es aussi comédien·nes', () => {
  const q = lire('src/lib/figurants/query.ts');
  assert.match(q, /and\(est_comedien\.eq\.true,comedien_pool_id\.eq\.\$\{pool\}\),and\(est_comedien\.eq\.false,aussi_comedien\.eq\.true,acces_compte\.eq\.true\)/);
  assert.match(q, /query = query\.eq\("est_comedien", false\);/);
});

test('fiche : badges Figurant·e + Comédien·ne, case dans le formulaire', () => {
  assert.match(lire('src/app/figurants/[id]/page.tsx'), /figurant\.aussi_comedien/);
  assert.match(lire('src/components/figurants/figurant-form.tsx'), /name="aussi_comedien"/);
  assert.match(lire('src/lib/figurants/actions.ts'), /aussi_comedien: fd\.get\("aussi_comedien"\) === "on"/);
});

test('archivage d\'un projet : les fichiers des profils temporaires repris sur une autre fiche restent au stockage', () => {
  const src = lire('src/lib/projets/actions.ts');
  assert.match(src, /\.neq\("figurant_id", figurant\.id\)/);
  assert.match(src, /const aEffacer = chemins\.filter\(\(c\) => !gardes\.has\(c\)\)/);
});
