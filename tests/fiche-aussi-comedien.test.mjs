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

test('garde-fou : la base refuse une fiche comédien·ne qui porte l\'email d\'une fiche avec compte', () => {
  const m = lire('supabase/migrations/20261207000002_garde_fou_fiche_comedien.sql');
  assert.match(m, /before insert or update of email, est_comedien on public\.figurants/);
  assert.match(m, /f\.acces_compte and not f\.est_comedien and lower\(f\.email\) = lower\(btrim\(new\.email\)\)/);
  assert.match(m, /new\.email is not distinct from old\.email and new\.est_comedien is not distinct from old\.est_comedien/);
  assert.match(m, /security definer/);
});

test('ajout rapide et lien public : un email avec compte reprend la fiche avec compte (aussi comédien·ne)', () => {
  const f = lire('src/lib/figurants/fiche-compte.ts');
  assert.match(f, /\.eq\("acces_compte", true\)\s*\.eq\("est_comedien", false\)/);
  assert.match(f, /update\(\{ aussi_comedien: true \}\)/);
  const rapide = lire('src/lib/casting/ajout-rapide-actions.ts');
  assert.match(rapide, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email\);/);
  assert.match(rapide, /if \(!ficheCompte && photo instanceof File/);
  const rejoindre = lire('src/lib/casting/rejoindre-actions.ts');
  assert.match(rejoindre, /const ficheCompte = await ficheAvecCompteParEmail\(supabase, email\);/);
  assert.match(rejoindre, /ficheCompte \? \{ data: ficheCompte \} : await existanteQuery\.maybeSingle\(\)/);
});
