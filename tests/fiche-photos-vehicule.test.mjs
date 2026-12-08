// Photos d'une fiche : jamais la photo du véhicule par défaut, un type inconnu ne passe pas devant le portrait
// (Baclet, 08/12/2026 : sa voiture sortait en tête de sa fiche mensu). Fiche mensu : par défaut portrait, pied,
// selfie ; sinon les photos choisies à la main.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/documents/data.ts', import.meta.url), 'utf8');
const fonction = (nom) => {
  const debut = source.indexOf(`export function ${nom}`);
  return source.slice(debut, source.indexOf('\n}\n', debut) + 3).replace('export function', 'function');
};
const noms = ['pickFichePhotos', 'idsPhotosChoisies', 'photosChoisissablesFiche', 'photosFicheMensu'];
const js = ts.transpileModule(noms.map(fonction).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const lib = new Function(`${js}; return { ${noms.join(', ')} };`)();

const ph = (id, type, created_at = '2026-01-01', projet_id = null) => ({ id, type, created_at, prise_le: null, projet_id });

test('trombi / autres fiches : la voiture n’est jamais sur la fiche, le portrait passe en premier', () => {
  const photos = [ph('v1', 'vehicule'), ph('v2', 'vehicule'), ph('s', 'selfie'), ph('a', 'autre'), ph('pi', 'pied'), ph('po', 'portrait')];
  assert.deepEqual(lib.pickFichePhotos(photos, 'P').map((p) => p.id), ['po', 'pi', 'a']);
  assert.deepEqual(lib.pickFichePhotos([ph('v', 'vehicule')], 'P'), []);
});

test('fiche mensu par défaut : un portrait, un pied, un selfie (les plus récents), jamais la voiture', () => {
  const photos = [
    ph('v', 'vehicule', '2026-12-01'), ph('po1', 'portrait', '2026-01-01'), ph('po2', 'portrait', '2026-06-01'),
    ph('pi', 'pied'), ph('a', 'autre', '2026-12-01'), ph('s', 'selfie'), ph('po3', 'portrait', '2026-03-01'),
  ];
  assert.deepEqual(lib.photosFicheMensu(photos, 'P').map((p) => p.id), ['po2', 'pi', 's']);
});

test('fiche mensu : s’il manque un type, complétée par la tenue du projet puis les autres photos', () => {
  const photos = [ph('a', 'autre'), ph('t', 'tenue', '2026-01-01', 'P'), ph('t2', 'tenue', '2026-01-01', 'AUTRE'), ph('po', 'portrait'), ph('v', 'vehicule')];
  assert.deepEqual(lib.photosFicheMensu(photos, 'P').map((p) => p.id), ['po', 't', 'a']);
});

test('fiche mensu : photos choisies à la main, dans l’ordre du choix (même le véhicule), 3 au plus', () => {
  const photos = [ph('po', 'portrait'), ph('pi', 'pied'), ph('s', 'selfie'), ph('v', 'vehicule'), ph('a', 'autre'), ph('t2', 'tenue', '2026-01-01', 'AUTRE')];
  assert.deepEqual(lib.photosFicheMensu(photos, 'P', ['a', 'v']).map((p) => p.id), ['a', 'v']);
  assert.deepEqual(lib.photosFicheMensu(photos, 'P', ['a', 's', 'pi', 'po']).map((p) => p.id), ['a', 's', 'pi']);
  // Photo inconnue ou tenue d'un autre projet : ignorée ; s'il ne reste rien, choix par défaut.
  assert.deepEqual(lib.photosFicheMensu(photos, 'P', ['t2', 'inconnue']).map((p) => p.id), ['po', 'pi', 's']);
});

test('adresse ?photos= : seulement des identifiants valides, sans doublon, 3 au plus', () => {
  const u = (n) => `00000000-0000-4000-8000-00000000000${n}`;
  assert.deepEqual(lib.idsPhotosChoisies(`${u(1)},${u(1)},x');drop,${u(2)},${u(3)},${u(4)}`), [u(1), u(2), u(3)]);
  assert.deepEqual(lib.idsPhotosChoisies(undefined), []);
});
