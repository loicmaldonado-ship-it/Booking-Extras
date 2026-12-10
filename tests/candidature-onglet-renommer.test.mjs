import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('renaming a candidature tab is limited to custom tabs of the annonce, with access and duplicate checks (static guard)', () => {
  const code = src('src/lib/candidatures/actions.ts');
  const body = code.split('export async function renameCandidatureOnglet(')[1]?.split('export async function ')[0];
  assert.ok(body, 'missing renameCandidatureOnglet');
  assert.match(body, /onglet\.fixe \|\| !onglet\.annonce_id \|\| onglet\.annonce_date_id/);
  assert.match(body, /await checkProjetAccess\(annonce\.projet_id\)/);
  assert.match(body, /\.ilike\("nom", echapperMotif\(propre\)\)/);
  assert.match(body, /\.neq\("id", id\)/);
  assert.match(body, /\.eq\("fixe", false\)/);
  assert.match(body, /\.is\("annonce_date_id", null\)/);
});

test('the rename button only shows on custom tabs of the annonce', () => {
  const page = src('src/app/candidatures/page.tsx');
  assert.match(page, /ongletActif && !ongletActif\.fixe && ongletActif\.annonce_id && !ongletActif\.annonce_date_id && \(\s*<RenommerOnglet/);
});
