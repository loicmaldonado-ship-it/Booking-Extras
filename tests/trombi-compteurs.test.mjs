import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const regles = {};
new Function('exports', ts.transpileModule(lire('src/lib/documents/trombi-compteurs.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(regles);

// 30/12/2026, Loïc : « Ce serait bien que sur le trombi dans booking il y'ait le compteur de nombre Barman (1), si on
// tri par genre 12 femme 4 homme etc ».
test('trombi : le titre d\'un groupe porte son nombre, le récapitulatif suit l\'ordre du document', () => {
  assert.equal(regles.libelleGroupe('Barman', 1), 'Barman (1)');
  assert.equal(regles.libelleGroupe('Femme', 12), 'Femme (12)');
  // Sans nombre (trombis qui ne comptent pas : HMC, covoiturage) : le titre reste tel quel.
  assert.equal(regles.libelleGroupe('08h00 · Femme · Figurant', undefined), '08h00 · Femme · Figurant');
  const items = [
    ...Array.from({ length: 12 }, () => ({ headerLabel: 'Femme' })),
    ...Array.from({ length: 4 }, () => ({ headerLabel: 'Homme' })),
    { headerLabel: 'Non renseigné' },
  ];
  assert.deepEqual(regles.recapGroupes(items), [
    { label: 'Femme', nombre: 12 },
    { label: 'Homme', nombre: 4 },
    { label: 'Non renseigné', nombre: 1 },
  ]);
  // Aucun tri choisi : pas de groupe, seulement le total.
  assert.deepEqual(regles.recapGroupes([{ headerLabel: null }, { headerLabel: null }]), []);
  assert.equal(regles.libelleTotal(1), '1 personne');
  assert.equal(regles.libelleTotal(17), '17 personnes');
});

test('trombi : le nombre est celui du groupe entier, écrit sur la feuille et rappelé à l\'écran', () => {
  // Compté sur le groupe entier avant le découpage en feuilles : une suite de groupe garde le même nombre.
  assert.match(
    lire('src/lib/documents/trombi.ts'),
    /\[\.\.\.items\]\.sort\(nomSort\)\.map\(\(booking\) => \(\{ booking, headerLabel: label, groupCount: items\.length \}\)\)/
  );
  assert.match(lire('src/components/documents/trombi-grid.tsx'), /\{libelleGroupe\(item\.headerLabel \?\? "", item\.groupCount\)\}\s*\{suite && index === 0 \? " \(suite\)" : ""\}/);
  const page = lire('src/app/bookings/documents/trombis/page.tsx');
  assert.match(page, /const recap = recapGroupes\(items\);/);
  assert.match(page, /<strong className="font-bold">\{libelleTotal\(items\.length\)\}<\/strong>/);
  assert.match(page, /\{libelleGroupe\(g\.label, g\.nombre\)\}/);
  // Le découpage en feuilles continue de se faire sur le titre seul (le nombre n'en fait pas partie).
  assert.match(page, /remplirFeuilles\(items, \(i\) => i\.headerLabel, lignes\)/);
  assert.match(lire('src/app/aide/page.tsx'), /Compteurs du trombi\./);
});
