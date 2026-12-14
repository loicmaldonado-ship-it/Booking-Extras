// Envoi de selftape : tout ce que le rôle demande est obligatoire (14/12/2026). Avant, seule la vidéo 1 l'était.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');
const js = ts.transpileModule(lire('src/lib/casting/envoi-complet.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const ex = {};
new Function('require', 'exports', js)((n) => { throw new Error('require ' + n); }, ex);
const { videosManquantes, photosManquantes, messageEnvoiIncomplet, creneauxVideoRecus } = ex;

const U = '11111111-2222-4333-8444-555555555555';
const chemin = (creneau) => `aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/${U}-video-${creneau}-${U}.mp4`;

test('trois vidéos demandées, une seule arrivée : les deux autres manquent', () => {
  assert.deepEqual(videosManquantes(3, [true, false, false]), [2, 3]);
  assert.deepEqual(videosManquantes(3, [false, true, true]), [1]);
  assert.deepEqual(videosManquantes(3, [true, true, true]), []);
});
test('aucune vidéo demandée : rien ne manque', () => {
  assert.deepEqual(videosManquantes(0, []), []);
});
test('photos : celles du rôle qui ne sont pas fournies, dans l’ordre du rôle', () => {
  assert.deepEqual(photosManquantes(['Portrait', 'Plein pied', 'Profil'], ['Profil']), ['Portrait', 'Plein pied']);
  assert.deepEqual(photosManquantes(['Portrait'], ['Portrait']), []);
});
test('le message nomme ce qui manque', () => {
  assert.equal(messageEnvoiIncomplet([], []), null);
  assert.equal(messageEnvoiIncomplet([2], []), 'Il manque la vidéo 2. Tout ce qui est demandé est obligatoire pour envoyer.');
  assert.equal(
    messageEnvoiIncomplet([2, 3], ['Profil']),
    'Il manque la vidéo 2, la vidéo 3 et la photo « Profil ». Tout ce qui est demandé est obligatoire pour envoyer.'
  );
});
test('créneaux lus dans les chemins de dépôt ; un chemin étranger ne compte pas', () => {
  assert.deepEqual(creneauxVideoRecus([chemin(0), chemin(2)]), [0, 2]);
  assert.deepEqual(creneauxVideoRecus(['n-importe-quoi.mp4', null, chemin(1)]), [1]);
});
test('que des photos, ou une vidéo sur trois : refusé à l’enregistrement comme sur la page', () => {
  const recus = creneauxVideoRecus([chemin(0)]);
  const manque = videosManquantes(3, [0, 1, 2].map((i) => recus.includes(i)));
  assert.deepEqual(manque, [2, 3]);
  assert.deepEqual(videosManquantes(1, [].map(() => true)), [1]);
});
test('la page et l’enregistrement appliquent la même règle', () => {
  const page = lire('src/components/casting/casting-upload-form.tsx');
  const serveur = lire('src/lib/casting/upload-actions.ts');
  for (const source of [page, serveur]) {
    assert.match(source, /messageEnvoiIncomplet\(/);
    assert.match(source, /videosManquantes\(nbVideos,/);
    assert.match(source, /photosManquantes\(/);
  }
  // Plus de « seule la première vidéo est obligatoire ».
  assert.doesNotMatch(page, /required=\{i === 0\}/);
  assert.doesNotMatch(page, /Au moins une vidéo est obligatoire/);
  assert.doesNotMatch(serveur, /Au moins une vidéo est obligatoire/);
});
