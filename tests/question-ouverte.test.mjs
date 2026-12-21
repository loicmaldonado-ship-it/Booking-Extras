// Questions ouvertes (21/12/2026) : réponse écrite au lieu de Oui / Non.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(f, 'utf8');

test('la migration ajoute ouverte et rend reponse facultative avec un garde-fou', () => {
  const sql = lire('supabase/migrations/20261221000002_question_ouverte.sql');
  assert.match(sql, /annonce_questions add column if not exists ouverte boolean not null default false/);
  assert.match(sql, /question_templates add column if not exists ouverte boolean not null default false/);
  assert.match(sql, /alter column reponse drop not null/);
  assert.match(sql, /check \(reponse is not null or precision_texte is not null\)/);
});

test('la validation range la réponse écrite sans Oui / Non', () => {
  const v = lire('src/lib/candidatures/validation.ts');
  assert.match(v, /if \(question\.ouverte\)/);
  assert.match(v, /reponse: null, precision_texte: texte/);
  assert.match(lire('src/lib/candidatures/actions.ts'), /select\("id, avec_precision, ouverte"\)/);
});

test('le formulaire de candidature demande une réponse écrite obligatoire', () => {
  assert.match(lire('src/components/candidatures/postuler-form.tsx'), /name=\{`texte_\$\{q\.id\}`\} required maxLength=\{300\}/);
});

test('les affichages ne montrent pas « Non » pour une réponse écrite', () => {
  for (const f of [
    'src/components/candidatures/candidatures-table.tsx',
    'src/components/candidatures/tri-rapide.tsx',
    'src/components/validation/validation-mes.tsx',
    'src/app/candidatures/[id]/page.tsx',
  ]) {
    assert.match(lire(f), /reponse !== null/, f);
  }
});

test('le filtre par question ne propose que les questions Oui / Non', () => {
  assert.match(lire('src/app/candidatures/page.tsx'), /annonceQuestions\.filter\(\(q\) => !q\.ouverte\)/);
});
