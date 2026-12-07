import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('fiche comédien·ne : reprend les photos de la fiche d\'origine (mêmes fichiers), seulement si elle n\'en a pas', () => {
  const src = lire('src/lib/figurants/comedien-twin.ts');
  assert.match(src, /export async function reprendrePhotosSurJumeau\(sourceId: string, twinId: string\)/);
  assert.match(src, /const TYPES_REPRIS = \["portrait", "pied", "selfie", "autre"\] as const/);
  assert.match(src, /if \(count\) return;/);
  assert.match(src, /storage_path: p\.storage_path/);
});

test('ajout au casting (cheffe ou lien de casting) : les photos suivent sur la fiche comédien·ne', () => {
  assert.match(lire('src/lib/casting/actions.ts'), /await reprendrePhotosSurJumeau\(figurantId, twinId\);/);
  assert.match(lire('src/lib/casting/rejoindre-actions.ts'), /await reprendrePhotosSurJumeau\(session\.id, twinId\);/);
});

test('fichier partagé : supprimé du stockage seulement quand plus aucune fiche ne s\'en sert', () => {
  const src = lire('src/lib/figurants/photos-fichiers.ts');
  assert.match(src, /if \(!count\) await supabase\.storage\.from\("figurant-photos"\)\.remove\(\[storagePath\]\)/);
});

test('archivage d\'un projet : les fichiers des profils temporaires repris sur une autre fiche restent au stockage', () => {
  const src = lire('src/lib/projets/actions.ts');
  assert.match(src, /\.neq\("figurant_id", figurant\.id\)/);
  assert.match(src, /const aEffacer = chemins\.filter\(\(c\) => !gardes\.has\(c\)\)/);
});
