import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// 18/12/2026 : sans image annoncée, Mail affichait la photo du premier profil proposé sur un lien réal.
test('un lien partagé annonce toujours une image : photo du projet, sinon la carte titre', () => {
  const code = src('src/lib/apercu-lien.ts');
  assert.match(code, /getAnnoncePhotoUrl\(supabase, projet\?\.annonce_photo_storage_path\) \?\? urlCarteApercu\(quoi, nomPublic\)/);
  assert.match(code, /imageUrl = imageUrl \?\? urlCarteApercu\(titre\)/);
});

test('la carte titre est publique mais signée, et ne montre aucune photo de profil', () => {
  assert.match(src('src/middleware.ts'), /"\/apercu-lien",/);
  const route = src('src/app/apercu-lien/route.tsx');
  assert.match(route, /signatureCarteValide\(quoi, projet, params\.get\("s"\)\)/);
  assert.match(route, /status: 404/);
  assert.doesNotMatch(route, /figurants|casting_entries|storage/);
  const carte = src('src/lib/apercu-carte.ts');
  assert.match(carte, /createHmac\("sha256"/);
  assert.match(carte, /timingSafeEqual/);
});
