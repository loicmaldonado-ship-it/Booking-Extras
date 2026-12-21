// Annonce VIP (21/12/2026) : ouverte, lien qui marche, mais jamais dans les listes publiques.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(f, 'utf8');

test('la migration ajoute la colonne vip, fausse par défaut', () => {
  const sql = lire('supabase/migrations/20261221000001_annonce_vip.sql');
  assert.match(sql, /add column if not exists vip boolean not null default false/);
});

test('les listes publiques excluent les annonces VIP', () => {
  for (const f of ['src/components/candidats/annonces-ouvertes.tsx', 'src/app/compte/page.tsx']) {
    assert.match(lire(f), /\.eq\("en_ligne", true\)\s*(\/\/[^\n]*\n\s*)?\.eq\("vip", false\)/, f);
  }
});

test('le lien de candidature ne regarde pas vip (une annonce VIP reste ouverte)', () => {
  assert.doesNotMatch(lire('src/app/postuler/[token]/page.tsx'), /vip/);
  assert.doesNotMatch(lire('src/lib/candidatures/actions.ts'), /\bvip\b/);
});

test('le formulaire et le guide proposent la case VIP', () => {
  assert.match(lire('src/components/annonces/annonce-form.tsx'), /name="vip"/);
  assert.match(lire('src/lib/annonces/actions.ts'), /vip: fd\.get\("vip"\) === "on"/);
  assert.match(lire('src/app/aide/page.tsx'), /⭐ VIP · lien seulement/);
});
