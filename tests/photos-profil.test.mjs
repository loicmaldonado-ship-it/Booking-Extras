// Photos d'un profil dans un rôle : une principale par libellé du rôle, tout le reste en supplément, rien de caché.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(readFileSync(new URL('../src/lib/casting/photos-profil.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function('module', 'exports', js)(mod, mod.exports);
const { repartirPhotos, LIBELLE_PHOTO_SUPPLEMENTAIRE } = mod.exports;
const ids = (liste) => Array.from(liste).map((p) => p.id);

test('trois photos de même libellé : la première remplit la case, les deux autres restent visibles en supplément (cas Carla)', () => {
  const libelle = 'Selfie du jour de profil longueur de cheveux';
  const photos = [{ id: 'a', label: libelle }, { id: 'b', label: libelle }, { id: 'c', label: libelle }];
  const { principales, supplementaires } = repartirPhotos(photos, [libelle]);
  assert.deepEqual(ids(principales.values()), ['a']);
  assert.deepEqual(ids(supplementaires), ['b', 'c']);
});

test('chaque libellé du rôle a sa principale ; les photos d\'un autre libellé ou ajoutées en plus sont en supplément', () => {
  const photos = [
    { id: '1', label: 'Portrait' }, { id: '2', label: 'Pied' }, { id: '3', label: 'Ancien libellé' },
    { id: '4', label: LIBELLE_PHOTO_SUPPLEMENTAIRE }, { id: '5', label: 'Portrait' },
  ];
  const { principales, supplementaires } = repartirPhotos(photos, ['Portrait', 'Pied', 'Autre']);
  assert.deepEqual(ids(principales.values()), ['1', '2']);
  assert.equal(principales.has('Autre'), false, 'libellé sans photo : la case d\'ajout reste proposée');
  assert.deepEqual(ids(supplementaires), ['3', '4', '5']);
});

test('rôle sans libellé : toutes les photos sont en supplément ; aucune photo : rien', () => {
  const { principales, supplementaires } = repartirPhotos([{ id: 'x', label: 'Portrait' }, { id: 'y', label: 'Pied' }], []);
  assert.equal(principales.size, 0);
  assert.deepEqual(ids(supplementaires), ['x', 'y']);
  const vide = repartirPhotos([], ['Portrait']);
  assert.equal(vide.principales.size, 0);
  assert.equal(vide.supplementaires.length, 0);
});

test('aucune photo n\'est perdue : principales + suppléments = toutes les photos, sans doublon', () => {
  const photos = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, label: ['A', 'B', 'C', 'Z'][i % 4] }));
  const { principales, supplementaires } = repartirPhotos(photos, ['A', 'B', 'C']);
  const tous = [...ids(principales.values()), ...ids(supplementaires)].sort();
  assert.deepEqual(tous, photos.map((p) => p.id).sort());
  assert.equal(new Set(tous).size, photos.length);
});

test('nom de fichier d\'une photo : accents, espaces et apostrophes remplacés (le stockage refuse « Photo ajoutée »)', () => {
  const { libellePourNomDeFichier } = mod.exports;
  assert.equal(libellePourNomDeFichier('Photo ajoutée'), 'Photo-ajoutee');
  assert.equal(libellePourNomDeFichier('Selfie du jour de profil longueur de cheveux'), 'Selfie-du-jour-de-profil-longueur-de-che');
  assert.equal(libellePourNomDeFichier("Pied d'enfant / droit"), 'Pied-d-enfant-droit');
  assert.equal(libellePourNomDeFichier('Portrait'), 'Portrait');
  assert.equal(libellePourNomDeFichier('???'), 'photo');
  assert.ok(/^[A-Za-z0-9-]+$/.test(libellePourNomDeFichier('Éléa – « Œuvre » №1')));
});
