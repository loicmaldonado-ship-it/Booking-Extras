// 10/12/2026 : tout le Casting affichait « Pas de photo ». Le Storage refuse d'un bloc une liste de plus de 1000
// chemins à signer (erreur 400) ; la page n'avait alors plus aucune adresse de photo, sans erreur visible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/lib/supabase/signed-urls.ts', import.meta.url), 'utf8');

// La fonction de découpe, isolée du reste du fichier (qui dépend de Next).
const corps = source.match(/export function lotsDeChemins\(paths: string\[\], taille = LOT_SIGNATURE\): string\[\]\[\] \{([\s\S]*?)\n\}/);
assert.ok(corps, 'lotsDeChemins introuvable');
const taille = Number(source.match(/export const LOT_SIGNATURE = (\d+);/)?.[1]);
const lotsDeChemins = new Function('paths', 'taille', corps[1].replace(/const lots: string\[\]\[\] = \[\];/, 'const lots = [];'));

test('signature des photos : jamais plus de 1000 chemins par appel au Storage', () => {
  assert.ok(taille > 0 && taille <= 1000, `lot de ${taille}`);
  const chemins = Array.from({ length: 2345 }, (_, i) => `profil/${i}.jpg`);
  const lots = lotsDeChemins(chemins, taille);
  assert.ok(lots.every((l) => l.length <= 1000 && l.length > 0));
  // Rien de perdu, rien en double, même ordre.
  assert.deepEqual(lots.flat(), chemins);
  assert.deepEqual(lotsDeChemins([], taille), []);
});

test('signature des photos : la liste passe par les lots, un refus n’est ni gardé en cache ni muet', () => {
  assert.match(source, /lotsDeChemins\(paths\)\.map\(async \(lot\) =>/);
  // Un refus lève dans la fonction mise en cache : rien n'est mémorisé pour les 6 h de la fenêtre.
  assert.match(source, /if \(error \|\| !data\) throw new Error\(/);
  assert.match(source, /console\.error\("\[signed-urls\]"/);
  // Un lot refusé ne vide pas les autres : ses chemins reviennent sans adresse, le reste garde ses photos.
  assert.match(source, /return lot\.map\(\(path\) => \(\{ path, signedUrl: null as string \| null \}\)\);/);
  assert.match(source, /return lots\.flat\(\);/);
});
