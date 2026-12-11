import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const lire = (p) => readFileSync(join(racine, p), 'utf8');
const fichiers = (dossier) =>
  readdirSync(join(racine, dossier)).flatMap((n) => {
    const p = join(dossier, n);
    return statSync(join(racine, p)).isDirectory() ? fichiers(p) : [p];
  });

// Audit des partages (10/12/2026) : les fiches du lien Documents citaient, pour chaque personne, ses bookings à venir
// sur TOUS les projets, avec leur vrai nom (autres équipes, projets à nom de code). Un lien public ne sort jamais du
// projet qu'il partage.
test('aucune page publique de partage ne lit les bookings des autres projets', () => {
  for (const f of fichiers('src/app/partage').filter((p) => /\.(tsx|ts)$/.test(p))) {
    assert.doesNotMatch(lire(f), /getFutureBookingsByFigurant/, f);
  }
  assert.match(lire('src/app/partage/documents/[token]/fiches/page.tsx'), /getProjetBookingDatesByFigurant\(projet\.id, figurantIds\)/);
});

test('les dates du projet partagé sortent sans le vrai nom du projet', () => {
  const src = lire('src/lib/documents/data.ts');
  const fn = src.slice(src.indexOf('export async function getProjetBookingDatesByFigurant'));
  assert.match(fn, /\.eq\("projet_id", projetId\)/);
  assert.match(fn, /projetNom: ""/);
  assert.doesNotMatch(fn.slice(0, fn.indexOf('return map;\n}', 200)), /projets\(nom\)/);
});
