// Casting : « 📏 Fiche mensu » sur les profils validés des silhouettes et doublures (06/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('bouton seulement pour silhouettes/doublures, profils validés', () => {
  assert.match(lire('src/components/casting/casting-role-section.tsx'), /ficheMensu=\{role\.categorie_cachet !== "role"\}/);
  const carte = lire('src/components/casting/casting-entry-manage-card.tsx');
  assert.match(carte, /\{ficheMensu && entry\.statut === "valide" && \(/);
  assert.match(carte, /href=\{`\/casting\/fiche-mensu\/\$\{entry\.id\}`\}/);
});

test('page : accès au projet vérifié, contact + mensurations, PDF et texte à copier', () => {
  const page = lire('src/app/casting/fiche-mensu/[entryId]/page.tsx');
  assert.match(page, /if \(!UUID\.test\(entryId\)\) notFound\(\);/);
  assert.match(page, /await requireProjetAccess\(entry\.projet_id\);/);
  assert.ok(page.indexOf('requireProjetAccess') < page.indexOf('from("figurants")'), 'accès vérifié avant de lire la fiche');
  assert.match(page, /<CopierFicheMensu texte=\{texte\} \/>/);
  assert.match(page, /<DownloadPdfButton/);
  assert.match(page, /figurant\.telephone \? `Tél : \$\{figurant\.telephone\}`/);
  assert.match(lire('src/components/documents/mensuration-sheet.tsx'), /export function mensurationRows/);
});
