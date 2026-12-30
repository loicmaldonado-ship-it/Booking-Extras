// Trombis : nouvelle forme (titres de groupe en pastille, photos aux coins arrondis) sans toucher au tri (14/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const lire = (chemin) => readFileSync(new URL('../' + chemin, import.meta.url), 'utf8');

test('tous les trombis partagent la même forme', () => {
  for (const f of [
    'src/components/documents/trombi-grid.tsx',
    'src/app/casting/trombis/page.tsx',
    'src/app/partage/documents/[token]/trombis/page.tsx',
    'src/app/casting/presentiel/journee/planning/page.tsx',
  ]) {
    const source = lire(f);
    assert.match(source, /<EnTeteGroupeTrombi>/, f);
    assert.match(source, /CLASSE_PHOTO_TROMBI/, f);
  }
});

const charger = (chemin) => {
  const js = ts.transpileModule(lire(chemin), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ex = {};
  new Function('require', 'exports', js)(() => new Proxy({}, { get: () => () => null }), ex);
  return ex;
};

test('24 profils par feuille : 8 par ligne, 3 rangées, et les feuilles sont remplies', () => {
  const { remplirFeuilles, suitesDeGroupe } = charger('src/components/documents/trombi-feuille.ts');
  const titre = (i) => i.g;
  const un = Array.from({ length: 30 }, (_, i) => ({ n: i, g: null }));
  assert.deepEqual(remplirFeuilles(un, titre, 3).map((p) => p.length), [24, 6]);
  // Deux rôles de 15 : le second prend la rangée libre de la première feuille et continue sur la suivante.
  const roles = ['a', 'b'].flatMap((g) => Array.from({ length: 15 }, (_, i) => ({ n: g + i, g })));
  const pages = remplirFeuilles(roles, titre, 3);
  assert.deepEqual(pages.map((p) => p.map((i) => i.g).join('')), ['a'.repeat(15) + 'b'.repeat(8), 'b'.repeat(7)]);
  assert.deepEqual(suitesDeGroupe(pages, titre), [false, true]);
  // L'ordre reçu est l'ordre rendu : le découpage ne trie rien.
  assert.deepEqual(pages.flat().map((i) => i.n), roles.map((i) => i.n));
  // Un groupe commence toujours sur une nouvelle rangée : 3 groupes de 3 = 3 rangées = une feuille, le 4e passe à la suivante.
  const petits = ['a', 'b', 'c', 'd'].flatMap((g) => Array.from({ length: 3 }, (_, i) => ({ n: g + i, g })));
  const p2 = remplirFeuilles(petits, titre, 3);
  assert.deepEqual(p2.map((p) => p.length), [9, 3]);
  assert.deepEqual(suitesDeGroupe(p2, titre), [false, false]);
  // Un groupe qui finit pile en bas de feuille : pas de « suite » sur la suivante.
  const pile = ['a', 'b'].flatMap((g) => Array.from({ length: 24 }, (_, i) => ({ n: g + i, g })));
  assert.deepEqual(suitesDeGroupe(remplirFeuilles(pile, titre, 3), titre), [false, false]);
  // 2 rangées (HMC) : 16 par feuille.
  assert.deepEqual(remplirFeuilles(un, titre, 2).map((p) => p.length), [16, 14]);
  for (const f of ['src/components/documents/trombi-grid.tsx', 'src/app/casting/trombis/page.tsx', 'src/app/partage/documents/[token]/trombis/page.tsx']) {
    assert.match(lire(f), /CLASSE_GRILLE_TROMBI/, f);
    assert.match(lire(f), /suite/, f);
  }
  assert.match(lire('src/components/documents/trombi-style.tsx'), /grid-cols-8/);
});

test('les photos prennent la forme des cartes du site', () => {
  assert.match(lire('src/components/documents/trombi-style.tsx'), /rounded-\[24px_9px_24px_9px\]/);
});

test('la feuille est remplie : grandes photos, rangées réparties, 24 profils même avec des champs', () => {
  const { formatTrombi, feuillesTrombi, LARGEUR_COLONNE_TROMBI } = charger('src/components/documents/trombi-feuille.ts');
  // 8 colonnes tiennent dans la largeur utile d'une feuille paysage (1123 - 2 × 32).
  assert.ok(8 * LARGEUR_COLONNE_TROMBI <= 1123 - 64);
  // Rien de coché : photo au plus grand, 20 px entre deux photos.
  const nu = formatTrombi({ lignes: 3, champs: 0, groupes: 0 });
  assert.deepEqual([nu.largeurPhoto, nu.hauteurPhoto], [112, 149]);
  assert.equal(LARGEUR_COLONNE_TROMBI - nu.largeurPhoto, 20);
  // Quel que soit le réglage, ce qui est posé sur la feuille tient dans la hauteur utile.
  for (let champs = 0; champs <= 7; champs++) {
    for (let groupes = 0; groupes <= 3; groupes++) {
      for (const lignes of [2, 3]) {
        const f = formatTrombi({ lignes, champs, groupes });
        const pose = lignes * (f.hauteurPhoto + 17 + 11 * champs) + (lignes - 1) * f.ecart + 29 * groupes;
        assert.ok(pose <= 640, `${champs} champs, ${groupes} groupes, ${lignes} rangées : ${pose}`);
        assert.ok(f.ecart >= 12);
      }
    }
  }
  const paginer = (n) => (lignes) => {
    const tout = Array.from({ length: n }, (_, i) => ({ n: i, g: null }));
    const pages = [];
    for (let i = 0; i < tout.length; i += lignes * 8) pages.push(tout.slice(i, i + lignes * 8));
    return pages;
  };
  // Tous les champs cochés, sans tri : toujours 24 par feuille, la photo rétrécit un peu.
  const plein = feuillesTrombi(paginer(30), (i) => i.g, { champs: 7 });
  assert.equal(plein.format.lignes, 3);
  assert.equal(plein.pages[0].length, 24);
  assert.ok(plein.format.hauteurPhoto >= 104 && plein.format.hauteurPhoto < 149);
  // Tous les champs + trois groupes sur la feuille : 2 rangées plutôt qu'une photo minuscule ou une rangée coupée.
  const trois = (lignes) => [Array.from({ length: lignes * 8 }, (_, i) => ({ n: i, g: 'g' + Math.floor(i / 8) }))];
  assert.equal(feuillesTrombi(trois, (i) => i.g, { champs: 7 }).format.lignes, 2);
  // Trié sans champ : 24 par feuille, photo au plus grand.
  const trie = feuillesTrombi(trois, (i) => i.g, { champs: 0 });
  assert.deepEqual([trie.format.lignes, trie.format.hauteurPhoto], [3, 149]);
  for (const f of ['src/app/bookings/documents/trombis/page.tsx', 'src/app/candidatures/documents/trombis/page.tsx', 'src/app/bookings/documents/covoiturage/page.tsx', 'src/app/bookings/documents/trombis-hmc/page.tsx', 'src/app/casting/trombis/page.tsx', 'src/app/partage/documents/[token]/trombis/page.tsx']) {
    assert.match(lire(f), /feuillesTrombi\(/, f);
  }
});

// Garde-fou du 14/12/2026 (« sans toucher au tri »). À l'origine il refusait toute ligne changée dans
// src/lib/documents : valable pour la branche de mise en forme, plus pour les demandes suivantes de Loïc (30/12/2026 :
// compteur par groupe, couples côte à côte). On garde ce qu'il protégeait vraiment : les critères de tri (sort.ts)
// ne bougent pas, et le trombi range toujours les groupes puis les noms de la même façon.
test('les règles de tri du trombi restent les mêmes', () => {
  const trombi = lire('src/lib/documents/trombi.ts');
  assert.match(trombi, /const key = docSort\.map\(\(d\) => dimensionLabel\(b, d\)\)\.join\(" · "\);/);
  assert.match(trombi, /const diff = cachetOrder\(itemsA\[0\]\.cachet\) - cachetOrder\(itemsB\[0\]\.cachet\);/);
  assert.match(trombi, /return labelA\.localeCompare\(labelB\);/);
  assert.match(trombi, /\[\.\.\.items\]\.sort\(nomSort\)/);
  assert.match(trombi, /\[\.\.\.bookings\]\.sort\(nomSort\)/);
  let diff = '';
  try {
    diff = execFileSync('git', ['diff', 'origin/main...HEAD', '--', 'src/lib/documents/sort.ts'], { encoding: 'utf8' });
  } catch {
    return; // pas de dépôt complet (archive) : rien à comparer
  }
  assert.equal(diff, '');
});
