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

test('renaming happens inside the tab itself, only on custom tabs of the annonce', () => {
  const page = src('src/app/candidatures/page.tsx');
  // Ni onglet commun (annonce_id nul), ni onglet de journée, ni OUT (fixe).
  assert.match(page, /renommable: o\.annonce_id && !o\.annonce_date_id \? \{ nom: o\.nom, emoji: emojiOnglet\(o\) \} : undefined/);
  assert.match(page, /\.filter\(\(o\) => !o\.fixe\)\s+\.map\(/);
  assert.match(page, /if \(t\.renommable\) \{\s+return \(\s+<OngletRenommable/);
  assert.doesNotMatch(page, /RenommerOnglet/);
  const onglet = src('src/components/candidatures/onglet-renommable.tsx');
  assert.match(onglet, /aria-label=\{`Renommer l'onglet « \$\{nom\} »`\}/);
  assert.match(onglet, /onDoubleClick=\{\(e\) => \{\s+e\.preventDefault\(\);\s+ouvrir\(\);/);
  assert.match(onglet, /if \(e\.key === "Enter"\) enregistrer\(\);\s+if \(e\.key === "Escape"\) setEdition\(false\);/);
  assert.match(onglet, /await renameCandidatureOnglet\(ongletId, propre\)/);
  // L'erreur (nom déjà pris…) s'affiche dans l'onglet, et le champ reste ouvert.
  assert.match(onglet, /role="alert"/);
});
